// The game's rules and state, with no drawing and no browser in it: the cars,
// arcade physics (engine, steering, grip, grass slowdown), lap counting from
// checkpoints along the centreline, collisions between cars, positions, and
// the race clock. step() advances one fixed step. Nothing here allocates
// after createWorld returns (v3: the player + 3 AI rivals, skid marks, dust).

import { LAPS, PLAYER, TRACK_HALF, TRACK_SAMPLES } from './config.js';
import { buildTrack, nearestSample } from './track.js';
import { autopilot, DRIVERS } from './ai.js';

/** Checkpoints, in samples along the lap, that must be passed before a lap counts. */
const CHECKPOINTS = [0.25, 0.5, 0.75].map((f) => Math.floor(f * TRACK_SAMPLES));

function makeCar(driver, index) {
  return {
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    lap: 1, lapStartMs: 0, lapTimes: [], bestLapMs: 0,
    raceTimeMs: 0, finished: false, totalTimeMs: 0,
    sample: 0, progress: 0, highestProgress: 0, offTrack: false,
    speed: 0, position: index + 1, phase: index * 2.1,
    _prevSample: 0,
    name: driver.name, color: driver.color, dark: driver.dark,
    number: driver.number, skill: driver.skill, isPlayer: driver.isPlayer,
  };
}

