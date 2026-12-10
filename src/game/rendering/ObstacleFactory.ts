import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DynamicObstacleState, PoopSimState } from '../../types/game';
import { MODEL_MANIFEST, WILDLIFE_TO_MODEL_ID } from '../assets/ModelManifest';
import { createCandyFallbackProxy, modelAssets, ModelSlotHandle } from '../assets/ModelAssetManager';
import { sampleWallFrame } from '../level/CoursePerimeter';
import { CourseSpline } from '../level/CourseSpline';
import {
  CheckpointSpec,
  IcebergSpec,
  LevelDefinition,
  PolarWildlifeKind,
  SpikeStripSpec,
} from '../level/LevelTypes';
import { buildSculptedIcebergGeometry, buildWaterlineBrashIceGeometry } from './GlacierSculptor';
import {
  createArchBannerTexture,
  createCandyGummyMaterial,
  createCrystalIceMaterial,
  createPlasmaShaderMaterial,
  createSculptedGlacierMaterial,
  createSoftVinylMaterial,
  createToyMetalMaterial,
  disposeObject3DResources,
  getZzzBubbleTexture,
} from './MaterialLibrary';

export interface ObstacleVisualController {
  root: THREE.Group;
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

/**
 * Extrudes a closed 2D cross-section profile [(inwardDepth, yOffset), ...] smoothly
 * along the course spline wall [startS, endS] with watertight mitered end-caps & zero curve clipping!
 */
function extrudeCurvedWallProfile(
  spline: CourseSpline,
  startS: number,
  endS: number,
  side: -1 | 1,
  ringSamples: number,
  profileAt: (yBase: number, s: number, endTaper: number) => Array<[number, number]>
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
    const endTaper = Math.min(1, Math.max(0.0, distFromEnd / 1.4));
    const smoothTaper = endTaper * endTaper * (3 - 2 * endTaper);
    const prof = profileAt(f.y, s, smoothTaper);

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
 * Batches ALL Candy-Fused Thorny Guardrail Spikes across the entire course into just 3 draw calls!
 * Seamlessly fused DIRECTLY onto the pink-white candy-cane guardrail tube (center dIn = -0.72, y = +0.86, r = 0.48):
 * - Coaxial glossy Strawberry-Ruby Candy Sheath swells organically out of the candy rail (zero gap, harmonious palette!)
 * - Crisp Frosted Sugar-Cream Collar Rings mark the transitions & candy joints seamlessly
 * - 3 staggered rows of gleaming Frost-White Candy Thorns erupt directly OUT OF the candy rail toward the track!
 */
function buildBatchedCurvedWallSpikes(specs: SpikeStripSpec[], spline: CourseSpline): THREE.Group {
  const g = new THREE.Group();
  if (specs.length === 0) return g;

  // Harmonized Strawberry-Ruby Candy Glaze (rich vibrant danger sibling of the #ff5c8a pink-white candy cane rail!)
  const sheathMat = createSoftVinylMaterial(0xff295c, {
    roughness: 0.14,
    clearcoat: 0.98,
    rimStrength: 0.36,
  });
  // Crisp glossy sugar-frosting collar trim blending seamlessly with the white candy-cane stripes
  const collarMat = createSoftVinylMaterial(0xfff5f8, {
    roughness: 0.12,
    clearcoat: 0.96,
  });
  // Gleaming porcelain-white candy thorn spikes sprouting directly from the rail
  const spikeMat = createSoftVinylMaterial(0xffffff, {
    roughness: 0.08,
    clearcoat: 1.0,
    emissive: 0xffe4ec,
    emissiveIntensity: 0.08,
  });

  const sheathGeos: THREE.BufferGeometry[] = [];
  const collarGeos: THREE.BufferGeometry[] = [];
  const spikeGeos: THREE.BufferGeometry[] = [];

  const upVec = new THREE.Vector3(0, 1, 0);
  const tmpQuat = new THREE.Quaternion();
  const tmpMat = new THREE.Matrix4();
  const oneScale = new THREE.Vector3(1, 1, 1);

  const RAIL_D_IN = -0.72; // Exact coaxial center of the CourseScenery candy-cane guardrail tube!
  const RAIL_Y = 0.86;
  const RAIL_BASE_R = 0.48;
  const RAD_SEGS = 12;

  for (const spec of specs) {
    const spanLen = Math.max(3.0, spec.endS - spec.startS);
    const ringSamples = Math.max(10, Math.ceil(spanLen / 1.0));

    // 1. Coaxial Candy-Ruby Thorny Sheath seamlessly swelling out of the pink-white candy-cane rail!
    sheathGeos.push(
      extrudeCurvedWallProfile(
        spline,
        spec.startS,
        spec.endS,
        spec.side,
        ringSamples,
        (y, s, taper) => {
          const pts: Array<[number, number]> = [];
          const swell = 0.02 + 0.1 * taper;
          const rib = Math.sin(s * 2.1) * 0.022 * taper;
          for (let k = 0; k < RAD_SEGS; k++) {
            // CCW angle around rail centerline in (dIn, y) plane: 0 = inward (+dIn), PI/2 = top (+y)
            const ang = (k / RAD_SEGS) * Math.PI * 2;
            const cosA = Math.cos(ang);
            const sinA = Math.sin(ang);
            // Slightly fuller organic candy cushion on the inner track-facing arc where thorns erupt
            const inwardBias = Math.max(0, cosA) * 0.09 * taper;
            const r = RAIL_BASE_R + swell + rib + inwardBias;
            pts.push([RAIL_D_IN + cosA * r, y + RAIL_Y + sinA * r]);
          }
          return pts;
        }
      )
    );

    // 2. Frosted Sugar-Cream Collar Rings framing start, end & candy joints cleanly onto the rail!
    const collarStations: number[] = [spec.startS + 0.75, spec.endS - 0.75];
    for (let cs = spec.startS + 6.5; cs < spec.endS - 4.0; cs += 6.5) {
      collarStations.push(cs);
    }
    for (const cs of collarStations) {
      const f = sampleWallFrame(spline, cs, spec.side);
      // Tangent along rail direction for coaxial torus orientation
      const fNext = sampleWallFrame(spline, Math.min(spline.totalLength, cs + 0.6), spec.side);
      const tDir = new THREE.Vector3(
        fNext.x + fNext.outX * 0.72 - (f.x + f.outX * 0.72),
        fNext.y - f.y,
        fNext.z + fNext.outZ * 0.72 - (f.z + f.outZ * 0.72)
      ).normalize();
      const ringGeo = new THREE.TorusGeometry(RAIL_BASE_R + 0.11, 0.095, 8, 16);
      // Torus default normal is +Z; align +Z with rail tangent!
      tmpQuat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tDir);
      tmpMat.compose(
        new THREE.Vector3(f.x + f.outX * 0.72, f.y + RAIL_Y, f.z + f.outZ * 0.72),
        tmpQuat,
        oneScale
      );
      ringGeo.applyMatrix4(tmpMat);
      collarGeos.push(ringGeo);
    }

    // 3. Gleaming Frost-White Candy Thorns sprouting directly OUT OF the candy guardrail surface!
    const usableStart = spec.startS + 1.1;
    const usableEnd = spec.endS - 1.1;
    const usableSpan = Math.max(1.2, usableEnd - usableStart);
    const spacing = 1.25;
    const count = Math.max(3, Math.floor(usableSpan / spacing) + 1);

    const addThornOnRail = (
      f: ReturnType<typeof sampleWallFrame>,
      angRad: number,
      coneR: number,
      coneH: number
    ) => {
      const cosA = Math.cos(angRad);
      const sinA = Math.sin(angRad);
      const dir = new THREE.Vector3(f.inX * cosA, sinA, f.inZ * cosA).normalize();
      // Base embedded cleanly inside the ruby candy rail sheath (radius ~0.55), tip jutting boldly inward!
      const embedR = RAIL_BASE_R + 0.08 + coneH * 0.44;
      const dIn = RAIL_D_IN + cosA * embedR;
      const yPos = f.y + RAIL_Y + sinA * embedR;
      const pos = new THREE.Vector3(f.x + f.inX * dIn, yPos, f.z + f.inZ * dIn);
      const cone = new THREE.ConeGeometry(coneR, coneH, 10);
      tmpQuat.setFromUnitVectors(upVec, dir);
      tmpMat.compose(pos, tmpQuat, oneScale);
      cone.applyMatrix4(tmpMat);
      spikeGeos.push(cone);
    };

    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0.5 : i / (count - 1);
      const s = usableStart + usableSpan * u;
      const f = sampleWallFrame(spline, s, spec.side);
      const isNarrow = f.halfWidth <= 4.6;
      // Row A: Bold horizontal-inward thorns pointing straight at the ice edge!
      addThornOnRail(f, -0.14, isNarrow ? 0.2 : 0.25, isNarrow ? 0.62 : 0.84);
      // Row C (every other station): Dorsal crown thorns sprouting right off the top of the candy rail!
      if (i % 2 === 0) {
        addThornOnRail(f, 1.12, isNarrow ? 0.17 : 0.2, isNarrow ? 0.48 : 0.6);
      }
    }

    const midCount = Math.max(2, count - 1);
    for (let i = 0; i < midCount; i++) {
      const u = (i + 0.5) / Math.max(1, count - 1);
      const s = usableStart + usableSpan * u;
      const f = sampleWallFrame(spline, s, spec.side);
      const isNarrow = f.halfWidth <= 4.6;
      // Row B (staggered): Up-inward diagonal candy thorns!
      addThornOnRail(f, 0.48, isNarrow ? 0.19 : 0.23, isNarrow ? 0.56 : 0.74);
    }
  }

