import { AnimalId } from '../../types/game';
import { PolarWildlifeKind, ScenicPropKind } from '../level/LevelTypes';

export type ModelAssetId =
  // Playable Heroes (4)
  | 'player_penguin'
  | 'player_polar_bear'
  | 'player_seal'
  | 'player_rubber_duck'
  // Polar Wildlife & Cameo (7)
  | 'walrus_sleeping'
  | 'wildlife_orca'
  | 'wildlife_beluga'
  | 'wildlife_harp_seal'
  | 'wildlife_ringed_seal'
  | 'wildlife_penguin_walker'
  | 'cameo_speed_penguin'
  // Gameplay Obstacles & Poop (4)
  | 'obstacle_buoy_mine'
  | 'obstacle_pendulum_roller'
  | 'obstacle_candy_sweeper'
  | 'prop_cartoon_poop'
  // Polar Candy Waterpark Scenic Props (8)
  | 'prop_giant_duck_float'
  | 'prop_polar_ice_crystals'
  | 'prop_polar_snowman'
  | 'prop_polar_igloo'
  | 'prop_candy_lighthouse'
  | 'prop_giant_popsicle'
  | 'prop_gummy_fruit_cube'
  | 'prop_beach_umbrella';

export type ModelLoadPriority = 'lobby' | 'course_near' | 'on_demand';

export type ModelPivotMode = 'bottom' | 'center' | { yFraction: number };

export interface ModelMaterialTune {
  /** Multiplier applied to material.roughness (glTF factor multiplies roughnessMap.g). */
  roughnessScale?: number;
  /** Clamp ceiling on material.metalness (prevents overly dark metallic bakes under bright toon sky). */
  metalnessCap?: number;
  /** Environment IBL reflection intensity. */
  envMapIntensity?: number;
  /** Subtle emissive lift hex color. */
  emissiveHex?: number;
  /** Emissive intensity (keep low to avoid over-blooming). */
  emissiveIntensity?: number;
  /** Keep DoubleSide shading for thin canopies like umbrellas. */
  preserveDoubleSided?: boolean;
}

export interface ModelAssetSpec {
  id: ModelAssetId;
  url: string;
  priority: ModelLoadPriority;
  /** Axis whose raw bounding-box extent maps to `value` world meters before `scaleMult`. */
  targetAxis: 'x' | 'y' | 'z' | 'max';
  targetMeters: number;
  /** Optional subtle non-uniform proportion multiplier `[sx, sy, sz]`. */
  scaleMult?: [number, number, number];
  /** Y-axis rotation (radians) to align raw GLB forward axis with game entity forward axis. */
  rotationY: number;
  /** Vertical pivot alignment relative to local origin `y = 0`. */
  pivot: ModelPivotMode;
  /** Extra local vertical offset (meters) to match Rapier collider / ground datum cleanly. */
  yOffset?: number;
  /** True when GLB carries a SkinnedMesh skeleton (requires SkeletonUtils.clone). */
  hasSkeleton?: boolean;
  /** Optional PBR shading tuning so every Tripo3D model harmonizes with our Candy Polar HDR sky. */
  materialTune?: ModelMaterialTune;
  /** Fallback proxy tint hex while model streams in (~30-80ms) or in headless unit tests. */
  fallbackColor: number;
}

const DEFAULT_VINYL_TUNE: ModelMaterialTune = {
  roughnessScale: 0.88,
  metalnessCap: 0.45,
  envMapIntensity: 1.08,
};

/**
 * Single Source of Truth for all 23 Tripo3D GLB assets:
 * paths, progressive lazy-load priorities, exact orientation alignment, world dimensions, pivots & PBR tuning.
 */
