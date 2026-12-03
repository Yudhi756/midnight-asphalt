// Midnight Asphalt — HUD, menus, minimap and results.
// One job: everything the player reads — the race HUD on the canvas,
// the clickable menus in the DOM, the minimap, the results table.

import { PALETTE, RACE_LAPS, TRACKS, CARS } from './config.js';
import { PHASE, formatTime, playerPlace, gapText } from './race.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour, align = 'left', weight = 600) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, canvas, race) {
  const player = race.cars[0];
  const W = canvas.width;
  const H = canvas.height;
  const pad = 14;

  // Top-left: position.
  const place = playerPlace(race);
  panel(ctx, pad, pad, 118, 64);
  text(ctx, `P${place}`, pad + 12, pad + 34, 34, PALETTE.hudText, 'left', 800);
  text(ctx, `/ ${race.cars.length}`, pad + 62, pad + 32, 18, PALETTE.hudDim, 'left', 600);
  text(ctx, player.name, pad + 12, pad + 55, 12, PALETTE.hudAmber, 'left', 700);

  // Top-centre: lap + race time.
  const lapLabel = player.finished ? 'FINISH' : `LAP ${Math.min(player.lap, RACE_LAPS)}/${RACE_LAPS}`;
  panel(ctx, W / 2 - 110, pad, 220, 64);
  text(ctx, lapLabel, W / 2, pad + 30, 24, PALETTE.hudText, 'center', 800);
  text(ctx, formatTime(race.raceTime), W / 2, pad + 54, 15, PALETTE.hudDim, 'center', 600);

  // Top-right: best lap + last lap.
  panel(ctx, W - pad - 190, pad, 190, 64);
  text(ctx, 'BEST LAP', W - pad - 178, pad + 20, 11, PALETTE.hudDim, 'left', 700);
  text(ctx, formatTime(race.bestLap), W - pad - 178, pad + 42, 17, PALETTE.hudText, 'left', 700);
  text(ctx, 'LAST', W - pad - 80, pad + 20, 11, PALETTE.hudDim, 'left', 700);
  text(ctx, formatTime(race.lastLap), W - pad - 80, pad + 42, 17, PALETTE.hudText, 'left', 700);

  // Bottom-right: speed.
  const kmh = Math.round(Math.abs(player.speed) * 3.6);
  panel(ctx, W - pad - 150, H - pad - 76, 150, 76);
  text(ctx, String(kmh), W - pad - 16, H - pad - 26, 40, PALETTE.hudText, 'right', 800);
  // Unit label sits left of the number, clear of it at any digit count.
  ctx.font = '800 40px "Segoe UI", system-ui, sans-serif';
  const numW = ctx.measureText(String(kmh)).width;
  text(ctx, 'km/h', W - pad - 16 - numW - 10, H - pad - 26, 13, PALETTE.hudDim, 'right', 600);
  // Speed bar.
  const barW = 122;
  const frac = Math.min(1, Math.abs(player.speed) / player.def.topSpeed);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(W - pad - 138, H - pad - 16, barW, 5);
  ctx.fillStyle = frac > 0.92 ? PALETTE.hudRed : PALETTE.hudAmber;
  ctx.fillRect(W - pad - 138, H - pad - 16, barW * frac, 5);

  // Bottom-left: minimap of the full track.
  drawMinimap(ctx, race, pad, H - pad - 132, 150, 132);

  // Countdown lights, centre screen.
  if (race.phase === PHASE.COUNTDOWN) {
    const cx = W / 2;
    const cy = H * 0.32;
    const shown = race.countdownShown;
    for (let i = 0; i < 3; i++) {
      const lit = shown >= 3 - i;
      ctx.beginPath();
      ctx.arc(cx - 56 + i * 56, cy, 24, 0, Math.PI * 2);
      ctx.fillStyle = lit ? PALETTE.hudRed : 'rgba(255,255,255,0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (shown === 0) {
      text(ctx, 'GO!', cx, cy + 84, 54, PALETTE.hudGreen, 'center', 800);
    }
  }

  // Transient banner (LAP 2/3, FINISH, ...).
  if (race.message) {
    text(ctx, race.message.text, W / 2, H * 0.22, 44, PALETTE.hudAmber, 'center', 800);
  }

  // Off-track warning.
  if (player.offTrack && race.phase === PHASE.RACING) {
    text(ctx, 'OFF TRACK', W / 2, H - pad - 96, 18, PALETTE.hudRed, 'center', 800);
  }
}

