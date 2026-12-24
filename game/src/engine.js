// Lanternmere Vale engine: pure game logic — movement, vehicles, quests,
// weather and the autopilot that proves the errand chain can be finished.
// No canvas, no DOM: the same step() runs in the browser and in Node tests.

import { WORLD_W, WORLD_H, generateWorld, biomeAt, isWater, isSolid, onRoad, makeRng } from './world.js';
import { QUESTS, NPCS, npcById, ROUTE_WAYPOINTS } from './quests.js';

export const WALK_SPEED = 175;
export const RUN_SPEED = 265;
export const CART_SPEED = 360;      // on a road; sand and snow drag it down
export const BOAT_SPEED = 320;
// Sail-cart stands and boat docks around the vale: a cart or boat is always
// waiting at one, so a leg never strands you without its vehicle.
export const CART_STANDS = [
  { x: 565, y: 1270 }, { x: 470, y: 690 }, { x: 1265, y: 775 }, { x: 1105, y: 1505 },
  { x: 2010, y: 700 }, { x: 2225, y: 1125 }, { x: 2140, y: 475 },
];
export const BOAT_DOCKS = [
  { x: 1425, y: 868 }, { x: 2060, y: 820 }, { x: 1150, y: 1625 },
];

export function createGame(seed = 7) {
  const world = generateWorld(seed);
  return {
    seed, world,
    time: 0,                 // seconds played
    dayT: 0.32,              // 0..1 across a full day; starts mid-morning
    weather: 'clear', weatherT: 90,
    player: { x: 520, y: 1195, vx: 0, vy: 0, dir: 1, walkPhase: 0, mode: 'foot' },
    cart: { x: 565, y: 1270, angle: -Math.PI / 2 },
    boat: { x: 1425, y: 868, angle: 0 },
    quest: 0, berries: 0, coins: 0, shards: 0, lanternsLit: 0,
    litLanterns: new Set(),
    dialogue: null,          // { npc, line } while a conversation is open
    toast: null,             // { text, until }
    won: false, winTime: 0,
    clickTarget: null,
    events: [],              // sound cues for the audio layer: 'coin', 'bell', ...
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) < r;

export function canStand(state, x, y, mode) {
  if (x < 24 || y < 24 || x > WORLD_W - 24 || y > WORLD_H - 24) return false;
  if (mode === 'boat') return isWater(x, y);
  if (isWater(x, y)) return false;
  if (isSolid(x, y)) return false;
  return true;
}

// Speed multiplier from the ground under the wheels or feet.
export function groundFactor(state, x, y, mode) {
  const biome = biomeAt(x, y);
  if (mode === 'cart') {
    if (onRoad(x, y)) return 1;
    if (biome === 'desert' || biome === 'snow' || biome === 'beach') return 0.42;
    if (biome === 'forest') return 0.55;
    return 0.72;
  }
  if (mode === 'foot' && (biome === 'desert' || biome === 'snow')) return 0.78;
  return 1;
}

function tryMove(state, p, dx, dy, mode) {
  const escaping = mode !== 'boat' && isSolid(p.x, p.y); // never trap inside a solid
  if (escaping || canStand(state, p.x + dx, p.y, mode)) p.x += dx;
  if (escaping || canStand(state, p.x, p.y + dy, mode)) p.y += dy;
}

// Advance the world. input: {x, y} desired direction, run, interact (edge).
export function step(state, input, dt) {
  state.events.length = 0;
  if (state.won) return state;
  state.time += dt;
  state.dayT = (state.dayT + dt / 420) % 1;         // a full day in 7 minutes
  state.weatherT -= dt;
  if (state.weatherT <= 0) {
    const rng = makeRng(state.seed * 31 + Math.floor(state.time));
    state.weather = rng() < 0.3 ? 'rain' : 'clear';
    state.weatherT = 70 + rng() * 90;
  }
  const p = state.player;
  let { x: ix, y: iy } = input;
  if (state.clickTarget && ix === 0 && iy === 0) {
    const dx = state.clickTarget.x - p.x, dy = state.clickTarget.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 14) state.clickTarget = null;
    else { ix = dx / d; iy = dy / d; }
  } else if (ix !== 0 || iy !== 0) state.clickTarget = null;

  const len = Math.hypot(ix, iy);
  const base = p.mode === 'cart' ? CART_SPEED : p.mode === 'boat' ? BOAT_SPEED
    : input.run ? RUN_SPEED : WALK_SPEED;
  const speed = base * groundFactor(state, p.x, p.y, p.mode)
    * (state.weather === 'rain' && p.mode === 'boat' ? 1.12 : 1);
  if (len > 0.01 && !state.dialogue) {
    const vx = (ix / len) * speed, vy = (iy / len) * speed;
    tryMove(state, p, vx * dt, vy * dt, p.mode);
    p.vx = vx; p.vy = vy;
    if (Math.abs(vx) > 8) p.dir = vx > 0 ? 1 : -1;
    p.walkPhase += dt * (p.mode === 'foot' ? speed / 26 : speed / 60);
    if (p.mode === 'cart') { state.cart.x = p.x; state.cart.y = p.y; state.cart.angle = Math.atan2(vy, vx); }
    if (p.mode === 'boat') { state.boat.x = p.x; state.boat.y = p.y; state.boat.angle = Math.atan2(vy, vx); }
  } else { p.vx = 0; p.vy = 0; }

  collectPickups(state);
  lightNearbyLanterns(state);
  if (input.interact) interact(state);
  return state;
}

