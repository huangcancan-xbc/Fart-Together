import { CourseSpline, SplineControlNode } from './CourseSpline';
import {
  CheckpointSpec,
  LevelDefinition,
  OrcaSpec,
  PolarWildlifeSpec,
  SpikeStripSpec,
  WalrusSpec,
} from './LevelTypes';

/**
 * Epic ~1,260m (+30% expanded!) 4-Act Progressive Polar Candy Waterpark Grand Course:
 * - Act 1 (Start Pond -> CP 1, ★☆☆☆): Gentle warm-up boulevard, spacious walrus arena, cozy penguin huddle,
 *   moderate climb (+6.2m) & easy downhill into CP 1.
 * - Act 2 (CP 1 -> CP 2, ★★☆☆): Donut Ring Lighthouse Island, 135° switchback with sweeper, ocean-leaping orca
 *   over the Glacier Footbridge, and a wide evenly-paced Crystal Lake into CP 2.
 * - Act 3 (CP 2 -> CP 3, ★★★☆): Rainbow Summit climb (+8.6m), Alpine Walrus Colony #2, high-speed winding
 *   S-chute with faster pendulum & ocean orca, plus the new Turquoise Coastal Lagoon into CP 3.
 * - Act 4 (CP 3 -> Finish, ★★★★): Elevated +9.6m Razor Sky-Ice Bridge, Summit Walrus Colony #3, exhilarating
 *   Double-Tier Avalanche Mega-Slide, brisk sweeper chicane, final penguin huddle & Grand Finish Harbor!
 */
