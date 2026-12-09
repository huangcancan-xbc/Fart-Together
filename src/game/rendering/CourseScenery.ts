import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildCoursePerimeterFrames, PerimeterFrame } from '../level/CoursePerimeter';
import { SpineSample } from '../level/CourseSpline';
import { ArchSpec, LevelDefinition, ScenicPropSpec } from '../level/LevelTypes';
import {
  buildSculptedCliffGeometry,
  buildSculptedPolarPeakGeometry,
} from './GlacierSculptor';
import {
  createArchBannerTexture,
  createCandyGummyMaterial,
  createCrystalIceMaterial,
  createFloatingSeaIceMaterial,
  createGlacierFloorMaterial,
  createInflatableMaterial,
  createSculptedGlacierMaterial,
  createSoftVinylMaterial,
  createToyMetalMaterial,
  createWaterparkOceanMaterial,
  disposeObject3DResources,
  getSoftPuffTexture,
  updateGlacierShaderTime,
} from './MaterialLibrary';

export interface CourseSceneryController {
  root: THREE.Group;
  oceanMesh: THREE.Mesh;
  snowPoints: THREE.Points;
  setRefractionTarget: (rt: THREE.WebGLRenderTarget, camera: THREE.PerspectiveCamera) => void;
  triggerWaterImpulse: (x: number, z: number, timeSec: number, amplitude?: number) => void;
  update: (time: number, dt: number) => void;
  dispose: () => void;
}

/**
 * Helper to create a non-indexed faceted glacier mesh geometry carrying position, normal, color, uv, & aThickness
 * so underwater ice shelves & curb banks share the Polaris-inspired Candy-Polar Glacier Shader seamlessly!
 */
function finalizeGlacierExtrusion(
  pos: number[],
  idx: number[],
  tintHex = 0x56d8ff,
  keelHex = 0x0572c8
): THREE.BufferGeometry {
  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  indexed.setIndex(idx);
  const geo = indexed.toNonIndexed();
  indexed.dispose();
  geo.computeVertexNormals();

  const p = geo.attributes.position as THREE.BufferAttribute;
  const n = geo.attributes.normal as THREE.BufferAttribute;
  const count = p.count;
  const colors = new Float32Array(count * 3);
  const thickness = new Float32Array(count);
  const uvs = new Float32Array(count * 2);

  const topCol = new THREE.Color(tintHex);
  const deepCol = new THREE.Color(keelHex);
  const snowCol = new THREE.Color(0xf6feff);
  const c = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ny = n.getY(i);

    if (y < -0.15) {
      const d = THREE.MathUtils.clamp(-y / 11.5, 0, 1);
      c.copy(topCol).lerp(deepCol, 0.3 + d * 0.7);
      thickness[i] = 0.88;
    } else if (ny > 0.68) {
      c.copy(topCol).lerp(snowCol, 0.55);
      thickness[i] = 0.45;
    } else {
      c.copy(topCol);
      thickness[i] = 0.38;
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    uvs[i * 2] = (x + z) * 0.12;
    uvs[i * 2 + 1] = y * 0.12;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aThickness', new THREE.BufferAttribute(thickness, 1));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Builds the continuous spline-extruded ice highway AND beveled underwater glacial shoreline ramps
 * at every water <-> ice boundary (Start Pond -> Start Ice, Donut Ring split, Crystal Lake entry/exit).
 * Zero paper-thin floating edges and zero ocean-wave clipping!
 */
function buildSplineIceRibbon(
  samples: SpineSample[],
  ringStartS: number,
  ringEndS: number
): { topGeo: THREE.BufferGeometry; shoreRampsGeo: THREE.BufferGeometry } {
  const topPos: number[] = [];
  const topUvs: number[] = [];
  const topIdx: number[] = [];
  let vTopCount = 0;

  const rampPos: number[] = [];
  const rampIdx: number[] = [];
  let vRampCount = 0;

  const segInfo: Array<{ hasFloor: boolean; isRing: boolean }> = [];
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const hasFloor = a.zone !== 'broken_sea' || b.zone === 'ramp';
    const midS = (a.s + b.s) * 0.5;
    const isRing = midS >= ringStartS + 6 && midS <= ringEndS - 6;
    segInfo.push({ hasFloor, isRing });
  }

  // Helper: appends a crisp beveled crystal-ice shoreline lip plunging into a glowing blue underwater shelf!
  const pushShorelineRamp = (
    sp: SpineSample,
    latL: number,
    latR: number,
    dirToWaterX: number,
    dirToWaterZ: number,
    flipWinding: boolean
  ) => {
    const steps: Array<[number, number]> = [
      [0.0, sp.y],
      [0.55, sp.y - 0.34],
      [1.75, sp.y - 1.15],
      [2.55, sp.y - 3.8],
      [1.45, sp.y - 10.5],
      [-0.4, sp.y - 10.5],
    ];
    const lx = sp.x + sp.nx * latL;
    const lz = sp.z + sp.nz * latL;
    const rx = sp.x + sp.nx * latR;
    const rz = sp.z + sp.nz * latR;

    const base = vRampCount;
    for (const [distW, yVal] of steps) {
      rampPos.push(
        lx + dirToWaterX * distW,
        yVal,
        lz + dirToWaterZ * distW,
        rx + dirToWaterX * distW,
        yVal,
        rz + dirToWaterZ * distW
      );
      vRampCount += 2;
    }
    for (let k = 0; k < steps.length - 1; k++) {
      const a = base + k * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (!flipWinding) {
        rampIdx.push(a, c, b, b, c, d);
      } else {
        rampIdx.push(a, b, c, b, d, c);
      }
    }
  };

  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const { hasFloor, isRing } = segInfo[i];

    // Water <-> Ice beveled glacial shoreline ramps
    if (i > 0) {
      const prev = segInfo[i - 1];
      if (!prev.hasFloor && hasFloor) {
        const latR = isRing ? -1.0 : a.halfWidth;
        pushShorelineRamp(a, -a.halfWidth, latR, -a.tx, -a.tz, false);
      } else if (prev.hasFloor && !hasFloor) {
        const latR = prev.isRing ? -1.0 : a.halfWidth;
        pushShorelineRamp(a, -a.halfWidth, latR, a.tx, a.tz, true);
      } else if (prev.hasFloor && hasFloor && !prev.isRing && isRing) {
        pushShorelineRamp(a, -1.0, a.halfWidth, a.tx, a.tz, true);
      } else if (prev.hasFloor && hasFloor && prev.isRing && !isRing) {
        pushShorelineRamp(a, -1.0, a.halfWidth, -a.tx, -a.tz, false);
      }
    }

    if (!hasFloor) continue;

    const aL = -a.halfWidth;
    const aR = isRing ? -1.0 : a.halfWidth;
    const bL = -b.halfWidth;
    const bR = isRing ? -1.0 : b.halfWidth;

    const alx = a.x + a.nx * aL;
    const alz = a.z + a.nz * aL;
    const arx = a.x + a.nx * aR;
    const arz = a.z + a.nz * aR;

    const blx = b.x + b.nx * bL;
    const blz = b.z + b.nz * bL;
    const brx = b.x + b.nx * bR;
    const brz = b.z + b.nz * bR;

    const base = vTopCount;
    topPos.push(alx, a.y, alz, arx, a.y, arz, blx, b.y, blz, brx, b.y, brz);
    topUvs.push(0, a.s * 0.06, 1, a.s * 0.06, 0, b.s * 0.06, 1, b.s * 0.06);
    topIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    vTopCount += 4;

    // Along Donut Ring Island's inner split edge (at lat = -1.0), drop a beveled underwater glacial wall!
    if (isRing) {
      const sb = vRampCount;
      rampPos.push(
        arx, a.y, arz,
        brx, b.y, brz,
        arx + a.nx * 0.85, a.y - 3.2, arz + a.nz * 0.85,
        brx + b.nx * 0.85, b.y - 3.2, brz + b.nz * 0.85,
        arx + a.nx * 0.25, a.y - 10.5, arz + a.nz * 0.25,
        brx + b.nx * 0.25, b.y - 10.5, brz + b.nz * 0.25
      );
      rampIdx.push(sb, sb + 2, sb + 1, sb + 1, sb + 2, sb + 3);
      rampIdx.push(sb + 2, sb + 4, sb + 3, sb + 3, sb + 4, sb + 5);
      vRampCount += 6;
    }
  }

  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
  topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUvs, 2));
  topGeo.setIndex(topIdx);
  topGeo.computeVertexNormals();

  const shoreRampsGeo = finalizeGlacierExtrusion(rampPos, rampIdx, 0x7ae6ff, 0x0368b8);
  return { topGeo, shoreRampsGeo };
}

