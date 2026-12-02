// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x480 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. Canvas paths and text for the track, the
// cars, the HUD and the panels.

import { FIELD, FONT, KMH_PER_PX, LAPS, PALETTE, TRACK_HALF, TRACK_SAMPLES } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 620, top: 118, line: 32, bottom: 64 };

/** mm:ss.t from milliseconds. */
export function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.-';
  const total = Math.floor(ms / 100);
  const minutes = Math.floor(total / 600);
  const seconds = Math.floor(total / 10) % 60;
  const tenths = total % 10;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

export function createRenderer(canvas, track, decor) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function trackPath() {
    context.beginPath();
    context.moveTo(track.samples[0][0], track.samples[0][1]);
    for (let i = 1; i < TRACK_SAMPLES; i += 1) context.lineTo(track.samples[i][0], track.samples[i][1]);
    context.closePath();
  }

  /** Where the road bends hard: sand runoff and red/white kerbs belong there. */
  function cornerRuns() {
    const runs = [];
    let start = -1;
    for (let i = 0; i <= TRACK_SAMPLES; i += 1) {
      const bend = track.bend[i % TRACK_SAMPLES];
      if (bend > 0.011 && start < 0) start = i;
      if ((bend <= 0.011 || i === TRACK_SAMPLES) && start >= 0) {
        runs.push([start, i]);
        start = -1;
      }
    }
    return runs;
  }

  function drawGrass() {
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mown stripes, alternating shades.
    context.fillStyle = PALETTE.grassDark;
    for (let x = 0; x < FIELD.width; x += 320) context.fillRect(x, 0, 160, FIELD.height);
    // Grandstand on the infield beside the start straight.
    const g = decor.grandstand;
    context.fillStyle = PALETTE.grandstandRoof;
    context.fillRect(g.x - 6, g.y - 12, g.w + 12, 14);
    context.fillStyle = PALETTE.grandstand;
    context.fillRect(g.x, g.y, g.w, g.h);
    context.fillStyle = 'rgba(255,255,255,0.75)';
    for (let x = g.x + 8; x < g.x + g.w - 8; x += 18) context.fillRect(x, g.y + 8, 10, 8);
    // Trees.
    for (const tree of decor.trees) {
      context.fillStyle = 'rgba(0,0,0,0.18)';
      context.beginPath();
      context.ellipse(tree.x + 3, tree.y + 4, tree.r, tree.r * 0.8, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.tree;
      context.beginPath();
      context.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.treeDark;
      context.beginPath();
      context.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.3, tree.r * 0.55, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTrack() {
    // Sand runoff under the corners.
    for (const [a, b] of cornerRuns()) {
      context.beginPath();
      context.moveTo(track.samples[a % TRACK_SAMPLES][0], track.samples[a % TRACK_SAMPLES][1]);
      for (let i = a + 1; i <= b; i += 1) {
        const s = track.samples[i % TRACK_SAMPLES];
        context.lineTo(s[0], s[1]);
      }
      context.strokeStyle = PALETTE.sand;
      context.lineWidth = TRACK_HALF * 2 + 30;
      context.lineJoin = 'round';
      context.lineCap = 'round';
      context.stroke();
    }
    trackPath();
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = TRACK_HALF * 2 + 8;
    context.lineJoin = 'round';
    context.stroke();
    trackPath();
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = TRACK_HALF * 2;
    context.stroke();
    // Centre dashes.
    trackPath();
    context.strokeStyle = 'rgba(248,248,248,0.55)';
    context.lineWidth = 3;
    context.setLineDash([16, 20]);
    context.stroke();
    context.setLineDash([]);
    // Red/white kerbs on the corners, both edges.
    for (const [a, b] of cornerRuns()) {
      for (let i = a; i < b; i += 6) {
        const s = track.samples[i % TRACK_SAMPLES];
        const ang = track.angle[i % TRACK_SAMPLES];
        const nx = Math.cos(ang + Math.PI / 2);
        const ny = Math.sin(ang + Math.PI / 2);
        const red = Math.floor(i / 6) % 2 === 0;
        context.fillStyle = red ? PALETTE.kerbRed : PALETTE.kerbWhite;
        for (const side of [-1, 1]) {
          const cx = s[0] + nx * side * (TRACK_HALF + 2);
          const cy = s[1] + ny * side * (TRACK_HALF + 2);
          context.save();
          context.translate(cx, cy);
          context.rotate(ang);
          context.fillRect(-4, -3, 8, 6);
          context.restore();
        }
      }
    }
    // Direction chevrons, one per straight-ish stretch.
    context.fillStyle = 'rgba(248,248,248,0.8)';
    for (let i = 45; i < TRACK_SAMPLES; i += 90) {
      const s = track.samples[i];
      const ang = track.angle[i];
      context.save();
      context.translate(s[0], s[1]);
      context.rotate(ang);
      context.beginPath();
      context.moveTo(10, 0);
      context.lineTo(-6, -8);
      context.lineTo(-2, 0);
      context.lineTo(-6, 8);
      context.closePath();
      context.fill();
      context.restore();
    }
    // Checkered start/finish line across the road at sample 0.
    const s0 = track.samples[0];
    const a0 = track.angle[0];
    const sq = 11;
    context.save();
    context.translate(s0[0], s0[1]);
    context.rotate(a0);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        context.fillStyle = (row + col) % 2 === 0 ? '#f4f4f4' : '#141414';
        context.fillRect(-sq, -TRACK_HALF + col * (TRACK_HALF * 2 / 8), sq, TRACK_HALF * 2 / 8);
      }
    }
    context.restore();
    // "START" painted on the road just past the line.
    context.save();
    context.translate(s0[0] + 34, s0[1]);
    context.rotate(a0);
    text('START', 0, 7, 20, 'rgba(248,248,248,0.85)', 'left');
    context.restore();
  }

  function drawCar(car) {
    const { length, width } = { length: 30, width: 16 };
    context.save();
    context.translate(car.x, car.y);
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.30)';
    context.beginPath();
    context.ellipse(2, 3, length * 0.62, width * 0.72, car.angle, 0, Math.PI * 2);
    context.fill();
    context.rotate(car.angle);
    // Wheels.
    context.fillStyle = '#161616';
    context.fillRect(-length / 2 + 1, -width / 2 - 2, 8, 4);
    context.fillRect(-length / 2 + 1, width / 2 - 2, 8, 4);
    context.fillRect(length / 2 - 9, -width / 2 - 2, 8, 4);
    context.fillRect(length / 2 - 9, width / 2 - 2, 8, 4);
    // Body.
    context.fillStyle = car.color;
    context.beginPath();
    context.roundRect(-length / 2, -width / 2, length, width, 5);
    context.fill();
    context.strokeStyle = car.dark;
    context.lineWidth = 1.5;
    context.stroke();
    // Nose stripe and cockpit.
    context.fillStyle = car.dark;
    context.fillRect(length / 2 - 8, -3, 5, 6);
    context.fillStyle = '#20262e';
    context.beginPath();
    context.roundRect(-4, -5.5, 11, 11, 3);
    context.fill();
    // Number.
    context.fillStyle = '#ffffff';
    context.font = `bold 10px ${FONT}`;
    context.textAlign = 'center';
    context.fillText(String(car.number), -8, 3.5);
    context.restore();
  }

  function drawHud(state, ui) {
    const car = state.cars[0];
    context.textBaseline = 'top';
    // Top bar.
    context.fillStyle = 'rgba(10, 14, 10, 0.55)';
    context.fillRect(0, 0, FIELD.width, 52);
    text(`LAP ${Math.min(car.lap, LAPS)}/${LAPS}`, 20, 12, 26, PALETTE.text, 'left');
    text(`TIME ${formatTime(car.raceTimeMs)}`, FIELD.width / 2 - 130, 12, 26, PALETTE.text, 'left');
    text(`BEST ${formatTime(car.bestLapMs)}`, FIELD.width / 2 + 90, 12, 26, PALETTE.muted, 'left');
    if (state.cars.length > 1) text(`POS ${ui.position}/4`, FIELD.width - 260, 12, 26, PALETTE.accent, 'left');
    const kmh = Math.round(car.speed * KMH_PER_PX);
    text(`${kmh}`, FIELD.width - 120, 4, 34, PALETTE.text, 'left');
    text('km/h', FIELD.width - 52, 22, 16, PALETTE.muted, 'left');
    if (car.offTrack) text('OFF TRACK', 20, 60, 18, PALETTE.accent, 'left');
    context.textBaseline = 'alphabetic';
  }

  /** The whole circuit, shrunk into the bottom-right corner, with a dot per car. */
  function drawMinimap(state) {
    const w = 190;
    const h = 72;
    const x0 = FIELD.width - w - 14;
    const y0 = FIELD.height - h - 12;
    context.fillStyle = 'rgba(10, 14, 10, 0.55)';
    context.beginPath();
    context.roundRect(x0 - 6, y0 - 6, w + 12, h + 12, 8);
    context.fill();
    const sx = w / FIELD.width;
    const sy = h / FIELD.height;
    context.strokeStyle = 'rgba(248,248,248,0.85)';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x0 + track.samples[0][0] * sx, y0 + track.samples[0][1] * sy);
    for (let i = 1; i < TRACK_SAMPLES; i += 1) context.lineTo(x0 + track.samples[i][0] * sx, y0 + track.samples[i][1] * sy);
    context.closePath();
    context.stroke();
    for (const car of state.cars) {
      context.fillStyle = car.color;
      context.beginPath();
      context.arc(x0 + car.x * sx, y0 + car.y * sy, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(0,0,0,0.6)';
      context.lineWidth = 1;
      context.stroke();
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(x, y, PANEL.width, height, 12);
    context.fill();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 44, PALETTE.accent, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 22, PALETTE.text, 'center');
  }

  /** Paint one frame: the circuit, then the HUD or a panel for the screen. */
  function draw(state, screen, ui) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGrass();
    drawTrack();
    // Skid marks, fading with their remaining life.
    context.lineWidth = 4;
    context.lineCap = 'round';
    for (const s of state.skids) {
      context.strokeStyle = `rgba(20, 20, 20, ${0.35 * s.life})`;
      context.beginPath();
      context.moveTo(s.x1, s.y1);
      context.lineTo(s.x2, s.y2);
      context.stroke();
    }
    for (const car of state.cars) drawCar(car);
    // Dust puffs on the grass.
    for (const p of state.particles) {
      context.fillStyle = `rgba(201, 168, 106, ${0.55 * p.life})`;
      context.beginPath();
      context.arc(p.x, p.y, p.size * (1.6 - p.life), 0, Math.PI * 2);
      context.fill();
    }
    if (screen === SCREEN_TITLE) {
      drawPanel('SUNSET CIRCUIT GP', ['Cemara Ring  ·  3 laps  ·  4 cars  ·  beat the rivals', 'Gas: W / ↑    Brake: S / ↓    Steer: A D / ← →', 'Handbrake: Space    Restart: R    Mute: M', `Best lap: ${formatTime(ui.bestMs)}`], 'Press Space or click to start');
      return;
    }
    drawHud(state, ui);
    if (screen === SCREEN_RACE || screen === SCREEN_COUNTDOWN) drawMinimap(state);
    if (screen === SCREEN_COUNTDOWN) {
      context.textBaseline = 'alphabetic';
      text(ui.countdown > 0 ? String(ui.countdown) : 'GO!', FIELD.width / 2, FIELD.height / 2 + 40, 110, ui.countdown > 0 ? PALETTE.text : '#7ddc5a', 'center');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The clock is stopped.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const car = state.cars[0];
      const place = ['1st', '2nd', '3rd', '4th'][ui.position - 1] ?? `${ui.position}th`;
      drawPanel(`Finished ${place}!`, [`Total time  ${formatTime(car.totalTimeMs)}`, `Best lap  ${formatTime(car.bestLapMs)}`, `Lap 1  ${formatTime(car.lapTimes[0])}   Lap 2  ${formatTime(car.lapTimes[1])}   Lap 3  ${formatTime(car.lapTimes[2])}`], 'Press R or click to race again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
