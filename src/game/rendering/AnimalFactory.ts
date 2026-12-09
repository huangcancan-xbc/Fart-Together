import * as THREE from 'three';
import { AnimalId, PlayerSimState } from '../../types/game';
import { ANIMAL_TO_MODEL_ID, MODEL_MANIFEST } from '../assets/ModelManifest';
import { createCandyFallbackProxy, modelAssets, ModelSlotHandle } from '../assets/ModelAssetManager';
import { FART_LIMITS } from '../config/constants';
import {
  createCandyGummyMaterial,
  createFreezeCubeMaterial,
  createPlasmaShaderMaterial,
  createSoftVinylMaterial,
  disposeObject3DResources,
} from './MaterialLibrary';

export interface AnimalVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  aimGuide: THREE.Group;
  chargeRing: THREE.Mesh;
  chargeRingMat: THREE.MeshBasicMaterial;
  plasmaAura: THREE.Mesh;
  plasmaAuraMat: THREE.ShaderMaterial;
  dizzyStars: THREE.Group;
  freezeCube: THREE.Group;
  contactShadow: THREE.Mesh;
  /** Smoothly integrated animation state (prevents phase-modulation twitching when speed changes!). */
  animState: {
    waddlePhase: number;
    rotX: number;
    rotZ: number;
    sx: number;
    sy: number;
    sz: number;
  };
  dispose: () => void;
}

/**
 * Builds a playable Candy-Polar Soft-Vinyl hero backed by its cached Tripo3D GLB model,
 * wrapped with expressive gameplay overlays: ground aim chevron, gas charge ring,
 * rainbow GLSL plasma aura, orbiting dizzy stars, and translucent optical-glass freeze cube.
 */
export function createAnimalVisual(animalId: AnimalId): AnimalVisual {
  const modelId = ANIMAL_TO_MODEL_ID[animalId];
  const spec = MODEL_MANIFEST[modelId];

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const modelSlot = new THREE.Group();
  modelSlot.add(createCandyFallbackProxy(spec.fallbackColor, 0.52, spec.targetMeters));
  bodyGroup.add(modelSlot);
  const slotHandle: ModelSlotHandle = modelAssets.mountIntoSlot(modelSlot, modelId);

  // Soft ground contact shadow under the animal
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 24),
    new THREE.MeshBasicMaterial({ color: 0x0c4a6e, transparent: true, opacity: 0.28, depthWrite: false })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.04;
  root.add(contactShadow);

  // Sleek glossy ground aim chevron + radial fart gas charge ring
  const aimGuide = new THREE.Group();
  const chevronShape = new THREE.Shape();
  chevronShape.moveTo(0, 0.45);
  chevronShape.lineTo(0.3, -0.14);
  chevronShape.lineTo(0, 0.02);
  chevronShape.lineTo(-0.3, -0.14);
  chevronShape.closePath();
  const chevronGeo = new THREE.ShapeGeometry(chevronShape);
  chevronGeo.rotateX(-Math.PI / 2);
  const chevron = new THREE.Mesh(
    chevronGeo,
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
  );
  chevron.position.set(0, 0.065, -1.14);
  aimGuide.add(chevron);

  const chargeRingMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const chargeRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.88, 32), chargeRingMat);
  chargeRing.rotation.x = -Math.PI / 2;
  chargeRing.position.y = 0.055;
  aimGuide.add(chargeRing);

  // Swirling GLSL Rainbow Plasma Aura when surging in Tier 3 Turbo or approaching exhaustion
  const plasmaAuraMat = createPlasmaShaderMaterial(0xffd13b, 0x38bdf8, {
    opacity: 0.92,
    intensity: 1.55,
    rainbow: true,
  });
  const plasmaAura = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.14, 14, 32), plasmaAuraMat);
  plasmaAura.rotation.x = Math.PI / 2;
  plasmaAura.position.y = 0.24;
  plasmaAura.visible = false;
  aimGuide.add(plasmaAura);
  root.add(aimGuide);

  // Orbiting candy stars when exhausted or knocked dizzy
  const dizzyStars = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      createSoftVinylMaterial(i % 2 === 0 ? 0xffd13b : 0xff6b9d, {
        emissive: 0xffd13b,
        emissiveIntensity: 0.35,
      })
    );
    star.castShadow = true;
    star.position.set(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5);
    dizzyStars.add(star);
  }
  dizzyStars.position.y = 1.76;
  dizzyStars.visible = false;
  root.add(dizzyStars);

  // Translucent Optical-Glass Crystal Ice Cube encasing the hero on Frozen Game Over!
  const freezeCube = new THREE.Group();
  const outerIce = new THREE.Mesh(new THREE.BoxGeometry(1.58, 1.84, 1.58), createFreezeCubeMaterial());
  outerIce.position.y = 0.86;
  const edgeWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.59, 1.85, 1.59)),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 })
  );
  edgeWire.position.y = 0.86;

  const cornerIceMat = createCandyGummyMaterial(0x7dd3fc, { opacity: 0.78 });
  for (const sx of [-0.74, 0.74]) {
    for (const sz of [-0.74, 0.74]) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), cornerIceMat);
      shard.position.set(sx, 1.72, sz);
      shard.rotation.set(0.4, sx, 0.3);
      freezeCube.add(shard);
    }
  }
  freezeCube.add(outerIce, edgeWire);
  freezeCube.visible = false;
  freezeCube.scale.setScalar(0.01);
  root.add(freezeCube);

  return {
    root,
    bodyGroup,
    aimGuide,
    chargeRing,
    chargeRingMat,
    plasmaAura,
    plasmaAuraMat,
    dizzyStars,
    freezeCube,
    contactShadow,
    animState: {
      waddlePhase: 0,
      rotX: 0,
      rotZ: 0,
      sx: 1,
      sy: 1,
      sz: 1,
    },
    dispose() {
      slotHandle.cancel();
      disposeObject3DResources(root);
    },
  };
}

