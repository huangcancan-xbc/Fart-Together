import RAPIER from '@dimforge/rapier3d-compat';
import { DynamicObstacleState, GameEvent } from '../../types/game';
import { FIXED_TIMESTEP } from '../config/constants';
import { buildCoursePerimeterFrames, sampleWallFrame } from '../level/CoursePerimeter';
import { CheckpointSpec, LevelDefinition, PolarWildlifeKind } from '../level/LevelTypes';
import { getWaterWaveHeight } from '../level/WaterMath';

export type HazardCategory =
  | 'iceberg'
  | 'mine'
  | 'sweeper'
  | 'pendulum'
  | 'orca'
  | 'walrus'
  | 'rubber_duck'
  | 'small_ice'
  | 'spike_strip'
  | 'beluga'
  | 'harp_seal'
  | 'ringed_seal'
  | 'penguin_walker';

export interface HazardColliderMeta {
  kind: HazardCategory;
  id: string;
  position: () => [number, number, number];
}

interface SmallIceRuntime {
  id: string;
  body: RAPIER.RigidBody;
  radius: number;
}

interface DuckFloatRuntime {
  id: string;
  body: RAPIER.RigidBody;
  homePos: [number, number, number];
  scale: number;
  phase: number;
}

interface WalrusRuntime {
  id: string;
  body: RAPIER.RigidBody;
  squishTimer: number;
  bounceCooldown: number;
}

interface OrcaRuntime {
  id: string;
  body: RAPIER.RigidBody;
  startPos: [number, number, number];
  endPos: [number, number, number];
  arcHeight: number;
  period: number;
  phaseOffset: number;
  wasAirborne: boolean;
  /** 0 = deep underwater, 1 = ocean breach takeoff at startPos, 2 = airborne over road, 3 = ocean plunge at endPos. */
  phaseState: 0 | 1 | 2 | 3;
}

interface MineRuntime {
  id: string;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  basePos: [number, number, number];
  phase: number;
  exploded: boolean;
}

interface SweeperRuntime {
  id: string;
  body: RAPIER.RigidBody;
  basePos: [number, number, number];
  speed: number;
}

interface PendulumRuntime {
  id: string;
  body: RAPIER.RigidBody;
  pivot: [number, number, number];
  armLength: number;
  speed: number;
  yaw: number;
}

interface SpikeStripRuntime {
  id: string;
  position: [number, number, number];
  rotationY: number;
}

interface WildlifeRuntime {
  id: string;
  kind: PolarWildlifeKind;
  body: RAPIER.RigidBody;
  startPos: [number, number, number];
  endPos: [number, number, number];
  speed: number;
  phaseOffset: number;
  stridePhase: number;
}

interface CheckpointRuntime {
  spec: CheckpointSpec;
  activated: boolean;
}

export type EventEmitter = (ev: Omit<GameEvent, 'id' | 'time'>) => void;

function quatFromYawPitch(yaw: number, pitch: number): { x: number; y: number; z: number; w: number } {
  const cy = Math.cos(yaw * 0.5);
  const sy = Math.sin(yaw * 0.5);
  const cp = Math.cos(pitch * 0.5);
  const sp = Math.sin(pitch * 0.5);
  return {
    x: cy * sp,
    y: sy * cp,
    z: -sy * sp,
    w: cy * cp,
  };
}

export class ObstaclePhysics {
  readonly colliderMap = new Map<number, HazardColliderMeta>();

  private smallIce: SmallIceRuntime[] = [];
  private ducks: DuckFloatRuntime[] = [];
  private walruses: WalrusRuntime[] = [];
  private orcas: OrcaRuntime[] = [];
  private mines: MineRuntime[] = [];
  private sweepers: SweeperRuntime[] = [];
  private pendulums: PendulumRuntime[] = [];
  private spikeStrips: SpikeStripRuntime[] = [];
  private wildlife: WildlifeRuntime[] = [];
  private checkpoints: CheckpointRuntime[] = [];
  private level: LevelDefinition;

  constructor(world: RAPIER.World, level: LevelDefinition) {
    this.level = level;
    this.buildSplineTerrain(world);
    this.buildDynamicObstacles(world);
  }

