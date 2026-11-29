[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![make.fun rank · hakeno337](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/hakeno337/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun reward · hakeno337](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/hakeno337/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# Tumbleworks — Physics Sandbox

Build it. Break it. Build it better.

Tumbleworks is a complete 2D physics sandbox that runs offline in a desktop
browser from static files. It ships its own rigid-body engine — circles and
boxes, gravity, friction, restitution, pin and spring joints, sleeping bodies —
written for this game, with no vendored engine and no network requests.

## How to play

Open `game/index.html` (or serve the `game/` folder with `node serve.ts` and
open http://localhost:8080). Mouse + keyboard.

- **Build:** pick a part from the toolbar — ball, box, plank, wheel, spring —
  choose a material (wood, metal, rubber, stone: each has its own density,
  grip and bounce), then click the bench to place it. Wheel or `R` rotates the
  ghost preview before you place.
- **Drag:** the Grab tool pulls any piece around on a spring. The spring tool
  links two pieces (or a piece to the bench) with a coil.
- **Break:** flip gravity (`G`), slow the world down (`S`), pause (`Space`),
  clear the bench (`C`).
- **Scenes:** five pre-built benches on the left — Open Bench, Tower Topple,
  Ramp Jump, Bridge the Gap, Domino Run.
- **Goals:** three scored challenges with stars — topple the tower with as
  few balls as you can, land the car past the flag, and hold the crate up on
  a bridge you built for 3 seconds.

## What is inside

- `game/src/physics.js` — the custom engine: position-based rigid bodies,
  SAT collision, friction, restitution, joints, sleeping.
- `game/src/parts.js` — materials and spawnable pieces, including the car.
- `game/src/scenes.js` — the five demo scenes and the three challenges.
- `game/src/render.js` — the workshop-bench look: textured materials, soft
  shadows, dust and sparks, springs, the placement ghost.
- `game/src/input.js` — mouse, keyboard, drag spring, spring tool.
- `game/src/ui.js` — toolbar, scene buttons, goals panel, help overlay.
- `game/src/audio.js` — a tiny WebAudio synth for thuds, clicks and pops.
- `game/src/main.js` — the fixed-step loop and the deterministic `?shot=`
  staging used for the screenshots.

## License

MIT — see [LICENSE](LICENSE).
