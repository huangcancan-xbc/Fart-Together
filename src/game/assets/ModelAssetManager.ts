import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { disposeObject3DResources } from '../rendering/MaterialLibrary';
import { MODEL_MANIFEST, ModelAssetId, ModelAssetSpec, ModelLoadPriority } from './ModelManifest';

interface CachedModelTemplate {
  spec: ModelAssetSpec;
  prototype: THREE.Group;
  isSkinned: boolean;
}

export interface MountModelOptions {
  /** Extra uniform or per-axis instance scale multiplier on top of the manifest's normalized scale. */
  instanceScale?: number | [number, number, number];
  /** Override manifest's default yOffset (e.g. when reusing penguin_walker as a cliffside spectator at y=0). */
  yOffsetOverride?: number;
  /** Disable shadow casting for small or far decorative instances if desired. */
  castShadow?: boolean;
  /** Optional callback invoked once the GLB instance is mounted into `slot`. */
  onMounted?: (instance: THREE.Group) => void;
}

export interface ModelSlotHandle {
  /** Cancels pending hydration if the owning entity is disposed before the GLB finishes loading. */
  cancel: () => void;
}

/**
 * Centralized, High-Performance GLB Asset Manager:
 * - **Promise Deduplication**: 18 walruses or 11 water mines trigger only ONE network fetch & parse.
 * - **GPU Resource Sharing**: All cloned instances share cached BufferGeometries, Materials & Textures
 *   (`userData.sharedCached = true`), minimizing VRAM & draw setup overhead.
 * - **Skeleton Safety**: Skinned characters clone cleanly via `SkeletonUtils.clone` with frustum culling disabled.
 * - **Progressive Lazy Preloading**: Loads Lobby assets immediately, streams Course assets asynchronously
 *   in idle batches, and defers non-selected characters / poop strictly on demand.
 */
class ModelAssetManager {
  private loader = new GLTFLoader();
  private cache = new Map<ModelAssetId, CachedModelTemplate>();
  private inflight = new Map<ModelAssetId, Promise<CachedModelTemplate | null>>();
  private failed = new Set<ModelAssetId>();
  private preloadStarted = new Set<ModelLoadPriority>();

  /** Returns true when a model template is already parsed and cached in RAM/GPU. */
  isLoaded(id: ModelAssetId): boolean {
    return this.cache.has(id);
  }

  /** Summary metrics for debugging, HUD stats, and automated verification. */
  getStats(): { loadedCount: number; failedCount: number; totalManifest: number } {
    return {
      loadedCount: this.cache.size,
      failedCount: this.failed.size,
      totalManifest: Object.keys(MODEL_MANIFEST).length,
    };
  }

  /**
   * Triggers non-blocking background preloading for a priority tier (`'lobby'` or `'course_near'`).
   * Uses tiny staggered batches for `'course_near'` so active gameplay stays locked at 60 FPS.
   */
  preloadPriority(priority: ModelLoadPriority): void {
    if (this.preloadStarted.has(priority)) return;
    this.preloadStarted.add(priority);

    const ids = (Object.keys(MODEL_MANIFEST) as ModelAssetId[]).filter(
      (id) => MODEL_MANIFEST[id].priority === priority
    );

    if (priority === 'lobby') {
      for (const id of ids) {
        void this.loadTemplate(id);
      }
      return;
    }

    // Stream background course assets gently (2 at a time) to avoid decode hitches during play
    const queue = [...ids];
    const pump = () => {
      const batch = queue.splice(0, 2);
      if (batch.length === 0) return;
      Promise.all(batch.map((id) => this.loadTemplate(id))).finally(() => {
        if (queue.length > 0) {
          setTimeout(pump, 60);
        }
      });
    };
    setTimeout(pump, 180);
  }

