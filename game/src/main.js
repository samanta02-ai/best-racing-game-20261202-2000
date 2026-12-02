// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// countdown, race, paused and race over.
//
// ?seed=N fixes the decor and any random choice. ?shot=title|start|race|finish
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Countdown length, seconds. */
const COUNTDOWN_SECONDS = 3;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, world.track, world.decor);
const audio = createAudio();

// Surface script errors where a headless test can read them.
window.addEventListener('error', (event) => {
  window.__gameError = String(event.message || event.error);
  document.title = `ERROR: ${window.__gameError}`;
});

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  function paint() {
    renderer.draw(world.state, scene.screen, scene.ui);
  }
  // Paint synchronously, twice, right away: a headless --screenshot run can
  // capture before requestAnimationFrame fires, so the frame must already be
  // on the canvas when the load event returns.
  paint();
  paint();
  window.__shotReady = true;
  // A late window resize clears the canvas (setting canvas.width resets it),
  // so repaint on resize and once more shortly after load.
  window.addEventListener('resize', paint);
  setTimeout(paint, 250);
  setTimeout(paint, 900);
  // Machine-readable summary for headless tests (lap counter, speed,
  // clock, finish state) — visible in the dumped DOM's <title>.
  const p = world.player;
  document.title = `SHOT ${name} lap=${p.lap} pos=${p.position} finished=${p.finished} ` +
    `timeMs=${p.raceTimeMs} bestLapMs=${p.bestLapMs} speed=${Math.round(p.speed)} ` +
    `laps=${p.lapTimes.join(',')} rivals=${world.cars.slice(1).map((c) => `${c.name}:lap${c.lap}`).join(',')}`;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let countdownMs = COUNTDOWN_SECONDS * 1000;
  let lastCount = COUNTDOWN_SECONDS + 1;
  let goMs = 0;
  let muted = false;

  // Screen readers (and anyone watching the page's text) hear screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    world.reset();
    countdownMs = COUNTDOWN_SECONDS * 1000;
    lastCount = COUNTDOWN_SECONDS + 1;
    goMs = 0;
    screen = SCREEN_COUNTDOWN;
    audio.unlock();
    announce('Get ready. 3, 2, 1, go.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    audio.finishJingle();
    audio.setEngine(0, 0);
    if (world.player.bestLapMs > 0 && (best === 0 || world.player.bestLapMs < best)) {
      best = world.player.bestLapMs;
      saveBest(best);
    }
    announce(`Race complete. You finished ${world.player.position} of 4. Total ${world.player.totalTimeMs} ms. Best lap ${world.player.bestLapMs} ms.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = !muted;
      audio.setMuted(muted);
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_RACE || screen === SCREEN_OVER || screen === SCREEN_PAUSED)) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_RACE;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_COUNTDOWN) {
      countdownMs -= STEP * 1000;
      const count = Math.max(0, Math.ceil(countdownMs / 1000));
      if (count !== lastCount) {
        lastCount = count;
        audio.countBeep(count);
      }
      if (countdownMs <= 0) {
        screen = SCREEN_RACE;
        goMs = 700;
      }
      return;
    }
    if (screen !== SCREEN_RACE) return;
    if (goMs > 0) goMs -= STEP * 1000;
    const drive = input.drive();
    world.step(STEP, drive, true);
    audio.setEngine(Math.min(1, world.player.speed / 230), drive.throttle);
    if (world.player.finished) endRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
      step();
      accumulator -= STEP;
    }
    if (screen !== SCREEN_COUNTDOWN && screen !== SCREEN_RACE) accumulator = 0;
    const ui = {
      countdown: screen === SCREEN_COUNTDOWN ? Math.max(1, Math.ceil(countdownMs / 1000)) : (goMs > 0 ? 0 : -1),
      bestMs: best,
      position: world.player.position,
    };
    renderer.draw(world.state, screen, ui);
  }

  // Leaving the tab pauses a running race rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Circuit GP. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
