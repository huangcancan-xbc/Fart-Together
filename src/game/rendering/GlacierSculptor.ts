import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function pseudoNoise3(x: number, y: number, z: number, seed: number): number {
  const s = seed * 1.713;
  return (
    Math.sin(x * 1.45 + y * 0.85 + s) * Math.cos(z * 1.35 - y * 0.6 + s * 0.7) * 0.52 +
    Math.sin(x * 3.1 - z * 2.7 + s * 1.9) * 0.28 +
    Math.cos(y * 2.9 + x * 1.9 + z * 2.2 - s) * 0.2
  );
}

/**
 * Converts a displaced glacier geometry into a crisp flat-faceted polar sculpture
 * carrying `color`, `uv`, and `aThickness` (for Polaris-inspired backlit cyan subsurface scattering!).
 */
function finalizeGlacierFacets(
  indexedGeo: THREE.BufferGeometry,
  minY: number,
  maxY: number,
  options?: { snowThreshold?: number; tintColor?: THREE.Color }
): THREE.BufferGeometry {
  const geo = indexedGeo.index ? indexedGeo.toNonIndexed() : indexedGeo.clone();
  geo.computeVertexNormals();

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const thickness = new Float32Array(count);

  const deepKeel = new THREE.Color(0x0265b8);
  const midTeal = new THREE.Color(0x16b8eb);
  const iceCyan = options?.tintColor ? options.tintColor.clone() : new THREE.Color(0x7be4ff);
  const brightFrost = new THREE.Color(0xdcf8ff);
  const snowWhite = new THREE.Color(0xf8feff);
  const c = new THREE.Color();

  const spanY = Math.max(0.1, maxY - Math.max(0, minY));
  const snowMinNy = options?.snowThreshold ?? 0.56;

  for (let i = 0; i < count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const ny = (norm.getY(i) + norm.getY(i + 1) + norm.getY(i + 2)) / 3;
    const nx = (norm.getX(i) + norm.getX(i + 1) + norm.getX(i + 2)) / 3;

    const hT = THREE.MathUtils.clamp(cy / spanY, 0, 1);
    const strata = Math.sin(cy * 2.1 + cx * 0.3 + cz * 0.3) * 0.07;
    const facetSun = THREE.MathUtils.clamp(nx * 0.1 + strata, -0.09, 0.11);

    if (cy < -0.15) {
      // Deep submerged blue-turquoise underwater keel (refracts vividly beneath ocean surface!)
      const dT = THREE.MathUtils.clamp(-cy / Math.max(2, -minY), 0, 1);
      c.copy(midTeal).lerp(deepKeel, dT * 0.85);
    } else if (hT < 0.35) {
      c.copy(midTeal).lerp(iceCyan, hT / 0.35);
    } else if (hT < 0.8) {
      c.copy(iceCyan).lerp(brightFrost, (hT - 0.35) / 0.45);
    } else {
      c.copy(brightFrost);
    }

    if (ny > snowMinNy && cy > 0.65) {
      const snowBlend = THREE.MathUtils.clamp(((ny - snowMinNy) / (1 - snowMinNy)) * 1.15, 0, 1);
      c.lerp(snowWhite, snowBlend);
    } else {
      c.offsetHSL(0, 0, facetSun);
    }

    // Thin ridges & high crests scatter bright cyan SSS light; deep thick bases stay dense!
    const ridgeThin = cy < 0 ? 0.92 : THREE.MathUtils.clamp(1.0 - hT * 0.62 - Math.abs(ny) * 0.15, 0.18, 0.96);

    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = c.r;
      colors[(i + k) * 3 + 1] = c.g;
      colors[(i + k) * 3 + 2] = c.b;
      thickness[i + k] = ridgeThin;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aThickness', new THREE.BufferAttribute(thickness, 1));
  if (!geo.attributes.uv) {
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.25;
      uvs[i * 2 + 1] = pos.getY(i) * 0.25;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  return geo;
}

/**
 * Sculpts a dramatic multi-faceted polar obstacle iceberg with BOTH an angular above-water crystal pinnacle
 * AND an authentic bulging 85%-submerged underwater glacial blue-ice keel (refracts vividly under water!).
 */
export function buildSculptedIcebergGeometry(
  radius: number,
  height: number,
  seed: number,
  tintHex = 0x7ce6ff
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tintColor = new THREE.Color(tintHex);
  const keelDepth = Math.max(7.5, height * 1.85);

  // 1. Primary sculpted crystalline monolith + deep bulging underwater keel (inspired by Polaris!)
  const main = new THREE.CylinderGeometry(1, 1, 1, 18, 14, false);
  const p = main.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i);
    const vy = p.getY(i); // [-0.5 .. +0.5]
    const vz = p.getZ(i);
    const t = vy + 0.5; // [0 = bottom of underwater keel .. 1 = summit peak]
    const ang = Math.atan2(vz, vx);
    const rCap = Math.hypot(vx, vz);

    let worldY: number;
    let profileScale: number;
    if (t >= 0.5) {
      const u = (t - 0.5) / 0.5; // [0..1] above waterline
      worldY = u * height;
      const waveNotch = 1.0 - 0.1 * Math.exp(-Math.pow((u - 0.06) / 0.07, 2));
      profileScale = (1.02 - Math.pow(u, 1.18) * 0.78) * waveNotch;
    } else {
      const d = (0.5 - t) / 0.5; // [0..1] deep submerged blue ice root!
      worldY = -d * keelDepth;
      // Authentic underwater keel bulges ~1.36x wider into luminous terraced blue roots before tapering!
      const bulge = Math.sin(Math.min(d * 1.25, 1.0) * Math.PI) * 0.36;
      const terrace = 0.06 * Math.sin(d * 14.0);
      const bottomTaper = 1.0 - Math.pow(d, 2.8) * 0.65;
      profileScale = (1.0 + bulge + terrace) * bottomTaper;
    }

    const n = pseudoNoise3(Math.cos(ang) * 1.5, worldY * 0.22, Math.sin(ang) * 1.5, seed);
    const planes = 0.88 + 0.16 * Math.cos(ang * 3 + seed) + 0.1 * Math.sin(ang * 5 - seed * 1.7);
    const radScale = radius * profileScale * planes * (0.94 + n * 0.2);

    const leanScale = worldY > 0 ? (worldY / Math.max(1, height)) * 0.2 * radius : 0;
    const fx = vx * radScale + Math.sin(seed) * leanScale;
    const fz = vz * radScale + Math.cos(seed * 1.3) * leanScale;

    if (t > 0.96) {
      worldY += (1 - rCap) * height * 0.16;
    }
    p.setXYZ(i, fx, worldY, fz);
  }
  parts.push(finalizeGlacierFacets(main, -keelDepth, height, { snowThreshold: 0.54, tintColor }));
  main.dispose();

  // 2. Two cleaved crystalline side-crags jutting out at dynamic glacial fracture angles
  for (let k = 0; k < 2; k++) {
    const crag = new THREE.IcosahedronGeometry(1, 1);
    const cp = crag.attributes.position as THREE.BufferAttribute;
    const cragAng = seed * 1.7 + k * 2.25;
    const cragR = radius * (0.48 + k * 0.08);
    const cragH = height * (0.54 - k * 0.12);
    const ox = Math.cos(cragAng) * radius * 0.52;
    const oz = Math.sin(cragAng) * radius * 0.52;

    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i);
      const y = cp.getY(i);
      const z = cp.getZ(i);
      const hN = (y + 1) * 0.5;
      const n = pseudoNoise3(x * 2.1, y * 1.8, z * 2.1, seed + 13 + k * 7);
      const taper = Math.max(0.18, 1 - hN * 0.72);
      cp.setXYZ(
        i,
        ox + x * cragR * taper * (1 + n * 0.22) + Math.cos(cragAng) * hN * 0.4,
        hN * cragH - 1.2,
        oz + z * cragR * taper * (1 + n * 0.22) + Math.sin(cragAng) * hN * 0.4
      );
    }
    parts.push(finalizeGlacierFacets(crag, -1.2, cragH, { snowThreshold: 0.58, tintColor }));
    crag.dispose();
  }

  const merged = mergeGeometries(parts, false)!;
  parts.forEach((g) => g.dispose());
  return merged;
}

