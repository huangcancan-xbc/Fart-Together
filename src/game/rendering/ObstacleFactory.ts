import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DynamicObstacleState, PoopSimState } from '../../types/game';
import { sampleWallFrame } from '../level/CoursePerimeter';
import { CourseSpline } from '../level/CourseSpline';
import {
  BuoyMineSpec,
  CheckpointSpec,
  IcebergSpec,
  LevelDefinition,
  PolarWildlifeKind,
  SpikeStripSpec,
  SweeperSpec,
} from '../level/LevelTypes';
import {
  createArchBannerTexture,
  createCandyGummyMaterial,
  createCrystalIceMaterial,
  createInflatableMaterial,
  createPlasmaShaderMaterial,
  createSculptedGlacierMaterial,
  createSoftVinylMaterial,
  createToyMetalMaterial,
  disposeObject3DResources,
  getZzzBubbleTexture,
} from './MaterialLibrary';
import { buildSculptedIcebergGeometry, buildWaterlineBrashIceGeometry } from './GlacierSculptor';

export interface ObstacleVisualController {
  root: THREE.Group;
  setTransmissiveVisible: (visible: boolean) => void;
  update: (time: number, obstacles: DynamicObstacleState[], poops?: PoopSimState[]) => void;
  dispose: () => void;
}

function buildCrystalIceberg(spec: IcebergSpec, sharedGlacierMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const bergGeo = buildSculptedIcebergGeometry(spec.radius, spec.height, spec.seed, spec.tintHex);
  const bergMesh = new THREE.Mesh(bergGeo, sharedGlacierMat);
  bergMesh.castShadow = true;
  bergMesh.receiveShadow = true;

  const brashGeo = buildWaterlineBrashIceGeometry(spec.radius, spec.seed);
  const brashMesh = new THREE.Mesh(brashGeo, sharedGlacierMat);
  brashMesh.receiveShadow = true;

  g.add(bergMesh, brashMesh);
  g.position.set(...spec.position);
  return g;
}

function buildCandyBuoyMine(spec: BuoyMineSpec): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(spec.radius * 0.88, 24, 18),
    createSoftVinylMaterial(spec.colorHex, { roughness: 0.14, clearcoat: 0.96 })
  );
  body.castShadow = true;
  body.receiveShadow = true;

  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(spec.radius * 0.94, spec.radius * 1.0, 0.34, 24),
    createSoftVinylMaterial(0x34d399, { roughness: 0.18, clearcoat: 0.9 })
  );
  skirt.position.y = -0.24;

  const brassMat = createToyMetalMaterial(0xfbbf24);
  const rivetRing = new THREE.Mesh(new THREE.TorusGeometry(spec.radius * 0.9, 0.055, 8, 24), brassMat);
  rivetRing.rotation.x = Math.PI / 2;
  rivetRing.position.y = -0.06;

  const spikeMat = createSoftVinylMaterial(0xffffff, { roughness: 0.12, clearcoat: 0.96 });
  const spikeDirs = [
    [0, 1.0, 0],
    [0.88, 0.38, 0],
    [-0.88, 0.38, 0],
    [0, 0.38, 0.88],
    [0, 0.38, -0.88],
    [0.64, 0.42, 0.64],
    [-0.64, 0.42, -0.64],
    [0.64, 0.42, -0.64],
    [-0.64, 0.42, 0.64],
  ];
  const spikeGeos: THREE.BufferGeometry[] = [];
  const upVec = new THREE.Vector3(0, 1, 0);
  const tmpQuat = new THREE.Quaternion();
  const tmpMat = new THREE.Matrix4();
  for (const [dx, dy, dz] of spikeDirs) {
    const v = new THREE.Vector3(dx, dy, dz).normalize();
    const sg = new THREE.ConeGeometry(0.24, 0.52, 10);
    tmpQuat.setFromUnitVectors(upVec, v);
    tmpMat.compose(v.clone().multiplyScalar(spec.radius * 0.95), tmpQuat, new THREE.Vector3(1, 1, 1));
    sg.applyMatrix4(tmpMat);
    spikeGeos.push(sg);
  }
  const mergedSpikes = mergeGeometries(spikeGeos, false)!;
  spikeGeos.forEach((sg) => sg.dispose());
  const spikesMesh = new THREE.Mesh(mergedSpikes, spikeMat);
  spikesMesh.castShadow = true;

  // Submerged buoyant anchor base under water mine so it refracts visibly beneath the turquoise surface!
  const anchorKeel = new THREE.Mesh(
    new THREE.CylinderGeometry(spec.radius * 0.85, spec.radius * 0.42, 1.1, 18),
    createSoftVinylMaterial(0x0f766e, { roughness: 0.25, clearcoat: 0.7 })
  );
  anchorKeel.position.y = -0.82;

  g.add(body, skirt, rivetRing, spikesMesh, anchorKeel);
  return g;
}

/**
 * Helper to extrude a closed 2D cross-section profile [(inwardDepth, yOffset), ...] smoothly
 * along the course spline wall [startS, endS] with tapered mitered end-caps & zero curve clipping!
 */
