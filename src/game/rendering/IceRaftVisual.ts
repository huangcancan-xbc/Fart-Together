import * as THREE from 'three';
import { RaftSimState } from '../../types/game';
import { RAFT_HEIGHT, RAFT_RADIUS } from '../config/constants';
import {
  createCandyGummyMaterial,
  createCrystalIceMaterial,
  disposeObject3DResources,
} from './MaterialLibrary';

export interface IceRaftVisual {
  root: THREE.Group;
  tiltGroup: THREE.Group;
  blockGroup: THREE.Group;
  slabMesh: THREE.Mesh;
  foamRing: THREE.Mesh;
  dispose: () => void;
}

/**
 * Pure monolithic sculpted Optical-Glass Crystal Ice Block (zero ropes, cleats, or ornaments!):
 * - Faceted organic 10-sided glacial slab with IOR 1.31 optical refraction & frost luster
 * - Translucent inner glacial frost core for crisp crystalline depth
 * - Deep sapphire submerged keel refracting visibly beneath the two-pass turquoise ocean
 */
export function createIceRaftVisual(): IceRaftVisual {
  const root = new THREE.Group();
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const blockGroup = new THREE.Group();
  tiltGroup.add(blockGroup);

  // Organic beveled 10-sided glacial ice crystal silhouette
  const shape = new THREE.Shape();
  const pts = 10;
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const r = RAFT_RADIUS * (0.97 + Math.sin(a * 3 + 0.5) * 0.045 + Math.cos(a * 5) * 0.025);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  // Main monolithic refracting optical-glass crystal ice slab
  const slabGeo = new THREE.ExtrudeGeometry(shape, {
    depth: RAFT_HEIGHT * 0.8,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 3,
  });
  slabGeo.rotateX(Math.PI / 2);
  slabGeo.translate(0, RAFT_HEIGHT * 0.38, 0);

  const slabMat = createCrystalIceMaterial(0x7be0ff, { opticalGlass: true, unique: true });
  const slabMesh = new THREE.Mesh(slabGeo, slabMat);
  slabMesh.castShadow = true;
  slabMesh.receiveShadow = true;
  blockGroup.add(slabMesh);

  // Subtle internal crystalline frost core visible through the optical-glass ice top (pure ice look!)
  const coreGeo = new THREE.ExtrudeGeometry(shape, {
    depth: RAFT_HEIGHT * 0.34,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  coreGeo.rotateX(Math.PI / 2);
  coreGeo.scale(0.82, 1, 0.82);
  coreGeo.translate(0, RAFT_HEIGHT * 0.24, 0);
  const coreMesh = new THREE.Mesh(
    coreGeo,
    createCrystalIceMaterial(0xd8f8ff, { opacity: 0.55, emissiveIntensity: 0.14 })
  );
  coreMesh.receiveShadow = true;
  blockGroup.add(coreMesh);

  // Deep underwater sapphire glacial keel visibly refracting through clear turquoise water!
  const keel = new THREE.Mesh(
    new THREE.CylinderGeometry(RAFT_RADIUS * 0.9, RAFT_RADIUS * 0.52, RAFT_HEIGHT * 1.15, 10),
    createCandyGummyMaterial(0x0384c7, { opacity: 0.92, emissiveIntensity: 0.24 })
  );
  keel.position.y = -0.44;
  blockGroup.add(keel);

  // Delicate translucent sea-spray foam halo when floating in ponds & Crystal Lake
  const foamRing = new THREE.Mesh(
    new THREE.RingGeometry(RAFT_RADIUS * 1.05, RAFT_RADIUS * 1.34, 32),
    new THREE.MeshBasicMaterial({
      color: 0xe6fbff,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  foamRing.rotation.x = -Math.PI / 2;
  foamRing.position.y = -0.1;
  foamRing.visible = false;
  root.add(foamRing);

  return {
    root,
    tiltGroup,
    blockGroup,
    slabMesh,
    foamRing,
    dispose() {
      disposeObject3DResources(root);
    },
  };
}

export function updateIceRaftVisual(
  visual: IceRaftVisual,
  state: RaftSimState,
  time: number,
  invulnTimer = 0
): void {
  visual.root.position.set(state.position[0], state.position[1], state.position[2]);
  visual.root.quaternion.set(
    state.quaternion[0],
    state.quaternion[1],
    state.quaternion[2],
    state.quaternion[3]
  );

  // Subtle purely visual buoyancy sway & rollercoaster slope hugging (never flips!)
  const seaSway = state.zone === 'broken_sea' ? Math.sin(time * 2.4) * 0.04 : 0;
  const seaRoll = state.zone === 'broken_sea' ? Math.cos(time * 1.9) * 0.036 : 0;
  visual.tiltGroup.rotation.x = state.slopePitch + seaSway;
  visual.tiltGroup.rotation.z = seaRoll;

  if (state.shattered) {
    visual.root.visible = false;
    return;
  }

  // Gentle crisp blink during 1.0s post-respawn invulnerability
  visual.root.visible = invulnTimer <= 0 || Math.floor(time * 16) % 2 === 0;

  visual.foamRing.visible = state.zone === 'broken_sea';
  if (visual.foamRing.visible) {
    visual.foamRing.position.y = -0.26 - state.position[1];
    const pulse = 1 + Math.sin(time * 4.8) * 0.05;
    visual.foamRing.scale.set(pulse, pulse, 1);
  }
}
