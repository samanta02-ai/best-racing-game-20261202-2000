// The screenshot scenes behind ?shot=title|start|race|finish. Each one plays
// the real rules forward from a fresh world for a fixed amount of driving,
// the player steered by the same autopilot the AI rivals use, so the frame
// is what a real game looks like and the same seed always gives the same frame.
import { STEP, TRACK_SAMPLES } from './config.js';
import { autopilot } from './ai.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_RACE, SCREEN_TITLE } from './render.js';

/**
 * Set `world` to the named scene and return the screen and HUD values to draw.
 * Unknown names stage the title.
 */
export function stageShot(name, world) {
  const player = world.player;
  if (name === 'title') {
    world.reset();
    return { screen: SCREEN_TITLE, ui: { countdown: 3, bestMs: 0, position: 4 } };
  }
  if (name === 'start') {
    world.reset();
    return { screen: SCREEN_COUNTDOWN, ui: { countdown: 3, bestMs: 0, position: 4 } };
  }
  // Race scenes: drive with the autopilot until the wanted moment.
  world.reset();
  const maxSteps = 60 * 200;
  for (let i = 0; i < maxSteps; i += 1) {
    const timeS = world.state.raceTimeMs / 1000;
    world.step(STEP, autopilot(world.track, player, player.skill, timeS), true);
    if (name === 'race' && player.lap === 2 && player.progress >= TRACK_SAMPLES + 200) break;
    if (name === 'finish' && player.finished) break;
  }
  if (name === 'finish' || player.finished) {
    return { screen: SCREEN_OVER, ui: { countdown: 0, bestMs: player.bestLapMs, position: player.position } };
  }
  return { screen: SCREEN_RACE, ui: { countdown: 0, bestMs: player.bestLapMs, position: player.position } };
}