function collectPickups(state) {
  const p = state.player;
  for (const s of state.world.shards) {
    if (!s.taken && near(p, s, 30)) {
      s.taken = true; state.shards++; state.coins += 5;
      state.events.push('shard');
      toast(state, `Glowshard found (${state.shards}/24)  +5 coins`);
    }
  }
  for (const b of state.world.berries) {
    if (!b.taken && near(p, b, 32)) {
      b.taken = true; state.berries++;
      state.events.push('berry');
      toast(state, `Sunberry gathered (${Math.min(state.berries, 5)}/5)`);
    }
  }
}

function lightNearbyLanterns(state) {
  state.world.lanterns.forEach((l, i) => {
    if (!state.litLanterns.has(i) && near(state.player, l, 62)) {
      state.litLanterns.add(i); state.lanternsLit++;
      state.events.push('lantern');
    }
  });
}

export function toast(state, text) {
  state.toast = { text, until: state.time + 3.2 };
}

// What E would do right now, for the on-screen prompt.
export function interactPrompt(state) {
  const p = state.player;
  if (state.dialogue) return 'E — continue';
  if (p.mode === 'cart') return 'E — step off the sail-cart';
  if (p.mode === 'boat') return nearShore(state) ? 'E — step ashore' : null;
  const npc = NPCS.find((n) => near(p, n, 64));
  if (npc) return `E — talk to ${npc.name.split(' ')[0]}`;
  if (near(p, state.cart, 58) || CART_STANDS.some((c) => near(p, c, 58))) return 'E — ride the sail-cart';
  if (near(p, state.boat, 66) || BOAT_DOCKS.some((d) => near(p, d, 66))) return 'E — take the boat';
  return null;
}
function nearShore(state) {
  const p = state.player;
  for (let a = 0; a < 8; a++) {
    const x = p.x + Math.cos(a * Math.PI / 4) * 66, y = p.y + Math.sin(a * Math.PI / 4) * 66;
    if (canStand(state, x, y, 'foot')) return true;
  }
  return false;
}

export function interact(state) {
  const p = state.player;
  if (state.dialogue) { advanceDialogue(state); return; }
  if (p.mode === 'cart') { p.mode = 'foot'; state.events.push('dismount'); return; }
  if (p.mode === 'boat') {
    for (let a = 0; a < 16; a++) {
      const x = p.x + Math.cos(a * Math.PI / 8) * 66, y = p.y + Math.sin(a * Math.PI / 8) * 66;
      if (canStand(state, x, y, 'foot')) {
        p.x = x; p.y = y; p.mode = 'foot'; state.events.push('dismount'); return;
      }
    }
    toast(state, 'Too far from shore to step off');
    return;
  }
  const npc = NPCS.find((n) => near(p, n, 64));
  if (npc) {
    state.dialogue = { npc: npc.id, line: 0 };
    state.events.push('talk');
    return;
  }
  const stand = CART_STANDS.find((c) => near(p, c, 58));
  if (near(p, state.cart, 58) || stand) {
    if (stand && !near(p, state.cart, 58)) { state.cart.x = stand.x; state.cart.y = stand.y; }
    p.mode = 'cart'; p.x = state.cart.x; p.y = state.cart.y;
    state.events.push('mount'); toast(state, 'Sail-cart: fast on roads, slow on sand and snow');
    return;
  }
  const dock = BOAT_DOCKS.find((d) => near(p, d, 66));
  if (near(p, state.boat, 66) || dock) {
    if (dock && !near(p, state.boat, 66)) { state.boat.x = dock.x; state.boat.y = dock.y; }
    p.mode = 'boat'; p.x = state.boat.x; p.y = state.boat.y;
    state.events.push('mount'); toast(state, 'Rowing the mere — E near a shore to step off');
    return;
  }
}

function advanceDialogue(state) {
  const npc = npcById(state.dialogue.npc);
  state.dialogue.line++;
  if (state.dialogue.line < npc.lines.length) { state.events.push('talk'); return; }
  state.dialogue = null;
  completeQuestIfReady(state, npc.id);
}

