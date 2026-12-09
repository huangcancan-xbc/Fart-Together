import * as THREE from 'three';
import { MODEL_MANIFEST } from '../assets/ModelManifest';
import { createCandyFallbackProxy, modelAssets, ModelSlotHandle } from '../assets/ModelAssetManager';
import { CourseSpline } from '../level/CourseSpline';
import { disposeObject3DResources } from './MaterialLibrary';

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

/**
 * Once-Per-Run Serendipitous Belly-Sliding Speed Penguin (Solid Ice ONLY, NEVER in water!):
 * 1. Appears sliding briskly FROM BEHIND the player along the solid-ice track on its belly.
 * 2. Pops upright alongside the raft, glances back spotting the player, pops "嘎嘎!!" + penguin squawk!
 * 3. Flops flat on its belly and turbo-accelerates rapidly forward down the course until vanishing in the distance!
 */
export class PolarCameoSystem {
  private root = new THREE.Group();
  private actor = new THREE.Group();
  private slotHandle: ModelSlotHandle;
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
    const spec = MODEL_MANIFEST.cameo_speed_penguin;
    this.actor.rotation.order = 'YXZ';
    this.actor.visible = false;

    const modelSlot = new THREE.Group();
    modelSlot.add(createCandyFallbackProxy(spec.fallbackColor, 0.55, spec.targetMeters));
    this.actor.add(modelSlot);
    this.slotHandle = modelAssets.mountIntoSlot(modelSlot, 'cameo_speed_penguin');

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

  triggerNow(
    raftPos: [number, number, number],
    spline: CourseSpline,
    startAtSquawk = false
  ): void {
    const proj = spline.project(raftPos[0], raftPos[2]);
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
    this.actor.position.set(sp.x + sp.nx * lat, sp.y + 0.42, sp.z + sp.nz * lat);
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
      const targetS = proj.s + 5.5;
      const overtakeSpeed = Math.max(24, (targetS - this.currentS) * 2.8 + 14);
      this.currentS = Math.min(spline.finishS - 8, this.currentS + overtakeSpeed * dt);
      const sp = spline.sampleAtS(this.currentS);
      const lat = Math.max(-sp.halfWidth + 1.5, Math.min(sp.halfWidth - 1.5, this.lateralOffset));
      const yaw = Math.atan2(-sp.tx, -sp.tz);

      this.actor.position.set(sp.x + sp.nx * lat, sp.y + 0.56, sp.z + sp.nz * lat);
      // With YXZ order & model facing -Z, negative X pitch leans head forward & belly flat onto the ice!
      this.actor.rotation.set(-Math.PI * 0.44, yaw, Math.sin(this.stageTimer * 14) * 0.08);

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
      this.currentS = Math.min(spline.finishS - 8, this.currentS + 9.5 * dt);
      const sp = spline.sampleAtS(this.currentS);
      const lat = Math.max(-sp.halfWidth + 1.5, Math.min(sp.halfWidth - 1.5, this.lateralOffset));
      const px = sp.x + sp.nx * lat;
      const pz = sp.z + sp.nz * lat;
      const lookBackYaw = Math.atan2(-(raftPos[0] - px), -(raftPos[2] - pz));
      const hop = Math.abs(Math.sin(this.stageTimer * 14)) * 0.34;

      this.actor.position.set(px, sp.y + 0.04 + hop, pz);
      this.actor.rotation.set(-0.14, lookBackYaw, Math.sin(this.stageTimer * 18) * 0.14);

      this.squawkSprite.visible = true;
      this.squawkSprite.position.set(px, sp.y + 2.25 + hop, pz);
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
      this.speed = Math.min(72, this.speed + 24 * dt);
      this.currentS = Math.min(spline.totalLength - 4, this.currentS + this.speed * dt);
      const sp = spline.sampleAtS(this.currentS);
      if (sp.zone === 'broken_sea') {
        this.stage = 'finished';
        this.actor.visible = false;
        return;
      }

      const lat = Math.max(-sp.halfWidth + 1.5, Math.min(sp.halfWidth - 1.5, this.lateralOffset * 0.65));
      const yaw = Math.atan2(-sp.tx, -sp.tz);
      const distAhead = this.currentS - proj.s;
      const fadeOut = distAhead > 65 ? Math.max(0.01, 1 - (distAhead - 65) / 55) : 1.0;

      this.actor.position.set(sp.x + sp.nx * lat, sp.y + 0.56 * fadeOut, sp.z + sp.nz * lat);
      this.actor.rotation.set(-Math.PI * 0.46, yaw, 0);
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
    this.slotHandle.cancel();
    this.root.parent?.remove(this.root);
    this.squawkTex.dispose();
    disposeObject3DResources(this.root);
  }
}
