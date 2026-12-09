import { TerrainZoneType } from '../../types/game';
import { LevelDefinition } from './LevelTypes';

/**
 * Shared analytical 4-octave Gerstner-synced ocean wave height used identically
 * by Rapier buoyancy & Three.js Polaris-inspired Candy-Polar water shader!
 * Amplitude is gently bounded (~±0.14m) so navigable waves feel lively yet never clip solid y=0 ice decks!
 */
export function getWaterWaveHeight(x: number, z: number, time: number): number {
  return (
    Math.sin(x * 0.19 + z * 0.13 - time * 1.62) * 0.068 +
    Math.sin(x * 0.28 - z * 0.11 - time * 1.98) * 0.046 +
    Math.sin(x * 0.18 + z * 0.36 - time * 2.35) * 0.026 +
    Math.sin(-x * 0.35 + z * 0.44 - time * 2.85) * 0.016
  );
}

/**
 * Classifies the active terrain physics zone using the Starting Round Pond,
 * parametric course spline, and Donut Ring right-branch open-water polar shortcut.
 */
export function getZoneAtPosition(
  level: LevelDefinition,
  x: number,
  z: number,
  _y = 0
): { zone: TerrainZoneType; sectionLabel: string; progress: number; s: number } {
  const pond = level.startPond;
  const distPond = Math.hypot(x - pond.center[0], z - pond.center[2]);
  if (distPond <= pond.radius + 1.5 && z >= pond.center[2] - pond.radius + 1.0) {
    const projPond = level.spline.project(x, z);
    return {
      zone: 'broken_sea',
      sectionLabel: '极地起点圆湖',
      progress: Math.max(0, projPond.progress),
      s: projPond.s,
    };
  }

  const proj = level.spline.project(x, z);

  if (proj.s >= level.finishS) {
    return {
      zone: 'finish',
      sectionLabel: '终点庆典港',
      progress: 1,
      s: proj.s,
    };
  }

  // Right branch of Donut Ring Island is a pure open-water polar waterway shortcut!
  const island = level.ringIsland;
  if (proj.s >= island.startS + 6 && proj.s <= island.endS - 6 && proj.lateralOffset > -0.5) {
    return {
      zone: 'broken_sea',
      sectionLabel: '环形岛 · 极地水道',
      progress: proj.progress,
      s: proj.s,
    };
  }

  // Anywhere outside the outer guardrail walls is open polar sea!
  if (Math.abs(proj.lateralOffset) > proj.sample.halfWidth + 2.2) {
    return {
      zone: 'broken_sea',
      sectionLabel: '极地外海',
      progress: proj.progress,
      s: proj.s,
    };
  }

  return {
    zone: proj.sample.zone,
    sectionLabel: proj.sample.sectionLabel,
    progress: proj.progress,
    s: proj.s,
  };
}
