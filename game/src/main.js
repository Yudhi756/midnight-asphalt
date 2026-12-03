// Midnight Asphalt — boot and main loop.
// One job: wire the modules together, run the frame loop, and stage
// screenshots when the URL asks for one (?shot=start|play|end&seed=1).

import { GAME_NAME, TRACKS, CARS } from './config.js';
import { rng } from './random.js';
import { buildTrack } from './track.js';
import { createRace, startRace, quitToMenu, stepRace, PHASE } from './race.js';
import { makeEffects, updateEffects, renderWorld } from './render.js';
import { drawHud, buildMenus, renderMenu, renderResults, hideMenu } from './hud.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') ?? '1');
if (shot) rng.seed(seed);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const state = {
  trackId: TRACKS[0].id,
  carId: CARS[0].id,
};

let track = buildTrack(TRACKS[0]);
let race = createRace(track, state.carId);
let effects = makeEffects();
const audio = makeAudio();
const input = makeInput(canvas);

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
}
window.addEventListener('resize', resize);
resize();

const menuCallbacks = {
  state,
  pickTrack(id) {
    state.trackId = id;
    rebuildRace();
    renderMenu(overlay, menuCallbacks);
  },
  pickCar(id) {
    state.carId = id;
    rebuildRace();
    renderMenu(overlay, menuCallbacks);
  },
  start() {
    audio.init();
    audio.resume();
    startRace(race);
    hideMenu(overlay);
    announce(`${GAME_NAME}: race started on ${race.track.def.name}`);
  },
  toMenu() {
    quitToMenu(race);
    renderMenu(overlay, menuCallbacks);
  },
};
const overlay = buildMenus(document.body, menuCallbacks);

function rebuildRace() {
  const def = TRACKS.find((t) => t.id === state.trackId) ?? TRACKS[0];
  track = buildTrack(def);
  race = createRace(track, state.carId);
  race.onEvent = onRaceEvent;
  effects = makeEffects();
}

function announce(msg) {
  if (statusEl) statusEl.textContent = msg;
}

function onRaceEvent(event) {
  if (event.type === 'beep') audio.beep(event.final);
  if (event.type === 'scrape') audio.thud();
  if (event.type === 'lap') announce(`Lap ${race.cars[0].lap} of 3`);
  if (event.type === 'finish') {
    audio.fanfare();
    announce('Race finished');
  }
  if (event.type === 'results') renderResults(overlay, race, menuCallbacks);
}

race.onEvent = onRaceEvent;

input.onAnyKey = () => {
  audio.init();
  audio.resume();
};
input.onPause = () => {
  if (race.phase === PHASE.RACING || race.phase === PHASE.COUNTDOWN) {
    quitToMenu(race);
    renderMenu(overlay, menuCallbacks);
  }
};
input.onMute = () => {
  const muted = audio.toggleMute();
  announce(muted ? 'Sound muted' : 'Sound on');
};
input.onRestart = () => {
  if (race.phase === PHASE.RACING || race.phase === PHASE.FINISHED) {
    startRace(race);
    hideMenu(overlay);
  }
};
input.attach();

// ---- screenshot staging -------------------------------------------------
// ?shot=start|play|end poses the game, renders one frame and stops the
// loop, so a headless capture gets exactly that frame.
let shotStaged = null;
if (shot) {
  shotStaged = stageShot(race, shot);
  // Keep the menu hidden for race shots; the end shot needs the results.
  if (shot === 'end' && race.results) renderResults(overlay, race, menuCallbacks);
  else hideMenu(overlay);
  renderWorld(ctx, canvas, race, effects);
  drawHud(ctx, canvas, race);
  announce(`${GAME_NAME} screenshot: ${shot}`);
} else {
  // ---- live game loop ---------------------------------------------------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (race.phase === PHASE.RACING || race.phase === PHASE.COUNTDOWN || race.phase === PHASE.FINISHED) {
      stepRace(race, input.read(), dt);
      updateEffects(effects, race, dt);
    }
    const player = race.cars[0];
    audio.update(player.speed, player.drifting, race.phase === PHASE.RACING);
    renderWorld(ctx, canvas, race, effects);
    if (race.phase !== PHASE.MENU) drawHud(ctx, canvas, race);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Debug handle for local testing (read-only view of the live race).
window.__midnight = {
  get race() {
    return race;
  },
  state,
  get effects() {
    return effects;
  },
};

document.title = GAME_NAME;
