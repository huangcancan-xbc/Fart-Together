export type GameModeId = 'normal_solo' | 'normal_multi' | 'special_multi';

export type GamePhase = 'lobby' | 'countdown' | 'playing' | 'frozen_gameover' | 'victory';

export type AnimalId = 'penguin' | 'polar_bear' | 'seal' | 'rubber_duck';

export type TerrainZoneType = 'pure_ice' | 'broken_sea' | 'ramp' | 'finish';

export type FailureReason = 'frozen' | 'exploded' | 'shattered_on_ice' | null;

export type MatchOutcome = 'victory' | 'frozen' | 'exploded' | 'shattered_on_ice';

export interface PlayerInput {
  /** Normalized steering / aim vector in XZ plane (-1..1). */
  moveX: number;
  moveZ: number;
  /** World-space yaw angle (0 = facing -Z forward). */
  aimAngle: number;
  /** True while holding fart trigger (Space / Left-Mouse / Touch button) for continuous propulsion. */
  farting: boolean;
  /** Rising-edge trigger on initial press for immediate responsive single-tap toot! */
  tapTriggered: boolean;
}

export interface PlayerSimState {
  id: string;
  animalId: AnimalId;
  /** Offset relative to raft center in raft local XZ coordinates. */
  localOffset: [number, number];
  /** World position of the animal's feet. */
  worldPos: [number, number, number];
  /** World velocity when tumbling/plunging on shatter or bomb blast. */
  worldVel: [number, number, number];
  aimAngle: number;
  /** True while actively expelling continuous fart thrust. */
  isFarting: boolean;
  /** 1..0 remaining gas energy tank; regenerates over time; MUST have gas (>0) to thrust! */
  gasEnergy: number;
  /** Dynamic thrust intensity 0..1 smoothly ramping across 3 tiers (Micro -> Cruise -> Turbo)! */
  thrustLevel: number;
  /** Active smooth propulsion tier: 0 = idle, 1 = micro nudge, 2 = cruise jet, 3 = turbo climb/brake! */
  thrustTier: 0 | 1 | 2 | 3;
  /** True during brief mandatory recovery after draining gasEnergy completely to 0. */
  exhausted: boolean;
  /** Brief elastic stretch timer immediately after firing a tap toot. */
  blastStretchTimer: number;
  /** Exact shatter cause during brief pre-respawn animation. */
  failureReason: FailureReason;
  /** True ONLY when the player actually fell into freezing ocean water. */
  fellInWater: boolean;
  /** 0..1 shatter/respawn sequence progress (auto-respawns at nearest checkpoint when reaching 1). */
  respawnProgress: number;
  /** Brief post-respawn invulnerability timer (seconds). */
  invulnTimer: number;
}

export interface RaftSimState {
  position: [number, number, number];
  quaternion: [number, number, number, number];
  linearVelocity: [number, number, number];
  angularVelocity: [number, number, number];
  zone: TerrainZoneType;
  sectionLabel: string;
  /** Gentle visual slope angle (rad) for smooth non-flipping uphill & downhill rendering. */
  slopePitch: number;
  /** Single monolithic crystal ice block: true = intact, false = shattered (one-hit shatter!). */
  intact: boolean;
  /** True once the monolithic ice block has shattered or exploded. */
  shattered: boolean;
  /** Normalized 0..1 course progress toward finish line. */
  progress: number;
  /** Horizontal speed magnitude in m/s. */
  speed: number;
}

export interface PoopSimState {
  id: string;
  position: [number, number, number];
  rotationY: number;
  scale: number;
  age: number;
}

export type DynamicObstacleKind =
  | 'small_ice'
  | 'rubber_duck'
  | 'mine'
  | 'sweeper'
  | 'pendulum'
  | 'orca'
  | 'walrus'
  | 'spike_strip'
  | 'beluga'
  | 'harp_seal'
  | 'ringed_seal'
  | 'penguin_walker'
  | 'checkpoint';

export interface DynamicObstacleState {
  id: string;
  kind: DynamicObstacleKind;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  /** Kind-specific animation/state value (walrus squish, orca airborne, walker stride, cp unlocked). */
  stateValue: number;
  collapsed?: boolean;
  exploded?: boolean;
  activated?: boolean;
}

export interface GameSnapshot {
  modeId: GameModeId;
  phase: GamePhase;
  tick: number;
  elapsedTime: number;
  countdown: number;
  raft: RaftSimState;
  player: PlayerSimState;
  obstacles: DynamicObstacleState[];
  poops: PoopSimState[];
  /** Currently active checkpoint index (0 = Start Pond, 1..N = course checkpoints). */
  activeCheckpointIndex: number;
  /** Total number of mid-course checkpoints (excluding Start Pond). */
  checkpointCount: number;
  /** Normalized 0..1 progress positions of mid-course checkpoints for HUD markers. */
  checkpointProgresses: number[];
  stats: RunLiveStats;
}

export interface RunLiveStats {
  fartCount: number;
  poopCount: number;
  walrusComboBest: number;
  respawnCount: number;
  peakSpeedKmh: number;
}

export type GameEventType =
  | 'fart_tap'
  | 'fart_jet_puff'
  | 'fart_exhausted'
  | 'poop_spawn'
  | 'raft_shatter'
  | 'shattered_on_ice'
  | 'mine_explosion'
  | 'walrus_bounce'
  | 'duck_bounce'
  | 'penguin_bump'
  | 'spike_hit'
  | 'wildlife_hit'
  | 'orca_leap'
  | 'checkpoint_reached'
  | 'respawned'
  | 'water_plunge'
  | 'frozen_ice_encase'
  | 'victory';

export interface GameEvent {
  id: string;
  type: GameEventType;
  time: number;
  position: [number, number, number];
  aimAngle?: number;
  intensity?: number;
  color?: string;
  callout?: string;
  comboCount?: number;
}

export interface MatchSummary {
  modeId: GameModeId;
  animalId: AnimalId;
  outcome: MatchOutcome;
  rating: 'S' | 'A' | 'B' | 'C' | 'F';
  elapsedTime: number;
  progressPercent: number;
  activeCheckpointIndex: number;
  checkpointCount: number;
  stats: RunLiveStats;
  titleBadge: string;
  flavorText: string;
}

export interface TuningConfig {
  tapFartImpulse: number;
  continuousFartAccel: number;
  maxFartHoldSeconds: number;
  gasRegenRate: number;
  poopSpawnChance: number;
  fractureForceThreshold: number;
  pureIceLinearDamping: number;
  seaLinearDamping: number;
  cameraShakeScale: number;
}