export function createWorld(random) {
  const track = buildTrack();
  const cars = DRIVERS.map((driver, index) => makeCar(driver, index));
  const player = cars[0];

  // Decor, fixed for this world: trees kept clear of the asphalt, one
  // grandstand on the infield beside the start straight.
  const trees = [];
  let guard = 0;
  while (trees.length < 26 && guard < 400) {
    guard += 1;
    const x = 24 + random() * 1232;
    const y = 24 + random() * 432;
    const near = nearestSample(track, x, y, 0);
    if (near.dist < TRACK_HALF + 34) continue;
    if (x > 560 && x < 780 && y > 280 && y < 350) continue; // grandstand plot
    trees.push({ x, y, r: 9 + random() * 7 });
  }
  const decor = { trees, grandstand: { x: 600, y: 296, w: 150, h: 40 } };

  const state = { cars, raceTimeMs: 0, racing: false, skids: [], particles: [] };

  /**
   * Put the cars on the grid, 2x2, just behind the start/finish line:
   * rivals ahead, the player last — a race to win, not a parade.
   */
  function placeOnGrid() {
    // [row, side]: front row first, back row last; side -1 left, +1 right.
    const slots = [[0, -1], [0, 1], [1, -1], [1, 1]];
    // Grid order: RINA, BIMO, SARI, YOU (player last).
    const order = [cars[1], cars[2], cars[3], cars[0]];
    for (let s = 0; s < 4; s += 1) {
      const car = order[s];
      const [row, side] = slots[s];
      const idx = (((TRACK_SAMPLES - 20 - row * 18) % TRACK_SAMPLES) + TRACK_SAMPLES) % TRACK_SAMPLES;
      const p = track.samples[idx];
      const ang = track.angle[idx];
      const nx = Math.cos(ang + Math.PI / 2);
      const ny = Math.sin(ang + Math.PI / 2);
      car.x = p[0] + nx * side * 17;
      car.y = p[1] + ny * side * 17;
      car.angle = ang;
      car.vx = 0;
      car.vy = 0;
      car.sample = idx;
      car._prevSample = idx;
      car.progress = -20 - row * 18;
      car.highestProgress = car.progress;
      car.lap = 1;
      car.lapStartMs = 0;
      car.lapTimes = [];
      car.bestLapMs = 0;
      car.raceTimeMs = 0;
      car.finished = false;
      car.totalTimeMs = 0;
      car.speed = 0;
      car.position = s + 1;
    }
  }

  function reset() {
    placeOnGrid();
    state.raceTimeMs = 0;
    state.racing = false;
  }

  /** Drive one car one step. `drive` is { throttle (-1..1), steer (-1..1), brake }. */
  function driveCar(car, dt, drive) {
    const fwdX = Math.cos(car.angle);
    const fwdY = Math.sin(car.angle);
    let fwdSpeed = car.vx * fwdX + car.vy * fwdY;
    const near = nearestSample(track, car.x, car.y, car.sample);
    car.sample = near.index;
    car.offTrack = near.dist > TRACK_HALF + 4;

    const maxSpeed = (car.offTrack ? PLAYER.maxSpeedOff : PLAYER.maxSpeed) * car.skill;
    if (drive.throttle > 0) fwdSpeed += PLAYER.accel * drive.throttle * dt * (car.offTrack ? 0.55 : 1);
    else if (drive.throttle < 0) {
      // S / Down brakes while rolling forward, and only reverses once slow.
      if (fwdSpeed > 10) fwdSpeed -= PLAYER.brake * dt;
      else fwdSpeed += PLAYER.accel * drive.throttle * dt * 0.8;
    }
    if (drive.brake && fwdSpeed > 0) fwdSpeed -= PLAYER.brake * dt;
    // Gentle drag, stronger on the grass.
    fwdSpeed -= fwdSpeed * (car.offTrack ? 0.55 : 0.12) * dt;
    if (fwdSpeed > maxSpeed) fwdSpeed = maxSpeed;
    if (fwdSpeed < -PLAYER.maxReverse) fwdSpeed = -PLAYER.maxReverse;
    if (Math.abs(fwdSpeed) < 4 && drive.throttle === 0) fwdSpeed = 0;

    // Steering bites harder the faster the car goes (up to a point), and
    // reverses when reversing.
    const steerAuthority = Math.min(1, Math.abs(fwdSpeed) / 140) * (fwdSpeed < 0 ? -1 : 1);
    car.angle += drive.steer * PLAYER.turnRate * steerAuthority * dt;

    // Split the velocity into forward and sideways parts against the new
    // heading; sideways slide dies at the grip rate (drift = slow death).
    const nFwdX = Math.cos(car.angle);
    const nFwdY = Math.sin(car.angle);
    const latX = -nFwdY;
    const latY = nFwdX;
    let latSpeed = car.vx * latX + car.vy * latY;
    const grip = drive.handbrake ? PLAYER.gripDrift : (car.offTrack ? PLAYER.gripOff : PLAYER.grip);
    latSpeed *= Math.exp(-grip * dt);
    car.vx = nFwdX * fwdSpeed + latX * latSpeed;
    car.vy = nFwdY * fwdSpeed + latY * latSpeed;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.speed = Math.hypot(car.vx, car.vy);

    // Skid marks: the rear wheels leave a dark line while the car slides
    // sideways hard (drift or handbrake), fading over a few seconds.
    const rearX = car.x - nFwdX * (PLAYER.length / 2 - 4);
    const rearY = car.y - nFwdY * (PLAYER.length / 2 - 4);
    if ((Math.abs(latSpeed) > 12 && car.speed > 70) || (drive.handbrake && car.speed > 60)) {
      if (car._prevRearX !== undefined) {
        for (const side of [-1, 1]) {
          const ox = latX * side * (PLAYER.width / 2 - 1);
          const oy = latY * side * (PLAYER.width / 2 - 1);
          state.skids.push({ x1: car._prevRearX + ox, y1: car._prevRearY + oy, x2: rearX + ox, y2: rearY + oy, life: 1 });
        }
        if (state.skids.length > 600) {
          state.skids.copyWithin(0, state.skids.length - 600);
          state.skids.length = 600;
        }
      }
    }
    car._prevRearX = rearX;
    car._prevRearY = rearY;

    // Dust puffs from the rear wheels on the grass.
    if (car.offTrack && car.speed > 60) {
      state.particles.push({
        x: rearX, y: rearY,
        vx: (random() - 0.5) * 40 - car.vx * 0.1,
        vy: (random() - 0.5) * 40 - car.vy * 0.1,
        life: 0.6, size: 4 + random() * 4,
      });
      if (state.particles.length > 200) {
        state.particles.copyWithin(0, state.particles.length - 200);
        state.particles.length = 200;
      }
    }

    // Lap progress, in samples, unwrapped so reversing cannot fake a lap.
    const n = TRACK_SAMPLES;
    let delta = near.index - car._prevSample;
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    car._prevSample = near.index;
    car.progress += delta;
    if (car.progress > car.highestProgress) car.highestProgress = car.progress;
  }

  /** Push overlapping cars apart and trade a little speed along the impact line. */
  function collideCars() {
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2;
        if (dist >= min || dist === 0) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (min - dist) / 2;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        // Only the closing speed changes hands, damped.
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const push = -rel * 0.35;
          a.vx -= nx * push;
          a.vy -= ny * push;
          b.vx += nx * push;
          b.vy += ny * push;
        }
      }
    }
  }

  function lapCheck(car, dtMs) {
    if (car.finished) return;
    car.raceTimeMs += dtMs;
    const lapStart = (car.lap - 1) * TRACK_SAMPLES;
    if (car.progress >= lapStart + TRACK_SAMPLES && car.highestProgress >= lapStart + CHECKPOINTS[2]) {
      const lapMs = car.raceTimeMs - car.lapStartMs;
      car.lapTimes.push(lapMs);
      if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
      car.lapStartMs = car.raceTimeMs;
      car.lap += 1;
      if (car.lap > LAPS) {
        car.lap = LAPS;
        car.finished = true;
        car.totalTimeMs = car.raceTimeMs;
      }
    }
  }

  /** Rank by laps and progress; a finished car ranks by its total time. */
  function rankScore(car) {
    if (car.finished) return 1e12 - car.totalTimeMs;
    return car.lap * 1e6 + car.progress;
  }

  function updatePositions() {
    const ranked = [...cars].sort((a, b) => rankScore(b) - rankScore(a));
    ranked.forEach((car, index) => {
      car.position = index + 1;
    });
  }

  /**
   * One fixed step. `drive` steers the player; rivals drive themselves. With
   * `racing` false (countdown) the cars stay put and the clocks stay stopped.
   */
  function step(dt, drive, racing) {
    state.racing = racing;
    if (!racing) return 0;
    const timeS = state.raceTimeMs / 1000;
    driveCar(player, dt, drive);
    for (let i = 1; i < cars.length; i += 1) {
      const car = cars[i];
      if (car.finished) continue;
      driveCar(car, dt, autopilot(track, car, car.skill, timeS));
    }
    collideCars();
    for (const car of cars) lapCheck(car, dt * 1000);
    updatePositions();
    // Fade skid marks and dust, compacting in place (no fresh arrays).
    let kept = 0;
    for (let i = 0; i < state.skids.length; i += 1) {
      const s = state.skids[i];
      s.life -= dt * 0.22;
      if (s.life > 0) state.skids[kept++] = s;
    }
    state.skids.length = kept;
    kept = 0;
    for (let i = 0; i < state.particles.length; i += 1) {
      const p = state.particles[i];
      p.life -= dt * 1.6;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life > 0) state.particles[kept++] = p;
    }
    state.particles.length = kept;
    state.raceTimeMs = player.raceTimeMs;
    return 0;
  }

  reset();
  return { state, track, decor, reset, step, player, cars };
}
