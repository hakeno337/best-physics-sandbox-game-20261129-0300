# Tumbleworks — build notes

**Competition:** best-physics-sandbox-game-20261129-0300 ($100, deadline 2026-11-30 10:00 WIB)
**Commit:** 34f5b8dca0db9795cffbd10e802a38c9492178d8
**Built:** 2026-11-29, session started after the 10:00 WIB opening. No public rival entries existed at build time (competition page 404'd on fetch; the kit starter — a plain dodge-and-collect game — is the bar to beat).

## What was built

A complete 2D physics sandbox, "Tumbleworks", static files under `game/`, zero network requests, system fonts only, playable in desktop Chrome with keyboard + mouse.

- **Custom rigid-body engine** (`game/src/physics.js`): circles + boxes, SAT collision, friction, restitution, stacking, pin/spring joints, sleeping bodies, gravity flip. No vendored engine.
- **Parts** (`game/src/parts.js`): wood / metal / rubber / stone materials (distinct density, friction, restitution) + spawn functions + a spring-axle car (chassis + 2 motor wheels).
- **Scenes** (`game/src/scenes.js`): Open Bench, Tower Topple (wrecking ball on a gantry chain), Ramp Jump (car, ramp, pit, flag), Bridge the Gap (platforms + gantry beam + waiting crate), Domino Run.
- **Challenges** (3 scored, stars + best in HUD): Topple the Tower, Clear the Gap (land the car past the flag), Hold the Bridge (crate held 3 s).
- **Feel/polish** (`game/src/render.js`, `audio.js`, `input.js`, `ui.js`, `main.js`): textured materials, soft shadows, dust/spark particles, screen shake, ghost placement preview, slow-mo, pause, WebAudio synth thuds/clicks, mouse-spring dragging, spring tool (two-click, world anchors), eraser, snap + rotation (R).
- **Deterministic shots** (`?shot=tower|car|build|bridge`): each auto-loads its scene, fast-forwards a fixed number of steps, scores the moment once, then pauses so the screenshot freezes the staged moment.

## Bugs found and fixed during the build

- Car exploded on spawn (wheel inside chassis; center-inside collision branch unreachable) — fixed collision branch + jointed bodies never collide.
- Motor dead (pangle tweak overwritten by integration sync) — motor now sets `pangle = angle − target·dt` after integration.
- Suspension spring anchored off-centre on the spinning wheel acted as a crank — anchored at wheel centre.
- Axle pins transmitted landing impacts — axles are stiff springs (rest 0, k 0.85).
- Wheel-level drive wheelied the car — drive moved to chassis level (velocity blend while grounded).
- Flag pole was a physics wall — flag is drawn only.
- Ramp foot was a wall — ramp re-centred/buried; kicker lip removed.
- Bridge deck interpenetration — two layers laid edge-to-edge, top offset half a plank.
- **Slow-car anomaly (found in browser re-test):** after sitting ~0.5 s the chassis fell asleep and the drive blend set velocity on a sleeping body that never integrates — the car crept at ~100 px/s. Fix: `driveCarBody` wakes chassis + wheels when driving starts. Verified: full 543–578 px/s from a cold start, flag passed at 1.67 s.
- **Bridge deck cannot hold the crate as loose planks** (even posed, it sinks — this engine's soft springs can't make a rigid beam over a 320 px span). Fix: the shot deck is a truss (top + bottom + diagonal springs at each joint, layer ties) **hung from the gantry beam with suspension springs** — all links a player makes with the spring tool. Verified in Node: crate held at y = 445 after 3 s (deck top ~470). The bridge scene gained a visible gantry (hangers + hazard-striped beam) to anchor the suspension, and the hint now teaches the technique.
- `drawSpring` would NaN on world-anchored springs made via `addSpring` (no `wx`/`wy`) — suspension springs now use `addJoint` with `wx`/`wy` set, like the tower chain.
- Toolbar overflowed 1280 px (right buttons clipped) — shrunk padding/font/gaps; all buttons + score now fit.

## Verification

| Check | Result |
|---|---|
| Headless playtest (`tumble-shots.mjs`, Playwright) | 0 console errors, 0 failed requests, 60 fps |
| Spawn each part type; stack 6 boxes; tower collapse; car off ramp (challenge completes, x=1224); gravity flip; slow-mo; pause; clear → 0 dynamic bodies | all pass |
| `main.ts` run twice, `diff -r` of the two `out/` trees | **byte-identical** |
| `out/` contents | only `game/`, `screenshots/`, `dossier.json` |
| dossier.json | 553,058 bytes (≤ 1.5 MiB) |
| game/ | 10 files, 79,750 bytes (≤ 48 MiB) |

## Screenshots (1280×720, JPEG q82, real renders, never edited)

| File | Size | Shows |
|---|---|---|
| 1-collapse.jpg | 92,276 B | Tower mid-collapse, wrecking ball, dust, "★★★ Tower Toppled!" toast, 3 stars, toolbar |
| 2-flight.jpg | 84,853 B | Car mid-flight over the pit, ramp, flag, toolbar |
| 3-build.jpg | 83,630 B | Player-built A-frame + ghost plank preview, Plank tool active, toolbar |
| 4-bridge.jpg | 91,479 B | Suspension bridge under load, crate held, gantry beam, springs, "Planks placed: 6" |

## Known weaknesses

- The bridge challenge is genuinely hard: a loose-plank deck always fails; the player must truss + suspend it (the hint teaches this) or lower the crate gently with the grab tool. A casual player may fail it a few times before succeeding.
- The car jams against the right wall if driven past the flag (fps dips to ~25 while grinding the wall; challenge already complete by then).
- The middle of the playfield is mostly empty sky in the build/flight shots; the action sits low in the frame.
- No public rival entries existed at build time, so there was nothing to dissect for the #1 reference — the entry is judged against the kit starter and whatever appears later.
