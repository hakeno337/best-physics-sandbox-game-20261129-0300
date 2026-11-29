// scenes.js — the pre-built demo scenes and the three scored challenges.
// Every scene is built from the same parts the player spawns, so anything
// the player sees can be rebuilt by hand.

import { addStaticBox, addJoint, addPin, addSpring, removeBody, makeBody, addBody, wakeAll } from './physics.js';
import { spawnBox, spawnPlank, spawnBall, spawnWheel, makeCar } from './parts.js';

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const GROUND_Y = 648; // top surface of the ground

// The ground a scene stands on. A scene may split it (the ramp's pit) or
// raise platforms (the bridge), so each scene builds its own ground.
export function groundSegments(world, segments) {
  // segments: [{x0, x1, top}] — a solid slab from top down to the floor.
  const out = [];
  for (const s of segments) {
    const cx = (s.x0 + s.x1) / 2;
    const hw = (s.x1 - s.x0) / 2;
    const top = s.top ?? GROUND_Y;
    out.push(addStaticBox(world, cx, top + (WORLD_H - top) / 2, hw, (WORLD_H - top) / 2, 0, 'ground'));
  }
  return out;
}

function sideWalls(world) {
  return [
    addStaticBox(world, -30, WORLD_H / 2, 30, WORLD_H / 2 + 100, 0, 'wall'),
    addStaticBox(world, WORLD_W + 30, WORLD_H / 2, 30, WORLD_H / 2 + 100, 0, 'wall'),
    addStaticBox(world, WORLD_W / 2, -80, WORLD_W / 2 + 100, 60, 0, 'ceiling'),
  ];
}

// Remove everything a scene added, including the car and its joints.
export function clearScene(world) {
  for (const b of [...world.bodies]) removeBody(world, b);
  world.joints = [];
  world.motors = [];
  world.mouse = null;
  wakeAll(world);
}

function baseScene(world, ground) {
  const statics = [...sideWalls(world), ...groundSegments(world, ground)];
  return { statics, dynamics: [], info: {} };
}

// --- Free sandbox: an empty bench with a few starter pieces. -------------
export function buildSandbox(world) {
  const s = baseScene(world, [{ x0: 0, x1: WORLD_W }]);
  s.name = 'sandbox';
  s.title = 'Open Bench';
  s.hint = 'Drag pieces from the toolbar, or pick a scene on the left.';
  return s;
}

// --- Tower Topple: a plank tower and a wrecking ball on a crane. ---------
export function buildTower(world) {
  const s = baseScene(world, [{ x0: 0, x1: WORLD_W }]);
  s.name = 'tower';
  s.title = 'Tower Topple';
  s.hint = 'Grab the wrecking ball, pull it back, let go — topple the tower.';
  const towerX = 830; // inside the wrecking ball's swing (anchor 630 + chain 256)
  const offsets = [0, 5, -4, 3, -5, 4, -2, 5, -3, 2];
  const angles = [0, 0.02, -0.015, 0.01, -0.02, 0.015, -0.01, 0.02, -0.015, 0.01];
  s.towerBlocks = [];
  for (let i = 0; i < 10; i++) {
    const y = GROUND_Y - 8 - i * 17;
    const plank = spawnPlank(world, towerX + offsets[i], y, i % 3 === 0 ? 'metal' : 'wood', angles[i]);
    plank.label = 'tower';
    plank.userData = { homeX: towerX + offsets[i], homeY: y };
    s.towerBlocks.push(plank);
    s.dynamics.push(plank);
  }
  const cap = spawnBox(world, towerX, GROUND_Y - 8 - 10 * 17 - 14, 54, 28, 'stone', 0);
  cap.label = 'tower';
  cap.userData = { homeX: towerX, homeY: GROUND_Y - 8 - 10 * 17 - 14 };
  s.towerBlocks.push(cap);
  s.dynamics.push(cap);
  // The crane: a ceiling gantry — short hangers and a beam high above the
  // swing, so nothing stands in the ball's path. The chain is long enough
  // that the ball's arc passes through the tower's upper half.
  const postL = addStaticBox(world, 560, 45, 12, 45, 0, 'crane');
  const postR = addStaticBox(world, 840, 45, 12, 45, 0, 'crane');
  const beam = addStaticBox(world, 700, 90, 140, 10, 0, 'crane');
  s.statics.push(postL, postR, beam);
  // The wrecking ball, a heavy stone sphere on a chain from the beam.
  const ball = spawnBall(world, 700, 520, 34, 'stone');
  ball.label = 'wrecker';
  ball.density = 0.006;
  // A world-anchored spring: one end pinned to the beam, the other to the ball.
  addJoint(world, {
    kind: 'spring', a: null, b: ball, ax: 0, ay: 0, bx: 0, by: 0,
    rest: 420, stiffness: 1, wx: 700, wy: 100,
  });
  s.wrecker = ball;
  s.dynamics.push(ball);
  s.info = { anchor: { x: 700, y: 100 } };
  return s;
}