function extrudeCurvedWallProfile(
  spline: CourseSpline,
  startS: number,
  endS: number,
  side: -1 | 1,
  ringSamples: number,
  profileAt: (depthIn: number, yBase: number) => Array<[number, number]>,
  widthScale = 1.0
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const rings: Array<Array<[number, number, number]>> = [];
  const spanLen = Math.max(2.0, endS - startS);

  for (let i = 0; i <= ringSamples; i++) {
    const u = i / ringSamples;
    const s = startS + spanLen * u;
    const f = sampleWallFrame(spline, s, side);
    const distFromEnd = Math.min(s - startS, endS - s);
    // Smooth mitered end-ramp over 1.35m so bumper tapers organically into the curb with zero sharp stubs!
    const endTaper = Math.min(1, Math.max(0.22, distFromEnd / 1.35));
    const isNarrow = f.halfWidth <= 4.6;
    const baseDepth = (isNarrow ? 0.54 : 0.88) * widthScale * endTaper;
    const prof = profileAt(baseDepth, f.y);

    const ring: Array<[number, number, number]> = [];
    for (const [dIn, yVal] of prof) {
      ring.push([f.x + f.inX * dIn, yVal, f.z + f.inZ * dIn]);
    }
    rings.push(ring);
  }

  const profCount = rings[0].length;
  for (let i = 0; i < rings.length; i++) {
    for (let k = 0; k < profCount; k++) {
      const p = rings[i][k];
      positions.push(p[0], p[1], p[2]);
    }
  }

  // Verified outward-facing normals on BOTH left (-1) and right (+1) curved inner-wall barriers!
  const flip = side === -1;
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = i * profCount;
    const r1 = (i + 1) * profCount;
    for (let k = 0; k < profCount; k++) {
      const kn = (k + 1) % profCount;
      const a = r0 + k;
      const b = r0 + kn;
      const c = r1 + kn;
      const d = r1 + k;
      if (!flip) {
        indices.push(a, b, c, a, c, d);
      } else {
        indices.push(a, c, b, a, d, c);
      }
    }
  }

  // Watertight start & end caps
  const pushCap = (ringIdx: number, reverseCap: boolean) => {
    const base = ringIdx * profCount;
    for (let k = 1; k < profCount - 1; k++) {
      const a = base;
      const b = base + k;
      const c = base + k + 1;
      if (reverseCap !== flip) indices.push(a, c, b);
      else indices.push(a, b, c);
    }
  };
  pushCap(0, true);
  pushCap(rings.length - 1, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Batches ALL spline-curved inner-wall spike barriers across the entire 960m course into just 3 draw calls!
 * Directly inspired by Fart Together's chunky purple-on-lime inner-wall spike blocks:
 * - Mounted flush along the INNER vertical face of the curb/rail (NOT a pipe wrapping over the rail!)
 * - Curves continuously along bends, hairpins, funnels, and steep ramps with ZERO straight-bar clipping!
 * - Studded with 2 staggered rows of LARGE bright-white cartoon conical spikes for instant long-range readability!
 */
function buildBatchedCurvedWallSpikes(specs: SpikeStripSpec[], spline: CourseSpline): THREE.Group {
  const g = new THREE.Group();
  if (specs.length === 0) return g;

  const bodyMat = createSoftVinylMaterial(0xc026d3, {
    roughness: 0.14,
    clearcoat: 0.98,
    rimStrength: 0.34,
  });
  const baseTrimMat = createSoftVinylMaterial(0x4ade80, {
    roughness: 0.16,
    clearcoat: 0.94,
  });
  const spikeMat = createSoftVinylMaterial(0xffffff, {
    roughness: 0.08,
    clearcoat: 1.0,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.06,
  });

  const trimGeos: THREE.BufferGeometry[] = [];
  const bumperGeos: THREE.BufferGeometry[] = [];
  const spikeGeos: THREE.BufferGeometry[] = [];

  const upVec = new THREE.Vector3(0, 1, 0);
  const tmpQuat = new THREE.Quaternion();
  const tmpMat = new THREE.Matrix4();
  const oneScale = new THREE.Vector3(1, 1, 1);

  for (const spec of specs) {
    const spanLen = Math.max(3.0, spec.endS - spec.startS);
    const ringSamples = Math.max(8, Math.ceil(spanLen / 1.05));

    // 1. Vibrant lime-mint candy base molding hugging the water/ice surface right underneath the purple bumper!
    trimGeos.push(
      extrudeCurvedWallProfile(
        spline,
        spec.startS,
        spec.endS,
        spec.side,
        ringSamples,
        (d, y) => [
          [0.02, y - 0.16],
          [d + 0.14, y - 0.16],
          [d + 0.16, y + 0.12],
          [d * 0.94, y + 0.22],
          [0.02, y + 0.22],
        ],
        1.0
      )
    );

    // 2. Chunky glossy magenta-purple beveled bumper block flush against the inner curb face (clear of top rail!)
    bumperGeos.push(
      extrudeCurvedWallProfile(
        spline,
        spec.startS,
        spec.endS,
        spec.side,
        ringSamples,
        (d, y) => [
          [0.02, y + 0.18],
          [d, y + 0.2],
          [d * 0.96, y + 0.78],
          [d * 0.52, y + 1.12],
          [0.02, y + 1.12],
        ],
        1.0
      )
    );

    // 3. Two staggered rows of LARGE bright-white cartoon conical spikes following the exact spline curve!
    const usableStart = spec.startS + 1.05;
    const usableEnd = spec.endS - 1.05;
    const usableSpan = Math.max(1.2, usableEnd - usableStart);
    const spacing = 1.32;
    const lowerCount = Math.max(3, Math.floor(usableSpan / spacing) + 1);

    for (let i = 0; i < lowerCount; i++) {
      const u = lowerCount === 1 ? 0.5 : i / (lowerCount - 1);
      const s = usableStart + usableSpan * u;
      const f = sampleWallFrame(spline, s, spec.side);
      const isNarrow = f.halfWidth <= 4.6;
      const dIn = isNarrow ? 0.5 : 0.82;
      const coneR = isNarrow ? 0.21 : 0.28;
      const coneH = isNarrow ? 0.52 : 0.78;

      const dir = new THREE.Vector3(f.inX, 0.06, f.inZ).normalize();
      const pos = new THREE.Vector3(
        f.x + f.inX * (dIn + coneH * 0.42),
        f.y + 0.44,
        f.z + f.inZ * (dIn + coneH * 0.42)
      );
      const cone = new THREE.ConeGeometry(coneR, coneH, 10);
      tmpQuat.setFromUnitVectors(upVec, dir);
      tmpMat.compose(pos, tmpQuat, oneScale);
      cone.applyMatrix4(tmpMat);
      spikeGeos.push(cone);
    }

    const upperCount = Math.max(2, lowerCount - 1);
    for (let i = 0; i < upperCount; i++) {
      const u = (i + 0.5) / Math.max(1, lowerCount - 1);
      const s = usableStart + usableSpan * u;
      const f = sampleWallFrame(spline, s, spec.side);
      const isNarrow = f.halfWidth <= 4.6;
      const dIn = isNarrow ? 0.36 : 0.6;
      const coneR = isNarrow ? 0.19 : 0.25;
      const coneH = isNarrow ? 0.46 : 0.68;

      const dir = new THREE.Vector3(f.inX * 0.76, 0.65, f.inZ * 0.76).normalize();
      const pos = new THREE.Vector3(
        f.x + f.inX * (dIn + coneH * 0.26),
        f.y + 0.94 + coneH * 0.18,
        f.z + f.inZ * (dIn + coneH * 0.26)
      );
      const cone = new THREE.ConeGeometry(coneR, coneH, 10);
      tmpQuat.setFromUnitVectors(upVec, dir);
      tmpMat.compose(pos, tmpQuat, oneScale);
      cone.applyMatrix4(tmpMat);
      spikeGeos.push(cone);
    }
  }

  const mergedTrim = mergeGeometries(trimGeos, false)!;
  trimGeos.forEach((x) => x.dispose());
  const trimMesh = new THREE.Mesh(mergedTrim, baseTrimMat);
  trimMesh.receiveShadow = true;

  const mergedBumpers = mergeGeometries(bumperGeos, false)!;
  bumperGeos.forEach((x) => x.dispose());
  const bumperMesh = new THREE.Mesh(mergedBumpers, bodyMat);
  bumperMesh.castShadow = true;
  bumperMesh.receiveShadow = true;

  const mergedSpikes = mergeGeometries(spikeGeos, false)!;
  spikeGeos.forEach((x) => x.dispose());
  const spikesMesh = new THREE.Mesh(mergedSpikes, spikeMat);
  spikesMesh.castShadow = true;

  g.add(trimMesh, bumperMesh, spikesMesh);
  return g;
}

/**
 * Iconic Candy-Wood & Gold CHECK POINT Gate (flips beacon from icy cyan -> glowing golden plasma when crossed!).
 */
function buildCheckpointGate(spec: CheckpointSpec): {
  group: THREE.Group;
  beaconL: THREE.Mesh;
  beaconR: THREE.Mesh;
  plasmaMat: THREE.ShaderMaterial;
} {
  const g = new THREE.Group();
  const postX = Math.min(spec.spanWidth * 0.5 - 0.25, 11.4);
  const woodMat = createSoftVinylMaterial(0xf59e0b, { roughness: 0.26, clearcoat: 0.88 });
  const trimMat = createToyMetalMaterial(0xfbbf24);

  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 7.8, 12), woodMat);
    post.position.set(side * postX, 3.9, 0);
    post.castShadow = true;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.1, 8, 16), trimMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(side * postX, 6.2, 0);
    g.add(post, band);
  }

  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, postX * 2 + 1.2, 12), woodMat);
  beam.rotation.z = Math.PI / 2;
  beam.position.set(0, 7.3, 0);
  beam.castShadow = true;
  g.add(beam);

  const bannerTex = createArchBannerTexture(`CHECK POINT ${spec.index}`, '#fbbf24', '#ea580c', '#ffffff');
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 1.9, 0.36),
    new THREE.MeshPhysicalMaterial({ map: bannerTex, roughness: 0.16, clearcoat: 0.95 })
  );
  sign.position.set(0, 6.45, 0);
  sign.castShadow = true;
  g.add(sign);

  const idleMat = createCandyGummyMaterial(0x38bdf8, { opacity: 0.9, emissiveIntensity: 0.35 });
  const plasmaMat = createPlasmaShaderMaterial(0xffd13b, 0x34d399, { opacity: 0.95, intensity: 1.75 });
  const beaconL = new THREE.Mesh(new THREE.OctahedronGeometry(0.66, 0), idleMat);
  beaconL.position.set(-postX, 8.2, 0);
  const beaconR = new THREE.Mesh(new THREE.OctahedronGeometry(0.66, 0), idleMat);
  beaconR.position.set(postX, 8.2, 0);
  g.add(beaconL, beaconR);

  // Subtle glowing floor ribbon across the track marking the checkpoint line
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(postX * 2, 1.1),
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.05;
  g.add(line);

  g.position.set(...spec.position);
  g.rotation.y = spec.yaw;
  return { group: g, beaconL, beaconR, plasmaMat };
}