/**
 * Extrudes BOTH the continuous glossy candy-striped guardrail tube AND the solid beveled curb /
 * bulging 85%-submerged underwater blue-glacier bank wall along ONE unified clip-free perimeter!
 * Zero tube crossings at the Starting Round Pond and zero curve drift anywhere on the 960m course!
 */
function buildUnifiedPerimeterWalls(frames: PerimeterFrame[]): {
  railGeo: THREE.BufferGeometry;
  bankGeo: THREE.BufferGeometry;
} {
  // 1. Continuous Plump Glossy Candy-Striped Top Rail Tube resting proudly ON TOP of the icy curb!
  const radSegs = 12;
  const railRadius = 0.48;
  const railCenterD = 0.72;
  const railCenterY = 0.86;
  const railPos: number[] = [];
  const railUvs: number[] = [];
  const railIdx: number[] = [];

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const uLen = f.arcLen * 0.14;
    for (let k = 0; k <= radSegs; k++) {
      const vFrac = k / radSegs;
      const ang = vFrac * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const d = railCenterD + cosA * railRadius;
      const y = f.y + railCenterY + sinA * railRadius;
      railPos.push(f.x + f.outX * d, y, f.z + f.outZ * d);
      railUvs.push(uLen, vFrac);
    }
  }

  const ringStride = radSegs + 1;
  for (let i = 0; i < frames.length - 1; i++) {
    const r0 = i * ringStride;
    const r1 = (i + 1) * ringStride;
    for (let k = 0; k < radSegs; k++) {
      const a = r0 + k;
      const b = r0 + k + 1;
      const c = r1 + k + 1;
      const d = r1 + k;
      // Verified outward-facing normals around CCW perimeter path (zero backface culling!)
      railIdx.push(a, c, b, a, d, c);
    }
  }

  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeo.setAttribute('uv', new THREE.Float32BufferAttribute(railUvs, 2));
  railGeo.setIndex(railIdx);
  railGeo.computeVertexNormals();

  // 2. Solid Beveled Candy-Ice Inner Curb + Bulging Underwater Blue-Ice Glacier Bank Wall!
  const bankProfile: Array<[number, number]> = [
    [0.95, -11.5], // Deep submerged sapphire keel root
    [-0.38, -3.6], // Luminous bulging underwater glacier shelf refracting visibly under water!
    [-0.04, -0.58], // Glossy wet waterline notch
    [0.0, 0.02], // Flush join with flat ice deck
    [0.24, 0.44], // Solid raised inner curb lip
    [1.26, 0.44], // Outer top shoulder supporting the plump pink-white candy rail
    [1.85, -1.6], // Outer glacier cliff shoulder
    [2.75, -11.5], // Outer deep underwater glacier footing
  ];

  const bankPos: number[] = [];
  const bankIdx: number[] = [];
  const pCount = bankProfile.length;

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    for (let k = 0; k < pCount; k++) {
      const [d, dy] = bankProfile[k];
      bankPos.push(f.x + f.outX * d, f.y + dy, f.z + f.outZ * d);
    }
  }

  for (let i = 0; i < frames.length - 1; i++) {
    const r0 = i * pCount;
    const r1 = (i + 1) * pCount;
    for (let k = 0; k < pCount - 1; k++) {
      const a = r0 + k;
      const b = r0 + k + 1;
      const c = r1 + k + 1;
      const d = r1 + k;
      bankIdx.push(a, b, c, a, c, d);
    }
  }

  const bankGeo = finalizeGlacierExtrusion(bankPos, bankIdx, 0x62dcff, 0x0265b8);
  return { railGeo, bankGeo };
}

