import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RaftSimState } from '../../types/game';
import { RAFT_HEIGHT, RAFT_RADIUS } from '../config/constants';
import {
  createCandyGummyMaterial,
  createCrystalIceMaterial,
  createInflatableMaterial,
  createSoftVinylMaterial,
  createToyMetalMaterial,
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
 * Builds ONE single monolithic sculpted octagonal Optical-Glass Crystal Ice Block
 * (IOR 1.31 + dispersion, deep turquoise submerged glacier keel, frosted snow cushion deck,
 * brushed brass cleats & candy-striped rescue bumper cord). One-hit shatter -> respawns fresh!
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

  // Main monolithic refracting optical-glass ice slab!
  const slabGeo = new THREE.ExtrudeGeometry(shape, {
    depth: RAFT_HEIGHT * 0.78,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 3,
  });
  slabGeo.rotateX(Math.PI / 2);
  slabGeo.translate(0, RAFT_HEIGHT * 0.36, 0);

  const slabMat = createCrystalIceMaterial(0x7be0ff, { opticalGlass: true, unique: true });
  const slabMesh = new THREE.Mesh(slabGeo, slabMat);
  slabMesh.castShadow = true;
  slabMesh.receiveShadow = true;
  blockGroup.add(slabMesh);

  // Deep underwater sapphire glacial keel visibly refracting through clear turquoise water!
  const keel = new THREE.Mesh(
    new THREE.CylinderGeometry(RAFT_RADIUS * 0.9, RAFT_RADIUS * 0.52, RAFT_HEIGHT * 1.15, 10),
    createCandyGummyMaterial(0x0384c7, { opacity: 0.92, emissiveIntensity: 0.24 })
  );
  keel.position.y = -0.44;
  blockGroup.add(keel);

  // Soft pillowy frosted snow top deck cushion
  const snowGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  snowGeo.rotateX(Math.PI / 2);
  snowGeo.scale(0.84, 1, 0.84);
  snowGeo.translate(0, RAFT_HEIGHT * 0.48, 0);
  const snowDeck = new THREE.Mesh(
    snowGeo,
    createSoftVinylMaterial(0xf7feff, { roughness: 0.4, clearcoat: 0.34, sheen: 0.75 })
  );
  snowDeck.receiveShadow = true;
  blockGroup.add(snowDeck);

  // Glossy candy-striped perimeter bumper rope hugging the ice block
  const bumperCord = new THREE.Mesh(
    new THREE.TorusGeometry(RAFT_RADIUS * 0.96, 0.085, 10, 36),
    createInflatableMaterial('#ff476f', '#ffffff', 8, 1)
  );
  bumperCord.rotation.x = Math.PI / 2;
  bumperCord.position.y = 0.14;
  blockGroup.add(bumperCord);

  // 4 brushed anisotropic brass mooring cleats merged into 1 draw call
  const metalMat = createToyMetalMaterial(0xfbbf24);
  const cleatGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const cg = new THREE.TorusGeometry(0.13, 0.036, 8, 14);
    cg.rotateY(-a);
    cg.translate(Math.cos(a) * (RAFT_RADIUS * 0.78), 0.38, Math.sin(a) * (RAFT_RADIUS * 0.78));
    cleatGeos.push(cg);
  }
  const mergedCleats = mergeGeometries(cleatGeos, false)!;
  cleatGeos.forEach((x) => x.dispose());
  blockGroup.add(new THREE.Mesh(mergedCleats, metalMat));

  // Cute mini candy-striped rescue lifebuoy mounted on the front bow (-Z)
  const miniBuoy = new THREE.Mesh(
    new THREE.TorusGeometry(0.26, 0.09, 12, 20),
    createInflatableMaterial('#ff476f', '#ffffff', 4, 1)
  );
  miniBuoy.position.set(0, 0.38, -RAFT_RADIUS * 0.94);
  miniBuoy.rotation.x = 0.72;
  miniBuoy.castShadow = true;
  blockGroup.add(miniBuoy);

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
  const seaSway = state.zone === 'broken_sea' ? Math.sin(time * 2.6) * 0.048 : 0;
  const seaRoll = state.zone === 'broken_sea' ? Math.cos(time * 2.1) * 0.042 : 0;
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
    // Keep foam ring pinned cleanly onto the turquoise water surface (mean y=-0.30) regardless of buoyant heave!
    visual.foamRing.position.y = -0.26 - state.position[1];
    const pulse = 1 + Math.sin(time * 5.2) * 0.06;
    visual.foamRing.scale.set(pulse, pulse, 1);
  }
}