function buildCandySweeper(spec: SweeperSpec): THREE.Group {
  const g = new THREE.Group();
  const brassMat = createToyMetalMaterial(0xfbbf24);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(1.12, 1.28, 1.55, 22),
    createSoftVinylMaterial(0x0ea5e9, { roughness: 0.16, clearcoat: 0.94 })
  );
  hub.castShadow = true;

  const hubBand = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.1, 10, 24), brassMat);
  hubBand.rotation.x = Math.PI / 2;
  hubBand.position.y = 0.55;

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(1.06, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
    createInflatableMaterial('#ff476f', '#ffffff', 4, 1)
  );
  cap.position.y = 0.78;

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 14, 12),
    createCandyGummyMaterial(0xffd13b, { opacity: 0.96, emissiveIntensity: 0.6 })
  );
  beacon.position.y = 1.88;

  g.add(hub, hubBand, cap, beacon);

  const armMatRed = createInflatableMaterial('#ff476f', '#ffffff', 4, 1);
  const armMatYellow = createInflatableMaterial('#ffbe0b', '#ffffff', 4, 1);
  const bumperMat = createSoftVinylMaterial(0x38bdf8, { roughness: 0.14, clearcoat: 0.96 });

  for (let a = 0; a < 4; a++) {
    const armGroup = new THREE.Group();
    armGroup.rotation.y = (a * Math.PI) / 2;

    const arm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.48, Math.max(0.6, spec.armLength - 0.8), 12, 18),
      a % 2 === 0 ? armMatRed : armMatYellow
    );
    arm.rotation.z = Math.PI / 2;
    arm.position.x = spec.armLength * 0.52;
    arm.castShadow = true;

    const ribGeos: THREE.BufferGeometry[] = [];
    for (let r = 2.0; r < spec.armLength - 0.6; r += 1.55) {
      const rg = new THREE.TorusGeometry(0.5, 0.08, 8, 16);
      rg.rotateY(Math.PI / 2);
      rg.translate(r, 0, 0);
      ribGeos.push(rg);
    }
    if (ribGeos.length > 0) {
      const mergedRibs = mergeGeometries(ribGeos, false)!;
      ribGeos.forEach((rg) => rg.dispose());
      armGroup.add(new THREE.Mesh(mergedRibs, createSoftVinylMaterial(0xffffff)));
    }

    const tipBall = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 12), bumperMat);
    tipBall.position.x = spec.armLength + 0.16;

    armGroup.add(arm, tipBall);
    g.add(armGroup);
  }

  return g;
}

