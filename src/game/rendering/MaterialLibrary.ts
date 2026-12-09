import * as THREE from 'three';

let cachedVinylBump: THREE.CanvasTexture | null = null;
let cachedKnitBump: THREE.CanvasTexture | null = null;
let cachedBrushedNormal: THREE.CanvasTexture | null = null;
let cachedBrushedRough: THREE.CanvasTexture | null = null;
let cachedIceAlbedo: THREE.CanvasTexture | null = null;
let cachedIceNormal: THREE.CanvasTexture | null = null;
let cachedIceRoughness: THREE.CanvasTexture | null = null;
let cachedFloorAlbedo: THREE.CanvasTexture | null = null;
let cachedFreezeCubeMap: THREE.CanvasTexture | null = null;
let cachedSoftPuffTex: THREE.CanvasTexture | null = null;
let cachedWaterRippleTex: THREE.CanvasTexture | null = null;
let cachedZzzTex: THREE.CanvasTexture | null = null;

const cachedStripeTextures = new Map<string, THREE.CanvasTexture>();
const cachedStaticMaterials = new Map<string, THREE.Material>();

function registerSharedMaterial<T extends THREE.Material>(key: string, mat: T): T {
  mat.userData.sharedCached = true;
  cachedStaticMaterials.set(key, mat);
  return mat;
}

/**
 * Safely disposes geometries & non-shared materials inside an Object3D subtree
 * without corrupting materials cached in MaterialLibrary!
 */
export function disposeObject3DResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh || (obj as THREE.LineSegments).isLineSegments) {
      const m = obj as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mat of mats) {
        if (mat && !mat.userData?.sharedCached) {
          mat.dispose();
        }
      }
    }
  });
}

/**
 * Converts a grayscale height canvas into a true tangent-space RGB Normal Map for crisp PBR micro-surface shading!
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

/**
 * Procedural PBR Micro-Surface Brushed Anisotropic Metal Normal + Roughness maps (cached singleton!).
 */
function ensureBrushedMetalMaps(): { normal: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  if (cachedBrushedNormal && cachedBrushedRough) {
    return { normal: cachedBrushedNormal, roughness: cachedBrushedRough };
  }

  const size = 256;
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hctx = hCanvas.getContext('2d')!;
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d')!;
  rctx.fillStyle = '#383838'; // glossy brushed base (~0.22 roughness)
  rctx.fillRect(0, 0, size, size);

  // Fine directional hairline brushed strokes for realistic anisotropic metal highlights
  for (let y = 0; y < size; y++) {
    const shade = 114 + ((y * 53 + (y % 7) * 19) % 34);
    hctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    hctx.fillRect(0, y, size, 1);

    const rShade = 44 + ((y * 37) % 38);
    rctx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
    rctx.fillRect(0, y, size, 1);
  }
  for (let i = 0; i < 160; i++) {
    const y = (i * 47) % size;
    const x = (i * 89) % size;
    const len = 36 + (i % 70);
    hctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)';
    hctx.fillRect(x, y, len, 1);
  }

  cachedBrushedNormal = heightCanvasToNormalTexture(hCanvas, 2.2, 3, 3);
  cachedBrushedRough = new THREE.CanvasTexture(rCanvas);
  cachedBrushedRough.wrapS = THREE.RepeatWrapping;
  cachedBrushedRough.wrapT = THREE.RepeatWrapping;
  cachedBrushedRough.repeat.set(3, 3);
  return { normal: cachedBrushedNormal, roughness: cachedBrushedRough };
}

/**
 * Fine tactile silicone micro-grain bump texture so soft-vinyl toys catch realistic soft highlights.
 */
export function getSoftVinylBumpMap(): THREE.CanvasTexture {
  if (cachedVinylBump) return cachedVinylBump;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = 120 + ((i * 73 + (i >> 3) * 19) % 18);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  cachedVinylBump = tex;
  return tex;
}

/**
 * Woven wool cable-knit bump map for polar bear scarf & cozy winter fabric accents.
 */
function getKnitBumpMap(): THREE.CanvasTexture {
  if (cachedKnitBump) return cachedKnitBump;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#707070';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#d8d8d8';
  ctx.lineWidth = 4;
  for (let y = 0; y < size; y += 16) {
    for (let x = 0; x < size; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 14);
      ctx.lineTo(x + 8, y + 2);
      ctx.lineTo(x + 14, y + 14);
      ctx.stroke();
    }
  }
  cachedKnitBump = new THREE.CanvasTexture(canvas);
  cachedKnitBump.wrapS = THREE.RepeatWrapping;
  cachedKnitBump.wrapT = THREE.RepeatWrapping;
  cachedKnitBump.repeat.set(4, 2);
  return cachedKnitBump;
}

/**
 * Collector-toy Soft-Vinyl / Sofubi PBR material with cached shader reuse for non-mutated variants!
 */
