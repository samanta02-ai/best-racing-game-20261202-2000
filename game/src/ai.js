// The AI drivers: each one follows the centreline like the screenshot
// autopilot, with its own pace (skill) and its own line (a lateral offset
// that sways slowly, so the four cars do not drive in a single file). The
// same controller also drives the player in the ?shot= scenes.
import { TRACK_SAMPLES } from './config.js';

/**
 * One step of driving for `car`. `skill` is 1 for a perfect run; lower is
 * slower. `wobble` (seconds) sways the car's line so rivals look human.
 */
export function autopilot(track, car, skill, timeS) {
  const n = TRACK_SAMPLES;
  const look = Math.round(14 + car.speed * 0.1);
  const target = track.samples[(car.sample + look) % n];
  // The car's own line: the centreline plus a slow lateral sway.
  const ang = track.angle[(car.sample + look) % n];
  const nx = Math.cos(ang + Math.PI / 2);
  const ny = Math.sin(ang + Math.PI / 2);
  const sway = Math.sin(timeS * 0.5 + car.phase) * 10;
  const tx = target[0] + nx * sway;
  const ty = target[1] + ny * sway;
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.5));
  // How much the road turns in the next stretch decides the target speed.
  const ahead = track.angle[(car.sample + 40) % n] - track.angle[(car.sample + 8) % n];
  let bend = ahead;
  while (bend > Math.PI) bend -= 2 * Math.PI;
  while (bend < -Math.PI) bend += 2 * Math.PI;
  const targetSpeed = (Math.abs(bend) > 0.55 ? 125 : 222) * skill;
  const throttle = car.speed < targetSpeed ? 1 : (car.speed > targetSpeed + 50 ? -1 : 0);
  return { throttle, steer, brake: false, handbrake: false };
}

/** The four drivers: the player (yellow) starts last, three rivals ahead. */
export const DRIVERS = [
  { name: 'YOU', color: '#ffcf3d', dark: '#c79a12', number: 1, skill: 1.0, isPlayer: true },
  { name: 'RINA', color: '#e5484d', dark: '#a02c30', number: 7, skill: 0.99, isPlayer: false },
  { name: 'BIMO', color: '#4a90e2', dark: '#2c5da0', number: 23, skill: 0.97, isPlayer: false },
  { name: 'SARI', color: '#58b368', dark: '#357a44', number: 12, skill: 0.95, isPlayer: false },
];
