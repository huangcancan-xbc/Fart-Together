import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

/**
 * Ultra-lightweight Pre-Bloom HDR Sanitizer Pass:
 * Eliminates ANY FP16 NaN / Inf pixel (from grazing PBR GGX clearcoat/transmission or HLSL edge cases)
 * BEFORE UnrealBloomPass downsamples the mip chain — permanently preventing full-screen black flashes!
 */
const SanitizeHdrShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;

    float safeChannel(float v) {
      // Catches NaN, -Inf, and negative values -> 0.0, while clamping ultra-bright speculars
      // (including FP16 +Inf overflow!) cleanly to bright white 8.0 so specular cores NEVER turn black!
      if (!(v >= 0.0)) return 0.0;
      return min(v, 8.0);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 clean = vec3(safeChannel(tex.r), safeChannel(tex.g), safeChannel(tex.b));
      gl_FragColor = vec4(clean, 1.0);
    }
  `,
};

/**
 * Custom Cinematic Filmic Grading + ACES Tone Mapping + Subtle Optical Lens Shader.
 * Runs on the Half-Float HDR buffer after Selective Bloom so bright waterpark snow stays crisp
 * while HDR sun sparkles, brushed metal glints, and GLSL plasma pop with theatrical depth!
 */
const CinematicGradingShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uExposure: { value: 0.78 },
    uContrast: { value: 1.1 },
    uSaturation: { value: 1.16 },
    uVignette: { value: 0.14 },
    uChromatic: { value: 0.0006 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uExposure;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uChromatic;
    varying vec2 vUv;

    float safeFinite(float v) {
      if (!(v >= 0.0)) return 0.0;
      return min(v, 16.0);
    }

    // Fitted Narkowicz ACES Filmic Tone Mapping curve
    vec3 acesFilmic(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 linearToSrgb(vec3 c) {
      vec3 safeC = clamp(c, vec3(0.0), vec3(1.0));
      vec3 lo = safeC * 12.92;
      // Guard base strictly > 0.0 so Direct3D11/HLSL pow(0.0, 1/2.4) NEVER produces NaN!
      vec3 hi = pow(max(safeC, vec3(0.0001)), vec3(1.0 / 2.4)) * 1.055 - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), safeC));
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);

      // Subtle radial optical glass dispersion only near extreme screen edges
      vec2 offset = centered * (uChromatic * r2 * 4.0);
      vec3 hdr;
      hdr.r = safeFinite(texture2D(tDiffuse, clamp(vUv + offset, 0.001, 0.999)).r);
      hdr.g = safeFinite(texture2D(tDiffuse, vUv).g);
      hdr.b = safeFinite(texture2D(tDiffuse, clamp(vUv - offset, 0.001, 0.999)).b);

      // Exposure + Filmic ACES HDR compression
      vec3 col = acesFilmic(hdr * uExposure);

      // Theatrical Polar-Sunny Split Toning: crisp sapphire shadows + warm sunlit highlights
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.95, 1.01, 1.06);
      vec3 highTint = vec3(1.03, 1.01, 0.97);
      col *= mix(shadowTint, highTint, smoothstep(0.18, 0.82, luma));

      // Gentle Filmic S-curve contrast & vibrant candy saturation
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
      float finalLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(finalLuma), col, uSaturation);

      // Soft theatrical vignette guiding focus toward the animal & track
      float vig = 1.0 - smoothstep(0.26, 0.92, r2 * 1.7) * uVignette;
      col *= vig;

      gl_FragColor = vec4(linearToSrgb(clamp(col, 0.0, 1.0)), 1.0);
    }
  `,
};

export class CinematicPostProcessor {
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private fxaaPass: ShaderPass;
  private renderTarget: THREE.WebGLRenderTarget;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number
  ) {
    // Non-MSAA Half-Float HDR render target paired with FXAA avoids D3D11 ANGLE MSAA-FBO
    // resolve flicker when combined with two-pass DepthTexture water refraction & transmission!
    this.renderTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: 0,
    });

    const pr = renderer.getPixelRatio();
    this.composer = new EffectComposer(renderer, this.renderTarget);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    this.composer.addPass(renderPass);

    // Strip any NaN/Inf before Bloom mip-blurring so black-screen flicker is mathematically impossible!
    const sanitizePass = new ShaderPass(SanitizeHdrShader);
    this.composer.addPass(sanitizePass);

    // Selective HDR Bloom: high 1.75 threshold ensures daylight snow stays razor-crisp
    // while true HDR sun-glints, brushed metal highlights, and GLSL plasma glow cleanly!
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.22, // subtle refined strength
      0.38, // tight halo radius
      1.75 // true HDR threshold!
    );
    this.composer.addPass(this.bloomPass);

    const gradingPass = new ShaderPass(CinematicGradingShader);
    this.composer.addPass(gradingPass);

    this.fxaaPass = new ShaderPass(FXAAShader);
    this.fxaaPass.uniforms['resolution'].value.set(1 / Math.max(1, width * pr), 1 / Math.max(1, height * pr));
    this.composer.addPass(this.fxaaPass);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
    this.fxaaPass.uniforms['resolution'].value.set(
      1 / Math.max(1, width * pixelRatio),
      1 / Math.max(1, height * pixelRatio)
    );
  }

  render(): void {
    this.composer.render();
  }

  dispose(): void {
    this.bloomPass.dispose();
    this.renderTarget.dispose();
    this.composer.dispose();
  }
}
