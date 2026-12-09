import * as THREE from 'three';
import { CourseSpline } from '../level/CourseSpline';
import { createSoftVinylMaterial, disposeObject3DResources } from './MaterialLibrary';

type CameoStage = 'idle' | 'overtake' | 'squawk' | 'turbo_vanish' | 'finished';

function createSquawkBubbleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(16, 14, 224, 84, 34);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(114, 96);
  ctx.lineTo(128, 120);
  ctx.lineTo(146, 96);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.font = '900 46px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0284c7';
  ctx.fillText('嘎嘎!!', 128, 57);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSpeedPenguinActor(): THREE.Group {
  const g = new THREE.Group();
  const navyMat = createSoftVinylMaterial(0x1d4ed8, { roughness: 0.16, clearcoat: 0.96 });
  const bellyMat = createSoftVinylMaterial(0xfffbeb, { roughness: 0.24 });
  const beakMat = createSoftVinylMaterial(0xff8c1a, { roughness: 0.14, clearcoat: 0.96 });
  const scarfMat = createSoftVinylMaterial(0xff476f, { roughness: 0.3 });
  const eyeMat = createSoftVinylMaterial(0x0f172a, { roughness: 0.05, clearcoat: 1.0 });
  const cheekMat = createSoftVinylMaterial(0xff7aa2);

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.48, 0.68, 12, 16), navyMat);
  body.position.y = 0.56;
  body.castShadow = true;

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), bellyMat);
  belly.scale.set(0.95, 1.15, 0.58);
  belly.position.set(0, 0.52, -0.22);

  // Flowing red racer scarf!
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.095, 8, 18), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.86;
  const scarfTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.5, 6, 10), scarfMat);
  scarfTail.position.set(0.18, 0.92, 0.45);
  scarfTail.rotation.x = 1.25;

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.34, 10), beakMat);
  beak.rotation.x = -Math.PI / 2;
  beak.position.set(0, 0.94, -0.54);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), eyeMat);
    eye.position.set(side * 0.19, 1.04, -0.4);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), cheekMat);
    cheek.position.set(side * 0.27, 0.92, -0.37);
    const wing = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.38, 6, 10), navyMat);
    wing.position.set(side * 0.54, 0.62, 0);
    wing.rotation.z = side * -0.55;
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), beakMat);
    foot.scale.set(1.1, 0.45, 1.48);
    foot.position.set(side * 0.21, 0.1, -0.1);
    g.add(eye, cheek, wing, foot);
  }

  g.add(body, belly, scarf, scarfTail, beak);
  return g;
}

/**
 * Once-Per-Run Serendipitous Belly-Sliding Speed Penguin (Solid Ice ONLY, NEVER in water!):
 * 1. Appears sliding briskly FROM BEHIND the player along the solid-ice track.
 * 2. Overtakes alongside the raft, glances back spotting the player, pops "嘎嘎!!" + penguin squawk!
 * 3. Flops flat on its belly and turbo-accelerates rapidly forward down the course until vanishing in the distance!
 */
export class PolarCameoSystem {
  private root = new THREE.Group();
  private actor: THREE.Group;
  private squawkSprite: THREE.Sprite;
  private squawkTex: THREE.CanvasTexture;

  private stage: CameoStage = 'idle';
  private stageTimer = 0;
  private puffTimer = 0;
  private currentS = 0;
  private lateralOffset = 3.2;
  private speed = 22;
  private squawkEmitted = false;

