// Midnight Asphalt — race state, laps, timing and positions.
// One job: the race itself — grid, countdown, lap counting, the clock,
// who is where, and when the race is over.

import { CARS, OPPONENTS, RACE_LAPS } from './config.js';
import { makeCar, stepCar } from './car.js';
import { makeAiDriver, aiInput } from './ai.js';
import { pointOnTrack, nearestSample } from './track.js';
import { rng } from './random.js';

export const PHASE = {
  MENU: 'menu',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  FINISHED: 'finished',
};

export function createRace(track, carId) {
  const carDef = CARS.find((c) => c.id === carId) ?? CARS[0];
  const race = {
    track,
    carDef,
    phase: PHASE.MENU,
    cars: [], // index 0 is always the player
    drivers: [], // AI drivers, same order as cars[1..]
    countdown: 0, // seconds left on the start lights
    countdownShown: 3,
    raceTime: 0,
    lapTimes: [], // player's completed lap times
    lapStart: 0,
    bestLap: null,
    lastLap: null,
    results: null, // filled at the finish
    finishGrace: 0, // seconds after the player finishes before results
    message: null, // transient banner text + expiry
    onEvent: null, // (event) => void: 'scrape' | 'drift' | 'lap' | 'finish' ...
  };
  resetGrid(race);
  return race;
}

function resetGrid(race) {
  const track = race.track;
  race.cars = [];
  race.drivers = [];
  // Grid: two columns, player last (P6) so the race is a fight forward.
  // Cars sit just behind the start line, staggered by 7 m per row.
  const gridOrder = [...OPPONENTS];
  const gridCars = gridOrder.map((opp) => {
    const def = CARS.find((c) => c.id === opp.car) ?? CARS[0];
    const car = makeCar(def, opp.colour, opp.accent);
    car.name = opp.name;
    return car;
  });
  const player = makeCar(race.carDef);
  player.name = 'YOU';
  const all = [...gridCars, player]; // player is cars[5] on the grid...
  // ...but the field array keeps the player at index 0 for the HUD.
  const ordered = [player, ...gridCars];
  const gridSpots = [5, 0, 1, 2, 3, 4]; // grid slot per field index
  ordered.forEach((car, fieldIndex) => {
    const slot = gridSpots[fieldIndex];
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    // The player starts a metre behind the car beside them, so the
    // opening position reads P6 (last) rather than a tie for P5.
    const along = -10 - row * 7 - (fieldIndex === 0 ? 1 : 0);
    const spot = pointOnTrack(track, along, col === 0 ? -3.4 : 3.4);
    car.x = spot.x;
    car.y = spot.y;
    car.angle = spot.angle;
    car.vx = 0;
    car.vy = 0;
    car.sampleIndex = nearestSample(track, car.x, car.y, 0);
    car.lap = 1;
    car.lapProgress = 0;
    car.totalProgress = along;
    car.passedMid = false; // must pass mid-track before a lap can count
    car.finished = false;
    car.finishTime = null;
  });
  race.cars = ordered;
  race.drivers = gridCars.map((car, i) => {
    const opp = gridOrder[i];
    return makeAiDriver(car, opp.skill, () => race.cars[0].totalProgress);
  });
  // A gentle driver for the player's car after it finishes: it keeps
  // steering along the track while the car coasts to a stop, instead of
  // braking in a straight line into the nearest wall.
  race.coastDriver = makeAiDriver(player, 0.45, () => player.totalProgress);
  race.phase = PHASE.MENU;
  race.countdown = 0;
  race.raceTime = 0;
  race.lapTimes = [];
  race.lapStart = 0;
  race.bestLap = null;
  race.lastLap = null;
  race.results = null;
  race.finishGrace = 0;
}

export function startRace(race) {
  resetGrid(race);
  race.phase = PHASE.COUNTDOWN;
  race.countdown = 3.6; // 3 lights, then GO
  race.countdownShown = 3;
  race.raceTime = 0;
  race.lapStart = 0;
  race.message = null;
}

export function quitToMenu(race) {
  resetGrid(race);
}

// Lap bookkeeping for one car after its physics step.
function updateLap(car, track, raceTime) {
  const length = track.length;
  const prev = car.lapProgress;
  const s = track.samples[car.sampleIndex].dist;
  car.lapProgress = s;
  // Passing the middle of the lap arms the start-line crossing: a car
  // sitting on the grid behind the line cannot score a lap by rolling
  // over it at the start.
  if (s > length * 0.4 && s < length * 0.6) car.passedMid = true;
  // Crossed the start line forward having covered most of the lap.
  if (prev > length * 0.75 && s < length * 0.25 && car.passedMid) {
    car.lap += 1;
    car.passedMid = false;
    return true;
  }
  // Crossed it backwards (reversed over the line): undo a lap.
  if (prev < length * 0.25 && s > length * 0.75) {
    car.lap = Math.max(1, car.lap - 1);
    car.passedMid = false;
  }
  return false;
}