  private addSubmergedBeachApron(
    world: RAPIER.World,
    shoreX: number,
    shoreY: number,
    shoreZ: number,
    dirToWaterX: number,
    dirToWaterZ: number,
    halfWidth: number
  ): void {
    // Ultra-shallow ~3.0° submerged beach ramp whose high edge terminates EXACTLY flush at shoreY - 0.008 (zero lip!)
    const apronLen = 10.6;
    const dropDepth = 0.56;
    const fwdX = -dirToWaterX;
    const fwdZ = -dirToWaterZ;
    const yaw = Math.atan2(-fwdX, -fwdZ);
    const pitch = Math.atan2(dropDepth, apronLen);

    const cx = shoreX + dirToWaterX * (apronLen * 0.5);
    const cy = shoreY - dropDepth * 0.5 - 0.368;
    const cz = shoreZ + dirToWaterZ * (apronLen * 0.5);

    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(cx, cy, cz)
        .setRotation(quatFromYawPitch(yaw, pitch))
    );
    world.createCollider(
      RAPIER.ColliderDesc.roundCuboid(halfWidth + 1.2, 0.24, apronLen * 0.5, 0.12)
        .setFriction(0.01)
        .setRestitution(0.04),
      body
    );
  }

  private buildSplineTerrain(world: RAPIER.World): void {
    const samples = this.level.spline.samples;
    const island = this.level.ringIsland;

    const segFlags: Array<{ hasSolidFloor: boolean; isRingSpan: boolean }> = [];
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      const midS = (a.s + b.s) * 0.5;
      const isRingSpan = midS >= island.startS + 6 && midS <= island.endS - 6;
      const hasSolidFloor = a.zone !== 'broken_sea' || b.zone === 'ramp';
      segFlags.push({ hasSolidFloor, isRingSpan });
    }

    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const horizLen = Math.hypot(dx, dz) || 1;
      const segLen = Math.hypot(horizLen, dy);
      const yaw = Math.atan2(-dx, -dz);
      const pitch = Math.atan2(dy, horizLen);
      const hw = (a.halfWidth + b.halfWidth) * 0.5;

      const { hasSolidFloor, isRingSpan } = segFlags[i];
      const touchesWater =
        (i > 0 && !segFlags[i - 1].hasSolidFloor) ||
        (i + 1 < segFlags.length && !segFlags[i + 1].hasSolidFloor);
      // Higher 20-step spline resolution + C1 Hermite slopes need only compact 0.36m overlap -> zero concave ramp lips!
      const zOverlap = touchesWater ? 0.1 : 0.36;

      if (hasSolidFloor) {
        if (isRingSpan) {
          const leftCenterLat = -hw * 0.52;
          const nx = (a.nx + b.nx) * 0.5;
          const nz = (a.nz + b.nz) * 0.5;
          const body = world.createRigidBody(
            RAPIER.RigidBodyDesc.fixed()
              .setTranslation(mx + nx * leftCenterLat, my - 0.5, mz + nz * leftCenterLat)
              .setRotation(quatFromYawPitch(yaw, pitch))
          );
          world.createCollider(
            RAPIER.ColliderDesc.roundCuboid(hw * 0.52 + 0.75, 0.36, segLen * 0.5 + zOverlap, 0.14)
              .setFriction(0.018)
              .setRestitution(0.12),
            body
          );
        } else {
          const body = world.createRigidBody(
            RAPIER.RigidBodyDesc.fixed()
              .setTranslation(mx, my - 0.5, mz)
              .setRotation(quatFromYawPitch(yaw, pitch))
          );
          world.createCollider(
            RAPIER.ColliderDesc.roundCuboid(hw + 1.0, 0.36, segLen * 0.5 + zOverlap, 0.14)
              .setFriction(a.zone === 'ramp' ? 0.014 : 0.018)
              .setRestitution(0.12),
            body
          );
        }
      }

      if (i > 0) {
        const prev = segFlags[i - 1];
        if (!prev.hasSolidFloor && hasSolidFloor) {
          this.addSubmergedBeachApron(world, a.x, a.y, a.z, -a.tx, -a.tz, a.halfWidth);
        }
        if (prev.hasSolidFloor && !hasSolidFloor) {
          this.addSubmergedBeachApron(world, a.x, a.y, a.z, a.tx, a.tz, a.halfWidth);
        }
        if (prev.isRingSpan && !isRingSpan && hasSolidFloor) {
          const rLat = a.halfWidth * 0.52;
          this.addSubmergedBeachApron(
            world,
            a.x + a.nx * rLat,
            a.y,
            a.z + a.nz * rLat,
            -a.tx,
            -a.tz,
            a.halfWidth * 0.52
          );
        }
        if (!prev.isRingSpan && isRingSpan && hasSolidFloor) {
          const rLat = a.halfWidth * 0.52;
          this.addSubmergedBeachApron(
            world,
            a.x + a.nx * rLat,
            a.y,
            a.z + a.nz * rLat,
            a.tx,
            a.tz,
            a.halfWidth * 0.52
          );
        }
      }
    }

    // Unified continuous perimeter wall colliders matching the EXACT visual bank + circular pond arc (zero gaps/snags!)
    const perimeter = buildCoursePerimeterFrames(this.level);
    const wallStride = 2;
    for (let i = 0; i < perimeter.length - 1; i += wallStride) {
      const a = perimeter[i];
      const b = perimeter[Math.min(perimeter.length - 1, i + wallStride)];
      const ax = a.x + a.outX * 0.85;
      const az = a.z + a.outZ * 0.85;
      const bx = b.x + b.outX * 0.85;
      const bz = b.z + b.outZ * 0.85;
      const wmx = (ax + bx) * 0.5;
      const wmy = (a.y + b.y) * 0.5;
      const wmz = (az + bz) * 0.5;
      const wdx = bx - ax;
      const wdz = bz - az;
      const wLen = Math.hypot(wdx, wdz) || 1;
      const wYaw = Math.atan2(-wdx, -wdz);

      const wallBody = world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(wmx, wmy + 2.0, wmz)
          .setRotation(quatFromYawPitch(wYaw, 0))
      );
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.85, 3.8, wLen * 0.5 + 0.35)
          .setFriction(0.015)
          .setRestitution(0.48),
        wallBody
      );
    }

    // Central Donut Ring Island circular bumper collider
    const islandBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(island.center[0], island.height * 0.5, island.center[2])
    );
    world.createCollider(
      RAPIER.ColliderDesc.cylinder(island.height * 0.6, island.radius)
        .setFriction(0.02)
        .setRestitution(0.5),
      islandBody
    );

    // Far finish cap behind Finish Harbor
    const sLast = samples[samples.length - 1];
    const endYaw = Math.atan2(-sLast.tx, -sLast.tz);
    const endWall = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(sLast.x + sLast.tx * 4.5, sLast.y + 2.2, sLast.z + sLast.tz * 4.5)
        .setRotation(quatFromYawPitch(endYaw, 0))
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(sLast.halfWidth + 2, 3.6, 1.0).setRestitution(0.45), endWall);
  }

  private buildDynamicObstacles(world: RAPIER.World): void {
    // 1. Sculpted Polar Crystal Icebergs
    for (const berg of this.level.icebergs) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(
          berg.position[0],
          berg.position[1] + berg.height * 0.34,
          berg.position[2]
        )
      );
      const col = world.createCollider(
        RAPIER.ColliderDesc.cylinder(berg.height * 0.5, berg.radius * 0.82)
          .setRestitution(0.64)
          .setFriction(0.04),
        body
      );
      this.colliderMap.set(col.handle, {
        kind: 'iceberg',
        id: berg.id,
        position: () => [berg.position[0], berg.position[1] + 0.6, berg.position[2]],
      });
    }

    // 3. Pushable mini ice floes
    for (const floe of this.level.smallIce) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(floe.position[0], floe.position[1], floe.position[2])
          .setLinearDamping(1.3)
          .setAngularDamping(1.1)
          .enabledRotations(false, true, false)
      );
      const col = world.createCollider(
        RAPIER.ColliderDesc.roundCylinder(0.16, floe.radius, 0.08)
          .setDensity(0.42)
          .setRestitution(0.55)
          .setFriction(0.08),
        body
      );
      this.smallIce.push({ id: floe.id, body, radius: floe.radius });
      this.colliderMap.set(col.handle, {
        kind: 'small_ice',
        id: floe.id,
        position: () => {
          const p = body.translation();
          return [p.x, p.y, p.z];
        },
      });
    }

    // 4. Enterable Sleeping Fat Walrus Herds (trimmed cozy hitbox so raft slides cleanly inside the herd!)
    for (const w of this.level.walruses) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(w.position[0], w.position[1], w.position[2])
      );
      const col = world.createCollider(
        RAPIER.ColliderDesc.ball(w.radius * 0.86).setRestitution(1.16).setFriction(0.06),
        body
      );
      this.walruses.push({ id: w.id, body, squishTimer: 0, bounceCooldown: 0 });
      this.colliderMap.set(col.handle, {
        kind: 'walrus',
        id: w.id,
        position: () => [w.position[0], w.position[1], w.position[2]],
      });
    }

    // 5. Strictly Outer-Sea-to-Outer-Sea Parabolic Arc-Leaping Orcas
    for (const o of this.level.orcas) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(o.startPos[0], -5.2, o.startPos[2])
      );
      const col = world.createCollider(
        RAPIER.ColliderDesc.capsule(1.38, o.radius * 0.48)
          .setTranslation(0, -0.58, 0)
          .setRestitution(0.95),
        body
      );
      this.orcas.push({
        id: o.id,
        body,
        startPos: [...o.startPos],
        endPos: [...o.endPos],
        arcHeight: o.arcHeight,
        period: o.period,
        phaseOffset: o.phaseOffset,
        wasAirborne: false,
        phaseState: 0,
      });
      this.colliderMap.set(col.handle, {
        kind: 'orca',
        id: o.id,
        position: () => {
          const p = body.translation();
          return [p.x, p.y, p.z];
        },
      });
    }

    // 6. Explosive Water Bombs
    for (const m of this.level.mines) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(m.position[0], m.position[1], m.position[2])
      );
      const col = world.createCollider(
        RAPIER.ColliderDesc.ball(m.radius * 0.94).setRestitution(0.9).setFriction(0.05),
        body
      );
      this.mines.push({ id: m.id, body, collider: col, basePos: [...m.position], phase: m.phase, exploded: false });
      this.colliderMap.set(col.handle, {
        kind: 'mine',
        id: m.id,
        position: () => {
          const p = body.translation();
          return [p.x, p.y, p.z];
        },
      });
    }

    // 7. Rotating Candy Waterwheel Sweepers
    for (const sw of this.level.sweepers) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(sw.position[0], sw.position[1], sw.position[2])
      );
      const c1 = world.createCollider(
        RAPIER.ColliderDesc.cuboid(sw.armLength, 0.5, 0.52).setRestitution(0.92),
        body
      );
      const c2 = world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.52, 0.5, sw.armLength).setRestitution(0.92),
        body
      );
      this.sweepers.push({ id: sw.id, body, basePos: [...sw.position], speed: sw.speed });
      const meta: HazardColliderMeta = {
        kind: 'sweeper',
        id: sw.id,
        position: () => {
          const p = body.translation();
          return [p.x, p.y, p.z];
        },
      };
      this.colliderMap.set(c1.handle, meta);
      this.colliderMap.set(c2.handle, meta);
    }

    // 8. Low Fast Spiked Roller Pendulums
    for (const pd of this.level.pendulums) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
          pd.pivot[0],
          pd.pivot[1] - pd.armLength,
          pd.pivot[2]
        )
      );
      const col = world.createCollider(
        RAPIER.ColliderDesc.cuboid(2.05, 0.92, 0.92).setRestitution(0.98),
        body
      );
      this.pendulums.push({
        id: pd.id,
        body,
        pivot: [...pd.pivot],
        armLength: pd.armLength,
        speed: pd.speed,
        yaw: pd.yaw,
      });
      this.colliderMap.set(col.handle, {
        kind: 'pendulum',
        id: pd.id,
        position: () => {
          const p = body.translation();
          return [p.x, p.y, p.z];
        },
      });
    }

    // 9. Spline-Curved Inner-Wall Spike Bumpers (segmented into short curve-hugging sub-colliders with yaw + pitch!)
    for (const sp of this.level.spikeStrips) {
      const spanLen = Math.max(2.5, sp.endS - sp.startS);
      const subCount = Math.max(2, Math.ceil(spanLen / 3.0));
      this.spikeStrips.push({ id: sp.id, position: [...sp.position], rotationY: sp.rotationY });

      for (let seg = 0; seg < subCount; seg++) {
        const s0 = sp.startS + (spanLen * seg) / subCount;
        const s1 = sp.startS + (spanLen * (seg + 1)) / subCount;
        const f0 = sampleWallFrame(this.level.spline, s0, sp.side);
        const f1 = sampleWallFrame(this.level.spline, s1, sp.side);
        const avgHw = (f0.halfWidth + f1.halfWidth) * 0.5;
        const isNarrow = avgHw <= 4.6;
        // Match coaxial candy-fused rail thorns: compact inward reach so hitboxes align seamlessly with thorns!
        const inset = isNarrow ? 0.18 : 0.34;
        const halfThick = isNarrow ? 0.36 : 0.44;

        const ax = f0.x + f0.inX * inset;
        const az = f0.z + f0.inZ * inset;
        const bx = f1.x + f1.inX * inset;
        const bz = f1.z + f1.inZ * inset;

        const cx = (ax + bx) * 0.5;
        const cy = (f0.y + f1.y) * 0.5 + 0.54;
        const cz = (az + bz) * 0.5;
        const dx = bx - ax;
        const dy = f1.y - f0.y;
        const dz = bz - az;
        const horizLen = Math.hypot(dx, dz) || 1;
        const segLen = Math.hypot(horizLen, dy);
        const yaw = Math.atan2(-dx, -dz);
        const pitch = Math.atan2(dy, horizLen);

        const body = world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed()
            .setTranslation(cx, cy, cz)
            .setRotation(quatFromYawPitch(yaw, pitch))
        );
        const col = world.createCollider(
          RAPIER.ColliderDesc.cuboid(halfThick, 0.58, segLen * 0.5 + 0.12)
            .setRestitution(0.84)
            .setFriction(0.05),
          body
        );
        this.colliderMap.set(col.handle, {
          kind: 'spike_strip',
          id: sp.id,
          position: () => [cx, cy, cz],
        });
      }
    }

    // 10. Polar Wildlife (Beluga, Harp Seal, Ringed Seal, & HARMLESS Penguin Walkers!)
    for (const wl of this.level.wildlife) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(wl.startPos[0], wl.startPos[1], wl.startPos[2])
      );
      const col = world.createCollider(
        RAPIER.ColliderDesc.ball(wl.radius * 0.9).setRestitution(0.85),
        body
      );
      this.wildlife.push({
        id: wl.id,
        kind: wl.kind,
        body,
        startPos: [...wl.startPos],
        endPos: [...wl.endPos],
        speed: wl.speed,
        phaseOffset: wl.phaseOffset,
        stridePhase: 0,
      });
      this.colliderMap.set(col.handle, {
        kind: wl.kind,
        id: wl.id,
        position: () => {
          const p = body.translation();
          return [p.x, p.y, p.z];
        },
      });
    }

    // 11. Solid colliders for navigable water scenic props:
    // Giant Inflatable Rubber Ducks are HEAVY pushable dynamic buoyant bodies (budge slowly with weighty drag!)
    for (const prop of this.level.scenicProps) {
      if (prop.kind === 'giant_duck_float') {
        const duckRadius = 1.68 * prop.scale;
        const halfH = 0.95 * prop.scale;
        const centerYOffset = 0.72 * prop.scale;
        // Weighty inflatable mass (~1.8x-2.0x raft mass) + moderate water drag -> clearly pushable ~2-4m yet heavy!
        const targetMass = 9.5 * (0.75 + 0.25 * (prop.scale / 1.35));
        const body = world.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(prop.position[0], prop.position[1] + centerYOffset, prop.position[2])
            .setRotation(quatFromYawPitch(prop.rotationY, 0))
            .setLinearDamping(1.65)
            .setAngularDamping(1.8)
            .enabledRotations(false, true, false)
        );
        const col = world.createCollider(
          RAPIER.ColliderDesc.cylinder(halfH, duckRadius)
            .setMass(targetMass)
            .setRestitution(0.55)
            .setFriction(0.08),
          body
        );
        this.ducks.push({
          id: prop.id,
          body,
          homePos: [prop.position[0], prop.position[1], prop.position[2]],
          scale: prop.scale,
          phase: prop.rotationY * 3.0,
        });
        this.colliderMap.set(col.handle, {
          kind: 'rubber_duck',
          id: prop.id,
          position: () => {
            const p = body.translation();
            return [p.x, p.y, p.z];
          },
        });
      } else if (prop.kind === 'polar_pancake_floe') {
        const body = world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed().setTranslation(prop.position[0], prop.position[1] + 0.32, prop.position[2])
        );
        world.createCollider(
          RAPIER.ColliderDesc.cylinder(0.55, 1.48 * prop.scale).setRestitution(0.55).setFriction(0.04),
          body
        );
      } else if (prop.kind === 'polar_ice_crystals') {
        const body = world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed().setTranslation(prop.position[0], prop.position[1] + 0.9, prop.position[2])
        );
        world.createCollider(
          RAPIER.ColliderDesc.cylinder(1.2, 1.05 * prop.scale).setRestitution(0.5).setFriction(0.05),
          body
        );
      }
    }

    // 12. Sparse Checkpoints
    this.checkpoints = this.level.checkpoints.map((spec) => ({ spec, activated: false }));
  }

  tryBounceWalrus(id: string): boolean {
    const w = this.walruses.find((item) => item.id === id);
    if (!w || w.bounceCooldown > 0) return false;
    w.squishTimer = 0.58;
    w.bounceCooldown = 0.16;
    return true;
  }

  detonateMine(id: string): boolean {
    const m = this.mines.find((item) => item.id === id);
    if (!m || m.exploded) return false;
    m.exploded = true;
    m.collider.setEnabled(false);
    return true;
  }

  restoreDetonatedMines(): void {
    for (const m of this.mines) {
      if (m.exploded) {
        m.exploded = false;
        m.collider.setEnabled(true);
      }
    }
  }

  step(
    elapsedTime: number,
    raftS: number,
    emit: EventEmitter
  ): {
    reachedCheckpoint: CheckpointSpec | null;
  } {
    let reachedCheckpoint: CheckpointSpec | null = null;

    // 1. Strictly Outer-Sea-to-Outer-Sea Parabolic Arc-Leaping Orcas:
    //    Phase A: Vertical-ish surge from deep ocean strictly OUTSIDE startPos (never toward road!)
    //    Phase B: High-shouldered C1 parabolic vault cleanly OVER both candy rails & road (startPos -> endPos)
    //    Phase C: Clean dive into deep ocean strictly OUTSIDE endPos!
    for (const orca of this.orcas) {
      const cycle = ((elapsedTime + orca.phaseOffset) % orca.period) / orca.period;
      const dxSpan = orca.endPos[0] - orca.startPos[0];
      const dzSpan = orca.endPos[2] - orca.startPos[2];
      const horizSpan = Math.hypot(dxSpan, dzSpan) || 1;
      const dirX = dxSpan / horizSpan;
      const dirZ = dzSpan / horizSpan;
      const yaw = Math.atan2(-dxSpan, -dzSpan);

      let x = orca.startPos[0];
      let y = -5.2;
      let z = orca.startPos[2];
      let pitch = 0;
      let airborne = false;
      let phaseState: 0 | 1 | 2 | 3 = 0;

      if (cycle >= 0.36 && cycle <= 0.94) {
        const t = (cycle - 0.36) / 0.58;
        if (t < 0.12) {
          // Phase A: Underwater launch surge strictly outside startPos -> emerges RIGHT at startPos!
          const p = t / 0.12;
          const rem = 1 - p;
          x = orca.startPos[0] - dirX * rem * 2.2;
          z = orca.startPos[2] - dirZ * rem * 2.2;
          y = -0.32 - rem * rem * 3.8;
          pitch = 1.05;
          phaseState = p > 0.45 ? 1 : 0;
        } else if (t <= 0.88) {
          // Phase B: High-shouldered airborne parabolic vault strictly from startPos (u=0) to endPos (u=1)!
          const u = (t - 0.12) / 0.76;
          x = orca.startPos[0] + dxSpan * u;
          z = orca.startPos[2] + dzSpan * u;
          const sinU = Math.max(0.0005, Math.sin(u * Math.PI));
          y = -0.32 + Math.pow(sinU, 0.52) * orca.arcHeight;
          const dyDu = 0.52 * Math.pow(sinU, -0.48) * Math.cos(u * Math.PI) * Math.PI * orca.arcHeight;
          pitch = Math.max(-1.05, Math.min(1.05, Math.atan2(dyDu, horizSpan)));
          airborne = true;
          phaseState = u < 0.16 ? 1 : u > 0.84 ? 3 : 2;
        } else {
          // Phase C: Clean underwater plunge strictly past endPos into deep open ocean!
          const p = (t - 0.88) / 0.12;
          x = orca.endPos[0] + dirX * p * 2.2;
          z = orca.endPos[2] + dirZ * p * 2.2;
          y = -0.32 - p * p * 3.8;
          pitch = -1.05;
          phaseState = p < 0.65 ? 3 : 0;
        }
      }

      if (airborne && !orca.wasAirborne) {
        emit({ type: 'orca_leap', position: [orca.startPos[0], -0.22, orca.startPos[2]] });
      } else if (!airborne && orca.wasAirborne) {
        emit({ type: 'orca_leap', position: [orca.endPos[0], -0.22, orca.endPos[2]] });
      }
      orca.wasAirborne = airborne;
      orca.phaseState = phaseState;

      orca.body.setNextKinematicTranslation({ x, y, z });
      orca.body.setNextKinematicRotation(quatFromYawPitch(yaw, pitch));
    }

    // 2. Water Bombs, Sweepers & Spiked Roller Pendulums
    for (const m of this.mines) {
      if (m.exploded) continue;
      const waveY = getWaterWaveHeight(m.basePos[0], m.basePos[2], elapsedTime + m.phase);
      m.body.setNextKinematicTranslation({ x: m.basePos[0], y: m.basePos[1] + waveY, z: m.basePos[2] });
      const tilt = Math.sin(elapsedTime * 1.9 + m.phase) * 0.14;
      m.body.setNextKinematicRotation({
        x: Math.sin(tilt * 0.5),
        y: 0,
        z: Math.cos(tilt * 0.5) * 0.06,
        w: Math.cos(tilt * 0.5),
      });
    }

    for (const sw of this.sweepers) {
      const half = elapsedTime * sw.speed * 0.5;
      sw.body.setNextKinematicTranslation({ x: sw.basePos[0], y: sw.basePos[1], z: sw.basePos[2] });
      sw.body.setNextKinematicRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    }

    for (const pd of this.pendulums) {
      const swingAngle = Math.sin(elapsedTime * pd.speed) * 1.12;
      const rightX = Math.cos(pd.yaw);
      const rightZ = -Math.sin(pd.yaw);
      const swingDist = Math.sin(swingAngle) * pd.armLength;
      const hx = pd.pivot[0] + rightX * swingDist;
      const hy = pd.pivot[1] - Math.cos(swingAngle) * pd.armLength;
      const hz = pd.pivot[2] + rightZ * swingDist;
      pd.body.setNextKinematicTranslation({ x: hx, y: hy, z: hz });
      pd.body.setNextKinematicRotation(quatFromYawPitch(pd.yaw, 0));
    }

    // 3. Polar Wildlife Patrols
    for (const wl of this.wildlife) {
      const dx = wl.endPos[0] - wl.startPos[0];
      const dz = wl.endPos[2] - wl.startPos[2];
      const dist = Math.hypot(dx, dz) || 1;
      const omega = (wl.speed / dist) * Math.PI;
      const raw = elapsedTime * omega + wl.phaseOffset;
      const u = 0.5 - 0.5 * Math.cos(raw);
      const dirSign = Math.sin(raw) >= 0 ? 1 : -1;

      const x = wl.startPos[0] + dx * u;
      const z = wl.startPos[2] + dz * u;
      let y = wl.startPos[1] + (wl.endPos[1] - wl.startPos[1]) * u;
      if (wl.kind === 'beluga') {
        y += getWaterWaveHeight(x, z, elapsedTime) * 0.7 + Math.sin(elapsedTime * 2.4 + wl.phaseOffset) * 0.24;
      }

      const yaw = Math.atan2(-dx * dirSign, -dz * dirSign);
      wl.stridePhase = elapsedTime * (wl.kind === 'penguin_walker' ? 4.4 : 4.2) + wl.phaseOffset;
      wl.body.setNextKinematicTranslation({ x, y, z });
      wl.body.setNextKinematicRotation(quatFromYawPitch(yaw, 0));
    }

    for (const w of this.walruses) {
      if (w.squishTimer > 0) w.squishTimer = Math.max(0, w.squishTimer - FIXED_TIMESTEP);
      if (w.bounceCooldown > 0) w.bounceCooldown = Math.max(0, w.bounceCooldown - FIXED_TIMESTEP);
    }

    // 4. Pushable mini ice floes buoyancy
    for (const floe of this.smallIce) {
      const p = floe.body.translation();
      const waveY = getWaterWaveHeight(p.x, p.z, elapsedTime);
      const submergence = waveY - p.y;
      if (submergence > -0.15) {
        const vel = floe.body.linvel();
        const fY = Math.max(0, (submergence + 0.2) * 32 - vel.y * 4.5);
        floe.body.applyImpulse({ x: 0, y: fY * FIXED_TIMESTEP, z: 0 }, true);
      }
    }

    // 5b. Heavy Pushable Giant Inflatable Rubber Ducks: buoyant wave bobbing + gentle home-lagoon leash
    for (const duck of this.ducks) {
      const p = duck.body.translation();
      const vel = duck.body.linvel();
      const mass = duck.body.mass();
      const waveY = Math.sin(elapsedTime * 2.0 + duck.phase) * 0.09 + getWaterWaveHeight(p.x, p.z, elapsedTime) * 0.28;
      const targetY = duck.homePos[1] + 0.72 * duck.scale + waveY;
      const dy = targetY - p.y;
      // Gravity-compensated buoyant spring keeps the heavy duck floating smoothly on the waterline!
      const ay = Math.max(-18, Math.min(48, 22.0 + dy * 42.0 - vel.y * 10.0));
      let fx = 0;
      let fz = 0;
      // Gentle lagoon leash only if pushed far (> 11m) from its open water spot so ducks move freely yet stay in water
      const driftX = duck.homePos[0] - p.x;
      const driftZ = duck.homePos[2] - p.z;
      const driftDist = Math.hypot(driftX, driftZ);
      if (driftDist > 11.0) {
        const pull = (driftDist - 11.0) * 0.65;
        fx = (driftX / driftDist) * pull;
        fz = (driftZ / driftDist) * pull;
      }
      duck.body.applyImpulse(
        { x: fx * mass * FIXED_TIMESTEP, y: ay * mass * FIXED_TIMESTEP, z: fz * mass * FIXED_TIMESTEP },
        true
      );
    }

    // 6. Sparse Checkpoint activation when raft crosses checkpoint station!
    for (const cp of this.checkpoints) {
      if (cp.activated) continue;
      if (raftS >= cp.spec.s - 2.0) {
        cp.activated = true;
        reachedCheckpoint = cp.spec;
      }
    }

    return { reachedCheckpoint };
  }

  buildSnapshot(): DynamicObstacleState[] {
    return [
      ...this.smallIce.map((s) => {
        const p = s.body.translation();
        const q = s.body.rotation();
        return {
          id: s.id,
          kind: 'small_ice' as const,
          position: [p.x, p.y, p.z] as [number, number, number],
          quaternion: [q.x, q.y, q.z, q.w] as [number, number, number, number],
          stateValue: s.radius,
        };
      }),
      ...this.ducks.map((d) => {
        const p = d.body.translation();
        const q = d.body.rotation();
        return {
          id: d.id,
          kind: 'rubber_duck' as const,
          position: [p.x, p.y - 0.72 * d.scale, p.z] as [number, number, number],
          quaternion: [q.x, q.y, q.z, q.w] as [number, number, number, number],
          stateValue: d.scale,
        };
      }),
      ...this.walruses.map((w) => {
        const p = w.body.translation();
        return {
          id: w.id,
          kind: 'walrus' as const,
          position: [p.x, p.y, p.z] as [number, number, number],
          quaternion: [0, 0, 0, 1] as [number, number, number, number],
          stateValue: w.squishTimer / 0.58,
        };
      }),
      ...this.orcas.map((o) => {
        const p = o.body.translation();
        const q = o.body.rotation();
        return {
          id: o.id,
          kind: 'orca' as const,
          position: [p.x, p.y, p.z] as [number, number, number],
          quaternion: [q.x, q.y, q.z, q.w] as [number, number, number, number],
          stateValue: o.phaseState,
        };
      }),
      ...this.mines.map((m) => {
        const p = m.body.translation();
        const q = m.body.rotation();
        return {
          id: m.id,
          kind: 'mine' as const,
          position: [p.x, p.y, p.z] as [number, number, number],
          quaternion: [q.x, q.y, q.z, q.w] as [number, number, number, number],
          stateValue: 0,
          exploded: m.exploded,
        };
      }),
      ...this.sweepers.map((sw) => {
        const p = sw.body.translation();
        const q = sw.body.rotation();
        return {
          id: sw.id,
          kind: 'sweeper' as const,
          position: [p.x, p.y, p.z] as [number, number, number],
          quaternion: [q.x, q.y, q.z, q.w] as [number, number, number, number],
          stateValue: 0,
        };
      }),
      ...this.pendulums.map((pd) => {
        const p = pd.body.translation();
        const q = pd.body.rotation();
        return {
          id: pd.id,
          kind: 'pendulum' as const,
          position: [p.x, p.y, p.z] as [number, number, number],
          quaternion: [q.x, q.y, q.z, q.w] as [number, number, number, number],
          stateValue: 0,
        };
      }),
      ...this.spikeStrips.map((sp) => ({
        id: sp.id,
        kind: 'spike_strip' as const,
        position: [...sp.position] as [number, number, number],
        quaternion: [0, Math.sin(sp.rotationY * 0.5), 0, Math.cos(sp.rotationY * 0.5)] as [
          number,
          number,
          number,
          number,
        ],
        stateValue: 0,
      })),
      ...this.wildlife.map((wl) => {
        const p = wl.body.translation();
        const q = wl.body.rotation();
        return {
          id: wl.id,
          kind: wl.kind,
          position: [p.x, p.y, p.z] as [number, number, number],
          quaternion: [q.x, q.y, q.z, q.w] as [number, number, number, number],
          stateValue: wl.stridePhase,
        };
      }),
      ...this.checkpoints.map((cp) => ({
        id: cp.spec.id,
        kind: 'checkpoint' as const,
        position: [...cp.spec.position] as [number, number, number],
        quaternion: [0, Math.sin(cp.spec.yaw * 0.5), 0, Math.cos(cp.spec.yaw * 0.5)] as [
          number,
          number,
          number,
          number,
        ],
        stateValue: cp.activated ? 1 : 0,
        activated: cp.activated,
      })),
    ];
  }
}