  constructor(scene: THREE.Scene) {
    this.actor = buildSpeedPenguinActor();
    this.actor.visible = false;

    this.squawkTex = createSquawkBubbleTexture();
    this.squawkSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.squawkTex, transparent: true, opacity: 1, depthWrite: false })
    );
    this.squawkSprite.scale.set(2.5, 1.25, 1);
    this.squawkSprite.visible = false;

    this.root.add(this.actor, this.squawkSprite);
    scene.add(this.root);
  }

  reset(): void {
    this.stage = 'idle';
    this.stageTimer = 0;
    this.puffTimer = 0;
    this.squawkEmitted = false;
    this.actor.visible = false;
    this.actor.scale.setScalar(1);
    this.squawkSprite.visible = false;
  }

  hasTriggeredThisRun(): boolean {
    return this.stage !== 'idle';
  }

  /**
   * Starts the once-per-run overtaking belly-slide penguin behind the player on solid ice!
   */
  triggerNow(
    raftPos: [number, number, number],
    spline: CourseSpline,
    startAtSquawk = false
  ): void {
    const proj = spline.project(raftPos[0], raftPos[2]);
    // Never spawn inside water!
    if (proj.sample.zone === 'broken_sea') return;

    this.lateralOffset = proj.lateralOffset >= 0 ? -3.4 : 3.4;
    this.currentS = Math.max(24, startAtSquawk ? proj.s + 5.8 : proj.s - 18.0);
    this.speed = startAtSquawk ? 18 : 26;
    this.stage = startAtSquawk ? 'squawk' : 'overtake';
    this.stageTimer = 0;
    this.puffTimer = 0;
    this.squawkEmitted = false;
    this.actor.visible = true;
    this.actor.scale.setScalar(1);
    this.squawkSprite.visible = startAtSquawk;

    const sp = spline.sampleAtS(this.currentS);
    const lat = Math.max(-sp.halfWidth + 1.6, Math.min(sp.halfWidth - 1.6, this.lateralOffset));
    this.actor.position.set(sp.x + sp.nx * lat, sp.y + 0.34, sp.z + sp.nz * lat);
  }

  update(
    dt: number,
    isPlaying: boolean,
    raftPos: [number, number, number],
    raftZone: string,
    spline: CourseSpline,
    triggerS: number,
    callbacks: {
      onSnowPuff: (pos: [number, number, number]) => void;
      onSquawk: (callout: string) => void;
    }
  ): void {
    if (!isPlaying) {
      if (this.stage !== 'idle' && this.stage !== 'finished') this.reset();
      return;
    }

    const proj = spline.project(raftPos[0], raftPos[2]);

    // Trigger strictly ONCE per run when entering the solid-ice boulevard (NEVER in water!)
    if (this.stage === 'idle') {
      if (raftZone === 'pure_ice' && proj.s >= triggerS && proj.s <= triggerS + 45) {
        this.triggerNow(raftPos, spline, false);
      }
      return;
    }

    if (this.stage === 'finished') return;

    this.stageTimer += dt;
    this.puffTimer += dt;

    if (this.stage === 'overtake') {
      // Zip forward from behind the player along the spline to overtake right alongside them!
      const targetS = proj.s + 5.5;
      const overtakeSpeed = Math.max(24, (targetS - this.currentS) * 2.8 + 14);
      this.currentS = Math.min(spline.finishS - 8, this.currentS + overtakeSpeed * dt);
      const sp = spline.sampleAtS(this.currentS);
      const lat = Math.max(-sp.halfWidth + 1.5, Math.min(sp.halfWidth - 1.5, this.lateralOffset));
      const yaw = Math.atan2(-sp.tx, -sp.tz);

      this.actor.position.set(sp.x + sp.nx * lat, sp.y + 0.36, sp.z + sp.nz * lat);
      // Belly-sliding horizontal racer pose!
      this.actor.rotation.set(Math.PI * 0.45, yaw, Math.sin(this.stageTimer * 14) * 0.08);

      if (this.puffTimer >= 0.06) {
        this.puffTimer = 0;
        callbacks.onSnowPuff([this.actor.position.x, sp.y + 0.12, this.actor.position.z]);
      }

      if (this.currentS >= targetS || this.stageTimer >= 1.35) {
        this.stage = 'squawk';
        this.stageTimer = 0;
      }
      return;
    }

    if (this.stage === 'squawk') {
      // Cruises slightly ahead while glancing back toward the player & emitting a penguin squawk!
      this.currentS = Math.min(spline.finishS - 8, this.currentS + 9.5 * dt);
      const sp = spline.sampleAtS(this.currentS);
      const lat = Math.max(-sp.halfWidth + 1.5, Math.min(sp.halfWidth - 1.5, this.lateralOffset));
      const px = sp.x + sp.nx * lat;
      const pz = sp.z + sp.nz * lat;
      const lookBackYaw = Math.atan2(-(raftPos[0] - px), -(raftPos[2] - pz));
      const hop = Math.abs(Math.sin(this.stageTimer * 14)) * 0.32;

      this.actor.position.set(px, sp.y + 0.14 + hop, pz);
      this.actor.rotation.set(0.18, lookBackYaw, Math.sin(this.stageTimer * 18) * 0.14);

      this.squawkSprite.visible = true;
      this.squawkSprite.position.set(px, sp.y + 2.2 + hop, pz);
      const pop = 1 + Math.sin(this.stageTimer * 18) * 0.08;
      this.squawkSprite.scale.set(2.5 * pop, 1.25 * pop, 1);

      if (!this.squawkEmitted) {
        this.squawkEmitted = true;
        callbacks.onSquawk('🐧 偶遇飙冰企鹅：嘎嘎！！（看了你一眼，加速狂飙消失！）');
      }

      if (this.stageTimer >= 0.72) {
        this.stage = 'turbo_vanish';
        this.stageTimer = 0;
        this.speed = 30;
        this.squawkSprite.visible = false;
      }
      return;
    }

    if (this.stage === 'turbo_vanish') {
      // Flops flat onto belly & turbo-accelerates dramatically forward down the course until vanishing in the distance!
      this.speed = Math.min(72, this.speed + 24 * dt);
      this.currentS = Math.min(spline.totalLength - 4, this.currentS + this.speed * dt);
      const sp = spline.sampleAtS(this.currentS);
      // Stop right before any water section so it NEVER slides into open water!
      if (sp.zone === 'broken_sea') {
        this.stage = 'finished';
        this.actor.visible = false;
        return;
      }

      const lat = Math.max(-sp.halfWidth + 1.5, Math.min(sp.halfWidth - 1.5, this.lateralOffset * 0.65));
      const yaw = Math.atan2(-sp.tx, -sp.tz);
      const distAhead = this.currentS - proj.s;
      const fadeOut = distAhead > 65 ? Math.max(0.01, 1 - (distAhead - 65) / 55) : 1.0;

      this.actor.position.set(sp.x + sp.nx * lat, sp.y + 0.34, sp.z + sp.nz * lat);
      this.actor.rotation.set(Math.PI * 0.47, yaw, 0);
      this.actor.scale.setScalar(fadeOut);

      if (this.puffTimer >= 0.05 && fadeOut > 0.2) {
        this.puffTimer = 0;
        callbacks.onSnowPuff([this.actor.position.x, sp.y + 0.12, this.actor.position.z]);
      }

      if (fadeOut <= 0.03 || this.stageTimer >= 3.4) {
        this.stage = 'finished';
        this.actor.visible = false;
      }
    }
  }

  dispose(): void {
    this.root.parent?.remove(this.root);
    this.squawkTex.dispose();
    disposeObject3DResources(this.root);
  }
}
