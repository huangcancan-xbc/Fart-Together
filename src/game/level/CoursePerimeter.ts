import { LevelDefinition } from './LevelTypes';
import { CourseSpline, SpineSample } from './CourseSpline';

export interface PerimeterFrame {
  /** Exact inner track/pond edge position (ice deck ends here). */
  x: number;
  y: number;
  z: number;
  /** Unit travel tangent along the continuous perimeter loop (XZ). */
  tx: number;
  tz: number;
  /** Unit horizontal outward normal pointing away from the navigable water/ice lane. */
  outX: number;
  outZ: number;
  /** Cumulative arc length along the continuous perimeter (meters). */
  arcLen: number;
}

export interface WallSampleFrame {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  /** Horizontal normal pointing INWARD from the wall toward the navigable track. */
  inX: number;
  inZ: number;
  /** Horizontal normal pointing OUTWARD from the track into the bank. */
  outX: number;
  outZ: number;
  halfWidth: number;
  s: number;
}

/**
 * Samples the exact inner curb edge frame on the left (-1) or right (+1) bank at arc-length `s`.
 * Shared identically by CourseScenery (banks/rails), ObstacleFactory (curved spikes), & ObstaclePhysics!
 */
export function sampleWallFrame(spline: CourseSpline, s: number, side: -1 | 1): WallSampleFrame {
  const sp = spline.sampleAtS(s);
  const outX = sp.nx * side;
  const outZ = sp.nz * side;
  return {
    x: sp.x + outX * sp.halfWidth,
    y: sp.y,
    z: sp.z + outZ * sp.halfWidth,
    tx: sp.tx,
    tz: sp.tz,
    inX: -outX,
    inZ: -outZ,
    outX,
    outZ,
    halfWidth: sp.halfWidth,
    s: sp.s,
  };
}

function evalHermite2D(
  p0x: number,
  p0z: number,
  t0x: number,
  t0z: number,
  p1x: number,
  p1z: number,
  t1x: number,
  t1z: number,
  u: number
): [number, number] {
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return [
    h00 * p0x + h10 * t0x + h01 * p1x + h11 * t1x,
    h00 * p0z + h10 * t0z + h01 * p1z + h11 * t1z,
  ];
}

function clampMonotonicEdge(samples: SpineSample[], side: -1 | 1, startIdx: number): Array<{ x: number; y: number; z: number }> {
  const pts: Array<{ x: number; y: number; z: number }> = [];
  for (let i = startIdx; i < samples.length; i++) {
    const sp = samples[i];
    const ex = sp.x + sp.nx * side * sp.halfWidth;
    const ez = sp.z + sp.nz * side * sp.halfWidth;
    if (pts.length > 0) {
      const prev = pts[pts.length - 1];
      const dx = ex - prev.x;
      const dz = ez - prev.z;
      // Guard against tiny inner-curve pinch fold-backs by projecting forward along local tangent if needed
      const fwd = dx * sp.tx + dz * sp.tz;
      if (fwd < 0.05 && Math.hypot(dx, dz) < 4.5) {
        continue;
      }
    }
    pts.push({ x: ex, y: sp.y, z: ez });
  }
  return pts;
}

/**
 * Builds ONE mathematically continuous, clip-free perimeter curve wrapping:
 *   Finish Left -> Left Track Bank -> Smooth Pond Tangent Fillet ->
 *   Circular Starting Round Pond Arc (West -> Back -> East) ->
 *   Smooth Pond Tangent Fillet -> Right Track Bank -> Finish Right.
 *
 * Zero crossing tubes, zero protruding stub ends, and 100% shared between visuals & physics!
 */