// --- Ramp Jump: a car, a ramp, a pit, and a flag to land past. -----------
export function buildRamp(world) {
  const s = baseScene(world, [
    { x0: 0, x1: 560 },
    { x0: 560, x1: 760, top: 712 }, // the pit floor, deep down
    { x0: 760, x1: WORLD_W },
  ]);
  s.name = 'ramp';
  s.title = 'Ramp Jump';
  s.hint = 'Hold → (or the DRIVE button) to speed up, launch off the ramp, land past the flag.';
  // The ramp: a tilted steel slab rising from the ground, its foot buried a
  // few pixels into the bench so a wheel rolls onto it instead of hitting
  // a wall — the top corner starts just 1px above the bench. High friction
  // so the car's wheels can climb it.
  const ramp = addStaticBox(world, 360, 580, 190, 12, -0.42, 'ramp');
  ramp.friction = 0.85;
  s.statics.push(ramp);
  // No kicker lip: the ramp's own top edge launches the car, and any lip
  // left standing in the wheel's path would flip it.
  // The flag is drawn by the renderer (render.js), not a physics body: a
  // pole standing in the driving line would stop the car dead at 570 px/s.
  const car = makeCar(world, 90, GROUND_Y - 36); // clear of the ramp's foot
  s.car = car;
  s.dynamics.push(car.chassis, ...car.wheels);
  s.info = { flagX: 1000 };
  return s;
}

// --- Bridge: two platforms, a gap, and a crate that must be held up. -----
export function buildBridge(world) {
  const s = baseScene(world, [{ x0: 0, x1: WORLD_W }]);
  s.name = 'bridge';
  s.title = 'Bridge the Gap';
  s.hint = 'Bridge the gap with planks and springs, hang it from the beam, then drop the crate — hold it 3 seconds.';
  const platL = addStaticBox(world, 280, 580, 200, 68, 0, 'platform');
  const platR = addStaticBox(world, 1000, 580, 200, 68, 0, 'platform');
  s.statics.push(platL, platR);
  // A gantry across the gap: two hangers from the top and a beam. The beam
  // is the anchor for suspension springs — hang the deck from it.
  const postL = addStaticBox(world, 480, 90, 20, 180, 0, 'crane');
  const postR = addStaticBox(world, 800, 90, 20, 180, 0, 'crane');
  const beam = addStaticBox(world, 640, 180, 320, 16, 0, 'crane');
  s.statics.push(postL, postR, beam);
  // A few starter planks resting on the left platform (top 512), stacked.
  for (let i = 0; i < 3; i++) {
    const p = spawnPlank(world, 200 + i * 22, 504 - i * 17, 'wood', 0);
    p.label = 'starter';
    s.dynamics.push(p);
  }
  // The crate, waiting on its gantry above the gap. Wood, so a well-built
  // bridge of planks can actually hold it. It hangs low (y 320) so the drop
  // onto the bridge is a thump, not a demolition.
  const crate = spawnBox(world, 640, 320, 64, 64, 'wood', 0);
  crate.label = 'crate';
  crate.asleep = true;
  s.crate = crate;
  s.dynamics.push(crate);
  s.info = { gapLeft: 480, gapRight: 800, platformTop: 512 };
  return s;
}

