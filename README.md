# SUNSET CIRCUIT GP — Make the best racing game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/samanta02-ai/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/samanta02-ai/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Top-down 2D circuit racer — **SUNSET CIRCUIT GP**, track "Cemara Ring". Canvas 2D
vanilla JS, no libraries. Player car #1 (yellow) + 3 AI rivals (RINA #7, BIMO #23,
SARI #12), 3 laps, countdown 3-2-1-GO, live positions, collisions, off-track
slowdown, skid marks, dust particles, WebAudio engine hum, minimap, finish and
results screen.

Controls: WASD / arrow keys to drive, Space handbrake, R restart, P pause,
M mute. Mouse for menus.

## How to play

Serve `game/` with any static HTTP server and open `game/index.html` in desktop
Chrome. No network requests — everything is local.

## Entry

`main.ts` hands the game in with `buildDossier` from `vendor/makefun-game.ts`
(kit copy, unchanged). Screenshots in `screenshots/` are real renders of the
game's own code.
