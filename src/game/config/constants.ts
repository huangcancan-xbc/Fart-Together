import { TerrainZoneType, TuningConfig } from '../../types/game';

export const FIXED_TIMESTEP = 1 / 60;
export const COUNTDOWN_SECONDS = 1.6;

// Monolithic Single Crystal Ice Block Dimensions (one solid block — shatter once -> respawn at checkpoint!)
export const RAFT_RADIUS = 2.15;
export const RAFT_HEIGHT = 0.62;

export const DEFAULT_TUNING: TuningConfig = {
  tapFartImpulse: 7.8,
  continuousFartAccel: 23.2,
  maxFartHoldSeconds: 2.55,
  gasRegenRate: 0.48,
  poopSpawnChance: 0.05,
  fractureForceThreshold: 112,
  pureIceLinearDamping: 0.048,
  seaLinearDamping: 0.88,
  cameraShakeScale: 1.0,
};

export const FART_LIMITS = {
  /** Gas cost consumed per instant single-tap toot. */
  tapGasCost: 0.14,
  /** Minimum remaining gas required to fire a tap toot. */
  minTapGasRequired: 0.1,
  /** Remaining gas threshold needed to exit exhausted cooldown after hitting 0%. */
  exhaustRecoverThreshold: 0.22,
  /** Interval (seconds) between continuous puff VFX emissions while holding fart. */
  jetPuffInterval: 0.075,
  blastStretchDuration: 0.24,
  /** Brief comedic animation duration after shattering/exploding before respawning at nearest checkpoint. */
  respawnAnimDuration: 1.25,
  /** Brief spawn invulnerability after reviving at a checkpoint. */
  respawnInvulnSeconds: 1.0,
} as const;

export interface ZonePhysicsSpec {
  linearDamping: number;
  angularDamping: number;
  friction: number;
  /** Higher lateralGrip pulls sideways drift smoothly toward velocity/aim; low = slippery ice skating! */
  lateralGrip: number;
  /** Slight multiplier on thrust feel in water vs slick ice. */
  thrustMultiplier: number;
  buoyancyStiffness?: number;
  buoyancyDamping?: number;
  collapseTime?: number;
  label: string;
  accentHex: string;
}

export const ZONE_PHYSICS: Record<TerrainZoneType, ZonePhysicsSpec> = {
  pure_ice: {
    linearDamping: 0.048,
    angularDamping: 0.34,
    friction: 0.012,
    lateralGrip: 0.05, // Very slippery curling-ice drift & long glide inertia!
    thrustMultiplier: 1.0,
    label: '镜面冰滑道',
    accentHex: '#38bdf8',
  },
  thin_ice: {
    linearDamping: 0.075,
    angularDamping: 0.4,
    friction: 0.025,
    lateralGrip: 0.1,
    thrustMultiplier: 1.0,
    collapseTime: 1.45,
    label: '脆脆薄冰桥',
    accentHex: '#f472b6',
  },
  broken_sea: {
    linearDamping: 0.92,
    angularDamping: 1.65,
    friction: 0.34,
    lateralGrip: 1.45, // Water resists sideways skating & brakes briskly like buoyant boat hydro-drag!
    thrustMultiplier: 1.15,
    buoyancyStiffness: 46,
    buoyancyDamping: 7.8,
    label: '糖果极地水域',
    accentHex: '#06b6d4',
  },
  ramp: {
    linearDamping: 0.055,
    angularDamping: 0.48,
    friction: 0.016,
    lateralGrip: 0.16,
    thrustMultiplier: 1.18,
    label: '极地云霄冰坡',
    accentHex: '#a855f7',
  },
  finish: {
    linearDamping: 1.85,
    angularDamping: 1.4,
    friction: 0.55,
    lateralGrip: 1.8,
    thrustMultiplier: 0.9,
    label: '水上终点港',
    accentHex: '#22c55e',
  },
};
