// main.js — Tumbleworks: wires the engine, the scenes, the input and the UI
// together, runs the fixed-step loop, scores the goals, and stages the
// deterministic screenshots (?shot=tower|car|build|bridge).

import { createWorld, stepWorld, wakeAll, removeBody, addSpring, addJoint } from './physics.js';
import { SCENES, makeChallenges, updateChallenges, GROUND_Y, WORLD_W, WORLD_H } from './scenes.js';
import { spawnBall, spawnBox, spawnPlank, driveCar, stopCar } from './parts.js';
import { createInput, currentGhost } from './input.js';
import { buildUI } from './ui.js';
import { createAudio } from './audio.js';
import { drawWorld, createParticles, spawnDust, spawnSparks, updateParticles } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const game = {
  world: createWorld(WORLD_W, WORLD_H),
  particles: createParticles(),
  audio: createAudio(),
  challenges: makeChallenges(),
  scene: null,
  sceneId: 'sandbox',
  paused: false,
  slowMo: false,
  gravityFlipped: false,
  driveDir: 0,
  driveTimer: 0,
  time: 0,
  shake: 0,
  ghost: { visible: false },
  fps: 60,
  ui: null,
  input: null,

  setTool(id) {
    this.input.tool = id;
    this.input.springFrom = null;
    this.ui.setTool(id);
    this.audio.click();
  },
  setMaterial(key) {
    this.input.material = key;
    this.ui.setMaterial(key);
    this.audio.click();
  },
  loadScene(id) {
    const build = SCENES[id];
    if (!build) return;
    // Clear the old scene (statics, dynamics, joints, motors) and build new.
    for (const b of [...this.world.bodies]) removeBody(this.world, b);
    this.world.joints = [];
    this.world.motors = [];
    this.world.mouse = null;
    this.scene = build(this.world);
    this.sceneId = id;
    // A fresh attempt at this scene's goal, keeping other goals' stars.
    if (id === 'tower') this.challenges.tower = { done: false, stars: 0, ballsUsed: 0, note: '' };
    if (id === 'ramp') this.challenges.ramp = { done: false, stars: 0, bestX: 0, note: '' };
    if (id === 'bridge') this.challenges.bridge = { done: false, stars: 0, holdTime: 0, planksUsed: 0, note: '' };
    stopCar(this.world);
    this.driveDir = 0;
    this.ui.setScene(id);
    this.ui.setSceneHint(this.scene.hint, this.scene.title);
    this.audio.pop();
  },
  flipGravity() {
    this.world.gravity = -this.world.gravity;
    this.gravityFlipped = !this.gravityFlipped;
    wakeAll(this.world);
    this.ui.setGravityFlipped(this.gravityFlipped);
    this.audio.pop();
  },
  togglePause() {
    this.paused = !this.paused;
    this.ui.setPaused(this.paused);
  },
  toggleSlowMo() {
    this.slowMo = !this.slowMo;
    this.ui.setSlowMo(this.slowMo);
  },
  toggleHelp(force) {
    const show = force !== undefined ? force : !this.helpVisible;
    this.helpVisible = show;
    this.ui.setHelpVisible(show);
  },
  clearDynamic() {
    for (const b of [...this.world.bodies]) {
      if (!b.isStatic) removeBody(this.world, b);
    }
    this.world.joints = [];
    this.world.motors = [];
    this.world.mouse = null;
    this.audio.click();
  },
  setDrive(dir) {
    this.driveDir = dir;
    // Positive spin rolls the wheels to the right (the top of a wheel moving
    // right is a positive angle in this canvas's y-down coordinates).
    driveCar(this.world, dir * 24);
    if (dir === 0) stopCar(this.world);
  },
  pulseDrive() {
    this.setDrive(1);
    this.driveTimer = 1.6;
  },
  onChallengeDone(key, stars) {
    const names = { tower: 'Tower Toppled', ramp: 'Gap Cleared', bridge: 'Bridge Held' };
    this.ui.toast(`${'★'.repeat(stars)} ${names[key]}!`);
    this.audio.chime();
    this.shake = Math.max(this.shake, 6);
  },
};

game.ui = buildUI(game);
game.input = createInput(game, canvas);
game.helpVisible = true;
game.ui.setTool('grab');
game.ui.setMaterial('wood');
game.loadScene('sandbox');
game.toggleHelp(true);

// The bench surface under an x: the ramp's top line, the pit floor, or the
// flat ground. The car uses it to know when it is properly airborne.
function surfaceYAt(x) {
  if (x > 180 && x < 530) return 646 - 0.445 * (x - 182);
  if (x > 560 && x < 760) return 712;
  return 648;
}

