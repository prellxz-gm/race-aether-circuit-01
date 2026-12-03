// Aether Circuit — AI drivers. One job: decide throttle, steer and boost for a
// ship that is not driven by the player. Pure pursuit on the racing line, a
// braking point before tight corners, a per-driver route strategy at the split,
// and a light rubber-band so the field stays close for the whole race.
import { AI } from './config.js';
import { pointAtDistance } from './track.js';

export const DRIVERS = [
  { name: 'VESK', color: '#f5a524', route: 'upper', skill: 1.0, aggression: 0.8, lineOffset: -18 },
  { name: 'NOVA', color: '#b78cff', route: 'lower', skill: 0.99, aggression: 0.7, lineOffset: 16 },
  { name: 'ORIN', color: '#4ade80', route: 'alternate', skill: 0.97, aggression: 0.6, lineOffset: -6 },
  { name: 'KELD', color: '#f472b6', route: 'upper', skill: 0.95, aggression: 0.9, lineOffset: 24 },
  { name: 'SABLE', color: '#e8e6df', route: 'lower', skill: 0.93, aggression: 0.5, lineOffset: -26 },
];

export const PLAYER = { name: 'YOU', color: '#35e0d4', route: 'alternate', skill: 1.0, aggression: 0.7, lineOffset: 0 };

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Corner severity ahead: how much the route turns over the next stretch.
function curvatureAhead(route, dist, span) {
  const a = pointAtDistance(route, dist + span * 0.25);
  const b = pointAtDistance(route, dist + span);
  const turn = Math.abs(wrapAngle(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx)));
  return turn;
}

export function driveAI(ship, driver, dt, race) {
  const route = ship.route;
  const look = AI.lookaheadBase + ship.speed * AI.lookaheadSpeed;
  const target = pointAtDistance(route, ship.progress + look);
  // Each driver holds their own line: a lateral offset off the centreline, so
  // the field spreads across the deck instead of queuing on one line.
  let offset = driver.lineOffset ?? 0;
  // Overtake: a rival right ahead on our line means we aim for the free side
  // of the deck instead of ramming them — without this, two ships on the
  // same line lock together and grind to a crawl.
  if (race && race.ships) {
    for (const other of race.ships) {
      if (other === ship || other.finished) continue;
      const dx = other.x - ship.x;
      const dy = other.y - ship.y;
      const ahead = dx * Math.cos(ship.heading) + dy * Math.sin(ship.heading);
      const side = -dx * Math.sin(ship.heading) + dy * Math.cos(ship.heading);
      if (ahead > 0 && ahead < 120 && Math.abs(side) < 48) {
        offset += side > 0 ? -36 : 36;
        break;
      }
    }
  }
  const tx = target.x + target.nx * offset;
  const ty = target.y + target.ny * offset;
  const desired = Math.atan2(ty - ship.y, tx - ship.x);
  let steer = wrapAngle(desired - ship.heading);
  steer = Math.max(-1, Math.min(1, steer * 1.3));

  // Brake early for corners: the tighter the turn ahead, the earlier we lift.
  const corner = curvatureAhead(route, ship.progress, 150 + ship.speed * 0.35);
  let targetSpeed = 540 * driver.skill * (ship.skillJitter || 1);
  if (corner > 0.55) targetSpeed = 330;
  else if (corner > 0.3) targetSpeed = 440;
  else if (corner > 0.15) targetSpeed = 500;

  // Rubber-band: a touch quicker when behind the player, a touch slower ahead.
  if (race && race.player && race.player !== ship) {
    const gap = race.playerRaceDistance - shipRaceDistance(ship, race);
    const band = Math.max(-AI.rubberBand, Math.min(AI.rubberBand, gap / 9000));
    targetSpeed *= 1 + band;
  }

  const input = ship.input;
  input.steer = steer;
  input.throttle = ship.speed < targetSpeed ? 1 : 0;
  input.brake = ship.speed > targetSpeed + 60 ? 1 : 0;
  // Boost on a straight when the meter is full enough and not overheated.
  input.boost = corner < 0.12 && ship.speed > 380 && ship.boost > 55 && ship.overheated <= 0;
  return input;
}

function shipRaceDistance(ship, race) {
  return (ship.lap - 1) * ship.route.length + Math.min(ship.progress, ship.route.length);
}

// Choose the branch for the next lap: a fixed preference, or alternate laps.
export function chooseBranch(driver, lap) {
  if (driver.route === 'upper') return 'upper';
  if (driver.route === 'lower') return 'lower';
  return lap % 2 === 1 ? 'upper' : 'lower';
}

// The autopilot used by ?shot= scenes: the same AI brain driving the player ship,
// with a human-like habit of boosting on straights and taking the upper bridge.
export function driveAutopilot(ship, dt, race) {
  const brain = { name: 'AUTO', color: ship.color, route: 'alternate', skill: 1.0, aggression: 0.7, lineOffset: 0 };
  return driveAI(ship, brain, dt, race);
}

// Score of the frame for the action shot: fast, and a rival close by.
export function actionScore(game) {
  const player = game.player;
  let nearest = Infinity;
  for (const ship of game.ships) {
    if (ship === player || ship.finished) continue;
    const d = Math.hypot(ship.x - player.x, ship.y - player.y);
    if (d < nearest) nearest = d;
  }
  if (nearest > 260) return -1;
  return player.speed - nearest * 1.2;
}
