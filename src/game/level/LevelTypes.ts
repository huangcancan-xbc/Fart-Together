import { TerrainZoneType } from '../../types/game';
import { CourseSpline } from './CourseSpline';

export interface StartPondSpec {
  center: [number, number, number];
  radius: number;
  /** Arc-length s where the circular pond narrows into the START gate channel. */
  exitS: number;
}

export interface CheckpointSpec {
  id: string;
  index: number;
  label: string;
  s: number;
  position: [number, number, number];
  yaw: number;
  spanWidth: number;
  progress: number;
}

export interface RingIslandSpec {
  id: string;
  center: [number, number, number];
  radius: number;
  height: number;
  startS: number;
  endS: number;
}

export interface IcebergSpec {
  id: string;
  position: [number, number, number];
  radius: number;
  height: number;
  tintHex: number;
  seed: number;
}

export interface SmallIceSpec {
  id: string;
  position: [number, number, number];
  radius: number;
}

export interface ThinIceTileSpec {
  id: string;
  position: [number, number, number];
  halfExtents: [number, number, number];
  rotationY: number;
}

export interface BuoyMineSpec {
  id: string;
  position: [number, number, number];
  radius: number;
  phase: number;
  colorHex: number;
}

export interface SweeperSpec {
  id: string;
  position: [number, number, number];
  armLength: number;
  speed: number;
}

export interface PendulumSpec {
  id: string;
  pivot: [number, number, number];
  armLength: number;
  speed: number;
  yaw: number;
  /** Exact full bank-to-bank span width at this spline station so gantry legs anchor cleanly on outer walls. */
  spanWidth: number;
}

export interface WalrusSpec {
  id: string;
  position: [number, number, number];
  radius: number;
  facingY: number;
  sleeping?: boolean;
  herdId?: string;
}

export interface OrcaSpec {
  id: string;
  startPos: [number, number, number];
  endPos: [number, number, number];
  arcHeight: number;
  period: number;
  phaseOffset: number;
  radius: number;
}

/**
 * Spline-curved magenta/purple inner-wall spike bumper barrier mounted flush along the track curb!
 * Extruded directly along [startS, endS] so it curves smoothly around bends & climbs slopes with zero clipping.
 */
export interface SpikeStripSpec {
  id: string;
  /** Starting arc-length station along the course spline. */
  startS: number;
  /** Ending arc-length station along the course spline. */
  endS: number;
  /** Track bank side: -1 = left wall, +1 = right wall. */
  side: -1 | 1;
  /** Representative midpoint position along the inner wall (for HUD/tests/diagnostics). */
  position: [number, number, number];
  halfExtents: [number, number, number];
  rotationY: number;
  /** Inward direction spikes protrude from the wall into the track (+1 right for left wall, -1 left for right wall). */
  facingSign: -1 | 1;
  onWater?: boolean;
}

export type PolarWildlifeKind = 'beluga' | 'harp_seal' | 'ringed_seal' | 'penguin_walker';

export interface PolarWildlifeSpec {
  id: string;
  kind: PolarWildlifeKind;
  startPos: [number, number, number];
  endPos: [number, number, number];
  speed: number;
  phaseOffset: number;
  radius: number;
}

export interface ArchSpec {
  label: string;
  position: [number, number, number];
  yaw: number;
  spanWidth: number;
  stripeColor: string;
  topHex: string;
  botHex: string;
  textHex: string;
}

export interface ScenicPropSpec {
  id: string;
  kind:
    | 'giant_popsicle'
    | 'gummy_fruit_cube'
    | 'polar_igloo'
    | 'candy_lighthouse'
    | 'beach_umbrella'
    | 'giant_duck_float'
    | 'polar_pancake_floe'
    | 'polar_ice_crystals'
    | 'polar_snowman';
  position: [number, number, number];
  rotationY: number;
  scale: number;
  colorHex?: number;
}

export interface LevelDefinition {
  id: string;
  name: string;
  spline: CourseSpline;
  startPond: StartPondSpec;
  startPosition: [number, number, number];
  startYaw: number;
  finishS: number;
  checkpoints: CheckpointSpec[];
  ringIsland: RingIslandSpec;
  startArch: ArchSpec;
  finishArch: ArchSpec;
  icebergs: IcebergSpec[];
  smallIce: SmallIceSpec[];
  thinIceTiles: ThinIceTileSpec[];
  mines: BuoyMineSpec[];
  sweepers: SweeperSpec[];
  pendulums: PendulumSpec[];
  walruses: WalrusSpec[];
  orcas: OrcaSpec[];
  spikeStrips: SpikeStripSpec[];
  wildlife: PolarWildlifeSpec[];
  scenicProps: ScenicPropSpec[];
  /** Spline arc-length station where the once-per-run overtaking belly-slide penguin triggers on solid ice. */
  cameoTriggerS: number;
  defaultZone: TerrainZoneType;
}