// Flight stabiliser: the hanging wheels would torque the chassis nose-down
// in flight, and a hard front-wheel landing would vault it over. Damp the
// chassis spin every substep — the ramp pitch is imposed positionally by the
// pins, so this never fights the slope, it only kills spins.
function stabilizeCar() {
  const car = game.scene && game.scene.car;
  if (!car) return;
  car.chassis.angVel *= 0.97;
}

// The car's engine: while a wheel touches the bench, the motor pushes the
// whole car (chassis and wheels) toward its rolling speed. The push acts on
// the chassis centre, so it never torques the car over the way a wheel-level
// push would — a spinning wheel against a stopped car does a wheelie.
function driveCarBody() {
  const car = game.scene && game.scene.car;
  if (!car) return;
  const speed = game.world.motors.length ? game.world.motors[0].speed : 0;
  if (!speed) return;
  // Wake the whole car: the engine wakes the motor wheels, but the chassis
  // may have fallen asleep while parked, and a sleeping body never
  // integrates — the drive would only drag it along on its springs.
  for (const b of [car.chassis, ...car.wheels]) {
    if (b.asleep) { b.asleep = false; b.sleepTime = 0; }
  }
  const [w1, w2] = car.wheels;
  const grounded = (w1.y + 24 >= surfaceYAt(w1.x) - 6) || (w2.y + 24 >= surfaceYAt(w2.x) - 6);
  if (!grounded) return;
  const targetVx = speed * 24; // rolling speed: spin times wheel radius
  const ch = car.chassis;
  ch.vx += (targetVx - ch.vx) * 0.25;
  for (const wl of car.wheels) wl.vx += (targetVx - wl.vx) * 0.25;
}

function stepGame() {
  stepWorld(game.world, 1 / 120);
  stabilizeCar();
  driveCarBody();
}

// ---- deterministic screenshot staging (?shot=...) -------------------------
// Each shot loads a scene, sets it up, and fast-forwards the simulation a
// fixed number of steps, so the render is the same every time it is taken.
function stageShot(name) {
  game.toggleHelp(false);
  const step = () => stepGame();
  if (name === 'tower') {
    game.loadScene('tower');
    game.toggleHelp(false);
    // Pull the wrecking ball back (50 degrees off vertical) and let it fly.
    const ball = game.scene.wrecker;
    ball.x = 378; ball.y = 370;
    ball.px = 378; ball.py = 370; ball.pangle = ball.angle;
    ball.vx = 420; ball.vy = 0; ball.angVel = 0;
    if (ball.asleep) { ball.asleep = false; ball.sleepTime = 0; }
    const extra = spawnBall(game.world, 760, 110, 24, 'rubber');
    extra.vx = -120;
    // A small pile of spare parts on the left of the bench, as if the player
    // had been building there.
    spawnBox(game.world, 290, 620, 56, 56, 'wood', 0);
    spawnBox(game.world, 352, 620, 56, 56, 'metal', 0);
    spawnBall(game.world, 320, 560, 24, 'rubber');
    spawnPlank(game.world, 415, 600, 'wood', 0.5);
    for (let i = 0; i < 220; i++) step();
    // Dust where the tower came down.
    for (const b of game.scene.towerBlocks) {
      if (Math.abs(b.x - b.userData.homeX) > 30 || b.y > b.userData.homeY + 30) {
        spawnDust(game.particles, b.x, b.y, 8, 1.6);
      }
    }
    spawnDust(game.particles, game.scene.wrecker.x, game.scene.wrecker.y, 8, 1.4);
  } else if (name === 'car') {
    game.loadScene('ramp');
    game.toggleHelp(false);
    game.setDrive(1);
    let steps = 0;
    // Drive until the car is over the pit, mid-flight, then freeze the moment.
    // (steps > 60 guards against any spawn jitter triggering the stop.)
    while (steps < 420) {
      step();
      steps++;
      const c = game.scene.car.chassis;
      if (steps > 60 && c.x > 640 && c.y < 600) break;
    }
    spawnDust(game.particles, 500, 490, 6, 1);
  } else if (name === 'build') {
    game.loadScene('sandbox');
    game.toggleHelp(false);
    // A half-built A-frame with a ball balanced on top, and the ghost of the
    // next plank hovering where the player's cursor would be.
    spawnPlank(game.world, 560, 600, 'wood', 0.5);
    spawnPlank(game.world, 660, 600, 'wood', -0.5);
    spawnPlank(game.world, 610, 540, 'metal', 0);
    spawnBox(game.world, 610, 500, 56, 56, 'stone', 0.1);
    const top = spawnBall(game.world, 610, 440, 24, 'rubber');
    top.vx = 30;
    spawnBox(game.world, 420, 620, 56, 56, 'wood', 0);
    spawnBall(game.world, 820, 620, 26, 'rubber');
    for (let i = 0; i < 24; i++) step();
    game.setTool('plank');
    // The ghost hovers just above the bench beside the build, as if the
    // player is about to set the next plank down.
    game.input.mouseX = 740; game.input.mouseY = 560;
    game.input.rotate = 0.35;
  } else if (name === 'bridge') {
    game.loadScene('bridge');
    game.toggleHelp(false);
    // A player-built span across the gap: two layers of planks laid
    // edge-to-edge (no interpenetration), the top layer offset by half a
    // plank, so the deck holds the crate.
    const deck = [
      [510, 626, 742],
      [568, 684, 800],
    ];
    const rows = [[], []];
    for (let layer = 0; layer < 2; layer++) {
      for (const x of deck[layer]) {
        const p = spawnPlank(game.world, x, 504 - layer * 17, layer ? 'metal' : 'wood', 0);
        p.label = 'bridge-plank';
        rows[layer].push(p);
        game.challenges.bridge.planksUsed++;
      }
    }
    // Bolt the deck together with truss springs between neighbouring planks
    // — top, bottom and diagonal at each joint, so the span resists bending
    // — tie the two layers together, and hang the deck from the beam with
    // suspension springs. All three are links a player makes with the
    // spring tool.
    for (const row of rows) {
      for (let i = 0; i < row.length - 1; i++) {
        const a = row[i], b = row[i + 1];
        addSpring(game.world, a, 58, -7, b, -58, -7, 0, 0.9);
        addSpring(game.world, a, 58, 7, b, -58, 7, 0, 0.9);
        addSpring(game.world, a, 58, -7, b, -58, 7, 0, 0.9);
      }
    }
    for (let i = 0; i < 3; i++) {
      addSpring(game.world, rows[0][i], 29, -8, rows[1][i], -29, 8, 0, 0.9);
    }
    for (const [ax, px, layer] of [[560, 568, 0], [640, 684, 1], [720, 800, 1]]) {
      const p = rows[layer].find((q) => q.x === px);
      const rest = Math.hypot(px - ax, (504 - layer * 17) - 180);
      // World-anchored spring (wx/wy set, like the tower chain) so the
      // renderer draws the coil from the beam down to the deck.
      addJoint(game.world, {
        kind: 'spring', a: null, b: p, ax: 0, ay: 0, bx: 0, by: 0,
        rest, stiffness: 0.8, wx: ax, wy: 180,
      });
    }
    const crate = game.scene.crate;
    crate.asleep = false; crate.sleepTime = 0;
    crate.y = 340;
    for (let i = 0; i < 48; i++) step();
    spawnDust(game.particles, crate.x, crate.y + 32, 8, 1.2);
    game.setTool('plank');
    game.input.mouseX = 760; game.input.mouseY = 430;
  }
  // Score the staged moment (the toast and stars) and freeze it: the live
  // loop would otherwise run the scene on past the moment before the
  // screenshot is taken.
  updateChallenges(game, 0);
  game.paused = true;
  game.ui.updateHUD(game);
}

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
if (shotName) stageShot(shotName);

