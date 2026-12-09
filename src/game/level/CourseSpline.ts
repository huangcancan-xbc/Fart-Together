import { TerrainZoneType } from '../../types/game';

export interface SplineControlNode {
  x: number;
  y: number;
  z: number;
  halfWidth: number;
  zone: TerrainZoneType;
  sectionLabel: string;
}

export interface SpineSample {
  index: number;
  /** Cumulative arc length in meters from start. */
  s: number;
  x: number;
  y: number;
  z: number;
  /** Unit forward tangent along the course in XZ plane. */
  tx: number;
  tz: number;
  /** Unit right normal in XZ plane: (nx, nz) = (-tz, tx). */
  nx: number;
  nz: number;
  halfWidth: number;
  zone: TerrainZoneType;
  sectionLabel: string;
}

export interface SplineProjection {
  sample: SpineSample;
  s: number;
  progress: number;
  /** Signed lateral distance from centerline (+ right, - left). */
  lateralOffset: number;
  distSq: number;
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/**
 * Fritsch-Carlson monotonic cubic Hermite interpolation for vertical track elevation:
 * - 100% flat on level plateaus (zero overshoot or vertical wave!)
 * - Silky C1 smooth tangent entry & crest on every steep ramp & mega-slide (zero angular kinks!)
 */
function monotonicHermite(y0: number, y1: number, y2: number, y3: number, t: number): number {
  const d0 = y1 - y0;
  const d1 = y2 - y1;
  const d2 = y3 - y2;

  const m1 = d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1);
  const m2 = d1 * d2 <= 0 ? 0 : (2 * d1 * d2) / (d1 + d2);

  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  return h00 * y1 + h10 * m1 + h01 * y2 + h11 * m2;
}

/**
 * Smooth Catmull-Rom parametric course spine supporting varying widths,
 * S-curves, split ring islands, wide open lakes, gentle slopes, and crescent bays.
 */
export class CourseSpline {
  readonly samples: SpineSample[];
  readonly totalLength: number;
  readonly finishS: number;

  constructor(nodes: SplineControlNode[], stepsPerSpan = 10, finishMarginMeters = 12) {
    const raw: Array<{
      x: number;
      y: number;
      z: number;
      halfWidth: number;
      zone: TerrainZoneType;
      sectionLabel: string;
    }> = [];

    for (let i = 0; i < nodes.length - 1; i++) {
      const n0 = nodes[Math.max(0, i - 1)];
      const n1 = nodes[i];
      const n2 = nodes[i + 1];
      const n3 = nodes[Math.min(nodes.length - 1, i + 2)];

      const steps = i === nodes.length - 2 ? stepsPerSpan + 1 : stepsPerSpan;
      for (let k = 0; k < steps; k++) {
        const t = k / stepsPerSpan;
        const x = catmullRom(n0.x, n1.x, n2.x, n3.x, t);
        // C1 monotonic Hermite Y: flat plateaus stay dead-level while steep ramps curve without sharp kinks!
        const y = monotonicHermite(n0.y, n1.y, n2.y, n3.y, t);
        const z = catmullRom(n0.z, n1.z, n2.z, n3.z, t);
        // Smoothstep width interpolation for graceful wide-to-narrow transitions
        const smoothT = t * t * (3 - 2 * t);
        const halfWidth = n1.halfWidth + (n2.halfWidth - n1.halfWidth) * smoothT;
        const activeNode = t < 0.5 ? n1 : n2;
        raw.push({
          x,
          y,
          z,
          halfWidth,
          zone: activeNode.zone,
          sectionLabel: activeNode.sectionLabel,
        });
      }
    }

    const samples: SpineSample[] = [];
    let accS = 0;
    for (let i = 0; i < raw.length; i++) {
      const cur = raw[i];
      if (i > 0) {
        const prev = raw[i - 1];
        accS += Math.hypot(cur.x - prev.x, cur.z - prev.z);
      }
      const prevPt = raw[Math.max(0, i - 1)];
      const nextPt = raw[Math.min(raw.length - 1, i + 1)];
      const dx = nextPt.x - prevPt.x;
      const dz = nextPt.z - prevPt.z;
      const len = Math.hypot(dx, dz) || 1;
      const tx = dx / len;
      const tz = dz / len;
      // Right-hand perpendicular vector on XZ when looking along (tx, tz) with Y up:
      // cross((tx, 0, tz), (0, 1, 0)) = (-tz, 0, tx)
      const nx = -tz;
      const nz = tx;

      samples.push({
        index: i,
        s: accS,
        x: cur.x,
        y: cur.y,
        z: cur.z,
        tx,
        tz,
        nx,
        nz,
        halfWidth: cur.halfWidth,
        zone: cur.zone,
        sectionLabel: cur.sectionLabel,
      });
    }

    this.samples = samples;
    this.totalLength = accS;
    this.finishS = Math.max(10, accS - finishMarginMeters);
  }

  sampleAtS(targetS: number): SpineSample {
    const s = Math.max(0, Math.min(this.totalLength, targetS));
    for (let i = 0; i < this.samples.length - 1; i++) {
      const a = this.samples[i];
      const b = this.samples[i + 1];
      if (s <= b.s) {
        const span = Math.max(1e-4, b.s - a.s);
        const t = (s - a.s) / span;
        const tx = a.tx + (b.tx - a.tx) * t;
        const tz = a.tz + (b.tz - a.tz) * t;
        const tLen = Math.hypot(tx, tz) || 1;
        const utx = tx / tLen;
        const utz = tz / tLen;
        return {
          index: i,
          s,
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          z: a.z + (b.z - a.z) * t,
          tx: utx,
          tz: utz,
          nx: -utz,
          nz: utx,
          halfWidth: a.halfWidth + (b.halfWidth - a.halfWidth) * t,
          zone: t < 0.5 ? a.zone : b.zone,
          sectionLabel: t < 0.5 ? a.sectionLabel : b.sectionLabel,
        };
      }
    }
    return this.samples[this.samples.length - 1];
  }

  /**
   * Computes a world point at arc-length `s` and signed lateral offset `lat` (+ right, - left).
   */
  pointAt(s: number, lateralOffset = 0, yOffset = 0): [number, number, number] {
    const sample = this.sampleAtS(s);
    return [
      sample.x + sample.nx * lateralOffset,
      sample.y + yOffset,
      sample.z + sample.nz * lateralOffset,
    ];
  }

  /**
   * Projects an arbitrary world (x, z) point onto the closest course spine station.
   */
  project(x: number, z: number): SplineProjection {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.samples.length; i++) {
      const sp = this.samples[i];
      const dx = x - sp.x;
      const dz = z - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }

    const sp = this.samples[bestIdx];
    const dx = x - sp.x;
    const dz = z - sp.z;
    const along = dx * sp.tx + dz * sp.tz;
    const s = Math.max(0, Math.min(this.totalLength, sp.s + along));
    const lateralOffset = dx * sp.nx + dz * sp.nz;

    return {
      sample: sp,
      s,
      progress: Math.max(0, Math.min(1, s / this.finishS)),
      lateralOffset,
      distSq: bestDistSq,
    };
  }
}
