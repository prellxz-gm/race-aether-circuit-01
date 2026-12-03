// Aether Circuit — game core. One job: own the race state machine and step it.
// Screens: title -> countdown -> race -> finished (P pauses anywhere in race).
// The race is 3 laps over a split sky-track, 6 hover ships, boost management,
// dynamic energy gates and live positions. Fixed timestep 1/60 throughout.
import { BOOST, RACE, SHIP, VIEW } from './config.js';
import { buildRoute, buildTrack, pointAtDistance } from './track.js';
import { checkNearMiss, collideShips, makeShip, placeOnRoute, stepShip } from './physics.js';
import { chooseBranch, driveAI, DRIVERS, PLAYER } from './ai.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';
import { drawResults, drawTitle, formatTime, makeRenderer, renderGame } from './render.js';
import { mulberry32 } from './random.js';
import { stageShot } from './shots.js';

const GRID_LATERAL = [-32, 32, -32, 32, -32, 32];

export function createGame(canvas) {
  const renderer = makeRenderer(canvas);
  const audio = makeAudio();
  const input = makeInput();
  input.attach();

  const track = buildTrack();
  const game = {
    canvas,
    track,
    routePre: track.pre,
    routePost: track.post,
    routeUpper: track.branches.upper.path,
    routeLower: track.branches.lower.path,
    ships: [],
    player: null,
    screen: 'title',
    time: 0,
    raceTime: 0,
    countdown: RACE.countdownSeconds,
    countdownValue: 3,
    countdownBeeped: -1,
    camera: { x: 1300, y: 900, zoom: 0.85 },
    particles: [],
    popups: [],
    shake: 0,
    positions: new Map(),
    playerRaceDistance: 0,
    nextGateLabel: '',
    menuBlink: true,
    gateCycle: 0, // seconds into the 10 s open/close cycle of the post gate
    seed: 7,
    rng: mulberry32(7),
    autopilot: false,
    finishedAt: 0,
    renderPads: [],
    renderGates: [],
  };

  // World positions of every boost pad and energy gate, for rendering. Pads
  // and gates live on both branches, so they are computed once from the two
  // full routes; the per-ship copies in physics only carry distances.
  function buildRenderFixtures() {
    const routes = { upper: buildRoute(track, 'upper'), lower: buildRoute(track, 'lower') };
    const preLen = track.pre.length;
    const pads = [];
    const gates = [];
    for (const shared of track.sharedPads) {
      const route = routes.upper;
      const base = shared.section === 'pre' ? 0 : preLen + (route.length - preLen - track.post.length);
      const len = shared.section === 'pre' ? preLen : track.post.length;
      const pos = pointAtDistance(route, base + shared.at * len);
      pads.push({ ...pos, halfWidth: 58 });
    }
    for (const branch of ['upper', 'lower']) {
      const route = routes[branch];
      const branchLen = route.length - preLen - track.post.length;
      for (const at of track.branches[branch].pads) {
        const pos = pointAtDistance(route, preLen + at * branchLen);
        pads.push({ ...pos, halfWidth: track.branches[branch].halfWidth - 6 });
      }
      const gatePos = pointAtDistance(route, preLen + branchLen * 0.5);
      gates.push({ ...gatePos, halfWidth: track.branches[branch].halfWidth, branch, kind: 'branch', open: branch === 'upper', timeToOpen: 0 });
    }
    const cyclePos = pointAtDistance(routes.upper, preLen + (routes.upper.length - preLen - track.post.length) + track.post.length * 0.5);
    gates.push({ ...cyclePos, halfWidth: 58, branch: null, kind: 'cycle', open: true, timeToOpen: 0 });
    game.renderPads = pads;
    game.renderGates = gates;
  }
  buildRenderFixtures();

  function updateRenderGates() {
    for (const gate of game.renderGates) {
      if (gate.kind === 'branch') {
        gate.open = gate.branch === 'upper' ? game.player.lap % 2 === 1 : game.player.lap % 2 === 0;
        gate.timeToOpen = 0;
      } else {
        const phase = game.gateCycle % 10;
        gate.open = phase < 6;
        gate.timeToOpen = gate.open ? 0 : 10 - phase;
      }
    }
  }

  // Boost pads and energy gates along one ship's route, by distance.
  function buildPadsAndGates(route) {
    const pads = [];
    const gates = [];
    const preLen = track.pre.length;
    const branchLen = route.length - track.pre.length - track.post.length;
    const postStart = preLen + branchLen;
    let id = 0;
    for (const shared of track.sharedPads) {
      const base = shared.section === 'pre' ? 0 : postStart;
      const len = shared.section === 'pre' ? preLen : track.post.length;
      pads.push({ id: id++, dist: base + shared.at * len, halfWidth: 58 });
    }
    for (const at of track.branches[route.branch].pads) {
      pads.push({ id: id++, dist: preLen + at * branchLen, halfWidth: track.branches[route.branch].halfWidth - 6 });
    }
    gates.push({ id: 0, dist: preLen + branchLen * 0.5, halfWidth: track.branches[route.branch].halfWidth, branch: route.branch, kind: 'branch' });
    gates.push({ id: 1, dist: postStart + track.post.length * 0.5, halfWidth: 58, branch: null, kind: 'cycle' });
    return { pads, gates };
  }

  function spawnShip(driver, gridSlot, isPlayer) {
    const branch = chooseBranch(driver, 1);
    const route = buildRoute(track, branch);
    const ship = makeShip(route, 0, 0, 0, driver.color, driver.name, isPlayer);
    ship.shape = isPlayer ? 'dart' : ['wing', 'needle', 'broad', 'arrow', 'kite'][gridSlot % 5];
    ship.driver = driver;
    const dist = -40 - gridSlot * 55;
    placeOnRoute(ship, dist, GRID_LATERAL[gridSlot % GRID_LATERAL.length]);
    ship.progress = dist;
    ship.maxProgress = dist;
    const pg = buildPadsAndGates(route);
    ship.pads = pg.pads;
    ship.gates = pg.gates;
    return ship;
  }

  function reset(seed) {
    game.seed = seed;
    game.rng = mulberry32(seed);
    game.ships = [];
    game.particles = [];
    game.popups = [];
    game.raceTime = 0;
    game.time = 0;
    game.shake = 0;
    game.gateCycle = 0;
    game.countdown = RACE.countdownSeconds;
    game.countdownValue = 3;
    game.countdownBeeped = -1;
    game.finishedAt = 0;
    // Grid: the player starts P5, four rivals ahead, one behind — room to overtake.
    const grid = [DRIVERS[0], DRIVERS[1], DRIVERS[2], DRIVERS[3], PLAYER, DRIVERS[4]];
    grid.forEach((driver, slot) => {
      const ship = spawnShip(driver, slot, driver === PLAYER);
      // A small per-seed skill jitter, so ?shot=&seed=N really stages a
      // different race instead of the same one every time.
      ship.skillJitter = 0.97 + game.rng() * 0.06;
      game.ships.push(ship);
      if (ship.isPlayer) game.player = ship;
    });
    updatePositions();
    game.camera.x = game.player.x;
    game.camera.y = game.player.y;
  }

  function raceDistance(ship) {
    if (ship.finished) return 1e9 - ship.finishTime;
    return (ship.lap - 1) * ship.route.length + Math.min(Math.max(ship.progress, 0), ship.route.length);
  }

  function updatePositions() {
    const ordered = [...game.ships].sort((a, b) => raceDistance(b) - raceDistance(a));
    game.positions = new Map(ordered.map((ship, i) => [ship, i + 1]));
    game.playerRaceDistance = raceDistance(game.player);
  }

  function spawnParticles(x, y, count, color, speed, size, life) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      game.particles.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: life * (0.6 + Math.random() * 0.4), maxLife: life,
        color, size,
      });
    }
  }

  function addPopup(text, color) {
    game.popups.push({ text, color, life: 1.4, maxLife: 1.4 });
    if (game.popups.length > 3) game.popups.shift();
  }

  function handleShipEvents(ship, events) {
    for (const e of events) {
      if (e.type === 'rail') {
        spawnParticles(ship.x, ship.y, 10, '#ffd27d', 260, 4, 0.5);
        if (ship.isPlayer) { game.shake = 14; audio.thud(); }
      } else if (e.type === 'scrape') {
        spawnParticles(ship.x, ship.y, 2, '#ffd27d', 160, 3, 0.35);
        if (ship.isPlayer) audio.scrape();
      } else if (e.type === 'pad') {
        spawnParticles(ship.x, ship.y, 8, '#f5a524', 200, 4, 0.5);
        if (ship.isPlayer) { addPopup('BOOST PAD +34', '#f5a524'); audio.boostWhoosh(); }
      } else if (e.type === 'gate') {
        spawnParticles(ship.x, ship.y, 10, '#35e0d4', 220, 4, 0.6);
        if (ship.isPlayer) { addPopup('ENERGY GATE +25', '#35e0d4'); audio.gateChime(); }
      } else if (e.type === 'nearMiss') {
        spawnParticles(e.x, e.y, 12, '#7df9ff', 300, 3, 0.5);
        if (ship.isPlayer) { addPopup('NEAR MISS +12', '#7df9ff'); audio.nearMiss(); }
      } else if (e.type === 'overheat') {
        if (ship.isPlayer) { addPopup('OVERHEAT!', '#ff5a5a'); audio.overheat(); }
      } else if (e.type === 'bump') {
        if (ship.isPlayer) { game.shake = Math.max(game.shake, 6); audio.thud(); }
      }
    }
  }

  function crossFinish(ship) {
    const lapTime = game.raceTime - ship.lapStartTime;
    ship.lapTimes.push(lapTime);
    if (ship.bestLap === undefined || lapTime < ship.bestLap) ship.bestLap = lapTime;
    ship.progress -= ship.route.length;
    ship.maxProgress = ship.progress;
    ship.prevProgress = ship.progress;
    ship.lap += 1;
    ship.lapStartTime = game.raceTime;
    ship.nextCheckpoint = 0;
    if (ship.lap > RACE.laps) {
      ship.finished = true;
      ship.finishTime = game.raceTime;
      if (ship.isPlayer) {
        game.screen = 'finished';
        game.finishedAt = game.time;
        game.popups.length = 0;
        audio.fanfare();
      }
      return;
    }
    // New lap, new route choice at the split.
    const branch = chooseBranch(ship.driver, ship.lap);
    if (branch !== ship.route.branch) {
      ship.route = buildRoute(track, branch);
      const pg = buildPadsAndGates(ship.route);
      ship.pads = pg.pads;
      ship.gates = pg.gates;
      ship.lastPadId = -1;
      ship.lastGateId = -1;
      ship.indexHint = 0;
    }
    if (ship.isPlayer) addPopup(`LAP ${Math.min(ship.lap, 3)}/3`, '#ffffff');
  }

  function updateGateStates(ship) {
    for (const gate of ship.gates) {
      if (gate.kind === 'branch') {
        // The upper bridge is energised on odd laps, the lower cut on even laps.
        gate.open = gate.branch === 'upper' ? ship.lap % 2 === 1 : ship.lap % 2 === 0;
        gate.timeToOpen = 0;
      } else {
        // The post-straight gate cycles: open 6 s, closed 4 s, with a warning.
        const phase = game.gateCycle % 10;
        gate.open = phase < 6;
        gate.timeToOpen = gate.open ? 0 : 10 - phase;
      }
    }
  }

  function stepRace(dt) {
    game.raceTime += dt;
    game.gateCycle += dt;
    updateRenderGates();
    for (const ship of game.ships) {
      if (ship.finished) continue;
      if (ship.isPlayer && !game.autopilot) ship.input = input.drive();
      else driveAI(ship, ship.driver, dt, game);
      updateGateStates(ship);
      stepShip(ship, dt, game.raceTime, ship.pads, ship.gates);
      handleShipEvents(ship, ship.events);
      // Checkpoints, in order: they only advance when the ship moves forward
      // through them a step at a time. A jump of more than 40 px in one step
      // is a teleport, not driving, so it advances nothing — and a lap only
      // counts with every checkpoint behind the ship and the ship moving
      // forward across the line, so reversing across it counts nothing.
      const checkpoints = track.checkpointFractions.slice(1);
      const prev = ship.prevProgress ?? ship.progress;
      let delta = ship.progress - prev;
      if (delta > ship.route.length / 2) delta -= ship.route.length;
      if (delta < -ship.route.length / 2) delta += ship.route.length;
      ship.prevProgress = ship.progress;
      if (Math.abs(delta) < 40 && ship.progress < ship.route.length) {
        const frac = Math.min(1, Math.max(0, ship.progress / ship.route.length));
        while (ship.nextCheckpoint < checkpoints.length && frac >= checkpoints[ship.nextCheckpoint]) {
          ship.nextCheckpoint += 1;
        }
      }
      if (ship.progress >= ship.route.length && ship.nextCheckpoint >= checkpoints.length) {
        const at = pointAtDistance(ship.route, ship.route.length - 1);
        const vx = Math.cos(ship.heading) * ship.speed + ship.slipX;
        const vy = Math.sin(ship.heading) * ship.speed + ship.slipY;
        if (vx * at.tx + vy * at.ty > 50) crossFinish(ship);
      }
    }
    // Ship-to-ship contact and near-miss detection.
    for (let i = 0; i < game.ships.length; i += 1) {
      for (let j = i + 1; j < game.ships.length; j += 1) {
        const a = game.ships[i];
        const b = game.ships[j];
        if (a.finished || b.finished) continue;
        if (collideShips(a, b, game.raceTime)) {
          spawnParticles((a.x + b.x) / 2, (a.y + b.y) / 2, 6, '#ffd27d', 200, 3, 0.4);
        }
        checkNearMiss(a, b, game.raceTime);
        checkNearMiss(b, a, game.raceTime);
      }
    }
    // Boost trails.
    for (const ship of game.ships) {
      if (ship.boosting) {
        const bx = ship.x - Math.cos(ship.heading) * 18;
        const by = ship.y - Math.sin(ship.heading) * 18;
        spawnParticles(bx, by, 2, '#35e0d4', 60, 3, 0.4);
      }
    }
    updatePositions();
    // Camera: follow the player with a velocity lookahead.
    const look = 0.28;
    const tx = game.player.x + Math.cos(game.player.heading) * game.player.speed * look;
    const ty = game.player.y + Math.sin(game.player.heading) * game.player.speed * look;
    game.camera.x += (tx - game.camera.x) * Math.min(1, 5 * dt);
    game.camera.y += (ty - game.camera.y) * Math.min(1, 5 * dt);
    game.shake = Math.max(0, game.shake - 40 * dt);
    // Particles and popups.
    for (const p of game.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    game.particles = game.particles.filter((p) => p.life > 0);
    for (const pop of game.popups) pop.life -= dt;
    game.popups = game.popups.filter((p) => p.life > 0);
    // Next gate / route hint for the HUD.
    const p = game.player;
    const j1Dist = track.pre.length;
    if (p.progress > j1Dist - 500 && p.progress < j1Dist + 50) {
      game.nextGateLabel = p.route.branch === 'upper'
        ? 'SPLIT: UPPER BRIDGE — 3 BOOST PADS'
        : 'SPLIT: LOWER CUT — SHORTER, NARROWER';
    } else {
      const gate = p.gates.find((g) => g.dist > p.progress && g.dist - p.progress < 700);
      if (gate) {
        game.nextGateLabel = gate.open ? 'NEXT GATE: OPEN — FLY THROUGH FOR +25 BOOST' : 'NEXT GATE: CLOSED — NO CHARGE THIS LAP';
      } else {
        game.nextGateLabel = '';
      }
    }
    audio.hum(p.finished ? 0 : p.speed, p.finished ? false : p.boosting);
  }

  function stepCountdown(dt) {
    game.countdown -= dt;
    const value = Math.ceil(game.countdown);
    game.countdownValue = value;
    if (value !== game.countdownBeeped && value >= 1) {
      game.countdownBeeped = value;
      audio.beep(false);
    }
    if (game.countdown <= 0) {
      game.screen = 'race';
      game.countdownValue = 0;
      audio.go();
      for (const ship of game.ships) ship.lapStartTime = 0;
    }
  }

  function step(dt) {
    game.time += dt;
    game.menuBlink = Math.floor(game.time * 1.6) % 2 === 0;
    if (game.screen === 'countdown') stepCountdown(dt);
    // After the player finishes, the race keeps running behind the results
    // screen until every ship has crossed, so the field is never frozen.
    else if (game.screen === 'race' || game.screen === 'finished') stepRace(dt);
  }

  function render() {
    const ctx = renderer.ctx;
    if (game.screen === 'title') {
      renderGame(renderer, game, false);
      drawTitle(ctx, game);
      return;
    }
    renderGame(renderer, game);
    if (game.screen === 'finished') drawResults(ctx, game);
  }

  function startRace() {
    audio.ensure();
    reset(game.seed);
    game.screen = 'countdown';
  }

  function handleKeys() {
    if (input.consume('KeyM')) {
      audio.setMuted(!audio.muted);
    }
    if (game.screen === 'title') {
      if (input.consume('Enter') || input.consume('Space') || input.mouseClicked) startRace();
    } else if (game.screen === 'race' || game.screen === 'countdown') {
      if (input.consume('KeyP')) {
        game.screen = 'paused';
        audio.hum(0, false);
      } else if (input.consume('KeyR')) {
        startRace();
      }
    } else if (game.screen === 'paused') {
      if (input.consume('KeyP') || input.consume('Enter')) game.screen = 'race';
      else if (input.consume('KeyR')) startRace();
    } else if (game.screen === 'finished') {
      if (input.consume('KeyR') || input.consume('Enter')) startRace();
    }
  }

  // Main loop: fixed timestep accumulator, render every frame.
  let last = 0;
  let acc = 0;
  let paints = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    handleKeys();
    if (!game.shotMode && game.screen !== 'paused' && game.screen !== 'title') {
      acc += dt;
      while (acc >= RACE.fixedStep) {
        step(RACE.fixedStep);
        acc -= RACE.fixedStep;
      }
    } else if (game.screen === 'title') {
      game.time += dt;
      game.menuBlink = Math.floor(game.time * 1.6) % 2 === 0;
    }
    render();
    input.endFrame();
    if (game.shotMode) {
      paints += 1;
      if (paints >= 2) window.__shotReady = true;
    }
    requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.screen === 'race') game.screen = 'paused';
  });

  // Hooks for the ?shot= staging in shots.js and for the playtest harness.
  // Assigned before the shot block below: staging steps the game itself.
  game._step = step;
  game._reset = reset;
  game._startRace = startRace;
  game._formatTime = formatTime;
  game._placeOnRoute = placeOnRoute;

  reset(7);

  // Screenshot mode: stage a real race scene from the URL, freeze it, and
  // signal readiness after two paints so the capture is deterministic.
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot) {
    const seed = Number.parseInt(params.get('seed') || '7', 10) || 7;
    game.shotMode = true;
    stageShot(shot, game, seed);
  }

  requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });

  return game;
}

// Boot: the page only wires the canvas to the game.
const canvas = document.getElementById('game');
const game = createGame(canvas);
window.__game = game;
export { game };