/**
 * Creates a beveled polygonal drift-ice / pancake floe geometry (inspired by polaris.html)
 * with snow deck, upturned pancake edge rim, and submerged turquoise skirt!
 */
function createPolygonalSeaFloeGeometry(sides = 11, seed = 2.5): THREE.BufferGeometry {
  const positions: number[] = [];
  const rimFactors: number[] = [];
  const radii: number[] = [];

  for (let s = 0; s < sides; s++) {
    const a = (s / sides) * Math.PI * 2;
    const n = 0.74 + 0.3 * Math.abs(Math.sin(a * 3.1 + seed) * Math.cos(a * 2.3 - seed * 0.7));
    radii.push(n);
  }

  const layers = [
    { r: 0.76, y: -0.72, rim: 0.0 },
    { r: 1.0, y: -0.04, rim: 0.25 },
    { r: 0.94, y: 0.24, rim: 1.0 },
    { r: 0.76, y: 0.18, rim: 0.35 },
  ];

  const ringVerts = layers.map((layer, lIdx) =>
    radii.map((radBase, s) => {
      const a = (s / sides) * Math.PI * 2;
      const r = radBase * layer.r;
      const jitter = Math.sin(s * 4.3 + lIdx * 2.1 + seed) * 0.025;
      return { x: Math.cos(a) * r, y: layer.y + jitter, z: Math.sin(a) * r, rim: layer.rim };
    })
  );

  const pushTri = (
    v1: { x: number; y: number; z: number; rim: number },
    v2: { x: number; y: number; z: number; rim: number },
    v3: { x: number; y: number; z: number; rim: number }
  ) => {
    positions.push(v1.x, v1.y, v1.z, v2.x, v2.y, v2.z, v3.x, v3.y, v3.z);
    rimFactors.push(v1.rim, v2.rim, v3.rim);
  };

  const botC = { x: 0, y: -0.78, z: 0, rim: 0.0 };
  const topC = { x: 0, y: 0.22, z: 0, rim: 0.0 };

  for (let s = 0; s < sides; s++) {
    const next = (s + 1) % sides;
    pushTri(botC, ringVerts[0][next], ringVerts[0][s]);
  }
  for (let l = 0; l < layers.length - 1; l++) {
    for (let s = 0; s < sides; s++) {
      const next = (s + 1) % sides;
      pushTri(ringVerts[l][s], ringVerts[l][next], ringVerts[l + 1][next]);
      pushTri(ringVerts[l][s], ringVerts[l + 1][next], ringVerts[l + 1][s]);
    }
  }
  const topRing = ringVerts[layers.length - 1];
  for (let s = 0; s < sides; s++) {
    const next = (s + 1) % sides;
    pushTri(topC, topRing[s], topRing[next]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aRim', new THREE.Float32BufferAttribute(rimFactors, 1));
  geo.computeVertexNormals();
  return geo;
}

function buildWaterparkArch(spec: ArchSpec): THREE.Group {
  const g = new THREE.Group();
  const postX = Math.min(spec.spanWidth * 0.5 + 0.65, 13.2);
  const inflatableMat = createInflatableMaterial(spec.stripeColor, '#ffffff', 1, 4);
  const capMat = createSoftVinylMaterial(0xffd13b, { roughness: 0.14, clearcoat: 0.96 });

  const pillarGeos: THREE.BufferGeometry[] = [];
  const ringGeos: THREE.BufferGeometry[] = [];
  const bulbGeos: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    // Extend posts down to -2.0 so water-mounted arches anchor solidly into the outer bank!
    const pg = new THREE.CylinderGeometry(0.68, 0.86, 10.6, 16);
    pg.translate(side * postX, 3.3, 0);
    pillarGeos.push(pg);

    const rg = new THREE.TorusGeometry(0.95, 0.3, 10, 20);
    rg.rotateX(Math.PI / 2);
    rg.translate(side * postX, 0.45, 0);
    ringGeos.push(rg);

    const bg = new THREE.SphereGeometry(0.92, 14, 12);
    bg.translate(side * postX, 8.8, 0);
    bulbGeos.push(bg);
  }
  const pillarsMesh = new THREE.Mesh(mergeGeometries(pillarGeos, false)!, inflatableMat);
  pillarGeos.forEach((x) => x.dispose());
  pillarsMesh.castShadow = true;
  const ringsMesh = new THREE.Mesh(mergeGeometries(ringGeos, false)!, createSoftVinylMaterial(0xffffff));
  ringGeos.forEach((x) => x.dispose());
  const bulbsMesh = new THREE.Mesh(mergeGeometries(bulbGeos, false)!, capMat);
  bulbGeos.forEach((x) => x.dispose());
  g.add(pillarsMesh, ringsMesh, bulbsMesh);

  const archSpan = new THREE.Mesh(
    new THREE.TorusGeometry(postX, 0.54, 12, 36, Math.PI),
    createInflatableMaterial(spec.stripeColor, '#ffffff', 10, 1)
  );
  archSpan.position.set(0, 7.5, 0);
  archSpan.scale.set(1, 0.28, 1);
  archSpan.castShadow = true;
  g.add(archSpan);

  const signTex = createArchBannerTexture(spec.label, spec.topHex, spec.botHex, spec.textHex);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 2.35, 0.48),
    new THREE.MeshPhysicalMaterial({ map: signTex, roughness: 0.14, clearcoat: 0.96 })
  );
  sign.position.set(0, 7.1, 0);
  sign.castShadow = true;
  g.add(sign);

  const flagGeosA: THREE.BufferGeometry[] = [];
  const flagGeosB: THREE.BufferGeometry[] = [];
  for (let i = -5; i <= 5; i++) {
    const px = (i / 5.5) * (postX - 1.2);
    if (Math.abs(px) < 3.6) continue;
    const fg = new THREE.ConeGeometry(0.42, 0.88, 3);
    fg.rotateX(Math.PI);
    fg.translate(px, 7.8, 0);
    (Math.abs(i) % 2 === 0 ? flagGeosA : flagGeosB).push(fg);
  }
  if (flagGeosA.length > 0) {
    const mA = new THREE.Mesh(mergeGeometries(flagGeosA, false)!, createSoftVinylMaterial(0xff476f));
    flagGeosA.forEach((x) => x.dispose());
    g.add(mA);
  }
  if (flagGeosB.length > 0) {
    const mB = new THREE.Mesh(mergeGeometries(flagGeosB, false)!, createSoftVinylMaterial(0xffd13b));
    flagGeosB.forEach((x) => x.dispose());
    g.add(mB);
  }

  g.position.set(...spec.position);
  g.rotation.y = spec.yaw;
  return g;
}

