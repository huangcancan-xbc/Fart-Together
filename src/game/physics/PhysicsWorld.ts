import RAPIER from '@dimforge/rapier3d-compat';
import {
  AnimalId,
  GameEvent,
  GameModeId,
  GamePhase,
  GameSnapshot,
  MatchOutcome,
  MatchSummary,
  PlayerInput,
  TuningConfig,
} from '../../types/game';
import { IGameModeModule } from '../../types/mode';
import { COUNTDOWN_SECONDS, DEFAULT_TUNING, FIXED_TIMESTEP } from '../config/constants';
import { getModeModule } from '../config/modes';
import { LevelDefinition } from '../level/LevelTypes';
import { HazardCategory, HazardColliderMeta, ObstaclePhysics } from './ObstaclePhysics';
import { RaftPhysics } from './RaftPhysics';

const WILDLIFE_CALLOUTS: Partial<Record<HazardCategory, string>> = {
  beluga: '🐳 撞到游过的白鲸！整块冰碎光啦！',
  harp_seal: '🦭 撞到横穿的竖琴海豹！整块冰碎光啦！',
  ringed_seal: '🦭 撞到环斑海豹！整块冰碎光啦！',
};

export class PhysicsWorld {
  private world!: RAPIER.World;
  private eventQueue!: RAPIER.EventQueue;
  private mode!: IGameModeModule;
  private level!: LevelDefinition;
  private raft!: RaftPhysics;
  private obstacles!: ObstaclePhysics;
  private tuning: TuningConfig = { ...DEFAULT_TUNING };

  private modeId: GameModeId = 'normal_solo';
  private phase: GamePhase = 'countdown';
  private tick = 0;
  private elapsedTime = 0;
  private countdown = COUNTDOWN_SECONDS;
  private activeCheckpointIndex = 0;
  private eventSeq = 0;
  private pendingEvents: GameEvent[] = [];
  private initialized = false;

  private currentInput: PlayerInput = {
    moveX: 0,
    moveZ: 0,
    aimAngle: 0,
    farting: false,
    tapTriggered: false,
  };

  async init(modeId: GameModeId, animalId: AnimalId, tuning?: Partial<TuningConfig>): Promise<void> {
    await RAPIER.init();
    this.tuning = { ...DEFAULT_TUNING, ...tuning };
    this.modeId = modeId;
    this.mode = getModeModule(modeId);
    this.level = this.mode.createLevel();
    this.rebuildWorld(animalId);
    this.initialized = true;
  }

  reset(modeId: GameModeId, animalId: AnimalId, tuning?: Partial<TuningConfig>): void {
    this.tuning = { ...DEFAULT_TUNING, ...tuning };
    this.modeId = modeId;
    this.mode = getModeModule(modeId);
    this.level = this.mode.createLevel();
    if (this.initialized) {
      this.eventQueue?.free();
      this.world?.free();
      this.rebuildWorld(animalId);
    }
  }

  updateTuning(patch: Partial<TuningConfig>): void {
    this.tuning = { ...this.tuning, ...patch };
  }

  getTuning(): TuningConfig {
    return { ...this.tuning };
  }

  getLevel(): LevelDefinition {
    return this.level;
  }

  setInput(input: PlayerInput): void {
    this.currentInput = {
      ...input,
      tapTriggered: Boolean(input.tapTriggered || this.currentInput.tapTriggered),
    };
  }

  forceFinishForTest(outcome: MatchOutcome): GameSnapshot {
    if (outcome === 'victory') {
      const f = this.level.finishArch.position;
      this.raft.body.setTranslation({ x: f[0], y: f[1] + 0.45, z: f[2] - 2.0 }, true);
      this.phase = 'victory';
      return this.buildSnapshot();
    }

    const emit = (ev: Omit<GameEvent, 'id' | 'time'>) => this.emitEvent(ev);
    const pos = this.raft.getPosition();
    if (outcome === 'exploded') {
      this.raft.triggerMineExplosion([pos[0], pos[1], pos[2] - 1.2], emit);
    } else if (outcome === 'shattered_on_ice') {
      this.raft.shatterOnHazard([pos[0], pos[1], pos[2] - 1.2], emit, undefined, undefined, 'dry_ice');
    } else {
      this.raft.shatterOnHazard([pos[0], pos[1], pos[2] - 1.2], emit, undefined, undefined, 'water');
    }

    for (let i = 0; i < 35; i++) {
      this.raft.stepPlayerAndPropulsion(this.currentInput, false, this.tuning, this.elapsedTime, emit);
    }
    return this.buildSnapshot();
  }

  spawnPoopForDemo(): GameSnapshot {
    this.raft.spawnPoopNow((ev) => this.emitEvent(ev));
    return this.buildSnapshot();
  }

