// Midnight Asphalt — opponent driving.
// One job: steer each AI car around the centreline at a speed the corner
// allows, with a little rubber-banding so the field stays close.

import { rng } from './random.js';

// Per-car AI state, created once per race.
export function makeAiDriver(car, skill, playerProgress) {
  return {
    car,
    skill, // 0.85..1.0: fraction of the car's cornering speed
    playerProgress, // function returning the player's total progress
    lateralTarget: (rng.next() - 0.5) * 8, // preferred line offset, metres
    lateralGoal: 0,
    lateralTimer: 0,
    wobble: rng.next() * Math.PI * 2,
    stuckTimer: 0, // seconds spent crawling at ~0 speed
    reverseTimer: 0, // seconds left of a stuck-recovery reverse
  };
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// Look ahead along the track and find the tightest curvature in the next
// stretch: that sets the cornering speed.
function cornerSpeed(track, fromIndex, speed) {
  const samples = track.samples;
  const count = samples.length;
  // Scan ahead in samples (2 m each): far enough to brake in time.
  const look = Math.min(120, 20 + Math.floor(speed));
  let worst = 0;
  for (let k = 4; k < look; k += 4) {
    const s = samples[(fromIndex + k) % count];
    const c = Math.abs(s.curvature);
    if (c > worst) worst = c;
  }
  if (worst < 0.0005) return Infinity;
  // v = sqrt(a_lat / curvature), with a_lat ~ 24 m/s^2 of lateral grip.
  return Math.sqrt(24 / worst);
}

export function aiInput(driver, track, dt) {
  const car = driver.car;
  const samples = track.samples;
  const count = samples.length;
  const speed = Math.max(0, car.speed);

  // Stuck recovery: crawling against a wall means the car is beached.
  // Back up briefly, steering the nose back toward the centreline.
  if (speed < 2 && !car.finished) driver.stuckTimer += dt;
  else driver.stuckTimer = 0;
  if (driver.stuckTimer > 1.5) {
    driver.stuckTimer = 0;
    driver.reverseTimer = 1.0;
  }
  if (driver.reverseTimer > 0) {
    driver.reverseTimer -= dt;
    const s = samples[car.sampleIndex];
    const wantAngle = Math.atan2(s.y - car.y, s.x - car.x);
    const diff = angleDiff(wantAngle, car.angle);
    // Steering flips while reversing, so negate the correction.
    return { steer: Math.max(-1, Math.min(1, -diff * 1.5)), throttle: 0, brake: 1, handbrake: false };
  }

  // Drift the preferred line slowly so AI cars don't all queue up.
  // The target eases toward its goal instead of jumping, so the steering
  // never snaps sideways.
  driver.lateralTimer -= dt;
  if (driver.lateralTimer <= 0) {
    driver.lateralTimer = 2.5 + rng.next() * 3;
    driver.lateralGoal = (rng.next() - 0.5) * 8;
  }
  driver.lateralTarget += (driver.lateralGoal - driver.lateralTarget) * Math.min(1, dt * 0.8);
  driver.wobble += dt * 0.7;

  // Aim at a point ahead on the centreline, offset to the preferred line.
  // Off the asphalt, aim back at the centreline instead. In a corner,
  // bias the line toward the inside (the apex): the sign of the
  // curvature names the inside, so a positive bias follows it.
  const lookAhead = Math.min(110, 18 + speed * 1.15);
  const aheadIndex = (car.sampleIndex + Math.round(lookAhead / (track.sampleStep || 2))) % count;
  const target = samples[aheadIndex];
  const apexBias = Math.max(-5, Math.min(5, -target.curvature * 150));
  const lat = car.offTrack
    ? 0
    : driver.lateralTarget * 0.4 + apexBias + Math.sin(driver.wobble) * 0.8;
  const tx = target.x + -Math.sin(target.angle) * lat;
  const ty = target.y + Math.cos(target.angle) * lat;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(wantAngle, car.angle);
  // Damped steering: proportional term plus a counter-term on the yaw
  // rate the car already has, so it settles instead of overshooting.
  const steer = Math.max(-1, Math.min(1, diff * 1.7 - car.yawRate * 0.35));

  // Speed: the corner ahead sets the limit; the straight sets the top.
  const limit = cornerSpeed(track, car.sampleIndex, speed) * driver.skill;
  let targetSpeed = Math.min(car.def.topSpeed * 0.985, limit);
  if (car.offTrack) targetSpeed = Math.min(targetSpeed, 26);

  // Rubber-band: a car far behind the player hurries, one far ahead eases.
  const gap = driver.playerProgress() - car.totalProgress;
  if (gap > 70) targetSpeed *= 1.07;
  else if (gap < -70) targetSpeed *= 0.95;
  targetSpeed = Math.min(targetSpeed, car.def.topSpeed);

  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed + 3 ? 1 : 0;
  // Handbrake only for a genuine hairpin taken far too fast.
  const handbrake = brake > 0 && Math.abs(diff) > 0.9 && speed > 30;
  return { steer, throttle, brake, handbrake };
}