function buildScenicProp(
  spec: ScenicPropSpec,
  beaconHeads: THREE.Group[],
  floatingProps: Array<{ group: THREE.Group; baseY: number; phase: number; gentle?: boolean }>
): THREE.Group {
  const g = new THREE.Group();

  if (spec.kind === 'polar_pancake_floe') {
    const floeBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.42, 1.56, 0.56, 14),
      createCrystalIceMaterial(spec.colorHex ?? 0x7dd3fc, { opacity: 0.96 })
    );
    floeBase.position.y = -0.14;
    floeBase.receiveShadow = true;
    const frostRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.36, 0.14, 10, 22),
      createSoftVinylMaterial(0xf7feff, { roughness: 0.36, clearcoat: 0.4 })
    );
    frostRim.rotation.x = Math.PI / 2;
    frostRim.position.y = 0.12;
    const snowMound = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 12, 10),
      createSoftVinylMaterial(0xf8feff, { roughness: 0.34 })
    );
    snowMound.scale.set(1.25, 0.52, 1.1);
    snowMound.position.set(0.18, 0.18, -0.12);
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      createCrystalIceMaterial(0x38bdf8, { opacity: 0.9 })
    );
    gem.scale.set(0.85, 1.45, 0.85);
    gem.position.set(-0.36, 0.38, 0.2);
    gem.rotation.set(0.15, 0.4, -0.2);
    g.add(floeBase, frostRim, snowMound, gem);
    floatingProps.push({ group: g, baseY: spec.position[1], phase: spec.rotationY * 2.4, gentle: true });
  } else if (spec.kind === 'polar_ice_crystals') {
    const iceMat = createCrystalIceMaterial(spec.colorHex ?? 0x67e8f9, { opacity: 0.94 });
    const snowMat = createSoftVinylMaterial(0xf8feff, { roughness: 0.36 });
    const spireGeos: THREE.BufferGeometry[] = [];
    const spires: Array<[number, number, number, number, number]> = [
      [-0.7, 0.2, 0.34, 2.7, -0.12],
      [-0.15, -0.28, 0.42, 3.6, 0.06],
      [0.42, 0.14, 0.36, 3.0, 0.14],
      [0.86, -0.22, 0.28, 2.2, -0.08],
    ];
    for (const [sx, sz, r, h, tilt] of spires) {
      const sg = new THREE.ConeGeometry(r, h, 6);
      sg.rotateZ(tilt);
      sg.translate(sx, h * 0.48, sz);
      spireGeos.push(sg);
    }
    const spiresMesh = new THREE.Mesh(mergeGeometries(spireGeos, false)!, iceMat);
    spireGeos.forEach((x) => x.dispose());
    spiresMesh.castShadow = true;
    const baseSnow = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), snowMat);
    baseSnow.scale.set(1.4, 0.46, 1.15);
    baseSnow.position.y = 0.08;
    // Deep submerged crystal root beneath waterline so shore crystals glow nicely through refracted water!
    const underwaterRoot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.52, 2.4, 8),
      createCrystalIceMaterial(0x0ea5e9, { opacity: 0.95 })
    );
    underwaterRoot.position.y = -1.25;
    g.add(spiresMesh, baseSnow, underwaterRoot);
  } else if (spec.kind === 'polar_snowman') {
    const snowMat = createSoftVinylMaterial(0xf8feff, { roughness: 0.32, clearcoat: 0.45 });
    const scarfMat = createSoftVinylMaterial(spec.colorHex ?? 0xff476f, { roughness: 0.28, clearcoat: 0.85 });
    const hatMat = createSoftVinylMaterial(0x1e293b, { roughness: 0.2, clearcoat: 0.9 });
    const noseMat = createSoftVinylMaterial(0xff7b00, { roughness: 0.18, clearcoat: 0.95 });

    const bot = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 14), snowMat);
    bot.position.y = 1.0;
    bot.castShadow = true;
    const mid = new THREE.Mesh(new THREE.SphereGeometry(0.84, 16, 14), snowMat);
    mid.position.y = 2.38;
    mid.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 14), snowMat);
    head.position.y = 3.45;
    head.castShadow = true;

    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.16, 10, 20), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 2.98;
    const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.52, 8), noseMat);
    carrot.rotation.x = Math.PI / 2;
    carrot.position.set(0, 3.44, 0.68);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.12, 16), hatMat);
    brim.position.y = 3.96;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.72, 16), hatMat);
    crown.position.y = 4.35;
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.08, 8, 16), scarfMat);
    ribbon.rotation.x = Math.PI / 2;
    ribbon.position.y = 4.06;
    g.add(bot, mid, head, scarf, carrot, brim, crown, ribbon);
  } else if (spec.kind === 'giant_popsicle') {
    const stick = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 2.3, 0.26),
      createSoftVinylMaterial(0xf3c28c, { roughness: 0.45 })
    );
    stick.position.y = 0.8;
    const popBody = new THREE.Mesh(
      new THREE.CapsuleGeometry(1.18, 2.45, 14, 20),
      createCandyGummyMaterial(spec.colorHex ?? 0xff5c8a, { opacity: 0.9, emissiveIntensity: 0.2 })
    );
    popBody.scale.set(1.1, 1.0, 0.56);
    popBody.position.y = 3.2;
    popBody.castShadow = true;
    const creamDip = new THREE.Mesh(
      new THREE.SphereGeometry(1.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      createSoftVinylMaterial(0xfff9f0, { roughness: 0.2, clearcoat: 0.88 })
    );
    creamDip.scale.set(1.12, 0.9, 0.58);
    creamDip.position.y = 4.22;
    g.add(stick, popBody, creamDip);
    g.rotation.z = 0.14;
  } else if (spec.kind === 'gummy_fruit_cube') {
    const iceBox = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 3.2, 3.2),
      createCrystalIceMaterial(0xc8f4ff, { opacity: 0.46 })
    );
    iceBox.position.y = 1.6;
    const fruit = new THREE.Mesh(
      new THREE.SphereGeometry(1.08, 18, 14),
      createCandyGummyMaterial(spec.colorHex ?? 0x38ef7d, { opacity: 0.92, emissiveIntensity: 0.22 })
    );
    fruit.position.y = 1.65;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), createSoftVinylMaterial(0x22c55e));
    leaf.scale.set(1.6, 0.35, 0.8);
    leaf.position.set(0.36, 2.62, 0);
    leaf.rotation.z = 0.4;
    g.add(iceBox, fruit, leaf);
  } else if (spec.kind === 'candy_lighthouse') {
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.75, 7.6, 22),
      createInflatableMaterial('#ff476f', '#ffffff', 1, 3)
    );
    tower.position.y = 3.8;
    tower.castShadow = true;

    const balcony = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.14, 10, 22), createToyMetalMaterial(0xfbbf24));
    balcony.rotation.x = Math.PI / 2;
    balcony.position.y = 7.45;

    const lantern = new THREE.Group();
    lantern.position.y = 8.15;
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.0, 1.4, 18),
      createCandyGummyMaterial(0xfef08a, { opacity: 0.88, emissiveIntensity: 0.72 })
    );
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.42, 1.35, 18), createSoftVinylMaterial(0x0ea5e9));
    roof.position.y = 1.3;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), createToyMetalMaterial(0xfbbf24));
    finial.position.y = 2.05;
    lantern.add(glass, roof, finial);
    beaconHeads.push(lantern);
    g.add(tower, balcony, lantern);
  } else if (spec.kind === 'polar_igloo') {
    const snowMat = createSoftVinylMaterial(0xf7feff, { roughness: 0.36, clearcoat: 0.34 });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(2.35, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
      snowMat
    );
    dome.castShadow = true;
    const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.94, 1.55, 14), snowMat);
    tunnel.rotation.x = Math.PI / 2;
    tunnel.position.set(0, 0.6, 2.05);
    const warmDoor = new THREE.Mesh(
      new THREE.CircleGeometry(0.64, 16),
      new THREE.MeshBasicMaterial({ color: 0xffd166 })
    );
    warmDoor.position.set(0, 0.6, 2.84);
    g.add(dome, tunnel, warmDoor);
  } else if (spec.kind === 'beach_umbrella') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 3.8, 10), createToyMetalMaterial(0xf1f5f9));
    pole.position.y = 1.9;
    const hexStr = '#' + (spec.colorHex ?? 0xff476f).toString(16).padStart(6, '0');
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(2.35, 0.95, 12),
      createInflatableMaterial(hexStr, '#ffffff', 4, 1)
    );
    canopy.position.y = 3.65;
    canopy.castShadow = true;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), createSoftVinylMaterial(0xffd13b));
    knob.position.y = 4.2;
    g.add(pole, canopy, knob);
    g.rotation.z = 0.1;
  } else if (spec.kind === 'giant_duck_float') {
    const duckMat = createSoftVinylMaterial(0xffcf26, { roughness: 0.16, clearcoat: 0.96 });
    const billMat = createSoftVinylMaterial(0xff6b35, { roughness: 0.14, clearcoat: 0.96 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.56, 14, 24), duckMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.5;
    ring.castShadow = true;
    const neck = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 14), duckMat);
    neck.position.set(0, 1.38, -0.82);
    const bill = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 10), billMat);
    bill.scale.set(1.3, 0.55, 1.45);
    bill.position.set(0, 1.24, -1.45);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 8), duckMat);
    tail.rotation.x = 0.8;
    tail.position.set(0, 0.95, 1.35);
    const eyeGeos: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      const eg = new THREE.SphereGeometry(0.11, 8, 8);
      eg.translate(side * 0.28, 1.52, -1.35);
      eyeGeos.push(eg);
    }
    const eyes = new THREE.Mesh(mergeGeometries(eyeGeos, false)!, new THREE.MeshBasicMaterial({ color: 0x0f172a }));
    eyeGeos.forEach((e) => e.dispose());
    g.add(ring, neck, bill, tail, eyes);
    floatingProps.push({ group: g, baseY: spec.position[1], phase: spec.rotationY * 3 });
  }

  g.position.set(...spec.position);
  g.rotation.y = spec.rotationY;
  g.scale.setScalar(spec.scale);
  return g;
}

