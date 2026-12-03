// Midnight Asphalt — staged screenshot scenes.
// One job: drive the game into a photogenic state for each screenshot
// (?shot=start|play|end&seed=1) with a deterministic autopilot, so the
// cover and the other shots show a real race, not a menu.

import { aiInput, makeAiDriver } from './ai.js';
import { PHASE, stepRace } from './race.js';

const DT = 1 / 60;

// An autopilot drives the player's car exactly like an AI opponent.
function autopilotFor(race) {
  return makeAiDriver(race.cars[0], 0.985, () => {
    // The autopilot chases the car ahead of the player instead of itself.
    const rivals = race.cars.slice(1);
    return Math.max(...rivals.map((c) => c.totalProgress));
  });
}

// Step the race `seconds` forward at a fixed timestep, with the autopilot
// on the player's car and the AI on the rest. No rendering in between.
export function simulate(race, seconds, autopilot) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    const input = autopilot ? aiInput(autopilot, race.track, DT) : { steer: 0, throttle: 0, brake: 0, handbrake: false };
    stepRace(race, input, DT);
    if (race.phase === PHASE.FINISHED) break;
  }
}

// Stage one scene. Returns when the game is posed and ready to render.
// - start: the grid, lights on, engines revving.
// - play:  ~20 s into the race, mid-pack, mid-corner, cars close.
// - end:   the race run to its finish, results table up.
export function stageShot(race, shot) {
  if (shot === 'start') {
    race.phase = PHASE.COUNTDOWN;
    race.countdown = 3.55; // first red light lit
    race.countdownShown = 3;
    return 'countdown';
  }
  const autopilot = autopilotFor(race);
  race.phase = PHASE.COUNTDOWN;
  race.countdown = 0; // skip straight past the lights
  race.countdownShown = 0;
  stepRace(race, { steer: 0, throttle: 0, brake: 0, handbrake: false }, DT);
  if (shot === 'play') {
    simulate(race, 19 + 0.4, autopilot);
    return 'racing';
  }
  if (shot === 'end') {
    // Run the whole race at full speed until the results are in.
    simulate(race, 420, autopilot);
    return 'finished';
  }
  return 'menu';
}
