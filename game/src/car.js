// Midnight Asphalt — car physics and car drawing.
// One job: how a car moves (arcade model with drift) and how it looks
// (a distinct silhouette per car, headlights, skid smoke, sparks).

import { PHYSICS } from './config.js';

export const CAR_LENGTH = 4.4;
export const CAR_WIDTH = 2.0;

export function makeCar(def, colourOverride, accentOverride) {
  return {
    def,
    name: def.name,
    colour: colourOverride ?? def.colour,
    accent: accentOverride ?? def.accent,
    roof: def.roof,
    x: 0,
    y: 0,
    angle: 0,
    vx: 0,
    vy: 0,
    yawRate: 0, // rad/s the car is currently turning at
    steer: 0, // -1..1, smoothed
    throttle: 0,
    brake: 0,
    handbrake: false,
    drifting: false,
    offTrack: false,
    scrape: false, // scraping a wall this frame
    speed: 0, // forward speed, m/s
    slide: 0, // lateral speed, m/s (drives smoke + skid marks)
    sampleIndex: 0,
    lapProgress: 0, // metres along the track this lap
    totalProgress: 0, // (lap - 1) * trackLength + lapProgress
    lap: 1,
    passedMid: false, // armed by passing mid-track; gates lap counting
    finished: false,
    finishTime: null,
  };
}

// Steering response: a car can only turn so fast, and the faster it goes
// the wider its turning circle must be. maxTurn is a turn-rate cap in
// rad/s that falls with speed; def.turn scales it per car. The cap keeps
// full lock at low speed from spinning the car: the tightest circle is
// about 9 m, a hairpin, not a spin.
function maxTurnRate(speed) {
  return Math.max(0.8, Math.min(1.6, 26 / Math.max(10, speed)));
}

