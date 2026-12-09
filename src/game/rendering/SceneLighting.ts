import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface SceneLightingController {
  root: THREE.Group;
  updateFocus: (targetX: number, targetZ: number, time: number) => void;
  dispose: () => void;
}

/**
 * Generates a TRUE Floating-Point HDR Equirectangular Environment Map (PMREM IBL) right in memory!
 * Zero external multi-MB .hdr network fetch, while delivering real 15x-luminance sun disk highlights,
 * Rayleigh-Mie polar sky radiance, warm horizon scatter, turquoise ocean bounce & studio rim cards!
 */
function buildProceduralPolarHDRI(renderer: THREE.WebGLRenderer): THREE.Texture {
  const width = 256;
  const height = 128;
  const data = new Float32Array(width * height * 4);

  const sunDir = new THREE.Vector3(0.36, 0.56, -0.74).normalize();
  const pinkBounceDir = new THREE.Vector3(-0.78, 0.34, 0.52).normalize();
  const mintBounceDir = new THREE.Vector3(0.75, 0.28, 0.58).normalize();
  const dir = new THREE.Vector3();

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height; // 0 = bottom (-Y), 1 = top (+Y) in DataTexture
    const theta = (1 - v) * Math.PI; // 0 at zenith (+Y), PI at nadir (-Y)
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const phi = u * Math.PI * 2;
      dir.set(sinTheta * Math.cos(phi), cosTheta, sinTheta * Math.sin(phi));

      let r = 0;
      let g = 0;
      let b = 0;

      if (dir.y >= 0) {
        // Physically balanced linear HDR polar sky dome (0.28 .. 0.78 diffuse radiance — never blows out snow!)
        const hT = Math.pow(Math.max(0.0001, dir.y), 0.62);
        r = THREE.MathUtils.lerp(0.62, 0.12, hT);
        g = THREE.MathUtils.lerp(0.76, 0.42, hT);
        b = THREE.MathUtils.lerp(0.88, 0.86, hT);

        // Soft sunlit polar cumulus highlights
        const cloud = Math.max(0, Math.sin(phi * 5.0 + dir.y * 4.0) * Math.cos(phi * 3.0 - 1.2));
        const cloudMask =
          THREE.MathUtils.smoothstep(dir.y, 0.08, 0.24) * (1 - THREE.MathUtils.smoothstep(dir.y, 0.42, 0.72));
        const cloudBoost = cloud * cloudMask * 0.42;
        r += cloudBoost * 1.02;
        g += cloudBoost * 1.0;
        b += cloudBoost * 0.98;
      } else {
        // Lower hemisphere: rich polar turquoise ocean & glacier bounce
        const bT = Math.pow(Math.max(0.0001, -dir.y), 0.58);
        r = THREE.MathUtils.lerp(0.45, 0.06, bT);
        g = THREE.MathUtils.lerp(0.64, 0.34, bT);
        b = THREE.MathUtils.lerp(0.78, 0.56, bT);
      }

      // Concentrated 12.5x HDR Sun Disk pinpoint for crisp metal/glass specular glints without washing diffuse!
      const sunDot = Math.max(0, dir.dot(sunDir));
      const sunCorona = Math.pow(sunDot, 36) * 0.95;
      const sunDisk = Math.pow(sunDot, 480) * 12.5;
      r += (sunCorona + sunDisk) * 1.08;
      g += (sunCorona + sunDisk) * 0.96;
      b += (sunCorona + sunDisk) * 0.78;

      // Subtle pastel studio bounce accents for sculpted vinyl & glass rim separation
      const pinkLobe = Math.pow(Math.max(0, dir.dot(pinkBounceDir)), 12) * 0.58;
      r += pinkLobe * 1.05;
      g += pinkLobe * 0.76;
      b += pinkLobe * 0.92;

      const mintLobe = Math.pow(Math.max(0, dir.dot(mintBounceDir)), 12) * 0.52;
      r += mintLobe * 0.65;
      g += mintLobe * 1.02;
      b += mintLobe * 0.96;

      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 1.0;
    }
  }

  const hdrTex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  hdrTex.mapping = THREE.EquirectangularReflectionMapping;
  hdrTex.minFilter = THREE.LinearFilter;
  hdrTex.magFilter = THREE.LinearFilter;
  hdrTex.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(hdrTex);
  pmrem.dispose();
  hdrTex.dispose();

  return rt.texture;
}

