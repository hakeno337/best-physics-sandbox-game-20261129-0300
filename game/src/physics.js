// physics.js — Tumbleworks' own rigid-body engine, written for this game.
// Position-based dynamics: circles and boxes, gravity, friction, restitution,
// pin and spring joints, sleeping bodies. No vendored engine, no libraries.

let nextBodyId = 1;

export function makeBody(opts) {
  const b = {
    id: nextBodyId++,
    shape: opts.shape, // 'circle' | 'box'
    x: opts.x, y: opts.y, angle: opts.angle || 0,
    px: opts.x, py: opts.y, pangle: opts.angle || 0,
    vx: 0, vy: 0, angVel: 0,
    vx0: 0, vy0: 0, // velocity at the start of the current step (for restitution)
    r: opts.r || 0,
    hw: opts.hw || 0, hh: opts.hh || 0,
    density: opts.density || 0.001,
    restitution: opts.restitution ?? 0.2,
    friction: opts.friction ?? 0.5,
    material: opts.material || 'wood',
    isStatic: !!opts.isStatic,
    asleep: false, sleepTime: 0,
    label: opts.label || '',
    userData: opts.userData || null,
  };
  const area = b.shape === 'circle' ? Math.PI * b.r * b.r : 4 * b.hw * b.hh;
  const mass = b.isStatic ? 0 : Math.max(0.05, b.density * area);
  b.invMass = b.isStatic ? 0 : 1 / mass;
  let inertia;
  if (b.shape === 'circle') inertia = 0.5 * mass * b.r * b.r;
  else inertia = (mass * (4 * b.hw * b.hw + 4 * b.hh * b.hh)) / 12;
  b.invI = b.isStatic || inertia === 0 ? 0 : 1 / inertia;
  // Bounding radius for the broad phase.
  b.boundR = b.shape === 'circle' ? b.r : Math.hypot(b.hw, b.hh);
  return b;
}

export function createWorld(width, height) {
  return {
    width, height,
    gravity: 1500, // px / s^2, positive pulls down; flips with the gravity button
    bodies: [],
    joints: [], // {kind:'pin'|'spring', a, b, ax, ay, bx, by, rest, stiffness}
    motors: [], // {body, speed} — wheels driven by the player / auto-drive
    mouse: null, // {body, lx, ly, x, y} — the drag spring
    time: 0,
    impacts: [], // filled each step: {x, y, speed} hard hits for dust + sound
  };
}

export function addBody(world, body) {
  world.bodies.push(body);
  return body;
}

export function addStaticBox(world, cx, cy, hw, hh, angle, label) {
  const b = makeBody({ shape: 'box', x: cx, y: cy, hw, hh, angle: angle || 0, isStatic: true, label: label || 'static' });
  world.bodies.push(b);
  return b;
}

export function removeBody(world, body) {
  const i = world.bodies.indexOf(body);
  if (i >= 0) world.bodies.splice(i, 1);
  world.joints = world.joints.filter((j) => j.a !== body && j.b !== body);
  world.motors = world.motors.filter((m) => m.body !== body);
  if (world.mouse && world.mouse.body === body) world.mouse = null;
}

export function addJoint(world, joint) {
  world.joints.push(joint);
  return joint;
}

// A pin (revolute) joint: the two local anchor points stay together.
export function addPin(world, a, ax, ay, b, bx, by) {
  return addJoint(world, { kind: 'pin', a, b, ax, ay, bx, by, rest: 0, stiffness: 1 });
}

// A spring joint: pulls the two anchor points toward their rest distance.
export function addSpring(world, a, ax, ay, b, bx, by, rest, stiffness) {
  return addJoint(world, { kind: 'spring', a, b, ax, ay, bx, by, rest, stiffness: stiffness ?? 0.25 });
}

function wakeBody(b) {
  if (b.asleep) { b.asleep = false; b.sleepTime = 0; }
}

export function wakeAll(world) {
  for (const b of world.bodies) wakeBody(b);
}

// ---- collision detection -------------------------------------------------

function boxVertices(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const corners = [
    [-b.hw, -b.hh], [b.hw, -b.hh], [b.hw, b.hh], [-b.hw, b.hh],
  ];
  return corners.map(([lx, ly]) => ({ x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c }));
}

function toLocal(b, wx, wy) {
  const dx = wx - b.x, dy = wy - b.y;
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

function toWorld(b, lx, ly) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return { x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c };
}

