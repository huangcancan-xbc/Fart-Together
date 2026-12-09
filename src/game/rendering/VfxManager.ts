import * as THREE from 'three';
import {
  createCandyGummyMaterial,
  createCrystalIceMaterial,
  createPlasmaShaderMaterial,
  getSoftPuffTexture,
  getWaterRippleTexture,
} from './MaterialLibrary';

interface InstancedSlot {
  active: boolean;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  gravity: number;
}

class InstancedParticlePool {
  readonly mesh: THREE.InstancedMesh;
  private slots: InstancedSlot[];
  private cursor = 0;
  private dirty = false;

  private static dummy = new THREE.Object3D();
  private static zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private static tmpColor = new THREE.Color();

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    capacity: number,
    parent: THREE.Group
  ) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    this.slots = new Array(capacity);
    for (let i = 0; i < capacity; i++) {
      this.slots[i] = {
        active: false,
        px: 0,
        py: -999,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        sx: 0,
        sy: 0,
        sz: 0,
        life: 0,
        maxLife: 1,
        startScale: 1,
        endScale: 0.1,
        gravity: 0,
      };
      this.mesh.setMatrixAt(i, InstancedParticlePool.zeroMatrix);
      this.mesh.setColorAt(i, InstancedParticlePool.tmpColor.setHex(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    parent.add(this.mesh);
  }

  spawn(
    px: number,
    py: number,
    pz: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    startScale: number,
    endScale: number,
    gravity: number,
    spinX: number,
    spinY: number,
    spinZ: number,
    colorHex: number,
    initRotY = 0
  ): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % this.slots.length;
    const s = this.slots[idx];
    s.active = true;
    s.px = px;
    s.py = py;
    s.pz = pz;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    s.rx = 0;
    s.ry = initRotY;
    s.rz = 0;
    s.sx = spinX;
    s.sy = spinY;
    s.sz = spinZ;
    s.life = life;
    s.maxLife = life;
    s.startScale = startScale;
    s.endScale = endScale;
    s.gravity = gravity;

    InstancedParticlePool.tmpColor.setHex(colorHex);
    this.mesh.setColorAt(idx, InstancedParticlePool.tmpColor);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.dirty = true;
  }

  update(dt: number): void {
    let anyChanged = this.dirty;
    this.dirty = false;
    const dummy = InstancedParticlePool.dummy;

    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      anyChanged = true;

      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.mesh.setMatrixAt(i, InstancedParticlePool.zeroMatrix);
        continue;
      }

      s.vy -= s.gravity * dt;
      s.px += s.vx * dt;
      s.py += s.vy * dt;
      s.pz += s.vz * dt;
      s.rx += s.sx * dt;
      s.ry += s.sy * dt;
      s.rz += s.sz * dt;

      const t = 1 - s.life / s.maxLife;
      const sc = s.startScale + (s.endScale - s.startScale) * t;
      dummy.position.set(s.px, s.py, s.pz);
      dummy.rotation.set(s.rx, s.ry, s.rz);
      dummy.scale.setScalar(Math.max(0.001, sc));
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }

    if (anyChanged) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  clear(): void {
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].active = false;
      this.mesh.setMatrixAt(i, InstancedParticlePool.zeroMatrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    const m = this.mesh.material as THREE.Material;
    if (!m.userData?.sharedCached) m.dispose();
  }
}

interface PuffSlot {
  active: boolean;
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}

interface RippleSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
  spinY: number;
}

interface PlasmaOrbSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

const CONFETTI_HEX = [0xff476f, 0xffd13b, 0x38bdf8, 0x34d399, 0xc084fc, 0xff9f1c];
const EXPLOSION_HEX = [0xff595e, 0xff9f1c, 0xffd13b, 0xfff3b0, 0x475569];
const tmpColorScratch = new THREE.Color();

/**
 * Zero-GC Memory-Pooled VFX Manager:
 * - 5 fixed-capacity InstancedMesh pools (shards, water droplets, ice debris, confetti, ice scratches)
 * - 96 recycled soft puffs (continuous lime fart plumes, fiery bomb blasts, snow spray, poop stink)
 * - 42 recycled painterly frothy water-wake ripple planes (Fart Together-style layered water ripples!)
 * - 8 recycled GLSL Plasma Shockwave Orbs (fireball explosions, freeze novas, crystal bursts)
 */