  /**
   * Loads, normalizes, PBR-tunes, and caches a GLB prototype once. Concurrent calls share one Promise.
   */
  loadTemplate(id: ModelAssetId): Promise<CachedModelTemplate | null> {
    const cached = this.cache.get(id);
    if (cached) return Promise.resolve(cached);
    if (this.failed.has(id)) return Promise.resolve(null);

    const pending = this.inflight.get(id);
    if (pending) return pending;

    const spec = MODEL_MANIFEST[id];
    const promise = this.loader
      .loadAsync(spec.url)
      .then((gltf) => {
        const built = this.buildNormalizedPrototype(gltf.scene, spec);
        this.cache.set(id, built);
        this.inflight.delete(id);
        return built;
      })
      .catch((err) => {
        console.warn(`[ModelAssetManager] Failed to load "${id}" (${spec.url}), keeping fallback:`, err);
        this.failed.add(id);
        this.inflight.delete(id);
        return null;
      });

    this.inflight.set(id, promise);
    return promise;
  }

  /**
   * Synchronously instantiates a cached model (or returns `null` if not yet cached).
   * Static meshes share 100% of geometries & textures; skinned meshes clone safely via SkeletonUtils.
   */
  instantiateIfCached(id: ModelAssetId, options: MountModelOptions = {}): THREE.Group | null {
    const tpl = this.cache.get(id);
    if (!tpl) return null;
    return this.cloneFromTemplate(tpl, options);
  }

  /**
   * Progressively hydrates a `slot` Group with the specified GLB model:
   * - If already cached: swaps synchronously on the same tick (0ms flash!).
   * - Otherwise: keeps any fallback proxy children already inside `slot` until download completes,
   *   then disposes the temporary fallback cleanly and attaches the normalized GLB instance.
   */
  mountIntoSlot(slot: THREE.Group, id: ModelAssetId, options: MountModelOptions = {}): ModelSlotHandle {
    let cancelled = false;

    const applyInstance = (instance: THREE.Group) => {
      if (cancelled) return;
      // Cleanly remove & dispose temporary fallback proxy children (cached assets are never touched!)
      while (slot.children.length > 0) {
        const child = slot.children[0];
        slot.remove(child);
        disposeObject3DResources(child);
      }
      slot.add(instance);
      options.onMounted?.(instance);
    };

    const syncInst = this.instantiateIfCached(id, options);
    if (syncInst) {
      applyInstance(syncInst);
      return { cancel: () => { cancelled = true; } };
    }

    void this.loadTemplate(id).then((tpl) => {
      if (cancelled || !tpl) return;
      applyInstance(this.cloneFromTemplate(tpl, options));
    });

    return {
      cancel: () => {
        cancelled = true;
      },
    };
  }

