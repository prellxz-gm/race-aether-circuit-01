// Aether Circuit — screenshot scenes behind ?shot=start|play|action|end.
// Each scene plays the real rules forward from a fresh race for a fixed number
// of steps, the player ship steered by the same AI brain as the rivals, so the
// frame is what a short race really looks like and the same seed always gives
// the same frame. The page sets window.__shotReady after two paints.
import { RACE } from './config.js';
import { SHOTS } from './config.js';
import { actionScore } from './ai.js';

const STEP = RACE.fixedStep;

function runSeconds(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) game._step(STEP);
}

// The action scene hunts for the best overtake frame: two deterministic
// passes over the same race — the first finds the fastest moment with a
// rival close by, the second replays the race to exactly that moment.
function stageAction(game, seed) {
  let bestTime = 20;
  let bestScore = -Infinity;
  game._reset(seed);
  game.autopilot = true;
  game.screen = 'countdown';
  for (let i = 0; i < 60 / STEP; i += 1) {
    game._step(STEP);
    if (game.screen !== 'race') continue;
    const t = game.raceTime;
    if (t < 8) continue;
    const score = actionScore(game);
    if (score > bestScore) { bestScore = score; bestTime = t; }
    if (game.screen === 'finished') break;
  }
  game._reset(seed);
  game.autopilot = true;
  game.screen = 'countdown';
  runSeconds(game, RACE.countdownSeconds + bestTime);
}

export function stageShot(name, game, seed) {
  if (name === 'action') {
    stageAction(game, seed);
    return;
  }
  game._reset(seed);
  game.autopilot = true;
  game.screen = 'countdown';
  if (name === 'start') {
    // Through the lights: GO just sounded, the field launching off the grid.
    runSeconds(game, RACE.countdownSeconds + 1.5);
    game.screen = 'race';
    return;
  }
  const seconds = name === 'end' ? SHOTS.endLimitSeconds : SHOTS.playSeconds;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    game._step(STEP);
    if (game.screen === 'finished') break;
  }
  // The end scene must show the results screen; if the autopilot has not
  // finished in the limit, hold the frame at the final straight instead.
  if (name === 'end' && game.screen !== 'finished') game.screen = 'race';
}
