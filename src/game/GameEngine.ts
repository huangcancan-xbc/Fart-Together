import * as THREE from 'three';
import {
  AnimalId,
  GameEvent,
  GameModeId,
  GamePhase,
  GameSnapshot,
  MatchOutcome,
  MatchSummary,
  PlayerSimState,
  RaftSimState,
  TuningConfig,
} from '../types/game';
import { ANIMAL_PROFILES } from './config/animals';
import { DEFAULT_TUNING, FIXED_TIMESTEP } from './config/constants';
import { getModeModule } from './config/modes';
import { modelAssets } from './assets/ModelAssetManager';
import { SoundEngine } from './audio/SoundEngine';
import { InputController } from './input/InputController';
import { LevelDefinition } from './level/LevelTypes';
import { getWaterWaveHeight } from './level/WaterMath';
import { PhysicsWorld } from './physics/PhysicsWorld';
import { AnimalVisual, createAnimalVisual, updateAnimalVisual } from './rendering/AnimalFactory';
import { CameraController } from './rendering/CameraController';
import { CourseSceneryController, createCourseScenery } from './rendering/CourseScenery';
import { createIceRaftVisual, IceRaftVisual, updateIceRaftVisual } from './rendering/IceRaftVisual';
import { createObstacleVisuals, ObstacleVisualController } from './rendering/ObstacleFactory';
import { PolarCameoSystem } from './rendering/PolarCameoSystem';
import { CinematicPostProcessor } from './rendering/PostProcessor';
import { createSceneLighting, SceneLightingController } from './rendering/SceneLighting';
import { VfxManager } from './rendering/VfxManager';

export interface EngineCallbacks {
  onPhaseChange?: (phase: GamePhase) => void;
  onHudUpdate?: (snapshot: GameSnapshot, callout: string | null) => void;
  onMatchEnd?: (summary: MatchSummary) => void;
}

export interface OmGameBridge {
  getState: () => {
    selfId: string;
    phase: GamePhase;
    result: MatchOutcome | null;
    players: Record<string, { connected: boolean; x: number; y: number; z: number }>;
    intact: boolean;
    gasEnergy: number;
    activeCheckpointIndex: number;
    respawnCount: number;
    progress: number;
    poopCount: number;
  };
  getStats: () => {
    fps: number;
    drawCalls: number;
    triangles: number;
    entities: number;
    tick: number;
    backend: string;
    webgpuAvailable: boolean;
    modelsLoaded: number;
    modelsFailed: number;
    modelsTotal: number;
  };
  sendAction: (action: string, payload?: Record<string, unknown>) => void;
  runSelfTests: () => { passed: boolean; checks: Array<{ name: string; ok: boolean; detail?: string }> };
  tuning: {
    get: () => TuningConfig;
    set: (id: keyof TuningConfig, value: number) => void;
  };
}