export function createSoftVinylMaterial(
  color: number,
  options?: {
    roughness?: number;
    clearcoat?: number;
    clearcoatRoughness?: number;
    sheen?: number;
    emissive?: number;
    emissiveIntensity?: number;
    map?: THREE.Texture;
    rimStrength?: number;
    transparent?: boolean;
    opacity?: number;
    unique?: boolean;
  }
): THREE.MeshPhysicalMaterial {
  const canCache = !options?.unique && !options?.map && !options?.transparent;
  const cacheKey = canCache
    ? `vinyl_${color}_${options?.roughness ?? 0.25}_${options?.clearcoat ?? 0.84}_${options?.emissive ?? 0}_${options?.rimStrength ?? 0.26}`
    : '';
  if (canCache) {
    const hit = cachedStaticMaterials.get(cacheKey);
    if (hit) return hit as THREE.MeshPhysicalMaterial;
  }

  const baseCol = new THREE.Color(color);
  const sheenCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.58);

  const mat = new THREE.MeshPhysicalMaterial({
    color: baseCol,
    map: options?.map ?? null,
    bumpMap: getSoftVinylBumpMap(),
    bumpScale: 0.007,
    roughness: options?.roughness ?? 0.25,
    metalness: 0.0,
    clearcoat: options?.clearcoat ?? 0.86,
    clearcoatRoughness: options?.clearcoatRoughness ?? 0.13,
    sheen: options?.sheen ?? 0.58,
    sheenRoughness: 0.44,
    sheenColor: sheenCol,
    envMapIntensity: 1.28,
    emissive: options?.emissive ?? 0x000000,
    emissiveIntensity: options?.emissiveIntensity ?? 0.5,
    transparent: options?.transparent ?? false,
    opacity: options?.opacity ?? 1,
  });

  const rimStrength = options?.rimStrength ?? 0.24;
  if (rimStrength > 0) {
    const rimCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.62);
    mat.customProgramCacheKey = () => `candy_vinyl_rim_${rimStrength.toFixed(2)}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uVinylRimColor = { value: rimCol };
      shader.uniforms.uVinylRimStrength = { value: rimStrength };
      shader.fragmentShader = shader.fragmentShader
        .replace(
          'void main() {',
          'uniform vec3 uVinylRimColor;\nuniform float uVinylRimStrength;\nvoid main() {'
        )
        .replace(
          '#include <opaque_fragment>',
          `
          vec3 vDir = normalize(vViewPosition);
          float ndv = clamp(dot(normalize(normal), vDir), 0.0, 1.0);
          float fres = pow(max(0.001, 1.0 - ndv), 2.6);
          outgoingLight += uVinylRimColor * smoothstep(0.18, 0.88, fres) * uVinylRimStrength;
          #include <opaque_fragment>
          `
        );
    };
  }

  if (canCache) registerSharedMaterial(cacheKey, mat);
  return mat;
}

/**
 * Brushed Anisotropic Machined Metal PBR material (hairline brushed normal + roughness + GGX anisotropy!).
 * Catches true HDR sun highlights cleanly on cleats, rivets, lighthouse trim, and snorkel buckles!
 */
export function createToyMetalMaterial(color = 0xf4d35e): THREE.MeshPhysicalMaterial {
  const key = `metal_${color}`;
  const hit = cachedStaticMaterials.get(key);
  if (hit) return hit as THREE.MeshPhysicalMaterial;

  const { normal, roughness } = ensureBrushedMetalMaps();
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.94,
    roughness: 0.26,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: roughness,
    anisotropy: 0.85,
    anisotropyRotation: 0.35,
    clearcoat: 0.35,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.75,
  });
  return registerSharedMaterial(key, mat);
}

/**
 * Cozy textured cable-knit candy fabric material for scarves & winter accessories.
 */
export function createKnitCandyMaterial(primaryHex: string, secondaryHex = '#ffffff'): THREE.MeshPhysicalMaterial {
  const key = `knit_${primaryHex}_${secondaryHex}`;
  const hit = cachedStaticMaterials.get(key);
  if (hit) return hit as THREE.MeshPhysicalMaterial;

  const tex = createCandyStripeTexture(primaryHex, secondaryHex, 5);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: tex,
    bumpMap: getKnitBumpMap(),
    bumpScale: 0.028,
    roughness: 0.78,
    metalness: 0.0,
    sheen: 0.85,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(0xfff1f5),
    clearcoat: 0.05,
  });
  return registerSharedMaterial(key, mat);
}

/**
 * Translucent glossy gummy-candy material (popsicles, swim rings, snorkel glass).
 */
export function createCandyGummyMaterial(
  color: number,
  options?: { opacity?: number; emissiveIntensity?: number; roughness?: number }
): THREE.MeshPhysicalMaterial {
  const base = new THREE.Color(color);
  return new THREE.MeshPhysicalMaterial({
    color: base,
    emissive: base,
    emissiveIntensity: options?.emissiveIntensity ?? 0.16,
    roughness: options?.roughness ?? 0.08,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.44,
    reflectivity: 0.96,
    envMapIntensity: 1.55,
    transparent: true,
    opacity: options?.opacity ?? 0.86,
  });
}

/**
 * Generates shared crystalline glacial Albedo, Tangent-Space Normal Map, and Micro-Roughness Map.
 */
function ensureCrystalIceTextures(): {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  if (cachedIceAlbedo && cachedIceNormal && cachedIceRoughness) {
    return { albedo: cachedIceAlbedo, normal: cachedIceNormal, roughness: cachedIceRoughness };
  }

  const size = 512;
  const c1 = document.createElement('canvas');
  c1.width = size;
  c1.height = size;
  const ctx = c1.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 256, 24, 256, 256, 310);
  grad.addColorStop(0, '#eefcff');
  grad.addColorStop(0.45, '#a8ecff');
  grad.addColorStop(0.82, '#5ed2ff');
  grad.addColorStop(1, '#26b0f5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  for (let i = -1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 108, 0);
    ctx.lineTo(i * 108 + 42, 0);
    ctx.lineTo(i * 108 - 148, size);
    ctx.lineTo(i * 108 - 190, size);
    ctx.closePath();
    ctx.fill();
  }

  // Height map for tangent-space normal generation + micro-roughness map (scratches are rougher than wet ice!)
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const bctx = hCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d')!;
  rctx.fillStyle = '#141414'; // ultra-smooth polished glacial ice (~0.08 roughness)
  rctx.fillRect(0, 0, size, size);

  // Micro-surface brushed skate streaks & frost pits
  for (let i = 0; i < 180; i++) {
    const x = (i * 83) % size;
    const y = (i * 139) % size;
    const len = 24 + (i % 56);
    const ang = ((i % 7) - 3) * 0.14;
    bctx.strokeStyle = i % 2 === 0 ? '#9c9c9c' : '#646464';
    bctx.lineWidth = 1.5;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bctx.stroke();

    rctx.strokeStyle = '#6c6c6c';
    rctx.lineWidth = 2;
    rctx.beginPath();
    rctx.moveTo(x, y);
    rctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    rctx.stroke();
  }

  const cracks = [
    [[48, 38], [176, 142], [312, 122], [448, 222]],
    [[176, 142], [138, 308], [238, 452]],
    [[312, 122], [386, 286], [316, 462]],
    [[72, 260], [192, 238], [344, 358]],
  ];

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.84)';
  ctx.lineWidth = 3;
  bctx.strokeStyle = '#ececec';
  bctx.lineWidth = 5;
  rctx.strokeStyle = '#969696';
  rctx.lineWidth = 5;
  for (const path of cracks) {
    ctx.beginPath();
    bctx.beginPath();
    rctx.beginPath();
    path.forEach(([x, y], i) => {
      if (i === 0) {
        ctx.moveTo(x, y);
        bctx.moveTo(x, y);
        rctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
        bctx.lineTo(x, y);
        rctx.lineTo(x, y);
      }
    });
    ctx.stroke();
    bctx.stroke();
    rctx.stroke();
  }

  for (let i = 0; i < 84; i++) {
    const x = (i * 97) % size;
    const y = (i * 151) % size;
    const r = 2 + (i % 5);
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  cachedIceAlbedo = new THREE.CanvasTexture(c1);
  cachedIceAlbedo.colorSpace = THREE.SRGBColorSpace;
  cachedIceAlbedo.wrapS = THREE.RepeatWrapping;
  cachedIceAlbedo.wrapT = THREE.RepeatWrapping;

  cachedIceNormal = heightCanvasToNormalTexture(hCanvas, 2.8, 1, 1);

  cachedIceRoughness = new THREE.CanvasTexture(rCanvas);
  cachedIceRoughness.wrapS = THREE.RepeatWrapping;
  cachedIceRoughness.wrapT = THREE.RepeatWrapping;

  return { albedo: cachedIceAlbedo, normal: cachedIceNormal, roughness: cachedIceRoughness };
}

/**
 * Optical Glass-Ice PBR Material with optional true physically-based refraction & chromatic dispersion!
 */
export function createCrystalIceMaterial(
  tint = 0x9be6ff,
  options?: {
    opacity?: number;
    emissive?: number;
    emissiveIntensity?: number;
    opticalGlass?: boolean;
    unique?: boolean;
  }
): THREE.MeshPhysicalMaterial {
  const { albedo, normal, roughness } = ensureCrystalIceTextures();
  const isGlass = Boolean(options?.opticalGlass);
  const canCache = !options?.unique;
  const key = `ice_${tint}_${options?.opacity ?? 0.92}_${isGlass ? 1 : 0}`;
  if (canCache) {
    const hit = cachedStaticMaterials.get(key);
    if (hit) return hit as THREE.MeshPhysicalMaterial;
  }

  const mat = new THREE.MeshPhysicalMaterial({
    color: tint,
    map: albedo,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: roughness,
    roughness: isGlass ? 0.08 : 0.14,
    metalness: 0.03,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.31, // Real ice refractive index!
    reflectivity: 0.98,
    envMapIntensity: 1.55,
    emissive: options?.emissive ?? 0x0284c7,
    emissiveIntensity: options?.emissiveIntensity ?? 0.08,
    transmission: isGlass ? 0.56 : 0.0,
    thickness: isGlass ? 1.4 : 0.0,
    attenuationColor: new THREE.Color(0x0ea5e9),
    attenuationDistance: 2.5,
    dispersion: isGlass ? 0.22 : 0.0,
    transparent: !isGlass && (options?.opacity ?? 0.92) < 1,
    opacity: isGlass ? 1.0 : options?.opacity ?? 0.92,
  });

  if (canCache) registerSharedMaterial(key, mat);
  return mat;
}

/**
 * True Optical Refracting Freeze Ice Cube Material (real physical glass refraction + dispersion IOR 1.31!).
 */
export function createFreezeCubeMaterial(): THREE.MeshPhysicalMaterial {
  const { normal, roughness } = ensureCrystalIceTextures();
  if (!cachedFreezeCubeMap) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#dffaff';
    ctx.fillRect(0, 0, 256, 256);

    const edgeGrad = ctx.createRadialGradient(128, 128, 42, 128, 128, 154);
    edgeGrad.addColorStop(0, 'rgba(210, 248, 255, 0.16)');
    edgeGrad.addColorStop(0.7, 'rgba(170, 236, 255, 0.54)');
    edgeGrad.addColorStop(1, 'rgba(255, 255, 255, 0.94)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, 256, 256);

    cachedFreezeCubeMap = new THREE.CanvasTexture(canvas);
    cachedFreezeCubeMap.colorSpace = THREE.SRGBColorSpace;
  }

  return new THREE.MeshPhysicalMaterial({
    color: 0xdffaff,
    map: cachedFreezeCubeMap,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: roughness,
    roughness: 0.05,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    ior: 1.31,
    transmission: 0.84,
    thickness: 2.2,
    attenuationColor: new THREE.Color(0x38bdf8),
    attenuationDistance: 2.8,
    dispersion: 0.42,
    envMapIntensity: 1.85,
  });
}

export function createCandyStripeTexture(
  primaryHex: string,
  secondaryHex: string,
  stripeCount = 6
): THREE.CanvasTexture {
  const key = `${primaryHex}_${secondaryHex}_${stripeCount}`;
  const existing = cachedStripeTextures.get(key);
  if (existing) return existing;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = secondaryHex;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = primaryHex;
  const step = size / stripeCount;
  for (let i = -stripeCount; i < stripeCount * 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step + step * 0.5, 0);
    ctx.lineTo(i * step + step * 0.5 - size, size);
    ctx.lineTo(i * step - size, size);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.5);
  ctx.lineTo(size, size * 0.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedStripeTextures.set(key, tex);
  return tex;
}

export function createInflatableMaterial(
  primaryHex: string,
  secondaryHex = '#ffffff',
  repeatX = 1,
  repeatY = 1
): THREE.MeshPhysicalMaterial {
  const key = `infl_${primaryHex}_${secondaryHex}_${repeatX}_${repeatY}`;
  const hit = cachedStaticMaterials.get(key);
  if (hit) return hit as THREE.MeshPhysicalMaterial;

  const baseTex = createCandyStripeTexture(primaryHex, secondaryHex, 6);
  const tex = repeatX === 1 && repeatY === 1 ? baseTex : baseTex.clone();
  if (tex !== baseTex) {
    tex.needsUpdate = true;
    tex.repeat.set(repeatX, repeatY);
  }
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: tex,
    bumpMap: getSoftVinylBumpMap(),
    bumpScale: 0.008,
    roughness: 0.16,
    metalness: 0.0,
    clearcoat: 0.96,
    clearcoatRoughness: 0.09,
    sheen: 0.35,
    sheenColor: new THREE.Color(0xffffff),
    envMapIntensity: 1.35,
  });
  return registerSharedMaterial(key, mat);
}

/**
 * Gleaming translucent micro-scratched glacial ice highway material with normal + roughness maps.
 */
export function createGlacierFloorMaterial(): THREE.MeshPhysicalMaterial {
  if (!cachedFloorAlbedo) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#44bef8');
    grad.addColorStop(0.14, '#7fdcff');
    grad.addColorStop(0.5, '#bcf2ff');
    grad.addColorStop(0.86, '#7fdcff');
    grad.addColorStop(1, '#44bef8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    for (let i = -1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 140, 0);
      ctx.lineTo(i * 140 + 42, 0);
      ctx.lineTo(i * 140 - 150, 512);
      ctx.lineTo(i * 140 - 192, 512);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(2, 132, 199, 0.36)';
    ctx.lineWidth = 7;
    ctx.setLineDash([34, 22]);
    for (const lx of [126, 386]) {
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, 512);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let y = 92; y < 512; y += 170) {
      ctx.beginPath();
      ctx.moveTo(212, y + 38);
      ctx.lineTo(256, y);
      ctx.lineTo(300, y + 38);
      ctx.stroke();
    }

    for (let i = 0; i < 120; i++) {
      const bx = (i * 127) % 512;
      const by = (i * 211) % 512;
      const r = 1.4 + (i % 4) * 0.9;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(3, 105, 161, 0.28)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(64, 90);
    ctx.lineTo(155, 165);
    ctx.lineTo(120, 260);
    ctx.moveTo(390, 310);
    ctx.lineTo(445, 395);
    ctx.lineTo(410, 470);
    ctx.stroke();

    cachedFloorAlbedo = new THREE.CanvasTexture(canvas);
    cachedFloorAlbedo.colorSpace = THREE.SRGBColorSpace;
    cachedFloorAlbedo.wrapS = THREE.RepeatWrapping;
    cachedFloorAlbedo.wrapT = THREE.RepeatWrapping;
  }

  const { normal, roughness } = ensureCrystalIceTextures();
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: cachedFloorAlbedo,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: roughness,
    roughness: 0.14,
    metalness: 0.03,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    ior: 1.31,
    envMapIntensity: 1.18,
  });
}

let cachedGlacierShaderMat: THREE.ShaderMaterial | null = null;

/**
 * Polaris-inspired Candy-Polar Glacial Ice Shader (cached singleton, animated underwater caustics!):
 * - Stratified cerulean-aqua ice cleavage planes & micro-fracture normals
 * - Crisp powdery snow caps resting organically ONLY on upward-facing sunlit ledges
 * - Glossy wet sapphire waterline collar & luminous 85%-submerged underwater blue-ice keels with dancing caustics
 * - Backlit vibrant cyan Subsurface Scattering (SSS) on thin ridges + sparkling diamond snow glints!
 */
export function createSculptedGlacierMaterial(): THREE.ShaderMaterial {
  if (cachedGlacierShaderMat) return cachedGlacierShaderMat;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.36, 0.56, -0.74).normalize() },
      uSunColor: { value: new THREE.Color(0xfff6e5) },
      uAmbientSky: { value: new THREE.Color(0x9ce3ff) },
      uSSSColor: { value: new THREE.Color(0x14e8ff) },
      uSkyZenith: { value: new THREE.Color(0x189cff) },
      uSkyHorizon: { value: new THREE.Color(0xdcf7ff) },
      uFogColor: { value: new THREE.Color(0xbfefff) },
    },
    vertexShader: /* glsl */ `
      attribute float aThickness;
      attribute vec3 color;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying vec3 vVertexColor;
      varying float vThickness;

      void main() {
        vLocalPos = position;
        vVertexColor = color;
        vThickness = aThickness;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying vec3 vVertexColor;
      varying float vThickness;

      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uAmbientSky;
      uniform vec3 uSSSColor;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      uniform vec3 uFogColor;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm2D(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 3; i++) {
          v += a * noise2D(p);
          p = rot * p * 2.04 + vec2(17.1, 31.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vWorldNormal);

        // Stratified glacial ice cleavage bands & micro-facet variation
        float strataCoord = vWorldPos.y * 0.65 + fbm2D(vWorldPos.xz * 0.09) * 2.2;
        float strataBands = 0.5 + 0.5 * sin(strataCoord * 4.0);
        float fracture = fbm2D(vWorldPos.xz * 0.32 + vWorldPos.y * 0.24);
        float grain = noise2D(vWorldPos.xz * 3.2 + vWorldPos.y * 2.2);

        vec3 pertN = normalize(N + vec3(fracture - 0.5, (grain - 0.5) * 0.4, strataBands - 0.5) * 0.16);

        // Powdery marshmallow snow ONLY on upward-facing shelves above wet waterline
        float aboveWater = smoothstep(0.35, 1.4, vWorldPos.y);
        float slopeUp = dot(pertN, vec3(0.0, 1.0, 0.0));
        float snowMask = smoothstep(0.52, 0.78, slopeUp + (fracture - 0.5) * 0.16) * aboveWater;

        // Glossy wave-wetted deep aqua-sapphire collar hugging the waterline
        float wetCollar = smoothstep(1.15, 0.15, abs(vWorldPos.y + 0.1)) * (1.0 - snowMask * 0.88);

        // High-saturation Candy-Polar Glacial Ice Palette blended smoothly with per-berg vertex tint!
        vec3 vividBlueIce = mix(vec3(0.03, 0.36, 0.78), vec3(0.18, 0.74, 0.98), strataBands * 0.6 + fracture * 0.4);
        vividBlueIce = mix(vividBlueIce, vVertexColor, 0.48);
        vividBlueIce = mix(vividBlueIce, vec3(0.015, 0.24, 0.58), wetCollar * 0.52);

        // 85% Submerged Underwater Glacial Keel (glows luminous turquoise-cobalt when refracted under ocean!)
        float submerged = smoothstep(0.05, -1.6, vWorldPos.y);
        vec3 keelCol = mix(vec3(0.06, 0.68, 0.90), vec3(0.015, 0.26, 0.58), smoothstep(-0.8, -13.0, vWorldPos.y));
        vividBlueIce = mix(vividBlueIce, keelCol, submerged * 0.78);

        vec3 snowAlbedo = vec3(0.92, 0.97, 1.0);
        vec3 baseAlbedo = mix(vividBlueIce, snowAlbedo, snowMask);

        vec3 L = normalize(uSunDir);
        float NdotL = max(dot(pertN, L), 0.0);
        float wrappedDiff = max((dot(pertN, L) + 0.42) / 1.42, 0.0);
        float ao = mix(0.58, 1.0, clamp(vThickness, 0.0, 1.0));

        vec3 directLight = baseAlbedo * uSunColor * mix(NdotL, wrappedDiff, 1.0 - snowMask * 0.55) * 0.95;
        vec3 skyBounce = baseAlbedo * uAmbientSky * (0.48 + 0.36 * max(pertN.y, 0.0)) * ao;

        // Backlit Candy-Cyan Subsurface Scattering (SSS) glowing through thin crystal ridges!
        vec3 backDir = normalize(L + pertN * 0.45);
        float backScatter = pow(max(clamp(dot(V, -backDir), 0.0, 1.0), 0.0001), 2.4);
        float thinness = (1.0 - clamp(vThickness * 0.72, 0.0, 0.82)) * (1.0 - snowMask * 0.7);
        float rimNdv = clamp(dot(pertN, V), 0.0, 1.0);
        float rimSSS = pow(max(1.0 - rimNdv, 0.0001), 2.3) * 0.45;
        vec3 sss = uSSSColor * (backScatter * 0.95 + rimSSS + wrappedDiff * 0.26) * thinness * 0.75;

        // Wet crystal specular & sunny sky Fresnel reflections
        vec3 H = normalize(L + V);
        float rough = mix(0.14, 0.76, snowMask);
        rough = mix(rough, 0.06, wetCollar);
        float spec = pow(max(dot(pertN, H), 0.0001), mix(135.0, 16.0, rough)) * (1.0 - snowMask * 0.78);

        vec3 R = reflect(-V, pertN);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, clamp(abs(R.y) * 1.25, 0.0, 1.0));
        float fresnel = pow(max(1.0 - rimNdv, 0.0001), 3.8);
        vec3 iceRefl = skyRefl * fresnel * (1.0 - snowMask * 0.84) * (0.48 + wetCollar * 0.42);

        // Sparkling Diamond Snow Micro-Crystal Glints (triggers subtle HDR bloom cleanly!)
        float sparkleCell = hash21(floor(vWorldPos.xz * 18.0 + vWorldPos.y * 14.0));
        float sparkleAlign = pow(max(dot(N, H), 0.0001), 20.0);
        float diamondGlint = step(0.976, sparkleCell) * sparkleAlign * snowMask * 2.1;

        vec3 col = directLight + skyBounce + sss + uSunColor * spec * 0.65 + iceRefl + uSunColor * diamondGlint;

        // Animated Dancing Turquoise Underwater Caustics bathing submerged blue glacier keels!
        if (vWorldPos.y < 0.05) {
          float c1 = noise2D(vWorldPos.xz * 0.65 + vec2(uTime * 0.52, -uTime * 0.36));
          float c2 = noise2D(vWorldPos.xz * 1.15 - vec2(uTime * 0.42, uTime * 0.58));
          float caustic = pow(max(clamp(c1 * c2 * 2.4, 0.0, 1.0), 0.0001), 2.2);
          float cFade = smoothstep(-12.5, -0.35, vWorldPos.y) * smoothstep(0.15, -0.25, vWorldPos.y);
          col += vec3(0.24, 0.96, 1.12) * caustic * cFade * 0.85;
        }

        // Sunny Polar Horizon Fog matching SceneLighting!
        float camDist = length(cameraPosition - vWorldPos);
        float fogT = smoothstep(165.0, 410.0, camDist);
        col = mix(col, uFogColor, fogT);

        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(8.0)), 1.0);
      }
    `,
  });

  cachedGlacierShaderMat = registerSharedMaterial('sculpted_glacier_polaris_shared', mat);
  return cachedGlacierShaderMat;
}

export function updateGlacierShaderTime(time: number): void {
  if (cachedGlacierShaderMat) {
    cachedGlacierShaderMat.uniforms.uTime.value = time;
  }
}

/**
 * GLSL Volumetric Plasma Energy Shader (domain-warped animated plasma + Fresnel rim + HDR bloom energy!).
 * Used for Frost Repair Crystal cores, Golden Sweet-Spot charge auras, and Rainbow Super-Fart shockwaves.
 */
export function createPlasmaShaderMaterial(
  primaryHex: number,
  secondaryHex: number,
  options?: { opacity?: number; intensity?: number; rainbow?: boolean }
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(primaryHex) },
      uColorB: { value: new THREE.Color(secondaryHex) },
      uOpacity: { value: options?.opacity ?? 0.92 },
      uIntensity: { value: options?.intensity ? options.intensity * 1.5 : 2.35 },
      uRainbow: { value: options?.rainbow ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec3 vLocalPos;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uOpacity;
      uniform float uIntensity;
      uniform float uRainbow;
      varying vec3 vLocalPos;
      varying vec3 vNormalW;
      varying vec3 vViewDir;

      vec3 palette(float t) {
        return 0.55 + 0.45 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
      }

      void main() {
        vec3 p = vLocalPos * 2.6;
        float t = uTime * 2.4;

        // 3D domain-warped animated plasma interference field
        float w1 = sin(p.x + t + sin(p.y * 1.6 - t * 0.7));
        float w2 = cos(p.y * 1.4 - t * 1.1 + cos(p.z * 1.8 + t * 0.6));
        float w3 = sin((p.x + p.z) * 1.5 + w1 * 1.2 + t * 0.9);
        float plasma = clamp((w1 + w2 + w3) / 3.0 * 0.5 + 0.5, 0.0, 1.0);
        float filaments = pow(max(abs(sin(plasma * 6.2831 + t * 0.6)), 0.0001), 3.0);

        float ndv = clamp(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.0, 1.0);
        float fresnel = pow(max(0.001, 1.0 - ndv), 2.1);

        vec3 baseCol = mix(uColorA, uColorB, plasma);
        vec3 rainCol = palette(plasma * 0.85 + uTime * 0.55 + fresnel * 0.4);
        vec3 col = mix(baseCol, rainCol, uRainbow);

        // HDR >1.0 core + Fresnel shell drives our UnrealBloomPass organically!
        vec3 hdrCol = clamp(col * (0.65 + filaments * 0.85 + fresnel * 1.45) * uIntensity, vec3(0.0), vec3(8.0));
        float alpha = clamp((0.35 + fresnel * 0.65 + filaments * 0.35) * uOpacity, 0.0, 1.0);
        gl_FragColor = vec4(hdrCol, alpha);
      }
    `,
  });
}

