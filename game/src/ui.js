// ui.js — the DOM chrome around the canvas: the build toolbar, the scene
// buttons, the challenge panel, the status bar, the help overlay and toasts.
// DOM text stays crisp at any size, which is what the screenshots show.

import { TOOLS } from './input.js';
import { MATERIALS, MATERIAL_KEYS } from './parts.js';
import { SCENES } from './scenes.js';

const SCENE_BUTTONS = [
  { id: 'sandbox', label: 'Open Bench' },
  { id: 'tower', label: 'Tower Topple' },
  { id: 'ramp', label: 'Ramp Jump' },
  { id: 'bridge', label: 'Bridge the Gap' },
  { id: 'dominoes', label: 'Domino Run' },
];

const CHALLENGE_TEXT = {
  tower: { title: 'Topple the Tower', hint: 'Knock the tower down — fewer balls, more stars.' },
  ramp: { title: 'Clear the Gap', hint: 'Land the car past the flag.' },
  bridge: { title: 'Hold the Bridge', hint: 'Keep the crate up for 3 seconds.' },
};

export function buildUI(game) {
  const root = document.getElementById('ui');

  const bar = document.createElement('div');
  bar.id = 'topbar';
  bar.innerHTML = `
    <div class="brand"><span class="brand-mark">▣</span> TUMBLEWORKS <span class="brand-sub">physics sandbox</span></div>
    <div class="group" id="tools"></div>
    <div class="group" id="materials"></div>
    <div class="group" id="actions"></div>
    <div class="score" id="score">★ 0 · 0/3 goals</div>`;
  root.appendChild(bar);

  const toolsEl = bar.querySelector('#tools');
  for (const t of TOOLS) {
    const btn = document.createElement('button');
    btn.className = 'tool';
    btn.dataset.tool = t.id;
    btn.title = `${t.label} (key ${t.key})`;
    btn.textContent = t.label;
    btn.addEventListener('click', () => game.setTool(t.id));
    toolsEl.appendChild(btn);
  }

  const matsEl = bar.querySelector('#materials');
  for (const key of MATERIAL_KEYS) {
    const btn = document.createElement('button');
    btn.className = 'material';
    btn.dataset.material = key;
    btn.title = `${MATERIALS[key].label} — density, grip and bounce differ`;
    const dot = document.createElement('span');
    dot.className = 'swatch';
    dot.style.background = MATERIALS[key].fill;
    btn.appendChild(dot);
    btn.appendChild(document.createTextNode(MATERIALS[key].label));
    btn.addEventListener('click', () => game.setMaterial(key));
    matsEl.appendChild(btn);
  }

  const actionsEl = bar.querySelector('#actions');
  const actionDefs = [
    { id: 'gravity', label: 'Gravity ↓', fn: () => game.flipGravity() },
    { id: 'slowmo', label: 'Slow-mo', fn: () => game.toggleSlowMo() },
    { id: 'pause', label: 'Pause', fn: () => game.togglePause() },
    { id: 'drive', label: 'Drive →', fn: () => game.pulseDrive() },
    { id: 'clear', label: 'Clear', fn: () => game.clearDynamic() },
  ];
  for (const a of actionDefs) {
    const btn = document.createElement('button');
    btn.className = 'action';
    btn.id = `act-${a.id}`;
    btn.textContent = a.label;
    btn.addEventListener('click', a.fn);
    actionsEl.appendChild(btn);
  }

  // Left column: scene buttons on top, challenges below.
  const side = document.createElement('div');
  side.id = 'sidebar';
  side.innerHTML = `
    <div class="panel" id="scenes-panel"><h2>Scenes</h2><div id="scenes"></div></div>
    <div class="panel" id="challenges-panel"><h2>Goals</h2><div id="challenges"></div></div>
    <div class="panel" id="hint-panel"><p id="scene-hint"></p>
    <p class="keys">1–7 tools · G gravity · Space pause · C clear · R rotate · S slow-mo · H help<br>Drag pieces to move them. Hold → to drive the car.</p></div>`;
  root.appendChild(side);

  const scenesEl = side.querySelector('#scenes');
  for (const s of SCENE_BUTTONS) {
    const btn = document.createElement('button');
    btn.className = 'scene';
    btn.dataset.scene = s.id;
    btn.textContent = s.label;
    btn.addEventListener('click', () => game.loadScene(s.id));
    scenesEl.appendChild(btn);
  }

  const chEl = side.querySelector('#challenges');
  for (const key of Object.keys(CHALLENGE_TEXT)) {
    const div = document.createElement('div');
    div.className = 'challenge';
    div.id = `ch-${key}`;
    div.innerHTML = `<div class="ch-title">${CHALLENGE_TEXT[key].title} <span class="stars">☆☆☆</span></div>
      <div class="ch-hint">${CHALLENGE_TEXT[key].hint}</div>
      <div class="ch-note"></div>`;
    chEl.appendChild(div);
  }

  // Help overlay, shown on load.
  const help = document.createElement('div');
  help.id = 'help';
  help.innerHTML = `
    <div class="help-card">
      <h1>TUMBLEWORKS</h1>
      <p class="tag">Build it. Break it. Build it better.</p>
      <p>Pick a part from the toolbar, click the bench to place it, drag pieces
      to move them. Load a scene on the left and chase its goal — topple the
      tower, jump the gap, hold the bridge up.</p>
      <p class="keys">Mouse: place &amp; drag · Wheel / R: rotate · 1–7: tools<br>
      G: flip gravity · Space: pause · S: slow motion · C: clear</p>
      <button id="help-close">Start building</button>
    </div>`;
  root.appendChild(help);
  help.querySelector('#help-close').addEventListener('click', () => game.toggleHelp(false));

  // Toast for challenge wins.
  const toast = document.createElement('div');
  toast.id = 'toast';
  root.appendChild(toast);

  // Bottom status bar.
  const status = document.createElement('div');
  status.id = 'statusbar';
  status.innerHTML = `<span id="status-scene"></span><span id="status-count"></span><span id="status-fps"></span>`;
  root.appendChild(status);

  return {
    setTool(id) {
      toolsEl.querySelectorAll('.tool').forEach((b) => b.classList.toggle('active', b.dataset.tool === id));
    },
    setMaterial(key) {
      matsEl.querySelectorAll('.material').forEach((b) => b.classList.toggle('active', b.dataset.material === key));
    },
    setScene(id) {
      scenesEl.querySelectorAll('.scene').forEach((b) => b.classList.toggle('active', b.dataset.scene === id));
    },
    setGravityFlipped(flipped) {
      const btn = document.getElementById('act-gravity');
      if (btn) btn.textContent = flipped ? 'Gravity ↑' : 'Gravity ↓';
    },
    setSlowMo(on) {
      const btn = document.getElementById('act-slowmo');
      if (btn) btn.classList.toggle('active', on);
    },
    setPaused(on) {
      const btn = document.getElementById('act-pause');
      if (btn) { btn.classList.toggle('active', on); btn.textContent = on ? 'Resume' : 'Pause'; }
    },
    setSceneHint(text, title) {
      const hint = document.getElementById('scene-hint');
      if (hint) hint.textContent = text;
      const scene = document.getElementById('status-scene');
      if (scene) scene.textContent = title || '';
    },
    setHelpVisible(visible) {
      help.classList.toggle('hidden', !visible);
    },
    toast(text) {
      toast.textContent = text;
      toast.classList.add('show');
      clearTimeout(toast._t);
      toast._t = setTimeout(() => toast.classList.remove('show'), 3200);
    },
    updateHUD(game) {
      const ch = game.challenges;
      let stars = 0, done = 0;
      for (const key of Object.keys(ch)) {
        stars += ch[key].stars;
        if (ch[key].done) done++;
        const el = document.getElementById(`ch-${key}`);
        if (!el) continue;
        el.querySelector('.stars').textContent = '★'.repeat(ch[key].stars) + '☆'.repeat(3 - ch[key].stars);
        el.classList.toggle('done', ch[key].done);
        const note = el.querySelector('.ch-note');
        if (ch[key].done) note.textContent = ch[key].note;
        else if (key === 'tower') note.textContent = `Balls used: ${ch.tower.ballsUsed}`;
        else if (key === 'ramp') note.textContent = ch.ramp.bestX > 0 ? `Best landing: ${Math.round(ch.ramp.bestX)}px` : '';
        else if (key === 'bridge') note.textContent = ch.bridge.holdTime > 0 ? `Holding: ${ch.bridge.holdTime.toFixed(1)}s / 3s` : `Planks placed: ${ch.bridge.planksUsed}`;
      }
      const score = document.getElementById('score');
      if (score) score.textContent = `★ ${stars} · ${done}/3 goals`;
      const count = document.getElementById('status-count');
      if (count) {
        const dyn = game.world.bodies.filter((b) => !b.isStatic).length;
        count.textContent = `${dyn} pieces · ${game.world.joints.length} joints`;
      }
    },
    setFps(fps) {
      const el = document.getElementById('status-fps');
      if (el) el.textContent = `${fps} fps`;
    },
  };
}