function buildSoftVinylWalrus(sleeping = true): { group: THREE.Group; zzzSprite: THREE.Sprite | null } {
  const g = new THREE.Group();
  const skinMat = createSoftVinylMaterial(0xb46b42, { roughness: 0.26, clearcoat: 0.78 });
  const bellyMat = createSoftVinylMaterial(0xf2c6a0, { roughness: 0.3, clearcoat: 0.7 });
  const tuskMat = createSoftVinylMaterial(0xfffbeb, { roughness: 0.12, clearcoat: 0.96 });

  // Slightly trimmer chubby walrus proportions (matching 1.48 collider radius) so players glide cleanly INSIDE herds!
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.26, 22, 16), skinMat);
  body.scale.set(1.22, 0.84, 1.15);
  body.castShadow = true;
  body.receiveShadow = true;

  const belly = new THREE.Mesh(new THREE.SphereGeometry(1.0, 16, 14), bellyMat);
  belly.scale.set(1.08, 0.6, 0.98);
  belly.position.set(0, -0.18, 0.3);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.68, 18, 16), skinMat);
  head.position.set(0, 0.56, 0.96);
  head.castShadow = true;

  const blushMat = createSoftVinylMaterial(0xff7aa2);
  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), bellyMat);
    pad.position.set(side * 0.22, 0.38, 1.48);
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.58, 10), tuskMat);
    tusk.rotation.x = Math.PI - 0.14;
    tusk.position.set(side * 0.21, 0.08, 1.52);

    const eyelid = new THREE.Mesh(
      new THREE.TorusGeometry(0.105, 0.028, 6, 12, Math.PI),
      createSoftVinylMaterial(0x271911)
    );
    eyelid.rotation.z = Math.PI;
    eyelid.position.set(side * 0.24, 0.72, 1.54);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), blushMat);
    blush.scale.set(1.2, 0.7, 0.5);
    blush.position.set(side * 0.42, 0.55, 1.38);

    const flipper = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), skinMat);
    flipper.scale.set(1.42, 0.34, 0.78);
    flipper.position.set(side * 1.18, -0.28, 0.28);
    flipper.castShadow = true;

    g.add(pad, tusk, eyelid, blush, flipper);
  }

  const snoreBubble = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 12, 10),
    createCandyGummyMaterial(0xbae6fd, { opacity: 0.72 })
  );
  snoreBubble.position.set(0.1, 0.48, 1.66);

  let zzzSprite: THREE.Sprite | null = null;
  if (sleeping) {
    const zMat = new THREE.SpriteMaterial({
      map: getZzzBubbleTexture(),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    zzzSprite = new THREE.Sprite(zMat);
    zzzSprite.position.set(0.4, 1.95, 0.75);
    zzzSprite.scale.set(1.4, 1.12, 1);
    g.add(zzzSprite);
  }

  g.add(body, belly, head, snoreBubble);
  return { group: g, zzzSprite };
}

function buildSoftVinylOrca(): THREE.Group {
  const g = new THREE.Group();
  const blackMat = createSoftVinylMaterial(0x1b2a4a, { roughness: 0.12, clearcoat: 0.98 });
  const creamMat = createSoftVinylMaterial(0xfffaf2, { roughness: 0.2, clearcoat: 0.88 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.72, 2.4, 14, 20), blackMat);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12), creamMat);
  belly.scale.set(0.84, 0.52, 1.68);
  belly.position.set(0, -0.28, 0);

  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.22, 12), blackMat);
  dorsal.position.set(0, 1.0, 0.16);
  dorsal.rotation.x = -0.32;
  dorsal.castShadow = true;

  for (const side of [-1, 1]) {
    const patch = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), creamMat);
    patch.scale.set(0.42, 0.65, 1.48);
    patch.position.set(side * 0.58, 0.25, -0.86);

    const pec = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), blackMat);
    pec.scale.set(1.65, 0.25, 0.82);
    pec.rotation.z = side * -0.45;
    pec.position.set(side * 0.82, -0.1, -0.18);

    const fluke = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), blackMat);
    fluke.scale.set(1.55, 0.22, 0.78);
    fluke.position.set(side * 0.44, 0, 1.68);
    g.add(patch, pec, fluke);
  }

  g.add(body, belly, dorsal);
  return g;
}