export class VfxManager {
  readonly root = new THREE.Group();
  private clock = 0;

  private shardPool: InstancedParticlePool;
  private dropletPool: InstancedParticlePool;
  private debrisPool: InstancedParticlePool;
  private confettiPool: InstancedParticlePool;
  private scratchPool: InstancedParticlePool;

  private puffs: PuffSlot[] = [];
  private puffCursor = 0;

  private ripples: RippleSlot[] = [];
  private rippleCursor = 0;

  private plasmaOrbs: PlasmaOrbSlot[] = [];
  private plasmaCursor = 0;

  private rippleGeo = new THREE.PlaneGeometry(2.6, 2.6);
  private plasmaGeo = new THREE.SphereGeometry(0.85, 16, 12);

  constructor(scene: THREE.Scene) {
    this.rippleGeo.rotateX(-Math.PI / 2);

    const scratchGeo = new THREE.PlaneGeometry(0.46, 1.32);
    scratchGeo.rotateX(-Math.PI / 2);

    this.shardPool = new InstancedParticlePool(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      140,
      this.root
    );
    this.dropletPool = new InstancedParticlePool(
      new THREE.SphereGeometry(0.42, 8, 6),
      createCandyGummyMaterial(0xffffff, { opacity: 0.9 }),
      120,
      this.root
    );
    this.debrisPool = new InstancedParticlePool(
      new THREE.CylinderGeometry(0.72, 0.82, 0.46, 7),
      createCrystalIceMaterial(0xbef0ff, { opacity: 0.92 }),
      30,
      this.root
    );
    this.confettiPool = new InstancedParticlePool(
      new THREE.BoxGeometry(0.24, 0.04, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      60,
      this.root
    );
    this.scratchPool = new InstancedParticlePool(
      scratchGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
      100,
      this.root
    );

    const puffTex = getSoftPuffTexture();
    for (let i = 0; i < 96; i++) {
      const mat = new THREE.SpriteMaterial({
        map: puffTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.root.add(sprite);
      this.puffs.push({
        active: false,
        sprite,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        startScale: 1,
        endScale: 2,
        baseOpacity: 0.88,
      });
    }

    const rippleTex = getWaterRippleTexture();
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: rippleTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.rippleGeo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.ripples.push({
        active: false,
        mesh,
        mat,
        vx: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        startScale: 0.9,
        endScale: 3.4,
        baseOpacity: 0.85,
        spinY: 0,
      });
    }

    for (let i = 0; i < 8; i++) {
      const mat = createPlasmaShaderMaterial(0x38bdf8, 0xc084fc, {
        opacity: 0.9,
        intensity: 1.65,
        rainbow: true,
      });
      const mesh = new THREE.Mesh(this.plasmaGeo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.plasmaOrbs.push({
        active: false,
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        startScale: 0.4,
        endScale: 2.6,
      });
    }

    scene.add(this.root);
  }

  private allocPuff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    startScale: number,
    endScale: number,
    colorHex: number,
    baseOpacity = 0.88
  ): void {
    const slot = this.puffs[this.puffCursor];
    this.puffCursor = (this.puffCursor + 1) % this.puffs.length;
    slot.active = true;
    slot.sprite.visible = true;
    slot.sprite.material.color.setHex(colorHex);
    slot.sprite.material.opacity = baseOpacity;
    slot.sprite.position.set(x, y, z);
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.life = life;
    slot.maxLife = life;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.baseOpacity = baseOpacity;
  }

  private spawnPlasmaOrb(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    startScale: number,
    endScale: number,
    rainbow: boolean,
    colorA = 0x38bdf8,
    colorB = 0xc084fc
  ): void {
    const slot = this.plasmaOrbs[this.plasmaCursor];
    this.plasmaCursor = (this.plasmaCursor + 1) % this.plasmaOrbs.length;
    slot.active = true;
    slot.mesh.visible = true;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(startScale);
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.life = life;
    slot.maxLife = life;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.mat.uniforms.uRainbow.value = rainbow ? 1.0 : 0.0;
    slot.mat.uniforms.uColorA.value.setHex(colorA);
    slot.mat.uniforms.uColorB.value.setHex(colorB);
    slot.mat.uniforms.uOpacity.value = 0.94;
  }

  /**
   * Single-tap toot cloud (punchy mini-blast behind booty).
   */
  spawnFartCloud(
    pos: [number, number, number],
    aimAngle: number,
    primaryHex: string,
    power = 0.7
  ): void {
    const exX = Math.sin(aimAngle);
    const exZ = Math.cos(aimAngle);
    const baseHex = tmpColorScratch.set(primaryHex).getHex();
    const palette = [0x9ef01a, 0xbef264, baseHex, 0x70e000];

    const count = Math.round(8 + power * 6);
    for (let i = 0; i < count; i++) {
      const spd = (4.5 + Math.random() * 5.2) * (0.65 + power * 0.6);
      this.allocPuff(
        pos[0] + exX * 0.55 + (Math.random() - 0.5) * 0.48,
        pos[1] + 0.34 + (Math.random() - 0.5) * 0.22,
        pos[2] + exZ * 0.55 + (Math.random() - 0.5) * 0.48,
        exX * spd + (Math.random() - 0.5) * 2.6,
        0.7 + Math.random() * 1.8,
        exZ * spd + (Math.random() - 0.5) * 2.6,
        0.44 + Math.random() * 0.24,
        0.65 + power * 0.35,
        1.75 + power * 0.65,
        palette[i % palette.length],
        0.92
      );
    }

    for (let i = 0; i < 5; i++) {
      this.shardPool.spawn(
        pos[0] + exX * 0.45,
        pos[1] + 0.4,
        pos[2] + exZ * 0.45,
        exX * (5.8 + Math.random() * 3.8) + (Math.random() - 0.5) * 3.5,
        2.4 + Math.random() * 2.8,
        exZ * (5.8 + Math.random() * 3.8) + (Math.random() - 0.5) * 3.5,
        0.45 + Math.random() * 0.2,
        0.78,
        0.12,
        15,
        8,
        10,
        6,
        0xbef264
      );
    }
  }

  /**
   * Dense billowing continuous green/candy jet stream (inspired by Fart Together Images 1 & 2!).
   */
  spawnContinuousFartJet(
    pos: [number, number, number],
    aimAngle: number,
    primaryHex: string,
    intensity = 0.85
  ): void {
    const exX = Math.sin(aimAngle);
    const exZ = Math.cos(aimAngle);
    const baseHex = tmpColorScratch.set(primaryHex).getHex();
    const palette = [0xa3e635, 0x84cc16, 0xbef264, baseHex];

    for (let i = 0; i < 4; i++) {
      const spd = 5.4 + Math.random() * 4.4;
      this.allocPuff(
        pos[0] + exX * (0.58 + i * 0.14) + (Math.random() - 0.5) * 0.34,
        pos[1] + 0.34 + (Math.random() - 0.5) * 0.18,
        pos[2] + exZ * (0.58 + i * 0.14) + (Math.random() - 0.5) * 0.34,
        exX * spd + (Math.random() - 0.5) * 1.9,
        0.45 + Math.random() * 1.15,
        exZ * spd + (Math.random() - 0.5) * 1.9,
        0.46 + Math.random() * 0.22,
        0.62 + intensity * 0.34,
        1.95 + intensity * 0.72,
        palette[i % palette.length],
        0.92
      );
    }
  }

  /**
   * Painterly frothy water-wake ripple ring matching Fart Together's lush white water trails!
   */
  spawnWakeRing(
    x: number,
    y: number,
    z: number,
    color = 0xffffff,
    startScale = 1.0,
    endScale = 3.2,
    life = 0.92,
    vx = 0,
    vz = 0
  ): void {
    const slot = this.ripples[this.rippleCursor];
    this.rippleCursor = (this.rippleCursor + 1) % this.ripples.length;
    slot.active = true;
    slot.mesh.visible = true;
    slot.mesh.position.set(x, y, z);
    slot.mesh.rotation.y = Math.random() * Math.PI * 2;
    slot.mesh.scale.set(startScale, 1, startScale);
    slot.mat.color.setHex(color);
    slot.mat.opacity = 0.88;
    slot.vx = vx;
    slot.vz = vz;
    slot.life = life;
    slot.maxLife = life;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.baseOpacity = 0.88;
    slot.spinY = (Math.random() - 0.5) * 0.55;
  }

  /**
   * Layered continuous water wake ripples + bow foam puffs trailing behind the ice raft on water!
   */
  spawnWaterWakeTrail(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    speed: number
  ): void {
    const clampedSpd = Math.min(18, Math.max(1.5, speed));
    const spread = 1.05 + clampedSpd * 0.085;
    // Main layered frothy ring right behind the raft stern
    this.spawnWakeRing(
      x - dirX * 1.45,
      y,
      z - dirZ * 1.45,
      0xffffff,
      1.45,
      3.55 * spread,
      1.05,
      -dirX * 0.65,
      -dirZ * 0.65
    );
    // Offset V-wake side ripples for rich multi-ring overlap just like reference Image 1!
    const perpX = -dirZ;
    const perpZ = dirX;
    for (const side of [-1, 1]) {
      this.spawnWakeRing(
        x - dirX * 0.55 + perpX * side * 1.45,
        y + 0.01,
        z - dirZ * 0.55 + perpZ * side * 1.45,
        0xf0fdff,
        0.88,
        2.35 * spread,
        0.82,
        perpX * side * 1.3 - dirX * 0.35,
        perpZ * side * 1.3 - dirZ * 0.35
      );
    }
    // Tiny crisp white bow-spray foam puff
    this.allocPuff(
      x + dirX * 1.6 + (Math.random() - 0.5) * 1.1,
      y + 0.14,
      z + dirZ * 1.6 + (Math.random() - 0.5) * 1.1,
      (Math.random() - 0.5) * 1.5,
      0.6 + Math.random() * 0.8,
      (Math.random() - 0.5) * 1.5,
      0.38,
      0.45,
      1.15,
      0xffffff,
      0.72
    );
  }

  /**
   * Fiery cartoon Water-Bomb detonation explosion!
   */
  spawnMineExplosion(pos: [number, number, number]): void {
    // Blazing HDR Plasma fireball core!
    this.spawnPlasmaOrb(pos[0], pos[1] + 0.9, pos[2], 0, 1.2, 0, 0.78, 0.8, 5.2, false, 0xff9f1c, 0xff2a55);
    this.spawnPlasmaOrb(pos[0], pos[1] + 0.7, pos[2], 0, 0.6, 0, 0.55, 0.6, 3.6, false, 0xfff3b0, 0xff595e);

    // Huge water shockwave ripples
    this.spawnWakeRing(pos[0], 0.06, pos[2], 0xfff3b0, 1.5, 6.2, 1.1);
    this.spawnWakeRing(pos[0], 0.08, pos[2], 0xffffff, 1.0, 4.8, 0.85);

    // Expanding fiery blast clouds & comic soot smoke
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 6.8;
      this.allocPuff(
        pos[0] + (Math.random() - 0.5) * 1.1,
        pos[1] + 0.4 + Math.random() * 0.9,
        pos[2] + (Math.random() - 0.5) * 1.1,
        Math.cos(a) * spd,
        2.8 + Math.random() * 6.4,
        Math.sin(a) * spd,
        0.65 + Math.random() * 0.45,
        1.1,
        3.2 + Math.random() * 1.4,
        EXPLOSION_HEX[i % EXPLOSION_HEX.length],
        0.95
      );
    }

    // Blazing hot sparks & water spray
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const spd = 5.5 + Math.random() * 7.5;
      this.shardPool.spawn(
        pos[0],
        pos[1] + 0.8,
        pos[2],
        Math.cos(a) * spd,
        6.5 + Math.random() * 6.5,
        Math.sin(a) * spd,
        0.85 + Math.random() * 0.3,
        1.35,
        0.15,
        18,
        12,
        14,
        9,
        i % 2 === 0 ? 0xffd13b : 0xff476f
      );
    }
    this.spawnWaterSplash(pos, 1.6);
  }

