// Aether Circuit — rendering. One job: draw the world, the ships and the HUD.
// The look is a dusk sky-city far below a floating slate track: deep indigo and
// amber on the horizon, restrained cyan and amber accents on the track itself.
// No neon soup: the deck stays dark slate, the glow stays on edges and pads.
import { VIEW } from './config.js';
import { pointAtDistance } from './track.js';

const SKY_TOP = '#0b1026';
const SKY_MID = '#1b2340';
const SKY_LOW = '#3a2c4d';
const HORIZON = '#b4632a';
const DECK = '#33415f';
const DECK_EDGE = '#35e0d4';
const DECK_EDGE_DIM = '#2a7f8c';
const AMBER = '#f5a524';

// Ship silhouettes, each a distinct outline so the field reads at a glance.
const SILHOUETTES = {
  dart: [[20, 0], [-12, -11], [-7, 0], [-12, 11]],
  wing: [[16, 0], [-4, -16], [-14, -9], [-9, 0], [-14, 9], [-4, 16]],
  needle: [[24, 0], [-14, -6], [-18, 0], [-14, 6]],
  broad: [[14, 0], [4, -13], [-16, -13], [-11, 0], [-16, 13], [4, 13]],
  arrow: [[18, 0], [-16, -8], [-8, 0], [-16, 8]],
  kite: [[12, -12], [20, 0], [12, 12], [-14, 6], [-10, 0], [-14, -6]],
};

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const cityFar = buildCityLayer(9, 0.55);
  const cityNear = buildCityLayer(23, 0.8);
  return { ctx, cityFar, cityNear };
}

// A pre-rendered strip of distant towers with lit windows along the bottom
// of the screen, drawn once. The towers are lighter than the night sky so
// the city reads as a place far below the track, not as empty gradient.
function buildCityLayer(seed, alpha) {
  const c = document.createElement('canvas');
  c.width = VIEW.width;
  c.height = VIEW.height;
  const g = c.getContext('2d');
  let s = seed * 7919 + 13;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < 46; i += 1) {
    const bw = 50 + rnd() * 90;
    const bh = 90 + rnd() * 200;
    const x = rnd() * VIEW.width;
    const y = VIEW.height - bh;
    g.fillStyle = `rgba(58, 70, 112, ${alpha})`;
    g.fillRect(x, y, bw, bh);
    g.fillStyle = 'rgba(245, 180, 90, 0.75)';
    for (let wy = y + 10; wy < VIEW.height - 8; wy += 18) {
      for (let wx = x + 7; wx < x + bw - 7; wx += 15) {
        if (rnd() < 0.3) g.fillRect(wx, wy, 5, 6);
      }
    }
  }
  return c;
}

function drawSky(ctx, cam) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, SKY_TOP);
  grad.addColorStop(0.55, SKY_MID);
  grad.addColorStop(0.82, SKY_LOW);
  grad.addColorStop(1, HORIZON);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Stars in the upper sky.
  ctx.fillStyle = 'rgba(220, 230, 255, 0.7)';
  for (let i = 0; i < 70; i += 1) {
    const x = (i * 173.3) % VIEW.width;
    const y = (i * 97.7) % 300;
    ctx.fillRect(x, y, 1.5, 1.5);
  }
}

function drawCity(ctx, cam, layer, parallax) {
  // Screen-space strip along the bottom, scrolling slowly with the camera.
  const off = ((-cam.x * parallax) % VIEW.width + VIEW.width) % VIEW.width;
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.drawImage(layer, off - VIEW.width, 0);
  ctx.drawImage(layer, off, 0);
  ctx.restore();
}

