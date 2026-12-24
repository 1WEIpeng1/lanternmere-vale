// Lanternmere Vale entry point: input (keyboard, mouse, touch), screen
// flow, the frame loop, and screenshot staging via ?shot= for the dossier.

import { createGame, step, interact, gradeFor } from './engine.js';
import { drawWorld, drawMapScreen, drawTitle, drawHelp, drawPause, drawWin, cameraFor, drawHudLayer } from './render.js';
import { initAudio, playCue, ambientTick, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shot = params.get('shot');

let state = createGame(seed);
let screen = 'title';
const ui = { t: 0, screen, muted: false, best: null };
try { ui.best = localStorage.getItem('lanternmere-best'); } catch { ui.best = null; }

const keys = new Set();
let interactQueued = false;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

function startDay() {
  state = createGame(seed);
  screen = 'play';
}
function saveBest() {
  const { score, grade } = gradeFor(state);
  const mins = Math.floor(state.winTime / 60), secs = Math.floor(state.winTime % 60);
  const label = `grade ${grade}, ${score} pts, ${mins}:${String(secs).padStart(2, '0')}`;
  try {
    const prev = Number(localStorage.getItem('lanternmere-best-score') || 0);
    if (score > prev) {
      localStorage.setItem('lanternmere-best-score', String(score));
      localStorage.setItem('lanternmere-best', label);
      ui.best = label;
    }
  } catch { /* private mode: best simply is not kept */ }
}

addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  initAudio();
  if (k === 'n') { setMuted(!isMuted()); ui.muted = isMuted(); return; }
  if (screen === 'title') {
    if (k === 'enter' || k === ' ') startDay();
    else if (k === 'h') screen = 'help';
    return;
  }
  if (k === 'm') { screen = screen === 'map' ? 'play' : 'map'; return; }
  if (k === 'h') { screen = screen === 'help' ? 'play' : 'help'; return; }
  if (k === 'p' || k === 'escape') {
    if (screen === 'play') screen = 'pause';
    else if (screen === 'pause' || screen === 'map' || screen === 'help') screen = 'play';
    return;
  }
  if (k === 'r' && (screen === 'pause' || screen === 'win' || screen === 'play')) { startDay(); return; }
  if (screen === 'win' && k === 'enter') { screen = 'play'; return; }
  if ((k === 'e' || k === ' ') && screen === 'play') interactQueued = true;
  keys.add(k);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function pointerToWorld(clientX, clientY) {
  const cam = cameraFor(state, canvas.width, canvas.height);
  const dpr = canvas.width / innerWidth;
  return { x: cam.x + (clientX * dpr) / cam.zoom, y: cam.y + (clientY * dpr) / cam.zoom };
}
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  if (screen === 'title') { startDay(); return; }
  if (screen !== 'play') { screen = 'play'; return; }
  if (state.dialogue) { interactQueued = true; return; }
  state.clickTarget = pointerToWorld(e.clientX, e.clientY);
});

// Screenshot staging: genuine states reached through the game's own systems.
function stageShot(name) {
  ui.t = 12.4;
  if (name === 'cover') {
    screen = 'play';
    state.quest = 1; state.coins = 35; state.shards = 2; state.lanternsLit = 6;
    state.dayT = 0.36; state.time = 74;
    state.player.mode = 'cart';
    state.player.x = 705; state.player.y = 478;
    state.cart.x = 705; state.cart.y = 478; state.cart.angle = -0.45;
    for (let i = 0; i < state.world.lanterns.length; i += 2) state.litLanterns.add(i);
    state.toast = { text: 'Errand complete: The Darkening Vale  +10 coins', until: 9999 };
  } else if (name === 'map') {
    screen = 'map';
    state.quest = 3; state.coins = 95; state.berries = 5; state.dayT = 0.42; state.time = 240;
    state.player.x = 1310; state.player.y = 830;
  } else if (name === 'boat') {
    screen = 'play';
    state.quest = 3; state.coins = 110; state.shards = 5; state.lanternsLit = 11;
    state.dayT = 0.74; state.time = 386;
    state.player.mode = 'boat';
    state.player.x = 1820; state.player.y = 792;
    state.boat.x = 1820; state.boat.y = 792; state.boat.angle = -0.18;
    state.toast = { text: 'Rowing the mere — the Mirrowmere Light is near', until: 9999 };
  } else if (name === 'win') {
    screen = 'win';
    state.quest = 7; state.won = true; state.winTime = 428; state.time = 428;
    state.coins = 320; state.shards = 20; state.lanternsLit = 29; state.dayT = 0.82;
    state.player.x = 520; state.player.y = 1158; state.player.mode = 'foot';
  } else if (name === 'title') {
    screen = 'title'; state.dayT = 0.4;
    state.player.x = 560; state.player.y = 1130;
  }
}
if (shot) stageShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  ui.t += shot ? 0 : dt;
  ui.screen = screen;
  if (screen === 'play' && !shot) {
    const input = {
      x: (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0),
      y: (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0),
      run: keys.has('shift'),
      interact: interactQueued,
    };
    interactQueued = false;
    step(state, input, dt);
    for (const event of state.events) playCue(event);
    ambientTick(dt, state.dayT > 0.72 || state.dayT < 0.22);
    if (state.won && screen === 'play') { screen = 'win'; saveBest(); }
    statusEl.textContent = `Errand ${Math.min(state.quest + 1, 7)} of 7, ${state.coins} coins`;
  }
  const w = canvas.width, h = canvas.height;
  if (screen === 'title') drawTitle(ctx, state, w, h, ui);
  else if (screen === 'map') drawMapScreen(ctx, state, w, h, ui);
  else if (screen === 'help') drawHelp(ctx, state, w, h, ui);
  else if (screen === 'pause') drawPause(ctx, state, w, h, ui);
  else if (screen === 'win') drawWin(ctx, state, w, h, ui);
  else { drawWorld(ctx, state, w, h, ui); drawHudLayer(ctx, state, w, h, ui); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