function buildCheeringSpectator(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = createSoftVinylMaterial(colorHex);
  const bellyMat = createSoftVinylMaterial(0xffffff);

  const bodyParts: THREE.BufferGeometry[] = [];
  const torso = new THREE.CapsuleGeometry(0.36, 0.45, 8, 12);
  torso.translate(0, 0.55, 0);
  bodyParts.push(torso);
  const eyeParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const wg = new THREE.CapsuleGeometry(0.08, 0.26, 6, 8);
    wg.rotateZ(side * -0.95);
    wg.translate(side * 0.4, 0.72, 0);
    bodyParts.push(wg);

    const eg = new THREE.SphereGeometry(0.06, 6, 6);
    eg.translate(side * 0.13, 0.92, 0.28);
    eyeParts.push(eg);
  }
  const body = new THREE.Mesh(mergeGeometries(bodyParts, false)!, bodyMat);
  bodyParts.forEach((x) => x.dispose());
  const eyes = new THREE.Mesh(mergeGeometries(eyeParts, false)!, new THREE.MeshBasicMaterial({ color: 0x0f172a }));
  eyeParts.forEach((x) => x.dispose());

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), bellyMat);
  belly.scale.set(0.92, 1.15, 0.6);
  belly.position.set(0, 0.5, 0.16);
  const beak = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), createSoftVinylMaterial(0xff8a2b));
  beak.scale.set(1.2, 0.6, 1.4);
  beak.position.set(0, 0.85, 0.34);

  g.add(body, belly, beak, eyes);
  return g;
}