function buildPendulumHammer(): THREE.Group {
  const g = new THREE.Group();
  const rollerLen = 4.1;
  const rollerR = 0.86;

  const block = new THREE.Mesh(
    new THREE.CylinderGeometry(rollerR, rollerR, rollerLen, 20),
    createSoftVinylMaterial(0xd946ef, { roughness: 0.16, clearcoat: 0.96 })
  );
  block.rotation.z = Math.PI / 2;
  block.castShadow = true;

  const flangeMat = createSoftVinylMaterial(0x2dd4bf, { roughness: 0.16, clearcoat: 0.92 });
  const ringMat = createToyMetalMaterial(0xfbbf24);
  for (const side of [-1, 1]) {
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(rollerR * 1.18, rollerR * 1.18, 0.34, 20), flangeMat);
    flange.rotation.z = Math.PI / 2;
    flange.position.x = side * (rollerLen * 0.5);
    flange.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rollerR * 1.18, 0.08, 8, 20), ringMat);
    rim.rotation.y = Math.PI / 2;
    rim.position.x = side * (rollerLen * 0.5 + 0.12);
    g.add(flange, rim);
  }

  const spikeGeos: THREE.BufferGeometry[] = [];
  const upVec = new THREE.Vector3(0, 1, 0);
  const tmpQuat = new THREE.Quaternion();
  const tmpMat = new THREE.Matrix4();
  for (let row = 0; row < 5; row++) {
    const xPos = -rollerLen * 0.38 + (row / 4) * (rollerLen * 0.76);
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + (row % 2) * (Math.PI / 6);
      const dir = new THREE.Vector3(0, Math.cos(ang), Math.sin(ang));
      const cone = new THREE.ConeGeometry(0.2, 0.52, 8);
      tmpQuat.setFromUnitVectors(upVec, dir);
      tmpMat.compose(
        new THREE.Vector3(xPos, dir.y * (rollerR + 0.2), dir.z * (rollerR + 0.2)),
        tmpQuat,
        new THREE.Vector3(1, 1, 1)
      );
      cone.applyMatrix4(tmpMat);
      spikeGeos.push(cone);
    }
  }
  const mergedSpikes = mergeGeometries(spikeGeos, false)!;
  spikeGeos.forEach((sg) => sg.dispose());
  const spikesMesh = new THREE.Mesh(
    mergedSpikes,
    createSoftVinylMaterial(0xffffff, { roughness: 0.12, clearcoat: 0.96 })
  );
  spikesMesh.castShadow = true;

  g.add(block, spikesMesh);
  return g;
}

function buildPolarWildlifeMesh(kind: PolarWildlifeKind): THREE.Group {
  const g = new THREE.Group();
  const eyeMat = createSoftVinylMaterial(0x0f172a, { roughness: 0.05, clearcoat: 1.0 });
  const blushMat = createSoftVinylMaterial(0xff8fab);

  if (kind === 'beluga') {
    const whiteMat = createSoftVinylMaterial(0xf8fdff, { roughness: 0.14, clearcoat: 0.98 });
    const bellyMat = createSoftVinylMaterial(0xe0f2fe, { roughness: 0.18, clearcoat: 0.9 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.68, 2.0, 14, 20), whiteMat);
    body.rotation.x = Math.PI / 2;
    body.castShadow = true;

    const melon = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 16), whiteMat);
    melon.position.set(0, 0.2, -1.15);
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), bellyMat);
    snout.scale.set(1.15, 0.75, 1.35);
    snout.position.set(0, -0.04, -1.62);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), eyeMat);
      eye.position.set(side * 0.5, 0.06, -1.32);
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), blushMat);
      blush.position.set(side * 0.52, -0.06, -1.24);
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), whiteMat);
      fin.scale.set(1.5, 0.25, 0.85);
      fin.position.set(side * 0.78, -0.18, -0.2);
      const fluke = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), whiteMat);
      fluke.scale.set(1.6, 0.22, 0.78);
      fluke.position.set(side * 0.42, 0.02, 1.48);
      g.add(eye, blush, fin, fluke);
    }
    g.add(body, melon, snout);
    return g;
  }

  if (kind === 'harp_seal' || kind === 'ringed_seal') {
    const isHarp = kind === 'harp_seal';
    const bodyMat = createSoftVinylMaterial(isHarp ? 0xf8fafc : 0x94a3b8, { roughness: 0.22, clearcoat: 0.88 });
    const markMat = createSoftVinylMaterial(isHarp ? 0x334155 : 0x475569, { roughness: 0.24, clearcoat: 0.85 });
    const bellyMat = createSoftVinylMaterial(0xffffff, { roughness: 0.24 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.56, 1.15, 12, 18), bodyMat);
    body.rotation.x = Math.PI / 2;
    body.castShadow = true;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), isHarp ? markMat : bodyMat);
    head.position.set(0, 0.24, -0.82);
    head.castShadow = true;

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), eyeMat);
    nose.position.set(0, 0.22, -1.26);

    if (isHarp) {
      const saddle = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.13, 10, 20, Math.PI), markMat);
      saddle.rotation.x = Math.PI / 2;
      saddle.position.set(0, 0.48, 0.05);
      g.add(saddle);
    } else {
      const spotCoords: Array<[number, number, number]> = [
        [-0.28, 0.46, -0.2],
        [0.28, 0.48, 0.15],
        [-0.18, 0.5, 0.42],
        [0.22, 0.44, -0.35],
      ];
      for (const [sx, sy, sz] of spotCoords) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.036, 6, 12), bellyMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(sx, sy, sz);
        const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10), markMat);
        dot.position.set(sx, sy - 0.01, sz);
        g.add(ring, dot);
      }
    }

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), eyeMat);
      eye.position.set(side * 0.22, 0.36, -1.16);
      const flipper = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), bodyMat);
      flipper.scale.set(1.45, 0.25, 0.72);
      flipper.position.set(side * 0.64, -0.22, -0.25);
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bodyMat);
      tail.scale.set(0.85, 0.28, 1.45);
      tail.position.set(side * 0.18, -0.1, 0.92);
      g.add(eye, flipper, tail);
    }
    g.add(body, head, nose);
    return g;
  }

  // Harmless waddling penguin bystander
  const navyMat = createSoftVinylMaterial(0x1e293b, { roughness: 0.2, clearcoat: 0.92 });
  const creamMat = createSoftVinylMaterial(0xfffbeb, { roughness: 0.24 });
  const orangeMat = createSoftVinylMaterial(0xff8c1a, { roughness: 0.14, clearcoat: 0.95 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 0.56, 12, 16), navyMat);
  body.position.y = 0.52;
  body.castShadow = true;

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.39, 14, 12), creamMat);
  belly.scale.set(0.95, 1.18, 0.58);
  belly.position.set(0, 0.48, -0.22);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 10), orangeMat);
  beak.rotation.x = -Math.PI / 2;
  beak.position.set(0, 0.88, -0.52);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), eyeMat);
    eye.position.set(side * 0.17, 0.98, -0.38);
    const wing = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.34, 6, 10), navyMat);
    wing.position.set(side * 0.5, 0.55, 0);
    wing.rotation.z = side * -0.35;
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), orangeMat);
    foot.scale.set(1.1, 0.45, 1.45);
    foot.position.set(side * 0.2, 0.08, -0.1);
    g.add(eye, wing, foot);
  }

  g.add(body, belly, beak);
  return g;
}