// The floating deck: a ribbon built from the route's edge points, with a soft
// under-shadow so the track reads as hovering over the void.
function drawRouteRibbon(ctx, route, edgeColor) {
  const pts = route.points;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i];
    const x = p.x + p.nx * p.halfWidth;
    const y = p.y + p.ny * p.halfWidth;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const p = pts[i];
    ctx.lineTo(p.x - p.nx * p.halfWidth, p.y - p.ny * p.halfWidth);
  }
  ctx.closePath();
  // Under-shadow: the deck floats, so it casts a soft shadow on the void.
  ctx.fillStyle = 'rgba(3, 5, 12, 0.65)';
  ctx.save();
  ctx.translate(0, 18);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = DECK;
  ctx.fill();
  ctx.strokeStyle = edgeColor;
  ctx.lineWidth = 3;
  ctx.stroke();
  // Inner pinstripe so the deck reads as a built structure, not a flat fill.
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i];
    const inset = p.halfWidth - 7;
    const x = p.x + p.nx * inset;
    const y = p.y + p.ny * inset;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const p = pts[i];
    const inset = p.halfWidth - 7;
    ctx.lineTo(p.x - p.nx * inset, p.y - p.ny * inset);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Centre dashes.
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 8) {
    const p = pts[i];
    ctx.moveTo(p.x - p.tx * 10, p.y - p.ty * 10);
    ctx.lineTo(p.x + p.tx * 10, p.y + p.ty * 10);
  }
  ctx.strokeStyle = 'rgba(200, 215, 235, 0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawPad(ctx, pad) {
  ctx.save();
  ctx.translate(pad.x, pad.y);
  ctx.rotate(Math.atan2(pad.ty, pad.tx));
  ctx.fillStyle = 'rgba(245, 165, 36, 0.28)';
  ctx.fillRect(-34, -pad.halfWidth + 6, 68, pad.halfWidth * 2 - 12);
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 2;
  ctx.strokeRect(-34, -pad.halfWidth + 6, 68, pad.halfWidth * 2 - 12);
  ctx.restore();
  // Label upright in world space, so it reads from any approach angle.
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BOOST', pad.x, pad.y + 5);
}

function drawGate(ctx, gate, time) {
  const warning = !gate.open && gate.timeToOpen < 3 && gate.timeToOpen > 0;
  const blink = warning && Math.floor(time * 4) % 2 === 0;
  ctx.save();
  ctx.translate(gate.x, gate.y);
  ctx.rotate(Math.atan2(gate.ty, gate.tx));
  const color = gate.open ? DECK_EDGE : AMBER;
  ctx.strokeStyle = blink ? '#ffffff' : color;
  ctx.lineWidth = gate.open ? 3 : 5;
  ctx.beginPath();
  ctx.moveTo(0, -gate.halfWidth);
  ctx.lineTo(0, gate.halfWidth);
  ctx.stroke();
  ctx.fillStyle = blink ? '#ffffff' : color;
  ctx.beginPath();
  ctx.arc(0, -gate.halfWidth, 6, 0, Math.PI * 2);
  ctx.arc(0, gate.halfWidth, 6, 0, Math.PI * 2);
  ctx.fill();
  if (gate.open) {
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = DECK_EDGE;
    ctx.fillRect(-8, -gate.halfWidth, 16, gate.halfWidth * 2);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (warning) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`OPENS ${Math.ceil(gate.timeToOpen)}`, gate.x, gate.y - gate.halfWidth - 10);
  }
}

function drawFinishLine(ctx, track, route) {
  const p = pointAtDistance(route, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(p.ty, p.tx));
  const w = p.halfWidth * 2;
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 10; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f2f2f2' : '#141414';
      ctx.fillRect(-8 + row * 8, -w / 2 + (col * w) / 10, 8, w / 10);
    }
  }
  ctx.restore();
}