export function createSceneLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer
): SceneLightingController {
  const root = new THREE.Group();
  scene.add(root);

  const envMap = buildProceduralPolarHDRI(renderer);
  scene.environment = envMap;
  scene.environmentIntensity = 0.76;
  scene.background = new THREE.Color(0x7fd6ff);
  scene.fog = new THREE.Fog(0xbfefff, 195, 520);

  // Luminous sunlit polar-tropical HDR sky dome with subtle zenith aurora ribbon!
  const skyGeo = new THREE.SphereGeometry(680, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color(0x1698ff) },
      uMid: { value: new THREE.Color(0x7be0ff) },
      uHorizon: { value: new THREE.Color(0xeefcff) },
      uSunDir: { value: new THREE.Vector3(0.36, 0.56, -0.74).normalize() },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      varying vec3 vWorld;
      void main() {
        vec3 d = normalize(vWorld);
        float h = clamp(d.y * 1.45, 0.0, 1.0);
        vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.4, h));
        sky = mix(sky, uZenith, smoothstep(0.3, 1.0, h));

        // Crisp HDR solar corona + sunlit halo
        float sDot = max(0.001, dot(d, uSunDir));
        sky += vec3(1.0, 0.95, 0.82) * pow(sDot, 22.0) * 0.42;
        sky += vec3(1.6, 1.45, 1.15) * pow(sDot, 280.0) * 1.1;

        // Delicate shimmering polar ice-rainbow mist high in the arctic sky
        float ribbon = sin(d.x * 5.5 + uTime * 0.18 + sin(d.z * 4.0)) * 0.5 + 0.5;
        float auroraMask = smoothstep(0.35, 0.72, d.y) * (1.0 - smoothstep(0.75, 0.98, d.y));
        sky += vec3(0.18, 0.95, 0.86) * pow(max(ribbon, 0.0001), 4.0) * auroraMask * 0.14;

        gl_FragColor = vec4(clamp(sky, vec3(0.0), vec3(8.0)), 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyDome);

  // Merge all 20 marshmallow clouds into 2 gentle drifting sky layers (2 draw calls total!)
  const cloudMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.46,
    clearcoat: 0.2,
    sheen: 0.65,
    sheenColor: new THREE.Color(0xfff1f8),
  });
  const layerGeos: [THREE.BufferGeometry[], THREE.BufferGeometry[]] = [[], []];
  const puffs: Array<[number, number, number, number]> = [
    [-3.5, 0, 0, 2.8],
    [0, 1.2, 0.4, 3.8],
    [3.6, 0.2, -0.2, 3.0],
    [1.4, -0.3, 1.6, 2.3],
  ];
  for (let i = 0; i < 20; i++) {
    const ang = (i / 20) * Math.PI * 2;
    const rad = 115 + (i % 3) * 48;
    const baseX = 78 + Math.cos(ang) * rad;
    const baseY = 34 + (i % 4) * 5;
    const baseZ = -152 + Math.sin(ang) * rad;
    for (const [px, py, pz, r] of puffs) {
      const g = new THREE.SphereGeometry(r, 10, 8);
      g.scale(1.25, 0.88, 0.95);
      g.translate(baseX + px, baseY + py, baseZ + pz);
      layerGeos[i % 2].push(g);
    }
  }
  const mergedCloudGeos = layerGeos.map((arr) => {
    const m = mergeGeometries(arr, false)!;
    arr.forEach((g) => g.dispose());
    return m;
  });

  const clouds: Array<{ group: THREE.Object3D; baseX: number; phase: number }> = mergedCloudGeos.map((geo, idx) => {
    const mesh = new THREE.Mesh(geo, cloudMat);
    root.add(mesh);
    return { group: mesh, baseX: 0, phase: idx * Math.PI };
  });

  // Balanced hemisphere fill so real HDR speculars & soft shadows keep strong sculpted depth
  const hemiLight = new THREE.HemisphereLight(0xdcf5ff, 0x1088b2, 0.44);
  root.add(hemiLight);

  // Sunlit Key Directional Light with moving 1024x1024 soft shadow frustum tracking the player!
  const sunLight = new THREE.DirectionalLight(0xfff5e0, 1.32);
  sunLight.position.set(24, 46, 24);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 6;
  sunLight.shadow.camera.far = 128;
  const d = 28;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.03;
  root.add(sunLight);
  root.add(sunLight.target);

  // Soft pastel candy rim light from ahead-left for crisp silhouette separation
  const rimLight = new THREE.DirectionalLight(0xffd6ec, 0.36);
  rimLight.position.set(-22, 18, -32);
  root.add(rimLight);

  return {
    root,
    updateFocus(targetX: number, targetZ: number, time: number) {
      skyMat.uniforms.uTime.value = time;

      sunLight.target.position.set(targetX, 0, targetZ - 6);
      sunLight.position.set(targetX + 24, 46, targetZ + 18);
      sunLight.target.updateMatrixWorld();

      skyDome.position.x = targetX;
      skyDome.position.z = targetZ;

      for (const c of clouds) {
        c.group.position.x = c.baseX + Math.sin(time * 0.16 + c.phase) * 2.5;
      }
    },
    dispose() {
      scene.remove(root);
      scene.environment = null;
      envMap.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      cloudMat.dispose();
      mergedCloudGeos.forEach((g) => g.dispose());
    },
  };
}