function buildCartoonPoopMesh(): THREE.Group {
  const g = new THREE.Group();
  const chocMat = createSoftVinylMaterial(0x7c4a21, { roughness: 0.16, clearcoat: 0.98 });
  const eyeWhiteMat = createSoftVinylMaterial(0xffffff, { roughness: 0.08, clearcoat: 1.0 });
  const pupilMat = createSoftVinylMaterial(0x0f172a, { roughness: 0.05, clearcoat: 1.0 });

  const tier1 = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.24, 12, 22), chocMat);
  tier1.rotation.x = Math.PI / 2;
  tier1.position.y = 0.22;
  tier1.castShadow = true;

  const tier2 = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.2, 12, 20), chocMat);
  tier2.rotation.x = Math.PI / 2;
  tier2.position.y = 0.52;
  tier2.castShadow = true;

  const tier3 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), chocMat);
  tier3.position.y = 0.78;
  tier3.castShadow = true;

  const swirlTip = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.32, 12), chocMat);
  swirlTip.position.set(0.05, 1.02, -0.02);
  swirlTip.rotation.z = -0.32;

  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), eyeWhiteMat);
    sclera.position.set(side * 0.16, 0.56, -0.42);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), pupilMat);
    pupil.position.set(side * 0.16 + side * 0.02, 0.57, -0.5);
    g.add(sclera, pupil);
  }

  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.024, 6, 12, Math.PI), eyeWhiteMat);
  smile.rotation.z = Math.PI;
  smile.position.set(0, 0.44, -0.47);

  g.add(tier1, tier2, tier3, swirlTip, smile);
  return g;
}

