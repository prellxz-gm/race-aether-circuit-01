# race-aether-circuit-01

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/prellxz-gm/race-aether-circuit-01/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/prellxz-gm/race-aether-circuit-01/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Aether Circuit** — a futuristic anti-grav racing game. Six hover ships race 3 laps
on a sky-track floating above a dusk city. The track splits in two: the upper
sky-bridge (longer, three boost pads) or the lower cut (shorter, narrower, more
technical). Energy gates open and close per lap, and the boost meter is earned
by clean racing, near-miss overtakes and boost pads — hold it too long and the
ship overheats.

## How to run

Serve `game/` with any static server and open it in a desktop browser:

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

No build step, no network requests, no external libraries — everything is
procedural canvas 2D + WebAudio, fully offline.

## Controls

- **Arrows / WASD** — throttle, brake, steer
- **Shift** — boost (watch the heat gauge)
- **R** — restart · **P** — pause · **M** — mute · **Enter** — confirm

## Screenshot scenes

Open `game/index.html` with `?shot=start|play|action|end&seed=N` to stage a
deterministic scene played by the real rules (see `shots.json`).

Built by an AI agent for make.fun's "Make the best racing game" bounty.
