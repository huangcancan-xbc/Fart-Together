import * as THREE from 'three';
import { AnimalId, PlayerSimState } from '../../types/game';
import { ANIMAL_PROFILES } from '../config/animals';
import { FART_LIMITS } from '../config/constants';
import {
  createCandyGummyMaterial,
  createFreezeCubeMaterial,
  createKnitCandyMaterial,
  createPlasmaShaderMaterial,
  createSoftVinylMaterial,
  createToyMetalMaterial,
  disposeObject3DResources,
} from './MaterialLibrary';

const tmpBlushCol = new THREE.Color();
const tmpRedCol = new THREE.Color(0xff1e56);

export interface AnimalVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  buttGroup: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  lidL: THREE.Mesh;
  lidR: THREE.Mesh;
  cheekL: THREE.Mesh;
  cheekR: THREE.Mesh;
  pupilL: THREE.Mesh;
  pupilR: THREE.Mesh;
  aimGuide: THREE.Group;
  chargeRing: THREE.Mesh;
  chargeRingMat: THREE.MeshBasicMaterial;
  plasmaAura: THREE.Mesh;
  plasmaAuraMat: THREE.ShaderMaterial;
  dizzyStars: THREE.Group;
  freezeCube: THREE.Group;
  contactShadow: THREE.Mesh;
  dispose: () => void;
}

function makeVinylMesh(
  geo: THREE.BufferGeometry,
  color: number,
  opts?: Parameters<typeof createSoftVinylMaterial>[1]
): THREE.Mesh {
  const m = new THREE.Mesh(geo, createSoftVinylMaterial(color, opts));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Oversized glossy collector-toy marble eyes with dual specular catchlights,
 * animated blinking soft-vinyl eyelids, and expressive furrowed eyebrows!
 */
function buildCandyEyes(
  zFront: number,
  yEye: number,
  spread: number,
  browColor: number,
  lidColor: number,
  lopsided = false
): {
  group: THREE.Group;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  lidL: THREE.Mesh;
  lidR: THREE.Mesh;
  pupilL: THREE.Mesh;
  pupilR: THREE.Mesh;
} {
  const g = new THREE.Group();
  const scleraMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });
  const pupilMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1526,
    roughness: 0.04,
    clearcoat: 1.0,
  });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const browMat = createSoftVinylMaterial(browColor, { roughness: 0.28 });
  const lidMat = createSoftVinylMaterial(lidColor, { roughness: 0.26 });

  const brows: THREE.Mesh[] = [];
  const lids: THREE.Mesh[] = [];
  const pupils: THREE.Mesh[] = [];

  for (const side of [-1, 1]) {
    const scaleBias = lopsided ? (side === -1 ? 1.13 : 0.91) : 1.0;
    const eyeR = 0.128 * scaleBias;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(eyeR, 20, 16), scleraMat);
    eye.scale.set(0.96, 1.14, 0.84);
    eye.position.set(side * spread, yEye + (lopsided && side === -1 ? 0.022 : 0), zFront);
    eye.castShadow = true;

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.069 * scaleBias, 16, 12), pupilMat);
    pupil.position.set(side * 0.012, 0.005, -0.078);
    eye.add(pupil);
    pupils.push(pupil);

    // Dual candy marble specular catchlights
    const glint1 = new THREE.Mesh(new THREE.SphereGeometry(0.027, 8, 8), glintMat);
    glint1.position.set(side * 0.033, 0.044, -0.129);
    const glint2 = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), glintMat);
    glint2.position.set(-side * 0.022, -0.029, -0.126);
    eye.add(glint1, glint2);

    // Animated upper soft-vinyl eyelid cap
    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(eyeR * 1.06, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      lidMat
    );
    lid.rotation.x = -0.95; // open position
    eye.add(lid);
    lids.push(lid);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.135, 6, 10), browMat);
    brow.rotation.z = Math.PI / 2 + side * 0.12;
    brow.position.set(side * spread, yEye + 0.165, zFront - 0.03);
    brows.push(brow);

    g.add(eye, brow);
  }

  return {
    group: g,
    browL: brows[0],
    browR: brows[1],
    lidL: lids[0],
    lidR: lids[1],
    pupilL: pupils[0],
    pupilR: pupils[1],
  };
}