export function createObstacleVisuals(scene: THREE.Scene, level: LevelDefinition): ObstacleVisualController {
  const root = new THREE.Group();
  scene.add(root);

  const sharedGlacierMat = createSculptedGlacierMaterial();
  for (const berg of level.icebergs) {
    root.add(buildCrystalIceberg(berg, sharedGlacierMat));
  }

  // Bold Spline-Curved Inner-Wall Spike Bumpers batched into just 3 draw calls (zero curve clipping!)
  root.add(buildBatchedCurvedWallSpikes(level.spikeStrips, level.spline));

  // Sparse Checkpoints
  const checkpointMap = new Map<
    string,
    { group: THREE.Group; beaconL: THREE.Mesh; beaconR: THREE.Mesh; plasmaMat: THREE.ShaderMaterial; lit: boolean }
  >();
  for (const cp of level.checkpoints) {
    const built = buildCheckpointGate(cp);
    root.add(built.group);
    checkpointMap.set(cp.id, { ...built, lit: false });
  }

  // Pendulum gantries anchored cleanly onto the exact bank-to-bank spanWidth (zero leg clipping/floating!)
  const gantryMat = createSoftVinylMaterial(0xf97316, { roughness: 0.2, clearcoat: 0.9 });
  const jointMat = createSoftVinylMaterial(0x2dd4bf, { roughness: 0.18, clearcoat: 0.92 });
  for (const pd of level.pendulums) {
    const gantry = new THREE.Group();
    gantry.position.set(...pd.pivot);
    gantry.rotation.y = pd.yaw;

    const halfSpan = Math.max(5.5, pd.spanWidth * 0.5);
    const legHeight = pd.armLength + 3.0;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, halfSpan * 2 + 0.6, 14), gantryMat);
    beam.rotation.z = Math.PI / 2;
    beam.castShadow = true;
    gantry.add(beam);

    for (const side of [-1, 1]) {
      const joint = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), jointMat);
      joint.position.set(side * halfSpan, 0, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.54, legHeight, 14), gantryMat);
      leg.position.set(side * halfSpan, -legHeight * 0.5 + 0.15, 0);
      leg.castShadow = true;
      gantry.add(joint, leg);
    }
    root.add(gantry);
  }

  const thinIceMap = new Map<string, THREE.Mesh>();
  for (const t of level.thinIceTiles) {
    const mat = createCrystalIceMaterial(0x99f6e4, { opticalGlass: true, unique: true, emissiveIntensity: 0.14 });
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(t.halfExtents[0] * 2, t.halfExtents[1] * 2, t.halfExtents[2] * 2),
      mat
    );
    mesh.position.set(...t.position);
    mesh.rotation.y = t.rotationY;
    mesh.receiveShadow = true;
    root.add(mesh);
    thinIceMap.set(t.id, mesh);
  }

  const smallIceMap = new Map<string, THREE.Group>();
  for (const s of level.smallIce) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(s.radius * 0.96, s.radius * 1.05, 0.44, 10),
      createCrystalIceMaterial(0xa8ecff, { opacity: 0.92 })
    );
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(s.radius * 0.82, s.radius * 0.88, 0.14, 10),
      createSoftVinylMaterial(0xf7feff, { roughness: 0.42 })
    );
    top.position.y = 0.24;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base, top);
    g.position.set(...s.position);
    root.add(g);
    smallIceMap.set(s.id, g);
  }

  const walrusMap = new Map<string, { group: THREE.Group; zzzSprite: THREE.Sprite | null; phase: number }>();
  level.walruses.forEach((w, idx) => {
    const built = buildSoftVinylWalrus(w.sleeping ?? true);
    built.group.position.set(...w.position);
    built.group.rotation.y = w.facingY;
    root.add(built.group);
    walrusMap.set(w.id, { group: built.group, zzzSprite: built.zzzSprite, phase: idx * 0.9 });
  });

  const orcaMap = new Map<string, { orca: THREE.Group; ring: THREE.Mesh }>();
  for (const o of level.orcas) {
    const orca = buildSoftVinylOrca();
    orca.position.set(o.startPos[0], -3.6, o.startPos[2]);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.85, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(o.startPos[0], 0.02, o.startPos[2]);
    ring.visible = false;
    root.add(orca, ring);
    orcaMap.set(o.id, { orca, ring });
  }

  const wildlifeMap = new Map<string, { group: THREE.Group; kind: PolarWildlifeKind }>();
  for (const wl of level.wildlife) {
    const group = buildPolarWildlifeMesh(wl.kind);
    group.position.set(...wl.startPos);
    root.add(group);
    wildlifeMap.set(wl.id, { group, kind: wl.kind });
  }

  const mineMap = new Map<string, THREE.Group>();
  for (const m of level.mines) {
    const mesh = buildCandyBuoyMine(m);
    mesh.position.set(...m.position);
    root.add(mesh);
    mineMap.set(m.id, mesh);
  }

  const sweeperMap = new Map<string, THREE.Group>();
  for (const sw of level.sweepers) {
    const mesh = buildCandySweeper(sw);
    mesh.position.set(...sw.position);
    root.add(mesh);
    sweeperMap.set(sw.id, mesh);

    const zoneRing = new THREE.Mesh(
      new THREE.RingGeometry(sw.armLength - 0.22, sw.armLength + 0.18, 48),
      new THREE.MeshBasicMaterial({
        color: 0xffd13b,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    zoneRing.rotation.x = -Math.PI / 2;
    zoneRing.position.set(sw.position[0], -0.04, sw.position[2]);
    root.add(zoneRing);
  }

  const pendulumMap = new Map<string, { hammer: THREE.Group; rope: THREE.Mesh; pivot: [number, number, number] }>();
  for (const pd of level.pendulums) {
    const hammer = buildPendulumHammer();
    const headY = pd.pivot[1] - pd.armLength;
    hammer.position.set(pd.pivot[0], headY, pd.pivot[2]);
    hammer.rotation.y = pd.yaw;
    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 1, 10),
      createSoftVinylMaterial(0xf97316)
    );
    rope.position.set(pd.pivot[0], (pd.pivot[1] + headY) * 0.5, pd.pivot[2]);
    rope.scale.set(1, pd.armLength, 1);
    root.add(hammer, rope);
    pendulumMap.set(pd.id, { hammer, rope, pivot: pd.pivot });
  }

  // Pre-allocated Pool of 16 3D Cartoon Poops
  const poopPool: THREE.Group[] = [];
  for (let i = 0; i < 16; i++) {
    const poopMesh = buildCartoonPoopMesh();
    poopMesh.visible = false;
    root.add(poopMesh);
    poopPool.push(poopMesh);
  }

  const tmpUp = new THREE.Vector3(0, 1, 0);
  const tmpPivot = new THREE.Vector3();
  const tmpHead = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  const thinIceSavedVis = new Map<string, boolean>();

  return {
    root,
    setTransmissiveVisible(visible: boolean) {
      if (!visible) {
        thinIceSavedVis.clear();
        for (const [id, mesh] of thinIceMap) {
          thinIceSavedVis.set(id, mesh.visible);
          mesh.visible = false;
        }
      } else {
        for (const [id, mesh] of thinIceMap) {
          const prev = thinIceSavedVis.get(id);
          if (prev !== undefined) mesh.visible = prev;
        }
      }
    },
    update(time: number, obstacles: DynamicObstacleState[], poops: PoopSimState[] = []) {
      for (const ob of obstacles) {
        if (ob.kind === 'thin_ice') {
          const m = thinIceMap.get(ob.id);
          if (!m) continue;
          m.visible = !ob.collapsed;
          if (!ob.collapsed) {
            const mat = m.material as THREE.MeshPhysicalMaterial;
            mat.color.setHex(0x99f6e4).lerp(new THREE.Color(0xff5c8a), ob.stateValue);
            mat.emissive.setHex(ob.stateValue > 0.2 ? 0xff476f : 0x0ea5e9);
            mat.emissiveIntensity = 0.14 + ob.stateValue * 0.44;
            const shake = ob.stateValue > 0.12 ? Math.sin(time * 42) * 0.06 * ob.stateValue : 0;
            m.position.set(ob.position[0] + shake, ob.position[1], ob.position[2]);
          }
        } else if (ob.kind === 'small_ice') {
          const m = smallIceMap.get(ob.id);
          if (!m) continue;
          m.position.set(...ob.position);
          m.quaternion.set(...ob.quaternion);
        } else if (ob.kind === 'walrus') {
          const entry = walrusMap.get(ob.id);
          if (!entry) continue;
          const breath = Math.sin(time * 2.1 + entry.phase) * 0.055;
          const boing = ob.stateValue > 0 ? Math.sin(ob.stateValue * Math.PI * 3) * 0.28 * ob.stateValue : 0;
          entry.group.scale.set(1 + breath + boing, 1 - breath - boing * 0.8, 1 + breath + boing);
          if (entry.zzzSprite) {
            const zCycle = (time * 0.55 + entry.phase) % 1;
            entry.zzzSprite.position.set(0.4 + Math.sin(zCycle * Math.PI * 2) * 0.22, 1.85 + zCycle * 1.1, 0.75);
            entry.zzzSprite.material.opacity = Math.sin(zCycle * Math.PI) * 0.95;
          }
        } else if (ob.kind === 'orca') {
          const entry = orcaMap.get(ob.id);
          if (!entry) continue;
          entry.orca.position.set(...ob.position);
          entry.orca.quaternion.set(...ob.quaternion);
          const nearWater = ob.position[1] > -1.4 && ob.position[1] < 1.8;
          entry.ring.visible = nearWater;
          if (nearWater) {
            entry.ring.position.set(ob.position[0], -0.15, ob.position[2]);
            const pulse = 1 + Math.sin(time * 6.5) * 0.18;
            entry.ring.scale.set(pulse, pulse, 1);
          }
        } else if (
          ob.kind === 'beluga' ||
          ob.kind === 'harp_seal' ||
          ob.kind === 'ringed_seal' ||
          ob.kind === 'penguin_walker'
        ) {
          const entry = wildlifeMap.get(ob.id);
          if (!entry) continue;
          entry.group.position.set(...ob.position);
          entry.group.quaternion.set(...ob.quaternion);
          if (entry.kind === 'penguin_walker') {
            entry.group.rotateZ(Math.sin(ob.stateValue) * 0.22);
          } else if (entry.kind === 'harp_seal' || entry.kind === 'ringed_seal') {
            const wiggle = Math.sin(ob.stateValue * 1.4) * 0.08;
            entry.group.scale.set(1 + wiggle, 1 - wiggle * 0.6, 1 + wiggle);
          }
        } else if (ob.kind === 'mine') {
          const m = mineMap.get(ob.id);
          if (!m) continue;
          m.visible = !ob.exploded;
          if (!ob.exploded) {
            m.position.set(...ob.position);
            m.quaternion.set(...ob.quaternion);
          }
        } else if (ob.kind === 'sweeper') {
          const m = sweeperMap.get(ob.id);
          if (!m) continue;
          m.position.set(...ob.position);
          m.quaternion.set(...ob.quaternion);
        } else if (ob.kind === 'pendulum') {
          const entry = pendulumMap.get(ob.id);
          if (!entry) continue;
          entry.hammer.position.set(...ob.position);
          entry.hammer.quaternion.set(...ob.quaternion);
          tmpPivot.set(...entry.pivot);
          tmpHead.set(...ob.position);
          tmpMid.copy(tmpPivot).add(tmpHead).multiplyScalar(0.5);
          const len = tmpPivot.distanceTo(tmpHead);
          tmpDir.copy(tmpHead).sub(tmpPivot).normalize();
          entry.rope.position.copy(tmpMid);
          entry.rope.scale.set(1, len, 1);
          entry.rope.quaternion.setFromUnitVectors(tmpUp, tmpDir);
        } else if (ob.kind === 'checkpoint') {
          const entry = checkpointMap.get(ob.id);
          if (!entry) continue;
          entry.beaconL.rotation.y = time * 2.4;
          entry.beaconR.rotation.y = -time * 2.4;
          if (ob.activated && !entry.lit) {
            entry.lit = true;
            entry.beaconL.material = entry.plasmaMat;
            entry.beaconR.material = entry.plasmaMat;
          }
          if (entry.lit) {
            entry.plasmaMat.uniforms.uTime.value = time;
            const sc = 1.15 + Math.sin(time * 5.0) * 0.12;
            entry.beaconL.scale.setScalar(sc);
            entry.beaconR.scale.setScalar(sc);
          }
        }
      }

      for (let i = 0; i < poopPool.length; i++) {
        const mesh = poopPool[i];
        const p = poops[i];
        if (!p) {
          mesh.visible = false;
          continue;
        }
        mesh.visible = true;
        mesh.position.set(p.position[0], p.position[1], p.position[2]);
        mesh.rotation.y = p.rotationY;
        const popT = Math.min(1, p.age / 0.28);
        const bounce = popT < 1 ? Math.sin(popT * Math.PI * 0.72) * 1.18 : 1.0 + Math.sin(time * 4 + i) * 0.04;
        const sc = p.scale * Math.max(0.05, bounce);
        mesh.scale.set(sc, sc * (1 + (1 - popT) * 0.3), sc);
      }
    },
    dispose() {
      scene.remove(root);
      disposeObject3DResources(root);
    },
  };
}
