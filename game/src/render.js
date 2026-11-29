// render.js — everything the eye sees: the workshop bench, textured materials,
// soft shadows, dust and sparks, springs, and the placement ghost.

import { MATERIALS } from './parts.js';
import { GROUND_Y, WORLD_W, WORLD_H } from './scenes.js';

// A tiny deterministic hash so speckles and grain stay put from frame to frame.
function hash(n) {
  let x = (n * 2654435761) >>> 0;
  x ^= x >> 15; x = (x * 2246822519) >>> 0; x ^= x >> 13;
  return (x >>> 0) / 4294967295;
}

export function createParticles() {
  return [];
}

export function spawnDust(particles, x, y, count, power) {
  for (let i = 0; i < count; i++) {
    if (particles.length > 320) return;
    const a = hash(particles.length * 7 + i * 13) * Math.PI * 2;
    const sp = (30 + hash(i * 31 + 5) * 90) * (power || 1);
    particles.push({
      kind: 'dust', x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
      r: 3 + hash(i * 17) * 7, life: 1, decay: 0.9 + hash(i * 23) * 0.9,
    });
  }
}

export function spawnSparks(particles, x, y, count) {
  for (let i = 0; i < count; i++) {
    if (particles.length > 320) return;
    const a = hash(particles.length * 3 + i * 11) * Math.PI * 2;
    const sp = 120 + hash(i * 29) * 220;
    particles.push({
      kind: 'spark', x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 1, decay: 2.2 + hash(i * 19),
    });
  }
}

export function updateParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= p.decay * dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 300 * dt;
    p.vx *= 0.98;
    if (p.kind === 'dust') p.r += 14 * dt;
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    if (p.kind === 'dust') {
      ctx.globalAlpha = Math.max(0, p.life * 0.35);
      ctx.fillStyle = '#cbb59a';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.strokeStyle = '#ffd27a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

// ---- background: dusk sky, hills, drifting clouds, blueprint grid --------
function drawBackground(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, '#2e3d52');
  sky.addColorStop(0.55, '#243144');
  sky.addColorStop(1, '#1a2331');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // Low sun glow, top right.
  const glow = ctx.createRadialGradient(1080, 110, 10, 1080, 110, 260);
  glow.addColorStop(0, 'rgba(242,181,68,0.28)');
  glow.addColorStop(1, 'rgba(242,181,68,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(800, 0, 480, 380);
  ctx.fillStyle = '#f2b544';
  ctx.beginPath(); ctx.arc(1080, 110, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(242,181,68,0.35)';
  ctx.beginPath(); ctx.arc(1080, 110, 44, 0, Math.PI * 2); ctx.fill();

  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + time * 12) % 1500) - 120;
    const cy = 70 + i * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 90, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 55, cy + 8, 60, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Two hill ridges for depth.
  ctx.fillStyle = '#22303f';
  ctx.beginPath(); ctx.moveTo(0, 560);
  for (let x = 0; x <= WORLD_W; x += 40) ctx.lineTo(x, 540 + Math.sin(x * 0.006 + 1.2) * 26);
  ctx.lineTo(WORLD_W, WORLD_H); ctx.lineTo(0, WORLD_H); ctx.fill();
  ctx.fillStyle = '#1c2836';
  ctx.beginPath(); ctx.moveTo(0, 610);
  for (let x = 0; x <= WORLD_W; x += 40) ctx.lineTo(x, 596 + Math.sin(x * 0.009 + 4) * 18);
  ctx.lineTo(WORLD_W, WORLD_H); ctx.lineTo(0, WORLD_H); ctx.fill();

  // Faint blueprint grid over the play area.
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 40; x < WORLD_W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, GROUND_Y); }
  for (let y = 40; y < GROUND_Y; y += 40) { ctx.moveTo(0, y); ctx.lineTo(WORLD_W, y); }
  ctx.stroke();
}

// ---- bodies --------------------------------------------------------------