  const mergedSheath = mergeGeometries(sheathGeos, false)!;
  sheathGeos.forEach((x) => x.dispose());
  const sheathMesh = new THREE.Mesh(mergedSheath, sheathMat);
  sheathMesh.castShadow = true;
  sheathMesh.receiveShadow = true;

  const mergedCollars = mergeGeometries(collarGeos, false)!;
  collarGeos.forEach((x) => x.dispose());
  const collarsMesh = new THREE.Mesh(mergedCollars, collarMat);
  collarsMesh.castShadow = true;

  const mergedSpikes = mergeGeometries(spikeGeos, false)!;
  spikeGeos.forEach((x) => x.dispose());
  const spikesMesh = new THREE.Mesh(mergedSpikes, spikeMat);
  spikesMesh.castShadow = true;

  g.add(sheathMesh, collarsMesh, spikesMesh);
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

export function createObstacleVisuals(scene: THREE.Scene, level: LevelDefinition): ObstacleVisualController {
  const root = new THREE.Group();
  scene.add(root);

  const slotHandles: ModelSlotHandle[] = [];

  // 1. Sculpted 85%-Submerged Polar Crystal Icebergs
  const sharedGlacierMat = createSculptedGlacierMaterial();
  for (const berg of level.icebergs) {
    root.add(buildCrystalIceberg(berg, sharedGlacierMat));
  }

  // 2. Bold Spline-Curved Inner-Wall Spike Bumpers batched into just 3 draw calls!
  root.add(buildBatchedCurvedWallSpikes(level.spikeStrips, level.spline));

  // 3. Sparse Checkpoints
  const checkpointMap = new Map<
    string,
    { group: THREE.Group; beaconL: THREE.Mesh; beaconR: THREE.Mesh; plasmaMat: THREE.ShaderMaterial; lit: boolean }
  >();
  for (const cp of level.checkpoints) {
    const built = buildCheckpointGate(cp);
    root.add(built.group);
    checkpointMap.set(cp.id, { ...built, lit: false });
  }

  // 4. Pendulum Gantries anchored cleanly onto outer banks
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

  // 5. Pushable Mini Ice Floes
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

  // 6b. Heavy Pushable Giant Inflatable Rubber Ducks (synced every frame from dynamic Rapier rigid bodies!)
  const duckMap = new Map<string, { group: THREE.Group; innerTilt: THREE.Group; phase: number }>();
  for (const prop of level.scenicProps) {
    if (prop.kind !== 'giant_duck_float') continue;
    const group = new THREE.Group();
    const innerTilt = new THREE.Group();
    const modelSlot = new THREE.Group();
    modelSlot.add(createCandyFallbackProxy(MODEL_MANIFEST.prop_giant_duck_float.fallbackColor, 1.6, 2.2));
    innerTilt.add(modelSlot);
    group.add(innerTilt);
    slotHandles.push(modelAssets.mountIntoSlot(modelSlot, 'prop_giant_duck_float'));

    group.position.set(...prop.position);
    group.rotation.y = prop.rotationY;
    group.scale.setScalar(prop.scale);
    root.add(group);
    duckMap.set(prop.id, { group, innerTilt, phase: prop.rotationY * 3.0 });
  }

  // 7. Sleeping Fat Walrus Herds (Bigger, chubbier shared GLB + organic 360° headings + floating ZzZ!)
  const walrusMap = new Map<string, { group: THREE.Group; zzzSprite: THREE.Sprite | null; phase: number }>();
  const zzzTex = getZzzBubbleTexture();
  level.walruses.forEach((w, idx) => {
    const group = new THREE.Group();
    const modelSlot = new THREE.Group();
    modelSlot.add(createCandyFallbackProxy(MODEL_MANIFEST.walrus_sleeping.fallbackColor, w.radius, 1.5));
    group.add(modelSlot);
    slotHandles.push(
      modelAssets.mountIntoSlot(modelSlot, 'walrus_sleeping', {
        instanceScale: w.radius / 1.7,
      })
    );

    let zzzSprite: THREE.Sprite | null = null;
    if (w.sleeping ?? true) {
      const zMat = new THREE.SpriteMaterial({
        map: zzzTex,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      zzzSprite = new THREE.Sprite(zMat);
      zzzSprite.position.set(0.38, 1.78, 1.1);
      zzzSprite.scale.set(1.5, 1.2, 1);
      group.add(zzzSprite);
    }

    group.position.set(...w.position);
    group.rotation.y = w.facingY;
    root.add(group);
    walrusMap.set(w.id, { group, zzzSprite, phase: idx * 0.9 });
  });

  // 8. Strictly Outer-Sea-to-Outer-Sea Parabolic Arc-Leaping Orcas (GLB aligned nose-forward along -Z!)
  const orcaMap = new Map<
    string,
    {
      orca: THREE.Group;
      ring: THREE.Mesh;
      startPos: [number, number, number];
      endPos: [number, number, number];
    }
  >();
  for (const o of level.orcas) {
    const orca = new THREE.Group();
    const modelSlot = new THREE.Group();
    modelSlot.add(createCandyFallbackProxy(MODEL_MANIFEST.wildlife_orca.fallbackColor, 1.0, 3.6, true));
    orca.add(modelSlot);
    slotHandles.push(
      modelAssets.mountIntoSlot(modelSlot, 'wildlife_orca', {
        instanceScale: o.radius / 2.0,
      })
    );
    orca.position.set(o.startPos[0], -5.2, o.startPos[2]);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.25, 2.05, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(o.startPos[0], -0.22, o.startPos[2]);
    ring.visible = false;
    root.add(orca, ring);
    orcaMap.set(o.id, { orca, ring, startPos: [...o.startPos], endPos: [...o.endPos] });
  }

  // 9. Polar Wildlife Patrols (Beluga, Harp Seal, Ringed Seal, & Harmless Penguin Squads!)
  const wildlifeMap = new Map<string, { group: THREE.Group; kind: PolarWildlifeKind }>();
  for (const wl of level.wildlife) {
    const modelId = WILDLIFE_TO_MODEL_ID[wl.kind];
    const spec = MODEL_MANIFEST[modelId];
    const group = new THREE.Group();
    const modelSlot = new THREE.Group();
    modelSlot.add(createCandyFallbackProxy(spec.fallbackColor, wl.radius * 0.7, 1.3, true));
    group.add(modelSlot);
    slotHandles.push(modelAssets.mountIntoSlot(modelSlot, modelId));

    group.position.set(...wl.startPos);
    root.add(group);
    wildlifeMap.set(wl.id, { group, kind: wl.kind });
  }

  // 10. Explosive Water Bombs (Shared GLB across all 11 mines, scaled proportionally to radius!)
  const mineMap = new Map<string, THREE.Group>();
  for (const m of level.mines) {
    const group = new THREE.Group();
    const modelSlot = new THREE.Group();
    modelSlot.add(createCandyFallbackProxy(MODEL_MANIFEST.obstacle_buoy_mine.fallbackColor, m.radius, m.radius * 1.6, true));
    group.add(modelSlot);
    slotHandles.push(
      modelAssets.mountIntoSlot(modelSlot, 'obstacle_buoy_mine', {
        instanceScale: m.radius / 1.5,
      })
    );
    group.position.set(...m.position);
    root.add(group);
    mineMap.set(m.id, group);
  }

  // 11. Rotating Candy Waterwheel Sweepers (Arms match Rapier ±X/±Z cuboids + submerged lake pier!)
  const sweeperMap = new Map<string, THREE.Group>();
  const pierMat = createSoftVinylMaterial(0x0284c7, { roughness: 0.24, clearcoat: 0.8 });
  for (const sw of level.sweepers) {
    const group = new THREE.Group();
    const modelSlot = new THREE.Group();
    modelSlot.add(createCandyFallbackProxy(MODEL_MANIFEST.obstacle_candy_sweeper.fallbackColor, 1.4, 2.2));
    group.add(modelSlot);
    slotHandles.push(
      modelAssets.mountIntoSlot(modelSlot, 'obstacle_candy_sweeper', {
        instanceScale: sw.armLength / 5.0,
      })
    );

    // Anchor lake sweepers solidly into underwater lakebed so they never appear floating on open water
    const proj = level.spline.project(sw.position[0], sw.position[2]);
    if (proj.sample.zone === 'broken_sea') {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.35, 3.2, 16), pierMat);
      pier.position.y = -2.1;
      group.add(pier);
    }

    group.position.set(...sw.position);
    root.add(group);
    sweeperMap.set(sw.id, group);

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
    zoneRing.position.set(sw.position[0], sw.position[1] - 0.56, sw.position[2]);
    root.add(zoneRing);
  }

  // 12. Low Fast Spiked Magenta Roller Pendulums (GLB roller drum centered cleanly on gantry rope!)
  const pendulumMap = new Map<string, { hammer: THREE.Group; rope: THREE.Mesh; pivot: [number, number, number] }>();
  for (const pd of level.pendulums) {
    const hammer = new THREE.Group();
    const modelSlot = new THREE.Group();
    modelSlot.add(createCandyFallbackProxy(MODEL_MANIFEST.obstacle_pendulum_roller.fallbackColor, 0.9, 1.8, true));
    hammer.add(modelSlot);
    slotHandles.push(modelAssets.mountIntoSlot(modelSlot, 'obstacle_pendulum_roller'));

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

  // 13. Pre-allocated Pool of 16 3D Cartoon Poops — lazily hydrates GLB ONLY upon first poop spawn!
  const poopPool: THREE.Group[] = [];
  let poopPoolHydrated = false;
  for (let i = 0; i < 16; i++) {
    const poopGroup = new THREE.Group();
    poopGroup.add(createCandyFallbackProxy(MODEL_MANIFEST.prop_cartoon_poop.fallbackColor, 0.45, 1.1));
    poopGroup.visible = false;
    root.add(poopGroup);
    poopPool.push(poopGroup);
  }

  const ensurePoopPoolHydrated = () => {
    if (poopPoolHydrated) return;
    poopPoolHydrated = true;
    for (const slot of poopPool) {
      slotHandles.push(modelAssets.mountIntoSlot(slot, 'prop_cartoon_poop'));
    }
  };

  const tmpUp = new THREE.Vector3(0, 1, 0);
  const tmpPivot = new THREE.Vector3();
  const tmpHead = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  return {
    root,
    update(time: number, obstacles: DynamicObstacleState[], poops: PoopSimState[] = []) {
      for (const ob of obstacles) {
        if (ob.kind === 'small_ice') {
          const m = smallIceMap.get(ob.id);
          if (!m) continue;
          m.position.set(...ob.position);
          m.quaternion.set(...ob.quaternion);
        } else if (ob.kind === 'rubber_duck') {
          const entry = duckMap.get(ob.id);
          if (!entry) continue;
          entry.group.position.set(...ob.position);
          entry.group.quaternion.set(...ob.quaternion);
          entry.innerTilt.rotation.z = Math.sin(time * 1.6 + entry.phase) * 0.055;
        } else if (ob.kind === 'walrus') {
          const entry = walrusMap.get(ob.id);
          if (!entry) continue;
          const breath = Math.sin(time * 2.1 + entry.phase) * 0.055;
          const boing = ob.stateValue > 0 ? Math.sin(ob.stateValue * Math.PI * 3) * 0.28 * ob.stateValue : 0;
          entry.group.scale.set(1 + breath + boing, 1 - breath - boing * 0.8, 1 + breath + boing);
          if (entry.zzzSprite) {
            const zCycle = (time * 0.55 + entry.phase) % 1;
            entry.zzzSprite.position.set(0.38 + Math.sin(zCycle * Math.PI * 2) * 0.22, 1.65 + zCycle * 1.08, 1.1);
            entry.zzzSprite.material.opacity = Math.sin(zCycle * Math.PI) * 0.95;
          }
        } else if (ob.kind === 'orca') {
          const entry = orcaMap.get(ob.id);
          if (!entry) continue;
          entry.orca.position.set(...ob.position);
          entry.orca.quaternion.set(...ob.quaternion);
          // Anchor foaming ocean splash ring strictly at outer-sea startPos (phase 1) or endPos (phase 3)!
          if (ob.stateValue === 1 || ob.stateValue === 3) {
            const anchor = ob.stateValue === 1 ? entry.startPos : entry.endPos;
            entry.ring.visible = true;
            entry.ring.position.set(anchor[0], -0.22, anchor[2]);
            const pulse = 1 + Math.sin(time * 7.5) * 0.22;
            entry.ring.scale.set(pulse, pulse, 1);
          } else {
            entry.ring.visible = false;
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

      if (poops.length > 0) {
        ensurePoopPoolHydrated();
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
      for (const h of slotHandles) h.cancel();
      scene.remove(root);
      disposeObject3DResources(root);
    },
  };
}
