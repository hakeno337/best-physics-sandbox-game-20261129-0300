// input.js — mouse and keyboard: picking tools, dragging bodies with a
// spring, placing parts with a ghost preview, and the spring tool's two clicks.

import { addSpring, removeBody, wakeAll } from './physics.js';
import { spawnBall, spawnBox, spawnPlank, spawnWheel } from './parts.js';

export const TOOLS = [
  { id: 'grab', key: '1', label: 'Grab' },
  { id: 'ball', key: '2', label: 'Ball' },
  { id: 'box', key: '3', label: 'Box' },
  { id: 'plank', key: '4', label: 'Plank' },
  { id: 'wheel', key: '5', label: 'Wheel' },
  { id: 'spring', key: '6', label: 'Spring' },
  { id: 'erase', key: '7', label: 'Erase' },
];

export function createInput(game, canvas) {
  const input = {
    tool: 'grab',
    material: 'wood',
    rotate: 0, // placement angle, R key / wheel steps it by 15 degrees
    mouseX: 640, mouseY: 300,
    mouseDown: false,
    springFrom: null, // {body, lx, ly} while the spring tool waits for a second click
    keys: {},
  };

  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  }

  function bodyAt(x, y) {
    // Topmost dynamic body under the point (skip statics: the player grabs
    // pieces, not the bench).
    for (let i = game.world.bodies.length - 1; i >= 0; i--) {
      const b = game.world.bodies[i];
      if (b.isStatic) continue;
      if (b.shape === 'circle') {
        if (Math.hypot(x - b.x, y - b.y) <= b.r + 4) return b;
      } else {
        const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
        const dx = x - b.x, dy = y - b.y;
        const lx = dx * c - dy * s, ly = dx * s + dy * c;
        if (Math.abs(lx) <= b.hw + 4 && Math.abs(ly) <= b.hh + 4) return b;
      }
    }
    return null;
  }

  function localPoint(b, x, y) {
    const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
    const dx = x - b.x, dy = y - b.y;
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  }

  function placePart(x, y) {
    const world = game.world;
    let b = null;
    if (input.tool === 'ball') {
      b = spawnBall(world, x, y, 26, input.material);
      if (game.scene && game.scene.name === 'tower') game.challenges.tower.ballsUsed++;
    } else if (input.tool === 'box') {
      b = spawnBox(world, x, y, 56, 56, input.material, input.rotate);
    } else if (input.tool === 'plank') {
      b = spawnPlank(world, x, y, input.material, input.rotate);
      if (game.scene && game.scene.name === 'bridge') game.challenges.bridge.planksUsed++;
    } else if (input.tool === 'wheel') {
      b = spawnWheel(world, x, y, 26);
    }
    if (b) {
      game.audio.pop();
      // A fresh piece drops in awake and ready.
      if (b.asleep) { b.asleep = false; b.sleepTime = 0; }
    }
    return b;
  }

  canvas.addEventListener('mousedown', (e) => {
    const p = canvasPos(e);
    input.mouseX = p.x; input.mouseY = p.y;
    input.mouseDown = true;
    game.audio.unlock();
    const world = game.world;
    // The bridge crate waits asleep on its gantry: any click on it drops it.
    const hit = bodyAt(p.x, p.y);
    if (hit && hit.label === 'crate' && hit.asleep) {
      hit.asleep = false; hit.sleepTime = 0;
    }
    if (input.tool === 'grab') {
      const b = bodyAt(p.x, p.y);
      if (b) {
        if (b.asleep) { b.asleep = false; b.sleepTime = 0; }
        const l = localPoint(b, p.x, p.y);
        world.mouse = { body: b, lx: l.x, ly: l.y, x: p.x, y: p.y };
      }
    } else if (input.tool === 'erase') {
      const b = bodyAt(p.x, p.y);
      if (b && b.label !== 'car' && b.label !== 'carwheel') {
        removeBody(world, b);
        game.audio.click();
      }
    } else if (input.tool === 'spring') {
      const b = bodyAt(p.x, p.y);
      if (!input.springFrom) {
        if (b) {
          const l = localPoint(b, p.x, p.y);
          input.springFrom = { body: b, lx: l.x, ly: l.y };
        } else {
          // Anchor to the world itself.
          input.springFrom = { body: null, lx: p.x, ly: p.y };
        }
      } else {
        const from = input.springFrom;
        const fromX = from.body ? from.body.x : from.lx;
        const fromY = from.body ? from.body.y : from.ly;
        const toX = b ? b.x : p.x;
        const toY = b ? b.y : p.y;
        const rest = Math.hypot(toX - fromX, toY - fromY);
        const toLocal = b ? localPoint(b, p.x, p.y) : { x: p.x, y: p.y };
        addSpring(world, from.body, from.lx, from.ly, b, toLocal.x, toLocal.y, Math.max(30, rest), 0.3);
        input.springFrom = null;
        game.audio.click();
      }
    } else {
      placePart(p.x, p.y);
    }
  });

  canvas.addEventListener('mousemove', (e) => {
    const p = canvasPos(e);
    input.mouseX = p.x; input.mouseY = p.y;
    if (worldMouseActive()) {
      game.world.mouse.x = p.x;
      game.world.mouse.y = p.y;
    }
  });

  function worldMouseActive() {
    return game.world.mouse !== null;
  }

  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
    if (game.world.mouse) game.world.mouse = null;
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    input.rotate += (e.deltaY > 0 ? 1 : -1) * (Math.PI / 12);
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    input.keys[k] = true;
    for (const t of TOOLS) {
      if (k === t.key) { game.setTool(t.id); return; }
    }
    if (k === 'g') game.flipGravity();
    else if (k === ' ') { e.preventDefault(); game.togglePause(); }
    else if (k === 'c') game.clearDynamic();
    else if (k === 'r') input.rotate += Math.PI / 12;
    else if (k === 's') game.toggleSlowMo();
    else if (k === 'h') game.toggleHelp();
    else if (k === 'arrowright' || k === 'arrowleft') {
      e.preventDefault();
      game.setDrive(k === 'arrowright' ? 1 : -1);
    }
  });

  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    input.keys[k] = false;
    if (k === 'arrowright' || k === 'arrowleft') game.setDrive(0);
  });

  return input;
}

// The ghost preview for the current placement tool.
export function currentGhost(input) {
  if (input.tool === 'ball') return { visible: true, shape: 'circle', r: 26, x: input.mouseX, y: input.mouseY, angle: 0, material: input.material };
  if (input.tool === 'box') return { visible: true, shape: 'box', hw: 28, hh: 28, x: input.mouseX, y: input.mouseY, angle: input.rotate, material: input.material };
  if (input.tool === 'plank') return { visible: true, shape: 'box', hw: 58, hh: 8, x: input.mouseX, y: input.mouseY, angle: input.rotate, material: input.material };
  if (input.tool === 'wheel') return { visible: true, shape: 'circle', r: 26, x: input.mouseX, y: input.mouseY, angle: input.rotate, material: 'wheel' };
  return { visible: false };
}