export function updateAnimalVisual(
  visual: AnimalVisual,
  state: PlayerSimState,
  time: number,
  raftSpeed = 0,
  dt = 1 / 60
): void {
  visual.root.position.set(state.worldPos[0], state.worldPos[1], state.worldPos[2]);
  visual.root.rotation.y = state.aimAngle;

  // Case 1: Fell into polar sea -> shiver & encase inside optical refracting ice cube!
  if (state.failureReason === 'frozen' || state.fellInWater) {
    visual.aimGuide.visible = false;
    visual.contactShadow.visible = false;
    visual.dizzyStars.visible = false;
    visual.plasmaAura.visible = false;
    visual.freezeCube.visible = state.respawnProgress > 0.25;

    const lockT = Math.min(1, Math.max(0, (state.respawnProgress - 0.25) / 0.45));
    const shiver = (1 - lockT) * Math.sin(time * 48) * 0.065;
    visual.bodyGroup.position.set(shiver, 0, 0);
    visual.bodyGroup.rotation.set(-0.22 * lockT, 0, Math.sin(time * 2.5) * 0.08 * lockT);
    visual.bodyGroup.scale.set(0.96, 1.06, 0.96);

    const overshoot = lockT < 1 ? Math.sin(lockT * Math.PI * 0.65) * 1.08 : 1.0;
    visual.freezeCube.scale.setScalar(Math.max(0.01, overshoot));
    visual.root.rotation.x = Math.sin(time * 2.2) * 0.08;
    visual.root.rotation.z = Math.cos(time * 1.9) * 0.08;
    return;
  }

  // Case 2: Ice shattered ON SOLID ICE -> flop sideways dizzy on dry ice (NO freeze cube!)
  if (state.failureReason === 'shattered_on_ice') {
    visual.aimGuide.visible = false;
    visual.contactShadow.visible = true;
    visual.freezeCube.visible = false;
    visual.plasmaAura.visible = false;
    visual.dizzyStars.visible = true;
    visual.dizzyStars.rotation.y = time * 8.2;

    const flopT = Math.min(1, state.respawnProgress * 2.0);
    visual.root.rotation.x = 0;
    visual.root.rotation.z = 0;
    visual.bodyGroup.position.set(0, 0.28 * flopT, 0);
    visual.bodyGroup.rotation.set(0.28 * flopT, 0, 1.28 * flopT + Math.sin(time * 14) * 0.08);
    visual.bodyGroup.scale.set(1.08, 0.92, 1.04);
    return;
  }

  // Case 3: Hit Water Bomb -> hilarious cartwheeling skyward launch!
  if (state.failureReason === 'exploded') {
    visual.aimGuide.visible = false;
    visual.contactShadow.visible = false;
    visual.freezeCube.visible = false;
    visual.plasmaAura.visible = false;
    visual.dizzyStars.visible = true;
    visual.dizzyStars.rotation.y = time * 12.0;

    visual.root.rotation.x = 0;
    visual.root.rotation.z = 0;
    visual.bodyGroup.position.set(0, 0.18, 0);
    visual.bodyGroup.rotation.set(time * 10.5, 0, time * 7.8);
    visual.bodyGroup.scale.set(1.06, 0.94, 1.06);
    return;
  }

  visual.root.rotation.x = 0;
  visual.root.rotation.z = 0;
  visual.aimGuide.visible = true;
  visual.contactShadow.visible = true;
  visual.freezeCube.visible = false;
  visual.bodyGroup.position.set(0, 0, 0);

  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const anim = visual.animState;
  // Integrate waddle phase incrementally (ZERO frequency*time phase-modulation jitter when raftSpeed changes!)
  anim.waddlePhase = (anim.waddlePhase + safeDt * (2.6 + Math.min(3.4, raftSpeed * 0.2))) % (Math.PI * 2);

  let targetSx = 1;
  let targetSy = 1;
  let targetSz = 1;
  let targetRotX = 0;
  let targetRotZ = 0;

  if (state.isFarting) {
    // Dynamic 3-tier soft-vinyl strain: Tier 1 gentle puff -> Tier 2 cruise -> Tier 3 roaring turbo!
    const thrust = Math.max(0, Math.min(1, state.thrustLevel));
    const lowGasUrgency = Math.max(0, (0.25 - state.gasEnergy) / 0.25);
    const exertion = Math.max(thrust, lowGasUrgency * 0.85);
    const vib = Math.sin(time * 24) * (0.018 + exertion * 0.036);
    targetSx = 1 + exertion * 0.22 + vib;
    targetSz = 1 + exertion * 0.24 - vib;
    targetSy = Math.max(0.76, 1 - exertion * 0.15);
    targetRotX = 0.14 + exertion * 0.2;
    targetRotZ = Math.sin(time * 18) * (0.035 + exertion * 0.05);

    visual.chargeRingMat.opacity = 0.55 + thrust * 0.35;
    visual.chargeRing.scale.setScalar(0.84 + thrust * 0.44);
    if (state.thrustTier === 3 || state.gasEnergy <= 0.2) visual.chargeRingMat.color.setHex(0xff3b5c);
    else if (state.thrustTier === 2) visual.chargeRingMat.color.setHex(0xa3e635);
    else visual.chargeRingMat.color.setHex(0x34d399);

    visual.plasmaAura.visible = state.thrustTier === 3 || state.gasEnergy <= 0.2;
    if (visual.plasmaAura.visible) {
      visual.plasmaAuraMat.uniforms.uTime.value = time;
      visual.plasmaAura.rotation.z = time * 4.8;
      visual.plasmaAura.scale.setScalar(0.95 + thrust * 0.18 + Math.sin(time * 18) * 0.06);
    }
  } else if (state.blastStretchTimer > 0) {
    // Crisp smooth vertical pop on tap fart release
    const u = state.blastStretchTimer / FART_LIMITS.blastStretchDuration;
    targetSy = 1 + u * 0.28;
    targetSx = 1 - u * 0.1;
    targetSz = 1 - u * 0.12;
    targetRotX = -0.14 * u;
    visual.chargeRingMat.opacity = 0;
    visual.plasmaAura.visible = false;
  } else {
    // Calm, rock-steady idle breathing & smooth speed-coupled balancing sway (ZERO twitching!)
    const breath = Math.sin(time * (state.exhausted ? 7.5 : 2.8)) * (state.exhausted ? 0.055 : 0.026);
    targetSy = 1 + breath;
    targetSx = 1 - breath * 0.45;
    targetSz = 1 - breath * 0.45;
    targetRotX = Math.min(0.14, raftSpeed * 0.009);
    const moveBlend = Math.min(1, Math.max(0, (raftSpeed - 0.5) / 4.0));
    targetRotZ = state.exhausted
      ? Math.sin(time * 7.5) * 0.1
      : Math.sin(anim.waddlePhase) * (0.048 * moveBlend);
    visual.chargeRingMat.opacity = 0;
    visual.plasmaAura.visible = false;
  }

  // Smooth exponential damping across all animation channels -> butter-smooth transitions!
  const blend = Math.min(1, safeDt * (state.isFarting ? 16 : 10));
  anim.sx += (targetSx - anim.sx) * blend;
  anim.sy += (targetSy - anim.sy) * blend;
  anim.sz += (targetSz - anim.sz) * blend;
  anim.rotX += (targetRotX - anim.rotX) * blend;
  anim.rotZ += (targetRotZ - anim.rotZ) * blend;

  visual.bodyGroup.scale.set(anim.sx, anim.sy, anim.sz);
  visual.bodyGroup.rotation.x = anim.rotX;
  visual.bodyGroup.rotation.z = anim.rotZ;

  visual.dizzyStars.visible = state.exhausted;
  if (visual.dizzyStars.visible) {
    visual.dizzyStars.rotation.y = time * 6.0;
  }
}
