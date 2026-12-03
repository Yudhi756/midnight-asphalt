// Midnight Asphalt — camera, world rendering and race effects.
// One job: draw the world each frame — track, cars, skid marks, smoke,
// sparks — from a camera that follows the player's car.

import { PALETTE } from './config.js';
import { drawTrack } from './track.js';
import { drawCar, CAR_LENGTH } from './car.js';
import { rng } from './random.js';

const VIEW_HEIGHT = 78; // metres visible vertically at 720p

export function makeEffects() {
  return {
    skids: [], // {x1,y1,x2,y2,life} dark tyre marks, fade slowly
    smoke: [], // {x,y,vx,vy,life,size} drifting puffs
    sparks: [], // {x,y,vx,vy,life} bright wall-scrape flecks
  };
}

function addSkid(effects, car) {
  const rear = -CAR_LENGTH / 2 + 0.3;
  for (const side of [-0.8, 0.8]) {
    const lx = -Math.sin(car.angle) * side;
    const ly = Math.cos(car.angle) * side;
    const wx = car.x + Math.cos(car.angle) * rear + lx;
    const wy = car.y + Math.sin(car.angle) * rear + ly;
    const last = effects.skids[effects.skids.length - 1];
    effects.skids.push({ x: wx, y: wy, life: 1 });
    void last;
  }
  if (effects.skids.length > 900) effects.skids.splice(0, effects.skids.length - 900);
}

function addSmoke(effects, car) {
  const rear = -CAR_LENGTH / 2;
  for (const side of [-0.8, 0.8]) {
    effects.smoke.push({
      x: car.x + Math.cos(car.angle) * rear + -Math.sin(car.angle) * side,
      y: car.y + Math.sin(car.angle) * rear + Math.cos(car.angle) * side,
      vx: (rng.next() - 0.5) * 3,
      vy: (rng.next() - 0.5) * 3,
      life: 1,
      size: 1.6 + rng.next() * 1.6,
    });
  }
  if (effects.smoke.length > 220) effects.smoke.splice(0, effects.smoke.length - 220);
}

function addSparks(effects, car) {
  for (let i = 0; i < 6; i++) {
    const a = rng.next() * Math.PI * 2;
    const sp = 6 + rng.next() * 14;
    effects.sparks.push({
      x: car.x,
      y: car.y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 1,
    });
  }
  if (effects.sparks.length > 160) effects.sparks.splice(0, effects.sparks.length - 160);
}

export function updateEffects(effects, race, dt) {
  for (const car of race.cars) {
    if (car.drifting) {
      addSkid(effects, car);
      addSmoke(effects, car);
    }
    if (car.scrape) addSparks(effects, car);
  }
  for (const s of effects.skids) s.life -= dt * 0.05;
  for (const p of effects.smoke) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * 1.4;
    p.size += dt * 3;
  }
  for (const p of effects.sparks) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * 3.2;
  }
  effects.skids = effects.skids.filter((s) => s.life > 0);
  effects.smoke = effects.smoke.filter((p) => p.life > 0);
  effects.sparks = effects.sparks.filter((p) => p.life > 0);
}

function drawEffects(ctx, effects) {
  // Skid marks: short dark dashes at the rear wheels.
  ctx.strokeStyle = 'rgba(8, 8, 10, 0.55)';
  ctx.lineWidth = 0.55;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const s of effects.skids) {
    ctx.globalAlpha = Math.min(0.7, s.life);
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x + 0.6, s.y + 0.3);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Smoke puffs.
  for (const p of effects.smoke) {
    ctx.fillStyle = `rgba(200, 200, 205, ${0.16 * p.life})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sparks.
  for (const p of effects.sparks) {
    ctx.fillStyle = `rgba(255, 200, 80, ${p.life})`;
    ctx.fillRect(p.x - 0.35, p.y - 0.35, 0.7, 0.7);
  }
}

// Camera: north-up, centred on the player, zoomed so ~86 m of road fit
// vertically. A little look-ahead in the direction of travel.
export function cameraFor(canvas, player) {
  const scale = canvas.height / VIEW_HEIGHT;
  const look = Math.min(14, Math.abs(player.speed) * 0.28);
  const cx = player.x + Math.cos(player.angle) * look;
  const cy = player.y + Math.sin(player.angle) * look;
  return {
    scale,
    ox: canvas.width / 2 - cx * scale,
    oy: canvas.height / 2 - cy * scale,
  };
}

export function renderWorld(ctx, canvas, race, effects) {
  const player = race.cars[0];
  const cam = cameraFor(canvas, player);
  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // Vignette-safe background outside the track bounds.
  ctx.fillStyle = PALETTE.ground;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(cam.ox, cam.oy);
  ctx.scale(cam.scale, cam.scale);
  drawTrack(ctx, race.track, cam);
  drawEffects(ctx, effects);
  // AI cars first, player on top.
  for (let i = race.cars.length - 1; i >= 1; i--) drawCar(ctx, race.cars[i], false);
  drawCar(ctx, player, true);
  ctx.restore();

  // Speed feel: a subtle dark vignette at high speed.
  const speed01 = Math.min(1, Math.abs(player.speed) / 60);
  if (speed01 > 0.55) {
    const v = (speed01 - 0.55) * 0.5;
    const grad = ctx.createRadialGradient(
      canvas.width / 2, canvas.height / 2, canvas.height * 0.32,
      canvas.width / 2, canvas.height / 2, canvas.height * 0.72,
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${v})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}
