import { CourseSpline, SplineControlNode } from './CourseSpline';
import {
  CheckpointSpec,
  LevelDefinition,
  OrcaSpec,
  PolarWildlifeSpec,
  SpikeStripSpec,
  ThinIceTileSpec,
  WalrusSpec,
} from './LevelTypes';

/**
 * Epic ~960m Multi-Elevation Polar Candy Waterpark Grand Course:
 * - Starting Round Pond behind START arch (player spawns right in the center of the turquoise pond!)
 * - 2 Dramatic Rollercoaster Elevations: Steep Up-Slopes (+7.6m & +9.4m) + exhilarating Giant Downhill Mega-Slides!
 * - 3 Sparse Strategic Checkpoints (one-hit monolithic ice block shatters -> respawns at nearest Checkpoint!)
 * - 3 Wide Enterable Sleeping Fat Walrus Pinball Herds (generous 7m-8.5m inner gaps so you bounce INSIDE the herd!)
 * - 16 Wall-Mounted Magenta/White Spike Cuffs growing DIRECTLY on the candy-striped guardrail walls!
 * - 4 Cross-Road Parabolic Arc-Leaping Orcas, Swimming Belugas, Harp & Ringed Seals, and Harmless Waddling Penguin Squads!
 */
export function buildNormalSoloLevel(): LevelDefinition {
  const controlNodes: SplineControlNode[] = [
    // 0. Starting Round Polar Pond (player spawns right at center x=0, z=26, narrowing cleanly into START gate at z=6!)
    // Sea-level water zones keep y=0 deck datum so rails & water-ice seams transition level without wave clipping!
    { x: 0, y: 0, z: 30, halfWidth: 15.2, zone: 'broken_sea', sectionLabel: '极地起点圆湖' },
    { x: 0, y: 0, z: 18, halfWidth: 13.8, zone: 'broken_sea', sectionLabel: '极地起点圆湖' },
    { x: 0, y: 0, z: 6, halfWidth: 8.2, zone: 'broken_sea', sectionLabel: '起航水门' },

    // 1. Wide Start Ice Boulevard & Spacious Sleeping Walrus Arena #1
    { x: 0, y: 0, z: -14, halfWidth: 9.8, zone: 'pure_ice', sectionLabel: '糖果起步冰道' },
    { x: 0, y: 0, z: -48, halfWidth: 15.6, zone: 'pure_ice', sectionLabel: '胖海象呼噜广场' },
    { x: 2, y: 0, z: -76, halfWidth: 11.4, zone: 'pure_ice', sectionLabel: '胖海象呼噜广场' },

    // 2. Razor-Narrow Ice Bridge Chute (~6.2m wide!)
    { x: 12, y: 0, z: -112, halfWidth: 3.2, zone: 'pure_ice', sectionLabel: '刀锋窄冰峡谷' },
    { x: 26, y: 0, z: -146, halfWidth: 3.3, zone: 'pure_ice', sectionLabel: '刀锋窄冰峡谷' },

    // 3. Steep Polar Rollercoaster Up-Slope (+7.6m!) -> Alpine 155° Hairpin -> Giant Downhill Mega-Slide!
    { x: 52, y: 4.4, z: -172, halfWidth: 10.6, zone: 'ramp', sectionLabel: '云霄陡坡爬升' },
    { x: 86, y: 7.6, z: -162, halfWidth: 14.2, zone: 'pure_ice', sectionLabel: '高空海象观景弯' },
    { x: 100, y: 7.6, z: -124, halfWidth: 11.2, zone: 'pure_ice', sectionLabel: '高空海象观景弯' },
    { x: 86, y: 3.6, z: -84, halfWidth: 9.8, zone: 'ramp', sectionLabel: '极速大冰滑梯' },
    { x: 86, y: 0, z: -50, halfWidth: 11.6, zone: 'pure_ice', sectionLabel: '检查点 · 环形岛入口' },

    // 4. Split Donut Ring Lighthouse Island
    { x: 116, y: 0, z: -34, halfWidth: 22.0, zone: 'pure_ice', sectionLabel: '甜甜圈环形岛' },
    { x: 146, y: 0, z: -40, halfWidth: 12.2, zone: 'pure_ice', sectionLabel: '甜甜圈环形岛' },

    // 5. 135° Sharp Switchback Hairpin #2 + Razor Glacier Footbridge
    { x: 178, y: 0, z: -60, halfWidth: 10.4, zone: 'pure_ice', sectionLabel: '135°回旋急弯' },
    { x: 184, y: 0, z: -100, halfWidth: 8.8, zone: 'pure_ice', sectionLabel: '135°回旋急弯' },
    { x: 162, y: 0, z: -136, halfWidth: 3.3, zone: 'pure_ice', sectionLabel: '极窄冰川栈桥' },

    // 6. Vast 62m-Wide Open Polar Crystal Lake
    { x: 158, y: 0, z: -170, halfWidth: 19.5, zone: 'broken_sea', sectionLabel: '水晶糖果大湖' },
    { x: 164, y: 0, z: -210, halfWidth: 31.0, zone: 'broken_sea', sectionLabel: '水晶糖果大湖' },
    { x: 156, y: 0, z: -252, halfWidth: 14.5, zone: 'broken_sea', sectionLabel: '大湖登岸湾' },

    // 7. Steep Rainbow Summit Climb (+9.4m!) & Spacious Elevated Cliff Walrus Colony
    { x: 146, y: 0.0, z: -268, halfWidth: 10.8, zone: 'pure_ice', sectionLabel: '检查点 · 彩虹登岸港' },
    { x: 128, y: 5.2, z: -302, halfWidth: 10.2, zone: 'ramp', sectionLabel: '冲天彩虹陡坡' },
    { x: 96, y: 9.4, z: -314, halfWidth: 14.0, zone: 'pure_ice', sectionLabel: '9米冰峰大弯' },
    { x: 64, y: 9.4, z: -288, halfWidth: 10.4, zone: 'pure_ice', sectionLabel: '检查点 · 云端天桥口' },

    // 8. Elevated Razor Sky-Ice Bridge (+9.4m!) & Epic Double-Tier Giant Downhill Mega-Slide!
    { x: 36, y: 9.4, z: -266, halfWidth: 3.3, zone: 'pure_ice', sectionLabel: '云端窄冰天桥' },
    { x: 8, y: 5.2, z: -272, halfWidth: 10.8, zone: 'ramp', sectionLabel: '雪崩巨型大滑道' },
    { x: -14, y: 1.0, z: -294, halfWidth: 12.6, zone: 'ramp', sectionLabel: '雪崩巨型大滑道' },

    // 9. Grand Crescent Finish Harbor
    { x: -32, y: 1.0, z: -328, halfWidth: 14.5, zone: 'finish', sectionLabel: '弯月庆典终点港' },
  ];

  // High-resolution 20 steps/span (~1.7m intervals) keeps curves, slopes, and spike barriers silky smooth!
  const spline = new CourseSpline(controlNodes, 20, 16);

  // Starting Round Pond directly behind START arch — player spawns RIGHT at center (0, 0.36, 26)!
  const startPond = {
    center: [0, 0, 26] as [number, number, number],
    radius: 15.5,
    exitS: 20,
  };

  const startArchProj = spline.project(0, 6.5);
  const finishArchSample = spline.sampleAtS(spline.finishS);

  const ringProj = spline.project(116, -34);
  const ringIsland = {
    id: 'donut_ring_island',
    center: [ringProj.sample.x, 0, ringProj.sample.z] as [number, number, number],
    radius: 8.2,
    height: 4.8,
    startS: ringProj.s - 25,
    endS: ringProj.s + 25,
  };

  const thinIceTiles: ThinIceTileSpec[] = [];
  for (let i = 0; i < 4; i++) {
    const s = ringIsland.startS + 9.5 + i * 10.6;
    const sp = spline.sampleAtS(s);
    const lat = Math.min(sp.halfWidth - 4.5, Math.max(11.4, sp.halfWidth * 0.66));
    thinIceTiles.push({
      id: `ring_thin_${i}`,
      position: [sp.x + sp.nx * lat, -0.22, sp.z + sp.nz * lat],
      // 9.2m length < 10.6m spacing -> crisp 1.4m non-overlapping water channels (zero tile z-fighting!)
      halfExtents: [4.3, 0.22, 4.6],
      rotationY: Math.atan2(-sp.tx, -sp.tz),
    });
  }

  const walrusPlaza1 = spline.project(0, -48);
  const hairpin1Apex = spline.project(86, -162);
  const megaSlide1End = spline.project(86, -50);
  const hairpin2Apex = spline.project(184, -100);
  const lakeProj = spline.project(164, -210);
  const lakeExitProj = spline.project(146, -268);
  const cliffApex = spline.project(96, -314);
  const skyBridgeEntry = spline.project(64, -288);
  const finalSlideProj = spline.project(8, -272);

  const yawAt = (s: number) => {
    const sp = spline.sampleAtS(s);
    return Math.atan2(-sp.tx, -sp.tz);
  };

  // Sparse Strategic Checkpoints (only 3 across the entire ~960m course!)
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
    makeCheckpoint(1, 'CP 1', megaSlide1End.s),
    makeCheckpoint(2, 'CP 2', lakeExitProj.s),
    makeCheckpoint(3, 'CP 3', skyBridgeEntry.s),
  ];

  // Spline-Curved Chunky Magenta Inner-Wall Spike Bumpers (extruded cleanly along [startS, endS] -> ZERO clipping!)
  // 28 dramatic curved spike walls lining bends, narrow chutes, climbs, slides, Donut Ring, & Crystal Lake!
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
      position: [mx, spM.y + 0.52, mz],
      halfExtents: [0.55, 0.56, Math.max(2.4, (clampedEnd - clampedStart) * 0.5)],
      rotationY: Math.atan2(-(bx - ax), -(bz - az)),
      facingSign: (side === -1 ? 1 : -1) as -1 | 1,
      onWater,
    };
  };

  const spikeStrips: SpikeStripSpec[] = [
    // 1. Start Ice Boulevard (bold paired twin spike walls framing entrance right past START!)
    wallSpikeStrip('spike_start_l', 36, 54, -1),
    wallSpikeStrip('spike_start_r', 40, 58, 1),
    wallSpikeStrip('spike_plaza_exit_l', 86, 102, -1),
    wallSpikeStrip('spike_plaza_exit_r', 88, 104, 1),

    // 2. Razor-Narrow Ice Bridge Chute (staggered alternating left -> right -> left for thrilling passable runs!)
    wallSpikeStrip('spike_chute_l1', 108, 126, -1),
    wallSpikeStrip('spike_chute_r1', 132, 150, 1),
    wallSpikeStrip('spike_chute_l2', 155, 171, -1),

    // 3. Steep Rollercoaster Up-Slope (+7.6m) & 155° Alpine Hairpin Outer/Inner Curves!
    wallSpikeStrip('spike_climb1_l', hairpin1Apex.s - 40, hairpin1Apex.s - 18, -1),
    wallSpikeStrip('spike_climb1_r', hairpin1Apex.s - 34, hairpin1Apex.s - 14, 1),
    wallSpikeStrip('spike_hp1_outer', hairpin1Apex.s - 8, hairpin1Apex.s + 22, -1),
    wallSpikeStrip('spike_hp1_inner', hairpin1Apex.s + 14, hairpin1Apex.s + 38, 1),

    // 4. Giant Downhill Mega-Slide #1 (long high-speed curved spike chutes!)
    wallSpikeStrip('spike_slide1_l', megaSlide1End.s - 44, megaSlide1End.s - 20, -1),
    wallSpikeStrip('spike_slide1_r', megaSlide1End.s - 38, megaSlide1End.s - 12, 1),

    // 5. Donut Ring Island outer curves (both ice side & water shortcut side!)
    wallSpikeStrip('spike_ring_left', ringProj.s - 16, ringProj.s + 16, -1),
    wallSpikeStrip('spike_ring_water', ringProj.s - 12, ringProj.s + 18, 1, true),

    // 6. 135° Sharp Switchback Hairpin #2 (full outer & inner curved spike walls!)
    wallSpikeStrip('spike_hp2_entry_l', hairpin2Apex.s - 28, hairpin2Apex.s - 10, -1),
    wallSpikeStrip('spike_hp2_outer_r', hairpin2Apex.s - 14, hairpin2Apex.s + 18, 1),
    wallSpikeStrip('spike_hp2_inner_l', hairpin2Apex.s + 4, hairpin2Apex.s + 24, -1),

    // 7. Razor Glacier Footbridge (staggered intense narrow spike walls!)
    wallSpikeStrip('spike_footbridge_l', hairpin2Apex.s + 30, hairpin2Apex.s + 45, -1),
    wallSpikeStrip('spike_footbridge_r', hairpin2Apex.s + 50, hairpin2Apex.s + 64, 1),

    // 8. Open Crystal Lake curved shoreline spike banks
    wallSpikeStrip('spike_lake_bank_l', lakeProj.s - 34, lakeProj.s - 6, -1, true),
    wallSpikeStrip('spike_lake_bank_r', lakeProj.s - 2, lakeProj.s + 28, 1, true),

    // 9. Rainbow 9.4m Summit Climb & Alpine Hairpin #3
    wallSpikeStrip('spike_climb2_l', cliffApex.s - 42, cliffApex.s - 20, -1),
    wallSpikeStrip('spike_cliff_outer', cliffApex.s - 14, cliffApex.s + 18, 1),
    wallSpikeStrip('spike_cliff_exit_l', cliffApex.s + 16, cliffApex.s + 34, -1),

    // 10. Elevated Razor Sky-Ice Bridge (+9.4m!) & Final Avalanche Mega-Slide!
    wallSpikeStrip('spike_sky_l', skyBridgeEntry.s + 14, skyBridgeEntry.s + 30, -1),
    wallSpikeStrip('spike_sky_r', skyBridgeEntry.s + 36, skyBridgeEntry.s + 50, 1),
    wallSpikeStrip('spike_final_slide_l', finalSlideProj.s + 6, finalSlideProj.s + 32, -1),
    wallSpikeStrip('spike_final_slide_r', finalSlideProj.s + 14, finalSlideProj.s + 42, 1),
  ];

  // 3 Spacious Enterable Sleeping Fat Walrus Pinball Herds!
  // Wide 7.2m - 9.0m spacing between walrus centers (radius 1.48) leaves huge open entry pockets
  // so the 4.3m ice block slides RIGHT INSIDE the sleeping herd and pinballs belly-to-belly!
  const makeWalrusHerd = (
    herdId: string,
    centerS: number,
    offsets: Array<[number, number, number]>
  ): WalrusSpec[] =>
    offsets.map(([ds, lat, facing], idx) => ({
      id: `${herdId}_w${idx}`,
      position: spline.pointAt(centerS + ds, lat, 0.56),
      radius: 1.48,
      facingY: facing,
      sleeping: true,
      herdId,
    }));

  const walruses: WalrusSpec[] = [
    // Herd 1: Spacious Start Boulevard Pinball Arena (halfWidth 15.6m!) — wide open center pocket!
    ...makeWalrusHerd('herd_start', walrusPlaza1.s, [
      [-9.5, -7.8, 0.5],
      [-8.5, 7.6, -0.6],
      [-0.5, -9.8, 1.0],
      [0.5, 9.6, -1.1],
      [8.5, -4.8, 0.3],
      [9.2, 5.6, -0.5],
    ]),
    // Herd 2: High Alpine Crest Colony (+7.6m elevation, halfWidth 15.2m!)
    ...makeWalrusHerd('herd_hp1', hairpin1Apex.s + 6, [
      [-9.2, -7.4, 0.7],
      [-7.8, 7.2, -0.8],
      [0.8, -8.8, 1.3],
      [1.8, 8.6, -1.2],
      [9.6, -4.4, 0.2],
    ]),
    // Herd 3: 9.4m Glacier Summit Nap Colony (halfWidth 15.0m!)
    ...makeWalrusHerd('herd_cliff', cliffApex.s, [
      [-9.0, 7.2, -0.6],
      [-8.2, -7.4, 0.9],
      [0.6, 8.8, -1.3],
      [1.4, -8.6, 0.5],
      [9.2, 4.2, -1.6],
    ]),
    // Solo cheeky corner walruses
    { id: 'walrus_hp2', position: spline.pointAt(hairpin2Apex.s - 6, -3.2, 0.56), radius: 1.65, facingY: -0.9, sleeping: true },
    { id: 'walrus_downhill', position: spline.pointAt(finalSlideProj.s + 16, 4.5, 0.56), radius: 1.65, facingY: -0.3, sleeping: true },
  ];

  // 4 Cross-Road Parabolic Arc-Leaping Orcas vaulting FROM one side OVER the track/lake TO the other!
  const orcas: OrcaSpec[] = [
    {
      id: 'orca_start_arc',
      startPos: spline.pointAt(94, -10.5, 0.0),
      endPos: spline.pointAt(94, 10.5, 0.0),
      arcHeight: 5.2,
      period: 4.8,
      phaseOffset: 0.6,
      radius: 2.0,
    },
    {
      id: 'orca_ring_arc',
      startPos: spline.pointAt(ringProj.s + 2, 7.2, -0.1),
      endPos: spline.pointAt(ringProj.s + 2, 24.5, -0.1),
      arcHeight: 4.9,
      period: 5.1,
      phaseOffset: 2.0,
      radius: 2.0,
    },
    {
      id: 'orca_lake_arc_1',
      startPos: [lakeProj.sample.x - 18, -0.1, lakeProj.sample.z - 9],
      endPos: [lakeProj.sample.x + 18, -0.1, lakeProj.sample.z - 9],
      arcHeight: 5.8,
      period: 5.2,
      phaseOffset: 0.4,
      radius: 2.15,
    },
    {
      id: 'orca_lake_arc_2',
      startPos: [lakeProj.sample.x + 17, -0.1, lakeProj.sample.z + 13],
      endPos: [lakeProj.sample.x - 17, -0.1, lakeProj.sample.z + 13],
      arcHeight: 5.5,
      period: 5.6,
      phaseOffset: 2.8,
      radius: 2.1,
    },
  ];

  // Polar Wildlife: Swimming Belugas, Harp/Ringed Seals, and HARMLESS Waddling Penguin Squads!
  const wildlife: PolarWildlifeSpec[] = [
    {
      id: 'beluga_lake_1',
      kind: 'beluga',
      startPos: [lakeProj.sample.x - 20, -0.05, lakeProj.sample.z + 2],
      endPos: [lakeProj.sample.x + 20, -0.05, lakeProj.sample.z + 2],
      speed: 5.4,
      phaseOffset: 0.3,
      radius: 1.75,
    },
    {
      id: 'beluga_lake_2',
      kind: 'beluga',
      startPos: [lakeProj.sample.x + 16, -0.05, lakeProj.sample.z - 22],
      endPos: [lakeProj.sample.x - 16, -0.05, lakeProj.sample.z - 22],
      speed: 5.0,
      phaseOffset: 2.2,
      radius: 1.7,
    },
    {
      id: 'beluga_ring_1',
      kind: 'beluga',
      startPos: spline.pointAt(ringProj.s - 12, 14.5, -0.05),
      endPos: spline.pointAt(ringProj.s + 14, 14.5, -0.05),
      speed: 4.4,
      phaseOffset: 1.1,
      radius: 1.65,
    },
    {
      id: 'harp_start',
      kind: 'harp_seal',
      startPos: spline.pointAt(52, -7.2, 0.55),
      endPos: spline.pointAt(52, 7.2, 0.55),
      speed: 4.5,
      phaseOffset: 0.2,
      radius: 1.25,
    },
    {
      id: 'harp_hp1',
      kind: 'harp_seal',
      startPos: spline.pointAt(hairpin1Apex.s + 38, -7.2, 0.55),
      endPos: spline.pointAt(hairpin1Apex.s + 38, 7.2, 0.55),
      speed: 4.8,
      phaseOffset: 1.4,
      radius: 1.25,
    },
    {
      id: 'harp_hp2',
      kind: 'harp_seal',
      startPos: spline.pointAt(hairpin2Apex.s + 14, -6.0, 0.55),
      endPos: spline.pointAt(hairpin2Apex.s + 14, 6.0, 0.55),
      speed: 4.6,
      phaseOffset: 2.6,
      radius: 1.25,
    },
    {
      id: 'ringed_ring_left',
      kind: 'ringed_seal',
      startPos: spline.pointAt(ringProj.s + 4, -18.0, 0.55),
      endPos: spline.pointAt(ringProj.s + 4, -10.5, 0.55),
      speed: 3.8,
      phaseOffset: 0.7,
      radius: 1.2,
    },
    {
      id: 'ringed_finish',
      kind: 'ringed_seal',
      startPos: spline.pointAt(spline.finishS - 28, -8.5, 0.55),
      endPos: spline.pointAt(spline.finishS - 28, 8.5, 0.55),
      speed: 4.5,
      phaseOffset: 0.5,
      radius: 1.25,
    },
    // Playful HARMLESS crossing penguin squads (bump & squawk only — NEVER break the ice block!)
    ...[0, 1, 2].map((idx) => ({
      id: `penguin_squad_a_${idx}`,
      kind: 'penguin_walker' as const,
      startPos: spline.pointAt(96 + idx * 2.2, -7.6, 0.6),
      endPos: spline.pointAt(96 + idx * 2.2, 7.6, 0.6),
      speed: 3.8,
      phaseOffset: idx * 0.45,
      radius: 0.95,
    })),
    ...[0, 1, 2].map((idx) => ({
      id: `penguin_squad_b_${idx}`,
      kind: 'penguin_walker' as const,
      startPos: spline.pointAt(spline.finishS - 18 + idx * 2.1, 8.6, 0.6),
      endPos: spline.pointAt(spline.finishS - 18 + idx * 2.1, -8.6, 0.6),
      speed: 4.1,
      phaseOffset: idx * 0.42 + 1.2,
      radius: 0.95,
    })),
  ];

  return {
    id: 'normal_solo_grand_waterpark',
    name: '糖果极地水上乐园 · 史诗云霄关',
    spline,
    startPond,
    // Spawn RIGHT in the center of the Starting Round Polar Pond behind START arch!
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
    thinIceTiles,
    spikeStrips,
    walruses,
    orcas,
    wildlife,
    cameoTriggerS: 46,
    icebergs: [
      { id: 'berg_start_1', position: spline.pointAt(60, 6.2, 0), radius: 2.0, height: 4.6, tintHex: 0x67e8f9, seed: 11 },
      { id: 'berg_hp1_a', position: spline.pointAt(hairpin1Apex.s - 18, -4.5, 0), radius: 2.2, height: 5.1, tintHex: 0x38bdf8, seed: 23 },
      { id: 'berg_hp1_c', position: spline.pointAt(hairpin1Apex.s + 44, -4.2, 0), radius: 2.1, height: 4.9, tintHex: 0x7dd3fc, seed: 31 },
      { id: 'berg_ring_l1', position: spline.pointAt(ringProj.s - 10, -15.6, 0), radius: 2.0, height: 4.6, tintHex: 0x5eead4, seed: 37 },
      { id: 'berg_ring_l2', position: spline.pointAt(ringProj.s + 11, -13.2, 0), radius: 1.9, height: 4.4, tintHex: 0x67e8f9, seed: 41 },
      { id: 'berg_hp2_a', position: spline.pointAt(hairpin2Apex.s - 22, 4.2, 0), radius: 2.2, height: 5.0, tintHex: 0x38bdf8, seed: 43 },
      { id: 'berg_hp2_b', position: spline.pointAt(hairpin2Apex.s + 10, -3.6, 0), radius: 2.0, height: 4.7, tintHex: 0x7dd3fc, seed: 47 },
      { id: 'berg_lake_1', position: [lakeProj.sample.x - 19, 0, lakeProj.sample.z - 15], radius: 3.1, height: 6.2, tintHex: 0x38bdf8, seed: 49 },
      { id: 'berg_lake_2', position: [lakeProj.sample.x + 19, 0, lakeProj.sample.z + 12], radius: 2.9, height: 5.8, tintHex: 0x67e8f9, seed: 61 },
      { id: 'berg_lake_3', position: [lakeProj.sample.x + 16, 0, lakeProj.sample.z - 22], radius: 2.6, height: 5.3, tintHex: 0x7dd3fc, seed: 67 },
      { id: 'berg_lake_4', position: [lakeProj.sample.x - 16, 0, lakeProj.sample.z + 24], radius: 2.5, height: 5.1, tintHex: 0x5eead4, seed: 71 },
      { id: 'berg_cliff_1', position: spline.pointAt(cliffApex.s - 24, -4.4, 0), radius: 2.1, height: 4.8, tintHex: 0x5eead4, seed: 73 },
      { id: 'berg_finish_1', position: spline.pointAt(spline.finishS - 38, -5.2, 0), radius: 2.3, height: 4.8, tintHex: 0x5eead4, seed: 85 },
      { id: 'berg_finish_2', position: spline.pointAt(spline.finishS - 24, 5.0, 0), radius: 2.2, height: 4.7, tintHex: 0x7dd3fc, seed: 91 },
    ],
    mines: [
      { id: 'mine_ring_1', position: spline.pointAt(ringProj.s - 8, 17.5, 0.22), radius: 1.4, phase: 0.4, colorHex: 0xff3b5c },
      { id: 'mine_ring_2', position: spline.pointAt(ringProj.s + 10, 10.6, 0.22), radius: 1.4, phase: 2.0, colorHex: 0xff3b5c },
      { id: 'mine_lake_1', position: [lakeProj.sample.x - 13, 0.25, lakeProj.sample.z + 18], radius: 1.55, phase: 0.2, colorHex: 0xff3b5c },
      { id: 'mine_lake_2', position: [lakeProj.sample.x + 12, 0.25, lakeProj.sample.z - 12], radius: 1.55, phase: 1.5, colorHex: 0xff5e1a },
      { id: 'mine_lake_3', position: [lakeProj.sample.x - 15, 0.25, lakeProj.sample.z - 24], radius: 1.5, phase: 2.7, colorHex: 0xff3b5c },
      { id: 'mine_lake_4', position: [lakeProj.sample.x + 11, 0.25, lakeProj.sample.z + 20], radius: 1.5, phase: 0.9, colorHex: 0xff5e1a },
      { id: 'mine_lake_5', position: [lakeProj.sample.x - 22, 0.25, lakeProj.sample.z + 2], radius: 1.5, phase: 2.1, colorHex: 0xff3b5c },
      { id: 'mine_lake_6', position: [lakeProj.sample.x + 21, 0.25, lakeProj.sample.z - 2], radius: 1.5, phase: 3.4, colorHex: 0xff5e1a },
      { id: 'mine_lake_7', position: [lakeProj.sample.x - 2, 0.25, lakeProj.sample.z + 30], radius: 1.5, phase: 1.1, colorHex: 0xff3b5c },
      { id: 'mine_lake_8', position: [lakeProj.sample.x + 2, 0.25, lakeProj.sample.z - 30], radius: 1.5, phase: 2.9, colorHex: 0xff5e1a },
      { id: 'mine_lake_9', position: [lakeProj.sample.x - 21, 0.25, lakeProj.sample.z - 12], radius: 1.45, phase: 0.6, colorHex: 0xff3b5c },
    ],
    sweepers: [
      { id: 'sweeper_hp1', position: spline.pointAt(hairpin1Apex.s + 26, 0.5, 0.52), armLength: 4.8, speed: 1.35 },
      { id: 'sweeper_lake_1', position: [lakeProj.sample.x - 7.5, 0.52, lakeProj.sample.z + 5], armLength: 6.2, speed: 1.25 },
      { id: 'sweeper_lake_2', position: [lakeProj.sample.x + 8.5, 0.52, lakeProj.sample.z - 8], armLength: 6.0, speed: -1.35 },
    ],
    // 4 Low Fast Spiked Magenta Roller Pendulums with exact bank-to-bank gantry spanWidth (zero leg clipping!)
    pendulums: [
      {
        id: 'pendulum_start_exit',
        pivot: [...spline.pointAt(100, 0, 6.55)] as [number, number, number],
        armLength: 5.5,
        speed: 2.2,
        yaw: yawAt(100),
        spanWidth: spline.sampleAtS(100).halfWidth * 2 + 1.4,
      },
      {
        id: 'pendulum_slide1',
        pivot: [...spline.pointAt(megaSlide1End.s - 20, 0, 6.55)] as [number, number, number],
        armLength: 5.5,
        speed: 2.35,
        yaw: yawAt(megaSlide1End.s - 20),
        spanWidth: spline.sampleAtS(megaSlide1End.s - 20).halfWidth * 2 + 1.4,
      },
      {
        id: 'pendulum_crest',
        pivot: [...spline.pointAt(cliffApex.s + 24, 0, 6.55)] as [number, number, number],
        armLength: 5.5,
        speed: 2.4,
        yaw: yawAt(cliffApex.s + 24),
        spanWidth: spline.sampleAtS(cliffApex.s + 24).halfWidth * 2 + 1.4,
      },
      {
        id: 'pendulum_descent',
        pivot: [...spline.pointAt(finalSlideProj.s + 4, 0, 6.55)] as [number, number, number],
        armLength: 5.5,
        speed: 2.3,
        yaw: yawAt(finalSlideProj.s + 4),
        spanWidth: spline.sampleAtS(finalSlideProj.s + 4).halfWidth * 2 + 1.4,
      },
    ],
    smallIce: [
      { id: 'floe_1', position: [lakeProj.sample.x - 7, 0, lakeProj.sample.z + 24], radius: 1.4 },
      { id: 'floe_2', position: [lakeProj.sample.x + 15, 0, lakeProj.sample.z - 3], radius: 1.5 },
      { id: 'floe_3', position: [lakeProj.sample.x - 19, 0, lakeProj.sample.z + 7], radius: 1.45 },
      { id: 'floe_4', position: [lakeProj.sample.x + 6, 0, lakeProj.sample.z - 25], radius: 1.35 },
      { id: 'floe_5', position: [lakeProj.sample.x - 6, 0, lakeProj.sample.z - 18], radius: 1.5 },
      { id: 'floe_6', position: [lakeProj.sample.x + 14, 0, lakeProj.sample.z - 27], radius: 1.4 },
      { id: 'floe_7', position: [lakeProj.sample.x - 10, 0, lakeProj.sample.z + 10], radius: 1.35 },
      { id: 'floe_8', position: [lakeProj.sample.x + 8, 0, lakeProj.sample.z + 11], radius: 1.4 },
      { id: 'floe_9', position: [lakeProj.sample.x + 2, 0, lakeProj.sample.z + 18], radius: 1.35 },
      { id: 'floe_10', position: [lakeProj.sample.x - 12, 0, lakeProj.sample.z - 12], radius: 1.45 },
    ],
    // Authentic Polar Candy Waterpark scenery framing the Starting Round Pond (100% clip-free clearance!)
    scenicProps: [
      // Left pond open water: authentic Arctic floating pancake drift-ice floes well clear of rail & player!
      { id: 'pond_floe_1', kind: 'polar_pancake_floe', position: [-7.4, -0.26, 22.8], rotationY: 0.4, scale: 1.15, colorHex: 0x7dd3fc },
      { id: 'pond_floe_2', kind: 'polar_pancake_floe', position: [-9.8, -0.26, 26.2], rotationY: 1.8, scale: 0.92, colorHex: 0x67e8f9 },
      { id: 'pond_floe_3', kind: 'polar_pancake_floe', position: [-6.4, -0.26, 29.8], rotationY: 2.6, scale: 0.84, colorHex: 0xa5f3fc },
      // Outer pond glacial banks (cleanly OUTSIDE the continuous candy rail — zero rail piercing!)
      { id: 'pond_crystals_l1', kind: 'polar_ice_crystals', position: [-18.8, -0.1, 17.6], rotationY: 0.3, scale: 1.22, colorHex: 0x67e8f9 },
      { id: 'pond_crystals_l2', kind: 'polar_ice_crystals', position: [-13.6, -0.1, 9.2], rotationY: 1.1, scale: 1.08, colorHex: 0x38bdf8 },
      { id: 'pond_crystals_r1', kind: 'polar_ice_crystals', position: [13.6, -0.1, 9.2], rotationY: -0.5, scale: 1.22, colorHex: 0x67e8f9 },
      { id: 'pond_crystals_r2', kind: 'polar_ice_crystals', position: [18.8, -0.1, 17.8], rotationY: -1.4, scale: 1.18, colorHex: 0x38bdf8 },
      // Polar glacial cliff terraces framing START arch: cozy snow igloos & cheerful snowmen planted squarely on cliff tops!
      { id: 'pond_igloo_l', kind: 'polar_igloo', position: [-25.0, 3.3, 10.6], rotationY: 1.1, scale: 1.08 },
      { id: 'pond_snowman_l', kind: 'polar_snowman', position: [-20.8, 3.3, 7.6], rotationY: 0.6, scale: 1.22, colorHex: 0xff476f },
      { id: 'pond_igloo_r', kind: 'polar_igloo', position: [25.0, 3.3, 10.6], rotationY: -1.1, scale: 1.08 },
      { id: 'pond_snowman_r', kind: 'polar_snowman', position: [20.8, 3.3, 7.6], rotationY: -0.6, scale: 1.22, colorHex: 0x38bdf8 },
      { id: 'lobby_pop_l', kind: 'giant_popsicle', position: [-22.6, 3.25, 13.8], rotationY: 0.4, scale: 1.32, colorHex: 0xff5c8a },
      { id: 'lobby_pop_r', kind: 'giant_popsicle', position: [22.6, 3.25, 13.8], rotationY: -0.35, scale: 1.32, colorHex: 0xffbe0b },
      { id: 'lobby_duck', kind: 'giant_duck_float', position: [8.4, -0.32, 32.0], rotationY: -2.2, scale: 1.35 },
      { id: 'lobby_umb_l', kind: 'beach_umbrella', position: [-26.2, 3.1, 23.4], rotationY: 0.4, scale: 1.28, colorHex: 0xff476f },
      { id: 'lobby_umb_r', kind: 'beach_umbrella', position: [26.2, 3.1, 23.4], rotationY: -0.5, scale: 1.28, colorHex: 0x38bdf8 },
      { id: 'hp1_pop', kind: 'giant_popsicle', position: [56, 5.0, -124], rotationY: 0.6, scale: 1.5, colorHex: 0x38bdf8 },
      { id: 'hp1_fruit', kind: 'gummy_fruit_cube', position: [62, 4.8, -114], rotationY: 0.4, scale: 1.4, colorHex: 0x38ef7d },
      { id: 'hp1_duck', kind: 'giant_duck_float', position: [44, -0.32, -106], rotationY: 0.9, scale: 1.9 },
      { id: 'ring_lighthouse', kind: 'candy_lighthouse', position: [ringIsland.center[0], ringIsland.height - 0.3, ringIsland.center[2]], rotationY: 0.3, scale: 1.3 },
      { id: 'hp2_umb', kind: 'beach_umbrella', position: [148, 3.4, -84], rotationY: 0.5, scale: 1.35, colorHex: 0xffbe0b },
      { id: 'hp2_pop', kind: 'giant_popsicle', position: [198, 3.4, -82], rotationY: -0.4, scale: 1.4, colorHex: 0xff6b9d },
      { id: 'lake_duck_l', kind: 'giant_duck_float', position: [lakeProj.sample.x - 22, -0.28, lakeProj.sample.z + 18], rotationY: 0.85, scale: 1.9 },
      { id: 'lake_duck_r', kind: 'giant_duck_float', position: [lakeProj.sample.x + 23, -0.28, lakeProj.sample.z - 16], rotationY: -1.6, scale: 1.95 },
      { id: 'lake_igloo_l', kind: 'polar_igloo', position: [lakeProj.sample.x - 42, 4.1, lakeProj.sample.z - 6], rotationY: Math.PI / 2, scale: 1.2 },
      { id: 'lake_umb_r', kind: 'beach_umbrella', position: [lakeProj.sample.x + 36, 2.8, lakeProj.sample.z + 6], rotationY: -0.4, scale: 1.4, colorHex: 0xffbe0b },
      { id: 'lake_pop_r', kind: 'giant_popsicle', position: [lakeProj.sample.x + 35, 3.0, lakeProj.sample.z - 14], rotationY: -0.6, scale: 1.4, colorHex: 0xff6b9d },
      { id: 'sky_duck', kind: 'giant_duck_float', position: [40, -0.3, -238], rotationY: 1.4, scale: 2.1 },
      { id: 'finish_igloo_l', kind: 'polar_igloo', position: spline.pointAt(spline.finishS + 2, -21.5, 2.6), rotationY: Math.PI / 2, scale: 1.2 },
      { id: 'finish_igloo_r', kind: 'polar_igloo', position: spline.pointAt(spline.finishS + 2, 21.5, 2.6), rotationY: -Math.PI / 2, scale: 1.2 },
      { id: 'finish_fruit', kind: 'gummy_fruit_cube', position: spline.pointAt(spline.finishS - 18, -20.5, 3.0), rotationY: 0.4, scale: 1.3, colorHex: 0xffd13b },
    ],
    defaultZone: 'broken_sea',
  };
}