  teleportToSplineStation(s: number, lateralOffset = 0): GameSnapshot {
    const pt = this.level.spline.pointAt(s, lateralOffset, 0.46);
    this.countdown = 0;
    this.phase = 'playing';
    this.raft.body.setTranslation({ x: pt[0], y: pt[1], z: pt[2] }, true);
    this.raft.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.raft.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    return this.buildSnapshot();
  }

  teleportToWorld(x: number, y: number, z: number, vx = 0, vz = 0): GameSnapshot {
    this.countdown = 0;
    this.phase = 'playing';
    this.raft.body.setTranslation({ x, y, z }, true);
    this.raft.body.setLinvel({ x: vx, y: 0, z: vz }, true);
    this.raft.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    return this.buildSnapshot();
  }

  private getActiveRespawnPose(): { position: [number, number, number]; yaw: number } {
    if (this.activeCheckpointIndex > 0) {
      const cp = this.level.checkpoints.find((c) => c.index === this.activeCheckpointIndex);
      if (cp) {
        return { position: [...cp.position], yaw: cp.yaw };
      }
    }
    return { position: [...this.level.startPosition], yaw: this.level.startYaw };
  }

  private rebuildWorld(animalId: AnimalId): void {
    this.world = new RAPIER.World({ x: 0, y: -22, z: 0 });
    this.world.timestep = FIXED_TIMESTEP;
    this.eventQueue = new RAPIER.EventQueue(true);

    this.obstacles = new ObstaclePhysics(this.world, this.level);
    this.raft = new RaftPhysics(this.world, this.level, animalId);

    this.tick = 0;
    this.elapsedTime = 0;
    this.countdown = COUNTDOWN_SECONDS;
    this.activeCheckpointIndex = 0;
    this.phase = 'countdown';
    this.pendingEvents = [];
    this.currentInput = {
      moveX: 0,
      moveZ: 0,
      aimAngle: this.level.startYaw,
      farting: false,
      tapTriggered: false,
    };
  }

  private emitEvent(ev: Omit<GameEvent, 'id' | 'time'>): void {
    this.pendingEvents.push({
      ...ev,
      id: `ev_${this.tick}_${this.eventSeq++}`,
      time: this.elapsedTime,
    });
  }

  step(): { snapshot: GameSnapshot; events: GameEvent[] } {
    this.tick += 1;
    this.pendingEvents = [];

    const emit = (ev: Omit<GameEvent, 'id' | 'time'>) => this.emitEvent(ev);

    if (this.phase === 'countdown') {
      this.countdown = Math.max(0, this.countdown - FIXED_TIMESTEP);
      if (this.countdown <= 0) {
        this.phase = 'playing';
      }
    } else if (this.phase === 'playing') {
      this.elapsedTime += FIXED_TIMESTEP;
    }

    const raftPos = this.raft.getPosition();
    const raftS = this.level.spline.project(raftPos[0], raftPos[2]).s;
    const obsResult = this.obstacles.step(this.elapsedTime, raftPos, raftS, emit);

    if (this.phase === 'playing' && !this.raft.isShattered()) {
      if (obsResult.reachedCheckpoint && obsResult.reachedCheckpoint.index > this.activeCheckpointIndex) {
        this.activeCheckpointIndex = obsResult.reachedCheckpoint.index;
        emit({
          type: 'checkpoint_reached',
          position: [...obsResult.reachedCheckpoint.position],
          callout: `🚩 到达检查点 ${obsResult.reachedCheckpoint.label}/${this.level.checkpoints.length}！已保存复活点！`,
        });
      }
      if (obsResult.thinIceCollapsedUnderRaft) {
        this.raft.shatterOnHazard(raftPos, emit, '💥 薄冰塌陷落水啦！即将回检查点复活...', undefined, 'water');
      }
    }

    const canControl = this.phase === 'playing' && !this.raft.isShattered();
    this.raft.stepPlayerAndPropulsion(this.currentInput, canControl, this.tuning, this.elapsedTime, emit);
    this.raft.stepZonesAndBuoyancy(this.elapsedTime, this.tuning, emit);

    this.world.step(this.eventQueue);
    this.processCollisions(emit);

    // Automatic Checkpoint Respawn after shatter/explosion/freeze animation finishes!
    if (this.phase === 'playing') {
      if (this.raft.isRespawnReady()) {
        const pose = this.getActiveRespawnPose();
        this.obstacles.restoreDetonatedMines();
        this.raft.respawnAt(pose.position, pose.yaw, emit);
      } else if (!this.raft.isShattered()) {
        const snap = this.buildSnapshot();
        if (this.mode.evaluateOutcome(snap) === 'victory') {
          this.phase = 'victory';
          this.emitEvent({
            type: 'victory',
            position: raftPos,
            callout: '🎉 成功冲过终点！',
          });
        }
      }
    }

    if (this.currentInput.tapTriggered) {
      this.currentInput = { ...this.currentInput, tapTriggered: false };
    }

    return {
      snapshot: this.buildSnapshot(),
      events: this.pendingEvents,
    };
  }