declare global {
  interface Window {
    __omGame?: OmGameBridge;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private modeId: GameModeId = 'normal_solo';
  private animalId: AnimalId = 'penguin';
  private phase: GamePhase = 'lobby';
  private tuning: TuningConfig = { ...DEFAULT_TUNING };

  private renderer!: THREE.WebGLRenderer;
  private refractionRT!: THREE.WebGLRenderTarget;
  private postProcessor!: CinematicPostProcessor;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private camCtrl!: CameraController;
  private lighting!: SceneLightingController;
  private scenery!: CourseSceneryController;
  private obstacleVis!: ObstacleVisualController;
  private raftVis!: IceRaftVisual;
  private animalVis!: AnimalVisual;
  private cameo!: PolarCameoSystem;
  private vfx!: VfxManager;
  private level!: LevelDefinition;

  private physics: PhysicsWorld | null = null;
  private sound = new SoundEngine();
  private input: InputController;

  private animFrameId = 0;
  private lastFrameMs = 0;
  private lobbyClock = 0;
  private lobbyIdlePuffTimer = 0;
  private lobbyRippleTimer = 0;
  private accumulator = 0;
  private hitStopTimer = 0;
  private scratchTimer = 0;
  private waterWakeTimer = 0;
  private hudEmitTimer = 0;
  private lastCountdownInt = 4;
  private calloutMessage: string | null = null;
  private calloutTimer = 0;
  private matchEndReported = false;
  private smoothedFps = 60;
  private latestSnapshot: GameSnapshot | null = null;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.input = new InputController({
      onRestartRequested: () => {
        if (this.phase === 'playing' || this.phase === 'frozen_gameover' || this.phase === 'victory') {
          void this.startMatch(this.modeId, this.animalId);
        }
      },
      onUserGesture: () => {
        this.sound.unlockAndStartBgm();
      },
      onLobbyOrbitDelta: (deltaRad) => {
        this.camCtrl?.addLobbyOrbit(deltaRad);
      },
    });
  }

  async mount(initialAnimal: AnimalId = 'penguin'): Promise<void> {
    this.animalId = initialAnimal;
    this.level = getModeModule(this.modeId).createLevel();

    this.initRendererAndScene();
    // Kick off priority-tiered GLB preloading (Lobby immediate, Course staggered in background, non-active heroes on-demand)
    modelAssets.preloadPriority('lobby');
    modelAssets.preloadPriority('course_near');
    this.input.attach(this.container);
    this.input.setLobbyDragMode(true);
    window.addEventListener('resize', this.handleResize);

    this.loadExternalTuning();
    this.exposeOpenGameHook();

    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }

  private async loadExternalTuning(): Promise<void> {
    try {
      const res = await fetch('./tuning.json');
      if (!res.ok) return;
      const data = (await res.json()) as { values?: Array<{ id: keyof TuningConfig; value: number }> };
      if (!data.values) return;
      for (const item of data.values) {
        if (item.id in this.tuning && typeof item.value === 'number') {
          this.tuning[item.id] = item.value;
        }
      }
      this.camCtrl.setShakeScale(this.tuning.cameraShakeScale);
      this.physics?.updateTuning(this.tuning);
    } catch {
      // Fall back cleanly to DEFAULT_TUNING
    }
  }

  private initRendererAndScene(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    (this.renderer as THREE.WebGLRenderer & { transmissionResolutionScale?: number }).transmissionResolutionScale = 0.5;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(54, w / h, 0.4, 760);
    this.camCtrl = new CameraController(this.camera, this.level.startPosition);

    this.lighting = createSceneLighting(this.scene, this.renderer);
    this.scenery = createCourseScenery(this.scene, this.level);
    this.obstacleVis = createObstacleVisuals(this.scene, this.level);
    this.raftVis = createIceRaftVisual();
    this.scene.add(this.raftVis.root);

    this.animalVis = createAnimalVisual(this.animalId);
    this.scene.add(this.animalVis.root);

    this.cameo = new PolarCameoSystem(this.scene);
    this.vfx = new VfxManager(this.scene);

    // Offscreen Half-Res Underwater Refraction & Depth RenderTarget (RGBA8 + DepthTexture matching polaris.html!)
    // Using standard UnsignedByteType eliminates FP16 FBO incompleteness & NaN/Inf flicker on desktop ANGLE GPUs!
    const pr = this.renderer.getPixelRatio();
    const rtW = Math.max(1, Math.floor(w * pr * 0.55));
    const rtH = Math.max(1, Math.floor(h * pr * 0.55));
    this.refractionRT = new THREE.WebGLRenderTarget(rtW, rtH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      generateMipmaps: false,
      stencilBuffer: false,
    });
    this.refractionRT.depthTexture = new THREE.DepthTexture(rtW, rtH);
    this.refractionRT.depthTexture.type = THREE.UnsignedIntType;
    this.scenery.setRefractionTarget(this.refractionRT, this.camera);

    this.postProcessor = new CinematicPostProcessor(this.renderer, this.scene, this.camera, w, h);
  }

  setAnimal(animalId: AnimalId): void {
    if (this.animalId === animalId && this.animalVis) return;
    this.animalId = animalId;
    if (this.animalVis) {
      this.scene.remove(this.animalVis.root);
      this.animalVis.dispose();
    }
    this.animalVis = createAnimalVisual(animalId);
    this.scene.add(this.animalVis.root);

    const profile = ANIMAL_PROFILES[animalId];
    const [sx, sy, sz] = this.level.startPosition;
    this.vfx.spawnFartCloud([sx, sy + 0.4, sz], 0, profile.palette.fartPrimary, 0.5);
    this.sound.playTapFart();
  }

  playUiPop(): void {
    this.sound.unlockAndStartBgm();
    this.sound.playUiPop();
  }

  async startMatch(modeId: GameModeId = 'normal_solo', animalId: AnimalId = this.animalId): Promise<void> {
    this.sound.unlockAndStartBgm();
    this.sound.setBgmDucked(false);
    this.sound.stopContinuousFartSound();
    this.modeId = modeId;

    if (animalId !== this.animalId) {
      this.setAnimal(animalId);
    }

    this.vfx.clear();
    this.cameo.reset();
    this.input.resetAim();
    this.calloutMessage = null;
    this.calloutTimer = 0;
    this.hitStopTimer = 0;
    this.lastCountdownInt = 4;
    this.matchEndReported = false;

    if (!this.physics) {
      this.physics = new PhysicsWorld();
      await this.physics.init(modeId, this.animalId, this.tuning);
    } else {
      this.physics.reset(modeId, this.animalId, this.tuning);
    }

    this.latestSnapshot = this.physics.buildSnapshot();
    this.input.setLobbyDragMode(false);
    this.setPhase('countdown');
    this.callbacks.onHudUpdate?.(this.latestSnapshot, null);
  }

  returnToLobby(): void {
    this.sound.stopContinuousFartSound();
    this.sound.setBgmDucked(false);
    this.vfx.clear();
    this.cameo.reset();
    this.input.resetAim();
    this.input.setLobbyDragMode(true);
    this.camCtrl.resetLobbyOrbit(this.level.startPosition);
    this.calloutMessage = null;
    this.calloutTimer = 0;
    this.matchEndReported = false;
    this.setPhase('lobby');
  }

  toggleMute(): boolean {
    const next = !this.sound.isMuted();
    this.sound.setMuted(next);
    return next;
  }

  setVirtualStick(x: number, z: number): void {
    this.input.setVirtualStick(x, z);
  }

  setVirtualFarting(farting: boolean): void {
    this.input.setVirtualFarting(farting);
  }

  private setPhase(next: GamePhase): void {
    if (this.phase === next) return;
    this.phase = next;
    this.callbacks.onPhaseChange?.(next);
  }

  private showCallout(text: string, duration = 2.2): void {
    this.calloutMessage = text;
    this.calloutTimer = duration;
  }

  private handleResize = (): void => {
    if (!this.renderer || !this.camera) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const pr = this.renderer.getPixelRatio();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.refractionRT) {
      const rtW = Math.max(1, Math.floor(w * pr * 0.55));
      const rtH = Math.max(1, Math.floor(h * pr * 0.55));
      this.refractionRT.setSize(rtW, rtH);
    }
    this.postProcessor?.resize(w, h, pr);
  };

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.animFrameId = requestAnimationFrame(this.loop);

    const rawDt = Math.max(0.001, (now - this.lastFrameMs) / 1000);
    const frameDt = Math.min(0.08, rawDt);
    this.lastFrameMs = now;
    this.smoothedFps = this.smoothedFps * 0.9 + (1 / rawDt) * 0.1;

    if (this.calloutTimer > 0) {
      this.calloutTimer -= frameDt;
      if (this.calloutTimer <= 0) this.calloutMessage = null;
    }

    if (this.phase === 'lobby') {
      this.stepLobbyPreview(frameDt);
    } else if (this.physics) {
      this.stepGameplay(frameDt);
    }

    this.vfx.update(frameDt);

    // PASS 1: Offscreen Underwater Depth & Refraction Pass (captures 85% submerged blue glacier keels!)
    // Hide ocean, airborne snow/VFX, AND transmissive glass meshes so Three.js NEVER runs a nested
    // transmission FBO swap inside refractionRT (prevents ANGLE GPU FBO state flicker & doubles speed!).
    if (this.refractionRT && this.scenery) {
      const prevSlabVis = this.raftVis.slabMesh.visible;
      const prevFreezeVis = this.animalVis.freezeCube.visible;
      const prevShadowAuto = this.renderer.shadowMap.autoUpdate;

      this.scenery.oceanMesh.visible = false;
      this.scenery.snowPoints.visible = false;
      this.vfx.root.visible = false;
      this.raftVis.slabMesh.visible = false;
      this.animalVis.freezeCube.visible = false;
      this.renderer.shadowMap.autoUpdate = false;

      this.renderer.setRenderTarget(this.refractionRT);
      this.renderer.clear(true, true, false);
      this.renderer.render(this.scene, this.camera);
      this.renderer.setRenderTarget(null);

      this.renderer.shadowMap.autoUpdate = prevShadowAuto;
      this.animalVis.freezeCube.visible = prevFreezeVis;
      this.raftVis.slabMesh.visible = prevSlabVis;
      this.vfx.root.visible = true;
      this.scenery.oceanMesh.visible = true;
      this.scenery.snowPoints.visible = true;
    }

    // PASS 2: Main HDR Beauty Pass with Depth-Refracting Ocean, Selective Bloom & ACES Filmic Grading!
    this.postProcessor.render();
  };

  private stepLobbyPreview(dt: number): void {
    this.lobbyClock += dt;
    const t = this.lobbyClock;

    // Showcase the animal floating right in the center of the Starting Round Pond with START arch behind!
    const [sx, , sz] = this.level.startPosition;
    const bobY = 0.28 + Math.sin(t * 2.4) * 0.08;
    const raftQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0, Math.sin(t * 0.65) * 0.14, 0)
    );

    const previewRaft: RaftSimState = {
      position: [sx + Math.sin(t * 0.55) * 0.24, bobY, sz],
      quaternion: [raftQuat.x, raftQuat.y, raftQuat.z, raftQuat.w],
      linearVelocity: [0, 0, 0],
      angularVelocity: [0, 0, 0],
      zone: 'broken_sea',
      sectionLabel: '极地起点圆湖',
      slopePitch: 0,
      intact: true,
      shattered: false,
      progress: 0,
      speed: 0,
    };

    const previewPlayer: PlayerSimState = {
      id: 'player-1',
      animalId: this.animalId,
      localOffset: [0, 0],
      worldPos: [previewRaft.position[0], previewRaft.position[1] + 0.42, previewRaft.position[2]],
      worldVel: [0, 0, 0],
      aimAngle: Math.PI - 0.22 + Math.sin(t * 0.9) * 0.24,
      isFarting: false,
      gasEnergy: 1.0,
      thrustLevel: 0,
      thrustTier: 0,
      exhausted: false,
      blastStretchTimer: 0,
      failureReason: null,
      fellInWater: false,
      respawnProgress: 0,
      invulnTimer: 0,
    };

    this.lobbyIdlePuffTimer += dt;
    if (this.lobbyIdlePuffTimer > 3.6) {
      this.lobbyIdlePuffTimer = 0;
      const profile = ANIMAL_PROFILES[this.animalId];
      this.vfx.spawnFartCloud(previewPlayer.worldPos, previewPlayer.aimAngle, profile.palette.fartPrimary, 0.45);
    }

    this.lobbyRippleTimer += dt;
    if (this.lobbyRippleTimer > 0.65) {
      this.lobbyRippleTimer = 0;
      this.vfx.spawnWakeRing(previewRaft.position[0], -0.15, previewRaft.position[2], 0xffffff, 1.35, 3.2, 1.1);
    }

    const previewObs = [
      ...this.level.mines.map((m) => ({
        id: m.id,
        kind: 'mine' as const,
        position: [
          m.position[0],
          m.position[1] + getWaterWaveHeight(m.position[0], m.position[2], t + m.phase),
          m.position[2],
        ] as [number, number, number],
        quaternion: [0, 0, 0, 1] as [number, number, number, number],
        stateValue: 0,
        exploded: false,
      })),
      ...this.level.walruses.map((w) => ({
        id: w.id,
        kind: 'walrus' as const,
        position: [...w.position] as [number, number, number],
        quaternion: [0, 0, 0, 1] as [number, number, number, number],
        stateValue: 0,
      })),
      ...this.level.scenicProps
        .filter((p) => p.kind === 'giant_duck_float')
        .map((d) => ({
          id: d.id,
          kind: 'rubber_duck' as const,
          position: [
            d.position[0],
            d.position[1] + Math.sin(t * 2.1 + d.rotationY * 3) * 0.1,
            d.position[2],
          ] as [number, number, number],
          quaternion: [0, Math.sin(d.rotationY * 0.5), 0, Math.cos(d.rotationY * 0.5)] as [
            number,
            number,
            number,
            number,
          ],
          stateValue: d.scale,
        })),
      ...this.level.checkpoints.map((cp) => ({
        id: cp.id,
        kind: 'checkpoint' as const,
        position: [...cp.position] as [number, number, number],
        quaternion: [0, Math.sin(cp.yaw * 0.5), 0, Math.cos(cp.yaw * 0.5)] as [number, number, number, number],
        stateValue: 0,
        activated: false,
      })),
    ];

    updateIceRaftVisual(this.raftVis, previewRaft, t, 0);
    updateAnimalVisual(this.animalVis, previewPlayer, t, 0, dt);
    this.animalVis.aimGuide.visible = false;
    this.obstacleVis.update(t, previewObs, []);
    this.scenery.update(t, dt);
    this.lighting.updateFocus(previewRaft.position[0], previewRaft.position[2], t);
    this.camCtrl.update(dt, t, 'lobby', previewRaft, previewPlayer, this.level.spline);
  }

  private stepGameplay(dt: number): void {
    const physics = this.physics!;
    const playerInput = this.input.poll(this.camCtrl.getCameraForwardYaw());
    physics.setInput(playerInput);

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
    } else {
      this.accumulator += dt;
      const events: GameEvent[] = [];
      while (this.accumulator >= FIXED_TIMESTEP) {
        const res = physics.step();
        this.latestSnapshot = res.snapshot;
        if (res.events.length > 0) events.push(...res.events);
        this.accumulator -= FIXED_TIMESTEP;
      }
      if (events.length > 0) {
        this.processGameEvents(events);
      }
    }

    const snap = this.latestSnapshot;
    if (!snap) return;

    if (snap.phase !== this.phase) {
      this.setPhase(snap.phase);
      if ((snap.phase === 'victory' || snap.phase === 'frozen_gameover') && !this.matchEndReported) {
        this.matchEndReported = true;
        this.sound.stopContinuousFartSound();
        if (snap.phase === 'victory') {
          this.sound.playVictoryFanfare();
          this.vfx.spawnVictoryConfetti(snap.raft.position);
        }
        this.callbacks.onMatchEnd?.(physics.buildSummary());
      }
    }

    if (snap.phase === 'countdown') {
      const ceil = Math.ceil(snap.countdown);
      if (ceil < this.lastCountdownInt && ceil > 0) {
        this.lastCountdownInt = ceil;
        this.sound.playCountdownBeep(false);
      }
    } else if (this.lastCountdownInt !== 0) {
      this.lastCountdownInt = 0;
      this.sound.playCountdownBeep(true);
    }

    updateIceRaftVisual(this.raftVis, snap.raft, snap.elapsedTime, snap.player.invulnTimer);
    updateAnimalVisual(this.animalVis, snap.player, snap.elapsedTime, snap.raft.speed, dt);
    this.obstacleVis.update(snap.elapsedTime, snap.obstacles, snap.poops);
    this.scenery.update(snap.elapsedTime, dt);

    // Once-per-run serendipitous overtaking belly-sliding penguin (solid ice ONLY, never in water!)
    this.cameo.update(
      dt,
      snap.phase === 'playing' && snap.player.failureReason === null,
      snap.raft.position,
      snap.raft.zone,
      this.level.spline,
      this.level.cameoTriggerS,
      {
        onSnowPuff: (pos) => this.vfx.spawnSnowPuff(pos),
        onSquawk: (callout) => {
          this.showCallout(callout, 2.8);
          this.sound.playPenguinSquawk(1.06);
        },
      }
    );

    const focusPos = snap.player.failureReason !== null ? snap.player.worldPos : snap.raft.position;
    this.lighting.updateFocus(focusPos[0], focusPos[2], snap.elapsedTime);
    this.camCtrl.update(dt, snap.elapsedTime, snap.phase, snap.raft, snap.player, this.level.spline);

    // Ice skate scratches & frothy layered water wake ripples
    this.scratchTimer += dt;
    this.waterWakeTimer += dt;
    if (!snap.raft.shattered) {
      if (
        (snap.raft.zone === 'pure_ice' || snap.raft.zone === 'ramp') &&
        snap.raft.speed > 2.4 &&
        this.scratchTimer >= 0.09
      ) {
        this.vfx.spawnIceScratch(
          snap.raft.position[0],
          Math.max(0.01, snap.raft.position[1] - 0.36),
          snap.raft.position[2],
          Math.atan2(snap.raft.linearVelocity[0], snap.raft.linearVelocity[2])
        );
        this.scratchTimer = 0;
      } else if (snap.raft.zone === 'broken_sea') {
        const spd = snap.raft.speed;
        const interval = spd > 1.2 ? Math.max(0.085, 0.19 - spd * 0.008) : 0.44;
        if (this.waterWakeTimer >= interval) {
          this.waterWakeTimer = 0;
          const vx = snap.raft.linearVelocity[0];
          const vz = snap.raft.linearVelocity[2];
          const vLen = Math.hypot(vx, vz);
          if (vLen > 0.6) {
            this.vfx.spawnWaterWakeTrail(
              snap.raft.position[0],
              -0.15,
              snap.raft.position[2],
              vx / vLen,
              vz / vLen,
              spd
            );
            if (spd > 4.2) {
              this.scenery.triggerWaterImpulse(
                snap.raft.position[0],
                snap.raft.position[2],
                snap.elapsedTime,
                Math.min(0.65, spd * 0.06)
              );
            }
          } else {
            this.vfx.spawnWakeRing(snap.raft.position[0], -0.15, snap.raft.position[2], 0xffffff, 1.45, 3.2, 0.96);
          }
          for (const ob of snap.obstacles) {
            if (ob.kind === 'beluga') {
              this.vfx.spawnWakeRing(ob.position[0], -0.15, ob.position[2], 0xe8fcff, 1.0, 2.5, 0.85);
            }
          }
        }
      }
    }

    // Continuous looping bubbling fart audio while holding
    if (snap.phase === 'playing' && snap.player.failureReason === null) {
      this.sound.updateContinuousFartSound(snap.player.isFarting, snap.player.gasEnergy);
    } else {
      this.sound.stopContinuousFartSound();
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.04 || snap.phase !== 'playing') {
      this.hudEmitTimer = 0;
      this.callbacks.onHudUpdate?.(snap, this.calloutMessage);
    }
  }

  private processGameEvents(events: GameEvent[]): void {
    for (const ev of events) {
      if (ev.callout) {
        const longDuration =
          ev.type === 'raft_shatter' ||
          ev.type === 'mine_explosion' ||
          ev.type === 'shattered_on_ice' ||
          ev.type === 'checkpoint_reached' ||
          ev.type === 'poop_spawn';
        this.showCallout(ev.callout, longDuration ? 2.6 : 1.9);
      }

      switch (ev.type) {
        case 'fart_tap':
          this.vfx.spawnFartCloud(ev.position, ev.aimAngle ?? 0, ev.color ?? '#84cc16', ev.intensity ?? 0.72);
          this.sound.playTapFart();
          this.camCtrl.addTrauma(0.11, 1.8);
          break;
        case 'fart_jet_puff': {
          const inten = ev.intensity ?? 0.85;
          this.vfx.spawnContinuousFartJet(ev.position, ev.aimAngle ?? 0, ev.color ?? '#84cc16', inten);
          this.camCtrl.addTrauma(0.018 + inten * 0.03, 0.2 + inten * 0.65);
          break;
        }
        case 'fart_exhausted':
          this.sound.playFartExhausted();
          this.camCtrl.addTrauma(0.24, 0);
          break;
        case 'poop_spawn':
          this.sound.playPoopSpawn();
          this.vfx.spawnPoopPlop(ev.position);
          this.camCtrl.addTrauma(0.2, 0);
          break;
        case 'mine_explosion':
          this.hitStopTimer = 0.085;
          this.sound.playMineExplosion();
          this.vfx.spawnMineExplosion(ev.position);
          this.scenery.triggerWaterImpulse(ev.position[0], ev.position[2], this.latestSnapshot?.elapsedTime ?? 0, 1.9);
          this.camCtrl.addTrauma(1.0, 6.2);
          break;
        case 'shattered_on_ice':
          this.hitStopTimer = 0.075;
          this.sound.playShatteredOnIce();
          this.camCtrl.addTrauma(0.82, 0);
          break;
        case 'raft_shatter':
          this.hitStopTimer = 0.08;
          this.vfx.spawnShatterExplosion(ev.position, this.latestSnapshot?.raft.zone === 'broken_sea');
          this.camCtrl.addTrauma(0.85, 0);
          break;
        case 'water_plunge':
          this.sound.playSplash();
          this.vfx.spawnWaterSplash(ev.position, ev.intensity ?? 1.1);
          this.scenery.triggerWaterImpulse(ev.position[0], ev.position[2], this.latestSnapshot?.elapsedTime ?? 0, 1.15);
          break;
        case 'frozen_ice_encase':
          this.sound.playFreezeCube();
          this.vfx.spawnFreezeNova(ev.position);
          break;
        case 'walrus_bounce':
          this.sound.playWalrusBounce(ev.comboCount ?? 1);
          this.vfx.spawnPickupBurst(ev.position, 0xffd13b);
          this.camCtrl.addTrauma(0.28, 2.2);
          break;
        case 'duck_bounce':
          this.sound.playWalrusBounce(2);
          this.vfx.spawnWaterSplash(ev.position, 0.9);
          this.scenery.triggerWaterImpulse(ev.position[0], ev.position[2], this.latestSnapshot?.elapsedTime ?? 0, 0.85);
          this.camCtrl.addTrauma(0.22, 1.5);
          break;
        case 'penguin_bump':
          this.sound.playPenguinSquawk(0.95);
          this.vfx.spawnSnowPuff(ev.position);
          this.camCtrl.addTrauma(0.12, 0);
          break;
        case 'spike_hit':
          this.vfx.spawnPickupBurst(ev.position, 0xff295c);
          this.camCtrl.addTrauma(0.55, 0);
          break;
        case 'wildlife_hit':
          this.vfx.spawnPickupBurst(ev.position, 0x38bdf8);
          this.camCtrl.addTrauma(0.45, 0);
          break;
        case 'checkpoint_reached':
          this.sound.playCheckpointReached();
          this.vfx.spawnPickupBurst(ev.position, 0xffd13b);
          break;
        case 'respawned':
          this.vfx.spawnPickupBurst(ev.position, 0x38bdf8);
          break;
        case 'orca_leap':
          this.sound.playSplash();
          this.vfx.spawnWaterSplash(ev.position, 1.3);
          this.scenery.triggerWaterImpulse(ev.position[0], ev.position[2], this.latestSnapshot?.elapsedTime ?? 0, 1.45);
          break;
        case 'victory':
          this.vfx.spawnVictoryConfetti(ev.position);
          break;
      }
    }
  }

  private exposeOpenGameHook(): void {
    window.__omGame = {
      getState: () => {
        const snap = this.latestSnapshot;
        const pos = snap
          ? snap.player.failureReason !== null
            ? snap.player.worldPos
            : snap.raft.position
          : this.level.startPosition;
        return {
          selfId: 'player-1',
          phase: this.phase,
          result: this.phase === 'victory' ? 'victory' : null,
          players: {
            'player-1': { connected: true, x: pos[0], y: pos[1], z: pos[2] },
          },
          intact: snap ? snap.raft.intact : true,
          gasEnergy: snap ? snap.player.gasEnergy : 1.0,
          activeCheckpointIndex: snap ? snap.activeCheckpointIndex : 0,
          respawnCount: snap ? snap.stats.respawnCount : 0,
          progress: snap ? snap.raft.progress : 0,
          poopCount: snap ? snap.stats.poopCount : 0,
        };
      },
      getStats: () => {
        const mStats = modelAssets.getStats();
        return {
          fps: Math.round(this.smoothedFps),
          drawCalls: this.renderer?.info.render.calls ?? 0,
          triangles: this.renderer?.info.render.triangles ?? 0,
          entities: this.scene?.children.length ?? 0,
          tick: this.latestSnapshot?.tick ?? 0,
          backend: this.renderer?.capabilities.isWebGL2 ? 'webgl2-hdr-composer' : 'webgl1-hdr-composer',
          webgpuAvailable: typeof navigator !== 'undefined' && 'gpu' in navigator,
          modelsLoaded: mStats.loadedCount,
          modelsFailed: mStats.failedCount,
          modelsTotal: mStats.totalManifest,
        };
      },
      sendAction: (action: string, payload?: Record<string, unknown>) => {
        if (action === 'start') {
          const anim = (payload?.animalId as AnimalId | undefined) ?? this.animalId;
          void this.startMatch('normal_solo', anim);
        } else if (action === 'restart') {
          void this.startMatch(this.modeId, this.animalId);
        } else if (action === 'lobby') {
          this.returnToLobby();
        } else if (action === 'select_animal' && payload?.animalId) {
          this.setAnimal(payload.animalId as AnimalId);
        } else if (action === 'set_farting') {
          this.setVirtualFarting(Boolean(payload?.active));
        } else if (action === 'spawn_poop_demo' && this.physics) {
          this.latestSnapshot = this.physics.spawnPoopForDemo();
          const lastPoop = this.latestSnapshot.poops[this.latestSnapshot.poops.length - 1];
          if (lastPoop) this.vfx.spawnPoopPlop(lastPoop.position);
          this.showCallout('💩 噗嗤！用力过猛，诞生一坨便便！', 3.0);
        } else if (action === 'trigger_cameo' && this.latestSnapshot) {
          this.cameo.triggerNow(
            this.latestSnapshot.raft.position,
            this.level.spline,
            Boolean(payload?.startAtSquawk)
          );
          if (payload?.startAtSquawk) {
            this.showCallout('🐧 偶遇飙冰企鹅：嘎嘎！！（看了你一眼，加速狂飙消失！）', 3.0);
            this.sound.playPenguinSquawk(1.06);
          }
        } else if (action === 'trigger_victory' && this.physics) {
          this.latestSnapshot = this.physics.forceFinishForTest('victory');
        } else if (action === 'trigger_frozen' && this.physics) {
          this.latestSnapshot = this.physics.forceFinishForTest('frozen');
        } else if (action === 'trigger_exploded' && this.physics) {
          this.latestSnapshot = this.physics.forceFinishForTest('exploded');
          this.vfx.spawnMineExplosion(this.latestSnapshot.player.worldPos);
        } else if (action === 'trigger_shattered_ice' && this.physics) {
          this.latestSnapshot = this.physics.forceFinishForTest('shattered_on_ice');
        } else if (action === 'teleport_station' && this.physics) {
          const s = typeof payload?.s === 'number' ? payload.s : 80;
          const lat = typeof payload?.lateralOffset === 'number' ? payload.lateralOffset : 0;
          this.latestSnapshot = this.physics.teleportToSplineStation(s, lat);
        }
      },
      runSelfTests: () => {
        const checks: Array<{ name: string; ok: boolean; detail?: string }> = [];
        checks.push({
          name: 'renderer_mounted',
          ok: Boolean(this.renderer && this.renderer.domElement.width > 0),
          detail: `${this.renderer?.domElement.width}x${this.renderer?.domElement.height}`,
        });
        checks.push({
          name: 'env_ibl_active',
          ok: Boolean(this.scene?.environment),
        });
        checks.push({
          name: 'level_loaded',
          ok: Boolean(
            this.level &&
              this.level.startPond &&
              this.level.checkpoints.length === 3 &&
              this.level.spikeStrips.length > 0
          ),
        });
        checks.push({
          name: 'draw_call_budget',
          ok: (this.renderer?.info.render.calls ?? 0) < 420,
          detail: `calls=${this.renderer?.info.render.calls ?? 0}`,
        });
        return { passed: checks.every((c) => c.ok), checks };
      },
      tuning: {
        get: () => ({ ...this.tuning }),
        set: (id, value) => {
          if (id in this.tuning) {
            this.tuning[id] = value;
            this.camCtrl.setShakeScale(this.tuning.cameraShakeScale);
            this.physics?.updateTuning(this.tuning);
          }
        },
      },
    };
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animFrameId);
    window.removeEventListener('resize', this.handleResize);
    this.input.detach();
    this.sound.dispose();
    this.physics?.dispose();
    this.cameo?.dispose();
    this.vfx?.dispose();
    this.animalVis?.dispose();
    this.raftVis?.dispose();
    this.obstacleVis?.dispose();
    this.scenery?.dispose();
    this.lighting?.dispose();
    this.refractionRT?.depthTexture?.dispose();
    this.refractionRT?.dispose();
    this.postProcessor?.dispose();
    this.renderer?.dispose();
    delete window.__omGame;
  }
}
