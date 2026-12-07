// The interface: the top bar (fuel, credits, hull, clock), the discovery log,
// the minimap, the clickable buttons, the discovery banner and the title,
// pause and results panels. All of it is drawn in the 1280x720 logical view,
// centred when the window is wider or taller than 16:9. Text that holds a
// number is rebuilt only when the number changes, so a frame allocates little.

import { FONT, FUEL_MAX, PALETTE, SCAN, SYSTEMS, VIEW } from './config.js';
import { formatClock } from './log.js';

const BAR = { height: 56 };
const LOG = { x: 972, y: 72, width: 292, maxEntries: 6 };
const MAP = { x: 16, y: 720 - 16 - 148, width: 212, height: 148, areaHeight: 132 };
const BUTTONS = { scan: { w: 150, h: 44 }, small: { w: 44, h: 44 }, gap: 10 };

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function wrapText(context, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line === '' ? word : `${line} ${word}`;
    if (context.measureText(test).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

export function createHud(canvas, view) {
  const context = canvas.getContext('2d');
  const fuelLabel = cachedLabel('');
  const creditsLabel = cachedLabel('');
  const hullLabel = cachedLabel('');
  const clockLabel = cachedLabel('');
  const foundLabel = cachedLabel('');

  function origin() {
    return {
      x: Math.max(0, (view.width - VIEW.width) / 2),
      y: Math.max(0, (view.height - VIEW.height) / 2),
    };
  }

  /** Convert a click in canvas CSS pixels to HUD logical coordinates. */
  function toLogical(cssX, cssY) {
    const ratio = window.devicePixelRatio || 1;
    const o = origin();
    return {
      x: (cssX * ratio) / view.scale - o.x,
      y: (cssY * ratio) / view.scale - o.y,
    };
  }

  function begin() {
    const o = origin();
    context.setTransform(view.scale, 0, 0, view.scale, o.x * view.scale, o.y * view.scale);
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = `${weight || 400} ${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function bar(x, y, w, h, fraction, colour, back) {
    context.fillStyle = back;
    roundRect(x, y, w, h, h / 2);
    context.fill();
    if (fraction > 0) {
      context.fillStyle = colour;
      roundRect(x, y, Math.max(h, w * fraction), h, h / 2);
      context.fill();
    }
  }

  function nearestSystemName(state) {
    let best = SYSTEMS[0];
    let bestDist = Infinity;
    for (const system of SYSTEMS) {
      const d = Math.hypot(state.ship.x - system.x, state.ship.y - system.y);
      if (d < bestDist) {
        bestDist = d;
        best = system;
      }
    }
    return best.name;
  }

  function drawTopBar(state) {
    // Solid, not the translucent panel colour: a bright pickup drifting
    // behind the bar must never show through the fuel and credits figures.
    context.fillStyle = '#0a1020';
    context.fillRect(0, 0, VIEW.width, BAR.height);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, BAR.height - 1, VIEW.width, 1);

    // Fuel gauge, left.
    text('FUEL', 18, 24, 13, PALETTE.muted, 'left', 700);
    const fuelColour = state.fuel < 20 ? PALETTE.fuelLow : PALETTE.fuel;
    bar(18, 30, 190, 12, state.fuel / FUEL_MAX, fuelColour, '#222b3d');
    text(fuelLabel(String(Math.floor(state.fuel))), 214, 42, 15, fuelColour, 'left', 700);

    // Credits.
    text('SALVAGE', 268, 24, 13, PALETTE.muted, 'left', 700);
    text(creditsLabel(`${Math.floor(state.credits)} cr`), 268, 44, 20, PALETTE.credits, 'left', 700);

    // Hull.
    text('HULL', 420, 24, 13, PALETTE.muted, 'left', 700);
    bar(420, 30, 120, 12, state.hull / 100, PALETTE.hull, '#222b3d');
    text(hullLabel(`${Math.floor(state.hull)}`), 546, 42, 15, PALETTE.hull, 'left', 700);

    // Discoveries.
    text('FINDS', 596, 24, 13, PALETTE.muted, 'left', 700);
    text(foundLabel(`${state.discoveries}/${state.map.sites.length}`), 596, 44, 20, PALETTE.text, 'left', 700);

    // Mission clock, right.
    const low = state.clockLeft < 60;
    text('T-' + clockLabel(formatClock(state.clockLeft)), VIEW.width - 18, 40, 26, low ? PALETTE.danger : PALETTE.text, 'right', 700);

    if (state.docked) text('DOCKED — refuelling', 700, 24, 13, PALETTE.credits, 'left', 700);
    if (state.fuel < 25 && !state.docked) text('LOW FUEL — dock at a station, or press R for the rescue tug', VIEW.width / 2, BAR.height + 22, 15, PALETTE.fuelLow, 'center', 700);
  }

  function drawLog(state) {
    context.fillStyle = PALETTE.panel;
    roundRect(LOG.x, LOG.y, LOG.width, 218, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.stroke();
    text('DISCOVERY LOG', LOG.x + 14, LOG.y + 24, 13, PALETTE.muted, 'left', 700);
    let y = LOG.y + 48;
    const entries = state.log.slice(0, LOG.maxEntries);
    if (entries.length === 0) {
      text('Nothing found yet. Press E to scan.', LOG.x + 14, y, 14, PALETTE.dim, 'left');
      return;
    }
    for (const entry of entries) {
      const colour = entry.kind === 'good' ? PALETTE.logGood : entry.kind === 'warn' ? PALETTE.fuelLow : PALETTE.logInfo;
      context.font = `400 13px ${FONT}`;
      const lines = wrapText(context, entry.text, LOG.width - 28);
      text(formatClock(entry.clock), LOG.x + 14, y, 12, PALETTE.dim, 'left', 700);
      context.fillStyle = colour;
      for (let i = 0; i < lines.length && i < 2; i += 1) {
        context.fillText(lines[i], LOG.x + 14, y + 16 + i * 15);
      }
      y += 16 + Math.min(lines.length, 2) * 15 + 6;
      if (y > LOG.y + 200) break;
    }
  }

  function drawMinimap(state) {
    context.fillStyle = PALETTE.panel;
    roundRect(MAP.x, MAP.y, MAP.width, MAP.height, 8);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.stroke();
    const sx = MAP.width / 4200;
    const sy = MAP.areaHeight / 2800;
    const px = (x) => MAP.x + x * sx;
    const py = (y) => MAP.y + y * sy;
    for (const system of SYSTEMS) {
      if (!state.map.knownSystems.has(system.id)) continue;
      context.fillStyle = system.star;
      context.beginPath();
      context.arc(px(system.x), py(system.y), 4, 0, Math.PI * 2);
      context.fill();
    }
    // Name only the system the ship is in: three labels never fit this panel.
    context.fillStyle = PALETTE.text;
    context.font = `600 11px ${FONT}`;
    context.textAlign = 'left';
    context.fillText(nearestSystemName(state), MAP.x + 8, MAP.y + 14);
    for (const station of state.map.stations) {
      context.fillStyle = '#c8d4e6';
      context.fillRect(px(station.x) - 2, py(station.y) - 2, 4, 4);
    }
    for (const site of state.map.sites) {
      if (!site.revealed) continue;
      context.fillStyle = site.found ? '#8be9a8' : '#f2c94c';
      context.beginPath();
      context.arc(px(site.x), py(site.y), site.found ? 2 : 3, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(px(state.ship.x), py(state.ship.y), 3.5, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.6)';
    context.strokeRect(px(state.ship.x) - 6, py(state.ship.y) - 6, 12, 12);
    // Legend, in the strip below the map: what each mark means.
    context.fillStyle = PALETTE.dim;
    context.font = `400 10px ${FONT}`;
    context.textAlign = 'left';
    context.fillText('◆ site    ▣ station    □ you', MAP.x + 8, MAP.y + MAP.height - 8);
  }

  function buttonRects() {
    const y = VIEW.height - 16 - BUTTONS.scan.h;
    const scan = { x: VIEW.width - 16 - BUTTONS.scan.w, y, w: BUTTONS.scan.w, h: BUTTONS.scan.h, id: 'scan' };
    const pause = { x: scan.x - BUTTONS.gap - BUTTONS.small.w, y, w: BUTTONS.small.w, h: BUTTONS.small.h, id: 'pause' };
    const mute = { x: pause.x - BUTTONS.gap - BUTTONS.small.w, y, w: BUTTONS.small.w, h: BUTTONS.small.h, id: 'mute' };
    return { scan, pause, mute };
  }

  function drawButtons(state, muted) {
    const rects = buttonRects();
    const scanReady = state.scan.cooldown <= 0;
    context.fillStyle = scanReady ? '#1d4b5e' : '#222b3d';
    roundRect(rects.scan.x, rects.scan.y, rects.scan.w, rects.scan.h, 9);
    context.fill();
    context.strokeStyle = scanReady ? PALETTE.scan : PALETTE.dim;
    context.lineWidth = 1.5;
    context.stroke();
    text(scanReady ? 'SCAN  [E]' : `SCAN ${Math.ceil(state.scan.cooldown)}s`, rects.scan.x + rects.scan.w / 2, rects.scan.y + 28, 15, scanReady ? PALETTE.scan : PALETTE.dim, 'center', 700);
    for (const key of ['pause', 'mute']) {
      const r = rects[key];
      context.fillStyle = PALETTE.panel;
      roundRect(r.x, r.y, r.w, r.h, 9);
      context.fill();
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 1;
      context.stroke();
      text(key === 'pause' ? 'II' : muted ? '✕' : '♪', r.x + r.w / 2, r.y + 28, 16, PALETTE.text, 'center', 700);
    }
    return rects;
  }

  function drawBanner(state) {
    if (!state.banner) return;
    const remain = state.banner.until - state.elapsed;
    if (remain <= 0) return;
    const alpha = Math.min(1, remain / 0.6);
    context.globalAlpha = alpha;
    context.fillStyle = PALETTE.panel;
    roundRect(VIEW.width / 2 - 280, 74, 560, 70, 10);
    context.fill();
    context.strokeStyle = '#8be9a8';
    context.lineWidth = 1.5;
    context.stroke();
    text(state.banner.title, VIEW.width / 2, 104, 22, '#8be9a8', 'center', 700);
    text(state.banner.sub, VIEW.width / 2, 128, 15, PALETTE.text, 'center');
    context.globalAlpha = 1;
  }

  function drawSurvey(state) {
    if (!state.surveying) return;
    const fraction = Math.min(1, state.surveyProgress / 1.2);
    const w = 300;
    const x = (VIEW.width - w) / 2;
    const y = BAR.height + 14;
    context.fillStyle = PALETTE.panel;
    roundRect(x - 10, y - 6, w + 20, 44, 9);
    context.fill();
    text(`Surveying ${state.surveying.name}…`, VIEW.width / 2, y + 14, 14, PALETTE.text, 'center', 600);
    bar(x, y + 20, w, 8, fraction, PALETTE.logGood, '#222b3d');
  }

  function drawPanel(title, lines, prompt) {
    context.fillStyle = 'rgba(3, 5, 12, 0.62)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    const width = 640;
    const height = 150 + lines.length * 30 + 74;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 12);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.stroke();
    text(title, VIEW.width / 2, y + 62, 40, PALETTE.text, 'center', 700);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + 108 + i * 30, 17, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 30, 18, PALETTE.gold, 'center', 600);
  }

  /** Paint the interface over the world. Returns the clickable button rects. */
  function draw(state, screen, best, muted) {
    begin();
    if (screen === 'title') {
      drawPanel('STARLIGHT SALVAGE', [
        'Six minutes. Three systems. One salvage ship, low on fuel and',
        'long on nerve. Scan the dark, survey what you find, and bring',
        'the cargo home before the clock runs out. Fourteen sites out there —',
        'the Choir Stone pays best, but the Pale Verge is a long, hot run.',
        '',
        'New gear: the Ancient Relay lights every site, the Warp Gate',
        'throws you to the Verge, and a Shield Cell eats one rock for you.',
        '',
        'Thrust W / ↑    Steer A D / ← →    Brake S / ↓',
        'Scan E    Rescue tug R    Pause P    Mute M',
        best > 0 ? `Best haul so far: ${best} credits` : '',
      ], 'Press Space or click to launch');
      return null;
    }
    drawTopBar(state);
    drawLog(state);
    drawMinimap(state);
    const rects = drawButtons(state, muted);
    drawBanner(state);
    drawSurvey(state);
    if (screen === 'paused') {
      drawPanel('Paused', ['The drift waits for no one — except right now.'], 'Press P or click to resume');
    } else if (screen === 'over') {
      const lines = [
        state.overReason === 'hull' ? 'Hull lost. The tug hauled you home.'
          : state.overReason === 'adrift' ? 'Out of fuel, adrift. The expedition ends here.'
          : 'The clock ran out. The expedition is over.',
        '',
        `Salvage credits: ${Math.floor(state.credits)}`,
        `Discoveries: ${state.discoveries} of ${state.map.sites.length}  (+${state.discoveries * 25})`,
        `Hull bonus: ${Math.max(0, Math.floor(state.hull))}`,
        state.shield ? 'Shield cell: still armed (+10)' : '',
        '',
        `TOTAL SCORE: ${state.score}`,
        best > 0 ? `Best haul: ${best}` : '',
      ];
      drawPanel('Expedition Complete', lines, 'Press Space or click to fly again');
    }
    return rects;
  }

  return { draw, toLogical, buttonRects };
}