function positions(race) {
  return [...race.cars]
    .sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    })
    .map((car, i) => ({ car, place: i + 1 }));
}

export function playerPlace(race) {
  return positions(race).find((p) => p.car === race.cars[0]).place;
}

// Simple circle collision between cars: push them apart, trade a little
// speed. Keeps the field from driving through each other.
function collideCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 4.6;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        // Scrub a little speed off both cars.
        a.vx *= 0.995;
        a.vy *= 0.995;
        b.vx *= 0.995;
        b.vy *= 0.995;
      }
    }
  }
}

export function stepRace(race, playerInput, dt) {
  const emit = (type, data) => race.onEvent && race.onEvent({ type, ...data });

  if (race.phase === PHASE.COUNTDOWN) {
    race.countdown -= dt;
    const shown = Math.ceil(Math.max(0, race.countdown - 0.6));
    if (shown !== race.countdownShown && race.countdown > 0.6) {
      race.countdownShown = shown;
      emit('beep', { final: false });
    }
    if (race.countdown <= 0.6 && race.countdownShown !== 0) {
      race.countdownShown = 0;
      emit('beep', { final: true });
    }
    if (race.countdown <= 0) {
      race.phase = PHASE.RACING;
      race.raceTime = 0;
      race.lapStart = 0;
      race.message = { text: 'GO!', until: 1.2 };
    }
    // Cars hold still on the grid; engines may rev (visual only).
    return;
  }

  if (race.phase !== PHASE.RACING && race.phase !== PHASE.FINISHED) return;

  race.raceTime += dt;
  if (race.message && race.raceTime > race.message.until) race.message = null;

  const player = race.cars[0];
  const racing = race.phase === PHASE.RACING;

  // A finished car coasts to a stop while still steering along the
  // track; it never just brakes in a straight line into a wall.
  const coastInput = (car, driver) => {
    const steer = aiInput(driver, race.track, dt).steer;
    // Ease off as the car slows, and release the brake once it has
    // nearly stopped: holding it would engage reverse.
    const speedAbs = Math.abs(car.speed);
    return {
      steer,
      throttle: 0,
      brake: speedAbs > 6 ? 0.5 : speedAbs > 0.5 ? 0.3 : 0,
      handbrake: false,
    };
  };
  const input = player.finished ? coastInput(player, race.coastDriver) : playerInput;
  const events = stepCar(player, input, dt, race.track);
  if (events.scraped) emit('scrape');
  if (events.driftStart) emit('drift');

  race.drivers.forEach((driver, i) => {
    const car = race.cars[i + 1];
    const inp = car.finished
      ? coastInput(car, driver)
      : aiInput(driver, race.track, dt);
    const ev = stepCar(car, inp, dt, race.track);
    if (ev.scraped && car === race.cars[1]) emit('scrapeFar');
    void ev;
  });

  collideCars(race.cars);

  // Laps + timing.
  for (const car of race.cars) {
    const crossed = updateLap(car, race.track, race.raceTime);
    car.totalProgress = (car.lap - 1) * race.track.length + car.lapProgress;
    if (crossed && car === player && racing) {
      const lapTime = race.raceTime - race.lapStart;
      race.lapStart = race.raceTime;
      race.lastLap = lapTime;
      race.lapTimes.push(lapTime);
      if (race.bestLap === null || lapTime < race.bestLap) race.bestLap = lapTime;
      if (car.lap > RACE_LAPS) {
        player.finished = true;
        player.finishTime = race.raceTime;
        race.message = { text: 'FINISH!', until: race.raceTime + 2 };
        emit('finish');
      } else {
        race.message = { text: `LAP ${car.lap}/${RACE_LAPS}`, until: race.raceTime + 1.6 };
        emit('lap');
      }
    }
    if (crossed && car !== player && car.lap > RACE_LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = race.raceTime;
    }
  }

  // After the player finishes, let the field settle, then show results.
  // The grace is generous so backmarkers still get a finish time.
  if (player.finished) {
    race.finishGrace += dt;
    if (race.finishGrace > 15 && !race.results) {
      race.results = positions(race);
      race.phase = PHASE.FINISHED;
      emit('results');
    }
  }
}

// Format seconds as M:SS.mmm for the HUD and results.
export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function gapText(race, car) {
  const player = race.cars[0];
  if (car === player) return '';
  if (car.finished && player.finished) {
    const gap = (car.finishTime ?? 0) - (player.finishTime ?? 0);
    return gap >= 0 ? `+${gap.toFixed(3)}` : `${gap.toFixed(3)}`;
  }
  const gap = player.totalProgress - car.totalProgress;
  return gap >= 0 ? `+${(gap / 1000).toFixed(2)} km` : `${(gap / 1000).toFixed(2)} km`;
}