export function buildCoursePerimeterFrames(level: LevelDefinition): PerimeterFrame[] {
  const samples = level.spline.samples;
  const pond = level.startPond;

  // Start track banks right at START arch neck (z <= 8.2) so smooth fillets seamlessly join the circular pond!
  const trackJoinZ = 8.2;
  let startIdx = 0;
  for (let i = 0; i < samples.length; i++) {
    if (samples[i].z <= trackJoinZ) {
      startIdx = i;
      break;
    }
  }

  const leftTrackForward = clampMonotonicEdge(samples, -1, startIdx);
  const rightTrackForward = clampMonotonicEdge(samples, 1, startIdx);

  const pondR = pond.radius;
  const cx = pond.center[0];
  const cz = pond.center[2];
  // Opening angle facing North (-Z) wide enough to meet the START gate neck smoothly without pinching
  const gapHalfAng = 0.64;
  const aLeft = Math.PI * 1.5 - gapHalfAng; // NW junction
  const aRight = -Math.PI * 0.5 + gapHalfAng; // NE junction

  const pondLeftX = cx + Math.cos(aLeft) * pondR;
  const pondLeftZ = cz + Math.sin(aLeft) * pondR;
  // Travel direction along circle as angle decreases from aLeft -> PI -> PI/2 -> 0 -> aRight: (sin a, -cos a)
  const pondLeftTx = Math.sin(aLeft);
  const pondLeftTz = -Math.cos(aLeft);

  const pondRightX = cx + Math.cos(aRight) * pondR;
  const pondRightZ = cz + Math.sin(aRight) * pondR;
  const pondRightTx = Math.sin(aRight);
  const pondRightTz = -Math.cos(aRight);

  const rawPts: Array<{ x: number; y: number; z: number }> = [];

  // 1. Left bank descending from Finish -> START neck (reversed so loop travels continuously CCW!)
  for (let i = leftTrackForward.length - 1; i >= 0; i--) {
    rawPts.push(leftTrackForward[i]);
  }

  // 2. Smooth Hermite cubic fillet: Left track neck -> NW Circular Pond tangent!
  const pTrackL = leftTrackForward[0];
  const pTrackLNext = leftTrackForward[Math.min(1, leftTrackForward.length - 1)];
  let trackLTx = pTrackL.x - pTrackLNext.x;
  let trackLTz = pTrackL.z - pTrackLNext.z;
  const tLLen = Math.hypot(trackLTx, trackLTz) || 1;
  trackLTx /= tLLen;
  trackLTz /= tLLen;

  const filletLenL = Math.hypot(pondLeftX - pTrackL.x, pondLeftZ - pTrackL.z) * 0.78;
  const filletSteps = 10;
  for (let k = 1; k < filletSteps; k++) {
    const u = k / filletSteps;
    const [fx, fz] = evalHermite2D(
      pTrackL.x,
      pTrackL.z,
      trackLTx * filletLenL,
      trackLTz * filletLenL,
      pondLeftX,
      pondLeftZ,
      pondLeftTx * filletLenL,
      pondLeftTz * filletLenL,
      u
    );
    rawPts.push({ x: fx, y: 0, z: fz });
  }

  // 3. Circular Starting Round Pond arc: NW -> West -> South (Back) -> East -> NE
  const pondArcSteps = 44;
  for (let k = 0; k <= pondArcSteps; k++) {
    const a = aLeft + ((aRight - aLeft) * k) / pondArcSteps;
    rawPts.push({
      x: cx + Math.cos(a) * pondR,
      y: 0,
      z: cz + Math.sin(a) * pondR,
    });
  }

  // 4. Smooth Hermite cubic fillet: NE Circular Pond tangent -> Right track neck!
  const pTrackR = rightTrackForward[0];
  const pTrackRNext = rightTrackForward[Math.min(1, rightTrackForward.length - 1)];
  let trackRTx = pTrackRNext.x - pTrackR.x;
  let trackRTz = pTrackRNext.z - pTrackR.z;
  const tRLen = Math.hypot(trackRTx, trackRTz) || 1;
  trackRTx /= tRLen;
  trackRTz /= tRLen;

  const filletLenR = Math.hypot(pTrackR.x - pondRightX, pTrackR.z - pondRightZ) * 0.78;
  for (let k = 1; k < filletSteps; k++) {
    const u = k / filletSteps;
    const [fx, fz] = evalHermite2D(
      pondRightX,
      pondRightZ,
      pondRightTx * filletLenR,
      pondRightTz * filletLenR,
      pTrackR.x,
      pTrackR.z,
      trackRTx * filletLenR,
      trackRTz * filletLenR,
      u
    );
    rawPts.push({ x: fx, y: 0, z: fz });
  }

  // 5. Right bank ascending from START neck -> Finish!
  for (let i = 0; i < rightTrackForward.length; i++) {
    rawPts.push(rightTrackForward[i]);
  }

  // Compute smooth horizontal tangents, outward normals (-tz, tx), and cumulative arc length!
  const frames: PerimeterFrame[] = [];
  let accLen = 0;
  for (let i = 0; i < rawPts.length; i++) {
    const cur = rawPts[i];
    if (i > 0) {
      const prev = rawPts[i - 1];
      accLen += Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
    }
    const pPrev = rawPts[Math.max(0, i - 1)];
    const pNext = rawPts[Math.min(rawPts.length - 1, i + 1)];
    const dx = pNext.x - pPrev.x;
    const dz = pNext.z - pPrev.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    // Verified CCW outward horizontal normal: (-tz, tx) points strictly outward around the ENTIRE loop!
    frames.push({
      x: cur.x,
      y: cur.y,
      z: cur.z,
      tx,
      tz,
      outX: -tz,
      outZ: tx,
      arcLen: accLen,
    });
  }

  return frames;
}