// Returns null, or {nx, ny, pen, px, py} with the normal pointing from a to b.
function collide(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * dx + dy * dy > (a.boundR + b.boundR) * (a.boundR + b.boundR)) return null;
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') {
    const c = collideCircleBox(b, a); // box first, circle second
    if (!c) return null;
    return { nx: -c.nx, ny: -c.ny, pen: c.pen, px: c.px, py: c.py };
  }
  if (a.shape === 'box' && b.shape === 'circle') return collideCircleBox(a, b);
  return collideBoxBox(a, b);
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  const sum = a.r + b.r;
  if (d2 >= sum * sum || d2 === 0) return null;
  const d = Math.sqrt(d2);
  const nx = dx / d, ny = dy / d;
  return { nx, ny, pen: sum - d, px: a.x + nx * a.r, py: a.y + ny * a.r };
}

// Box first, circle second. Normal points from the box toward the circle.
function collideCircleBox(box, circ) {
  const local = toLocal(box, circ.x, circ.y);
  // Circle centre inside the box: push out along the shallowest axis.
  if (Math.abs(local.x) <= box.hw && Math.abs(local.y) <= box.hh) {
    const penX = box.hw - Math.abs(local.x);
    const penY = box.hh - Math.abs(local.y);
    let nx, ny, pen;
    if (penX < penY) { nx = local.x >= 0 ? 1 : -1; ny = 0; pen = penX + circ.r; }
    else { nx = 0; ny = local.y >= 0 ? 1 : -1; pen = penY + circ.r; }
    const c = Math.cos(box.angle), s = Math.sin(box.angle);
    const wnx = nx * c - ny * s, wny = nx * s + ny * c;
    return { nx: wnx, ny: wny, pen, px: circ.x, py: circ.y };
  }
  const qx = Math.max(-box.hw, Math.min(box.hw, local.x));
  const qy = Math.max(-box.hh, Math.min(box.hh, local.y));
  const closest = toWorld(box, qx, qy);
  const dx = circ.x - closest.x, dy = circ.y - closest.y;
  const d2 = dx * dx + dy * dy;
  if (d2 >= circ.r * circ.r) return null;
  const d = Math.sqrt(d2) || 0.0001;
  return { nx: dx / d, ny: dy / d, pen: circ.r - d, px: closest.x, py: closest.y };
}

function projectOnto(vertices, ax, ay) {
  let lo = Infinity, hi = -Infinity;
  for (const v of vertices) {
    const p = v.x * ax + v.y * ay;
    if (p < lo) lo = p;
    if (p > hi) hi = p;
  }
  return { lo, hi };
}

function collideBoxBox(a, b) {
  const va = boxVertices(a), vb = boxVertices(b);
  const axes = [];
  for (const ang of [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]) {
    axes.push({ x: Math.cos(ang), y: Math.sin(ang) });
  }
  let bestPen = Infinity, bestAxis = null;
  for (const ax of axes) {
    const pa = projectOnto(va, ax.x, ax.y);
    const pb = projectOnto(vb, ax.x, ax.y);
    const overlap = Math.min(pa.hi, pb.hi) - Math.max(pa.lo, pb.lo);
    if (overlap <= 0) return null;
    if (overlap < bestPen) {
      bestPen = overlap;
      // Orient the axis from a toward b.
      const dir = (b.x - a.x) * ax.x + (b.y - a.y) * ax.y;
      bestAxis = dir >= 0 ? ax : { x: -ax.x, y: -ax.y };
    }
  }
  // Contact point: the deepest vertex of one box inside the other.
  let bestPoint = null, bestDepth = -Infinity;
  for (const v of va) {
    const l = toLocal(b, v.x, v.y);
    if (Math.abs(l.x) <= b.hw && Math.abs(l.y) <= b.hh) {
      const depth = Math.min(b.hw - Math.abs(l.x), b.hh - Math.abs(l.y));
      if (depth > bestDepth) { bestDepth = depth; bestPoint = v; }
    }
  }
  for (const v of vb) {
    const l = toLocal(a, v.x, v.y);
    if (Math.abs(l.x) <= a.hw && Math.abs(l.y) <= a.hh) {
      const depth = Math.min(a.hw - Math.abs(l.x), a.hh - Math.abs(l.y));
      if (depth > bestDepth) { bestDepth = depth; bestPoint = v; }
    }
  }
  if (!bestPoint) bestPoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  return { nx: bestAxis.x, ny: bestAxis.y, pen: bestPen, px: bestPoint.x, py: bestPoint.y };
}

// ---- constraint solving --------------------------------------------------

function applyCorrection(b, nx, ny, lambda, rx, ry) {
  // Move body b along (nx, ny) by lambda, including the angular kick of a
  // push applied at the offset (rx, ry) from its centre.
  if (b.isStatic) return;
  b.x += nx * lambda * b.invMass;
  b.y += ny * lambda * b.invMass;
  b.angle += b.invI * (rx * ny - ry * nx) * lambda;
}