/**
 * Generates floating glacial brash-ice chunks scattered organically around an iceberg's waterline.
 */
export function buildWaterlineBrashIceGeometry(radius: number, seed: number): THREE.BufferGeometry {
  const chunks: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + seed * 0.7 + Math.sin(i * 3 + seed) * 0.25;
    const dist = radius * (1.04 + ((i * 37 + seed) % 10) * 0.03);
    const sz = 0.26 + ((i * 17 + seed) % 5) * 0.08;
    const g = new THREE.DodecahedronGeometry(sz, 0);
    g.scale(1.35, 0.48, 1.05);
    g.rotateY(ang + i);
    g.translate(Math.cos(ang) * dist, -0.08, Math.sin(ang) * dist);
    chunks.push(finalizeGlacierFacets(g, -0.35, 0.24, { snowThreshold: 0.45 }));
    g.dispose();
  }
  const merged = mergeGeometries(chunks, false)!;
  chunks.forEach((g) => g.dispose());
  return merged;
}

/**
 * Sculpts a realistic tabular polar glacier cliff monolith with a CLEAN FLAT SNOW PLATEAU TOP
 * (so igloos, snowmen & umbrellas rest squarely without sinking or hovering!)
 * AND a deep bulging 85%-submerged underwater glacial blue-ice root down to -13m!
 */
