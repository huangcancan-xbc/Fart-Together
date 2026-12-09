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
 * parametric course spline, and Donut Ring right-branch thin-ice shortcut.
 */
export function getZoneAtPosition(
  level: LevelDefinition,
  x: number,
  z: number,
  y: number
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

  // Thin-ice glass tiles curving around the Right Arc of Donut Ring Island
  for (const tile of level.thinIceTiles) {
    const dx = x - tile.position[0];
    const dz = z - tile.position[2];
    const dist = Math.hypot(dx, dz);
    const maxR = Math.hypot(tile.halfExtents[0], tile.halfExtents[2]);
    if (dist <= maxR + 0.8 && y > -0.75) {
      return {
        zone: 'thin_ice',
        sectionLabel: '环形岛 · 脆脆捷径',
        progress: proj.progress,
        s: proj.s,
      };
    }
  }

  // Right side of Donut Ring Island outside tiles is open water!
  const island = level.ringIsland;
  if (proj.s >= island.startS + 6 && proj.s <= island.endS - 6 && proj.lateralOffset > 2.0) {
    return {
      zone: 'broken_sea',
      sectionLabel: '环形岛水域',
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