// One physics step. `input` is {steer, throttle, brake, handbrake}.
// Returns events for sound/effects: {scraped, driftStart}.
export function stepCar(car, input, dt, track) {
  const def = car.def;
  const events = { scraped: false, driftStart: false };

  // Smooth the steering wheel toward the target: fast enough to feel
  // alive, slow enough that a tapped key cannot snap the car around.
  const steerTarget = Math.max(-1, Math.min(1, input.steer));
  car.steer += (steerTarget - car.steer) * Math.min(1, dt * 7);
  car.throttle = input.throttle;
  car.brake = input.brake;
  car.handbrake = !!input.handbrake;

  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const nx = -fy;
  const ny = fx;
  let forward = car.vx * fx + car.vy * fy;
  let lateral = car.vx * nx + car.vy * ny;

  // Engine / brakes along the heading.
  if (input.throttle > 0) {
    const off = car.offTrack ? PHYSICS.offTrackAccel : 1;
    forward += def.accel * off * input.throttle * dt;
  }
  if (input.brake > 0) {
    if (forward > 0.5) forward -= def.brake * input.brake * dt;
    else forward -= def.accel * 0.6 * input.brake * dt; // reverse
  }
  // Drag.
  forward -= forward * PHYSICS.rollingDrag * dt;
  forward -= forward * Math.abs(forward) * PHYSICS.drag * 0.01 * dt;
  if (car.offTrack) forward -= forward * PHYSICS.offTrackDrag * dt;
  // Clamp to the car's top speed (and reverse limit).
  if (forward > def.topSpeed) forward = def.topSpeed;
  if (forward < -PHYSICS.reverseTop) forward = -PHYSICS.reverseTop;

  // Steering turns the heading; lateral grip pulls velocity back to it.
  // No steering at a standstill (a parked car does not rotate).
  const speedAbs = Math.abs(forward);
  const turnRate = speedAbs < 0.5 ? 0 : def.turn * car.steer * maxTurnRate(speedAbs) * Math.sign(forward);
  car.yawRate = turnRate;
  car.angle += turnRate * dt;
  const gripBase = 6.5 * def.grip;
  const grip = car.handbrake ? gripBase * PHYSICS.handbrakeGrip : gripBase;
  lateral *= Math.max(0, 1 - grip * dt);

  const wasDrifting = car.drifting;
  car.drifting = Math.abs(lateral) > 4.5 && speedAbs > 12;
  if (car.drifting && !wasDrifting) events.driftStart = true;

  // Recompose velocity from the new heading.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nnx = -nfy;
  const nny = nfx;
  car.vx = nfx * forward + nnx * lateral;
  car.vy = nfy * forward + nny * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Track position: nearest centreline sample, windowed on the last one.
  const hint = car.sampleIndex;
  let best = hint;
  let bestD = Infinity;
  const samples = track.samples;
  const count = samples.length;
  for (let k = -70; k <= 70; k++) {
    const i = (((hint + k) % count) + count) % count;
    const s = samples[i];
    const dx = s.x - car.x;
    const dy = s.y - car.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  car.sampleIndex = best;
  const s = samples[best];
  const lat = (car.x - s.x) * -Math.sin(s.angle) + (car.y - s.y) * Math.cos(s.angle);
  const distToCentre = Math.abs(lat);
  car.offTrack = distToCentre > track.halfWidth;

  // Walls: the runoff ends 1.6 m past the asphalt. Push the car back in,
  // kill the outward speed, spark and slow down.
  const wallAt = track.halfWidth + 1.6;
  car.scrape = false;
  if (distToCentre > wallAt) {
    const over = distToCentre - wallAt;
    const side = Math.sign(lat) || 1;
    car.x -= -Math.sin(s.angle) * side * over;
    car.y -= Math.cos(s.angle) * side * over;
    // Remove the velocity component pointing into the wall.
    const ox = -Math.sin(s.angle) * side;
    const oy = Math.cos(s.angle) * side;
    const outward = car.vx * ox + car.vy * oy;
    if (outward > 0) {
      car.vx -= ox * outward * (1 + PHYSICS.wallBounce);
      car.vy -= oy * outward * (1 + PHYSICS.wallBounce);
    }
    car.scrape = true;
    events.scraped = true;
  }
  // Speed readouts come from the final velocity, after the wall.
  const hx = Math.cos(car.angle);
  const hy = Math.sin(car.angle);
  car.speed = car.vx * hx + car.vy * hy;
  car.slide = car.vx * -hy + car.vy * hx;
  return events;
}

// ---- drawing ------------------------------------------------------------

function drawSilhouette(ctx, car) {
  const L = CAR_LENGTH;
  const W = CAR_WIDTH;
  const def = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.roundRect(-L / 2 + 0.6, -W / 2 + 0.8, L, W, 0.7);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.colour;
  ctx.beginPath();
  if (def.silhouette === 'wedge') {
    // Low wedge: pointed nose, wide tail.
    ctx.moveTo(L / 2, 0);
    ctx.lineTo(L * 0.28, -W / 2);
    ctx.lineTo(-L / 2, -W * 0.46);
    ctx.lineTo(-L / 2, W * 0.46);
    ctx.lineTo(L * 0.28, W / 2);
  } else if (def.silhouette === 'sedan') {
    // Long sedan: blunt nose, long cabin.
    ctx.roundRect(-L / 2, -W / 2, L, W, 0.55);
  } else {
    // Coupe: tapered nose and tail.
    ctx.moveTo(L / 2, 0);
    ctx.lineTo(L * 0.32, -W / 2);
    ctx.lineTo(-L * 0.3, -W / 2);
    ctx.lineTo(-L / 2, -W * 0.3);
    ctx.lineTo(-L / 2, W * 0.3);
    ctx.lineTo(-L * 0.3, W / 2);
    ctx.lineTo(L * 0.32, W / 2);
  }
  ctx.closePath();
  ctx.fill();
  // Cabin / roof.
  ctx.fillStyle = car.roof;
  ctx.beginPath();
  if (def.silhouette === 'wedge') {
    ctx.moveTo(L * 0.12, -W * 0.32);
    ctx.lineTo(-L * 0.22, -W * 0.3);
    ctx.lineTo(-L * 0.22, W * 0.3);
    ctx.lineTo(L * 0.12, W * 0.32);
  } else if (def.silhouette === 'sedan') {
    ctx.roundRect(-L * 0.28, -W * 0.36, L * 0.42, W * 0.72, 0.3);
  } else {
    ctx.roundRect(-L * 0.18, -W * 0.34, L * 0.36, W * 0.68, 0.3);
  }
  ctx.closePath();
  ctx.fill();
  // Windshield glint.
  ctx.fillStyle = 'rgba(200, 220, 235, 0.28)';
  ctx.fillRect(L * 0.08, -W * 0.3, 0.5, W * 0.6);
  // Racing stripe in the car's accent colour.
  ctx.fillStyle = car.accent;
  ctx.fillRect(-L * 0.42, -0.14, L * 0.2, 0.28);
  // Headlights (front) and tail lights (rear).
  ctx.fillStyle = '#fff6c8';
  ctx.fillRect(L / 2 - 0.28, -W / 2 + 0.18, 0.28, 0.3);
  ctx.fillRect(L / 2 - 0.28, W / 2 - 0.48, 0.28, 0.3);
  ctx.fillStyle = '#ff2a1e';
  ctx.fillRect(-L / 2, -W / 2 + 0.18, 0.24, 0.3);
  ctx.fillRect(-L / 2, W / 2 - 0.48, 0.24, 0.3);
  ctx.restore();
}

export function drawCar(ctx, car, isPlayer) {
  // Headlight cones on the dark asphalt ahead of the car.
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  const grad = ctx.createLinearGradient(CAR_LENGTH / 2, 0, CAR_LENGTH / 2 + 26, 0);
  grad.addColorStop(0, 'rgba(255, 244, 200, 0.13)');
  grad.addColorStop(1, 'rgba(255, 244, 200, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(CAR_LENGTH / 2, -0.8);
  ctx.lineTo(CAR_LENGTH / 2 + 26, -7);
  ctx.lineTo(CAR_LENGTH / 2 + 26, 7);
  ctx.lineTo(CAR_LENGTH / 2, 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawSilhouette(ctx, car);

  if (isPlayer) {
    // Amber ring marks the player's car at a glance.
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.roundRect(-CAR_LENGTH / 2 - 0.7, -CAR_WIDTH / 2 - 0.7, CAR_LENGTH + 1.4, CAR_WIDTH + 1.4, 0.9);
    ctx.stroke();
    ctx.restore();
    // Floating marker above the car.
    ctx.save();
    ctx.translate(car.x, car.y - 5.2);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(0, 2.2);
    ctx.lineTo(-1.8, -1.2);
    ctx.lineTo(1.8, -1.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