/**
 * Shared GLSL Gerstner Wave + Radial Shockwave Impulse Evaluator (synced 100% with WaterMath.ts!).
 * Used identically by BOTH the Two-Pass Refracting Candy-Polar Ocean AND Instanced Floating Drift-Ice Floes!
 */
const GLSL_CANDY_POLAR_WAVES = /* glsl */ `
  uniform float uTime;
  uniform vec4 uImpulses[8];

  vec3 evaluatePolarWaves(vec2 xz, float ampScale, out vec3 outNormal, out float outCrest) {
    vec3 disp = vec3(0.0);
    vec3 tanX = vec3(1.0, 0.0, 0.0);
    vec3 tanZ = vec3(0.0, 0.0, 1.0);
    float crestAccum = 0.0;

    // 4 Gerstner directional swells synced with WaterMath.ts (gentle ±0.14m so waves never clip solid y=0 ice!)
    vec4 waves[4];
    waves[0] = vec4( 0.19,  0.13, 0.068, 1.62);
    waves[1] = vec4( 0.28, -0.11, 0.046, 1.98);
    waves[2] = vec4( 0.18,  0.36, 0.026, 2.35);
    waves[3] = vec4(-0.35,  0.44, 0.016, 2.85);

    for (int i = 0; i < 4; i++) {
      vec2 kVec = waves[i].xy;
      float kLen = length(kVec);
      vec2 dir = kVec / max(kLen, 0.0001);
      float amp = waves[i].z * ampScale;
      float phase = dot(kVec, xz) - waves[i].w * uTime;
      float s = sin(phase);
      float co = cos(phase);

      // Horizontal Gerstner orbital pinch + vertical lift!
      float horiz = amp * 0.72;
      disp.x += dir.x * horiz * co;
      disp.y += amp * s;
      disp.z += dir.y * horiz * co;

      float ka = kLen * amp;
      tanX += vec3(-dir.x * dir.x * ka * s, kVec.x * amp * co, -dir.x * dir.y * ka * s);
      tanZ += vec3(-dir.x * dir.y * ka * s, kVec.y * amp * co, -dir.y * dir.y * ka * s);
      crestAccum += max(s, 0.0) * (i < 2 ? 0.34 : 0.18);
    }

    // Dynamic Radial Shockwave Impulses (raft splashes, mine explosions, duck bounces, orca breaches!)
    float shockFoam = 0.0;
    for (int j = 0; j < 8; j++) {
      vec4 imp = uImpulses[j];
      float age = uTime - imp.z;
      if (age > 0.0 && age < 6.5 && imp.w > 0.01) {
        vec2 delta = xz - imp.xy;
        float dist = length(delta);
        vec2 rDir = delta / max(dist, 0.001);

        float front = age * 9.5;
        float spread = 1.9 + age * 0.75;
        float dFront = dist - front;
        float env = exp(-(dFront * dFront) / (spread * spread)) * exp(-age * 0.58) * exp(-dist * 0.045);

        float h = imp.w * 0.14 * env * sin(dFront * 2.6);
        float dhdr = imp.w * 0.14 * env * cos(dFront * 2.6) * 2.6;
        disp.y += h;
        disp.xz -= rDir * (h * 0.32);
        tanX.y += rDir.x * dhdr;
        tanZ.y += rDir.y * dhdr;
        shockFoam += env * imp.w * 0.95;
      }
    }

    outNormal = normalize(cross(tanZ, tanX));
    outCrest = clamp(crestAccum + shockFoam, 0.0, 1.5);
    return disp;
  }
`;