function solveContact(a, b, c) {
  const r1x = c.px - a.x, r1y = c.py - a.y;
  const r2x = c.px - b.x, r2y = c.py - b.y;
  const rn1 = r1x * c.ny - r1y * c.nx;
  const rn2 = r2x * c.ny - r2y * c.nx;
  const w1 = a.invMass + a.invI * rn1 * rn1;
  const w2 = b.invMass + b.invI * rn2 * rn2;
  const wsum = w1 + w2;
  if (wsum === 0) return;
  const lambda = c.pen / wsum;
  applyCorrection(a, -c.nx, -c.ny, lambda, r1x, r1y);
  applyCorrection(b, c.nx, c.ny, lambda, r2x, r2y);
  c.lambda = lambda;

  // Friction: kill some of the tangential sliding, limited by mu * the
  // normal correction just applied (a Coulomb-style cap).
  const dt = 1 / 60;
  const wA = (a.angle - a.pangle) / dt, wB = (b.angle - b.pangle) / dt;
  const v1x = (a.x - a.px) / dt - wA * r1y;
  const v1y = (a.y - a.py) / dt + wA * r1x;
  const v2x = (b.x - b.px) / dt - wB * r2y;
  const v2y = (b.y - b.py) / dt + wB * r2x;
  const tx = -c.ny, ty = c.nx;
  const vt = (v1x - v2x) * tx + (v1y - v2y) * ty;
  if (vt !== 0) {
    const mu = Math.min(a.friction, b.friction);
    const rt1 = r1x * ty - r1y * tx;
    const rt2 = r2x * ty - r2y * tx;
    const fw1 = a.invMass + a.invI * rt1 * rt1;
    const fw2 = b.invMass + b.invI * rt2 * rt2;
    const fwsum = fw1 + fw2;
    if (fwsum > 0) {
      let flambda = (-vt * dt * 0.4) / fwsum;
      const cap = mu * lambda;
      flambda = Math.max(-cap, Math.min(cap, flambda));
      applyCorrection(a, -tx, -ty, -flambda, r1x, r1y);
      applyCorrection(b, tx, ty, -flambda, r2x, r2y);
    }
  }
}

function anchorWorld(b, lx, ly) {
  if (!b) return null;
  return toWorld(b, lx, ly);
}

function solveJoint(world, j) {
  // Either end may be anchored to the world (a null body): then the anchor
  // is the joint's own wx/wy, e.g. the crane beam the wrecking ball hangs from.
  const pa = j.a ? anchorWorld(j.a, j.ax, j.ay) : { x: j.wx ?? j.ax, y: j.wy ?? j.ay };
  const pb = j.b ? anchorWorld(j.b, j.bx, j.by) : { x: j.wx ?? j.bx, y: j.wy ?? j.by };
  if (!pa || !pb) return;
  let dx = pb.x - pa.x, dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.0001) return;
  dx /= dist; dy /= dist;
  const c = dist - j.rest;
  if (j.kind === 'spring' && Math.abs(c) < 0.5) return;
  let w1 = 0, r1x = 0, r1y = 0;
  if (j.a) {
    r1x = pa.x - j.a.x; r1y = pa.y - j.a.y;
    w1 = j.a.invMass + j.a.invI * (r1x * dy - r1y * dx) ** 2;
  }
  let w2 = 0, r2x = 0, r2y = 0;
  if (j.b) {
    r2x = pb.x - j.b.x; r2y = pb.y - j.b.y;
    w2 = j.b.invMass + j.b.invI * (r2x * dy - r2y * dx) ** 2;
  }
  const wsum = w1 + w2;
  if (wsum === 0) return;
  const lambda = (c * j.stiffness) / wsum;
  if (j.a) applyCorrection(j.a, dx, dy, lambda, r1x, r1y);
  if (j.b) applyCorrection(j.b, -dx, -dy, lambda, r2x, r2y);
}

function solveMouse(world) {
  const m = world.mouse;
  if (!m || !m.body || m.body.isStatic) return;
  const b = m.body;
  const p = toWorld(b, m.lx, m.ly);
  const dx = m.x - p.x, dy = m.y - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.5) return;
  const rx = p.x - b.x, ry = p.y - b.y;
  const rn = rx * (dy / dist) - ry * (dx / dist);
  const w = b.invMass + b.invI * rn * rn;
  if (w === 0) return;
  const lambda = (dist * 0.22) / w;
  applyCorrection(b, dx / dist, dy / dist, lambda, rx, ry);
}

// ---- the step ------------------------------------------------------------

const ITERATIONS = 9;