export function buildSculptedCliffGeometry(
  radius: number,
  height: number,
  seed: number
): THREE.BufferGeometry {
  const keelDepth = 13.0;
  const geo = new THREE.CylinderGeometry(1, 1, 1, 14, 12, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i); // [-0.5 .. +0.5]
    const vz = pos.getZ(i);
    const t = vy + 0.5;
    const r = Math.hypot(vx, vz);
    const ang = Math.atan2(vz, vx);

    let worldY: number;
    let profileScale: number;

    if (t >= 0.46) {
      const u = (t - 0.46) / 0.54; // [0..1] above sea level -> height - 0.5
      worldY = u * (height - 0.5);
      // Above-water cliff tapers cleanly inward slightly so it NEVER pokes onto nearby rails!
      const cornice = u > 0.88 ? 1.03 : 1.0;
      profileScale = (1.02 - u * 0.14) * cornice;
    } else {
      const d = (0.46 - t) / 0.46; // [0..1] deep underwater glacial keel
      worldY = -d * keelDepth;
      // Luminous bulging underwater terraced blue ice root visible through crystal-clear water!
      const bulge = Math.sin(Math.min(d * 1.28, 1.0) * Math.PI) * 0.34;
      const terrace = 0.05 * Math.sin(d * 14.0);
      const bottomTaper = 1.0 - Math.pow(d, 3.0) * 0.58;
      profileScale = (1.02 + bulge + terrace) * bottomTaper;
    }

    let fx = vx * radius;
    let fz = vz * radius;
    if (r > 0.15) {
      const rockStep = Math.sin(ang * 3 + seed) * 0.1 + Math.cos(ang * 5 - seed * 1.3) * 0.06;
      const vertFracture = Math.sin(t * Math.PI * 3.0 + ang * 2 + seed) * 0.045;
      const radMult = profileScale * (1 + rockStep + vertFracture);
      fx *= radMult;
      fz *= radMult;
    }

    pos.setXYZ(i, fx, worldY, fz);
  }

  const painted = finalizeGlacierFacets(geo, -keelDepth, height - 0.5, { snowThreshold: 0.54 });
  geo.dispose();
  return painted;
}

/**
 * Sculpts a dramatic multi-ridge snow-capped polar iceberg mountain peak for the 360° horizon ring
 * with stepped cleaved ledges (zero plain cone look!) and deep underwater footing.
 */
export function buildSculptedPolarPeakGeometry(
  radius: number,
  height: number,
  seed: number
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius * 0.16, radius * 1.15, height, 14, 7, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const hNorm = (y + height * 0.5) / height;
    const ang = Math.atan2(z, x);
    const ridge1 = Math.sin(ang * 3 + seed * 1.3) * 0.24 + Math.cos(ang * 5 - seed * 0.9) * 0.14;
    const shelf = Math.sin(hNorm * Math.PI * 3.0 + seed) * 0.1;
    const scale = Math.max(0.28, (1 + ridge1 * (1 - hNorm * 0.25) + shelf) * (1 - Math.pow(hNorm, 1.6) * 0.35));
    x = x * scale + Math.sin(seed + hNorm * 1.6) * hNorm * radius * 0.22;
    z = z * scale + Math.cos(seed * 1.4 - hNorm) * hNorm * radius * 0.22;
    if (hNorm > 0.88) {
      // Sculpt jagged twin-ridge mountain summits instead of a single sharp cone tip!
      y += Math.sin(ang * 2 + seed) * height * 0.12 * (hNorm - 0.88) * 8.0;
    }
    pos.setXYZ(i, x, y, z);
  }

  geo.translate(0, height * 0.42 - 4.0, 0);
  const painted = finalizeGlacierFacets(geo, -4.0, height * 0.92, {
    snowThreshold: 0.42,
    tintColor: new THREE.Color(0x5eb8f8),
  });
  geo.dispose();
  return painted;
}