/**
 * Builds one of 4 sculpted collector-toy Candy Soft-Vinyl animals with curved organic torsos,
 * glossy clearcoat cheeks, textured winter/waterpark accessories, metallic hardware, and translucent freeze cube.
 */
export function createAnimalVisual(animalId: AnimalId): AnimalVisual {
  const profile = ANIMAL_PROFILES[animalId];
  const pal = profile.palette;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Curved pear-shaped plump soft-vinyl torso via LatheGeometry
  const torsoPts = [
    new THREE.Vector2(0.0, 0.05),
    new THREE.Vector2(0.3, 0.1),
    new THREE.Vector2(0.46, 0.32),
    new THREE.Vector2(0.44, 0.62),
    new THREE.Vector2(0.35, 0.85),
    new THREE.Vector2(0.0, 0.93),
  ];
  const torso = makeVinylMesh(new THREE.LatheGeometry(torsoPts, 28), pal.body);
  torso.position.set(0, 0.06, 0.03);
  torso.rotation.x = 0.22;
  bodyGroup.add(torso);

  // Plump marshmallow belly insert
  const belly = makeVinylMesh(new THREE.SphereGeometry(0.36, 20, 16), pal.belly, {
    roughness: 0.28,
    clearcoat: 0.72,
  });
  belly.scale.set(0.95, 1.18, 0.56);
  belly.position.set(0, 0.48, -0.21);
  bodyGroup.add(belly);

  // Bouncy soft-vinyl double-cheek booty facing backward (+Z)
  const buttGroup = new THREE.Group();
  for (const side of [-1, 1]) {
    const cheek = makeVinylMesh(new THREE.SphereGeometry(0.25, 20, 16), pal.body, {
      roughness: 0.2,
      clearcoat: 0.92,
    });
    cheek.scale.set(0.96, 0.94, 1.06);
    cheek.position.set(side * 0.158, 0.39, 0.36);
    buttGroup.add(cheek);
  }
  bodyGroup.add(buttGroup);

  // Sculpted feet with cute toes / paw pads
  const footColor = animalId === 'penguin' || animalId === 'rubber_duck' ? pal.accent : pal.body;
  for (const side of [-1, 1]) {
    const leg = makeVinylMesh(new THREE.CapsuleGeometry(0.098, 0.12, 8, 12), pal.body);
    leg.position.set(side * 0.175, 0.16, 0.18);
    const foot = makeVinylMesh(new THREE.SphereGeometry(0.13, 16, 12), footColor, {
      roughness: 0.18,
      clearcoat: 0.88,
    });
    foot.scale.set(1.16, 0.5, 1.44);
    foot.position.set(side * 0.185, 0.06, 0.11);
    bodyGroup.add(leg, foot);

    // Three adorable rounded toes on front of each foot
    for (const tOff of [-0.06, 0, 0.06]) {
      const toe = makeVinylMesh(new THREE.SphereGeometry(0.042, 8, 8), footColor);
      toe.position.set(side * 0.185 + tOff, 0.048, -0.055);
      bodyGroup.add(toe);
    }
  }

  // Articulated sculpted flippers / wings / paws
  const makeArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.4, 0.63, -0.02);
    const arm = makeVinylMesh(new THREE.CapsuleGeometry(0.095, 0.26, 8, 14), pal.body);
    arm.rotation.x = Math.PI / 2.6;
    arm.rotation.z = side * -0.28;
    arm.position.set(side * 0.06, -0.05, -0.14);
    const paw = makeVinylMesh(
      new THREE.SphereGeometry(0.118, 14, 12),
      animalId === 'rubber_duck' ? pal.body : pal.belly
    );
    paw.scale.set(1.05, 0.85, 1.15);
    paw.position.set(side * 0.11, -0.11, -0.29);
    pivot.add(arm, paw);
    bodyGroup.add(pivot);
    return pivot;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  const blushMat = createSoftVinylMaterial(pal.cheek, {
    roughness: 0.18,
    clearcoat: 0.94,
    rimStrength: 0.15,
    unique: true,
  });
  const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.092, 14, 12), blushMat);
  cheekL.scale.set(1.32, 0.82, 0.55);
  const cheekR = new THREE.Mesh(new THREE.SphereGeometry(0.092, 14, 12), blushMat);
  cheekR.scale.set(1.32, 0.82, 0.55);

  let eyesObj: ReturnType<typeof buildCandyEyes>;

  if (animalId === 'penguin') {
    const head = makeVinylMesh(new THREE.SphereGeometry(0.36, 24, 20), pal.body);
    head.scale.set(1.05, 0.96, 1.0);
    head.position.set(0, 0.97, -0.1);

    // Creamy soft-vinyl face heart-mask
    const faceMask = makeVinylMesh(new THREE.SphereGeometry(0.28, 18, 14), pal.belly);
    faceMask.scale.set(1.06, 0.92, 0.45);
    faceMask.position.set(0, 0.93, -0.31);

    // Sculpted tangerine gummy beak
    const beakTop = makeVinylMesh(new THREE.SphereGeometry(0.135, 16, 14), pal.accent, {
      roughness: 0.14,
      clearcoat: 0.98,
    });
    beakTop.scale.set(1.38, 0.62, 1.56);
    beakTop.position.set(0, 0.89, -0.47);
    const beakBot = makeVinylMesh(new THREE.SphereGeometry(0.098, 12, 10), 0xea580c);
    beakBot.scale.set(1.16, 0.52, 1.24);
    beakBot.position.set(0, 0.83, -0.43);

    // Golden macaroni crest feathers
    for (const side of [-1, 1]) {
      const tuft = makeVinylMesh(new THREE.CapsuleGeometry(0.044, 0.17, 6, 10), 0xffd13b);
      tuft.position.set(side * 0.16, 1.25, -0.08);
      tuft.rotation.z = side * -0.52;
      tuft.rotation.x = 0.24;
      bodyGroup.add(tuft);
    }

    // Translucent glossy mint inflatable swim ring with welded white air-valve plug & decorative stripes!
    const swimRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.14, 16, 32),
      createCandyGummyMaterial(pal.secondary, { opacity: 0.82 })
    );
    swimRing.rotation.x = Math.PI / 2;
    swimRing.position.set(0, 0.42, 0.04);
    swimRing.castShadow = true;

    const valvePlug = makeVinylMesh(new THREE.CylinderGeometry(0.035, 0.045, 0.08, 10), 0xffffff);
    valvePlug.position.set(0.42, 0.56, -0.14);
    valvePlug.rotation.z = -0.35;

    const tail = makeVinylMesh(new THREE.ConeGeometry(0.11, 0.24, 10), pal.body);
    tail.rotation.x = Math.PI / 2.2;
    tail.position.set(0, 0.28, 0.57);

    eyesObj = buildCandyEyes(-0.4, 1.03, 0.135, 0xffd13b, pal.body, true);
    cheekL.position.set(-0.245, 0.88, -0.35);
    cheekR.position.set(0.245, 0.88, -0.35);
    bodyGroup.add(head, faceMask, beakTop, beakBot, swimRing, valvePlug, tail, eyesObj.group, cheekL, cheekR);
  } else if (animalId === 'polar_bear') {
    const head = makeVinylMesh(new THREE.SphereGeometry(0.38, 24, 20), pal.body);
    head.scale.set(1.06, 0.95, 1.0);
    head.position.set(0, 0.98, -0.09);

    const snout = makeVinylMesh(new THREE.SphereGeometry(0.17, 18, 14), 0xffffff);
    snout.scale.set(1.24, 0.86, 1.15);
    snout.position.set(0, 0.89, -0.44);

    const nose = makeVinylMesh(new THREE.SphereGeometry(0.072, 14, 12), 0x3b2838, {
      roughness: 0.08,
      clearcoat: 1.0,
    });
    nose.scale.set(1.28, 0.82, 0.86);
    nose.position.set(0, 0.95, -0.59);

    // Chubby ears with rosy gummy inner pads
    for (const side of [-1, 1]) {
      const ear = makeVinylMesh(new THREE.SphereGeometry(0.13, 14, 12), pal.body);
      ear.position.set(side * 0.28, 1.25, -0.05);
      const inner = makeVinylMesh(new THREE.SphereGeometry(0.072, 10, 10), pal.cheek);
      inner.position.set(side * 0.28, 1.25, -0.125);
      bodyGroup.add(ear, inner);
    }

    // Cozy textured cable-knit candy scarf with dangling pom-pom tassel & brass tag!
    const scarfMat = createKnitCandyMaterial('#ff476f', '#ffffff');
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.1, 14, 28), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 0.72, -0.04);
    scarf.castShadow = true;

    const scarfTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.28, 8, 12), scarfMat);
    scarfTail.position.set(0.24, 0.6, 0.28);
    scarfTail.rotation.set(0.55, 0.2, -0.25);

    const pomPom = makeVinylMesh(new THREE.SphereGeometry(0.09, 12, 10), 0xffd13b);
    pomPom.position.set(0.29, 0.45, 0.4);

    const puffTail = makeVinylMesh(new THREE.SphereGeometry(0.13, 12, 10), pal.body);
    puffTail.position.set(0, 0.36, 0.56);

    eyesObj = buildCandyEyes(-0.41, 1.05, 0.145, 0x64748b, pal.body);
    cheekL.position.set(-0.265, 0.91, -0.36);
    cheekR.position.set(0.265, 0.91, -0.36);
    bodyGroup.add(head, snout, nose, scarf, scarfTail, pomPom, puffTail, eyesObj.group, cheekL, cheekR);
  } else if (animalId === 'seal') {
    const head = makeVinylMesh(new THREE.SphereGeometry(0.38, 24, 20), pal.body);
    head.scale.set(1.07, 0.94, 1.02);
    head.position.set(0, 0.94, -0.09);

    for (const side of [-1, 1]) {
      const pad = makeVinylMesh(new THREE.SphereGeometry(0.125, 16, 12), pal.belly);
      pad.position.set(side * 0.092, 0.85, -0.44);
      bodyGroup.add(pad);
      for (let w = -1; w <= 1; w++) {
        const whisk = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.011, 0.2, 4, 6),
          createSoftVinylMaterial(0x334155)
        );
        whisk.rotation.z = Math.PI / 2 + side * w * 0.22;
        whisk.position.set(side * 0.24, 0.85 + w * 0.032, -0.44);
        bodyGroup.add(whisk);
      }
    }
    const nose = makeVinylMesh(new THREE.SphereGeometry(0.07, 12, 10), 0x1e293b, {
      roughness: 0.06,
      clearcoat: 1.0,
    });
    nose.position.set(0, 0.92, -0.53);

    // Forked squishy seal tail flukes
    for (const side of [-1, 1]) {
      const fluke = makeVinylMesh(new THREE.SphereGeometry(0.145, 12, 10), 0x647cd9);
      fluke.scale.set(0.75, 0.35, 1.78);
      fluke.rotation.y = side * 0.4;
      fluke.position.set(side * 0.12, 0.22, 0.62);
      bodyGroup.add(fluke);
    }

    // Mini glossy yellow rubber-ducky wearing tiny sunglasses perched on the seal's head!
    const miniDuck = new THREE.Group();
    const dBody = makeVinylMesh(new THREE.SphereGeometry(0.135, 14, 12), 0xffcf26);
    dBody.scale.set(0.95, 0.85, 1.25);
    const dHead = makeVinylMesh(new THREE.SphereGeometry(0.094, 14, 12), 0xffcf26);
    dHead.position.set(0, 0.125, -0.07);
    const dBill = makeVinylMesh(new THREE.SphereGeometry(0.048, 8, 8), 0xff6b35);
    dBill.scale.set(1.25, 0.52, 1.4);
    dBill.position.set(0, 0.115, -0.165);
    const dShades = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.045, 0.04), createToyMetalMaterial(0x1e293b));
    dShades.position.set(0, 0.145, -0.14);
    miniDuck.add(dBody, dHead, dBill, dShades);
    miniDuck.position.set(0, 1.33, -0.08);
    bodyGroup.add(miniDuck);

    eyesObj = buildCandyEyes(-0.4, 1.01, 0.145, 0x475569, pal.body);
    cheekL.position.set(-0.265, 0.86, -0.37);
    cheekR.position.set(0.265, 0.86, -0.37);
    bodyGroup.add(head, nose, eyesObj.group, cheekL, cheekR);
  } else {
    // Mango-Yellow Soft-Vinyl Duck with metallic-buckled snorkel goggles & breathing snorkel tube!
    const head = makeVinylMesh(new THREE.SphereGeometry(0.37, 24, 20), pal.body, {
      roughness: 0.18,
      clearcoat: 0.94,
    });
    head.position.set(0, 0.98, -0.09);

    const bill = makeVinylMesh(new THREE.SphereGeometry(0.165, 18, 14), pal.accent, {
      roughness: 0.12,
      clearcoat: 0.98,
    });
    bill.scale.set(1.48, 0.56, 1.54);
    bill.position.set(0, 0.87, -0.48);

    const curl = makeVinylMesh(new THREE.CapsuleGeometry(0.048, 0.17, 6, 10), pal.body);
    curl.position.set(0, 1.35, -0.08);
    curl.rotation.x = 0.45;

    // Detailed waterpark snorkeling goggles with metallic side clips & snorkel tube!
    const strap = makeVinylMesh(new THREE.TorusGeometry(0.36, 0.038, 10, 24), 0x0ea5e9);
    strap.rotation.x = Math.PI / 2;
    strap.position.set(0, 1.17, -0.09);

    const metalMat = createToyMetalMaterial(0xe2e8f0);
    const lensMat = createCandyGummyMaterial(pal.secondary, { opacity: 0.72 });
    for (const side of [-1, 1]) {
      const frame = makeVinylMesh(new THREE.TorusGeometry(0.115, 0.032, 10, 18), 0xff476f);
      frame.position.set(side * 0.138, 1.18, -0.41);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.04, 16), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(side * 0.138, 1.18, -0.4);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.06), metalMat);
      buckle.position.set(side * 0.36, 1.17, -0.14);
      bodyGroup.add(frame, lens, buckle);
    }

    // Side snorkel breathing tube with bright coral tip!
    const snorkel = makeVinylMesh(new THREE.CylinderGeometry(0.038, 0.038, 0.48, 10), 0x2de1fc);
    snorkel.position.set(0.39, 1.24, -0.12);
    snorkel.rotation.z = -0.12;
    const snorkelTip = makeVinylMesh(new THREE.CylinderGeometry(0.044, 0.044, 0.09, 10), 0xff476f);
    snorkelTip.position.set(0.42, 1.48, -0.12);
    bodyGroup.add(snorkel, snorkelTip);

    const tail = makeVinylMesh(new THREE.ConeGeometry(0.135, 0.27, 10), pal.body);
    tail.rotation.x = Math.PI / 2.6;
    tail.position.set(0, 0.36, 0.57);

    eyesObj = buildCandyEyes(-0.4, 1.0, 0.138, 0xd97706, pal.body, true);
    cheekL.position.set(-0.255, 0.87, -0.36);
    cheekR.position.set(0.255, 0.87, -0.36);
    bodyGroup.add(head, bill, curl, strap, tail, eyesObj.group, cheekL, cheekR);
  }

  // Soft ground contact shadow under the animal
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.58, 24),
    new THREE.MeshBasicMaterial({ color: 0x0c4a6e, transparent: true, opacity: 0.28, depthWrite: false })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.04;
  root.add(contactShadow);

  // Sleek glossy ground aim chevron + radial fart charge ring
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
  chevron.position.set(0, 0.065, -1.08);
  aimGuide.add(chevron);

  const chargeRingMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const chargeRing = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.84, 32), chargeRingMat);
  chargeRing.rotation.x = -Math.PI / 2;
  chargeRing.position.y = 0.055;
  aimGuide.add(chargeRing);

  // Swirling GLSL Rainbow Plasma Aura that ignites when charge enters the Golden Sweet-Spot!
  const plasmaAuraMat = createPlasmaShaderMaterial(0xffd13b, 0x38bdf8, {
    opacity: 0.92,
    intensity: 1.55,
    rainbow: true,
  });
  const plasmaAura = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.14, 14, 32), plasmaAuraMat);
  plasmaAura.rotation.x = Math.PI / 2;
  plasmaAura.position.y = 0.24;
  plasmaAura.visible = false;
  aimGuide.add(plasmaAura);
  root.add(aimGuide);

  // Orbiting candy stars when dizzy
  const dizzyStars = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const star = makeVinylMesh(new THREE.OctahedronGeometry(0.11, 0), i % 2 === 0 ? 0xffd13b : 0xff6b9d, {
      emissive: 0xffd13b,
      emissiveIntensity: 0.35,
    });
    star.position.set(Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46);
    dizzyStars.add(star);
  }
  dizzyStars.position.y = 1.66;
  dizzyStars.visible = false;
  root.add(dizzyStars);

  // Translucent Crystal Ice Cube encasing the animal on Frozen Game Over!
  const freezeCube = new THREE.Group();
  const outerIce = new THREE.Mesh(new THREE.BoxGeometry(1.46, 1.72, 1.46), createFreezeCubeMaterial());
  outerIce.position.y = 0.8;
  const edgeWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.47, 1.73, 1.47)),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 })
  );
  edgeWire.position.y = 0.8;

  const cornerIceMat = createCandyGummyMaterial(0x7dd3fc, { opacity: 0.78 });
  for (const sx of [-0.68, 0.68]) {
    for (const sz of [-0.68, 0.68]) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), cornerIceMat);
      shard.position.set(sx, 1.6, sz);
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
    buttGroup,
    armL,
    armR,
    browL: eyesObj.browL,
    browR: eyesObj.browR,
    lidL: eyesObj.lidL,
    lidR: eyesObj.lidR,
    cheekL,
    cheekR,
    pupilL: eyesObj.pupilL,
    pupilR: eyesObj.pupilR,
    aimGuide,
    chargeRing,
    chargeRingMat,
    plasmaAura,
    plasmaAuraMat,
    dizzyStars,
    freezeCube,
    contactShadow,
    dispose() {
      disposeObject3DResources(root);
    },
  };
}