export function createCourseScenery(scene: THREE.Scene, level: LevelDefinition): CourseSceneryController {
  const root = new THREE.Group();
  scene.add(root);

  const samples = level.spline.samples;
  const glacierMat = createSculptedGlacierMaterial();
  const pond = level.startPond;

  // 1. Deep Polar Seafloor & Sculpted Turquoise Lagoon Basin Beds (ensures clean Beer-Lambert optical water depth!)
  const abyssGeo = new THREE.PlaneGeometry(840, 840);
  abyssGeo.rotateX(-Math.PI / 2);
  const abyssMesh = new THREE.Mesh(abyssGeo, new THREE.MeshBasicMaterial({ color: 0x022b6b }));
  abyssMesh.position.set(78, -22.0, -148);
  root.add(abyssMesh);

  // Sunlit shallow glacial-lagoon seabed bowls under Starting Round Pond & Crystal Lake -> luminous aqua depth!
  const pondBedGeo = new THREE.CylinderGeometry(pond.radius * 0.86, pond.radius * 1.15, 3.0, 32);
  const pondBedMat = new THREE.MeshBasicMaterial({ color: 0x0a7cc4 });
  const pondBed = new THREE.Mesh(pondBedGeo, pondBedMat);
  pondBed.position.set(pond.center[0], -7.4, pond.center[2]);
  root.add(pondBed);

  const lakeCenter = level.spline.project(164, -210).sample;
  const lakeBed = new THREE.Mesh(
    new THREE.CylinderGeometry(31, 36, 3.0, 32),
    new THREE.MeshBasicMaterial({ color: 0x0768b0 })
  );
  lakeBed.position.set(lakeCenter.x, -9.8, lakeCenter.z);
  root.add(lakeBed);

  // 2. Two-Pass Polaris-Inspired Depth-Refracting Gerstner Ocean Surface (y=-0.32 -> strictly below y=0 solid ice!)
  const oceanHandle = createWaterparkOceanMaterial();
  const oceanGeo = new THREE.PlaneGeometry(760, 760, 176, 176);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanHandle.material);
  oceanMesh.position.set(78, -0.32, -148);
  root.add(oceanMesh);

  // 3. Continuous Spline-Extruded Curved Ice Highway + Beveled Underwater Glacial Shoreline Ramps!
  const { topGeo, shoreRampsGeo } = buildSplineIceRibbon(
    samples,
    level.ringIsland.startS,
    level.ringIsland.endS
  );
  const floorMat = createGlacierFloorMaterial();
  const floorMesh = new THREE.Mesh(topGeo, floorMat);
  floorMesh.receiveShadow = true;
  root.add(floorMesh);

  const shoreRampsMesh = new THREE.Mesh(shoreRampsGeo, glacierMat);
  root.add(shoreRampsMesh);

  // 4. ONE Unified Continuous Zero-Clipping Perimeter: Solid Ice Curb + Underwater Glacier Bank + Candy-Striped Rail!
  const perimeterFrames = buildCoursePerimeterFrames(level);
  const { railGeo, bankGeo } = buildUnifiedPerimeterWalls(perimeterFrames);
  const railMat = createInflatableMaterial('#ff5c8a', '#ffffff', 1, 1);
  const railMesh = new THREE.Mesh(railGeo, railMat);
  railMesh.castShadow = true;
  railMesh.receiveShadow = true;
  root.add(railMesh);

  const bankMesh = new THREE.Mesh(bankGeo, glacierMat);
  bankMesh.receiveShadow = true;
  root.add(bankMesh);

  // Glossy golden candy spherical end-caps closing the two Finish Harbor rail ends (zero open tubes!)
  const capMat = createSoftVinylMaterial(0xffd13b, { roughness: 0.14, clearcoat: 0.96 });
  for (const endFrame of [perimeterFrames[0], perimeterFrames[perimeterFrames.length - 1]]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), capMat);
    cap.position.set(endFrame.x + endFrame.outX * 0.72, endFrame.y + 0.86, endFrame.z + endFrame.outZ * 0.72);
    cap.castShadow = true;
    root.add(cap);
  }

  // 5. Sculpted Central Donut Ring Island (with 85% submerged glowing underwater glacial keel!)
  const isl = level.ringIsland;
  const islandGroup = new THREE.Group();
  islandGroup.position.set(isl.center[0], 0, isl.center[2]);
  const islCliff = new THREE.Mesh(buildSculptedCliffGeometry(isl.radius * 0.96, isl.height, 99), glacierMat);
  islCliff.castShadow = true;
  islCliff.receiveShadow = true;

  const islBumper = new THREE.Mesh(
    new THREE.TorusGeometry(isl.radius + 0.15, 0.58, 10, 32),
    createInflatableMaterial('#ffbe0b', '#ffffff', 12, 1)
  );
  islBumper.rotation.x = Math.PI / 2;
  islBumper.position.y = 0.58;
  islBumper.castShadow = true;
  islandGroup.add(islCliff, islBumper);
  root.add(islandGroup);

  // 6. Batched Sculpted Polar Glacier Cliffs (85% submerged blue keels + flat snow tops matching props!)
  const cliffGeos: THREE.BufferGeometry[] = [];
  const cheeringSpectators: Array<{ group: THREE.Group; baseY: number; phase: number }> = [];
  const spectatorColors = [0x264b8c, 0xff5c8a, 0x8ea7f2, 0xffcf26];

  // Hand-placed sunlit glacial terraces cleanly OUTSIDE the Starting Round Pond candy rail!
  const pondCliffs: Array<[number, number, number, number, number]> = [
    [-24.2, 3.8, 9.6, 6.8, 101], // Left front terrace (supports pond_igloo_l & pond_snowman_l at y=3.3)
    [24.2, 3.8, 9.6, 6.8, 103], // Right front terrace (supports pond_igloo_r & pond_snowman_r at y=3.3)
    [-27.2, 3.6, 23.4, 6.8, 107], // Left mid pond terrace (supports lobby_umb_l at y=3.1)
    [27.2, 3.6, 23.4, 6.8, 109], // Right mid pond terrace (supports lobby_umb_r at y=3.1)
    [-21.2, 3.4, 41.5, 6.4, 113], // Rear-left pond scenic glacier
    [21.2, 3.4, 41.5, 6.4, 117], // Rear-right pond scenic glacier
  ];
  for (const [cx, h, cz, r, seed] of pondCliffs) {
    const cg = buildSculptedCliffGeometry(r, h, seed);
    cg.translate(cx, 0, cz);
    cliffGeos.push(cg);
  }

  for (let i = 0; i < samples.length; i += 14) {
    const sp = samples[i];
    if (sp.halfWidth <= 4.0 || sp.z > 4) continue;

    for (const side of [-1, 1] as const) {
      const h = (sp.zone === 'broken_sea' ? 4.2 : 5.2) + Math.abs(Math.sin(i * 0.7 + side)) * 4.0;
      const r = 6.2 + (i % 4) * 1.15;
      const distOut = sp.halfWidth + r * 1.28 + 3.6;
      const cx = sp.x + sp.nx * side * distOut;
      const cz = sp.z + sp.nz * side * distOut;

      // Guarantee generous clearance from BOTH the entire spline AND the Starting Round Pond!
      const distToPond = Math.hypot(cx - pond.center[0], cz - pond.center[2]);
      if (distToPond < pond.radius + r * 1.25 + 4.5) continue;

      const nearest = level.spline.project(cx, cz);
      const distToTrack = Math.hypot(cx - nearest.sample.x, cz - nearest.sample.z);
      if (distToTrack < nearest.sample.halfWidth + r * 1.25 + 3.2) continue;

      const cliffGeo = buildSculptedCliffGeometry(r, h, i * 3 + (side > 0 ? 7 : 19));
      cliffGeo.translate(cx, sp.y, cz);
      cliffGeos.push(cliffGeo);

      if (i === 42 || i === 168 || i === 308 || i >= samples.length - 16) {
        const spec = buildCheeringSpectator(spectatorColors[(i + (side > 0 ? 1 : 0)) % spectatorColors.length]);
        const py = sp.y + h - 0.5;
        spec.position.set(
          sp.x + sp.nx * side * (distOut - r * 0.35),
          py,
          sp.z + sp.nz * side * (distOut - r * 0.35)
        );
        spec.rotation.y = Math.atan2(sp.x - spec.position.x, sp.z - spec.position.z);
        root.add(spec);
        cheeringSpectators.push({ group: spec, baseY: py, phase: i * 0.5 });
      }
    }
  }

  if (cliffGeos.length > 0) {
    const mergedCliffs = mergeGeometries(cliffGeos, false)!;
    cliffGeos.forEach((g) => g.dispose());
    const m = new THREE.Mesh(mergedCliffs, glacierMat);
    m.receiveShadow = true;
    m.castShadow = true;
    root.add(m);
  }

  // 7. 360° Panoramic Sculpted Polar Iceberg Mountain Horizon Ring
  const peakGeos: THREE.BufferGeometry[] = [];
  const centerX = 78;
  const centerZ = -152;
  for (let m = 0; m < 28; m++) {
    const ang = (m / 28) * Math.PI * 2;
    const dist = 252 + (m % 3) * 28;
    const px = centerX + Math.cos(ang) * dist;
    const pz = centerZ + Math.sin(ang) * dist;
    const mh = 34 + (m % 4) * 14;
    const mr = 24 + (m % 3) * 8;

    const pGeo = buildSculptedPolarPeakGeometry(mr, mh, m * 5 + 11);
    pGeo.translate(px, 0, pz);
    peakGeos.push(pGeo);
  }
  const mergedPeaks = mergeGeometries(peakGeos, false);
  peakGeos.forEach((g) => g.dispose());
  if (mergedPeaks) root.add(new THREE.Mesh(mergedPeaks, glacierMat));

  // 8. Polaris-Inspired Buoyant Open-Sea Drift-Ice & Pancake Floes (110 floes in 1 InstancedMesh draw call!)
  // Strictly cleared away from track & Starting Pond so they enrich the surrounding polar ocean with ZERO clipping!
  const { material: floeMat, uniforms: floeUniforms } = createFloatingSeaIceMaterial(oceanHandle.uniforms.uImpulses.value);
  const floeBaseGeo = createPolygonalSeaFloeGeometry(11, 4.7);
  const floeCount = 110;
  const floeMetaArr = new Float32Array(floeCount * 4);
  const floeMesh = new THREE.InstancedMesh(floeBaseGeo, floeMat, floeCount);
  const idMat = new THREE.Matrix4();
  let placedFloes = 0;
  for (let attempt = 0; attempt < 900 && placedFloes < floeCount; attempt++) {
    const s1 = Math.sin(attempt * 12.9898) * 43758.5453;
    const r1 = s1 - Math.floor(s1);
    const s2 = Math.sin(attempt * 78.233 + 1.7) * 43758.5453;
    const r2 = s2 - Math.floor(s2);
    const s3 = Math.sin(attempt * 39.425 + 4.3) * 43758.5453;
    const r3 = s3 - Math.floor(s3);

    const fx = -75 + r1 * 320;
    const fz = 65 - r2 * 440;
    const scale = 1.6 + Math.pow(r3, 1.6) * 4.6;

    // Exclude Starting Pond & entire course corridor generously!
    if (Math.hypot(fx - pond.center[0], fz - pond.center[2]) < pond.radius + scale + 14.0) continue;
    const proj = level.spline.project(fx, fz);
    if (Math.hypot(fx - proj.sample.x, fz - proj.sample.z) < proj.sample.halfWidth + scale + 15.0) continue;

    floeMetaArr[placedFloes * 4] = fx;
    floeMetaArr[placedFloes * 4 + 1] = fz;
    floeMetaArr[placedFloes * 4 + 2] = scale;
    floeMetaArr[placedFloes * 4 + 3] = r1 * Math.PI * 2;
    floeMesh.setMatrixAt(placedFloes, idMat);
    placedFloes++;
  }
  floeMesh.count = placedFloes;
  floeBaseGeo.setAttribute('aFloeMeta', new THREE.InstancedBufferAttribute(floeMetaArr, 4));
  floeMesh.frustumCulled = false;
  root.add(floeMesh);

  // 9. Authentic Polar Candy Waterpark Scenic Props
  const beaconHeads: THREE.Group[] = [];
  const floatingProps: Array<{ group: THREE.Group; baseY: number; phase: number; gentle?: boolean }> = [];
  for (const prop of level.scenicProps) {
    root.add(buildScenicProp(prop, beaconHeads, floatingProps));
  }

  // 10. Grand START & FINISH Inflatable Arches + Checkered Finish Line
  root.add(buildWaterparkArch(level.startArch));
  root.add(buildWaterparkArch(level.finishArch));

  const finishCanvas = document.createElement('canvas');
  finishCanvas.width = 512;
  finishCanvas.height = 64;
  const fctx = finishCanvas.getContext('2d')!;
  for (let i = 0; i < 16; i++) {
    for (let r = 0; r < 2; r++) {
      fctx.fillStyle = (i + r) % 2 === 0 ? '#0f172a' : '#ffffff';
      fctx.fillRect(i * 32, r * 32, 32, 32);
    }
  }
  const finishTex = new THREE.CanvasTexture(finishCanvas);
  finishTex.colorSpace = THREE.SRGBColorSpace;
  const finishStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(level.finishArch.spanWidth, 2.8),
    new THREE.MeshBasicMaterial({ map: finishTex, transparent: true, opacity: 0.94 })
  );
  finishStrip.rotation.order = 'YXZ';
  finishStrip.rotation.y = level.finishArch.yaw;
  finishStrip.rotation.x = -Math.PI / 2;
  finishStrip.position.set(
    level.finishArch.position[0],
    level.finishArch.position[1] + 0.04,
    level.finishArch.position[2]
  );
  root.add(finishStrip);

  // 11. Sparkling Drifting Polar Snowflakes
  const snowCount = 460;
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = -60 + Math.random() * 280;
    snowPos[i * 3 + 1] = Math.random() * 30;
    snowPos[i * 3 + 2] = 45 - Math.random() * 390;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMatPts = new THREE.PointsMaterial({
    color: 0xffffff,
    map: getSoftPuffTexture(),
    size: 0.44,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMatPts);
  root.add(snowPoints);

  return {
    root,
    oceanMesh,
    snowPoints,
    setRefractionTarget(rt: THREE.WebGLRenderTarget, camera: THREE.PerspectiveCamera) {
      oceanHandle.uniforms.uRefractionTex.value = rt.texture;
      oceanHandle.uniforms.uDepthTex.value = rt.depthTexture;
      oceanHandle.uniforms.uHasRefraction.value = 1.0;
      oceanHandle.uniforms.uCameraNear.value = camera.near;
      oceanHandle.uniforms.uCameraFar.value = camera.far;
    },
    triggerWaterImpulse(x: number, z: number, timeSec: number, amplitude = 1.0) {
      oceanHandle.triggerImpulse(x, z, timeSec, amplitude);
    },
    update(time: number, dt: number) {
      oceanHandle.uniforms.uTime.value = time;
      floeUniforms.uTime.value = time;
      updateGlacierShaderTime(time);

      for (const h of beaconHeads) h.rotation.y = time * 1.35;
      for (const d of floatingProps) {
        const amp = d.gentle ? 0.05 : 0.12;
        d.group.position.y = d.baseY + Math.sin(time * 2.1 + d.phase) * amp;
        d.group.rotation.z = Math.sin(time * 1.6 + d.phase) * (d.gentle ? 0.025 : 0.065);
      }
      for (const sp of cheeringSpectators) {
        sp.group.position.y = sp.baseY + Math.abs(Math.sin(time * 4.8 + sp.phase)) * 0.28;
      }

      const attr = snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < snowCount; i++) {
        let y = attr.getY(i) - dt * (1.5 + (i % 4) * 0.35);
        let x = attr.getX(i) + Math.sin(time * 0.8 + i) * dt * 0.6;
        if (y < -1) y = 29;
        if (x > 220) x = -60;
        if (x < -60) x = 220;
        attr.setY(i, y);
        attr.setX(i, x);
      }
      attr.needsUpdate = true;
    },
    dispose() {
      scene.remove(root);
      snowGeo.dispose();
      snowMatPts.dispose();
      finishTex.dispose();
      disposeObject3DResources(root);
    },
  };
}
