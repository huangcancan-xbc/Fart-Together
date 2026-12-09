import RAPIER from '@dimforge/rapier3d-compat';
import { DynamicObstacleState, GameEvent } from '../../types/game';
import { FIXED_TIMESTEP, ZONE_PHYSICS } from '../config/constants';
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

interface ThinIceRuntime {
  id: string;
  collider: RAPIER.Collider;
  basePos: [number, number, number];
  halfExtents: [number, number, number];
  rotationY: number;
  crackProgress: number;
  collapsed: boolean;
  respawnTimer: number;
}

interface SmallIceRuntime {
  id: string;
  body: RAPIER.RigidBody;
  radius: number;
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

  private thinIce: ThinIceRuntime[] = [];
  private smallIce: SmallIceRuntime[] = [];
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
    // 1. Thin ice glass stepping tiles
    for (const tile of this.level.thinIceTiles) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(tile.position[0], tile.position[1], tile.position[2])
          .setRotation(quatFromYawPitch(tile.rotationY, 0))
      );
      const col = world.createCollider(
        RAPIER.ColliderDesc.roundCuboid(
          Math.max(0.2, tile.halfExtents[0] - 0.12),
          Math.max(0.08, tile.halfExtents[1] - 0.12),
          Math.max(0.2, tile.halfExtents[2] - 0.12),
          0.12
        )
          .setFriction(0.02)
          .setRestitution(0.1),
        body
      );
      this.thinIce.push({
        id: tile.id,
        collider: col,
        basePos: [...tile.position],
        halfExtents: [...tile.halfExtents],
        rotationY: tile.rotationY,
        crackProgress: 0,
        collapsed: false,
        respawnTimer: 0,
      });
    }

    // 2. Sculpted Polar Crystal Icebergs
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

    // 5. Cross-Road Parabolic Arc-Leaping Orcas
    for (const o of this.level.orcas) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(o.startPos[0], -3.6, o.startPos[2])
      );
      const col = world.createCollider(
        RAPIER.ColliderDesc.capsule(1.1, o.radius * 0.45).setRestitution(0.95),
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
        // Trim inward protrusion on 6.5m narrow chutes so the 4.3m ice block always has generous safe clearance!
        const inset = isNarrow ? 0.44 : 0.68;
        const halfThick = isNarrow ? 0.40 : 0.56;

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

    // 11. Solid colliders for navigable water scenic props (Giant Inflatable Rubber Ducks + Pond Pancake Floes & Shore Crystals!)
    for (const prop of this.level.scenicProps) {
      if (prop.kind === 'giant_duck_float') {
        const duckRadius = 1.68 * prop.scale;
        const body = world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed().setTranslation(
            prop.position[0],
            prop.position[1] + 0.85 * prop.scale,
            prop.position[2]
          )
        );
        const col = world.createCollider(
          RAPIER.ColliderDesc.cylinder(1.15 * prop.scale, duckRadius).setRestitution(1.05).setFriction(0.05),
          body
        );
        this.colliderMap.set(col.handle, {
          kind: 'rubber_duck',
          id: prop.id,
          position: () => [prop.position[0], prop.position[1] + 0.65 * prop.scale, prop.position[2]],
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
    raftPos: [number, number, number],
    raftS: number,
    emit: EventEmitter
  ): {
    thinIceCollapsedUnderRaft: boolean;
    reachedCheckpoint: CheckpointSpec | null;
  } {
    let thinIceCollapsedUnderRaft = false;
    let reachedCheckpoint: CheckpointSpec | null = null;

    // 1. Cross-Road Parabolic Arc-Leaping Orcas
    for (const orca of this.orcas) {
      const cycle = ((elapsedTime + orca.phaseOffset) % orca.period) / orca.period;
      const dxSpan = orca.endPos[0] - orca.startPos[0];
      const dzSpan = orca.endPos[2] - orca.startPos[2];
      const yaw = Math.atan2(-dxSpan, -dzSpan);

      let x = orca.startPos[0];
      let y = -3.8;
      let z = orca.startPos[2];
      let pitch = 0;
      let airborne = false;

      if (cycle >= 0.44 && cycle <= 0.90) {
        const u = (cycle - 0.44) / 0.46;
        x = orca.startPos[0] + dxSpan * u;
        z = orca.startPos[2] + dzSpan * u;
        const baseY = orca.startPos[1] + (orca.endPos[1] - orca.startPos[1]) * u;
        const liftSpan = orca.arcHeight + 2.2;
        y = baseY - 2.2 + Math.sin(u * Math.PI) * liftSpan;

        const horizSpan = Math.hypot(dxSpan, dzSpan) || 1;
        const dyDu = Math.cos(u * Math.PI) * Math.PI * liftSpan;
        pitch = Math.atan2(dyDu, horizSpan);
        airborne = y > baseY - 0.1;
      }

      if (airborne && !orca.wasAirborne) {
        emit({ type: 'orca_leap', position: [x, Math.max(0.08, orca.startPos[1] + 0.1), z] });
      } else if (!airborne && orca.wasAirborne) {
        emit({ type: 'orca_leap', position: [orca.endPos[0], Math.max(0.08, orca.endPos[1] + 0.1), orca.endPos[2]] });
      }
      orca.wasAirborne = airborne;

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
      wl.stridePhase = elapsedTime * (wl.kind === 'penguin_walker' ? 7.5 : 4.2) + wl.phaseOffset;
      wl.body.setNextKinematicTranslation({ x, y, z });
      wl.body.setNextKinematicRotation(quatFromYawPitch(yaw, 0));
    }

    for (const w of this.walruses) {
      if (w.squishTimer > 0) w.squishTimer = Math.max(0, w.squishTimer - FIXED_TIMESTEP);
      if (w.bounceCooldown > 0) w.bounceCooldown = Math.max(0, w.bounceCooldown - FIXED_TIMESTEP);
    }

    // 4. Cracking thin-ice glass tiles
    const collapseTime = ZONE_PHYSICS.thin_ice.collapseTime ?? 1.45;
    for (const tile of this.thinIce) {
      if (tile.collapsed) {
        tile.respawnTimer -= FIXED_TIMESTEP;
        if (tile.respawnTimer <= 0) {
          tile.collapsed = false;
          tile.crackProgress = 0;
          tile.collider.setEnabled(true);
        }
        continue;
      }

      const distXZ = Math.hypot(raftPos[0] - tile.basePos[0], raftPos[2] - tile.basePos[2]);
      const touchR = Math.max(tile.halfExtents[0], tile.halfExtents[2]) + 1.15;
      const touching = distXZ <= touchR && Math.abs(raftPos[1] - tile.basePos[1]) < 1.35;

      if (touching) {
        const prev = tile.crackProgress;
        tile.crackProgress = Math.min(1, tile.crackProgress + FIXED_TIMESTEP / collapseTime);
        if (prev < 0.22 && tile.crackProgress >= 0.22) {
          emit({ type: 'thin_ice_crack', position: [...tile.basePos] });
        }
        if (tile.crackProgress >= 1) {
          tile.collapsed = true;
          tile.respawnTimer = 6.0;
          tile.collider.setEnabled(false);
          thinIceCollapsedUnderRaft = true;
          emit({
            type: 'thin_ice_collapse',
            position: [...tile.basePos],
            callout: '咔嚓！薄冰捷径塌陷啦！',
          });
        }
      } else {
        tile.crackProgress = Math.max(0, tile.crackProgress - FIXED_TIMESTEP * 0.28);
      }
    }

    // 5. Pushable mini ice floes buoyancy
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

    // 6. Sparse Checkpoint activation when raft crosses checkpoint station!
    for (const cp of this.checkpoints) {
      if (cp.activated) continue;
      if (raftS >= cp.spec.s - 2.0) {
        cp.activated = true;
        reachedCheckpoint = cp.spec;
      }
    }

    return { thinIceCollapsedUnderRaft, reachedCheckpoint };
  }

  buildSnapshot(): DynamicObstacleState[] {
    return [
      ...this.thinIce.map((t) => ({
        id: t.id,
        kind: 'thin_ice' as const,
        position: [...t.basePos] as [number, number, number],
        quaternion: [0, Math.sin(t.rotationY * 0.5), 0, Math.cos(t.rotationY * 0.5)] as [
          number,
          number,
          number,
          number,
        ],
        stateValue: t.crackProgress,
        collapsed: t.collapsed,
      })),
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
          stateValue: o.wasAirborne ? 1 : 0,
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