  private cloneFromTemplate(tpl: CachedModelTemplate, options: MountModelOptions): THREE.Group {
    const wrapper = new THREE.Group();
    wrapper.name = `glb_${tpl.spec.id}`;

    const cloned = tpl.isSkinned
      ? (SkeletonUtils.clone(tpl.prototype) as THREE.Group)
      : (tpl.prototype.clone(true) as THREE.Group);

    // Ensure shadow settings & frustum culling flags are cleanly applied per instance
    const castShadow = options.castShadow ?? true;
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = true;
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          mesh.frustumCulled = false;
        }
      }
    });

    wrapper.add(cloned);

    if (options.instanceScale !== undefined) {
      if (typeof options.instanceScale === 'number') {
        wrapper.scale.setScalar(options.instanceScale);
      } else {
        wrapper.scale.set(options.instanceScale[0], options.instanceScale[1], options.instanceScale[2]);
      }
    }

    const yOff = options.yOffsetOverride ?? tpl.spec.yOffset ?? 0;
    if (yOff !== 0) {
      wrapper.position.y = yOff;
    }

    return wrapper;
  }

  private buildNormalizedPrototype(rawScene: THREE.Group, spec: ModelAssetSpec): CachedModelTemplate {
    let isSkinned = Boolean(spec.hasSkeleton);

    // 1. Tag every geometry & material as sharedCached + apply Candy-Polar PBR harmonization
    const tune = spec.materialTune;
    rawScene.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        isSkinned = true;
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.geometry) {
          mesh.geometry.userData.sharedCached = true;
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        for (const mat of mats) {
          if (!mat) continue;
          mat.userData.sharedCached = true;
          if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            const std = mat as THREE.MeshStandardMaterial;
            // Enforce safe roughness floor & gentle candy-vinyl luster compatible with D3D11 ACES + Bloom
            if (tune?.roughnessScale !== undefined) {
              std.roughness = THREE.MathUtils.clamp(std.roughness * tune.roughnessScale, 0.14, 1.0);
            }
            if (tune?.metalnessCap !== undefined) {
              std.metalness = Math.min(std.metalness, tune.metalnessCap);
            }
            if (tune?.envMapIntensity !== undefined) {
              std.envMapIntensity = tune.envMapIntensity;
            }
            if (tune?.emissiveHex !== undefined) {
              std.emissive.setHex(tune.emissiveHex);
              std.emissiveIntensity = tune.emissiveIntensity ?? 0.2;
            }
            // Tripo exports doubleSided=true on solid watertight meshes; FrontSide is cleaner & faster
            // unless preserveDoubleSided is explicitly requested (e.g., thin umbrella canopies).
            if (!tune?.preserveDoubleSided) {
              std.side = THREE.FrontSide;
            }
            std.needsUpdate = true;
          }
        }
      }
    });

    // 2. Compute raw bounding box in bind pose before wrapping
    rawScene.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(rawScene);
    const rawSize = new THREE.Vector3();
    const rawCenter = new THREE.Vector3();
    rawBox.getSize(rawSize);
    rawBox.getCenter(rawCenter);

    let axisExtent = 1;
    if (spec.targetAxis === 'x') axisExtent = Math.max(rawSize.x, 0.001);
    else if (spec.targetAxis === 'y') axisExtent = Math.max(rawSize.y, 0.001);
    else if (spec.targetAxis === 'z') axisExtent = Math.max(rawSize.z, 0.001);
    else axisExtent = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);

    const baseScale = spec.targetMeters / axisExtent;
    const [mx, my, mz] = spec.scaleMult ?? [1, 1, 1];

    // 3. Pivot offset in raw coordinates before rotation & scaling
    let pivotY = rawBox.min.y;
    if (spec.pivot === 'center') {
      pivotY = rawCenter.y;
    } else if (typeof spec.pivot === 'object') {
      pivotY = rawBox.min.y + rawSize.y * spec.pivot.yFraction;
    }

    // Center X/Z around 0 and align pivotY to 0 inside an inner pivot container
    const pivotGroup = new THREE.Group();
    pivotGroup.name = `pivot_${spec.id}`;
    rawScene.position.set(-rawCenter.x, -pivotY, -rawCenter.z);
    pivotGroup.add(rawScene);

    // Apply uniform + optional proportion scaling in raw orientation BEFORE rotating to game forward
    // so scaleMult `[sx, sy, sz]` maps cleanly to model's natural axes, or after rotation?
    // Applying rotation FIRST then scaleMult lets scaleMult operate in game-aligned axes (width, height, depth)!
    const orientedGroup = new THREE.Group();
    orientedGroup.name = `oriented_${spec.id}`;
    pivotGroup.rotation.y = spec.rotationY;
    orientedGroup.add(pivotGroup);
    orientedGroup.scale.set(baseScale * mx, baseScale * my, baseScale * mz);

    return {
      spec,
      prototype: orientedGroup,
      isSkinned,
    };
  }
}

export const modelAssets = new ModelAssetManager();

/**
 * Ultra-lightweight stylized candy proxy shown ONLY for the ~30-80ms while a GLB streams in
 * (or in headless/offline tests without static model files). Immediately disposed upon GLB mount!
 */
export function createCandyFallbackProxy(
  colorHex: number,
  radius: number,
  height: number,
  centered = false
): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.25,
    metalness: 0.05,
  });
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(Math.max(0.2, radius * 0.68), Math.max(0.15, height - radius * 1.1), 8, 12),
    mat
  );
  body.position.y = centered ? 0 : height * 0.5;
  body.castShadow = true;
  g.add(body);
  return g;
}
