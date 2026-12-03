// Aether Circuit — hover-ship physics. One job: move a ship for one fixed step.
// Ships are hover craft: smooth acceleration, magnetic grip, and a light drift
// when the throttle lifts mid-corner. Boost is a managed resource with overheat.
import { BOOST, SHIP, TRACK } from './config.js';
import { nearestOnRoute } from './track.js';

export function makeShip(route, startDist, startLateral, heading, color, name, isPlayer) {
  return {
    route,
    x: 0, y: 0, heading,
    speed: 0,
    slipX: 0, slipY: 0, // lateral drift velocity, world space
    indexHint: 0,
    progress: startDist, // distance along the route this lap
    maxProgress: startDist,
    lap: 1,
    lapStartTime: 0,
    lapTimes: [],
    finished: false,
    finishTime: 0,
    boost: 80,
    heat: 0,
    overheated: 0, // seconds of forced cooldown left
    boosting: false,
    boostsUsed: 0,
    nextCheckpoint: 0, // checkpoints passed in order this lap; a lap only counts with all of them
    lastContactTime: -99,
    lastPadId: -1,
    lastGateId: -1,
    nearMissCooldown: 0,
    railHits: 0,
    color, name, isPlayer,
    // Input for this step, filled by the driver (human or AI).
    input: { throttle: 0, brake: 0, steer: 0, boost: false },
    // Events the step produced, consumed by the game (sound / particles / HUD).
    events: [],
  };
}