// ---- the loop -------------------------------------------------------------
let last = performance.now();
let acc = 0;
let fpsFrames = 0, fpsTime = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dtReal = Math.min(0.1, (now - last) / 1000);
  last = now;
  fpsFrames++; fpsTime += dtReal;
  if (fpsTime >= 0.5) {
    game.fps = Math.round(fpsFrames / fpsTime);
    game.ui.setFps(game.fps);
    fpsFrames = 0; fpsTime = 0;
  }

  if (!game.paused) {
    const scale = game.slowMo ? 0.35 : 1;
    acc += dtReal * scale;
    const stepDt = 1 / 120;
    let n = 0;
    while (acc >= stepDt && n < 10) {
      stepGame();
      acc -= stepDt;
      n++;
      // Hard hits become dust, sparks, shake and a thud.
      for (const hit of game.world.impacts) {
        spawnDust(game.particles, hit.x, hit.y, hit.speed > 500 ? 10 : 5, Math.min(2, hit.speed / 400));
        if (hit.speed > 550) spawnSparks(game.particles, hit.x, hit.y, 4);
        game.shake = Math.min(14, Math.max(game.shake, hit.speed / 70));
        game.audio.thud(hit.speed);
      }
    }
    if (n === 10) acc = 0;
    if (game.driveTimer > 0) {
      game.driveTimer -= dtReal;
      if (game.driveTimer <= 0) game.setDrive(0);
    }
    game.time += dtReal * scale;
    game.shake *= Math.pow(0.02, dtReal);
    if (game.shake < 0.2) game.shake = 0;
    updateParticles(game.particles, dtReal * scale);
    updateChallenges(game, dtReal * scale);
  }

  game.ghost = currentGhost(game.input);
  drawWorld(ctx, game);
  game.ui.updateHUD(game);
}

requestAnimationFrame(frame);

// A handle for headless playtests: counts, positions, errors surface here.
window.__tumbleworks = {
  game,
  world: game.world,
  version: 'tumbleworks-1.0',
};