export function stepWorld(world, dt) {
  world.impacts = [];
  const g = world.gravity;

  // Drive the motor wheels: a motor imposes its target spin by rewriting the
  // wheel's previous angle after integration, so the velocity the step
  // derives from the positions equals the target spin.
  const motorSpeed = new Map();
  for (const m of world.motors) {
    if (m.body.asleep) wakeBody(m.body);
    motorSpeed.set(m.body, m.speed);
  }

  for (const b of world.bodies) {
    if (b.isStatic || b.asleep) {
      // A resting body keeps no velocity and no stale previous position.
      b.vx0 = 0; b.vy0 = 0;
      b.px = b.x; b.py = b.y; b.pangle = b.angle;
      continue;
    }
    b.vx0 = b.vx; b.vy0 = b.vy;
    b.vy += g * dt;
    // A whisper of air drag keeps wild spins from lasting forever.
    b.vx *= 0.9995; b.vy *= 0.9995;
    b.px = b.x; b.py = b.y; b.pangle = b.angle;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.angVel * dt;
    const ms = motorSpeed.get(b);
    if (ms !== undefined && ms !== 0) b.pangle = b.angle - ms * dt;
  }

  // Bodies joined by a pin or spring never collide with each other: a car's
  // wheels tuck under its chassis, and joined balls may overlap at rest.
  const noCollide = new Set();
  for (const j of world.joints) {
    if (j.a && j.b) {
      const key = j.a.id < j.b.id ? `${j.a.id}-${j.b.id}` : `${j.b.id}-${j.a.id}`;
      noCollide.add(key);
    }
  }
  const pairKey = (a, b) => (a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`);

  // First pass: contacts with their pre-step approach speed, for restitution.
  const firstContacts = [];
  for (let i = 0; i < world.bodies.length; i++) {
    for (let k = i + 1; k < world.bodies.length; k++) {
      const a = world.bodies[i], b = world.bodies[k];
      if (a.isStatic && b.isStatic) continue;
      if (a.asleep && b.asleep) continue;
      if (noCollide.has(pairKey(a, b))) continue;
      const c = collide(a, b);
      if (!c) continue;
      const vn0 = (a.vx0 - b.vx0) * c.nx + (a.vy0 - b.vy0) * c.ny;
      firstContacts.push({ a, b, c, vn0 });
      if ((a.asleep || b.asleep) && Math.abs(vn0) > 90) {
        if (a.asleep) wakeBody(a);
        if (b.asleep) wakeBody(b);
      }
    }
  }

  for (let it = 0; it < ITERATIONS; it++) {
    for (const { a, b } of firstContacts) {
      const c = collide(a, b);
      if (c) solveContact(a, b, c);
    }
    // Contacts can appear mid-solve as bodies move; catch stragglers cheaply
    // on the last iteration.
    if (it === ITERATIONS - 1) {
      for (let i = 0; i < world.bodies.length; i++) {
        for (let k = i + 1; k < world.bodies.length; k++) {
          const a = world.bodies[i], b = world.bodies[k];
          if (a.isStatic && b.isStatic) continue;
          if (a.asleep && b.asleep) continue;
          if (noCollide.has(pairKey(a, b))) continue;
          const c = collide(a, b);
          if (c) solveContact(a, b, c);
        }
      }
    }
    for (const j of world.joints) solveJoint(world, j);
    solveMouse(world);
  }

  // Derive velocities from where bodies ended up, then bounce the hard hits.
  for (const b of world.bodies) {
    if (b.isStatic || b.asleep) continue;
    b.vx = (b.x - b.px) / dt;
    b.vy = (b.y - b.py) / dt;
    b.angVel = (b.angle - b.pangle) / dt;
    if (b.angVel > 30) b.angVel = 30;
    if (b.angVel < -30) b.angVel = -30;
  }
  for (const { a, b, c, vn0 } of firstContacts) {
    if (vn0 < -160) {
      const e = Math.min(a.restitution, b.restitution);
      const target = -e * vn0;
      const vn = (a.vx - b.vx) * c.nx + (a.vy - b.vy) * c.ny;
      if (vn < target) {
        const dv = target - vn;
        const wsum = a.invMass + b.invMass;
        if (wsum > 0) {
          if (!a.isStatic) { a.vx -= c.nx * dv * (a.invMass / wsum); a.vy -= c.ny * dv * (a.invMass / wsum); }
          if (!b.isStatic) { b.vx += c.nx * dv * (b.invMass / wsum); b.vy += c.ny * dv * (b.invMass / wsum); }
        }
      }
      if (-vn0 > 260) world.impacts.push({ x: c.px, y: c.py, speed: -vn0 });
    }
  }

  // Sleeping: still bodies rest until something wakes them.
  for (const b of world.bodies) {
    if (b.isStatic || b.asleep) continue;
    const speed2 = b.vx * b.vx + b.vy * b.vy;
    if (speed2 < 100 && Math.abs(b.angVel) < 0.12) {
      b.sleepTime++;
      if (b.sleepTime > 40) {
        b.asleep = true;
        b.vx = 0; b.vy = 0; b.angVel = 0;
      }
    } else b.sleepTime = 0;
  }

  world.time += dt;
}