export function placeOnRoute(ship, dist, lateral) {
  const pts = ship.route.points;
  const length = ship.route.length;
  // Grid slots sit behind the line: wrap the position, never the progress.
  const wrapped = ((dist % length) + length) % length;
  let i = 0;
  let best = Infinity;
  for (let k = 0; k < pts.length; k += 1) {
    const d = Math.abs(pts[k].dist - wrapped);
    if (d < best) { best = d; i = k; }
  }
  const p = pts[i];
  ship.x = p.x + p.nx * lateral;
  ship.y = p.y + p.ny * lateral;
  ship.heading = Math.atan2(p.ty, p.tx);
  ship.indexHint = i;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function stepShip(ship, dt, time, pads, gates) {
  const input = ship.input;
  const events = ship.events;
  events.length = 0;

  // --- boost management: drain while boosting, heat builds, overheat locks it ---
  const wantBoost = input.boost && ship.boost > 0 && ship.overheated <= 0 && ship.speed > 60;
  ship.boosting = wantBoost;
  if (wantBoost) {
    if (!ship.wasBoosting) ship.boostsUsed += 1;
    ship.boost -= BOOST.drainPerSecond * dt;
    ship.heat += BOOST.heatPerSecond * dt;
    if (ship.heat >= 100) {
      ship.overheated = BOOST.overheatSeconds;
      ship.heat = 100;
      events.push({ type: 'overheat' });
    }
  } else {
    ship.heat = Math.max(0, ship.heat - BOOST.heatCoolPerSecond * dt);
    // Clean racing recharges the meter slowly, only while no contact recently.
    if (time - ship.lastContactTime > 2 && ship.speed > 120) {
      ship.boost = Math.min(BOOST.max, ship.boost + BOOST.cleanChargePerSecond * dt);
    }
  }
  if (ship.overheated > 0) ship.overheated -= dt;
  ship.wasBoosting = wantBoost;

  // --- longitudinal: throttle, brake, drag, off-track drag ---
  const near = nearestOnRoute(ship.route, ship.x, ship.y, ship.indexHint);
  ship.indexHint = near.index;
  const offTrack = Math.abs(near.lateral) > near.halfWidth;
  const topSpeed = wantBoost ? SHIP.boostMaxSpeed : SHIP.maxSpeed;
  const accel = wantBoost ? SHIP.boostAccel : SHIP.accel;
  if (input.throttle > 0) ship.speed += accel * input.throttle * dt;
  if (input.brake > 0) ship.speed -= SHIP.brake * input.brake * dt;
  ship.speed -= ship.speed * (offTrack ? SHIP.offTrackDrag : SHIP.drag) * dt;
  if (ship.speed > topSpeed) ship.speed = Math.max(topSpeed, ship.speed - 900 * dt);
  if (ship.speed < 0) ship.speed = 0;
  if (offTrack && ship.speed > 250) ship.speed = 250;

  // --- steering: turn rate grows with speed; lifting the throttle mid-corner
  // keeps a light sideways drift instead of a chained drift state ---
  const speedFactor = Math.min(1, ship.speed / 260);
  const gripFactor = offTrack ? 0.45 : 1;
  ship.heading += input.steer * SHIP.turnRate * speedFactor * gripFactor * dt;
  const coasting = input.throttle <= 0.05 && Math.abs(input.steer) > 0.4 && ship.speed > 240;
  const slipAmount = coasting ? SHIP.driftSlip : 0;
  const fx = Math.cos(ship.heading);
  const fy = Math.sin(ship.heading);
  const px = -fy;
  const py = fx;
  // Lateral slip: part of the forward velocity leaks sideways while coasting.
  const targetSlipX = px * ship.speed * slipAmount * Math.sign(input.steer);
  const targetSlipY = py * ship.speed * slipAmount * Math.sign(input.steer);
  const grip = SHIP.grip * dt;
  ship.slipX += (targetSlipX - ship.slipX) * Math.min(1, grip);
  ship.slipY += (targetSlipY - ship.slipY) * Math.min(1, grip);
  ship.x += (fx * ship.speed + ship.slipX) * dt;
  ship.y += (fy * ship.speed + ship.slipY) * dt;

  // --- track bounds: scrape, then the rail pushes the ship back ---
  const after = nearestOnRoute(ship.route, ship.x, ship.y, ship.indexHint);
  ship.indexHint = after.index;
  const edge = after.halfWidth;
  const lat = after.lateral;
  if (Math.abs(lat) > edge) {
    if (Math.abs(lat) > edge + TRACK.railMargin) {
      // Rail: push back inside, bleed speed, shake.
      const push = Math.abs(lat) - edge - 4;
      const dir = lat > 0 ? -1 : 1;
      ship.x += after.point.nx * dir * push;
      ship.y += after.point.ny * dir * push;
      ship.speed *= 0.82;
      ship.slipX *= 0.4;
      ship.slipY *= 0.4;
      ship.railHits += 1;
      ship.lastContactTime = time;
      events.push({ type: 'rail', strength: 1 });
    } else if (ship.speed > 140) {
      events.push({ type: 'scrape' });
    }
  }

  // --- progress along the route (wraps at the finish line) ---
  const raw = after.dist + after.along;
  let progress = raw;
  if (ship.progress > ship.route.length * 0.75 && raw < ship.route.length * 0.25) {
    progress = raw + ship.route.length; // crossed the line forward
  } else if (ship.progress < ship.route.length * 0.25 && raw > ship.route.length * 0.75) {
    progress = raw - ship.route.length; // crossed the line backward
  }
  ship.progress = progress;
  if (progress > ship.maxProgress) ship.maxProgress = progress;

  // --- boost pads: crossing one tops the meter up ---
  for (const pad of pads) {
    if (pad.id === ship.lastPadId) continue;
    if (Math.abs(progress - pad.dist) < TRACK.padLength / 2 && Math.abs(after.lateral) < pad.halfWidth) {
      ship.lastPadId = pad.id;
      ship.boost = Math.min(BOOST.max, ship.boost + BOOST.padCharge);
      ship.speed = Math.min(SHIP.boostMaxSpeed, ship.speed + 130);
      events.push({ type: 'pad' });
    }
  }
  if (ship.lastPadId >= 0 && Math.abs(progress - pads[ship.lastPadId].dist) > TRACK.padLength) {
    ship.lastPadId = -1;
  }

  // --- energy gates: an open gate charges the meter; a closed one never blocks ---
  for (const gate of gates) {
    if (gate.id === ship.lastGateId) continue;
    if (Math.abs(progress - gate.dist) < 26 && Math.abs(after.lateral) < gate.halfWidth) {
      ship.lastGateId = gate.id;
      if (gate.open) {
        ship.boost = Math.min(BOOST.max, ship.boost + BOOST.gateCharge);
        events.push({ type: 'gate' });
      } else {
        events.push({ type: 'gateClosed' });
      }
    }
  }
  if (ship.lastGateId >= 0) {
    const g = gates[ship.lastGateId];
    if (g && Math.abs(progress - g.dist) > 60) ship.lastGateId = -1;
  }

  if (ship.nearMissCooldown > 0) ship.nearMissCooldown -= dt;
  return near;
}

// Ship-to-ship contact: soft push-apart, small speed loss, no pile-ups.
export function collideShips(a, b, time) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = SHIP.radius * 2;
  if (d <= 0.01 || d >= min) return false;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  // A sideways kick so the same pair does not re-collide on the next frame
  // and grind both ships to a crawl; the speed penalty itself is rate-limited
  // to once per quarter second per ship for the same reason.
  a.slipX -= -ny * 46;
  a.slipY -= nx * 46;
  b.slipX += -ny * 46;
  b.slipY += nx * 46;
  if (time - (a.lastBumpTime ?? -99) > 0.25) { a.speed *= 0.94; a.lastBumpTime = time; }
  if (time - (b.lastBumpTime ?? -99) > 0.25) { b.speed *= 0.94; b.lastBumpTime = time; }
  a.lastContactTime = time;
  b.lastContactTime = time;
  a.events.push({ type: 'bump' });
  b.events.push({ type: 'bump' });
  return true;
}

// Near-miss: a faster ship sweeping past within a whisker, without touching.
// Only counts when the ships are actually close and the passer is quicker.
export function checkNearMiss(passer, other, time) {
  if (passer.nearMissCooldown > 0 || passer === other) return false;
  const dx = other.x - passer.x;
  const dy = other.y - passer.y;
  const d = Math.hypot(dx, dy);
  if (d < SHIP.radius * 2 || d > BOOST.nearMissDistance) return false;
  const relSpeed = Math.abs(passer.speed - other.speed);
  if (relSpeed < BOOST.nearMissMinRelativeSpeed) return false;
  // Must be passing alongside, not just sitting near each other.
  const forward = ((other.x - passer.x) * Math.cos(passer.heading) + (other.y - passer.y) * Math.sin(passer.heading));
  if (forward < -10) return false;
  passer.nearMissCooldown = 2;
  passer.boost = Math.min(BOOST.max, passer.boost + BOOST.nearMissCharge);
  passer.events.push({ type: 'nearMiss', x: other.x, y: other.y });
  return true;
}
