// Midnight Asphalt — track geometry and track drawing.
// One job: turn control points into a drivable centreline, and draw the
// circuit (asphalt, curbs, start line, floodlights, runoff props).

import { PALETTE, SAMPLE_STEP, TRACK_WIDTH } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample a closed Catmull-Rom spline through `points` every ~step metres.
// Returns samples {x, y, angle, dist, curvature} plus the total length.
export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const raw = [];
  const SEGMENTS = 24; // spline steps per control span
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SEGMENTS; s++) {
      raw.push(catmullRom(p0, p1, p2, p3, s / SEGMENTS));
    }
  }
  // Resample at even spacing so distance along the track is uniform:
  // walk the raw polyline and interpolate a point every SAMPLE_STEP.
  const totalRaw = raw.length;
  const cum = [0];
  for (let i = 1; i <= totalRaw; i++) {
    const p = raw[i % totalRaw];
    const q = raw[(i - 1) % totalRaw];
    cum.push(cum[i - 1] + Math.hypot(p[0] - q[0], p[1] - q[1]));
  }
  const totalLen = cum[totalRaw];
  const sampleCount = Math.max(8, Math.round(totalLen / SAMPLE_STEP));
  const samples = [];
  for (let k = 0; k < sampleCount; k++) {
    const d = (k / sampleCount) * totalLen;
    let i = 0;
    while (i < totalRaw - 1 && cum[i + 1] < d) i++;
    const segLen = cum[i + 1] - cum[i];
    const f = segLen > 0 ? (d - cum[i]) / segLen : 0;
    const a = raw[i % totalRaw];
    const b = raw[(i + 1) % totalRaw];
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, angle: 0, dist: d, curvature: 0 });
  }
  const step = totalLen / sampleCount; // exact metres between samples
  // Heading per sample, from the next sample on the loop.
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  const length = totalLen;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    let dAngle = b.angle - a.angle;
    while (dAngle > Math.PI) dAngle -= 2 * Math.PI;
    while (dAngle < -Math.PI) dAngle += 2 * Math.PI;
    const span = samples[i].dist - a.dist + (a.dist > samples[i].dist ? length : 0);
    const span2 = b.dist - samples[i].dist + (b.dist < samples[i].dist ? length : 0);
    samples[i].curvature = dAngle / Math.max(1, span + span2);
  }
  // Track bounds, for the camera and the minimap.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x);
    maxY = Math.max(maxY, s.y);
  }
  return {
    def,
    samples,
    length,
    sampleStep: step,
    halfWidth: TRACK_WIDTH / 2,
    bounds: { minX: minX - 40, minY: minY - 40, maxX: maxX + 40, maxY: maxY + 40 },
  };
}

// Nearest centreline sample to (x, y), searching a window around `hint`
// (the car's last index) so the lookup can never jump across the track.
export function nearestSample(track, x, y, hint) {
  const samples = track.samples;
  const count = samples.length;
  const window = 90;
  let best = hint;
  let bestD = Infinity;
  const lo = hint - window;
  const hi = hint + window;
  for (let k = lo; k <= hi; k++) {
    const i = ((k % count) + count) % count;
    const s = samples[i];
    const dx = s.x - x;
    const dy = s.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

// Lateral offset from the centreline at sample `i`: negative = left.
export function lateralOffset(track, i, x, y) {
  const s = track.samples[i];
  const dx = x - s.x;
  const dy = y - s.y;
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return dx * nx + dy * ny;
}

// World position of a point `along` metres down the track, `lat` metres
// sideways from the centreline, with its heading.
export function pointOnTrack(track, along, lat) {
  const samples = track.samples;
  const length = track.length;
  let d = ((along % length) + length) % length;
  const step = track.sampleStep || SAMPLE_STEP;
  let i = Math.floor(d / step) % samples.length;
  const a = samples[i];
  const b = samples[(i + 1) % samples.length];
  const span = b.dist - a.dist + (b.dist < a.dist ? length : 0);
  const frac = Math.max(0, Math.min(1, (d - a.dist) / Math.max(0.001, span)));
  const x = a.x + (b.x - a.x) * frac;
  const y = a.y + (b.y - a.y) * frac;
  const angle = a.angle;
  return {
    x: x + -Math.sin(angle) * lat,
    y: y + Math.cos(angle) * lat,
    angle,
  };
}

// ---- drawing ------------------------------------------------------------

// Deterministic decoration: floodlight posts and crates placed beside the
// track at fixed sample indices, so every run of a track looks the same.
function decorations(track) {
  const list = [];
  const step = 26;
  for (let i = 0; i < track.samples.length; i += step) {
    const s = track.samples[i];
    const side = i % 52 === 0 ? -1 : 1;
    const lat = track.halfWidth + 7 + ((i * 7) % 13);
    list.push({
      x: s.x + -Math.sin(s.angle) * lat * side,
      y: s.y + Math.cos(s.angle) * lat * side,
      kind: i % 78 === 0 ? 'crate' : 'light',
      rot: s.angle,
    });
  }
  return list;
}

export function drawTrack(ctx, track, camera) {
  const { minX, minY, maxX, maxY } = track.bounds;
  // Ground: dark tarmac yard with a faint grid.
  ctx.fillStyle = PALETTE.ground;
  ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
  ctx.strokeStyle = PALETTE.groundGrid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = Math.floor(minX / 40) * 40; gx <= maxX; gx += 40) {
    ctx.moveTo(gx, minY);
    ctx.lineTo(gx, maxY);
  }
  for (let gy = Math.floor(minY / 40) * 40; gy <= maxY; gy += 40) {
    ctx.moveTo(minX, gy);
    ctx.lineTo(maxX, gy);
  }
  ctx.stroke();

  const samples = track.samples;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(samples[0].x, samples[0].y);
    for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
    ctx.closePath();
  };

  // Runoff apron, then the asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  path();
  ctx.strokeStyle = PALETTE.concrete;
  ctx.lineWidth = TRACK_WIDTH + 10;
  ctx.stroke();
  path();
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();

  // Red/white curbs: dashed strokes hugging both edges.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const x = s.x + -Math.sin(s.angle) * (TRACK_WIDTH / 2 + 1.2) * side;
      const y = s.y + Math.cos(s.angle) * (TRACK_WIDTH / 2 + 1.2) * side;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = side < 0 ? PALETTE.curbRed : PALETTE.curbWhite;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([9, 9]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Centre dashes.
  path();
  ctx.strokeStyle = PALETTE.asphaltCentre;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([14, 22]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish line: chequered band across the asphalt at sample 0.
  const s0 = samples[0];
  const nx = -Math.sin(s0.angle);
  const ny = Math.cos(s0.angle);
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  const cols = 8;
  const rows = 2;
  const cw = TRACK_WIDTH / cols;
  const ch = 2.2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? PALETTE.startLine : '#111318';
      ctx.fillRect(-TRACK_WIDTH / 2 + c * cw, -2.2 + r * ch, cw, ch);
    }
  }
  ctx.restore();

  // Floodlights and crates beside the track.
  for (const d of decorations(track)) {
    if (d.kind === 'light') {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.fillStyle = PALETTE.floodGlow;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3f4a';
      ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
      ctx.fillStyle = PALETTE.floodlight;
      ctx.beginPath();
      ctx.arc(0, 0, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.fillStyle = '#232830';
      ctx.fillRect(-4, -3, 8, 6);
      ctx.strokeStyle = '#39404d';
      ctx.lineWidth = 1;
      ctx.strokeRect(-4, -3, 8, 6);
      ctx.restore();
    }
  }
  void camera;
}
