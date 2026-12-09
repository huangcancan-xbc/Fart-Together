import RAPIER from '@dimforge/rapier3d-compat';
import {
  AnimalId,
  FailureReason,
  PlayerInput,
  PlayerSimState,
  PoopSimState,
  RaftSimState,
  RunLiveStats,
  TerrainZoneType,
  TuningConfig,
} from '../../types/game';
import { ANIMAL_PROFILES } from '../config/animals';
import {
  FART_LIMITS,
  FIXED_TIMESTEP,
  RAFT_HEIGHT,
  RAFT_RADIUS,
  ZONE_PHYSICS,
} from '../config/constants';
import { LevelDefinition } from '../level/LevelTypes';
import { getWaterWaveHeight, getZoneAtPosition } from '../level/WaterMath';
import { EventEmitter } from './ObstaclePhysics';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class RaftPhysics {
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;

  private level: LevelDefinition;
  private intact = true;
  private shattered = false;
  private zone: TerrainZoneType = 'broken_sea';
  private sectionLabel = '极地起点圆湖';
  private slopePitch = 0;
  private slopeDyDs = 0;
  private wasInSea = true;
  private progress = 0;

  private animalId: AnimalId;
  private localOffset: [number, number] = [0, 0];
  private aimAngle = 0;

  // Gas Capacity Tank (2x capacity; 1.0 = full -> 0.0 = empty; regenerates passively over time)
  private isFarting = false;
  private gasEnergy = 1.0;
  private fartHoldDuration = 0;
  private smoothedThrustFactor = 0.48;
  private thrustLevel = 0;
  private thrustTier: 0 | 1 | 2 | 3 = 0;
  private exhausted = false;
  private jetPuffTimer = 0;
  private blastStretchTimer = 0;

  // Poop registry spawned when draining gas completely to 0
  private poops: PoopSimState[] = [];
  private poopSeq = 0;

  // Walrus Herd pinball combo tracker & harmless penguin bump cooldown
  private walrusComboCount = 0;
  private walrusComboTimer = 0;
  private penguinBumpCooldown = 0;
  private duckBounceCooldown = 0;

  // Pre-respawn shatter/explosion/freeze sequence
  private failureReason: FailureReason = null;
  private fellInWater = false;
  private respawnProgress = 0;
  private invulnTimer = 0;
  private fallenPos: [number, number, number] = [0, 0.5, 0];
  private fallenVel: [number, number, number] = [0, 0, 0];
  private dryIceFloorY = 0;

  readonly stats: RunLiveStats = {
    fartCount: 0,
    poopCount: 0,
    walrusComboBest: 0,
    respawnCount: 0,
    peakSpeedKmh: 0,
  };

  constructor(world: RAPIER.World, level: LevelDefinition, animalId: AnimalId) {
    this.level = level;
    this.animalId = animalId;
    this.aimAngle = level.startYaw;

    // ZERO-FLIP STABILITY: lock pitch (X) and roll (Z) axes on Rapier rigid body
    // while keeping smooth Y yaw rotation for curling-style ice drift & water turning!
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(level.startPosition[0], level.startPosition[1], level.startPosition[2])
        .setLinearDamping(ZONE_PHYSICS.broken_sea.linearDamping)
        .setAngularDamping(ZONE_PHYSICS.broken_sea.angularDamping)
        .enabledRotations(false, true, false)
        .setCanSleep(false)
    );

    // Single monolithic beveled crystal ice slab — authentic glacial ice density (0.92) so it floats high & feels nimble!
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.roundCylinder(RAFT_HEIGHT * 0.36, RAFT_RADIUS - 0.1, 0.16)
        .setDensity(0.92)
        .setFriction(0.015)
        .setRestitution(0.45)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS | RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(55),
      this.body
    );
  }

  getPosition(): [number, number, number] {
    const p = this.body.translation();
    return [p.x, p.y, p.z];
  }

  isRaftCollider(handle: number): boolean {
    return handle === this.collider.handle;
  }

  isShattered(): boolean {
    return this.shattered || this.failureReason !== null;
  }

  getFailureReason(): FailureReason {
    return this.failureReason;
  }

  isRespawnReady(): boolean {
    return this.failureReason !== null && this.respawnProgress >= 1;
  }

  /**
   * Restores a brand-new monolithic crystal ice block at the active checkpoint!
   */
  respawnAt(pos: [number, number, number], yaw: number, emit: EventEmitter): void {
    this.intact = true;
    this.shattered = false;
    this.failureReason = null;
    this.fellInWater = false;
    this.respawnProgress = 0;
    this.invulnTimer = FART_LIMITS.respawnInvulnSeconds;
    this.gasEnergy = 1.0;
    this.fartHoldDuration = 0;
    this.smoothedThrustFactor = 0.48;
    this.thrustLevel = 0;
    this.thrustTier = 0;
    this.exhausted = false;
    this.isFarting = false;
    this.jetPuffTimer = 0;
    this.localOffset = [0, 0];
    this.aimAngle = yaw;
    this.walrusComboCount = 0;
    this.walrusComboTimer = 0;

    const spawnY = pos[1] < -0.05 ? 0.3 : pos[1] + 0.44;
    this.body.setTranslation({ x: pos[0], y: spawnY, z: pos[2] }, true);
    this.body.setRotation({ x: 0, y: Math.sin(yaw * 0.5), z: 0, w: Math.cos(yaw * 0.5) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.collider.setEnabled(true);

    this.stats.respawnCount += 1;
    emit({
      type: 'respawned',
      position: [pos[0], spawnY, pos[2]],
      callout: '✨ 冰块重铸！已从最近检查点复活！',
    });
  }

  stepPlayerAndPropulsion(
    input: PlayerInput,
    canControl: boolean,
    tuning: TuningConfig,
    elapsedTime: number,
    emit: EventEmitter
  ): void {
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - FIXED_TIMESTEP);
    if (this.blastStretchTimer > 0) this.blastStretchTimer = Math.max(0, this.blastStretchTimer - FIXED_TIMESTEP);
    if (this.penguinBumpCooldown > 0) this.penguinBumpCooldown = Math.max(0, this.penguinBumpCooldown - FIXED_TIMESTEP);
    if (this.duckBounceCooldown > 0) this.duckBounceCooldown = Math.max(0, this.duckBounceCooldown - FIXED_TIMESTEP);
    if (this.walrusComboTimer > 0) {
      this.walrusComboTimer = Math.max(0, this.walrusComboTimer - FIXED_TIMESTEP);
      if (this.walrusComboTimer <= 0) this.walrusComboCount = 0;
    }

    for (const p of this.poops) {
      p.age += FIXED_TIMESTEP;
    }

    if (this.failureReason !== null) {
      this.stepFailureAnimation(elapsedTime, emit);
      return;
    }

    if (!canControl) {
      this.isFarting = false;
      this.fartHoldDuration = 0;
      this.thrustLevel = 0;
      this.thrustTier = 0;
      return;
    }

    this.aimAngle = input.aimAngle;

    // Smooth responsive weight-shift in steering direction
    const maxShift = 0.48;
    const targetLx = input.moveX * maxShift;
    const targetLz = input.moveZ * maxShift;
    this.localOffset[0] += (targetLx - this.localOffset[0]) * Math.min(1, FIXED_TIMESTEP * 8.5);
    this.localOffset[1] += (targetLz - this.localOffset[1]) * Math.min(1, FIXED_TIMESTEP * 8.5);

    const zoneCfg = ZONE_PHYSICS[this.zone];

    // Subtle body-lean carve force: lighter on slick mirror ice (so ice stays truly slippery!), crisper in water
    const carveStrength = this.zone === 'broken_sea' ? 3.4 : 1.7;
    if (Math.abs(input.moveX) > 0.05 || Math.abs(input.moveZ) > 0.05) {
      this.body.applyImpulse(
        { x: input.moveX * carveStrength * FIXED_TIMESTEP, y: 0, z: input.moveZ * carveStrength * FIXED_TIMESTEP },
        true
      );
    }

    const dirX = -Math.sin(this.aimAngle);
    const dirZ = -Math.cos(this.aimAngle);
    const raftPos = this.body.translation();
    const profile = ANIMAL_PROFILES[this.animalId];
    const thrustMult = zoneCfg.thrustMultiplier;

    // 1. Instant Single-Tap Micro Toot (Tier 1 gentle precision nudge for narrow bridges & fine turns!)
    if (input.tapTriggered && !this.exhausted && this.gasEnergy >= FART_LIMITS.minTapGasRequired) {
      const imp = tuning.tapFartImpulse * thrustMult;
      const eccPos = this.localToWorld(this.localOffset[0] * 0.14, this.localOffset[1] * 0.14);
      this.body.applyImpulseAtPoint(
        { x: dirX * imp, y: this.zone === 'ramp' ? imp * 0.06 : 0, z: dirZ * imp },
        { x: eccPos[0], y: raftPos.y, z: eccPos[2] },
        true
      );
      this.stats.fartCount += 1;
      this.blastStretchTimer = FART_LIMITS.blastStretchDuration;
      this.gasEnergy = Math.max(0, this.gasEnergy - FART_LIMITS.tapGasCost);

      const worldPos = this.localToWorld(this.localOffset[0], this.localOffset[1]);
      emit({
        type: 'fart_tap',
        position: worldPos,
        aimAngle: this.aimAngle,
        intensity: 0.52,
        color: profile.palette.fartPrimary,
      });

      if (this.gasEnergy <= 0.005) {
        this.triggerGasEmptyAutoStop(tuning, emit);
      }
    }

    // 2. Smooth 3-Tier Dynamic Continuous Jet Propulsion:
    //    Tier 1 (0.00-0.42s): Gentle micro-adjustment (~0.48x -> 1.0x via cubic smoothstep)
    //    Tier 2 (0.42-1.45s): Comfortable everyday cruise thrust (~1.0x baseline)
    //    Tier 3 (1.45s+):     Smooth swell up to ~1.68x turbo power for steep climbs, downhill reverse braking & boost!
    if (input.farting && !this.exhausted && this.gasEnergy > 0.01) {
      this.isFarting = true;
      this.fartHoldDuration += FIXED_TIMESTEP;

      const u12 = smoothstep(0.08, 0.58, this.fartHoldDuration);
      const u23 = smoothstep(1.25, 2.25, this.fartHoldDuration);
      const targetFactor = 0.48 + u12 * 0.52 + u23 * 0.68; // 0.48 -> 1.00 -> 1.68 silky smooth!
      // Exponential smoothing prevents ANY abrupt jerk when pressing or transitioning tiers
      this.smoothedThrustFactor +=
        (targetFactor - this.smoothedThrustFactor) * Math.min(1, FIXED_TIMESTEP * 6.0);
      this.thrustLevel = Math.max(0, Math.min(1, (this.smoothedThrustFactor - 0.48) / 1.2));
      this.thrustTier = this.fartHoldDuration < 0.42 ? 1 : this.fartHoldDuration < 1.5 ? 2 : 3;

      // Extra reverse-thrust braking & moderate-slope uphill leverage!
      // When spraying uphill (either climbing a ramp OR turned around reverse-thrusting up a moderate downhill!),
      // align thrust cleanly along the 3D ice slope so reverse thrust decisively beats gravity on moderate slopes!
      const vel = this.body.linvel();
      const proj = this.level.spline.project(raftPos.x, raftPos.z);
      const aimAlongTrack = dirX * proj.sample.tx + dirZ * proj.sample.tz;
      const aimUphill = aimAlongTrack * this.slopeDyDs;
      const opposingDot = dirX * vel.x + dirZ * vel.z;
      const reverseBrakeBonus =
        opposingDot < -1.2 ? 1.0 + Math.min(0.28, (-opposingDot - 1.2) * 0.035) * (0.5 + 0.5 * u23) : 1.0;
      const uphillPowerBonus = aimUphill > 0.02 ? 1.0 + Math.min(0.45, aimUphill * 3.2) : 1.0;

      const thrustStep =
        tuning.continuousFartAccel *
        this.smoothedThrustFactor *
        thrustMult *
        reverseBrakeBonus *
        uphillPowerBonus *
        FIXED_TIMESTEP;
      const eccPos = this.localToWorld(this.localOffset[0] * 0.12, this.localOffset[1] * 0.12);
      const slopeLiftY = aimUphill > 0.02 ? Math.min(0.32, aimUphill * 1.35) * thrustStep : 0;
      this.body.applyImpulseAtPoint(
        { x: dirX * thrustStep, y: slopeLiftY, z: dirZ * thrustStep },
        { x: eccPos[0], y: raftPos.y, z: eccPos[2] },
        true
      );

      // Tier-weighted gas consumption (Tier 1 sips softly, Tier 3 drinks faster; 2x tank gives ~5.1s average!)
      const drainMult = 0.72 + u12 * 0.28 + u23 * 0.34;
      this.gasEnergy = Math.max(
        0,
        this.gasEnergy - (FIXED_TIMESTEP * drainMult) / Math.max(0.4, tuning.maxFartHoldSeconds)
      );
      this.jetPuffTimer -= FIXED_TIMESTEP;
      if (this.jetPuffTimer <= 0) {
        this.jetPuffTimer = FART_LIMITS.jetPuffInterval;
        const worldPos = this.localToWorld(this.localOffset[0], this.localOffset[1]);
        emit({
          type: 'fart_jet_puff',
          position: worldPos,
          aimAngle: this.aimAngle,
          intensity: 0.46 + this.thrustLevel * 0.84,
          color: profile.palette.fartPrimary,
        });
      }

      if (this.gasEnergy <= 0.005) {
        this.triggerGasEmptyAutoStop(tuning, emit);
      }
    } else {
      // Passive gas tank recovery & smooth spool-down when releasing fart!
      this.isFarting = false;
      this.fartHoldDuration = Math.max(0, this.fartHoldDuration - FIXED_TIMESTEP * 4.5);
      this.smoothedThrustFactor += (0.48 - this.smoothedThrustFactor) * Math.min(1, FIXED_TIMESTEP * 7.5);
      this.thrustLevel = Math.max(0, this.thrustLevel - FIXED_TIMESTEP * 5.0);
      this.thrustTier = 0;
      this.jetPuffTimer = 0;
      const regen = tuning.gasRegenRate * (this.exhausted ? 0.92 : 1.0);
      this.gasEnergy = Math.min(1.0, this.gasEnergy + regen * FIXED_TIMESTEP);

      if (
        this.exhausted &&
        ((!input.farting && this.gasEnergy >= FART_LIMITS.exhaustRecoverThreshold) || this.gasEnergy >= 0.42)
      ) {
        this.exhausted = false;
      }
    }
  }

  private triggerGasEmptyAutoStop(tuning: TuningConfig, emit: EventEmitter): void {
    this.gasEnergy = 0;
    this.isFarting = false;
    this.fartHoldDuration = 0;
    this.smoothedThrustFactor = 0.48;
    this.thrustLevel = 0;
    this.thrustTier = 0;
    this.exhausted = true;
    this.blastStretchTimer = 0.22;

    const worldPos = this.localToWorld(this.localOffset[0], this.localOffset[1]);
    emit({
      type: 'fart_exhausted',
      position: worldPos,
      aimAngle: this.aimAngle,
      intensity: 0.9,
      callout: '😮‍💨 气量耗尽啦！等气量恢复再喷！',
    });

    if (Math.random() < tuning.poopSpawnChance) {
      this.spawnPoopNow(emit);
    }
  }

  spawnPoopNow(emit: EventEmitter): PoopSimState {
    const worldPos = this.localToWorld(this.localOffset[0], this.localOffset[1]);
    const backX = Math.sin(this.aimAngle) * 1.25;
    const backZ = Math.cos(this.aimAngle) * 1.25;
    const proj = this.level.spline.project(worldPos[0] + backX, worldPos[2] + backZ);
    const groundY = this.zone === 'broken_sea' ? 0.06 : proj.sample.y + 0.05;

    const poop: PoopSimState = {
      id: `poop_${++this.poopSeq}`,
      position: [worldPos[0] + backX, groundY, worldPos[2] + backZ],
      rotationY: this.aimAngle + (Math.random() - 0.5) * 0.9,
      scale: 0.94 + Math.random() * 0.24,
      age: 0,
    };

    this.poops.push(poop);
    if (this.poops.length > 16) {
      this.poops.shift();
    }
    this.stats.poopCount += 1;

    emit({
      type: 'poop_spawn',
      position: [...poop.position],
      intensity: 1.0,
      callout: '💩 噗嗤！用力过猛，诞生一坨便便！',
    });
    return poop;
  }

  private stepFailureAnimation(elapsedTime: number, emit: EventEmitter): void {
    const prevProgress = this.respawnProgress;
    this.respawnProgress = Math.min(1, this.respawnProgress + FIXED_TIMESTEP / FART_LIMITS.respawnAnimDuration);

    if (this.failureReason === 'frozen') {
      const waveY = getWaterWaveHeight(this.fallenPos[0], this.fallenPos[2], elapsedTime);
      if (this.respawnProgress < 0.35) {
        this.fallenVel[1] -= 18 * FIXED_TIMESTEP;
        this.fallenPos[0] += this.fallenVel[0] * FIXED_TIMESTEP;
        this.fallenPos[1] += this.fallenVel[1] * FIXED_TIMESTEP;
        this.fallenPos[2] += this.fallenVel[2] * FIXED_TIMESTEP;
        if (this.fallenPos[1] < waveY - 0.12) {
          this.fallenPos[1] = waveY - 0.12;
          this.fallenVel[1] = 0;
          this.fallenVel[0] *= 0.65;
          this.fallenVel[2] *= 0.65;
        }
      } else {
        this.fallenVel[0] *= 0.92;
        this.fallenVel[2] *= 0.92;
        this.fallenPos[0] += this.fallenVel[0] * FIXED_TIMESTEP;
        this.fallenPos[2] += this.fallenVel[2] * FIXED_TIMESTEP;
        this.fallenPos[1] += (waveY - 0.05 - this.fallenPos[1]) * 0.18;
      }

      if (prevProgress < 0.38 && this.respawnProgress >= 0.38) {
        emit({
          type: 'frozen_ice_encase',
          position: [...this.fallenPos],
          callout: '❄️ 冻成大冰块啦！即将回检查点复活...',
        });
      }
      return;
    }

    if (this.failureReason === 'shattered_on_ice') {
      this.fallenVel[1] -= 20 * FIXED_TIMESTEP;
      this.fallenPos[0] += this.fallenVel[0] * FIXED_TIMESTEP;
      this.fallenPos[1] += this.fallenVel[1] * FIXED_TIMESTEP;
      this.fallenPos[2] += this.fallenVel[2] * FIXED_TIMESTEP;
      const surfaceY = this.dryIceFloorY + 0.32;
      if (this.fallenPos[1] <= surfaceY) {
        this.fallenPos[1] = surfaceY;
        this.fallenVel[1] = Math.abs(this.fallenVel[1]) > 1.8 ? Math.abs(this.fallenVel[1]) * 0.28 : 0;
        this.fallenVel[0] *= 0.92;
        this.fallenVel[2] *= 0.92;
      }
      return;
    }

    if (this.failureReason === 'exploded') {
      this.fallenVel[1] -= 16 * FIXED_TIMESTEP;
      this.fallenPos[0] += this.fallenVel[0] * FIXED_TIMESTEP;
      this.fallenPos[1] += this.fallenVel[1] * FIXED_TIMESTEP;
      this.fallenPos[2] += this.fallenVel[2] * FIXED_TIMESTEP;
      if (this.fallenPos[1] < 0.05) {
        this.fallenPos[1] = 0.05;
        this.fallenVel[1] = Math.abs(this.fallenVel[1]) * 0.35;
        this.fallenVel[0] *= 0.72;
        this.fallenVel[2] *= 0.72;
      }
    }
  }

  /**
   * Playful bouncy nudge off Heavy Pushable Giant Inflatable Rubber Duck Floats (never shatters ice!).
   * Kept modest so Rapier's dynamic rigid-body collision transfers clear weighty push into the giant duck!
   */
  applyDuckBounce(duckPos: [number, number, number], emit: EventEmitter): void {
    if (this.isShattered() || this.duckBounceCooldown > 0) return;
    this.duckBounceCooldown = 0.28;
    const p = this.body.translation();
    const dx = p.x - duckPos[0];
    const dz = p.z - duckPos[2];
    const len = Math.hypot(dx, dz) || 1;
    this.body.applyImpulse({ x: (dx / len) * 5.5, y: 0.24, z: (dz / len) * 5.5 }, true);
    emit({
      type: 'duck_bounce',
      position: [...duckPos],
      intensity: 0.72,
      callout: '🦆 咚！推着巨型充气大黄鸭漂起来啦！',
    });
  }

  /**
   * Harmless playful bump with crossing penguin squads — NEVER breaks the ice block!
   */
  applyPenguinBump(penguinPos: [number, number, number], emit: EventEmitter): void {
    if (this.isShattered() || this.penguinBumpCooldown > 0) return;
    this.penguinBumpCooldown = 0.55;
    const p = this.body.translation();
    const dx = p.x - penguinPos[0];
    const dz = p.z - penguinPos[2];
    const len = Math.hypot(dx, dz) || 1;
    this.body.applyImpulse({ x: (dx / len) * 5.8, y: 0.25, z: (dz / len) * 5.8 }, true);
    emit({
      type: 'penguin_bump',
      position: [...penguinPos],
      intensity: 0.5,
      callout: '🐧 企鹅小队：嘎嘎！别挤别挤，借过借过~',
    });
  }

  /**
   * Elastic pinball ricochet inside spacious Sleeping Fat Walrus Herds!
   */
  applyWalrusBounce(walrusPos: [number, number, number], emit: EventEmitter): void {
    if (this.isShattered()) return;
    const p = this.body.translation();
    const dx = p.x - walrusPos[0];
    const dz = p.z - walrusPos[2];
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;

    this.walrusComboCount = this.walrusComboTimer > 0 ? this.walrusComboCount + 1 : 1;
    this.walrusComboTimer = 2.6;
    this.stats.walrusComboBest = Math.max(this.stats.walrusComboBest, this.walrusComboCount);

    const bounceMag = 20 + Math.min(8, (this.walrusComboCount - 1) * 2.2);
    const tangentJitter = (Math.random() - 0.5) * 0.28;
    const bx = nx - nz * tangentJitter;
    const bz = nz + nx * tangentJitter;
    const bLen = Math.hypot(bx, bz) || 1;

    this.body.applyImpulse({ x: (bx / bLen) * bounceMag, y: 0.8, z: (bz / bLen) * bounceMag }, true);
    this.body.applyTorqueImpulse({ x: 0, y: (Math.random() < 0.5 ? -1 : 1) * 4.2, z: 0 }, true);

    emit({
      type: 'walrus_bounce',
      position: walrusPos,
      intensity: Math.min(1.5, 0.8 + this.walrusComboCount * 0.14),
      comboCount: this.walrusComboCount,
      callout:
        this.walrusComboCount >= 2
          ? `🦭 海象群内连弹 ×${this.walrusComboCount}！！`
          : '🦭 弹到睡觉胖海象肚皮啦！',
    });
  }

  /**
   * Water Bomb detonation -> explodes & auto-respawns at nearest Checkpoint!
   */
  triggerMineExplosion(minePos: [number, number, number], emit: EventEmitter): void {
    if (this.isShattered() || this.invulnTimer > 0) return;
    this.intact = false;
    this.shattered = true;
    this.isFarting = false;
    this.failureReason = 'exploded';
    this.fellInWater = false;
    this.respawnProgress = 0;

    const pos = this.localToWorld(this.localOffset[0], this.localOffset[1]);
    const dx = pos[0] - minePos[0];
    const dz = pos[2] - minePos[2];
    const len = Math.hypot(dx, dz) || 1;

    this.fallenPos = [pos[0], Math.max(0.45, pos[1]), pos[2]];
    this.fallenVel = [(dx / len) * 7.8, 12.0, (dz / len) * 7.8];

    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.collider.setEnabled(false);

    emit({
      type: 'mine_explosion',
      position: [...minePos],
      intensity: 1.6,
      callout: '💥 轰隆！撞上深水炸弹炸飞啦！即将回检查点复活...',
    });
    emit({
      type: 'raft_shatter',
      position: [...pos],
      intensity: 1.4,
    });
  }

  /**
   * One-Hit Monolithic Shatter: any lethal hazard shatters the single crystal ice block immediately!
   * Differentiates accurately between dry solid ice vs open water, then auto-respawns at nearest checkpoint.
   */
  shatterOnHazard(
    impactWorldPos: [number, number, number],
    emit: EventEmitter,
    customCallout?: string,
    extraEventType?: 'spike_hit' | 'wildlife_hit',
    forceMode?: 'water' | 'dry_ice'
  ): void {
    if (this.isShattered() || this.invulnTimer > 0) return;
    this.intact = false;
    this.shattered = true;
    this.isFarting = false;

    if (extraEventType) {
      emit({
        type: extraEventType,
        position: [...impactWorldPos],
        intensity: 1.0,
      });
    }

    const rp = this.body.translation();
    const pos = this.localToWorld(this.localOffset[0], this.localOffset[1]);
    const vel = this.body.linvel();
    const dx = rp.x - impactWorldPos[0];
    const dz = rp.z - impactWorldPos[2];
    const len = Math.hypot(dx, dz) || 1;
    const inWater =
      forceMode === 'water'
        ? true
        : forceMode === 'dry_ice'
          ? false
          : this.zone === 'broken_sea' || rp.y < -0.35;

    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.collider.setEnabled(false);
    this.respawnProgress = 0;

    if (inWater) {
      this.failureReason = 'frozen';
      this.fellInWater = true;
      this.fallenPos = [pos[0], Math.max(0.35, pos[1]), pos[2]];
      this.fallenVel = [
        vel.x * 0.4 + (dx / len) * 3.4,
        4.4,
        vel.z * 0.4 + (dz / len) * 3.4,
      ];

      emit({
        type: 'raft_shatter',
        position: [...pos],
        intensity: 1.25,
        callout: customCallout ?? '💥 整块冰在水里撞碎啦！即将回检查点复活...',
      });
      emit({
        type: 'water_plunge',
        position: [...pos],
        intensity: 1.3,
      });
    } else {
      const proj = this.level.spline.project(pos[0], pos[2]);
      this.dryIceFloorY = Math.max(0, proj.sample.y);
      this.failureReason = 'shattered_on_ice';
      this.fellInWater = false;
      this.fallenPos = [pos[0], Math.max(this.dryIceFloorY + 0.38, pos[1]), pos[2]];
      this.fallenVel = [
        vel.x * 0.45 + (dx / len) * 3.6,
        4.8,
        vel.z * 0.45 + (dz / len) * 3.6,
      ];

      emit({
        type: 'raft_shatter',
        position: [...pos],
        intensity: 1.25,
      });
      emit({
        type: 'shattered_on_ice',
        position: [...pos],
        intensity: 1.25,
        callout: customCallout ?? '🧊 整块冰在冰面碎光啦！即将回检查点复活...',
      });
    }
  }

  stepZonesAndBuoyancy(elapsedTime: number, tuning: TuningConfig, emit: EventEmitter): void {
    if (this.isShattered()) return;

    const pos = this.body.translation();
    const vel = this.body.linvel();

    const info = getZoneAtPosition(this.level, pos.x, pos.z, pos.y);
    this.zone = info.zone;
    this.sectionLabel = info.sectionLabel;
    this.progress = info.progress;

    const horizSpeed = Math.hypot(vel.x, vel.z);
    this.stats.peakSpeedKmh = Math.max(this.stats.peakSpeedKmh, Math.round(horizSpeed * 5.6));

    // Estimate true local elevation gradient for rollercoaster steep climbs & giant downhill mega-slides!
    const proj = this.level.spline.project(pos.x, pos.z);
    const sBack = this.level.spline.sampleAtS(Math.max(0, proj.s - 4.0));
    const sFwd = this.level.spline.sampleAtS(Math.min(this.level.spline.totalLength, proj.s + 4.0));
    const ds = Math.max(1.0, sFwd.s - sBack.s);
    const slopeDyDs = (sFwd.y - sBack.y) / ds;
    this.slopeDyDs = info.zone === 'broken_sea' ? 0 : slopeDyDs;

    // Clamped purely visual slope pitch (±14°) so steep rollercoasters look awesome while NEVER flipping!
    const targetPitch = info.zone === 'broken_sea' ? 0 : Math.max(-0.24, Math.min(0.24, Math.atan(slopeDyDs)));
    this.slopePitch += (targetPitch - this.slopePitch) * Math.min(1, FIXED_TIMESTEP * 6.5);

    if (pos.y < -2.6) {
      this.shatterOnHazard([pos.x, 0, pos.z], emit, '🌊 掉入深海！即将回检查点复活...', undefined, 'water');
      return;
    }

    const zoneCfg = ZONE_PHYSICS[info.zone];

    // Distinct Ice vs Water lateral slip / hydro-rudder physics!
    // In water (lateralGrip = 1.45), lateral drift perpendicular to aim is briskly stabilized (boat-like control).
    // On mirror ice (lateralGrip = 0.05), velocity keeps its momentum vector freely (true curling-stone drift!).
    if (horizSpeed > 0.25 && zoneCfg.lateralGrip > 0.01) {
      const rightX = Math.cos(this.aimAngle);
      const rightZ = -Math.sin(this.aimAngle);
      const lateralSpeed = vel.x * rightX + vel.z * rightZ;
      const counterImp = -lateralSpeed * zoneCfg.lateralGrip * FIXED_TIMESTEP * 4.5;
      this.body.applyImpulse({ x: rightX * counterImp, y: 0, z: rightZ * counterImp }, true);
    }

    const mass = this.body.mass();

    if (info.zone === 'broken_sea') {
      this.body.setLinearDamping(tuning.seaLinearDamping);
      this.body.setAngularDamping(zoneCfg.angularDamping);

      // True gravity-compensated hydro-buoyancy: floats raft center cleanly at +0.42m so its beveled underside
      // (+0.037m) rides flush ABOVE y=0 solid ice decks instead of sagging underwater into shore edges!
      const waveY = getWaterWaveHeight(pos.x, pos.z, elapsedTime) * 0.36;
      let targetCenterY = Math.max(0.4, waveY + 0.42);

      // Pre-shore smooth lift: approaching solid ice ahead or behind (including Donut Ring waterway exit!)
      // smoothly lifts raft flush above shore height while letting it bob freely in mid-water!
      const lookFwd = this.level.spline.sampleAtS(Math.min(this.level.spline.totalLength, proj.s + 7.5));
      const lookBack = this.level.spline.sampleAtS(Math.max(0, proj.s - 7.5));
      const fwdLat = Math.max(-lookFwd.halfWidth + 2.0, Math.min(lookFwd.halfWidth - 2.0, proj.lateralOffset));
      const backLat = Math.max(-lookBack.halfWidth + 2.0, Math.min(lookBack.halfWidth - 2.0, proj.lateralOffset));
      const fwdZone = getZoneAtPosition(
        this.level,
        lookFwd.x + lookFwd.nx * fwdLat,
        lookFwd.z + lookFwd.nz * fwdLat,
        pos.y
      ).zone;
      const backZone = getZoneAtPosition(
        this.level,
        lookBack.x + lookBack.nx * backLat,
        lookBack.z + lookBack.nz * backLat,
        pos.y
      ).zone;
      if (fwdZone !== 'broken_sea') {
        targetCenterY = Math.max(targetCenterY, lookFwd.y + 0.48);
      } else if (backZone !== 'broken_sea') {
        targetCenterY = Math.max(targetCenterY, lookBack.y + 0.48);
      }

      const depth = targetCenterY - pos.y;
      const springAccel = 22.0 + depth * 46.0 - vel.y * 9.0;
      if (springAccel > 0 && depth > -0.45) {
        const clampedAccel = Math.min(72.0, springAccel);
        this.body.applyImpulse({ x: 0, y: clampedAccel * mass * FIXED_TIMESTEP, z: 0 }, true);
      }

      if (!this.wasInSea) {
        this.wasInSea = true;
        emit({ type: 'water_plunge', position: [pos.x, 0.05, pos.z], intensity: 0.65 });
      }
    } else {
      this.wasInSea = false;
      this.body.setLinearDamping(info.zone === 'pure_ice' ? tuning.pureIceLinearDamping : zoneCfg.linearDamping);
      this.body.setAngularDamping(zoneCfg.angularDamping);

      // Smooth upward glide lift ONLY when actually emerging from below ice deck (water -> ice transition!),
      // NEVER firing while resting normally at y ~ 0.368m on solid ice (prevents micro-hop twitching!).
      const expectedCenterY = proj.sample.y + 0.4;
      if (pos.y < proj.sample.y + 0.28 && pos.y > expectedCenterY - 1.3) {
        const liftAccel = Math.min(60.0, 22.0 + (expectedCenterY - pos.y) * 42.0 - vel.y * 8.0);
        if (liftAccel > 0) {
          this.body.applyImpulse({ x: 0, y: liftAccel * mass * FIXED_TIMESTEP, z: 0 }, true);
        }
      }

      // Slope Dynamics: Uphill traction assist (both climbing forward AND reverse-thrusting uphill on moderate slopes!)
      // plus thrilling downhill gravity surge ONLY when coasting/accelerating downhill (never fights reverse braking!)
      const dirX = -Math.sin(this.aimAngle);
      const dirZ = -Math.cos(this.aimAngle);
      const aimAlongTrack = dirX * proj.sample.tx + dirZ * proj.sample.tz;
      const aimUphill = aimAlongTrack * slopeDyDs;
      const fwdDot = vel.x * proj.sample.tx + vel.z * proj.sample.tz;

      if (this.isFarting && aimUphill > 0.02) {
        // Uphill traction along whichever direction goes UP the slope (supports both climbing & reverse-pushing!)
        const upSign = slopeDyDs >= 0 ? 1 : -1;
        const tierBoost = 0.72 + this.smoothedThrustFactor * 0.62;
        const assist = (9.5 + Math.abs(slopeDyDs) * 52) * tierBoost * FIXED_TIMESTEP;
        this.body.applyImpulse(
          { x: proj.sample.tx * upSign * assist, y: 0, z: proj.sample.tz * upSign * assist },
          true
        );
      } else if (slopeDyDs > 0.045 && fwdDot > 0.5) {
        const assist = (6.0 + slopeDyDs * 26) * FIXED_TIMESTEP;
        this.body.applyImpulse({ x: proj.sample.tx * assist, y: 0, z: proj.sample.tz * assist }, true);
      } else if (slopeDyDs < -0.045) {
        // Exhilarating downhill gravity surge when coasting/speeding downhill (yields cleanly to reverse thrust!)
        const gravBoost = Math.min(18, -slopeDyDs * 52) * FIXED_TIMESTEP;
        this.body.applyImpulse({ x: proj.sample.tx * gravBoost, y: 0, z: proj.sample.tz * gravBoost }, true);
      }
    }
  }

  localToWorld(lx: number, lz: number): [number, number, number] {
    const pos = this.body.translation();
    const q = this.body.rotation();
    const siny = 2 * (q.w * q.y);
    const cosy = 1 - 2 * (q.y * q.y);
    const rx = lx * cosy + lz * siny;
    const rz = -lx * siny + lz * cosy;
    return [pos.x + rx, pos.y + 0.42, pos.z + rz];
  }

  buildRaftSnapshot(): RaftSimState {
    const p = this.body.translation();
    const q = this.body.rotation();
    const lv = this.body.linvel();
    const av = this.body.angvel();
    return {
      position: [p.x, p.y, p.z],
      quaternion: [q.x, q.y, q.z, q.w],
      linearVelocity: [lv.x, lv.y, lv.z],
      angularVelocity: [av.x, av.y, av.z],
      zone: this.zone,
      sectionLabel: this.sectionLabel,
      slopePitch: this.slopePitch,
      intact: this.intact,
      shattered: this.shattered,
      progress: this.progress,
      speed: Math.hypot(lv.x, lv.z),
    };
  }

  buildPlayerSnapshot(): PlayerSimState {
    const worldPos = this.isShattered()
      ? ([...this.fallenPos] as [number, number, number])
      : this.localToWorld(this.localOffset[0], this.localOffset[1]);

    return {
      id: 'player-1',
      animalId: this.animalId,
      localOffset: [this.localOffset[0], this.localOffset[1]],
      worldPos,
      worldVel: [...this.fallenVel],
      aimAngle: this.aimAngle,
      isFarting: this.isFarting,
      gasEnergy: this.gasEnergy,
      thrustLevel: this.thrustLevel,
      thrustTier: this.thrustTier,
      exhausted: this.exhausted,
      blastStretchTimer: this.blastStretchTimer,
      failureReason: this.failureReason,
      fellInWater: this.fellInWater,
      respawnProgress: this.respawnProgress,
      invulnTimer: this.invulnTimer,
    };
  }

  buildPoopsSnapshot(): PoopSimState[] {
    return this.poops.map((p) => ({
      ...p,
      position: [...p.position] as [number, number, number],
    }));
  }
}