function drawShip(ctx, ship, time) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.heading);
  // Thruster flame, longer while boosting.
  const flame = ship.boosting ? 26 + Math.random() * 10 : 12 + Math.sin(time * 30) * 3;
  ctx.fillStyle = ship.boosting ? '#7df9ff' : 'rgba(245, 165, 36, 0.9)';
  ctx.beginPath();
  ctx.moveTo(-12, -4);
  ctx.lineTo(-12 - flame, 0);
  ctx.lineTo(-12, 4);
  ctx.closePath();
  ctx.fill();
  // Hull silhouette.
  const shape = SILHOUETTES[ship.shape] || SILHOUETTES.dart;
  ctx.beginPath();
  shape.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = ship.color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Cockpit dot.
  ctx.fillStyle = 'rgba(10, 16, 30, 0.9)';
  ctx.beginPath();
  ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Name tag above AI ships.
  if (!ship.isPlayer) {
    ctx.fillStyle = 'rgba(230, 236, 245, 0.85)';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ship.name, ship.x, ship.y - 26);
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawSpeedLines(ctx, speed) {
  if (speed < 430) return;
  const strength = Math.min(1, (speed - 430) / 350);
  ctx.save();
  ctx.strokeStyle = `rgba(200, 230, 255, ${0.35 * strength})`;
  ctx.lineWidth = 2;
  const cx = VIEW.width / 2;
  const cy = VIEW.height / 2;
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2 + 0.3;
    const r1 = 300;
    const r2 = 300 + 40 + strength * 70;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderGame(r, game, showHud = true) {
  const { ctx } = r;
  const player = game.player;
  const cam = game.camera;
  ctx.save();
  drawSky(ctx, cam);
  drawCity(ctx, cam, r.cityFar, 0.12);
  drawCity(ctx, cam, r.cityNear, 0.25);
  // World space with camera + shake.
  const shakeX = (Math.random() - 0.5) * game.shake;
  const shakeY = (Math.random() - 0.5) * game.shake;
  ctx.translate(VIEW.width / 2 - cam.x + shakeX, VIEW.height / 2 - cam.y + shakeY);
  ctx.scale(cam.zoom, cam.zoom);
  drawRouteRibbon(ctx, game.routeUpper, DECK_EDGE_DIM);
  drawRouteRibbon(ctx, game.routeLower, AMBER);
  drawRouteRibbon(ctx, game.routePre, DECK_EDGE);
  drawRouteRibbon(ctx, game.routePost, DECK_EDGE);
  drawFinishLine(ctx, game.track, game.player.route);
  for (const pad of game.renderPads) drawPad(ctx, pad);
  for (const gate of game.renderGates) drawGate(ctx, gate, game.time);
  drawParticles(ctx, game.particles);
  const ordered = [...game.ships].sort((a, b) => a.y - b.y);
  for (const ship of ordered) drawShip(ctx, ship, game.time);
  ctx.restore();
  drawSpeedLines(ctx, player.speed);
  if (showHud) drawHud(ctx, game);
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(8, 12, 24, 0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * Math.min(1, Math.max(0, frac))), h - 4);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  if (label) {
    ctx.fillStyle = '#e8ecf5';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h / 2 + 5);
  }
}

