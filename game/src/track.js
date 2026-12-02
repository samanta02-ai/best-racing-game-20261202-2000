// The circuit: a closed Catmull-Rom spline through the control points, cut
// into TRACK_SAMPLES evenly spaced samples. Each sample knows its position,
// the road direction there, and how sharply the road bends, so the physics
// can tell on-track from off-track, the AI can aim ahead, and the renderer
// can paint kerbs only where the road actually turns.

import { TRACK_HALF, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

/** One Catmull-Rom segment between p1 and p2, with p0/p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Build the sampled centreline once; every lookup below reads these arrays. */
export function buildTrack() {
  const points = TRACK_POINTS;
  const count = points.length;
  // Dense raw samples first, then resample to even spacing.
  const raw = [];
  const perSegment = 40;
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let k = 0; k < perSegment; k += 1) raw.push(catmullRom(p0, p1, p2, p3, k / perSegment));
  }
  // Cumulative length, then even samples.
  const cum = [0];
  for (let i = 1; i <= raw.length; i += 1) cum.push(cum[i - 1] + distance(raw[i - 1], raw[i % raw.length]));
  const total = cum[raw.length];
  const samples = [];
  let cursor = 0;
  for (let s = 0; s < TRACK_SAMPLES; s += 1) {
    const target = (s / TRACK_SAMPLES) * total;
    while (cursor < raw.length - 1 && cum[cursor + 1] < target) cursor += 1;
    const segLen = cum[cursor + 1] - cum[cursor] || 1;
    const f = (target - cum[cursor]) / segLen;
    const a = raw[cursor];
    const b = raw[(cursor + 1) % raw.length];
    samples.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  // Direction (unit tangent) and bend (turn per sample, radians) per sample.
  const angle = [];
  const bend = [];
  for (let s = 0; s < TRACK_SAMPLES; s += 1) {
    const a = samples[s];
    const b = samples[(s + 1) % TRACK_SAMPLES];
    angle.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  for (let s = 0; s < TRACK_SAMPLES; s += 1) {
    let d = angle[(s + 1) % TRACK_SAMPLES] - angle[s];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    bend.push(Math.abs(d));
  }
  return { samples, angle, bend, length: total, count: TRACK_SAMPLES };
}

/**
 * The sample nearest to (x, y), searched only around `hint` (a car moves a
 * few samples per step, so a window of +-48 is plenty and keeps this cheap).
 * Returns { index, dist }.
 */
export function nearestSample(track, x, y, hint) {
  const n = track.count;
  const window = 48;
  let best = hint;
  let bestDist = Infinity;
  for (let o = -window; o <= window; o += 1) {
    const i = (((hint + o) % n) + n) % n;
    const s = track.samples[i];
    const d = (s[0] - x) * (s[0] - x) + (s[1] - y) * (s[1] - y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestDist) };
}

/** True when (x, y) is on the asphalt (within half width plus a small margin). */
export function isOnTrack(track, x, y, hint) {
  return nearestSample(track, x, y, hint).dist <= TRACK_HALF + 4;
}