function completeQuestIfReady(state, npcId) {
  const q = QUESTS[state.quest];
  if (!q || q.giver !== npcId) return;
  if (q.kind === 'berries' && state.berries < q.need) {
    toast(state, `Fern still needs ${q.need - state.berries} more sunberries`);
    return;
  }
  state.coins += q.reward;
  state.quest++;
  state.events.push(state.quest >= QUESTS.length ? 'win' : 'quest');
  if (q.title.includes('Snow Bell')) state.events.push('bell');
  if (state.quest >= QUESTS.length) {
    state.won = true; state.winTime = state.time; state.dayT = 0.78; // festival dusk
    toast(state, 'The Festival of Nine Lanterns begins!');
  } else {
    toast(state, `Errand complete: ${q.title}  +${q.reward} coins`);
  }
}

export function gradeFor(state) {
  const score = state.coins + state.shards * 10 + state.lanternsLit * 2
    + Math.max(0, 900 - Math.floor(state.winTime));
  return { score, grade: score >= 1250 ? 'S' : score >= 1000 ? 'A' : score >= 750 ? 'B' : 'C' };
}

// --- Autopilot: drives the real step()/interact() along the quest routes.
// Used by the Node tests to prove the chain is finishable, and to stage
// screenshots of genuine mid-game states.
export function autopilotStep(state, dt) {
  const q = QUESTS[state.quest];
  if (!q || state.won) return;
  if (state.dialogue) { interact(state); return; }
  const p = state.player;
  // Berry leg: detour to the nearest unpicked sunberry first.
  let target = q.target;
  if (q.kind === 'berries' && state.berries < q.need) {
    const left = state.world.berries.filter((b) => !b.taken);
    if (left.length) target = left.reduce((a, b) =>
      (Math.hypot(a.x - p.x, a.y - p.y) < Math.hypot(b.x - p.x, b.y - p.y) ? a : b));
  }
  // Vehicle choreography per leg: cart for road legs, boat for the lake.
  const wantMode = state.quest === 3 ? 'boat' : (state.quest === 1 || state.quest === 6) ? 'cart' : 'foot';
  if (p.mode !== wantMode && Math.hypot(q.target.x - p.x, q.target.y - p.y) > 95) {
    if (p.mode !== 'foot') { if (interactPrompt(state)) { interact(state); return; } }
    else {
      const spots = wantMode === 'cart' ? [...CART_STANDS, state.cart] : [...BOAT_DOCKS, state.boat];
      const vehicle = spots.reduce((a, b) =>
        (Math.hypot(a.x - p.x, a.y - p.y) < Math.hypot(b.x - p.x, b.y - p.y) ? a : b));
      if (near(p, vehicle, 54)) { interact(state); return; }
      state._vehicleTarget = vehicle;
    }
  } else state._vehicleTarget = null;
  const route = ROUTE_WAYPOINTS[state.quest] || [];
  state._wp = state._wp || {};
  let wp = state._wp[state.quest] || 0;
  while (wp < route.length && Math.hypot(route[wp][0] - p.x, route[wp][1] - p.y) < 70) wp++;
  state._wp[state.quest] = wp;
  if (state._vehicleTarget && Math.hypot(state._vehicleTarget.x - p.x, state._vehicleTarget.y - p.y) < 300) target = state._vehicleTarget;
  else if (target === q.target && wp < route.length) target = { x: route[wp][0], y: route[wp][1] };
  else if (state._vehicleTarget && wp >= route.length) target = state._vehicleTarget;
  const dx = target.x - p.x, dy = target.y - p.y, d = Math.hypot(dx, dy);
  if (target === q.target && (d < 46 || (p.mode !== 'foot' && d < 85))) { interact(state); return; }
  let ux = dx / (d || 1), uy = dy / (d || 1);
  // Steer around whatever blocks the straight line (a dome, a peak, a shore).
  if (!canStand(state, p.x + ux * 26, p.y + uy * 26, p.mode)) {
    for (const turn of [1.15, -1.15, 2.2, -2.2]) {
      const c = Math.cos(turn), sn = Math.sin(turn);
      const rx = ux * c - uy * sn, ry = ux * sn + uy * c;
      if (canStand(state, p.x + rx * 26, p.y + ry * 26, p.mode)) { ux = rx; uy = ry; break; }
    }
  }
  step(state, { x: ux, y: uy, run: true }, dt);
}

export function solveGame(seed = 7, maxSeconds = 2400) {
  const state = createGame(seed);
  const dt = 1 / 30;
  let steps = 0;
  while (!state.won && steps < maxSeconds / dt) { autopilotStep(state, dt); steps++; }
  return { state, seconds: steps * dt, steps };
}

export { clamp };