function drawBox(ctx, b, mat) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  const w = b.hw * 2, h = b.hh * 2;
  const grad = ctx.createLinearGradient(0, -b.hh, 0, b.hh);
  grad.addColorStop(0, mat.fill);
  grad.addColorStop(1, mat.fill2);
  ctx.fillStyle = grad;
  ctx.fillRect(-b.hw, -b.hh, w, h);
  ctx.strokeStyle = mat.edge;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-b.hw, -b.hh, w, h);
  // Grain runs along the long side.
  ctx.strokeStyle = mat.grain;
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = 0.55;
  const lines = Math.max(1, Math.floor(h / 9));
  for (let i = 0; i < lines; i++) {
    const gy = -b.hh + ((i + 0.5) / lines) * h;
    const wob = Math.sin(i * 2.4 + b.id) * 2;
    ctx.beginPath();
    ctx.moveTo(-b.hw + 4, gy + wob);
    ctx.lineTo(b.hw - 4, gy - wob);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (b.material === 'metal') {
    // Rivets in the corners.
    ctx.fillStyle = mat.grain;
    for (const [rx, ry] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.arc(rx * (b.hw - 6), ry * (b.hh - 6), 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (b.material === 'stone') {
    // Speckles, fixed per body.
    ctx.fillStyle = mat.grain;
    for (let i = 0; i < 8; i++) {
      const sx = (hash(b.id * 31 + i) - 0.5) * (w - 10);
      const sy = (hash(b.id * 17 + i * 3) - 0.5) * (h - 8);
      ctx.beginPath(); ctx.arc(sx, sy, 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawCircle(ctx, b, mat) {
  ctx.save();
  ctx.translate(b.x, b.y);
  if (b.material === 'wheel') {
    // Tyre, hub and spokes.
    ctx.fillStyle = '#26292e';
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#454b54';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.rotate(b.angle);
    ctx.strokeStyle = '#8a929c';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 7, Math.sin(a) * 7);
      ctx.lineTo(Math.cos(a) * (b.r - 5), Math.sin(a) * (b.r - 5));
      ctx.stroke();
    }
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5d646d';
    ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }
  const grad = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.4, b.r * 0.1, 0, 0, b.r);
  grad.addColorStop(0, mat.fill);
  grad.addColorStop(1, mat.fill2);
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = mat.edge;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // A spin marker so rolling reads on screen.
  ctx.rotate(b.angle);
  ctx.strokeStyle = mat.grain;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(b.r - 4, 0); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, b.r * 0.55, 0.4, 2.2); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawStatic(ctx, b) {
  if (b.label === 'wall' || b.label === 'ceiling') return;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  const w = b.hw * 2, h = b.hh * 2;
  if (b.label === 'ground') {
    // The wooden bench: warm planks, a pale top edge, a dark front.
    const grad = ctx.createLinearGradient(0, -b.hh, 0, b.hh);
    grad.addColorStop(0, '#a97a45');
    grad.addColorStop(0.12, '#8a5f36');
    grad.addColorStop(1, '#5d3d20');
    ctx.fillStyle = grad;
    ctx.fillRect(-b.hw, -b.hh, w, h);
    ctx.fillStyle = '#c99a5e';
    ctx.fillRect(-b.hw, -b.hh, w, 5);
    ctx.strokeStyle = '#4a2f16';
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.6;
    for (let i = 1; i < 4; i++) {
      const gy = -b.hh + (i / 4) * h;
      ctx.beginPath(); ctx.moveTo(-b.hw, gy); ctx.lineTo(b.hw, gy); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (b.label === 'platform') {
    ctx.fillStyle = '#7d838c';
    ctx.fillRect(-b.hw, -b.hh, w, h);
    ctx.fillStyle = '#9aa0a8';
    ctx.fillRect(-b.hw, -b.hh, w, 6);
    ctx.strokeStyle = '#565b62';
    ctx.lineWidth = 2;
    ctx.strokeRect(-b.hw, -b.hh, w, h);
  } else if (b.label === 'ramp') {
    ctx.fillStyle = '#7d93a8';
    ctx.fillRect(-b.hw, -b.hh, w, h);
    ctx.strokeStyle = '#4d6070';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-b.hw, -b.hh, w, h);
    ctx.strokeStyle = 'rgba(242,181,68,0.85)';
    ctx.lineWidth = 3;
    for (let i = -2; i < 3; i++) {
      const cx = i * 34;
      ctx.beginPath();
      ctx.moveTo(cx - 10, -b.hh + 5);
      ctx.lineTo(cx + 10, b.hh - 5);
      ctx.stroke();
    }
  } else if (b.label === 'crane') {
    ctx.fillStyle = '#3d4a57';
    ctx.fillRect(-b.hw, -b.hh, w, h);
    ctx.strokeStyle = '#232d38';
    ctx.lineWidth = 2;
    ctx.strokeRect(-b.hw, -b.hh, w, h);
    // Hazard striping on the beam.
    if (h < 30) {
      for (let x = -b.hw; x < b.hw; x += 18) {
        ctx.fillStyle = (Math.floor(x / 18) % 2 === 0) ? '#f2b544' : '#222';
        ctx.fillRect(x, -b.hh, 9, h);
      }
    }
  } else if (b.label === 'flag') {
    ctx.fillStyle = '#8a929c';
    ctx.fillRect(-b.hw, -b.hh, w, h);
  } else {
    ctx.fillStyle = '#4d5a68';
    ctx.fillRect(-b.hw, -b.hh, w, h);
  }
  ctx.restore();
}

function drawShadow(ctx, b) {
  if (b.isStatic) return;
  const groundY = GROUND_Y;
  if (b.y > groundY - 4) return;
  const height = Math.min(1, (groundY - b.y) / 420);
  const spread = (b.shape === 'circle' ? b.r : Math.max(b.hw, b.hh)) * (1 + height * 0.7);
  ctx.fillStyle = `rgba(0,0,0,${0.28 * (1 - height * 0.7)})`;
  ctx.beginPath();
  ctx.ellipse(b.x, groundY + 4, spread, 7, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawSpring(ctx, world, j) {
  const pa = j.a ? { x: j.a.x, y: j.a.y } : { x: j.wx ?? j.ax, y: j.wy ?? j.ay };
  // Anchor points in world space (local offsets ignored for the drawing of
  // the chain; the ball's chain hangs from its centre, which reads fine).
  let ax = pa.x, ay = pa.y, bx = pa.x, by = pa.y;
  if (j.a) {
    const c = Math.cos(j.a.angle), s = Math.sin(j.a.angle);
    ax = j.a.x + j.ax * c - j.ay * s; ay = j.a.y + j.ax * s + j.ay * c;
  }
  if (j.b) {
    const c = Math.cos(j.b.angle), s = Math.sin(j.b.angle);
    bx = j.b.x + j.bx * c - j.by * s; by = j.b.y + j.bx * s + j.by * c;
  } else if (j.wx !== undefined) { bx = j.wx; by = j.wy; }
  if (j.a === null && j.b) {
    // World-anchored chain: from the beam anchor to the ball.
    ax = j.wx; ay = j.wy;
  }
  if (j.kind === 'pin') {
    ctx.fillStyle = '#2c343f';
    ctx.beginPath(); ctx.arc(ax, ay, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2b544';
    ctx.beginPath(); ctx.arc(ax, ay, 2.4, 0, Math.PI * 2); ctx.fill();
    return;
  }
  // Coil: a zigzag between the two ends.
  const dx = bx - ax, dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const px = -uy, py = ux;
  const coils = Math.max(3, Math.floor(len / 22));
  ctx.strokeStyle = '#d8dee6';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  for (let i = 1; i < coils; i++) {
    const t = i / coils;
    const off = (i % 2 === 0 ? 1 : -1) * 7;
    ctx.lineTo(ax + dx * t + px * off, ay + dy * t + py * off);
  }
  ctx.lineTo(bx, by);
  ctx.stroke();
}

function drawGhost(ctx, ghost) {
  if (!ghost || !ghost.visible) return;
  ctx.save();
  ctx.translate(ghost.x, ghost.y);
  ctx.rotate(ghost.angle);
  ctx.globalAlpha = 0.55;
  const mat = MATERIALS[ghost.material] || MATERIALS.wood;
  ctx.fillStyle = mat.fill;
  ctx.strokeStyle = '#ffffff';
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 2;
  if (ghost.shape === 'circle') {
    ctx.beginPath(); ctx.arc(0, 0, ghost.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillRect(-ghost.hw, -ghost.hh, ghost.hw * 2, ghost.hh * 2);
    ctx.strokeRect(-ghost.hw, -ghost.hh, ghost.hw * 2, ghost.hh * 2);
  }
  ctx.restore();
  // Rotation tick.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ghost.x, ghost.y);
  ctx.lineTo(ghost.x + Math.cos(ghost.angle) * 40, ghost.y + Math.sin(ghost.angle) * 40);
  ctx.stroke();
  ctx.restore();
}

export function drawWorld(ctx, game) {
  const { world, particles, time } = game;
  ctx.clearRect(0, 0, WORLD_W, WORLD_H);
  ctx.save();
  if (game.shake > 0.5) {
    ctx.translate((hash(Math.floor(time * 60)) - 0.5) * game.shake, (hash(Math.floor(time * 60) + 9) - 0.5) * game.shake);
  }
  drawBackground(ctx, time);
  // Soft shadows first, then joints, then bodies.
  for (const b of world.bodies) drawShadow(ctx, b);
  for (const j of world.joints) drawSpring(ctx, world, j);
  for (const b of world.bodies) {
    if (b.isStatic) drawStatic(ctx, b);
    else if (b.shape === 'circle') drawCircle(ctx, b, MATERIALS[b.material] || MATERIALS.wood);
    else drawBox(ctx, b, MATERIALS[b.material] || MATERIALS.wood);
  }
  drawParticles(ctx, particles);
  drawGhost(ctx, game.ghost);
  // The flag on the ramp scene waves. (Drawn, not a physics body, so the
  // car can drive straight through the line it marks.)
  if (game.scene && game.scene.name === 'ramp') {
    const wave = Math.sin(time * 5) * 6;
    ctx.strokeStyle = '#8a929c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(1000, GROUND_Y);
    ctx.lineTo(1000, GROUND_Y - 110);
    ctx.stroke();
    ctx.fillStyle = '#f2b544';
    ctx.beginPath();
    ctx.moveTo(1000, GROUND_Y - 110);
    ctx.lineTo(1046, GROUND_Y - 100 + wave * 0.4);
    ctx.lineTo(1000, GROUND_Y - 88);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px Trebuchet MS, sans-serif';
    ctx.fillText('FLAG', 1006, GROUND_Y - 116);
  }
  ctx.restore();
}