function drawMinimap(ctx, race, x, y, w, h) {
  const b = race.track.bounds;
  const scale = Math.min(w / (b.maxX - b.minX), h / (b.maxY - b.minY));
  const ox = x + (w - (b.maxX - b.minX) * scale) / 2;
  const oy = y + (h - (b.maxY - b.minY) * scale) / 2;
  panel(ctx, x - 6, y - 6, w + 12, h + 12);
  const map = (px, py) => [ox + (px - b.minX) * scale, oy + (py - b.minY) * scale];
  ctx.beginPath();
  race.track.samples.forEach((s, i) => {
    const [mx, my] = map(s.x, s.y);
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.strokeStyle = PALETTE.minimapTrack;
  ctx.lineWidth = 3;
  ctx.stroke();
  // Start line tick.
  const [sx, sy] = map(race.track.samples[0].x, race.track.samples[0].y);
  ctx.strokeStyle = PALETTE.hudText;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx - 5, sy);
  ctx.lineTo(sx + 5, sy);
  ctx.stroke();
  // Cars as dots: player amber, rivals grey.
  for (let i = race.cars.length - 1; i >= 0; i--) {
    const car = race.cars[i];
    const [mx, my] = map(car.x, car.y);
    ctx.fillStyle = i === 0 ? PALETTE.hudAmber : '#c8ccd4';
    ctx.beginPath();
    ctx.arc(mx, my, i === 0 ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- menus (DOM overlay, clickable with the mouse) -----------------------

export function buildMenus(root, callbacks) {
  const overlay = document.createElement('div');
  overlay.id = 'menu-overlay';
  overlay.style.cssText = [
    'position:fixed;inset:0;display:flex;align-items:center;justify-content:center',
    'background:rgba(5,7,10,0.82);z-index:10;font-family:"Segoe UI",system-ui,sans-serif;color:#f2f0e8',
  ].join(';');
  root.appendChild(overlay);
  renderMenu(overlay, callbacks);
  return overlay;
}

function button(label, onClick, primary = false) {
  const b = document.createElement('button');
  b.textContent = label;
  b.style.cssText = [
    'display:block;width:100%;margin:8px 0;padding:13px 18px;font-size:16px;font-weight:700',
    'letter-spacing:0.08em;cursor:pointer;border-radius:6px;border:1px solid rgba(255,255,255,0.25)',
    primary
      ? 'background:#d21f2e;color:#fff;border-color:#d21f2e'
      : 'background:rgba(255,255,255,0.08);color:#f2f0e8',
  ].join(';');
  b.addEventListener('click', onClick);
  return b;
}

function optionRow(title, options, selected, onPick) {
  const wrap = document.createElement('div');
  wrap.style.margin = '14px 0 4px';
  const label = document.createElement('div');
  label.textContent = title;
  label.style.cssText = 'font-size:12px;letter-spacing:0.18em;color:#9aa0ab;margin-bottom:6px';
  wrap.appendChild(label);
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:8px';
  options.forEach((opt) => {
    const b = document.createElement('button');
    b.textContent = opt.label;
    b.title = opt.blurb ?? '';
    const active = opt.value === selected;
    b.style.cssText = [
      'flex:1;padding:10px 6px;font-size:13px;font-weight:700;cursor:pointer;border-radius:6px',
      active
        ? 'background:#ffb347;color:#111;border:1px solid #ffb347'
        : 'background:rgba(255,255,255,0.07);color:#f2f0e8;border:1px solid rgba(255,255,255,0.2)',
    ].join(';');
    b.addEventListener('click', () => onPick(opt.value));
    row.appendChild(b);
  });
  wrap.appendChild(row);
  return wrap;
}

export function renderMenu(overlay, cb) {
  overlay.innerHTML = '';
  const box = document.createElement('div');
  box.style.cssText = 'width:min(520px,92vw);padding:28px 30px;background:#0d0f13;border:1px solid rgba(255,255,255,0.14);border-radius:10px';
  const title = document.createElement('div');
  title.textContent = 'MIDNIGHT ASPHALT';
  title.style.cssText = 'font-size:34px;font-weight:800;letter-spacing:0.06em;color:#f2f0e8';
  const tag = document.createElement('div');
  tag.textContent = 'Night street circuit racing · 3 laps · 6 cars';
  tag.style.cssText = 'color:#9aa0ab;font-size:14px;margin:6px 0 10px';
  box.appendChild(title);
  box.appendChild(tag);
  box.appendChild(optionRow('TRACK', TRACKS.map((t) => ({ label: t.name, value: t.id, blurb: t.blurb })), cb.state.trackId, (v) => cb.pickTrack(v)));
  box.appendChild(optionRow('CAR', CARS.map((c) => ({ label: c.name, value: c.id, blurb: c.blurb })), cb.state.carId, (v) => cb.pickCar(v)));
  const hint = document.createElement('div');
  hint.textContent = 'Arrows / WASD to drive · Space to handbrake · Esc to pause · M to mute';
  hint.style.cssText = 'color:#9aa0ab;font-size:13px;margin:14px 0 4px;text-align:center';
  box.appendChild(hint);
  box.appendChild(button('START RACE', () => cb.start(), true));
  overlay.appendChild(box);
  overlay.style.display = 'flex';
}

export function renderResults(overlay, race, cb) {
  overlay.innerHTML = '';
  const box = document.createElement('div');
  box.style.cssText = 'width:min(520px,92vw);padding:28px 30px;background:#0d0f13;border:1px solid rgba(255,255,255,0.14);border-radius:10px';
  const title = document.createElement('div');
  const place = playerPlace(race);
  title.textContent = place === 1 ? 'YOU WIN THE NIGHT' : `P${place} — RACE OVER`;
  title.style.cssText = 'font-size:28px;font-weight:800;letter-spacing:0.04em;color:#ffb347';
  const sub = document.createElement('div');
  sub.textContent = `${race.track.def.name} · ${race.carDef.name} · Best lap ${formatTime(race.bestLap)}`;
  sub.style.cssText = 'color:#9aa0ab;font-size:14px;margin:6px 0 14px';
  box.appendChild(title);
  box.appendChild(sub);
  const table = document.createElement('table');
  table.style.cssText = 'width:100%;border-collapse:collapse;font-size:15px';
  race.results.forEach(({ car, place: p }) => {
    const tr = document.createElement('tr');
    tr.style.cssText = car === race.cars[0] ? 'color:#ffb347;font-weight:700' : 'color:#f2f0e8';
    const cells = [
      `P${p}`,
      car.name,
      car === race.cars[0] ? race.carDef.name : car.def.name,
      car.finished ? formatTime(car.finishTime) : gapText(race, car),
    ];
    cells.forEach((c, i) => {
      const td = document.createElement('td');
      td.textContent = c;
      td.style.cssText = `padding:7px 4px;border-top:1px solid rgba(255,255,255,0.1);text-align:${i === 0 ? 'left' : i === 3 ? 'right' : 'left'}`;
      tr.appendChild(td);
    });
    table.appendChild(tr);
  });
  box.appendChild(table);
  box.appendChild(button('RACE AGAIN', () => cb.start(), true));
  box.appendChild(button('CHANGE TRACK / CAR', () => cb.toMenu()));
  overlay.appendChild(box);
  overlay.style.display = 'flex';
}

export function hideMenu(overlay) {
  overlay.style.display = 'none';
}

export function showMenu(overlay) {
  overlay.style.display = 'flex';
}