export interface PolarOceanMaterialHandle {
  material: THREE.ShaderMaterial;
  uniforms: {
    uTime: { value: number };
    uImpulses: { value: THREE.Vector4[] };
    uRefractionTex: { value: THREE.Texture | null };
    uDepthTex: { value: THREE.DepthTexture | null };
    uHasRefraction: { value: number };
    uCameraNear: { value: number };
    uCameraFar: { value: number };
    uWaterClarity: { value: number };
  };
  triggerImpulse: (x: number, z: number, timeSec: number, amplitude?: number) => void;
}

/**
 * Polaris-Inspired Two-Pass Depth-Refracting Candy-Polar Waterpark Ocean Shader!
 * - True 4-octave Gerstner swells + 8 radial splash shockwaves + high-frequency FBM capillary ripples
 * - True Screen-Space Refraction + DepthTexture Linearization + Foreground Above-Water Guard
 * - Beer-Lambert Exponential Depth Absorption revealing luminous submerged blue glacial ice keels in crystal-clear
 *   waterpark aqua shallow zones -> transitioning smoothly to deep vibrant polar sapphire!
 * - Organic Depth-Driven Surging Contact Foam hugging every cliff, iceberg, track wall, and ice-water shoreline!
 */
export function createWaterparkOceanMaterial(): PolarOceanMaterialHandle {
  const impulseArray = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -999, 0));
  let impulseCursor = 0;

  const uniforms = {
    uTime: { value: 0 },
    uImpulses: { value: impulseArray },
    uRefractionTex: { value: null as THREE.Texture | null },
    uDepthTex: { value: null as THREE.DepthTexture | null },
    uHasRefraction: { value: 0.0 },
    uCameraNear: { value: 0.4 },
    uCameraFar: { value: 560.0 },
    uWaterClarity: { value: 1.38 },
    // High-Saturation Sunny Candy Polar Waterpark Palette (linear RGB via THREE.Color!)
    uShallowColor: { value: new THREE.Color(0x16e4f7) },
    uMidColor: { value: new THREE.Color(0x0694e6) },
    uDeepColor: { value: new THREE.Color(0x023e8f) },
    uSssColor: { value: new THREE.Color(0x2cfbe8) },
    uSkyZenith: { value: new THREE.Color(0x1a9fff) },
    uSkyHorizon: { value: new THREE.Color(0xdcf8ff) },
    uSunDir: { value: new THREE.Vector3(0.36, 0.56, -0.74).normalize() },
    uSunColor: { value: new THREE.Color(0xfff5e2) },
    uFogColor: { value: new THREE.Color(0xbfefff) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vFoamCrest;
      varying vec4 vClipPos;

      ${GLSL_CANDY_POLAR_WAVES}

      void main() {
        vec3 baseWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        float distOrigin = length(baseWorld.xz - vec2(78.0, -148.0));
        float edgeDamp = 1.0 - smoothstep(260.0, 360.0, distOrigin);

        vec3 waveN;
        float crest;
        vec3 disp = evaluatePolarWaves(baseWorld.xz, edgeDamp, waveN, crest);

        vWorldPos = baseWorld + disp;
        vWaveNormal = waveN;
        vFoamCrest = crest;
        vClipPos = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
        gl_Position = vClipPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uRefractionTex;
      uniform sampler2D uDepthTex;
      uniform float uHasRefraction;
      uniform float uCameraNear;
      uniform float uCameraFar;
      uniform float uWaterClarity;

      uniform vec3 uShallowColor;
      uniform vec3 uMidColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSssColor;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uFogColor;
      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vFoamCrest;
      varying vec4 vClipPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm2D(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 3; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.04 + vec2(17.1, 31.7);
          a *= 0.5;
        }
        return v;
      }

      float voronoiCaustic(vec2 p) {
        vec2 n = floor(p);
        vec2 f = fract(p);
        float minD1 = 8.0;
        float minD2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            float h = hash21(n + g);
            vec2 o = 0.5 + 0.42 * sin(uTime * 1.25 + 6.2831 * vec2(h, fract(h * 17.3)));
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < minD1) {
              minD2 = minD1;
              minD1 = d;
            } else if (d < minD2) {
              minD2 = d;
            }
          }
        }
        float edge = clamp(1.0 - (sqrt(max(minD2, 0.0)) - sqrt(max(minD1, 0.0))) * 2.2, 0.0, 1.0);
        return pow(max(edge, 0.0001), 3.0);
      }

      float linearizeDepth(float d) {
        float cd = clamp(d, 0.0001, 0.9999);
        float zNdc = cd * 2.0 - 1.0;
        float denom = max(uCameraFar + uCameraNear - zNdc * (uCameraFar - uCameraNear), 0.0001);
        return (2.0 * uCameraNear * uCameraFar) / denom;
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        vec3 V = normalize(cameraPosition - vWorldPos);
        float camDist = length(cameraPosition - vWorldPos);
        float detailFade = 1.0 - smoothstep(42.0, 210.0, camDist);

        // Multi-layer high-frequency capillary FBM surface ripples (inspired by Polaris!)
        vec2 uvA = wp * 0.44 + vec2(uTime * 0.34, uTime * 0.21);
        vec2 uvB = wp * 1.45 - vec2(uTime * 0.52, -uTime * 0.32);
        float r1 = fbm2D(uvA);
        float r2 = vnoise(uvB * 2.2);
        float r1b = fbm2D(uvA + vec2(5.2, 1.7));
        float r2b = vnoise(uvB * 2.2 + vec2(3.1, 4.4));

        vec3 microN = vec3(
          (r1 - 0.5) * 0.30 + (r2 - 0.5) * 0.16,
          0.0,
          (r1b - 0.5) * 0.30 + (r2b - 0.5) * 0.16
        );
        vec3 N = normalize(vWaveNormal + microN * detailFade);

        // =========================================================================
        // TWO-PASS SCREEN-SPACE DEPTH REFRACTION + BEER-LAMBERT EXTINCTION!
        // Shows 85% submerged glowing blue glacier roots & genuine shallow->deep gradient!
        // =========================================================================
        float opticalWaterDepth = 16.0;
        vec3 underwaterColor = mix(uMidColor, uDeepColor, 0.48);

        if (uHasRefraction > 0.5) {
          float safeW = max(abs(vClipPos.w), 0.0001);
          vec2 screenUv = (vClipPos.xy / safeW) * 0.5 + 0.5;
          vec2 refractOffset = N.xz * (0.044 / max(camDist * 0.055, 1.0));
          vec2 refrUv = clamp(screenUv + refractOffset, 0.002, 0.998);

          float surfaceLinearZ = linearizeDepth(gl_FragCoord.z);
          float underLinearZ = linearizeDepth(texture2D(uDepthTex, refrUv).x);

          // Foreground above-water guard: never let objects above water bleed into refraction!
          if (underLinearZ < surfaceLinearZ) {
            refrUv = clamp(screenUv, 0.002, 0.998);
            underLinearZ = linearizeDepth(texture2D(uDepthTex, refrUv).x);
          }

          opticalWaterDepth = clamp(underLinearZ - surfaceLinearZ, 0.0, 120.0);
          vec3 refractedScene = clamp(texture2D(uRefractionTex, refrUv).rgb, vec3(0.0), vec3(4.0));

          // Beer-Lambert Exponential Depth Absorption tuned for crystal-clear Candy Polar Waterpark clarity!
          float clarityScale = 0.088 / max(uWaterClarity, 0.3);
          vec3 transmittance = exp(-vec3(0.32, 0.068, 0.038) * opticalWaterDepth * clarityScale * 4.4);
          float midBlend = 1.0 - exp(-opticalWaterDepth * clarityScale * 1.45);
          float abyssBlend = 1.0 - exp(-opticalWaterDepth * clarityScale * 0.52);

          vec3 waterVolume = mix(uShallowColor, uMidColor, clamp(midBlend, 0.0, 1.0));
          waterVolume = mix(waterVolume, uDeepColor, clamp(abyssBlend * abyssBlend, 0.0, 1.0));

          // Preserve vivid refracted submerged blue glacier keels in shallow/mid water!
          underwaterColor = refractedScene * transmittance + waterVolume * (1.0 - transmittance * 0.80);
        }

        // Dual-layer refracted Voronoi caustics glowing across shallow ledges & calm waterpark basins!
        if (detailFade > 0.02) {
          vec2 caustP = wp * 0.30 + N.xz * 0.55;
          float c1 = voronoiCaustic(caustP + vec2(uTime * 0.14, -uTime * 0.11));
          float c2 = voronoiCaustic(caustP * 1.44 - vec2(uTime * 0.12, uTime * 0.16));
          float caust = clamp(c1 * 0.65 + c2 * 0.42, 0.0, 1.0);
          float shallowCaustBoost = mix(0.28, 1.12, smoothstep(14.0, 1.0, opticalWaterDepth));
          underwaterColor += vec3(0.30, 0.95, 1.08) * caust * 0.34 * shallowCaustBoost * detailFade;
        }

        // Backlit Turquoise/Jade Wave-Crest Subsurface Scattering (SSS)!
        vec3 L = normalize(uSunDir);
        float sunBack = pow(max(clamp(dot(V, -normalize(L + N * 0.48)), 0.0, 1.0), 0.0001), 2.8);
        float crestLift = clamp(vFoamCrest * 0.65 + 0.2, 0.0, 1.2);
        underwaterColor += uSssColor * (sunBack * 0.72 + 0.16) * crestLift * 0.34;

        // Schlick Fresnel Sunny Polar Sky Reflection
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = 0.025 + 0.975 * pow(max(1.0 - ndv, 0.0001), 4.6);
        vec3 R = reflect(-V, N);
        R.y = max(R.y, 0.02);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, clamp(R.y * 1.32, 0.0, 1.0));

        vec3 col = mix(underwaterColor, skyRefl, clamp(fresnel * 0.68, 0.0, 0.76));

        // Dual-lobe HDR Diamond Solar Glints (high luminance triggers selective UnrealBloom cleanly!)
        vec3 H = normalize(L + V);
        float ndh = max(0.001, dot(N, H));
        float broadSpec = pow(ndh, 46.0) * 0.30;
        float glitterSpec = pow(ndh, 340.0) * 3.4 * (0.45 + 0.55 * detailFade);
        col += uSunColor * (broadSpec + glitterSpec);

        // =========================================================================
        // ORGANIC DEPTH-DRIVEN SURGING CONTACT FOAM (ZERO CLIPPING POLYGONS!)
        // Crisp lacy shoreline collar hugging cliffs, icebergs, & track banks while
        // keeping shallow underwater blue glacier shelves crystal-clear turquoise!
        // =========================================================================
        float foamNoise = fbm2D(wp * 0.96 + vec2(uTime * 0.24, -uTime * 0.19));
        float fineBubbles = vnoise(wp * 4.4 - uTime * 0.42);
        float surgeWave = 0.16 * sin(uTime * 2.1 + wp.x * 0.45 + wp.y * 0.45);
        float depthCollar = smoothstep(0.95, 0.08, opticalWaterDepth + surgeWave) * uHasRefraction;
        float shorelineFoam = smoothstep(0.32, 0.78, depthCollar * (0.48 + 0.88 * foamNoise));
        float crestFoam = smoothstep(0.80, 1.26, vFoamCrest + (foamNoise - 0.5) * 0.36) * 0.62 * detailFade;
        float foamMask = clamp(max(shorelineFoam * 0.90, crestFoam) * (0.65 + 0.40 * fineBubbles), 0.0, 0.92);

        col = mix(col, vec3(0.96, 0.995, 1.0), foamMask);

        // Sunny Polar Horizon Fog matching SceneLighting!
        float fogT = smoothstep(165.0, 410.0, camDist);
        col = mix(col, uFogColor, fogT);

        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(8.0)), 1.0);
      }
    `,
  });

  return {
    material,
    uniforms,
    triggerImpulse(x: number, z: number, timeSec: number, amplitude = 1.0) {
      impulseArray[impulseCursor].set(x, z, timeSec, amplitude);
      impulseCursor = (impulseCursor + 1) % 8;
    },
  };
}

/**
 * Instanced Buoyant Polar Pack-Ice & Pancake Floe Shader (synced 100% with Candy-Polar Gerstner Waves!).
 * Renders 110 bobbing open-sea ice floes outside the track in 1 single draw call!
 */
export function createFloatingSeaIceMaterial(sharedImpulses: THREE.Vector4[]): {
  material: THREE.ShaderMaterial;
  uniforms: { uTime: { value: number } };
} {
  const uniforms = {
    uTime: { value: 0 },
    uImpulses: { value: sharedImpulses },
    uSunDir: { value: new THREE.Vector3(0.36, 0.56, -0.74).normalize() },
    uSunColor: { value: new THREE.Color(0xfff6e5) },
    uAmbientSky: { value: new THREE.Color(0x9ce3ff) },
    uSSSColor: { value: new THREE.Color(0x14e8ff) },
    uFogColor: { value: new THREE.Color(0xbfefff) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aFloeMeta; // x: worldX, y: worldZ, z: radiusScale, w: yaw
      attribute float aRim;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vLocalY;
      varying float vRim;

      ${GLSL_CANDY_POLAR_WAVES}

      void main() {
        vec2 centerXZ = aFloeMeta.xy;
        float sizeScale = aFloeMeta.z;
        float yaw = aFloeMeta.w;

        float damp = mix(1.0, 0.72, clamp((sizeScale - 1.2) / 6.0, 0.0, 1.0));
        vec3 waveN;
        float crest;
        vec3 waveDisp = evaluatePolarWaves(centerXZ, damp, waveN, crest);

        vec3 upAxis = normalize(mix(vec3(0.0, 1.0, 0.0), waveN, 0.65));
        vec3 yawFwd = vec3(sin(yaw), 0.0, cos(yaw));
        vec3 rightAxis = normalize(cross(yawFwd, upAxis));
        vec3 fwdAxis = cross(upAxis, rightAxis);

        float heightScale = mix(0.75, 1.55, clamp(sizeScale / 6.5, 0.0, 1.0));
        vec3 scaled = vec3(position.x * sizeScale, position.y * heightScale, position.z * sizeScale);
        vLocalY = scaled.y;
        vRim = aRim;

        vec3 rotated = rightAxis * scaled.x + upAxis * scaled.y + fwdAxis * scaled.z;
        vec3 worldCenter = vec3(centerXZ.x + waveDisp.x, -0.32 + waveDisp.y, centerXZ.y + waveDisp.z);
        vWorldPos = worldCenter + rotated;
        vWorldNormal = normalize(rightAxis * normal.x + upAxis * normal.y + fwdAxis * normal.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vLocalY;
      varying float vRim;

      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uAmbientSky;
      uniform vec3 uSSSColor;
      uniform vec3 uFogColor;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        float snowTop = smoothstep(0.45, 0.80, N.y) * smoothstep(-0.02, 0.10, vLocalY);
        vec3 edgeIce = mix(vec3(0.08, 0.52, 0.84), vec3(0.36, 0.84, 0.98), vRim);
        vec3 keelIce = vec3(0.03, 0.48, 0.72);
        vec3 snowDeck = mix(vec3(0.90, 0.96, 1.0), vec3(0.98, 0.99, 1.0), vRim);

        vec3 albedo = mix(edgeIce, snowDeck, snowTop);
        albedo = mix(keelIce, albedo, smoothstep(-0.24, 0.04, vLocalY));

        float NdotL = max(dot(N, L), 0.0);
        vec3 direct = albedo * uSunColor * NdotL * 0.82;
        vec3 ambient = albedo * uAmbientSky * (0.52 + 0.34 * max(N.y, 0.0));

        float backRim = pow(max(clamp(dot(V, -L), 0.0, 1.0), 0.0001), 2.4) * (1.0 - snowTop * 0.65);
        vec3 sss = uSSSColor * (backRim * 0.65 + vRim * 0.22) * 0.58;

        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0001), 64.0) * (1.0 - snowTop * 0.75);

        vec3 col = direct + ambient + sss + uSunColor * spec * 0.5;
        float camDist = length(cameraPosition - vWorldPos);
        float fogT = smoothstep(165.0, 410.0, camDist);
        col = mix(col, uFogColor, fogT);

        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(8.0)), 1.0);
      }
    `,
  });

  return { material, uniforms };
}