  /**
   * Comical stink-puff & cheeky pop when a cartoon poop spawns!
   */
  spawnPoopPlop(pos: [number, number, number]): void {
    const stinkPalette = [0xa3e635, 0xbef264, 0xd9f99d, 0xfde047];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.allocPuff(
        pos[0] + Math.cos(a) * 0.32,
        pos[1] + 0.35,
        pos[2] + Math.sin(a) * 0.32,
        Math.cos(a) * 2.2,
        1.4 + Math.random() * 1.6,
        Math.sin(a) * 2.2,
        0.62,
        0.52,
        1.45,
        stinkPalette[i % stinkPalette.length],
        0.86
      );
    }
  }

  /**
   * Crisp frosty snow dust puffs for belly-sliding cameo penguins & seals!
   */
  spawnSnowPuff(pos: [number, number, number]): void {
    for (let i = 0; i < 3; i++) {
      this.allocPuff(
        pos[0] + (Math.random() - 0.5) * 0.55,
        pos[1] + 0.2,
        pos[2] + (Math.random() - 0.5) * 0.55,
        (Math.random() - 0.5) * 2.4,
        0.9 + Math.random() * 1.4,
        (Math.random() - 0.5) * 2.4,
        0.42,
        0.48,
        1.35,
        0xf0f9ff,
        0.85
      );
    }
  }

  spawnWaterSplash(pos: [number, number, number], intensity = 1): void {
    const count = Math.round(12 * intensity);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.6 + Math.random() * 4.6 * intensity;
      this.dropletPool.spawn(
        pos[0] + (Math.random() - 0.5) * 0.9,
        Math.max(0, pos[1]),
        pos[2] + (Math.random() - 0.5) * 0.9,
        Math.cos(ang) * spd,
        5.6 + Math.random() * 5.6 * intensity,
        Math.sin(ang) * spd,
        0.62 + Math.random() * 0.28,
        0.45,
        0.12,
        19,
        0,
        0,
        0,
        i % 2 === 0 ? 0xffffff : 0x52f2ff
      );
    }
    this.spawnWakeRing(pos[0], 0.04, pos[2], 0xffffff, 1.1, 3.8 * intensity, 0.92);
  }

  spawnFractureDebris(worldPos: THREE.Vector3, inWater = false): void {
    const angle = Math.random() * Math.PI * 2;
    this.debrisPool.spawn(
      worldPos.x,
      worldPos.y,
      worldPos.z,
      Math.cos(angle) * 6.5,
      6.5,
      Math.sin(angle) * 6.5,
      1.5,
      1.0,
      0.68,
      19,
      6,
      8,
      5,
      0xbef0ff
    );

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.shardPool.spawn(
        worldPos.x,
        worldPos.y,
        worldPos.z,
        Math.cos(a) * 5.2,
        4.2 + Math.random() * 3.4,
        Math.sin(a) * 5.2,
        0.7,
        1.1,
        0.14,
        18,
        9,
        7,
        11,
        0xe0f9ff
      );
    }
    if (inWater) {
      this.spawnWaterSplash([worldPos.x, worldPos.y, worldPos.z], 0.85);
    } else {
      this.spawnSnowPuff([worldPos.x, worldPos.y, worldPos.z]);
    }
  }

  spawnShatterExplosion(pos: [number, number, number], inWater = true): void {
    const tmpV = new THREE.Vector3();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      tmpV.set(pos[0] + Math.cos(a) * 1.1, pos[1] + 0.2, pos[2] + Math.sin(a) * 1.1);
      this.spawnFractureDebris(tmpV, false);
    }
    if (inWater) {
      this.spawnWaterSplash(pos, 1.4);
    } else {
      this.spawnSnowPuff(pos);
      this.spawnSnowPuff([pos[0] + 0.8, pos[1], pos[2] - 0.6]);
    }
  }

  spawnFreezeNova(pos: [number, number, number]): void {
    this.spawnWakeRing(pos[0], 0.08, pos[2], 0x7dd3fc, 1.1, 3.8, 0.9);
    this.spawnPlasmaOrb(pos[0], pos[1] + 0.65, pos[2], 0, 0.3, 0, 0.72, 0.5, 3.1, false, 0x38bdf8, 0xe0f2fe);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const spd = 3.2 + Math.random() * 4.0;
      this.shardPool.spawn(
        pos[0],
        pos[1] + 0.65,
        pos[2],
        Math.cos(a) * spd,
        2.5 + Math.random() * 3.2,
        Math.sin(a) * spd,
        0.92,
        1.15,
        0.1,
        6.5,
        6,
        10,
        8,
        i % 2 === 0 ? 0xffffff : 0x7dd3fc
      );
    }
  }

  spawnPickupBurst(pos: [number, number, number], colorHex: number): void {
    this.spawnWakeRing(pos[0], pos[1], pos[2], colorHex, 0.9, 2.8, 0.65);
    this.spawnPlasmaOrb(pos[0], pos[1], pos[2], 0, 0.4, 0, 0.48, 0.4, 2.2, false, colorHex, 0xc084fc);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      this.shardPool.spawn(
        pos[0],
        pos[1],
        pos[2],
        Math.cos(a) * 4.5,
        3.5 + Math.random() * 2.5,
        Math.sin(a) * 4.5,
        0.62,
        1.1,
        0.1,
        10,
        9,
        8,
        7,
        colorHex
      );
    }
  }

  spawnVictoryConfetti(pos: [number, number, number]): void {
    for (let i = 0; i < 42; i++) {
      this.confettiPool.spawn(
        pos[0] + (Math.random() - 0.5) * 6,
        pos[1] + 2.5 + Math.random() * 3.5,
        pos[2] + (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 5.5,
        4.5 + Math.random() * 5.5,
        (Math.random() - 0.5) * 5.5,
        2.2 + Math.random() * 0.9,
        1.2,
        0.75,
        5.5,
        8,
        12,
        9,
        CONFETTI_HEX[i % CONFETTI_HEX.length]
      );
    }
  }

  spawnIceScratch(x: number, y: number, z: number, angleY: number): void {
    this.scratchPool.spawn(x, y + 0.035, z, 0, 0, 0, 2.2, 1.0, 0.6, 0, 0, 0, 0, 0xffffff, angleY);
  }

  update(dt: number): void {
    this.clock += dt;

    this.shardPool.update(dt);
    this.dropletPool.update(dt);
    this.debrisPool.update(dt);
    this.confettiPool.update(dt);
    this.scratchPool.update(dt);

    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      p.vy += 1.2 * dt;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const t = 1 - p.life / p.maxLife;
      const sc = p.startScale + (p.endScale - p.startScale) * t;
      p.sprite.scale.setScalar(sc);
      p.sprite.material.opacity = Math.max(0, 1 - t) * p.baseOpacity;
    }

    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      r.mesh.position.x += r.vx * dt;
      r.mesh.position.z += r.vz * dt;
      r.mesh.rotation.y += r.spinY * dt;
      const t = 1 - r.life / r.maxLife;
      const sc = r.startScale + (r.endScale - r.startScale) * Math.pow(t, 0.78);
      r.mesh.scale.set(sc, 1, sc);
      r.mat.opacity = Math.max(0, 1 - t) * r.baseOpacity;
    }

    for (let i = 0; i < this.plasmaOrbs.length; i++) {
      const o = this.plasmaOrbs[i];
      if (!o.active) continue;
      o.life -= dt;
      if (o.life <= 0) {
        o.active = false;
        o.mesh.visible = false;
        continue;
      }
      o.mesh.position.x += o.vx * dt;
      o.mesh.position.y += o.vy * dt;
      o.mesh.position.z += o.vz * dt;
      const t = 1 - o.life / o.maxLife;
      const sc = o.startScale + (o.endScale - o.startScale) * t;
      o.mesh.scale.setScalar(sc);
      o.mat.uniforms.uTime.value = this.clock;
      o.mat.uniforms.uOpacity.value = Math.max(0, 1 - t) * 0.92;
    }
  }

  clear(): void {
    this.shardPool.clear();
    this.dropletPool.clear();
    this.debrisPool.clear();
    this.confettiPool.clear();
    this.scratchPool.clear();
    for (const p of this.puffs) {
      p.active = false;
      p.sprite.visible = false;
    }
    for (const r of this.ripples) {
      r.active = false;
      r.mesh.visible = false;
    }
    for (const o of this.plasmaOrbs) {
      o.active = false;
      o.mesh.visible = false;
    }
  }

  dispose(): void {
    this.shardPool.dispose();
    this.dropletPool.dispose();
    this.debrisPool.dispose();
    this.confettiPool.dispose();
    this.scratchPool.dispose();
    for (const p of this.puffs) p.sprite.material.dispose();
    for (const r of this.ripples) r.mat.dispose();
    for (const o of this.plasmaOrbs) o.mat.dispose();
    this.rippleGeo.dispose();
    this.plasmaGeo.dispose();
  }
}
