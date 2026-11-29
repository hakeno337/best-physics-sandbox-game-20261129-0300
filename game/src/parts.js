// parts.js — the pieces a player can spawn, and the materials they are made of.
// Each material changes density, grip and bounce, and has its own look.

import { makeBody, addBody, addSpring } from './physics.js';

export const MATERIALS = {
  wood: {
    label: 'Wood', density: 0.0011, friction: 0.55, restitution: 0.12,
    fill: '#c98a4b', fill2: '#a96f33', edge: '#7d4f1e', grain: '#8a5a28',
  },
  metal: {
    label: 'Metal', density: 0.0032, friction: 0.32, restitution: 0.28,
    fill: '#93a9bc', fill2: '#6e8598', edge: '#4d6070', grain: '#b9c9d6',
  },
  rubber: {
    label: 'Rubber', density: 0.0009, friction: 0.95, restitution: 0.78,
    fill: '#d6544a', fill2: '#b03a30', edge: '#7e2a22', grain: '#e88a7f',
  },
  stone: {
    label: 'Stone', density: 0.0042, friction: 0.72, restitution: 0.05,
    fill: '#9aa0a8', fill2: '#7c828b', edge: '#565b62', grain: '#c3c8ce',
  },
};

export const MATERIAL_KEYS = ['wood', 'metal', 'rubber', 'stone'];

export function spawnBall(world, x, y, r, materialKey) {
  const m = MATERIALS[materialKey] || MATERIALS.rubber;
  const b = makeBody({
    shape: 'circle', x, y, r,
    density: m.density, friction: m.friction, restitution: m.restitution,
    material: materialKey, label: 'ball',
  });
  return addBody(world, b);
}

export function spawnBox(world, x, y, w, h, materialKey, angle) {
  const m = MATERIALS[materialKey] || MATERIALS.wood;
  const b = makeBody({
    shape: 'box', x, y, hw: w / 2, hh: h / 2, angle: angle || 0,
    density: m.density, friction: m.friction, restitution: m.restitution,
    material: materialKey, label: 'box',
  });
  return addBody(world, b);
}

export function spawnPlank(world, x, y, materialKey, angle) {
  return spawnBox(world, x, y, 116, 16, materialKey, angle);
}

export function spawnWheel(world, x, y, r) {
  const b = makeBody({
    shape: 'circle', x, y, r: r || 26,
    density: 0.0016, friction: 0.9, restitution: 0.3,
    material: 'wheel', label: 'wheel',
  });
  return addBody(world, b);
}

// A drivable car: a chassis box pinned to two wheels. Returns {chassis, wheels}.
export function makeCar(world, x, y) {
  const chassis = spawnBox(world, x, y, 96, 26, 'metal', 0);
  chassis.label = 'car';
  // Wheel centres sit exactly on the pin anchors (chassis local y +12), so
  // the car spawns at rest instead of jolting as the joints settle.
  const wheelL = spawnWheel(world, x - 30, y + 12, 24);
  const wheelR = spawnWheel(world, x + 30, y + 12, 24);
  wheelL.label = 'carwheel'; wheelR.label = 'carwheel';
  // Pin each wheel centre to the chassis so the car holds together and rolls.
  // The axles are stiff springs, not rigid pins: a rigid pin would transmit
  // a landing impact straight into the chassis and vault it over.
  addSpring(world, chassis, -30, 12, wheelL, 0, 0, 0, 0.85);
  addSpring(world, chassis, 30, 12, wheelR, 0, 0, 0, 0.85);
  // A soft spring above each axle keeps the ride from rattling apart. Its
  // wheel end is anchored at the wheel CENTRE: an off-centre anchor on a
  // spinning wheel would crank the chassis around like a handle.
  world.joints.push({
    kind: 'spring', a: chassis, b: wheelL, ax: -30, ay: -6, bx: 0, by: 0,
    rest: 18, stiffness: 0.5,
  });
  world.joints.push({
    kind: 'spring', a: chassis, b: wheelR, ax: 30, ay: -6, bx: 0, by: 0,
    rest: 18, stiffness: 0.5,
  });
  world.motors.push({ body: wheelL, speed: 0 });
  world.motors.push({ body: wheelR, speed: 0 });
  return { chassis, wheels: [wheelL, wheelR] };
}

// Drive the car's wheels: positive speed rolls to the right.
export function driveCar(world, speed) {
  for (const m of world.motors) m.speed = speed;
}

export function stopCar(world) {
  driveCar(world, 0);
}