export function updateAnimalVisual(
  visual: AnimalVisual,
  state: PlayerSimState,
  time: number,
  raftSpeed = 0
): void {
  visual.root.position.set(state.worldPos[0], state.worldPos[1], state.worldPos[2]);
  visual.root.rotation.y = state.aimAngle;

  // Case 1: Actually fell in water -> encase inside optical refracting ice cube!
  if (state.failureReason === 'frozen' || state.fellInWater) {
    visual.aimGuide.visible = false;
    visual.contactShadow.visible = false;
    visual.dizzyStars.visible = false;
    visual.plasmaAura.visible = false;
    visual.freezeCube.visible = state.respawnProgress > 0.25;

    const lockT = Math.min(1, Math.max(0, (state.respawnProgress - 0.25) / 0.45));
    const shiver = (1 - lockT) * Math.sin(time * 48) * 0.06;
    visual.bodyGroup.position.set(shiver, 0, 0);
    visual.bodyGroup.rotation.set(-0.22 * lockT, 0, Math.sin(time * 2.5) * 0.08 * lockT);
    visual.bodyGroup.scale.set(0.96, 1.06, 0.96);

    visual.armL.rotation.z = -1.25;
    visual.armR.rotation.z = 1.25;
    visual.lidL.rotation.x = -1.25;
    visual.lidR.rotation.x = -1.25;
    visual.browL.rotation.z = Math.PI / 2 + 0.36;
    visual.browR.rotation.z = Math.PI / 2 - 0.36;
    visual.pupilL.scale.setScalar(0.7);
    visual.pupilR.scale.setScalar(0.7);

    const overshoot = lockT < 1 ? Math.sin(lockT * Math.PI * 0.65) * 1.08 : 1.0;
    visual.freezeCube.scale.setScalar(Math.max(0.01, overshoot));
    visual.root.rotation.x = Math.sin(time * 2.2) * 0.08;
    visual.root.rotation.z = Math.cos(time * 1.9) * 0.08;
    return;
  }

  // Case 2: Ice shattered ON SOLID ICE -> flop dizzy on dry ice (NO freeze cube, NO water!)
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
    visual.bodyGroup.position.set(0, 0.22 * flopT, 0);
    visual.bodyGroup.rotation.set(0.32 * flopT, 0, 1.28 * flopT + Math.sin(time * 14) * 0.08);
    visual.bodyGroup.scale.set(1.08, 0.92, 1.04);
    visual.armL.rotation.z = -0.85 + Math.sin(time * 18) * 0.35;
    visual.armR.rotation.z = 0.85 - Math.sin(time * 18) * 0.35;
    visual.lidL.rotation.x = -0.35;
    visual.lidR.rotation.x = -0.35;
    return;
  }

  // Case 3: Hit Water Bomb -> hilarious spinning skyward blast launch!
  if (state.failureReason === 'exploded') {
    visual.aimGuide.visible = false;
    visual.contactShadow.visible = false;
    visual.freezeCube.visible = false;
    visual.plasmaAura.visible = false;
    visual.dizzyStars.visible = true;
    visual.dizzyStars.rotation.y = time * 12.0;

    visual.root.rotation.x = 0;
    visual.root.rotation.z = 0;
    visual.bodyGroup.position.set(0, 0.15, 0);
    visual.bodyGroup.rotation.set(time * 10.5, 0, time * 7.8);
    visual.bodyGroup.scale.set(1.06, 0.94, 1.06);
    visual.armL.rotation.z = -1.45;
    visual.armR.rotation.z = 1.45;
    visual.lidL.rotation.x = -1.3;
    visual.lidR.rotation.x = -1.3;
    return;
  }

  visual.root.rotation.x = 0;
  visual.root.rotation.z = 0;
  visual.aimGuide.visible = true;
  visual.contactShadow.visible = true;
  visual.freezeCube.visible = false;
  visual.bodyGroup.position.set(0, 0, 0);
  visual.pupilL.scale.setScalar(1);
  visual.pupilR.scale.setScalar(1);

  const blinkPhase = time % 3.4;
  const blinkAmt = blinkPhase > 3.24 ? Math.sin(((blinkPhase - 3.24) / 0.16) * Math.PI) : 0;

  const profile = ANIMAL_PROFILES[state.animalId];
  let sx = 1;
  let sy = 1;
  let sz = 1;

  if (state.isFarting) {
    const exertion = 1 - Math.max(0, Math.min(1, state.gasEnergy));
    const vib = Math.sin(time * (32 + exertion * 18)) * (0.045 + exertion * 0.035);
    sx = 1 + exertion * 0.26 + vib;
    sz = 1 + exertion * 0.28 - vib;
    sy = Math.max(0.74, 1 - exertion * 0.16);

    visual.buttGroup.scale.setScalar(1.16 + exertion * 0.36 + Math.abs(vib) * 2.2);
    visual.bodyGroup.rotation.x = 0.22 + exertion * 0.14;

    visual.browL.rotation.z = Math.PI / 2 - 0.38;
    visual.browR.rotation.z = Math.PI / 2 + 0.38;
    visual.lidL.rotation.x = -0.36;
    visual.lidR.rotation.x = -0.36;
    visual.armL.rotation.z = -0.75 + Math.sin(time * 26) * 0.22;
    visual.armR.rotation.z = 0.75 - Math.sin(time * 26) * 0.22;

    tmpBlushCol.setHex(profile.palette.cheek).lerp(tmpRedCol, Math.min(1, exertion * 0.95));
    (visual.cheekL.material as THREE.MeshPhysicalMaterial).color.copy(tmpBlushCol);

    visual.chargeRingMat.opacity = 0.85;
    visual.chargeRing.scale.setScalar(0.86 + state.gasEnergy * 0.42);
    if (state.gasEnergy <= 0.25) visual.chargeRingMat.color.setHex(0xff3b5c);
    else if (state.gasEnergy <= 0.5) visual.chargeRingMat.color.setHex(0xffbe0b);
    else visual.chargeRingMat.color.setHex(0x84cc16);

    visual.plasmaAura.visible = state.gasEnergy <= 0.25;
    if (visual.plasmaAura.visible) {
      visual.plasmaAuraMat.uniforms.uTime.value = time;
      visual.plasmaAura.rotation.z = time * 4.5;
      visual.plasmaAura.scale.setScalar(1.0 + Math.sin(time * 20) * 0.09);
    }
  } else if (state.blastStretchTimer > 0) {
    const u = state.blastStretchTimer / FART_LIMITS.blastStretchDuration;
    sy = 1 + u * 0.38;
    sx = 1 - u * 0.14;
    sz = 1 - u * 0.16;
    visual.buttGroup.scale.setScalar(1 + u * 0.24);
    visual.bodyGroup.rotation.x = -0.18 * u;
    visual.armL.rotation.z = -1.0 * u;
    visual.armR.rotation.z = 1.0 * u;
    visual.lidL.rotation.x = -1.15;
    visual.lidR.rotation.x = -1.15;
    visual.browL.rotation.z = Math.PI / 2 + 0.2;
    visual.browR.rotation.z = Math.PI / 2 - 0.2;
    visual.chargeRingMat.opacity = 0;
    visual.plasmaAura.visible = false;
  } else {
    const breath = Math.sin(time * (state.exhausted ? 12.0 : 5.0)) * (state.exhausted ? 0.08 : 0.045);
    sy = 1 + breath;
    sx = 1 - breath * 0.5;
    sz = 1 - breath * 0.5;
    visual.buttGroup.scale.setScalar(1);
    visual.bodyGroup.rotation.x = Math.min(0.16, raftSpeed * 0.011);

    const flap = Math.sin(time * (4.5 + raftSpeed * 0.55)) * (0.18 + Math.min(0.45, raftSpeed * 0.028));
    visual.armL.rotation.z = -0.15 + flap;
    visual.armR.rotation.z = 0.15 - flap;
    visual.lidL.rotation.x = state.exhausted ? -0.42 : -0.96 + blinkAmt * 0.9;
    visual.lidR.rotation.x = state.exhausted ? -0.42 : -0.96 + blinkAmt * 0.9;
    visual.browL.rotation.z = Math.PI / 2 - 0.1;
    visual.browR.rotation.z = Math.PI / 2 + 0.1;
    (visual.cheekL.material as THREE.MeshPhysicalMaterial).color.setHex(profile.palette.cheek);
    visual.chargeRingMat.opacity = 0;
    visual.plasmaAura.visible = false;
  }

  visual.bodyGroup.scale.set(sx, sy, sz);

  visual.dizzyStars.visible = state.exhausted;
  if (visual.dizzyStars.visible) {
    visual.dizzyStars.rotation.y = time * 6.5;
    visual.bodyGroup.rotation.z = Math.sin(time * 12) * 0.12;
  } else {
    visual.bodyGroup.rotation.z = 0;
  }
}
