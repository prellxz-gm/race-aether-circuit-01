// Aether Circuit — the sky-track. One job: the track's shape, its two alternate
// routes, boost pads, energy gates and checkpoints. The track is a closed
// Catmull-Rom loop floating above a dusk city; between junctions J1 and J2 it
// splits into an upper sky-bridge (longer, three boost pads) and a lower
// technical cut (shorter, narrower, one pad). Both branches rejoin at J2 and
// pass the same checkpoints, so the route choice is strategy, not a shortcut.
import { TRACK } from './config.js';

// Control points of the main loop, clockwise from the start straight.
const LOOP_POINTS = [
  [700, 1400], [1200, 1430], [1750, 1410], [2150, 1280], [2320, 1020],
  [2280, 720], [2050, 520], [1700, 410], [1300, 380], [950, 400],
  [620, 520], [420, 760], [380, 1060], [480, 1300],
];

// Junction targets on the top straight; the split replaces the loop between them.
const J1_TARGET = [1560, 405];
const J2_TARGET = [1010, 395];

// Upper sky-bridge: arcs high over the void. Lower cut: dips down, tighter.
const UPPER_POINTS = [[1560, 405], [1420, 210], [1240, 130], [1080, 190], [1010, 395]];
const LOWER_POINTS = [[1560, 405], [1440, 560], [1260, 630], [1120, 570], [1010, 395]];

function catmullRom(points, closed, samplesPerSpan) {
  const out = [];
  const n = points.length;
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i += 1) {
    const p0 = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const p3 = points[closed ? (i + 2) % n : Math.min(n - 1, i + 2)];
    for (let s = 0; s < samplesPerSpan; s += 1) {
      const t = s / samplesPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  return out;
}

function nearestIndex(points, target) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < points.length; i += 1) {
    const dx = points[i][0] - target[0];
    const dy = points[i][1] - target[1];
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

// A dense polyline with per-point cumulative length and unit tangents.
function densify(points, halfWidth) {
  const pts = points.map((p) => ({ x: p[0], y: p[1], halfWidth }));
  let length = 0;
  for (let i = 1; i < pts.length; i += 1) {
    length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    pts[i].dist = length;
  }
  pts[0].dist = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const m = Math.hypot(dx, dy) || 1;
    pts[i].tx = dx / m;
    pts[i].ty = dy / m;
    pts[i].nx = -pts[i].ty;
    pts[i].ny = pts[i].tx;
  }
  return { points: pts, length };
}

export function buildTrack() {
  const loop = catmullRom(LOOP_POINTS, true, 14);
  const i1 = nearestIndex(loop, J1_TARGET);
  const i2 = nearestIndex(loop, J2_TARGET);
  // Start/finish sits on the bottom straight, index 0 of the loop is near it.
  const startIndex = nearestIndex(loop, [700, 1400]);

  // Pre-split: start -> J1. Post-split: J2 -> start (wrapping around the loop).
  const prePts = [];
  for (let i = startIndex; i !== i1; i = (i + 1) % loop.length) prePts.push(loop[i]);
  prePts.push(loop[i1]);
  const postPts = [];
  for (let i = i2; i !== startIndex; i = (i + 1) % loop.length) postPts.push(loop[i]);
  postPts.push(loop[startIndex]);

  const pre = densify(prePts, TRACK.mainHalfWidth);
  const upper = densify(catmullRom(UPPER_POINTS, false, 16), TRACK.upperHalfWidth);
  const lower = densify(catmullRom(LOWER_POINTS, false, 16), TRACK.lowerHalfWidth);
  const post = densify(postPts, TRACK.mainHalfWidth);

  const branches = {
    upper: { path: upper, halfWidth: TRACK.upperHalfWidth, pads: [0.22, 0.5, 0.78] },
    lower: { path: lower, halfWidth: TRACK.lowerHalfWidth, pads: [0.5] },
  };

  // Boost pads on the shared sections, by fraction of that section.
  const sharedPads = [
    { section: 'pre', at: 0.55 },
    { section: 'post', at: 0.3 },
    { section: 'post', at: 0.72 },
  ];

  return {
    loop: densify(loop, TRACK.mainHalfWidth),
    pre,
    post,
    branches,
    sharedPads,
    startIndex,
    junction1: { x: loop[i1][0], y: loop[i1][1] },
    junction2: { x: loop[i2][0], y: loop[i2][1] },
    // Checkpoint fractions of a full route (either branch): finish, pre, J1,
    // branch middle, J2, post, post, finish approach.
    checkpointFractions: [0.0, 0.16, 0.30, 0.5, 0.66, 0.8, 0.93],
  };
}

// A ship's route: pre + chosen branch + post, as one distance-indexed path.
export function buildRoute(track, branch) {
  const sections = [
    { path: track.pre, halfWidth: TRACK.mainHalfWidth },
    { path: track.branches[branch].path, halfWidth: track.branches[branch].halfWidth },
    { path: track.post, halfWidth: TRACK.mainHalfWidth },
  ];
  const points = [];
  let length = 0;
  for (const section of sections) {
    for (const p of section.path.points) {
      points.push({ x: p.x, y: p.y, tx: p.tx, ty: p.ty, nx: p.nx, ny: p.ny, halfWidth: section.halfWidth, dist: length + p.dist });
    }
    length += section.path.length;
  }
  return { points, length, branch };
}

// Nearest point on a route to (x, y), searching a window around a hint index
// so the query stays O(window) and stable when the ship moves forward.
export function nearestOnRoute(route, x, y, hint) {
  const pts = route.points;
  const n = pts.length;
  let best = hint;
  let bestD = Infinity;
  const window = 60;
  for (let k = -window; k <= window; k += 1) {
    const i = (hint + k + n) % n;
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  // If the window lost the ship (teleport / first frame), fall back to a full scan.
  if (bestD > 400 * 400) {
    for (let i = 0; i < n; i += 1) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  const p = pts[best];
  const offX = x - p.x;
  const offY = y - p.y;
  return {
    index: best,
    dist: p.dist,
    lateral: offX * p.nx + offY * p.ny,
    along: offX * p.tx + offY * p.ty,
    distance: Math.sqrt(bestD),
    halfWidth: p.halfWidth,
    point: p,
  };
}

// Point on a route at a given distance (for grid placement, gates, pads).
export function pointAtDistance(route, distance) {
  const pts = route.points;
  const d = ((distance % route.length) + route.length) % route.length;
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].dist < d) lo = mid + 1; else hi = mid;
  }
  const i = Math.max(1, lo);
  const a = pts[i - 1];
  const b = pts[i];
  const span = (b.dist - a.dist) || 1;
  const t = Math.min(1, Math.max(0, (d - a.dist) / span));
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny,
    halfWidth: a.halfWidth,
  };
}