export const MODEL_MANIFEST: Record<ModelAssetId, ModelAssetSpec> = {
  // ── Playable Characters (Game forward = -Z; Tripo raw front = +Z -> rotationY = PI) ──
  player_penguin: {
    id: 'player_penguin',
    url: './models/characters/player_penguin.glb',
    priority: 'lobby',
    targetAxis: 'y',
    targetMeters: 1.46,
    rotationY: Math.PI,
    pivot: 'bottom',
    materialTune: { roughnessScale: 0.82, metalnessCap: 0.35, envMapIntensity: 1.15 },
    fallbackColor: 0x264b8c,
  },
  player_polar_bear: {
    id: 'player_polar_bear',
    url: './models/characters/player_polar_bear.glb',
    priority: 'on_demand',
    targetAxis: 'y',
    targetMeters: 1.48,
    rotationY: Math.PI,
    pivot: 'bottom',
    // New unrigged strawberry-pink gummy bear has matte 0.9 base roughness -> lower to glossy soft-vinyl sheen!
    materialTune: { roughnessScale: 0.46, metalnessCap: 0.18, envMapIntensity: 1.1 },
    fallbackColor: 0xffb3c6,
  },
  player_seal: {
    id: 'player_seal',
    url: './models/characters/player_seal.glb',
    priority: 'on_demand',
    targetAxis: 'y',
    targetMeters: 1.54,
    rotationY: Math.PI,
    pivot: 'bottom',
    materialTune: { roughnessScale: 0.82, metalnessCap: 0.3, envMapIntensity: 1.12 },
    fallbackColor: 0x8ea7f2,
  },
  player_rubber_duck: {
    id: 'player_rubber_duck',
    url: './models/characters/player_rubber_duck.glb',
    priority: 'on_demand',
    targetAxis: 'y',
    targetMeters: 1.5,
    rotationY: Math.PI,
    pivot: 'bottom',
    materialTune: { roughnessScale: 0.78, metalnessCap: 0.35, envMapIntensity: 1.15 },
    fallbackColor: 0xffcf26,
  },

  // ── Polar Wildlife & Cameo ──
  walrus_sleeping: {
    id: 'walrus_sleeping',
    url: './models/wildlife/walrus_sleeping.glb',
    priority: 'lobby',
    targetAxis: 'z',
    targetMeters: 4.18,
    scaleMult: [1.14, 1.24, 1.04],
    rotationY: 0, // Both raw GLB & game walrus face +Z
    pivot: 'bottom',
    yOffset: -0.56, // Walrus world Y = sp.y + 0.56 -> plump belly rests 100% flush on ice!
    materialTune: { roughnessScale: 0.88, metalnessCap: 0.22, envMapIntensity: 1.02 },
    fallbackColor: 0xb46b42,
  },
  wildlife_orca: {
    id: 'wildlife_orca',
    url: './models/wildlife/wildlife_orca.glb',
    priority: 'course_near',
    targetAxis: 'x', // Verified top-down: raw nose points -X, tail +X
    targetMeters: 4.5,
    rotationY: -Math.PI / 2, // Maps -X -> -Z (game leap forward!)
    pivot: 'center',
    materialTune: { roughnessScale: 0.72, metalnessCap: 0.35, envMapIntensity: 1.25 },
    fallbackColor: 0x1b2a4a,
  },
  wildlife_beluga: {
    id: 'wildlife_beluga',
    url: './models/wildlife/wildlife_beluga.glb',
    priority: 'course_near',
    targetAxis: 'z',
    targetMeters: 3.9,
    rotationY: Math.PI, // Raw +Z -> game -Z
    pivot: { yFraction: 0.42 },
    materialTune: { roughnessScale: 0.76, metalnessCap: 0.2, envMapIntensity: 1.1 },
    fallbackColor: 0xf8fdff,
  },
  wildlife_harp_seal: {
    id: 'wildlife_harp_seal',
    url: './models/wildlife/wildlife_harp_seal.glb',
    priority: 'lobby',
    targetAxis: 'z',
    targetMeters: 2.75,
    scaleMult: [1.0, 1.1, 1.0],
    rotationY: Math.PI, // Raw +Z -> game -Z
    pivot: 'bottom',
    yOffset: -0.55, // Wildlife world Y = sp.y + 0.55 -> belly flush on ice!
    materialTune: DEFAULT_VINYL_TUNE,
    fallbackColor: 0xf8fafc,
  },
  wildlife_ringed_seal: {
    id: 'wildlife_ringed_seal',
    url: './models/wildlife/wildlife_ringed_seal.glb',
    priority: 'course_near',
    targetAxis: 'z',
    targetMeters: 2.75,
    scaleMult: [1.05, 1.1, 1.0],
    rotationY: Math.PI, // Raw +Z -> game -Z
    pivot: 'bottom',
    yOffset: -0.55,
    materialTune: DEFAULT_VINYL_TUNE,
    fallbackColor: 0x94a3b8,
  },
  wildlife_penguin_walker: {
    id: 'wildlife_penguin_walker',
    url: './models/wildlife/wildlife_penguin_walker.glb',
    priority: 'lobby',
    targetAxis: 'y',
    targetMeters: 1.48,
    rotationY: Math.PI, // Raw +Z -> game -Z
    pivot: 'bottom',
    yOffset: -0.6, // Penguin squad world Y = sp.y + 0.60 -> feet flush on ice!
    materialTune: DEFAULT_VINYL_TUNE,
    fallbackColor: 0x1e293b,
  },
  cameo_speed_penguin: {
    id: 'cameo_speed_penguin',
    url: './models/wildlife/cameo_speed_penguin.glb',
    priority: 'course_near',
    targetAxis: 'y',
    targetMeters: 1.55,
    rotationY: Math.PI, // Raw +Z -> game -Z (bellying down via YXZ pitch!)
    pivot: 'bottom',
    materialTune: { roughnessScale: 0.78, metalnessCap: 0.3, envMapIntensity: 1.18 },
    fallbackColor: 0x1d4ed8,
  },

  // ── Gameplay Obstacles & Pooled Poop ──
  obstacle_buoy_mine: {
    id: 'obstacle_buoy_mine',
    url: './models/obstacles/obstacle_buoy_mine.glb',
    priority: 'course_near',
    targetAxis: 'x',
    targetMeters: 3.25, // Calibrated for base radius=1.5; per-instance scaled by spec.radius / 1.5
    rotationY: 0,
    pivot: { yFraction: 0.36 }, // Pins mint buoyant skirt right onto waterline!
    yOffset: -0.1,
    materialTune: { roughnessScale: 0.76, metalnessCap: 0.45, envMapIntensity: 1.18 },
    fallbackColor: 0xff3b5c,
  },
  obstacle_pendulum_roller: {
    id: 'obstacle_pendulum_roller',
    url: './models/obstacles/obstacle_pendulum_roller.glb',
    priority: 'lobby',
    targetAxis: 'x', // Horizontal X roller matching Rapier cuboid(2.05, 0.92, 0.92)
    targetMeters: 4.55,
    scaleMult: [1.0, 1.06, 1.06],
    rotationY: 0,
    pivot: 'center',
    materialTune: { roughnessScale: 0.78, metalnessCap: 0.48, envMapIntensity: 1.18 },
    fallbackColor: 0xd946ef,
  },
  obstacle_candy_sweeper: {
    id: 'obstacle_candy_sweeper',
    url: './models/obstacles/obstacle_candy_sweeper.glb',
    priority: 'course_near',
    targetAxis: 'x', // 4 arms verified 100% aligned with +-X and +-Z!
    targetMeters: 10.6, // Calibrated for armLength=5.0; per-instance scaled by spec.armLength / 5.0
    scaleMult: [1.0, 0.76, 1.0],
    rotationY: 0,
    pivot: { yFraction: 0.14 }, // Sweeping bumper arms align dead-center at physics y = 0.52!
    materialTune: { roughnessScale: 0.8, metalnessCap: 0.42, envMapIntensity: 1.15 },
    fallbackColor: 0x0ea5e9,
  },
  prop_cartoon_poop: {
    id: 'prop_cartoon_poop',
    url: './models/obstacles/prop_cartoon_poop.glb',
    priority: 'on_demand',
    targetAxis: 'y',
    targetMeters: 1.2,
    rotationY: 0, // Keep goofy cartoon eyes & smile facing +Z right at the trailing player camera!
    pivot: 'bottom',
    materialTune: { roughnessScale: 0.74, metalnessCap: 0.25, envMapIntensity: 1.18 },
    fallbackColor: 0x7c4a21,
  },

  // ── Polar Candy Waterpark Scenic Props ──
  prop_giant_duck_float: {
    id: 'prop_giant_duck_float',
    url: './models/props/prop_giant_duck_float.glb',
    priority: 'lobby',
    targetAxis: 'x', // Verified top-down: bill points -X!
    targetMeters: 3.55, // Multiplied by spec.scale; matches collider R = 1.68 * spec.scale!
    rotationY: -Math.PI / 2, // Maps -X -> -Z
    pivot: 'bottom',
    yOffset: 0.02,
    materialTune: { roughnessScale: 0.74, metalnessCap: 0.28, envMapIntensity: 1.18 },
    fallbackColor: 0xffcf26,
  },
  prop_polar_ice_crystals: {
    id: 'prop_polar_ice_crystals',
    url: './models/props/prop_polar_ice_crystals.glb',
    priority: 'lobby',
    targetAxis: 'y',
    targetMeters: 3.5,
    scaleMult: [0.86, 1.0, 0.86],
    rotationY: 0,
    pivot: 'bottom',
    yOffset: -0.1,
    // Lift overly dark metallic Tripo crystal bake into radiant candy-polar cyan without washing out snow base!
    materialTune: {
      roughnessScale: 0.65,
      metalnessCap: 0.2,
      envMapIntensity: 1.65,
      emissiveHex: 0x18b8e8,
      emissiveIntensity: 0.24,
    },
    fallbackColor: 0x67e8f9,
  },
  prop_polar_snowman: {
    id: 'prop_polar_snowman',
    url: './models/props/prop_polar_snowman.glb',
    priority: 'lobby',
    targetAxis: 'y',
    targetMeters: 4.5,
    rotationY: 0, // Both raw GLB & game snowman face +Z
    pivot: 'bottom',
    materialTune: { roughnessScale: 0.88, metalnessCap: 0.2, envMapIntensity: 1.05 },
    fallbackColor: 0xf8feff,
  },
  prop_polar_igloo: {
    id: 'prop_polar_igloo',
    url: './models/props/prop_polar_igloo.glb',
    priority: 'lobby',
    targetAxis: 'z',
    targetMeters: 5.4,
    rotationY: 0, // Both raw GLB & game igloo doorway face +Z
    pivot: 'bottom',
    materialTune: { roughnessScale: 0.9, metalnessCap: 0.18, envMapIntensity: 1.05 },
    fallbackColor: 0xf7feff,
  },
  prop_candy_lighthouse: {
    id: 'prop_candy_lighthouse',
    url: './models/props/prop_candy_lighthouse.glb',
    priority: 'course_near',
    targetAxis: 'y',
    targetMeters: 10.4,
    rotationY: 0,
    pivot: 'bottom',
    materialTune: { roughnessScale: 0.82, metalnessCap: 0.45, envMapIntensity: 1.15 },
    fallbackColor: 0xff476f,
  },
  prop_giant_popsicle: {
    id: 'prop_giant_popsicle',
    url: './models/props/prop_giant_popsicle.glb',
    priority: 'lobby',
    targetAxis: 'y',
    targetMeters: 5.5,
    rotationY: 0,
    pivot: 'bottom',
    yOffset: -0.25,
    materialTune: { roughnessScale: 0.74, metalnessCap: 0.25, envMapIntensity: 1.18 },
    fallbackColor: 0xff5c8a,
  },
  prop_gummy_fruit_cube: {
    id: 'prop_gummy_fruit_cube',
    url: './models/props/prop_gummy_fruit_cube.glb',
    priority: 'course_near',
    targetAxis: 'y',
    targetMeters: 3.25,
    rotationY: 0,
    pivot: 'bottom',
    materialTune: { roughnessScale: 0.72, metalnessCap: 0.25, envMapIntensity: 1.25 },
    fallbackColor: 0x38ef7d,
  },
  prop_beach_umbrella: {
    id: 'prop_beach_umbrella',
    url: './models/props/prop_beach_umbrella.glb',
    priority: 'lobby',
    targetAxis: 'y',
    targetMeters: 4.6,
    rotationY: 0,
    pivot: 'bottom',
    yOffset: -0.1,
    materialTune: { roughnessScale: 0.84, metalnessCap: 0.35, envMapIntensity: 1.08, preserveDoubleSided: true },
    fallbackColor: 0xff476f,
  },
};

export const ANIMAL_TO_MODEL_ID: Record<AnimalId, ModelAssetId> = {
  penguin: 'player_penguin',
  polar_bear: 'player_polar_bear',
  seal: 'player_seal',
  rubber_duck: 'player_rubber_duck',
};

export const WILDLIFE_TO_MODEL_ID: Record<PolarWildlifeKind, ModelAssetId> = {
  beluga: 'wildlife_beluga',
  harp_seal: 'wildlife_harp_seal',
  ringed_seal: 'wildlife_ringed_seal',
  penguin_walker: 'wildlife_penguin_walker',
};

export const SCENIC_PROP_TO_MODEL_ID: Partial<Record<ScenicPropKind, ModelAssetId>> = {
  polar_ice_crystals: 'prop_polar_ice_crystals',
  polar_snowman: 'prop_polar_snowman',
  giant_popsicle: 'prop_giant_popsicle',
  gummy_fruit_cube: 'prop_gummy_fruit_cube',
  candy_lighthouse: 'prop_candy_lighthouse',
  polar_igloo: 'prop_polar_igloo',
  beach_umbrella: 'prop_beach_umbrella',
  giant_duck_float: 'prop_giant_duck_float',
};