export function createArchBannerTexture(
  label: string,
  topHex: string,
  bottomHex: string,
  textHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 192);
  grad.addColorStop(0, topHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 192);

  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  ctx.beginPath();
  ctx.roundRect(18, 14, 476, 56, 28);
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 172);

  const fontSize = label.length > 10 ? 52 : label.length > 6 ? 68 : 88;
  ctx.font = `900 ${fontSize}px "Arial Black", "PingFang SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = fontSize >= 70 ? 14 : 10;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.strokeText(label, 256, 102, 464);
  ctx.fillStyle = textHex;
  ctx.fillText(label, 256, 102, 464);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function getSoftPuffTexture(): THREE.CanvasTexture {
  if (cachedSoftPuffTex) return cachedSoftPuffTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 58, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.85, 'rgba(255, 255, 255, 0.35)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  cachedSoftPuffTex = new THREE.CanvasTexture(canvas);
  cachedSoftPuffTex.colorSpace = THREE.SRGBColorSpace;
  return cachedSoftPuffTex;
}

/**
 * Painterly frothy concentric white water-wake ripple texture (inspired by Fart Together water wakes!).
 */
export function getWaterRippleTexture(): THREE.CanvasTexture {
  if (cachedWaterRippleTex) return cachedWaterRippleTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Soft translucent turquoise-white water foam glow
  const glow = ctx.createRadialGradient(cx, cy, 32, cx, cy, 122);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0)');
  glow.addColorStop(0.5, 'rgba(230, 252, 255, 0.24)');
  glow.addColorStop(0.82, 'rgba(255, 255, 255, 0.42)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Three painterly organic broken foam rings
  const ringSpecs = [
    { r: 102, w: 12, alpha: 0.94, wobble: 5.5, phase: 0.2 },
    { r: 74, w: 9, alpha: 0.78, wobble: 4.5, phase: 1.8 },
    { r: 46, w: 6, alpha: 0.56, wobble: 3.5, phase: 3.4 },
  ];
  for (const ring of ringSpecs) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${ring.alpha})`;
    ctx.lineWidth = ring.w;
    ctx.lineCap = 'round';
    for (let arc = 0; arc < 4; arc++) {
      const startA = arc * (Math.PI * 0.5) + ring.phase * 0.35;
      const endA = startA + Math.PI * 0.38;
      ctx.beginPath();
      for (let s = 0; s <= 18; s++) {
        const a = startA + ((endA - startA) * s) / 18;
        const rr = ring.r + Math.sin(a * 5 + ring.phase) * ring.wobble;
        const px = cx + Math.cos(a) * rr;
        const py = cy + Math.sin(a) * rr;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  // Scattered crisp foam droplets along outer wake crest
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + (i % 3) * 0.14;
    const rr = 60 + ((i * 23) % 54);
    const dotR = 2.5 + (i % 4) * 1.4;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.45 + (i % 3) * 0.18})`;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, dotR, 0, Math.PI * 2);
    ctx.fill();
  }

  cachedWaterRippleTex = new THREE.CanvasTexture(canvas);
  cachedWaterRippleTex.colorSpace = THREE.SRGBColorSpace;
  return cachedWaterRippleTex;
}

/**
 * Cute cartoon sleeping "Zzz" bubble sprite texture for snoozing fat walrus herds!
 */
export function getZzzBubbleTexture(): THREE.CanvasTexture {
  if (cachedZzzTex) return cachedZzzTex;
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const letters = [
    { txt: 'Z', x: 46, y: 84, size: 34 },
    { txt: 'z', x: 84, y: 62, size: 42 },
    { txt: 'Z', x: 120, y: 38, size: 52 },
  ];
  for (const item of letters) {
    ctx.font = `900 ${item.size}px "Arial Black", sans-serif`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeText(item.txt, item.x, item.y);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(item.txt, item.x, item.y);
  }

  cachedZzzTex = new THREE.CanvasTexture(canvas);
  cachedZzzTex.colorSpace = THREE.SRGBColorSpace;
  return cachedZzzTex;
}