  private processCollisions(emit: (ev: Omit<GameEvent, 'id' | 'time'>) => void): void {
    if (this.phase !== 'playing' || this.raft.isShattered()) {
      this.eventQueue.drainContactForceEvents(() => {});
      this.eventQueue.drainCollisionEvents(() => {});
      return;
    }

    // 1. Active collision contacts
    this.eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (!started || this.raft.isShattered()) return;
      const hazard = this.resolveRaftHazard(h1, h2);
      if (!hazard) return;

      if (hazard.kind === 'mine') {
        if (this.obstacles.detonateMine(hazard.id)) {
          this.raft.triggerMineExplosion(hazard.position(), emit);
        }
      } else if (hazard.kind === 'walrus') {
        if (this.obstacles.tryBounceWalrus(hazard.id)) {
          this.raft.applyWalrusBounce(hazard.position(), emit);
        }
      } else if (hazard.kind === 'rubber_duck') {
        this.raft.applyDuckBounce(hazard.position(), emit);
      } else if (hazard.kind === 'penguin_walker') {
        // Penguins NEVER shatter the ice block — cute harmless nudge & squawk!
        this.raft.applyPenguinBump(hazard.position(), emit);
      } else if (hazard.kind === 'spike_strip') {
        this.raft.shatterOnHazard(
          hazard.position(),
          emit,
          '📌 刮到糖果尖刺墙！整块冰碎光啦！',
          'spike_hit'
        );
      } else if (hazard.kind === 'beluga' || hazard.kind === 'harp_seal' || hazard.kind === 'ringed_seal') {
        this.raft.shatterOnHazard(
          hazard.position(),
          emit,
          WILDLIFE_CALLOUTS[hazard.kind],
          'wildlife_hit'
        );
      } else if (hazard.kind === 'iceberg') {
        if (this.raft.buildRaftSnapshot().speed >= 3.4) {
          this.raft.shatterOnHazard(hazard.position(), emit, '🧊 撞上冰山！整块冰碎光啦！');
        }
      } else if (hazard.kind === 'sweeper' || hazard.kind === 'pendulum' || hazard.kind === 'orca') {
        const callout =
          hazard.kind === 'orca'
            ? '🐋 被跃路虎鲸砸碎啦！'
            : hazard.kind === 'pendulum'
              ? '🔨 被尖刺大滚锤砸碎啦！'
              : '🎡 被糖果大风车扫碎啦！';
        this.raft.shatterOnHazard(hazard.position(), emit, callout);
      }
    });

    // 2. High-force fallback specifically for slamming crystal icebergs
    this.eventQueue.drainContactForceEvents((ev) => {
      if (this.raft.isShattered()) return;
      const mag = ev.maxForceMagnitude();
      if (mag < this.tuning.fractureForceThreshold) return;
      const hazard = this.resolveRaftHazard(ev.collider1(), ev.collider2());
      if (!hazard || hazard.kind !== 'iceberg') return;
      this.raft.shatterOnHazard(hazard.position(), emit, '🧊 猛撞冰山！整块冰碎光啦！');
    });
  }

  private resolveRaftHazard(h1: number, h2: number): HazardColliderMeta | null {
    if (this.raft.isRaftCollider(h1)) return this.obstacles.colliderMap.get(h2) ?? null;
    if (this.raft.isRaftCollider(h2)) return this.obstacles.colliderMap.get(h1) ?? null;
    return null;
  }

  buildSnapshot(): GameSnapshot {
    return {
      modeId: this.modeId,
      phase: this.phase,
      tick: this.tick,
      elapsedTime: this.elapsedTime,
      countdown: this.countdown,
      raft: this.raft.buildRaftSnapshot(),
      player: this.raft.buildPlayerSnapshot(),
      obstacles: this.obstacles.buildSnapshot(),
      poops: this.raft.buildPoopsSnapshot(),
      activeCheckpointIndex: this.activeCheckpointIndex,
      checkpointCount: this.level.checkpoints.length,
      checkpointProgresses: this.level.checkpoints.map((c) => c.progress),
      stats: { ...this.raft.stats },
    };
  }

  buildSummary(): MatchSummary {
    const snap = this.buildSnapshot();
    const outcome: MatchOutcome =
      this.phase === 'victory' ? 'victory' : snap.player.failureReason ?? 'frozen';
    return this.mode.buildSummary(snap, outcome);
  }

  dispose(): void {
    if (this.initialized) {
      this.eventQueue?.free();
      this.world?.free();
      this.initialized = false;
    }
  }
}