export function buildNormalSoloLevel(): LevelDefinition {
  const controlNodes: SplineControlNode[] = [
    // ── ACT 1: Warm-Up Start Pond -> CP 1 (~0% .. 25%) ──
    { x: 0, y: 0, z: 30, halfWidth: 15.2, zone: 'broken_sea', sectionLabel: '极地起点圆湖' },
    { x: 0, y: 0, z: 18, halfWidth: 13.8, zone: 'broken_sea', sectionLabel: '极地起点圆湖' },
    { x: 0, y: 0, z: 6, halfWidth: 8.4, zone: 'broken_sea', sectionLabel: '起航水门' },

    { x: 0, y: 0, z: -18, halfWidth: 10.4, zone: 'pure_ice', sectionLabel: '糖果起步冰道' },
    { x: 0, y: 0, z: -56, halfWidth: 16.8, zone: 'pure_ice', sectionLabel: '胖海象呼噜广场' },
    { x: 3, y: 0, z: -92, halfWidth: 11.4, zone: 'pure_ice', sectionLabel: '企鹅漫步弯道' },

    // Gentle Narrow Ice Chute (~8.4m wide in Act 1)
    { x: 14, y: 0, z: -132, halfWidth: 4.2, zone: 'pure_ice', sectionLabel: '冰晶微风峡谷' },
    { x: 30, y: 0, z: -168, halfWidth: 4.4, zone: 'pure_ice', sectionLabel: '冰晶微风峡谷' },

    // Moderate Warm-Up Rollercoaster (+6.2m — easy to reverse-thrust brake or climb!)
    { x: 58, y: 3.4, z: -194, halfWidth: 10.8, zone: 'ramp', sectionLabel: '极地缓坡爬升' },
    { x: 94, y: 6.2, z: -182, halfWidth: 13.6, zone: 'pure_ice', sectionLabel: '冰川观景大弯' },
    { x: 108, y: 6.2, z: -140, halfWidth: 11.4, zone: 'pure_ice', sectionLabel: '冰川观景大弯' },
    { x: 96, y: 2.8, z: -96, halfWidth: 10.2, zone: 'ramp', sectionLabel: '糖果滑冰滑梯' },
    { x: 96, y: 0, z: -56, halfWidth: 11.8, zone: 'pure_ice', sectionLabel: '检查点 1 · 环形岛入口' },

    // ── ACT 2: Water & Ice Progression CP 1 -> CP 2 (~25% .. 52%) ──
    { x: 130, y: 0, z: -38, halfWidth: 22.0, zone: 'pure_ice', sectionLabel: '甜甜圈环形岛' },
    { x: 164, y: 0, z: -44, halfWidth: 12.2, zone: 'pure_ice', sectionLabel: '甜甜圈环形岛' },

    // 135° Switchback (comfortably widened around the candy sweeper!) + Narrow Glacier Footbridge (Orca #1!)
    { x: 200, y: 0, z: -66, halfWidth: 11.2, zone: 'pure_ice', sectionLabel: '135°回旋急弯' },
    { x: 208, y: 0, z: -112, halfWidth: 11.2, zone: 'pure_ice', sectionLabel: '135°回旋急弯' },
    { x: 199, y: 0, z: -130, halfWidth: 10.2, zone: 'pure_ice', sectionLabel: '135°回旋急弯' },
    { x: 184, y: 0, z: -158, halfWidth: 4.0, zone: 'pure_ice', sectionLabel: '虎鲸跨桥栈道' },

    // Spacious Evenly-Paced Crystal Lake
    { x: 180, y: 0, z: -196, halfWidth: 21.0, zone: 'broken_sea', sectionLabel: '水晶糖果大湖' },
    { x: 186, y: 0, z: -244, halfWidth: 31.0, zone: 'broken_sea', sectionLabel: '水晶糖果大湖' },
    { x: 178, y: 0, z: -292, halfWidth: 15.0, zone: 'broken_sea', sectionLabel: '大湖登岸湾' },

    // ── ACT 3: Alpine Skills & Coastal Lagoon CP 2 -> CP 3 (~52% .. 77%) ──
    { x: 166, y: 0.0, z: -312, halfWidth: 11.2, zone: 'pure_ice', sectionLabel: '检查点 2 · 彩虹登岸港' },
    { x: 146, y: 4.5, z: -350, halfWidth: 10.2, zone: 'ramp', sectionLabel: '彩虹陡坡爬升' },
    { x: 112, y: 8.6, z: -366, halfWidth: 15.4, zone: 'pure_ice', sectionLabel: '高山海象观景台' },
    { x: 76, y: 8.6, z: -344, halfWidth: 10.6, zone: 'pure_ice', sectionLabel: '高山海象观景台' },

    // High-Speed Winding S-Descent into the New Turquoise Coastal Lagoon!
    { x: 54, y: 4.2, z: -308, halfWidth: 8.8, zone: 'ramp', sectionLabel: '风车螺旋下坡' },
    { x: 46, y: 0.0, z: -272, halfWidth: 13.5, zone: 'broken_sea', sectionLabel: '极光蓝湾水域' },
    { x: 16, y: 0.0, z: -246, halfWidth: 20.5, zone: 'broken_sea', sectionLabel: '极光蓝湾水域' },
    { x: -16, y: 0.0, z: -260, halfWidth: 12.0, zone: 'broken_sea', sectionLabel: '蓝湾登岸口' },

    // ── ACT 4: Summit Finale CP 3 -> Finish Harbor (~77% .. 100%) ──
    { x: -32, y: 0.0, z: -282, halfWidth: 10.8, zone: 'pure_ice', sectionLabel: '检查点 3 · 云霄启航台' },
    { x: -46, y: 5.0, z: -320, halfWidth: 9.8, zone: 'ramp', sectionLabel: '冲天冰峰陡坡' },
    { x: -36, y: 9.6, z: -362, halfWidth: 15.2, zone: 'pure_ice', sectionLabel: '10米云巅海象峰' },
    { x: -64, y: 9.6, z: -392, halfWidth: 3.6, zone: 'pure_ice', sectionLabel: '云端刀锋天桥' },
    { x: -94, y: 5.2, z: -386, halfWidth: 10.4, zone: 'ramp', sectionLabel: '雪崩双层大滑道' },
    { x: -112, y: 1.0, z: -350, halfWidth: 11.4, zone: 'ramp', sectionLabel: '雪崩双层大滑道' },
    { x: -102, y: 1.0, z: -308, halfWidth: 11.4, zone: 'pure_ice', sectionLabel: '冲刺回旋直道' },
    { x: -106, y: 1.0, z: -268, halfWidth: 14.5, zone: 'finish', sectionLabel: '弯月庆典终点港' },
  ];

  const spline = new CourseSpline(controlNodes, 20, 18);

  // Starting Round Pond directly behind START arch — player spawns RIGHT at center (0, 0.3, 26)!
  const startPond = {
    center: [0, 0, 26] as [number, number, number],
    radius: 15.5,
    exitS: 20,
  };

  const startArchProj = spline.project(0, 6.5);
  const finishArchSample = spline.sampleAtS(spline.finishS);

  // Key landmark projections along the ~1,260m course
  const walrusPlaza1 = spline.project(0, -56);
  const canyon1Mid = spline.project(22, -150);
  const act1BendApex = spline.project(94, -182);
  const cp1Proj = spline.project(96, -56);

  const ringProj = spline.project(130, -38);
  const ringIsland = {
    id: 'donut_ring_island',
    center: [ringProj.sample.x, 0, ringProj.sample.z] as [number, number, number],
    radius: 8.2,
    height: 4.8,
    startS: ringProj.s - 25,
    endS: ringProj.s + 25,
  };

  const hairpin2Apex = spline.project(208, -112);
  const footbridgeMid = spline.project(184, -158);
  const lakeProj = spline.project(186, -244);
  const cp2Proj = spline.project(166, -312);

  const alpineSummitProj = spline.project(112, -366);
  const spiralDescentProj = spline.project(54, -308);
  const lagoonProj = spline.project(16, -246);
  const cp3Proj = spline.project(-32, -282);

  const summitPeakProj = spline.project(-36, -362);
  const skyBridgeProj = spline.project(-64, -392);
  const finalSlideProj = spline.project(-94, -386);
  const finalChicaneProj = spline.project(-102, -308);

  const yawAt = (s: number) => {
    const sp = spline.sampleAtS(s);
    return Math.atan2(-sp.tx, -sp.tz);
  };

  // 3 Evenly-Spaced Checkpoints (~25%, ~52%, ~77%) escalating difficulty cleanly each Act!
  const makeCheckpoint = (index: number, label: string, s: number): CheckpointSpec => {
    const sp = spline.sampleAtS(s);
    return {
      id: `cp_${index}`,
      index,
      label,
      s,
      position: [sp.x, sp.y, sp.z],
      yaw: Math.atan2(-sp.tx, -sp.tz),
      spanWidth: sp.halfWidth * 2,
      progress: Math.min(0.98, s / spline.finishS),
    };
  };

  const checkpoints: CheckpointSpec[] = [
    makeCheckpoint(1, 'CP 1', cp1Proj.s),
    makeCheckpoint(2, 'CP 2', cp2Proj.s),
    makeCheckpoint(3, 'CP 3', cp3Proj.s),
  ];

  // Candy-Fused Curved Thorny Guardrail Segments (progressively longer & denser from Act 1 -> Act 4!)
  const wallSpikeStrip = (
    id: string,
    startS: number,
    endS: number,
    side: -1 | 1,
    onWater = false
  ): SpikeStripSpec => {
    const clampedStart = Math.max(28, Math.min(spline.totalLength - 10, startS));
    const clampedEnd = Math.max(clampedStart + 4.5, Math.min(spline.totalLength - 6, endS));
    const midS = (clampedStart + clampedEnd) * 0.5;
    const spM = spline.sampleAtS(midS);
    const spA = spline.sampleAtS(clampedStart);
    const spB = spline.sampleAtS(clampedEnd);
    const ax = spA.x + spA.nx * side * spA.halfWidth;
    const az = spA.z + spA.nz * side * spA.halfWidth;
    const bx = spB.x + spB.nx * side * spB.halfWidth;
    const bz = spB.z + spB.nz * side * spB.halfWidth;
    const mx = spM.x + spM.nx * side * spM.halfWidth;
    const mz = spM.z + spM.nz * side * spM.halfWidth;
    return {
      id,
      startS: clampedStart,
      endS: clampedEnd,
      side,
      position: [mx, spM.y + 0.65, mz],
      halfExtents: [0.46, 0.54, Math.max(2.4, (clampedEnd - clampedStart) * 0.5)],
      rotationY: Math.atan2(-(bx - ax), -(bz - az)),
      facingSign: (side === -1 ? 1 : -1) as -1 | 1,
      onWater,
    };
  };

  const spikeStrips: SpikeStripSpec[] = [
    // ── Act 1 (Warm-Up ★☆☆☆): High-inertia boulevard, penguin curve, narrow canyon & downhill slide runoff! ──
    wallSpikeStrip('spike_act1_start_l', 34, 50, -1),
    wallSpikeStrip('spike_act1_start_r', 40, 56, 1),
    wallSpikeStrip('spike_act1_plaza_exit_l', 80, 96, -1),
    wallSpikeStrip('spike_act1_plaza_exit_r', 88, 104, 1),
    wallSpikeStrip('spike_act1_peng_curve_l', 110, 128, -1),
    wallSpikeStrip('spike_act1_peng_curve_r', 116, 132, 1),
    wallSpikeStrip('spike_act1_canyon_l1', canyon1Mid.s - 28, canyon1Mid.s - 10, -1),
    wallSpikeStrip('spike_act1_canyon_r', canyon1Mid.s - 6, canyon1Mid.s + 12, 1),
    wallSpikeStrip('spike_act1_canyon_l2', canyon1Mid.s + 16, canyon1Mid.s + 32, -1),
    wallSpikeStrip('spike_act1_climb_r', act1BendApex.s - 34, act1BendApex.s - 14, 1),
    wallSpikeStrip('spike_act1_bend_outer', act1BendApex.s - 12, act1BendApex.s + 26, -1),
    wallSpikeStrip('spike_act1_bend_inner', act1BendApex.s + 4, act1BendApex.s + 24, 1),
    wallSpikeStrip('spike_act1_slide_l1', cp1Proj.s - 72, cp1Proj.s - 48, -1),
    wallSpikeStrip('spike_act1_slide_r1', cp1Proj.s - 58, cp1Proj.s - 34, 1),
    wallSpikeStrip('spike_act1_slide_l2', cp1Proj.s - 40, cp1Proj.s - 12, -1),
    wallSpikeStrip('spike_act1_slide_r2', cp1Proj.s - 28, cp1Proj.s - 8, 1),

    // ── Act 2 (Progression ★★☆☆): Donut Ring outer curves, 135° drift hairpin, narrow bridge & lake bends! ──
    wallSpikeStrip('spike_act2_ring_l', ringProj.s - 20, ringProj.s + 22, -1),
    wallSpikeStrip('spike_act2_ring_r', ringProj.s - 18, ringProj.s + 22, 1, true),
    wallSpikeStrip('spike_act2_ring_exit_l', ringProj.s + 30, ringProj.s + 52, -1),
    wallSpikeStrip('spike_act2_ring_exit_r', ringProj.s + 38, ringProj.s + 58, 1),
    wallSpikeStrip('spike_act2_hp2_in_l', hairpin2Apex.s - 38, hairpin2Apex.s - 16, -1),
    wallSpikeStrip('spike_act2_hp2_in_r', hairpin2Apex.s - 28, hairpin2Apex.s - 8, 1),
    wallSpikeStrip('spike_act2_hp2_outer', hairpin2Apex.s - 2, hairpin2Apex.s + 26, 1),
    wallSpikeStrip('spike_act2_hp2_inner', hairpin2Apex.s + 4, hairpin2Apex.s + 24, -1),
    wallSpikeStrip('spike_act2_bridge_l1', footbridgeMid.s - 16, footbridgeMid.s - 2, -1),
    wallSpikeStrip('spike_act2_bridge_r', footbridgeMid.s + 2, footbridgeMid.s + 16, 1),
    wallSpikeStrip('spike_act2_bridge_l2', footbridgeMid.s + 18, footbridgeMid.s + 30, -1),
    wallSpikeStrip('spike_act2_lake_l1', lakeProj.s - 44, lakeProj.s - 18, -1, true),
    wallSpikeStrip('spike_act2_lake_r1', lakeProj.s - 36, lakeProj.s - 10, 1, true),
    wallSpikeStrip('spike_act2_lake_r2', lakeProj.s + 6, lakeProj.s + 34, 1, true),
    wallSpikeStrip('spike_act2_lake_l2', lakeProj.s + 10, lakeProj.s + 38, -1, true),

    // ── Act 3 (Alpine Skills ★★★☆): Steep climb, alpine summit drift, high-inertia spiral descent & lagoon! ──
    wallSpikeStrip('spike_act3_climb_l', alpineSummitProj.s - 50, alpineSummitProj.s - 24, -1),
    wallSpikeStrip('spike_act3_climb_r', alpineSummitProj.s - 42, alpineSummitProj.s - 16, 1),
    wallSpikeStrip('spike_act3_crest_outer', alpineSummitProj.s - 6, alpineSummitProj.s + 26, 1),
    wallSpikeStrip('spike_act3_crest_inner', alpineSummitProj.s + 6, alpineSummitProj.s + 28, -1),
    wallSpikeStrip('spike_act3_spiral_l1', spiralDescentProj.s - 34, spiralDescentProj.s - 10, -1),
    wallSpikeStrip('spike_act3_spiral_r1', spiralDescentProj.s - 24, spiralDescentProj.s + 2, 1),
    wallSpikeStrip('spike_act3_spiral_l2', spiralDescentProj.s - 2, spiralDescentProj.s + 24, -1),
    wallSpikeStrip('spike_act3_spiral_r2', spiralDescentProj.s + 8, spiralDescentProj.s + 28, 1),
    wallSpikeStrip('spike_act3_lagoon_l1', lagoonProj.s - 28, lagoonProj.s - 2, -1, true),
    wallSpikeStrip('spike_act3_lagoon_r1', lagoonProj.s - 20, lagoonProj.s + 6, 1, true),
    wallSpikeStrip('spike_act3_lagoon_r2', lagoonProj.s + 10, lagoonProj.s + 34, 1, true),
    wallSpikeStrip('spike_act3_lagoon_l2', lagoonProj.s + 14, lagoonProj.s + 36, -1, true),

    // ── Act 4 (Summit Finale ★★★★): Narrow sky bridge, high-inertia double avalanche slide & final sprint! ──
    wallSpikeStrip('spike_act4_climb_l', summitPeakProj.s - 48, summitPeakProj.s - 20, -1),
    wallSpikeStrip('spike_act4_climb_r', summitPeakProj.s - 38, summitPeakProj.s - 12, 1),
    wallSpikeStrip('spike_act4_peak_outer', summitPeakProj.s - 4, summitPeakProj.s + 20, 1),
    wallSpikeStrip('spike_act4_sky_l1', skyBridgeProj.s - 18, skyBridgeProj.s - 4, -1),
    wallSpikeStrip('spike_act4_sky_r', skyBridgeProj.s + 0, skyBridgeProj.s + 14, 1),
    wallSpikeStrip('spike_act4_sky_l2', skyBridgeProj.s + 16, skyBridgeProj.s + 26, -1),
    wallSpikeStrip('spike_act4_slide_l1', finalSlideProj.s + 2, finalSlideProj.s + 30, -1),
    wallSpikeStrip('spike_act4_slide_r1', finalSlideProj.s - 2, finalSlideProj.s + 28, 1),
    wallSpikeStrip('spike_act4_slide_l2', finalSlideProj.s + 36, finalSlideProj.s + 62, -1),
    wallSpikeStrip('spike_act4_slide_r2', finalSlideProj.s + 34, finalSlideProj.s + 58, 1),
    wallSpikeStrip('spike_act4_chicane_l', finalChicaneProj.s - 16, finalChicaneProj.s + 12, -1),
    wallSpikeStrip('spike_act4_chicane_r', finalChicaneProj.s - 12, finalChicaneProj.s + 16, 1),
    wallSpikeStrip('spike_act4_sprint_l', finalChicaneProj.s + 18, finalChicaneProj.s + 32, -1),
    wallSpikeStrip('spike_act4_sprint_r', finalChicaneProj.s + 20, finalChicaneProj.s + 34, 1),
  ];

  // 3 Spacious Organic Sleeping Fat Walrus Herds (1 per major Act, evenly distributed across the 1,260m course!)
  const makeWalrusHerd = (
    herdId: string,
    centerS: number,
    offsets: Array<[number, number, number, number?]>
  ): WalrusSpec[] =>
    offsets.map(([ds, lat, facing, rad], idx) => ({
      id: `${herdId}_w${idx}`,
      position: spline.pointAt(centerS + ds, lat, 0.56),
      radius: rad ?? 1.7,
      facingY: facing,
      sleeping: true,
      herdId,
    }));

  const walruses: WalrusSpec[] = [
    // Act 1 — Herd 1: Start Boulevard Nap Arena (5 big lazy organic walruses, wide open entry pockets!)
    ...makeWalrusHerd('herd_start', walrusPlaza1.s, [
      [-11.2, -8.8, 2.35, 1.72],
      [-6.8, 7.2, -0.42, 1.66],
      [-0.8, -10.4, 0.92, 1.76],
      [3.2, 9.5, -2.65, 1.7],
      [10.4, -4.6, 3.04, 1.72],
    ]),
    // Act 3 — Herd 2: High Alpine Crest Colony (+8.6m elevation!)
    ...makeWalrusHerd('herd_alpine', alpineSummitProj.s + 4, [
      [-10.2, -7.2, -1.85, 1.72],
      [-6.2, 8.2, 2.74, 1.68],
      [1.2, -9.6, 0.25, 1.76],
      [3.8, 7.8, -0.92, 1.7],
      [11.0, -3.4, 2.08, 1.72],
    ]),
    // Act 4 — Herd 3: 9.6m Cloud Summit Colony!
    ...makeWalrusHerd('herd_summit', summitPeakProj.s, [
      [-9.6, 6.8, 1.15, 1.72],
      [-6.8, -8.4, -2.92, 1.75],
      [1.4, 9.0, -0.35, 1.68],
      [3.0, -7.6, 2.48, 1.74],
      [10.2, 3.9, -1.72, 1.68],
    ]),
    // Two solo cheeky nappers pacing Act 2 & Act 4 straights
    { id: 'walrus_act2_corner', position: spline.pointAt(hairpin2Apex.s - 6, -4.6, 0.56), radius: 1.82, facingY: 2.15, sleeping: true },
    { id: 'walrus_act4_slide', position: spline.pointAt(finalSlideProj.s + 36, 4.4, 0.56), radius: 1.82, facingY: -2.4, sleeping: true },
  ];

  // 4 Ocean-to-Ocean Parabolic Arc-Leaping Orcas — evenly paced across Acts 2, 3, and 4 (faster cadence in later Acts!)
  // EVERY single orca launches FROM open sea outside the walls (or wide Crystal Lake) and plunges back into open water!
  const makeSeaToSeaOrca = (
    id: string,
    s: number,
    arcHeight: number,
    period: number,
    phaseOffset: number,
    radius = 2.0,
    reverseDir = false
  ): OrcaSpec => {
    const sp = spline.sampleAtS(s);
    const outSpan = sp.halfWidth + 6.8;
    const sign = reverseDir ? -1 : 1;
    return {
      id,
      startPos: [sp.x - sp.nx * outSpan * sign, -0.32, sp.z - sp.nz * outSpan * sign],
      endPos: [sp.x + sp.nx * outSpan * sign, -0.32, sp.z + sp.nz * outSpan * sign],
      arcHeight,
      period,
      phaseOffset,
      radius,
    };
  };

  const orcas: OrcaSpec[] = [
    // Act 2: Dramatic ocean-to-ocean leap across the Narrow Glacier Footbridge!
    makeSeaToSeaOrca('orca_act2_bridge', footbridgeMid.s, 4.2, 5.2, 0.5, 2.0, false),
    // Act 2: Wide open Crystal Lake water-to-water leap!
    {
      id: 'orca_act2_lake',
      startPos: [lakeProj.sample.x - 16, -0.32, lakeProj.sample.z - 8],
      endPos: [lakeProj.sample.x + 16, -0.32, lakeProj.sample.z - 8],
      arcHeight: 5.2,
      period: 5.0,
      phaseOffset: 2.1,
      radius: 2.1,
    },
    // Act 3: Faster ocean-to-ocean leap over the spiral descent chute!
    makeSeaToSeaOrca('orca_act3_spiral', spiralDescentProj.s - 2, 4.6, 4.5, 1.2, 2.05, true),
    // Act 4: Thrilling fast finale ocean-to-ocean leap over the lower avalanche chute!
    makeSeaToSeaOrca('orca_act4_finale', finalChicaneProj.s - 18, 4.5, 4.1, 0.8, 2.1, false),
  ];

  // Polar Wildlife evenly distributed across all 4 Acts (progressive patrol speeds!)
  const wildlife: PolarWildlifeSpec[] = [
    // Act 1 (Gentle warm-up): 1 leisurely harp seal past penguin curve + 1 ringed seal on alpine bend + cozy 4-penguin huddle
    {
      id: 'harp_act1',
      kind: 'harp_seal',
      startPos: spline.pointAt(124, -6.2, 0.55),
      endPos: spline.pointAt(124, 6.2, 0.55),
      speed: 3.4,
      phaseOffset: 0.2,
      radius: 1.22,
    },
    {
      id: 'ringed_act1_bend',
      kind: 'ringed_seal',
      startPos: spline.pointAt(act1BendApex.s + 16, -7.2, 0.55),
      endPos: spline.pointAt(act1BendApex.s + 16, 7.2, 0.55),
      speed: 3.6,
      phaseOffset: 1.3,
      radius: 1.22,
    },
    ...(
      [
        [0.0, 0.0],
        [1.05, 0.06],
        [0.35, 0.13],
        [1.35, 0.19],
      ] as Array<[number, number]>
    ).map(([ds, phase], idx) => ({
      id: `penguin_squad_a_${idx}`,
      kind: 'penguin_walker' as const,
      startPos: spline.pointAt(104 + ds, -7.0, 0.6),
      endPos: spline.pointAt(104 + ds, 7.0, 0.6),
      speed: 1.6,
      phaseOffset: phase,
      radius: 0.92,
    })),

    // Act 2 (Water & Ice): Donut Ring ringed seal + 2 Crystal Lake belugas
    {
      id: 'ringed_act2_ring',
      kind: 'ringed_seal',
      startPos: spline.pointAt(ringProj.s + 4, -18.0, 0.55),
      endPos: spline.pointAt(ringProj.s + 4, -10.5, 0.55),
      speed: 3.9,
      phaseOffset: 0.7,
      radius: 1.22,
    },
    {
      id: 'beluga_act2_lake_1',
      kind: 'beluga',
      startPos: [lakeProj.sample.x - 18, -0.05, lakeProj.sample.z + 10],
      endPos: [lakeProj.sample.x + 18, -0.05, lakeProj.sample.z + 10],
      speed: 4.8,
      phaseOffset: 0.4,
      radius: 1.72,
    },
    {
      id: 'beluga_act2_lake_2',
      kind: 'beluga',
      startPos: [lakeProj.sample.x + 15, -0.05, lakeProj.sample.z - 22],
      endPos: [lakeProj.sample.x - 15, -0.05, lakeProj.sample.z - 22],
      speed: 4.6,
      phaseOffset: 2.3,
      radius: 1.68,
    },

    // Act 3 (Alpine & Coastal Lagoon): brisk harp seal + lagoon beluga
    {
      id: 'harp_act3_climb',
      kind: 'harp_seal',
      startPos: spline.pointAt(alpineSummitProj.s - 26, -6.5, 0.55),
      endPos: spline.pointAt(alpineSummitProj.s - 26, 6.5, 0.55),
      speed: 4.6,
      phaseOffset: 1.1,
      radius: 1.25,
    },
    {
      id: 'beluga_act3_lagoon',
      kind: 'beluga',
      startPos: [lagoonProj.sample.x - 13, -0.05, lagoonProj.sample.z - 4],
      endPos: [lagoonProj.sample.x + 13, -0.05, lagoonProj.sample.z + 6],
      speed: 5.2,
      phaseOffset: 0.9,
      radius: 1.7,
    },

    // Act 4 (Summit Finale): nimble ringed seal + final cheering 4-penguin huddle!
    {
      id: 'ringed_act4_finale',
      kind: 'ringed_seal',
      startPos: spline.pointAt(finalChicaneProj.s + 8, -7.8, 0.55),
      endPos: spline.pointAt(finalChicaneProj.s + 8, 7.8, 0.55),
      speed: 5.1,
      phaseOffset: 0.5,
      radius: 1.25,
    },
    ...(
      [
        [0.0, 1.2],
        [0.98, 1.26],
        [0.3, 1.33],
        [1.28, 1.39],
      ] as Array<[number, number]>
    ).map(([ds, phase], idx) => ({
      id: `penguin_squad_b_${idx}`,
      kind: 'penguin_walker' as const,
      startPos: spline.pointAt(spline.finishS - 20 + ds, 8.0, 0.6),
      endPos: spline.pointAt(spline.finishS - 20 + ds, -8.0, 0.6),
      speed: 1.7,
      phaseOffset: phase,
      radius: 0.92,
    })),
  ];

  return {
    id: 'normal_solo_grand_waterpark',
    name: '糖果极地水上乐园 · 史诗云霄关',
    spline,
    startPond,
    startPosition: [startPond.center[0], 0.3, startPond.center[2]],
    startYaw: 0,
    finishS: spline.finishS,
    checkpoints,
    ringIsland,
    startArch: {
      label: 'START',
      position: [startArchProj.sample.x, 0, startArchProj.sample.z],
      yaw: Math.atan2(-startArchProj.sample.tx, -startArchProj.sample.tz),
      spanWidth: startArchProj.sample.halfWidth * 2,
      stripeColor: '#0ea5e9',
      topHex: '#38bdf8',
      botHex: '#0284c7',
      textHex: '#fef08a',
    },
    finishArch: {
      label: 'FINISH',
      position: [finishArchSample.x, finishArchSample.y, finishArchSample.z],
      yaw: Math.atan2(-finishArchSample.tx, -finishArchSample.tz),
      spanWidth: finishArchSample.halfWidth * 2,
      stripeColor: '#ff476f',
      topHex: '#ffbe0b',
      botHex: '#fb7185',
      textHex: '#ffffff',
    },
    spikeStrips,
    walruses,
    orcas,
    wildlife,
    cameoTriggerS: 52,

    // Crystal Icebergs — evenly spaced across all 4 Acts (zero cluttered walls of bergs!)
    icebergs: [
      // Act 1
      { id: 'berg_act1_1', position: spline.pointAt(82, 6.0, 0), radius: 2.0, height: 4.5, tintHex: 0x67e8f9, seed: 11 },
      { id: 'berg_act1_2', position: spline.pointAt(act1BendApex.s - 16, -4.4, 0), radius: 2.1, height: 4.9, tintHex: 0x38bdf8, seed: 23 },
      // Act 2
      { id: 'berg_act2_ring', position: spline.pointAt(ringProj.s - 10, -15.4, 0), radius: 2.0, height: 4.6, tintHex: 0x5eead4, seed: 37 },
      { id: 'berg_act2_hp2', position: spline.pointAt(hairpin2Apex.s - 18, 4.2, 0), radius: 2.1, height: 4.8, tintHex: 0x38bdf8, seed: 43 },
      { id: 'berg_act2_lake_1', position: [lakeProj.sample.x - 19, 0, lakeProj.sample.z - 16], radius: 2.8, height: 5.8, tintHex: 0x38bdf8, seed: 49 },
      { id: 'berg_act2_lake_2', position: [lakeProj.sample.x + 19, 0, lakeProj.sample.z + 16], radius: 2.7, height: 5.5, tintHex: 0x67e8f9, seed: 61 },
      // Act 3
      { id: 'berg_act3_climb', position: spline.pointAt(alpineSummitProj.s - 18, 4.4, 0), radius: 2.1, height: 4.8, tintHex: 0x5eead4, seed: 73 },
      { id: 'berg_act3_lagoon', position: [lagoonProj.sample.x - 12, 0, lagoonProj.sample.z + 12], radius: 2.3, height: 5.0, tintHex: 0x7dd3fc, seed: 79 },
      // Act 4
      { id: 'berg_act4_slide', position: spline.pointAt(finalSlideProj.s + 20, -4.6, 0), radius: 2.2, height: 5.0, tintHex: 0x38bdf8, seed: 83 },
      { id: 'berg_act4_finish_1', position: spline.pointAt(spline.finishS - 38, -5.2, 0), radius: 2.2, height: 4.8, tintHex: 0x5eead4, seed: 85 },
      { id: 'berg_act4_finish_2', position: spline.pointAt(spline.finishS - 24, 5.2, 0), radius: 2.1, height: 4.6, tintHex: 0x7dd3fc, seed: 91 },
    ],

    // Explosive Water Bombs — evenly spread across Donut Ring Waterway, Crystal Lake & Act 3 Coastal Lagoon!
    mines: [
      // Act 2 — Donut Ring Open-Water Shortcut (2 crisp slalom water bombs!)
      { id: 'mine_ring_1', position: spline.pointAt(ringProj.s - 8, 16.4, 0.22), radius: 1.4, phase: 0.4, colorHex: 0xff3b5c },
      { id: 'mine_ring_2', position: spline.pointAt(ringProj.s + 11, 11.8, 0.22), radius: 1.4, phase: 2.0, colorHex: 0xff3b5c },
      // Act 2 — Open Crystal Lake (5 well-spaced mines instead of 9 crammed!)
      { id: 'mine_lake_1', position: [lakeProj.sample.x - 12, 0.25, lakeProj.sample.z + 24], radius: 1.5, phase: 0.2, colorHex: 0xff3b5c },
      { id: 'mine_lake_2', position: [lakeProj.sample.x + 13, 0.25, lakeProj.sample.z + 6], radius: 1.5, phase: 1.5, colorHex: 0xff5e1a },
      { id: 'mine_lake_3', position: [lakeProj.sample.x - 14, 0.25, lakeProj.sample.z - 12], radius: 1.5, phase: 2.7, colorHex: 0xff3b5c },
      { id: 'mine_lake_4', position: [lakeProj.sample.x + 11, 0.25, lakeProj.sample.z - 28], radius: 1.5, phase: 0.9, colorHex: 0xff5e1a },
      { id: 'mine_lake_7', position: [lakeProj.sample.x - 2, 0.25, lakeProj.sample.z + 32], radius: 1.5, phase: 1.1, colorHex: 0xff3b5c },
      // Act 3 — Coastal Lagoon (3 crisp tactical mines!)
      { id: 'mine_lagoon_1', position: [lagoonProj.sample.x + 10, 0.25, lagoonProj.sample.z - 10], radius: 1.45, phase: 0.6, colorHex: 0xff3b5c },
      { id: 'mine_lagoon_2', position: [lagoonProj.sample.x - 9, 0.25, lagoonProj.sample.z - 6], radius: 1.45, phase: 2.1, colorHex: 0xff5e1a },
      { id: 'mine_lagoon_3', position: [lagoonProj.sample.x + 3, 0.25, lagoonProj.sample.z + 11], radius: 1.45, phase: 3.2, colorHex: 0xff3b5c },
    ],

    // Rotating Candy Sweepers — 1 per Act starting from Act 2, progressively faster, all with fair navigable side clearance!
    sweepers: [
      { id: 'sweeper_act2_hp', position: spline.pointAt(hairpin2Apex.s + 12, 0.0, 0.52), armLength: 4.5, speed: 1.15 },
      { id: 'sweeper_act2_lake', position: [lakeProj.sample.x - 2.5, 0.52, lakeProj.sample.z - 2], armLength: 6.0, speed: -1.25 },
      { id: 'sweeper_act3_lagoon', position: [lagoonProj.sample.x + 1.5, 0.52, lagoonProj.sample.z - 1], armLength: 5.4, speed: 1.42 },
      { id: 'sweeper_act4_finale', position: spline.pointAt(finalChicaneProj.s - 2, 0.0, 0.52), armLength: 4.7, speed: -1.58 },
    ],

    // 4 Low Spiked Magenta/Berry Roller Pendulums — 1 per Act, progressively faster & deadlier!
    pendulums: [
      {
        // Act 1 (Gentle intro pendulum past canyon!)
        id: 'pendulum_act1',
        pivot: [...spline.pointAt(canyon1Mid.s + 30, 0, 6.55)] as [number, number, number],
        armLength: 5.5,
        speed: 1.85,
        yaw: yawAt(canyon1Mid.s + 30),
        spanWidth: spline.sampleAtS(canyon1Mid.s + 30).halfWidth * 2 + 1.4,
      },
      {
        // Act 2 (Medium speed entering 135° hairpin)
        id: 'pendulum_act2',
        pivot: [...spline.pointAt(hairpin2Apex.s - 34, 0, 6.55)] as [number, number, number],
        armLength: 5.5,
        speed: 2.15,
        yaw: yawAt(hairpin2Apex.s - 34),
        spanWidth: spline.sampleAtS(hairpin2Apex.s - 34).halfWidth * 2 + 1.4,
      },
      {
        // Act 3 (Brisk speed exiting Alpine Summit into spiral slide)
        id: 'pendulum_act3',
        pivot: [...spline.pointAt(alpineSummitProj.s + 28, 0, 6.55)] as [number, number, number],
        armLength: 5.5,
        speed: 2.4,
        yaw: yawAt(alpineSummitProj.s + 28),
        spanWidth: spline.sampleAtS(alpineSummitProj.s + 28).halfWidth * 2 + 1.4,
      },
      {
        // Act 4 (Fast finale guardian right on the Avalanche Mega-Slide!)
        id: 'pendulum_act4',
        pivot: [...spline.pointAt(finalSlideProj.s + 10, 0, 6.55)] as [number, number, number],
        armLength: 5.5,
        speed: 2.65,
        yaw: yawAt(finalSlideProj.s + 10),
        spanWidth: spline.sampleAtS(finalSlideProj.s + 10).halfWidth * 2 + 1.4,
      },
    ],

    // Pushable mini ice floes distributed cleanly across Donut Ring Waterway, Crystal Lake & Act 3 Coastal Lagoon
    smallIce: [
      { id: 'ring_floe_1', position: spline.pointAt(ringProj.s - 12, 11.4, 0), radius: 1.35 },
      { id: 'ring_floe_2', position: spline.pointAt(ringProj.s + 15, 15.6, 0), radius: 1.4 },
      { id: 'floe_1', position: [lakeProj.sample.x - 8, 0, lakeProj.sample.z + 18], radius: 1.45 },
      { id: 'floe_2', position: [lakeProj.sample.x + 14, 0, lakeProj.sample.z - 6], radius: 1.5 },
      { id: 'floe_3', position: [lakeProj.sample.x - 16, 0, lakeProj.sample.z + 2], radius: 1.4 },
      { id: 'floe_4', position: [lakeProj.sample.x + 5, 0, lakeProj.sample.z - 20], radius: 1.4 },
      { id: 'floe_5', position: [lakeProj.sample.x - 6, 0, lakeProj.sample.z - 22], radius: 1.45 },
      { id: 'floe_6', position: [lakeProj.sample.x + 9, 0, lakeProj.sample.z + 15], radius: 1.4 },
      { id: 'floe_7', position: [lagoonProj.sample.x - 8, 0, lagoonProj.sample.z + 6], radius: 1.4 },
      { id: 'floe_8', position: [lagoonProj.sample.x + 9, 0, lagoonProj.sample.z + 2], radius: 1.45 },
      { id: 'floe_9', position: [lagoonProj.sample.x - 3, 0, lagoonProj.sample.z - 12], radius: 1.35 },
    ],

    // Authentic Polar Candy Waterpark scenery framing all 4 Acts (100% clip-free, zero floating props!)
    scenicProps: [
      // Starting Round Pond open water & outer banks
      { id: 'pond_floe_1', kind: 'polar_pancake_floe', position: [-7.4, -0.26, 22.8], rotationY: 0.4, scale: 1.15, colorHex: 0x7dd3fc },
      { id: 'pond_floe_2', kind: 'polar_pancake_floe', position: [-9.8, -0.26, 26.2], rotationY: 1.8, scale: 0.92, colorHex: 0x67e8f9 },
      { id: 'pond_floe_3', kind: 'polar_pancake_floe', position: [-6.4, -0.26, 29.8], rotationY: 2.6, scale: 0.84, colorHex: 0xa5f3fc },
      { id: 'pond_crystals_l1', kind: 'polar_ice_crystals', position: [-18.8, -0.1, 17.6], rotationY: 0.3, scale: 1.22, colorHex: 0x67e8f9 },
      { id: 'pond_crystals_l2', kind: 'polar_ice_crystals', position: [-13.6, -0.1, 9.2], rotationY: 1.1, scale: 1.08, colorHex: 0x38bdf8 },
      { id: 'pond_crystals_r1', kind: 'polar_ice_crystals', position: [13.6, -0.1, 9.2], rotationY: -0.5, scale: 1.22, colorHex: 0x67e8f9 },
      { id: 'pond_crystals_r2', kind: 'polar_ice_crystals', position: [18.8, -0.1, 17.8], rotationY: -1.4, scale: 1.18, colorHex: 0x38bdf8 },
      { id: 'pond_igloo_l', kind: 'polar_igloo', position: [-25.0, 3.3, 10.6], rotationY: 1.1, scale: 1.08 },
      { id: 'pond_snowman_l', kind: 'polar_snowman', position: [-20.8, 3.3, 7.6], rotationY: 0.6, scale: 1.22, colorHex: 0xff476f },
      { id: 'pond_igloo_r', kind: 'polar_igloo', position: [25.0, 3.3, 10.6], rotationY: -1.1, scale: 1.08 },
      { id: 'pond_snowman_r', kind: 'polar_snowman', position: [20.8, 3.3, 7.6], rotationY: -0.6, scale: 1.22, colorHex: 0x38bdf8 },
      { id: 'lobby_pop_l', kind: 'giant_popsicle', position: [-22.6, 3.25, 13.8], rotationY: 0.4, scale: 1.32, colorHex: 0xff5c8a },
      { id: 'lobby_pop_r', kind: 'giant_popsicle', position: [22.6, 3.25, 13.8], rotationY: -0.35, scale: 1.32, colorHex: 0xffbe0b },
      { id: 'lobby_duck', kind: 'giant_duck_float', position: [8.4, -0.32, 32.0], rotationY: -2.2, scale: 1.35 },
      { id: 'lobby_umb_l', kind: 'beach_umbrella', position: [-26.2, 3.1, 23.4], rotationY: 0.4, scale: 1.28, colorHex: 0xff476f },
      { id: 'lobby_umb_r', kind: 'beach_umbrella', position: [26.2, 3.1, 23.4], rotationY: -0.5, scale: 1.28, colorHex: 0x38bdf8 },

      // Act 1 & Act 2 scenic landmarks
      { id: 'act1_pop', kind: 'giant_popsicle', position: [62, 4.4, -142], rotationY: 0.6, scale: 1.5, colorHex: 0x38bdf8 },
      { id: 'act1_fruit', kind: 'gummy_fruit_cube', position: [68, 4.2, -130], rotationY: 0.4, scale: 1.4, colorHex: 0x38ef7d },
      { id: 'act1_duck', kind: 'giant_duck_float', position: [48, -0.32, -118], rotationY: 0.9, scale: 1.85 },
      { id: 'ring_lighthouse', kind: 'candy_lighthouse', position: [ringIsland.center[0], ringIsland.height - 0.3, ringIsland.center[2]], rotationY: 0.3, scale: 1.3 },
      { id: 'ring_duck', kind: 'giant_duck_float', position: spline.pointAt(ringProj.s + 1.5, 16.0, -0.3), rotationY: -1.1, scale: 1.45 },
      { id: 'act2_umb', kind: 'beach_umbrella', position: [168, 3.4, -92], rotationY: 0.5, scale: 1.35, colorHex: 0xffbe0b },
      { id: 'act2_pop', kind: 'giant_popsicle', position: [228, 3.4, -92], rotationY: -0.4, scale: 1.4, colorHex: 0xff6b9d },

      // Crystal Lake pushable giant ducks & lakeside props
      { id: 'lake_duck_l', kind: 'giant_duck_float', position: [lakeProj.sample.x - 20, -0.28, lakeProj.sample.z + 14], rotationY: 0.85, scale: 1.85 },
      { id: 'lake_duck_r', kind: 'giant_duck_float', position: [lakeProj.sample.x + 20, -0.28, lakeProj.sample.z - 14], rotationY: -1.6, scale: 1.85 },
      { id: 'lake_igloo_l', kind: 'polar_igloo', position: [lakeProj.sample.x - 42, 4.1, lakeProj.sample.z - 6], rotationY: Math.PI / 2, scale: 1.2 },
      { id: 'lake_umb_r', kind: 'beach_umbrella', position: [lakeProj.sample.x + 38, 2.8, lakeProj.sample.z + 6], rotationY: -0.4, scale: 1.4, colorHex: 0xffbe0b },
      { id: 'lake_pop_r', kind: 'giant_popsicle', position: [lakeProj.sample.x + 37, 3.0, lakeProj.sample.z - 14], rotationY: -0.6, scale: 1.4, colorHex: 0xff6b9d },

      // Act 3 Coastal Lagoon pushable giant duck & scenic snowmen/igloos
      { id: 'lagoon_duck', kind: 'giant_duck_float', position: [lagoonProj.sample.x - 10, -0.3, lagoonProj.sample.z - 8], rotationY: 1.3, scale: 1.75 },
      { id: 'lagoon_snowman', kind: 'polar_snowman', position: [lagoonProj.sample.x + 2, 3.4, lagoonProj.sample.z + 32], rotationY: Math.PI, scale: 1.35 },
      { id: 'lagoon_umb', kind: 'beach_umbrella', position: [lagoonProj.sample.x + 28, 3.2, lagoonProj.sample.z + 24], rotationY: -0.7, scale: 1.35 },

      // Act 4 Finish Harbor festive landmarks
      { id: 'finish_igloo_l', kind: 'polar_igloo', position: spline.pointAt(spline.finishS + 4, -22.5, 2.6), rotationY: Math.PI / 2, scale: 1.2 },
      { id: 'finish_igloo_r', kind: 'polar_igloo', position: spline.pointAt(spline.finishS + 4, 22.5, 2.6), rotationY: -Math.PI / 2, scale: 1.2 },
      { id: 'finish_snowman', kind: 'polar_snowman', position: spline.pointAt(spline.finishS - 8, 21.0, 2.8), rotationY: -Math.PI / 2, scale: 1.3 },
      { id: 'finish_fruit', kind: 'gummy_fruit_cube', position: spline.pointAt(spline.finishS - 20, -21.5, 3.0), rotationY: 0.4, scale: 1.3, colorHex: 0xffd13b },
    ],
    defaultZone: 'broken_sea',
  };
}