// --- Domino Run: a line of dominoes and a ball to set them off. ----------
export function buildDominoes(world) {
  const s = baseScene(world, [{ x0: 0, x1: WORLD_W }]);
  s.name = 'dominoes';
  s.title = 'Domino Run';
  s.hint = 'Push the ball into the first domino and watch the whole line fall.';
  s.dominoes = [];
  for (let i = 0; i < 12; i++) {
    const x = 330 + i * 52;
    const d = spawnBox(world, x, GROUND_Y - 32, 14, 64, i % 2 ? 'rubber' : 'wood', i % 4 === 0 ? 0.05 : -0.03);
    d.label = 'domino';
    s.dominoes.push(d);
    s.dynamics.push(d);
  }
  // A little ramp for the starter ball.
  const ramp = addStaticBox(world, 180, 600, 90, 10, -0.35, 'ramp');
  s.statics.push(ramp);
  const ball = spawnBall(world, 150, 560, 26, 'rubber');
  ball.label = 'starter';
  s.dynamics.push(ball);
  return s;
}

export const SCENES = {
  sandbox: buildSandbox,
  tower: buildTower,
  ramp: buildRamp,
  bridge: buildBridge,
  dominoes: buildDominoes,
};

// --- Challenges -----------------------------------------------------------
// Each challenge watches the live scene and reports progress + stars.

export function makeChallenges() {
  return {
    tower: { done: false, stars: 0, ballsUsed: 0, note: '' },
    ramp: { done: false, stars: 0, bestX: 0, note: '' },
    bridge: { done: false, stars: 0, holdTime: 0, planksUsed: 0, note: '' },
  };
}

export function updateChallenges(game, dt) {
  const ch = game.challenges;
  const scene = game.scene;
  if (!scene) return;
  if (scene.name === 'tower' && !ch.tower.done) {
    let toppled = false;
    for (const b of scene.towerBlocks) {
      const home = b.userData;
      if (!home) continue;
      if (Math.abs(b.x - home.homeX) > 130 || b.y > home.homeY + 120) { toppled = true; break; }
    }
    if (toppled) {
      ch.tower.done = true;
      ch.tower.stars = ch.tower.ballsUsed <= 2 ? 3 : ch.tower.ballsUsed <= 4 ? 2 : 1;
      ch.tower.note = `Toppled with ${ch.tower.ballsUsed} ball${ch.tower.ballsUsed === 1 ? '' : 's'}!`;
      game.onChallengeDone('tower', ch.tower.stars);
    }
  }
  if (scene.name === 'ramp' && scene.car && !ch.ramp.done) {
    const x = scene.car.chassis.x;
    if (x > ch.ramp.bestX) ch.ramp.bestX = x;
    if (x > 1000 && scene.car.chassis.y < 660) {
      ch.ramp.done = true;
      ch.ramp.stars = x > 1100 ? 3 : x > 1040 ? 2 : 1;
      ch.ramp.note = `Landed ${Math.round(x)}px past the line!`;
      game.onChallengeDone('ramp', ch.ramp.stars);
    }
  }
  if (scene.name === 'bridge' && scene.crate && !ch.bridge.done) {
    const c = scene.crate;
    if (!c.asleep && c.y < 600 && Math.abs(c.vx) < 60 && Math.abs(c.vy) < 60) {
      ch.bridge.holdTime += dt;
      if (ch.bridge.holdTime > 3) {
        ch.bridge.done = true;
        ch.bridge.stars = ch.bridge.planksUsed <= 6 ? 3 : ch.bridge.planksUsed <= 10 ? 2 : 1;
        ch.bridge.note = `Held for 3s on ${ch.bridge.planksUsed} planks!`;
        game.onChallengeDone('bridge', ch.bridge.stars);
      }
    } else {
      ch.bridge.holdTime = Math.max(0, ch.bridge.holdTime - dt * 2);
    }
  }
}