function drawHud(ctx, game) {
  const player = game.player;
  const pos = game.positions.get(player) || 6;
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap and position, big enough to read at 300 px wide.
  ctx.fillStyle = 'rgba(8, 12, 24, 0.66)';
  ctx.fillRect(16, 14, 300, 92);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 32px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap, 3)}/3`, 28, 52);
  ctx.fillStyle = '#35e0d4';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`P${pos}/6`, 28, 92);
  ctx.fillStyle = '#c8d2e0';
  ctx.font = '16px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`TIME ${formatTime(game.raceTime)}`, 304, 52);
  ctx.fillText(`BEST ${player.bestLap ? formatTime(player.bestLap) : '--:--.-'}`, 304, 92);
  ctx.textAlign = 'left';

  // Top-right: minimap.
  drawMinimap(ctx, game);

  // Bottom-left: speed, huge.
  ctx.fillStyle = 'rgba(8, 12, 24, 0.66)';
  ctx.fillRect(16, VIEW.height - 96, 250, 80);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(String(Math.round(player.speed * 0.55)), 28, VIEW.height - 32);
  ctx.fillStyle = '#c8d2e0';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('km/h', 190, VIEW.height - 32);

  // Bottom-right: boost meter + overheat.
  const bx = VIEW.width - 316;
  const by = VIEW.height - 96;
  ctx.fillStyle = 'rgba(8, 12, 24, 0.66)';
  ctx.fillRect(bx, by, 300, 80);
  ctx.fillStyle = player.overheated > 0 ? '#ff5a5a' : '#35e0d4';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(player.overheated > 0 ? `OVERHEAT ${player.overheated.toFixed(1)}s` : 'BOOST — hold SHIFT', bx + 12, by + 24);
  bar(ctx, bx + 12, by + 34, 276, 20, player.boost / 100, player.overheated > 0 ? '#ff5a5a' : '#35e0d4');
  bar(ctx, bx + 12, by + 60, 276, 8, player.heat / 100, '#f5a524', '');

  // Next gate / route indicator, bottom centre.
  const next = game.nextGateLabel;
  if (next) {
    ctx.fillStyle = 'rgba(8, 12, 24, 0.66)';
    const w = ctx.measureText(next).width + 28;
    ctx.fillRect(VIEW.width / 2 - w / 2, VIEW.height - 52, w, 32);
    ctx.fillStyle = '#f5a524';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(next, VIEW.width / 2, VIEW.height - 30);
  }

  // Popups (near miss, gate, overheat).
  ctx.textAlign = 'center';
  for (const pop of game.popups) {
    ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
    ctx.fillStyle = pop.color;
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(pop.text, VIEW.width / 2, 190 - (pop.maxLife - pop.life) * 18);
  }
  ctx.globalAlpha = 1;

  // Countdown lights.
  if (game.screen === 'countdown') {
    const n = game.countdownValue;
    ctx.fillStyle = 'rgba(8, 12, 24, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 110px sans-serif';
    ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW.width / 2, VIEW.height / 2 + 40);
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < 3 - n ? '#ff5a5a' : '#35e0d4';
      ctx.beginPath();
      ctx.arc(VIEW.width / 2 - 70 + i * 70, VIEW.height / 2 + 110, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (game.screen === 'paused') {
    ctx.fillStyle = 'rgba(8, 12, 24, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P to resume', VIEW.width / 2, VIEW.height / 2);
  }
}

function drawMinimap(ctx, game) {
  const w = 190;
  const h = 130;
  const x0 = VIEW.width - w - 16;
  const y0 = 14;
  ctx.fillStyle = 'rgba(8, 12, 24, 0.66)';
  ctx.fillRect(x0, y0, w, h);
  const sx = w / 2600;
  const sy = h / 1800;
  const drawPath = (pts, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = x0 + p.x * sx;
      const y = y0 + p.y * sy;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  };
  drawPath(game.track.loop.points, 'rgba(120, 150, 180, 0.9)');
  drawPath(game.routeUpper.points, '#35e0d4');
  drawPath(game.routeLower.points, '#f5a524');
  for (const ship of game.ships) {
    ctx.fillStyle = ship.isPlayer ? '#ffffff' : ship.color;
    ctx.beginPath();
    ctx.arc(x0 + ship.x * sx, y0 + ship.y * sy, ship.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#c8d2e0';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MINIMAP', x0 + 6, y0 + h - 6);
}

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(8, 12, 24, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#35e0d4';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('AETHER CIRCUIT', VIEW.width / 2, 250);
  ctx.fillStyle = '#f5a524';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('ANTI-GRAV RACING ABOVE THE DUSK CITY', VIEW.width / 2, 300);
  ctx.fillStyle = '#e8ecf5';
  ctx.font = '20px sans-serif';
  ctx.fillText('3 laps · 6 ships · boost management · two routes, one sky', VIEW.width / 2, 350);
  ctx.fillText('Arrows / WASD to fly · SHIFT boost · R restart · P pause · M mute', VIEW.width / 2, 392);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(game.menuBlink ? 'PRESS ENTER OR CLICK TO RACE' : '', VIEW.width / 2, 470);
}

export function drawResults(ctx, game) {
  ctx.fillStyle = 'rgba(8, 12, 24, 0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  const player = game.player;
  const pos = game.positions.get(player) || 6;
  ctx.fillStyle = pos === 1 ? '#f5a524' : '#35e0d4';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText(pos === 1 ? 'VICTORY' : `FINISHED P${pos}/6`, VIEW.width / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = '26px sans-serif';
  ctx.fillText(`Total time ${formatTime(player.finishTime)}`, VIEW.width / 2, 210);
  ctx.font = '20px sans-serif';
  player.lapTimes.forEach((t, i) => {
    ctx.fillText(`Lap ${i + 1}: ${formatTime(t)}${t === player.bestLap ? '  ★ best' : ''}`, VIEW.width / 2, 250 + i * 30);
  });
  ctx.fillText(`Boosts used: ${player.boostsUsed} · rail hits: ${player.railHits}`, VIEW.width / 2, 250 + player.lapTimes.length * 30 + 10);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(game.menuBlink ? 'PRESS R OR ENTER TO RACE AGAIN' : '', VIEW.width / 2, 250 + player.lapTimes.length * 30 + 60);
}
