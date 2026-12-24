// Lanternmere Vale rendering: hand-drawn Canvas 2D. A pre-rendered terrain
// painting (biomes, roads, bridge, shore) under live dressing — trees,
// houses, landmarks, lanterns, weather, day and night, HUD and full map.

import { WORLD_W, WORLD_H, PLACES, ROADS, HOUSES, biomeAt, isWater, waterDepth, hashNoise, placeById } from './world.js';
import { QUESTS, NPCS, npcById, questProgressText } from './quests.js';
import { CART_STANDS, BOAT_DOCKS, interactPrompt, gradeFor } from './engine.js';

const BIOME_COLORS = {
  meadow: ['#7fb95c', '#8fc46a', '#74ad54'],
  forest: ['#4e8a4c', '#579653', '#457d44'],
  highland: ['#9aa860', '#a8b46c', '#8f9c56'],
  snow: ['#eef3f6', '#e4edf2', '#f6fafc'],
  desert: ['#e8c078', '#efca86', '#dfb56c'],
  beach: ['#eed9a4', '#f4e2ae', '#e6cf94'],
};
let terrainCanvas = null;
let miniCanvas = null;

function buildTerrain() {
  const scale = 0.5;
  terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = WORLD_W * scale; terrainCanvas.height = WORLD_H * scale;
  const c = terrainCanvas.getContext('2d');
  const tile = 8;
  for (let y = 0; y < WORLD_H; y += tile) for (let x = 0; x < WORLD_W; x += tile) {
    const cx = x + tile / 2, cy = y + tile / 2;
    if (isWater(cx, cy)) {
      const d = waterDepth(cx, cy);
      c.fillStyle = d > 0.62 ? '#1d5f8a' : d > 0.3 ? '#2a7aa8' : '#4aa3c4';
    } else {
      const palette = BIOME_COLORS[biomeAt(cx, cy)] || BIOME_COLORS.meadow;
      c.fillStyle = palette[Math.floor(hashNoise(x / 90, y / 90, 5) * palette.length) % palette.length];
    }
    c.fillRect(x * scale, y * scale, tile * scale + 1, tile * scale + 1);
  }
  // Shore foam where water meets land.
  c.fillStyle = 'rgba(255,252,235,0.55)';
  for (let y = 0; y < WORLD_H; y += 12) for (let x = 0; x < WORLD_W; x += 12) {
    if (!isWater(x, y) && (isWater(x + 14, y) || isWater(x, y + 14))) {
      c.beginPath(); c.arc(x * scale, y * scale, 3.4, 0, 7); c.fill();
    }
  }
  // The road network: packed earth with pale wheel ruts.
  for (const pass of [[44, '#c9a86a'], [34, '#dcbd82'], [26, '#e8cd97']]) {
    c.strokeStyle = pass[1]; c.lineWidth = pass[0] * scale;
    c.lineJoin = 'round'; c.lineCap = 'round';
    for (const road of ROADS) {
      c.beginPath();
      road.forEach(([x, y], i) => i ? c.lineTo(x * scale, y * scale) : c.moveTo(x * scale, y * scale));
      c.stroke();
    }
  }
  // Tollbridge: plank deck over the river channel.
  c.fillStyle = '#8a6238';
  c.fillRect(1235 * scale, 782 * scale, 235 * scale, 76 * scale);
  c.strokeStyle = '#6e4c28'; c.lineWidth = 2;
  for (let x = 1245; x < 1470; x += 22) {
    c.beginPath(); c.moveTo(x * scale, 782 * scale); c.lineTo(x * scale, 858 * scale); c.stroke();
  }
  c.fillStyle = '#a87c48';
  c.fillRect(1235 * scale, 778 * scale, 235 * scale, 8 * scale);
  c.fillRect(1235 * scale, 854 * scale, 235 * scale, 8 * scale);
  miniCanvas = terrainCanvas;
}

export function cameraFor(state, w, h) {
  const zoom = w / 1180;
  const vw = w / zoom, vh = h / zoom;
  const cx = Math.max(vw / 2, Math.min(WORLD_W - vw / 2, state.player.x));
  const cy = Math.max(vh / 2, Math.min(WORLD_H - vh / 2, state.player.y));
  return { zoom, x: cx - vw / 2, y: cy - vh / 2, vw, vh };
}
const sx = (cam, x) => (x - cam.x) * cam.zoom;
const sy = (cam, y) => (y - cam.y) * cam.zoom;

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function panel(c, x, y, w, h, alpha = 0.82) {
  c.fillStyle = `rgba(24,26,38,${alpha})`;
  roundRect(c, x, y, w, h, 14); c.fill();
  c.strokeStyle = 'rgba(242,193,78,0.75)'; c.lineWidth = 2; c.stroke();
}
function text(c, str, x, y, size, color = '#fff7e0', align = 'left', weight = '700') {
  c.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  c.textAlign = align; c.textBaseline = 'middle';
  c.fillStyle = 'rgba(20,18,30,0.65)';
  c.fillText(str, x + 2, y + 2);
  c.fillStyle = color; c.fillText(str, x, y);
}

// --- world dressing -------------------------------------------------------
function drawTree(c, d, cam, t) {
  const x = sx(cam, d.x), y = sy(cam, d.y), s = d.s * cam.zoom;
  c.fillStyle = 'rgba(30,50,30,0.25)';
  c.beginPath(); c.ellipse(x + 6 * s, y + 4 * s, 20 * s, 7 * s, 0, 0, 7); c.fill();
  if (d.kind === 'pine' || d.kind === 'snowpine') {
    c.fillStyle = '#6e4c28'; c.fillRect(x - 3 * s, y - 14 * s, 6 * s, 16 * s);
    const greens = d.kind === 'snowpine' ? ['#3d6b57', '#4a7d66', '#dcebf2'] : ['#2e6b3e', '#37804a', '#439558'];
    for (let i = 0; i < 3; i++) {
      const wdt = (34 - i * 8) * s, top = y - (58 - i * 16) * s;
      c.fillStyle = greens[i];
      c.beginPath(); c.moveTo(x - wdt / 2, top + 30 * s); c.lineTo(x, top); c.lineTo(x + wdt / 2, top + 30 * s); c.closePath(); c.fill();
    }
  } else if (d.kind === 'roundtree' || d.kind === 'palm') {
    c.strokeStyle = '#7a5636'; c.lineWidth = 6 * s;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 4 * s, y - 22 * s, x + 2 * s, y - 34 * s); c.stroke();
    const sway = Math.sin(t * 1.3 + d.v * 9) * 2 * s;
    const blobs = d.kind === 'palm' ? ['#3f9e5f'] : ['#4c9448', '#5da653', '#6fb95e'];
    blobs.forEach((col, i) => {
      c.fillStyle = col;
      c.beginPath(); c.arc(x + sway + (i - 1) * 13 * s, y - (44 + (i % 2) * 9) * s, (19 - i * 2) * s, 0, 7); c.fill();
    });
    if (d.v > 0.72 && d.kind === 'roundtree') { // fruit dots
      c.fillStyle = '#e86a4a';
      for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(x + Math.sin(i * 2.4 + d.v * 8) * 16 * s, y - (38 + (i % 3) * 8) * s, 3 * s, 0, 7); c.fill(); }
    }
  } else if (d.kind === 'cactus') {
    c.fillStyle = '#3f8a5a';
    roundRect(c, x - 6 * s, y - 44 * s, 12 * s, 46 * s, 6 * s); c.fill();
    roundRect(c, x - 18 * s, y - 32 * s, 9 * s, 20 * s, 4 * s); c.fill();
    roundRect(c, x + 9 * s, y - 38 * s, 9 * s, 24 * s, 4 * s); c.fill();
    c.fillStyle = '#f2c14e'; c.beginPath(); c.arc(x, y - 47 * s, 4 * s, 0, 7); c.fill();
  } else if (d.kind === 'rock') {
    c.fillStyle = '#8d9299';
    c.beginPath(); c.moveTo(x - 16 * s, y); c.lineTo(x - 8 * s, y - 16 * s); c.lineTo(x + 6 * s, y - 20 * s);
    c.lineTo(x + 16 * s, y); c.closePath(); c.fill();
    c.fillStyle = '#a7adb4';
    c.beginPath(); c.moveTo(x - 8 * s, y - 16 * s); c.lineTo(x + 6 * s, y - 20 * s); c.lineTo(x + 8 * s, y - 6 * s); c.lineTo(x - 4 * s, y - 4 * s); c.closePath(); c.fill();
  } else if (d.kind === 'flowers') {
    const cols = ['#f28bb4', '#f2c14e', '#ffffff', '#b48ce8'];
    for (let i = 0; i < 7; i++) {
      c.fillStyle = cols[(i + Math.floor(d.v * 4)) % 4];
      c.beginPath(); c.arc(x + Math.sin(i * 2.7 + d.v * 6) * 15 * s, y + Math.cos(i * 3.1) * 7 * s, 3.2 * s, 0, 7); c.fill();
    }
  } else if (d.kind === 'bush' || d.kind === 'fern' || d.kind === 'drybush') {
    c.fillStyle = d.kind === 'drybush' ? '#b59a58' : '#3f7d44';
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(x + (i - 1) * 10 * s, y - 7 * s, 11 * s, 0, 7); c.fill(); }
  } else if (d.kind === 'shell') {
    c.fillStyle = '#f6d9c8'; c.beginPath(); c.arc(x, y, 5 * s, Math.PI, 0); c.fill();
  } else { // grass tuft
    c.strokeStyle = 'rgba(60,120,55,0.8)'; c.lineWidth = 2 * s;
    for (let i = -2; i <= 2; i++) {
      c.beginPath(); c.moveTo(x + i * 4 * s, y);
      c.quadraticCurveTo(x + i * 5 * s, y - 9 * s, x + i * 7 * s, y - 14 * s); c.stroke();
    }
  }
}

function drawHouse(c, house, cam, night) {
  const x = sx(cam, house.x), y = sy(cam, house.y), z = cam.zoom;
  const w = house.w * z, h = house.h * z;
  c.fillStyle = 'rgba(30,40,30,0.28)';
  c.beginPath(); c.ellipse(x + 8 * z, y + h / 2, w * 0.58, 10 * z, 0, 0, 7); c.fill();
  c.fillStyle = house.wall; c.fillRect(x - w / 2, y - h / 2, w, h);
  c.strokeStyle = 'rgba(110,76,40,0.5)'; c.lineWidth = 2 * z; c.strokeRect(x - w / 2, y - h / 2, w, h);
  c.fillStyle = house.roof; // pitched roof
  c.beginPath(); c.moveTo(x - w / 2 - 8 * z, y - h / 2); c.lineTo(x, y - h / 2 - 34 * z);
  c.lineTo(x + w / 2 + 8 * z, y - h / 2); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.18)';
  c.beginPath(); c.moveTo(x, y - h / 2 - 34 * z); c.lineTo(x + w / 2 + 8 * z, y - h / 2); c.lineTo(x, y - h / 2); c.closePath(); c.fill();
  c.fillStyle = '#6e4c28'; c.fillRect(x - 9 * z, y + 2 * z, 18 * z, h / 2 - 2 * z); // door
  c.fillStyle = night ? '#ffd873' : '#bfe0ea';
  c.fillRect(x - w / 2 + 10 * z, y - 6 * z, 15 * z, 15 * z);
  c.fillRect(x + w / 2 - 25 * z, y - 6 * z, 15 * z, 15 * z);
  c.fillStyle = '#9a8f85'; c.fillRect(x + w / 4, y - h / 2 - 30 * z, 11 * z, 20 * z); // chimney
}

function drawLandmark(c, place, cam, t, night) {
  const x = sx(cam, place.x), y = sy(cam, place.y), z = cam.zoom;
  if (x < -260 || y < -300 || x > 1560 || y > 1100) return;
  if (place.kind === 'windmill') {
    c.fillStyle = '#e8dcc0';
    c.beginPath(); c.moveTo(x - 30 * z, y + 46 * z); c.lineTo(x - 17 * z, y - 62 * z);
    c.lineTo(x + 17 * z, y - 62 * z); c.lineTo(x + 30 * z, y + 46 * z); c.closePath(); c.fill();
    c.fillStyle = '#b5502f';
    c.beginPath(); c.moveTo(x - 24 * z, y - 60 * z); c.lineTo(x, y - 92 * z); c.lineTo(x + 24 * z, y - 60 * z); c.closePath(); c.fill();
    c.save(); c.translate(x, y - 52 * z); c.rotate(t * 0.55);
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      c.fillStyle = '#f6efdc'; c.fillRect(-4 * z, -86 * z, 20 * z, 82 * z);
      c.strokeStyle = '#8a6238'; c.lineWidth = 2 * z; c.strokeRect(-4 * z, -86 * z, 20 * z, 82 * z);
    }
    c.restore();
    c.fillStyle = '#6e4c28'; c.beginPath(); c.arc(x, y - 52 * z, 7 * z, 0, 7); c.fill();
    c.fillStyle = night ? '#ffd873' : '#7a4a2b'; c.fillRect(x - 8 * z, y + 14 * z, 16 * z, 32 * z);
  } else if (place.kind === 'lighthouse') {
    if (night > 0.25) { // rotating beam
      const a = t * 0.5;
      const grad = c.createLinearGradient(x, y - 108 * z, x + Math.cos(a) * 420 * z, y - 108 * z + Math.sin(a) * 120 * z);
      grad.addColorStop(0, `rgba(255,230,150,${0.5 * night})`); grad.addColorStop(1, 'rgba(255,230,150,0)');
      c.fillStyle = grad;
      c.beginPath(); c.moveTo(x, y - 108 * z);
      c.lineTo(x + Math.cos(a - 0.09) * 430 * z, y - 108 * z + Math.sin(a - 0.09) * 130 * z);
      c.lineTo(x + Math.cos(a + 0.09) * 430 * z, y - 108 * z + Math.sin(a + 0.09) * 130 * z);
      c.closePath(); c.fill();
    }
    for (let i = 0; i < 5; i++) {
      c.fillStyle = i % 2 ? '#f6efdc' : '#c4452f';
      const wdt = (44 - i * 4) * z;
      c.fillRect(x - wdt / 2, y + 40 * z - (i + 1) * 30 * z, wdt, 30 * z);
    }
    c.fillStyle = '#33384a'; c.fillRect(x - 15 * z, y - 128 * z, 30 * z, 22 * z);
    c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(x, y - 117 * z, 9 * z, 0, 7); c.fill();
    c.fillStyle = '#c4452f';
    c.beginPath(); c.moveTo(x - 20 * z, y - 128 * z); c.lineTo(x, y - 152 * z); c.lineTo(x + 20 * z, y - 128 * z); c.closePath(); c.fill();
  } else if (place.kind === 'observatory') {
    c.fillStyle = '#d9c9a8'; c.fillRect(x - 52 * z, y - 34 * z, 104 * z, 74 * z);
    c.fillStyle = '#4a5a7a';
    c.beginPath(); c.arc(x, y - 34 * z, 54 * z, Math.PI, 0); c.fill();
    c.fillStyle = '#5d7196'; c.fillRect(x - 7 * z, y - 92 * z, 14 * z, 34 * z); // dome slit
    c.save(); c.translate(x + 6 * z, y - 78 * z); c.rotate(-0.7);
    c.fillStyle = '#c9a86a'; c.fillRect(0, -7 * z, 74 * z, 14 * z);
    c.fillStyle = '#8a6238'; c.fillRect(62 * z, -10 * z, 14 * z, 20 * z);
    c.restore();
    c.fillStyle = night ? '#ffd873' : '#6e4c28'; c.fillRect(x - 10 * z, y + 6 * z, 20 * z, 34 * z);
    c.fillStyle = '#f2c14e';
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(x - 38 * z + i * 25 * z, y - 14 * z, 4 * z, 0, 7); c.fill(); }
  } else if (place.kind === 'shrine') {
    c.fillStyle = '#c4452f';
    c.fillRect(x - 52 * z, y - 86 * z, 12 * z, 118 * z);
    c.fillRect(x + 40 * z, y - 86 * z, 12 * z, 118 * z);
    c.beginPath(); c.moveTo(x - 72 * z, y - 86 * z); c.quadraticCurveTo(x, y - 108 * z, x + 72 * z, y - 86 * z);
    c.lineTo(x + 72 * z, y - 72 * z); c.quadraticCurveTo(x, y - 92 * z, x - 72 * z, y - 72 * z); c.closePath(); c.fill();
    c.strokeStyle = '#6e4c28'; c.lineWidth = 4 * z;
    c.beginPath(); c.moveTo(x, y - 84 * z); c.lineTo(x, y - 58 * z); c.stroke();
    c.fillStyle = '#c9a86a'; // the great bell
    c.beginPath(); c.moveTo(x - 24 * z, y - 12 * z); c.quadraticCurveTo(x - 26 * z, y - 52 * z, x, y - 58 * z);
    c.quadraticCurveTo(x + 26 * z, y - 52 * z, x + 24 * z, y - 12 * z); c.closePath(); c.fill();
    c.fillStyle = '#a87c48'; c.fillRect(x - 27 * z, y - 14 * z, 54 * z, 7 * z);
    c.fillStyle = '#eef3f6'; c.beginPath(); c.ellipse(x, y + 36 * z, 70 * z, 12 * z, 0, 0, 7); c.fill();
  } else if (place.kind === 'stones') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const gx = x + Math.cos(a) * 74 * z, gy = y + Math.sin(a) * 40 * z;
      const hgt = (46 + (i % 3) * 12) * z;
      c.fillStyle = i % 2 ? '#7d848c' : '#929aa2';
      c.beginPath(); c.moveTo(gx - 13 * z, gy + 8 * z); c.lineTo(gx - 9 * z, gy - hgt);
      c.lineTo(gx + 10 * z, gy - hgt + 6 * z); c.lineTo(gx + 13 * z, gy + 8 * z); c.closePath(); c.fill();
      c.fillStyle = 'rgba(90,140,80,0.7)'; c.fillRect(gx - 9 * z, gy - hgt * 0.4, 6 * z, hgt * 0.4);
    }
  } else if (place.kind === 'waterfall') {
    c.fillStyle = '#7d848c';
    c.beginPath(); c.moveTo(x - 90 * z, y + 90 * z); c.lineTo(x - 55 * z, y - 70 * z);
    c.lineTo(x + 55 * z, y - 70 * z); c.lineTo(x + 90 * z, y + 90 * z); c.closePath(); c.fill();
    const grad = c.createLinearGradient(0, y - 70 * z, 0, y + 95 * z);
    grad.addColorStop(0, '#cfeef8'); grad.addColorStop(1, '#5fb2d4');
    c.fillStyle = grad; c.fillRect(x - 24 * z, y - 68 * z, 48 * z, 160 * z);
    c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 3 * z;
    for (let i = 0; i < 5; i++) {
      const fx = x - 18 * z + i * 9 * z, off = ((t * 130 + i * 37) % 150) * z;
      c.beginPath(); c.moveTo(fx, y - 60 * z + off); c.lineTo(fx, y - 34 * z + off); c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(x - 34 * z + i * 14 * z, y + 96 * z + Math.sin(t * 3 + i) * 3 * z, 10 * z, 0, 7); c.fill(); }
  } else if (place.kind === 'peaks') {
    [[-150, 30, 190], [0, -10, 250], [150, 40, 180]].forEach(([ox, oy, hgt]) => {
      c.fillStyle = '#8d9aa8';
      c.beginPath(); c.moveTo(x + (ox - 130) * z, y + 90 * z); c.lineTo(x + ox * z, y + (oy - hgt) * z);
      c.lineTo(x + (ox + 130) * z, y + 90 * z); c.closePath(); c.fill();
      c.fillStyle = '#f4f9fc';
      c.beginPath(); c.moveTo(x + (ox - 42) * z, y + (oy - hgt + 66) * z); c.lineTo(x + ox * z, y + (oy - hgt) * z);
      c.lineTo(x + (ox + 42) * z, y + (oy - hgt + 66) * z);
      c.lineTo(x + (ox + 14) * z, y + (oy - hgt + 48) * z); c.lineTo(x + (ox - 12) * z, y + (oy - hgt + 58) * z);
      c.closePath(); c.fill();
    });
  } else if (place.kind === 'market') {
    const cols = ['#c4452f', '#2e7d6b', '#f2c14e', '#7a4a8c'];
    for (let i = 0; i < 4; i++) {
      const mx = x - 120 * z + i * 78 * z, my = y + 66 * z;
      c.fillStyle = '#8a6238'; c.fillRect(mx - 30 * z, my, 60 * z, 26 * z);
      for (let sIdx = 0; sIdx < 4; sIdx++) {
        c.fillStyle = sIdx % 2 ? '#f6efdc' : cols[i];
        c.beginPath(); c.moveTo(mx - 36 * z + sIdx * 18 * z, my - 4 * z);
        c.lineTo(mx - 18 * z + sIdx * 18 * z, my - 34 * z); c.lineTo(mx + sIdx * 18 * z, my - 4 * z); c.closePath(); c.fill();
      }
      c.fillStyle = '#e86a4a';
      for (let j = 0; j < 4; j++) { c.beginPath(); c.arc(mx - 18 * z + j * 12 * z, my + 8 * z, 5 * z, 0, 7); c.fill(); }
    }
  }
}

// --- people and vehicles --------------------------------------------------
function drawPerson(c, x, y, z, opts) {
  const bob = opts.moving ? Math.abs(Math.sin(opts.phase)) * 4 * z : Math.sin(opts.phase * 0.4) * 1.2 * z;
  const legSwing = opts.moving ? Math.sin(opts.phase) * 10 * z : 0;
  c.fillStyle = 'rgba(25,35,25,0.3)';
  c.beginPath(); c.ellipse(x, y + 3 * z, 15 * z, 5 * z, 0, 0, 7); c.fill();
  c.strokeStyle = '#4a3b2e'; c.lineWidth = 6 * z; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, y - 20 * z - bob); c.lineTo(x - 6 * z + legSwing, y); c.stroke();
  c.beginPath(); c.moveTo(x, y - 20 * z - bob); c.lineTo(x + 6 * z - legSwing, y); c.stroke();
  c.fillStyle = opts.cloak; // cloak body
  c.beginPath(); c.moveTo(x - 13 * z, y - 16 * z - bob);
  c.quadraticCurveTo(x - 15 * z, y - 46 * z - bob, x, y - 50 * z - bob);
  c.quadraticCurveTo(x + 15 * z, y - 46 * z - bob, x + 13 * z, y - 16 * z - bob);
  c.quadraticCurveTo(x, y - 10 * z - bob, x - 13 * z, y - 16 * z - bob); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(x - 13 * z, y - 30 * z - bob, 26 * z, 5 * z); // sash
  c.strokeStyle = opts.cloak; c.lineWidth = 6 * z;
  const armSwing = opts.moving ? Math.sin(opts.phase) * 8 * z : 0;
  c.beginPath(); c.moveTo(x - 10 * z, y - 42 * z - bob); c.lineTo(x - 16 * z - armSwing, y - 24 * z - bob); c.stroke();
  c.beginPath(); c.moveTo(x + 10 * z, y - 42 * z - bob); c.lineTo(x + 16 * z + armSwing, y - 24 * z - bob); c.stroke();
  c.fillStyle = '#f2c49b'; c.beginPath(); c.arc(x, y - 58 * z - bob, 11 * z, 0, 7); c.fill(); // head
  c.fillStyle = '#3a2c22';
  c.beginPath(); c.arc(x - 4 * z, y - 59 * z - bob, 1.7 * z, 0, 7); c.fill();
  c.beginPath(); c.arc(x + 4 * z, y - 59 * z - bob, 1.7 * z, 0, 7); c.fill();
  c.strokeStyle = '#3a2c22'; c.lineWidth = 1.6 * z;
  c.beginPath(); c.arc(x, y - 54 * z - bob, 4 * z, 0.25, Math.PI - 0.25); c.stroke();
  c.fillStyle = opts.hat; // wide-brim hat
  c.beginPath(); c.ellipse(x, y - 66 * z - bob, 17 * z, 5 * z, 0, 0, 7); c.fill();
  c.beginPath(); c.arc(x, y - 66 * z - bob, 10 * z, Math.PI, 0); c.fill();
  if (opts.lantern) { // courier lantern in hand, always glowing
    const lx = x + 20 * z, ly = y - 22 * z - bob;
    const glow = c.createRadialGradient(lx, ly, 2, lx, ly, 44 * z);
    glow.addColorStop(0, 'rgba(255,214,110,0.85)'); glow.addColorStop(1, 'rgba(255,214,110,0)');
    c.fillStyle = glow; c.beginPath(); c.arc(lx, ly, 44 * z, 0, 7); c.fill();
    c.fillStyle = '#8a6238'; c.fillRect(lx - 6 * z, ly - 9 * z, 12 * z, 18 * z);
    c.fillStyle = '#ffe9a0'; c.fillRect(lx - 4 * z, ly - 6 * z, 8 * z, 12 * z);
  }
  if (opts.satchel) {
    c.fillStyle = '#a87c48'; c.fillRect(x - 20 * z, y - 34 * z - bob, 13 * z, 16 * z);
    c.fillStyle = '#f6efdc'; c.fillRect(x - 18 * z, y - 38 * z - bob, 9 * z, 7 * z);
  }
}

function drawCart(c, x, y, z, angle, t, occupied) {
  c.save(); c.translate(x, y); c.rotate(angle);
  c.fillStyle = 'rgba(25,35,25,0.3)';
  c.beginPath(); c.ellipse(0, 16 * z, 46 * z, 12 * z, 0, 0, 7); c.fill();
  for (const wy of [-24, 24]) { // big spoked wheels
    c.save(); c.translate(-8 * z, wy * z); c.rotate(t * 2.2);
    c.strokeStyle = '#6e4c28'; c.lineWidth = 5 * z;
    c.beginPath(); c.arc(0, 0, 17 * z, 0, 7); c.stroke();
    c.lineWidth = 3 * z;
    for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 4); c.beginPath(); c.moveTo(-16 * z, 0); c.lineTo(16 * z, 0); c.stroke(); }
    c.restore();
  }
  c.fillStyle = '#a87c48'; roundRect(c, -42 * z, -24 * z, 84 * z, 48 * z, 8 * z); c.fill();
  c.strokeStyle = '#7a5636'; c.lineWidth = 3 * z; c.stroke();
  c.fillStyle = '#c4452f'; c.fillRect(-42 * z, -24 * z, 84 * z, 10 * z); // painted trim
  c.fillStyle = '#f2c14e';
  for (let i = 0; i < 5; i++) { c.beginPath(); c.arc((-32 + i * 16) * z, -19 * z, 3 * z, 0, 7); c.fill(); }
  c.strokeStyle = '#6e4c28'; c.lineWidth = 5 * z; // mast
  c.beginPath(); c.moveTo(6 * z, 0); c.lineTo(6 * z, -86 * z); c.stroke();
  const billow = Math.sin(t * 2.4) * 7 * z;
  c.fillStyle = '#f6efdc'; // striped sail
  c.beginPath(); c.moveTo(8 * z, -84 * z);
  c.quadraticCurveTo((52 + billow / z) * z, -52 * z, 10 * z, -16 * z); c.closePath(); c.fill();
  c.fillStyle = '#2e7d6b';
  c.beginPath(); c.moveTo(8 * z, -84 * z);
  c.quadraticCurveTo((34 + billow / z) * z, -58 * z, 9 * z, -40 * z);
  c.quadraticCurveTo((26 + billow / z) * z, -52 * z, 8 * z, -66 * z); c.closePath(); c.fill();
  c.fillStyle = '#c4452f'; // pennant
  c.beginPath(); c.moveTo(6 * z, -86 * z); c.lineTo(30 * z, -80 * z + billow * 0.4); c.lineTo(6 * z, -74 * z); c.closePath(); c.fill();
  c.restore();
  if (occupied) drawPerson(c, x - 14 * z, y - 6 * z, z * 0.92,
    { cloak: '#2e7d6b', hat: '#f2c14e', phase: t * 2, moving: false, lantern: true });
}

function drawBoat(c, x, y, z, angle, t, occupied) {
  c.save(); c.translate(x, y); c.rotate(angle);
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 3 * z; // wake
  for (let i = 0; i < 3; i++) {
    c.beginPath(); c.arc((-46 - i * 22) * z, 0, (12 + i * 8) * z, -0.7, 0.7); c.stroke();
  }
  c.fillStyle = '#8a5a34'; // hull
  c.beginPath(); c.moveTo(-48 * z, -17 * z); c.quadraticCurveTo(20 * z, -24 * z, 54 * z, 0);
  c.quadraticCurveTo(20 * z, 24 * z, -48 * z, 17 * z);
  c.quadraticCurveTo(-58 * z, 0, -48 * z, -17 * z); c.fill();
  c.fillStyle = '#b57e4a';
  c.beginPath(); c.moveTo(-42 * z, -12 * z); c.quadraticCurveTo(18 * z, -18 * z, 46 * z, 0);
  c.quadraticCurveTo(18 * z, 18 * z, -42 * z, 12 * z); c.quadraticCurveTo(-50 * z, 0, -42 * z, -12 * z); c.fill();
  c.strokeStyle = '#6e4c28'; c.lineWidth = 5 * z;
  c.beginPath(); c.moveTo(2 * z, 0); c.lineTo(2 * z, -78 * z); c.stroke();
  const billow = Math.sin(t * 2 + 1) * 6 * z;
  c.fillStyle = '#f6efdc';
  c.beginPath(); c.moveTo(4 * z, -76 * z);
  c.quadraticCurveTo((46 + billow / z) * z, -44 * z, 6 * z, -12 * z); c.closePath(); c.fill();
  c.fillStyle = '#c4452f';
  c.beginPath(); c.moveTo(4 * z, -76 * z);
  c.quadraticCurveTo((30 + billow / z) * z, -50 * z, 5 * z, -34 * z);
  c.quadraticCurveTo((22 + billow / z) * z, -46 * z, 4 * z, -58 * z); c.closePath(); c.fill();
  c.restore();
  if (occupied) drawPerson(c, x - 26 * z, y - 4 * z, z * 0.92,
    { cloak: '#2e7d6b', hat: '#f2c14e', phase: t * 2, moving: false, lantern: true });
}

// --- HUD ------------------------------------------------------------------
function nightAmount(dayT) {
  // 0 at noon, 1 in deep night; dayT 0.25 sunrise, 0.75 sunset.
  return Math.max(0, Math.min(1, (Math.abs(dayT - 0.5) - 0.16) / 0.18));
}
function drawMinimap(c, state, x, y, w, h) {
  panel(c, x - 6, y - 6, w + 12, h + 42, 0.78);
  text(c, 'LANTERNMERE VALE', x + w / 2, y + 9, 13, '#f2c14e', 'center');
  const my = y + 24;
  c.save(); roundRect(c, x, my, w, h, 8); c.clip();
  c.drawImage(miniCanvas, x, my, w, h);
  const mx = (wx) => x + (wx / WORLD_W) * w, mz = (wy) => my + (wy / WORLD_H) * h;
  c.fillStyle = '#fff7e0';
  for (const p of PLACES) { c.beginPath(); c.arc(mx(p.x), mz(p.y), 2.4, 0, 7); c.fill(); }
  const q = QUESTS[state.quest];
  if (q) { // route to the objective
    c.strokeStyle = '#ffd873'; c.lineWidth = 2.4; c.setLineDash([5, 4]);
    c.beginPath(); c.moveTo(mx(state.player.x), mz(state.player.y));
    c.lineTo(mx(q.target.x), mz(q.target.y)); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#ffd873';
    c.beginPath(); c.arc(mx(q.target.x), mz(q.target.y), 5, 0, 7); c.fill();
    c.fillStyle = '#8c3b3b'; text(c, '!', mx(q.target.x), mz(q.target.y), 11, '#8c3b3b', 'center');
  }
  c.fillStyle = '#ff5a4a'; c.strokeStyle = '#fff'; c.lineWidth = 2;
  c.beginPath(); c.arc(mx(state.player.x), mz(state.player.y), 5, 0, 7); c.fill(); c.stroke();
  c.restore();
  c.strokeStyle = 'rgba(242,193,78,0.6)'; c.lineWidth = 1.5;
  roundRect(c, x, my, w, h, 8); c.stroke();
}

export function drawHudLayer(c, state, w, h, ui) {
  const q = QUESTS[state.quest];
  panel(c, 18, 16, 430, q ? 120 : 76);
  text(c, q ? `ERRAND ${state.quest + 1}/7 — ${q.title}` : 'THE VALE IS LIT', 36, 42, 21, '#ffd873');
  if (q) {
    wrapText(c, questProgressText(state), 36, 70, 398, 17, '#fff7e0');
    text(c, `Reward ${q.reward} coins · ${q.place}`, 36, 116, 14, '#bfe0ea');
  } else text(c, 'Wander free, courier. The festival is yours.', 36, 70, 16);
  // purse / collections
  panel(c, w - 470, 16, 452, 52);
  const mins = Math.floor(state.time / 60), secs = Math.floor(state.time % 60);
  text(c, `Coins ${state.coins}`, w - 448, 42, 19, '#ffd873');
  text(c, `Shards ${state.shards}/24`, w - 330, 42, 19, '#bfe0ea');
  text(c, `Lanterns ${state.lanternsLit}`, w - 212, 42, 19, '#ffb46a');
  text(c, `${mins}:${String(secs).padStart(2, '0')}`, w - 92, 42, 19, '#fff7e0');
  drawMinimap(c, state, w - 262, 84, 244, 160);
  // controls strip
  panel(c, 18, h - 48, 640, 34, 0.62);
  text(c, 'WASD walk · Shift run · E talk / ride / sail · M map · H help · P pause', 32, h - 31, 15, '#e8e4da');
  const mode = state.player.mode;
  if (mode !== 'foot') {
    panel(c, w / 2 - 130, 16, 260, 40, 0.7);
    text(c, mode === 'cart' ? 'SAIL-CART — fast on roads' : 'BOAT — crossing the mere',
      w / 2, 36, 16, '#ffd873', 'center');
  }
  const prompt = interactPrompt(state);
  if (prompt && !state.dialogue) {
    panel(c, w / 2 - 150, h - 108, 300, 42, 0.85);
    text(c, prompt, w / 2, h - 87, 18, '#ffd873', 'center');
  }
  if (state.toast && state.time < state.toast.until) {
    panel(c, w / 2 - 260, 140, 520, 44, 0.88);
    text(c, state.toast.text, w / 2, 162, 18, '#fff7e0', 'center');
  }
  if (state.dialogue) {
    const npc = npcById(state.dialogue.npc);
    panel(c, w / 2 - 420, h - 196, 840, 128, 0.92);
    drawPerson(c, w / 2 - 356, h - 96, 1.05,
      { cloak: npc.cloak, hat: npc.hat, phase: ui.t * 2, moving: false });
    text(c, npc.name, w / 2 - 300, h - 166, 21, '#ffd873');
    wrapText(c, npc.lines[state.dialogue.line], w / 2 - 300, h - 132, 680, 19, '#fff7e0');
    text(c, 'E — continue', w / 2 + 396, h - 88, 15, '#bfe0ea', 'right');
  }
}
function wrapText(c, str, x, y, maxW, size, color) {
  c.font = `700 ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '', ly = y;
  for (const word of words) {
    if (c.measureText(`${line} ${word}`).width > maxW && line) {
      text(c, line, x, ly, size, color); line = word; ly += size + 5;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) text(c, line, x, ly, size, color);
  return ly;
}

// --- main scene -----------------------------------------------------------
export function drawWorld(c, state, w, h, ui) {
  if (!terrainCanvas) buildTerrain();
  const cam = cameraFor(state, w, h);
  const t = ui.t;
  const night = nightAmount(state.dayT);
  c.drawImage(terrainCanvas, cam.x * 0.5, cam.y * 0.5, cam.vw * 0.5, cam.vh * 0.5, 0, 0, w, h);
  // water sparkle
  c.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 70; i++) {
    const wx = cam.x + hashNoise(i, Math.floor(t * 0.7), 21) * cam.vw;
    const wy = cam.y + hashNoise(Math.floor(t * 0.7), i, 33) * cam.vh;
    if (isWater(wx, wy)) c.fillRect(sx(cam, wx), sy(cam, wy), 9, 2.4);
  }
  // objective beacon + suggested route dashes
  const q = QUESTS[state.quest];
  if (q && ui.screen === 'play') {
    c.strokeStyle = 'rgba(255,216,115,0.75)'; c.lineWidth = 3; c.setLineDash([10, 9]);
    c.lineDashOffset = -t * 26;
    c.beginPath(); c.moveTo(sx(cam, state.player.x), sy(cam, state.player.y));
    c.lineTo(sx(cam, q.target.x), sy(cam, q.target.y)); c.stroke(); c.setLineDash([]);
    const bx = sx(cam, q.target.x), by = sy(cam, q.target.y);
    const grad = c.createLinearGradient(0, by - 190, 0, by);
    grad.addColorStop(0, 'rgba(255,216,115,0)'); grad.addColorStop(1, 'rgba(255,216,115,0.55)');
    c.fillStyle = grad; c.fillRect(bx - 13, by - 190, 26, 190);
    c.fillStyle = '#ffd873';
    c.beginPath(); c.arc(bx, by - 196 + Math.sin(t * 3) * 5, 13, 0, 7); c.fill();
    text(c, '!', bx, by - 196 + Math.sin(t * 3) * 5, 18, '#8c3b3b', 'center');
  }
  // y-sorted dressing, houses, landmarks, people, vehicles
  const drawables = [];
  for (const d of state.world.decor) {
    if (d.x > cam.x - 70 && d.x < cam.x + cam.vw + 70 && d.y > cam.y - 90 && d.y < cam.y + cam.vh + 40) {
      drawables.push({ y: d.y, fn: () => drawTree(c, d, cam, t) });
    }
  }
  for (const house of HOUSES) drawables.push({ y: house.y + 30, fn: () => drawHouse(c, house, cam, night > 0.4) });
  for (const p of PLACES) {
    if (['town', 'forest', 'lake', 'desert', 'bridge'].includes(p.kind)) continue;
    drawables.push({ y: p.y + 44, fn: () => drawLandmark(c, p, cam, t, night) });
  }
  for (const stand of CART_STANDS) {
    drawables.push({ y: stand.y - 4, fn: () => {
      const x = sx(cam, stand.x), y = sy(cam, stand.y), z = cam.zoom;
      c.fillStyle = '#8a6238'; c.fillRect(x - 3 * z, y - 52 * z, 6 * z, 52 * z);
      c.fillStyle = '#f6efdc'; roundRect(c, x - 30 * z, y - 78 * z, 60 * z, 28 * z, 5 * z); c.fill();
      text(c, 'CART', x, y - 64 * z, 15 * z, '#8c3b3b', 'center');
    } });
  }
  state.world.lanterns.forEach((l, i) => {
    if (l.x < cam.x - 60 || l.x > cam.x + cam.vw + 60 || l.y < cam.y - 80 || l.y > cam.y + cam.vh + 40) return;
    drawables.push({ y: l.y, fn: () => {
      const x = sx(cam, l.x), y = sy(cam, l.y), z = cam.zoom;
      const lit = state.litLanterns.has(i) || night > 0.55;
      if (lit) {
        const glow = c.createRadialGradient(x, y - 34 * z, 2, x, y - 34 * z, 52 * z);
        glow.addColorStop(0, 'rgba(255,205,100,0.75)'); glow.addColorStop(1, 'rgba(255,205,100,0)');
        c.fillStyle = glow; c.beginPath(); c.arc(x, y - 34 * z, 52 * z, 0, 7); c.fill();
      }
      c.fillStyle = '#5a4632'; c.fillRect(x - 2.5 * z, y - 38 * z, 5 * z, 38 * z);
      c.fillStyle = lit ? '#ffd873' : '#cbbf9e';
      roundRect(c, x - 7 * z, y - 48 * z, 14 * z, 18 * z, 3 * z); c.fill();
      c.fillStyle = '#8c3b3b';
      c.beginPath(); c.moveTo(x - 10 * z, y - 48 * z); c.lineTo(x, y - 58 * z); c.lineTo(x + 10 * z, y - 48 * z); c.closePath(); c.fill();
    } });
  });
  for (const s of state.world.shards) {
    if (s.taken) continue;
    drawables.push({ y: s.y, fn: () => {
      const x = sx(cam, s.x), y = sy(cam, s.y) + Math.sin(t * 2.6 + s.x) * 4, z = cam.zoom;
      const glow = c.createRadialGradient(x, y, 1, x, y, 30 * z);
      glow.addColorStop(0, 'rgba(140,230,255,0.8)'); glow.addColorStop(1, 'rgba(140,230,255,0)');
      c.fillStyle = glow; c.beginPath(); c.arc(x, y, 30 * z, 0, 7); c.fill();
      c.fillStyle = '#aee9ff';
      c.beginPath(); c.moveTo(x, y - 15 * z); c.lineTo(x + 8 * z, y); c.lineTo(x, y + 15 * z); c.lineTo(x - 8 * z, y); c.closePath(); c.fill();
    } });
  }
  for (const b of state.world.berries) {
    if (b.taken) continue;
    drawables.push({ y: b.y, fn: () => {
      const x = sx(cam, b.x), y = sy(cam, b.y), z = cam.zoom;
      c.fillStyle = '#2e6b3e';
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(x + (i - 1) * 11 * z, y - 8 * z, 13 * z, 0, 7); c.fill(); }
      for (let i = 0; i < 6; i++) {
        c.fillStyle = '#ffb03a';
        c.beginPath(); c.arc(x + Math.sin(i * 2.2) * 14 * z, y - 10 * z + Math.cos(i * 3) * 7 * z, 4.4 * z, 0, 7); c.fill();
      }
    } });
  }
  const npcSpots = state.won
    ? NPCS.map((n, i) => ({ npc: n, x: 430 + (i % 4) * 62, y: 1218 + Math.floor(i / 4) * 46 }))
    : NPCS.map((n) => ({ npc: n, x: n.x, y: n.y }));
  for (const spot of npcSpots) {
    drawables.push({ y: spot.y, fn: () => {
      drawPerson(c, sx(cam, spot.x), sy(cam, spot.y), cam.zoom,
        { cloak: spot.npc.cloak, hat: spot.npc.hat, phase: t * 1.6 + spot.x, moving: false });
      text(c, spot.npc.name.split(' ')[0], sx(cam, spot.x), sy(cam, spot.y) - 88 * cam.zoom,
        14 * cam.zoom, '#fff7e0', 'center');
      if (q && q.giver === spot.npc.id && ui.screen === 'play') {
        c.fillStyle = '#ffd873';
        c.beginPath(); c.arc(sx(cam, spot.x) + 26 * cam.zoom, sy(cam, spot.y) - 92 * cam.zoom + Math.sin(t * 3.4) * 4, 11 * cam.zoom, 0, 7); c.fill();
        text(c, '!', sx(cam, spot.x) + 26 * cam.zoom, sy(cam, spot.y) - 92 * cam.zoom + Math.sin(t * 3.4) * 4, 16 * cam.zoom, '#8c3b3b', 'center');
      }
    } });
  }
  if (state.player.mode !== 'cart') {
    drawables.push({ y: state.cart.y, fn: () => drawCart(c, sx(cam, state.cart.x), sy(cam, state.cart.y), cam.zoom, state.cart.angle, t, false) });
  }
  if (state.player.mode !== 'boat') {
    drawables.push({ y: state.boat.y, fn: () => drawBoat(c, sx(cam, state.boat.x), sy(cam, state.boat.y), cam.zoom, state.boat.angle, t, false) });
  }
  drawables.push({ y: state.player.y + 2, fn: () => {
    const x = sx(cam, state.player.x), y = sy(cam, state.player.y);
    if (state.player.mode === 'cart') drawCart(c, x, y, cam.zoom, state.cart.angle, t, true);
    else if (state.player.mode === 'boat') drawBoat(c, x, y, cam.zoom, state.boat.angle, t, true);
    else drawPerson(c, x, y, cam.zoom, {
      cloak: '#2e7d6b', hat: '#f2c14e', phase: state.player.walkPhase,
      moving: Math.hypot(state.player.vx, state.player.vy) > 12, lantern: true, satchel: true,
    });
    text(c, 'Wren', x, y - 92 * cam.zoom, 15 * cam.zoom, '#ffd873', 'center');
  } });
  drawables.sort((a, b) => a.y - b.y).forEach((d) => d.fn());

  // drifting cloud shadows + birds
  c.fillStyle = 'rgba(40,60,80,0.13)';
  for (let i = 0; i < 5; i++) {
    const cxp = ((hashNoise(i, 4, 9) * (w + 500) + t * (14 + i * 4)) % (w + 500)) - 250;
    c.beginPath(); c.ellipse(cxp, hashNoise(4, i, 9) * h, 150, 44, 0, 0, 7); c.fill();
  }
  c.strokeStyle = 'rgba(40,44,60,0.75)'; c.lineWidth = 2.4;
  for (let i = 0; i < 4; i++) {
    const bx = ((t * 46 + i * 330) % (w + 160)) - 80;
    const by = 90 + i * 46 + Math.sin(t * 2 + i * 2) * 12;
    const flap = Math.sin(t * 9 + i * 3) * 6;
    c.beginPath(); c.moveTo(bx - 13, by + flap); c.quadraticCurveTo(bx, by - 6, bx + 2, by);
    c.quadraticCurveTo(bx + 8, by - 6, bx + 15, by + flap); c.stroke();
  }
  if (state.won) drawFestival(c, state, cam, t);
  // day / night wash and rain
  if (night > 0.02) {
    c.fillStyle = `rgba(18,24,58,${night * 0.52})`; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,240,0.9)';
    for (let i = 0; i < 90 * night; i++) {
      c.fillRect(hashNoise(i, 7, 3) * w, hashNoise(7, i, 3) * h * 0.6, 2.2, 2.2);
    }
  } else if (state.dayT > 0.62 && state.dayT < 0.82) {
    c.fillStyle = 'rgba(255,150,70,0.13)'; c.fillRect(0, 0, w, h); // dusk gold
  }
  if (state.weather === 'rain') {
    c.strokeStyle = 'rgba(190,220,245,0.55)'; c.lineWidth = 2;
    c.beginPath();
    for (let i = 0; i < 130; i++) {
      const rx = (hashNoise(i, 2, 8) * w + t * 260) % w;
      const ry = (hashNoise(2, i, 8) * h + t * 620) % h;
      c.moveTo(rx, ry); c.lineTo(rx - 6, ry + 18);
    }
    c.stroke();
  }
  const vig = c.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(10,12,24,0.34)');
  c.fillStyle = vig; c.fillRect(0, 0, w, h);
}

function drawFestival(c, state, cam, t) {
  // Lantern strings across Bramblewick plaza + fireworks.
  const anchors = [[430, 1060], [620, 1070], [445, 1200], [620, 1205], [520, 1015]];
  c.strokeStyle = 'rgba(60,44,30,0.8)'; c.lineWidth = 2;
  const cols = ['#ffd873', '#ff8a6a', '#8ce8c4', '#f28bb4', '#aee9ff'];
  for (let a = 0; a + 1 < anchors.length; a++) {
    const [x1, y1] = anchors[a], [x2, y2] = anchors[a + 1];
    c.beginPath(); c.moveTo(sx(cam, x1), sy(cam, y1));
    c.quadraticCurveTo(sx(cam, (x1 + x2) / 2), sy(cam, (y1 + y2) / 2) + 44 * cam.zoom, sx(cam, x2), sy(cam, y2));
    c.stroke();
    for (let i = 1; i < 9; i++) {
      const u = i / 9;
      const lx = sx(cam, x1 + (x2 - x1) * u);
      const ly = sy(cam, y1 + (y2 - y1) * u) + Math.sin(u * Math.PI) * 40 * cam.zoom + Math.sin(t * 2 + i) * 2;
      const glow = c.createRadialGradient(lx, ly, 1, lx, ly, 26 * cam.zoom);
      glow.addColorStop(0, 'rgba(255,214,110,0.9)'); glow.addColorStop(1, 'rgba(255,214,110,0)');
      c.fillStyle = glow; c.beginPath(); c.arc(lx, ly, 26 * cam.zoom, 0, 7); c.fill();
      c.fillStyle = cols[(i + a) % cols.length];
      c.beginPath(); c.ellipse(lx, ly, 8 * cam.zoom, 10 * cam.zoom, 0, 0, 7); c.fill();
    }
  }
  for (let f = 0; f < 3; f++) {
    const cycle = (t * 0.45 + f * 0.37) % 1;
    const fx = sx(cam, 380 + f * 170), fy = sy(cam, 900) - cycle * 130 * cam.zoom;
    c.globalAlpha = 1 - cycle;
    c.strokeStyle = cols[f % cols.length]; c.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      c.beginPath(); c.moveTo(fx + Math.cos(a) * cycle * 30 * cam.zoom, fy + Math.sin(a) * cycle * 30 * cam.zoom);
      c.lineTo(fx + Math.cos(a) * cycle * 62 * cam.zoom, fy + Math.sin(a) * cycle * 62 * cam.zoom); c.stroke();
    }
    c.globalAlpha = 1;
  }
}

// --- full map + screens ---------------------------------------------------
export function drawMapScreen(c, state, w, h, ui) {
  if (!terrainCanvas) buildTerrain();
  c.fillStyle = '#1c2030'; c.fillRect(0, 0, w, h);
  panel(c, 60, 44, w - 120, h - 88, 0.96);
  text(c, 'MAP OF LANTERNMERE VALE', w / 2, 84, 30, '#ffd873', 'center');
  const mx0 = 110, my0 = 116, mw = w - 220, mh = h - 250;
  c.save(); roundRect(c, mx0, my0, mw, mh, 12); c.clip();
  c.drawImage(miniCanvas, mx0, my0, mw, mh);
  const mx = (wx) => mx0 + (wx / WORLD_W) * mw, mz = (wy) => my0 + (wy / WORLD_H) * mh;
  c.strokeStyle = 'rgba(140,100,50,0.85)'; c.lineWidth = 3; c.lineJoin = 'round';
  for (const road of ROADS) {
    c.beginPath(); road.forEach(([x, y], i) => i ? c.lineTo(mx(x), mz(y)) : c.moveTo(mx(x), mz(y))); c.stroke();
  }
  const q = QUESTS[state.quest];
  if (q) {
    c.strokeStyle = '#ff5a4a'; c.lineWidth = 3.4; c.setLineDash([9, 7]); c.lineDashOffset = -ui.t * 30;
    c.beginPath(); c.moveTo(mx(state.player.x), mz(state.player.y));
    c.lineTo(mx(q.target.x), mz(q.target.y)); c.stroke(); c.setLineDash([]);
  }
  for (const stand of CART_STANDS) {
    c.fillStyle = '#8c3b3b'; c.fillRect(mx(stand.x) - 5, mz(stand.y) - 5, 10, 10);
  }
  for (const dock of BOAT_DOCKS) {
    c.fillStyle = '#2a7aa8'; c.beginPath(); c.arc(mx(dock.x), mz(dock.y), 6, 0, 7); c.fill();
  }
  for (const p of PLACES) {
    c.fillStyle = '#fff7e0'; c.strokeStyle = '#5a4632'; c.lineWidth = 1.6;
    c.beginPath(); c.arc(mx(p.x), mz(p.y), 5, 0, 7); c.fill(); c.stroke();
    if (p.x > 1950) text(c, p.name, mx(p.x) - 10, mz(p.y), 16, '#fff7e0', 'right');
    else text(c, p.name, mx(p.x) + 10, mz(p.y), 16, '#fff7e0');
  }
  if (q) {
    c.fillStyle = '#ffd873'; c.beginPath(); c.arc(mx(q.target.x), mz(q.target.y), 13, 0, 7); c.fill();
    text(c, '!', mx(q.target.x), mz(q.target.y), 18, '#8c3b3b', 'center');
  }
  c.fillStyle = '#ff5a4a'; c.strokeStyle = '#fff'; c.lineWidth = 2.6;
  c.beginPath(); c.arc(mx(state.player.x), mz(state.player.y), 8, 0, 7); c.fill(); c.stroke();
  text(c, 'YOU (Wren)', mx(state.player.x) - 14, mz(state.player.y) - 18, 16, '#ffd873', 'right');
  c.restore();
  text(c, 'Red squares: sail-cart stands · Blue dots: boat docks · Dashed line: your errand route',
    w / 2, h - 96, 17, '#bfe0ea', 'center');
  text(c, q ? `Errand: ${questProgressText(state)}` : 'All errands done — the vale is lit.',
    w / 2, h - 66, 18, '#fff7e0', 'center');
}

export function drawTitle(c, state, w, h, ui) {
  drawWorld(c, state, w, h, { ...ui, screen: 'title' });
  c.fillStyle = 'rgba(16,18,34,0.42)'; c.fillRect(0, 0, w, h);
  panel(c, w / 2 - 430, 92, 860, 470, 0.9);
  text(c, 'LANTERNMERE VALE', w / 2, 158, 56, '#ffd873', 'center');
  text(c, 'An open-world courier errand across one small, lamplit country', w / 2, 204, 20, '#bfe0ea', 'center');
  const lines = [
    'You are Wren, lantern-courier of Bramblewick. Tonight is the',
    'Festival of Nine Lanterns — and the vale has gone dark.',
    'Walk the pinewood, ride the sail-cart roads, sail Lake',
    'Mirrowmere, cross the Amber Dunes and ring the snow bell:',
    'seven errands, seven biomes, one whole world to cross.',
  ];
  lines.forEach((line, i) => text(c, line, w / 2, 256 + i * 30, 20, '#fff7e0', 'center'));
  const pulse = 1 + Math.sin(ui.t * 3) * 0.03;
  c.save(); c.translate(w / 2, 452); c.scale(pulse, pulse);
  c.fillStyle = '#c4452f'; roundRect(c, -190, -30, 380, 60, 16); c.fill();
  c.strokeStyle = '#ffd873'; c.lineWidth = 3; c.stroke();
  text(c, 'BEGIN THE ERRANDS', 0, 0, 25, '#fff7e0', 'center');
  c.restore();
  text(c, 'WASD / arrows walk · Shift run · E talk, ride, sail · M map · H help', w / 2, 516, 17, '#e8e4da', 'center');
  if (ui.best) text(c, `Best festival: ${ui.best}`, w / 2, 546, 16, '#ffd873', 'center');
}

export function drawHelp(c, state, w, h, ui) {
  drawWorld(c, state, w, h, ui);
  c.fillStyle = 'rgba(16,18,34,0.55)'; c.fillRect(0, 0, w, h);
  panel(c, w / 2 - 420, 70, 840, 560, 0.95);
  text(c, 'HOW TO CROSS THE VALE', w / 2, 118, 34, '#ffd873', 'center');
  const rows = [
    ['Walk / run', 'WASD or arrow keys · hold Shift to run · click to walk there'],
    ['Talk & ride', 'E talks to people, boards the sail-cart or boat, steps off again'],
    ['Sail-cart', 'Fast on the pale roads, slow on sand, snow and forest floor'],
    ['Boat', 'Sails lake, river and sea; step ashore with E near a bank'],
    ['Errands', 'Follow the golden beacon and dashed route; M opens the map'],
    ['Lanterns', 'Pass a road lantern to light it — the vale remembers'],
    ['Collect', '24 glowshards and sunberries hide off the roads'],
    ['Day & weather', 'Dusk gilds the lake, night needs your lantern, rain speeds boats'],
    ['Goal', 'Finish all 7 errands before the festival; grade S awaits the swift'],
  ];
  rows.forEach(([k, v], i) => {
    text(c, k, w / 2 - 380, 172 + i * 44, 19, '#ffd873');
    text(c, v, w / 2 - 180, 172 + i * 44, 18, '#fff7e0');
  });
  text(c, 'Press H or Esc to return', w / 2, 596, 18, '#bfe0ea', 'center');
}

export function drawPause(c, state, w, h, ui) {
  drawWorld(c, state, w, h, ui);
  c.fillStyle = 'rgba(16,18,34,0.55)'; c.fillRect(0, 0, w, h);
  panel(c, w / 2 - 260, h / 2 - 150, 520, 300, 0.95);
  text(c, 'PAUSED', w / 2, h / 2 - 96, 40, '#ffd873', 'center');
  text(c, 'The lanterns wait with you, Wren.', w / 2, h / 2 - 44, 19, '#fff7e0', 'center');
  text(c, 'P / Esc — resume      M — map', w / 2, h / 2 + 16, 19, '#bfe0ea', 'center');
  text(c, 'H — help      R — restart the day', w / 2, h / 2 + 56, 19, '#bfe0ea', 'center');
  text(c, ui.muted ? 'Sound off (N to unmute)' : 'Sound on (N to mute)', w / 2, h / 2 + 104, 17, '#e8e4da', 'center');
}

export function drawWin(c, state, w, h, ui) {
  drawWorld(c, state, w, h, { ...ui, screen: 'win' });
  const { score, grade } = gradeFor(state);
  panel(c, w / 2 - 330, 42, 660, 306, 0.9);
  text(c, 'THE FESTIVAL OF NINE LANTERNS', w / 2, 86, 31, '#ffd873', 'center');
  text(c, 'Every lantern in Lanternmere Vale burns again — because of you.', w / 2, 122, 18, '#fff7e0', 'center');
  const mins = Math.floor(state.winTime / 60), secs = Math.floor(state.winTime % 60);
  const rows = [
    ['Errands finished', '7 / 7'], ['Time', `${mins}:${String(secs).padStart(2, '0')}`],
    ['Coins earned', String(state.coins)], ['Glowshards', `${state.shards} / 24`],
    ['Road lanterns lit', String(state.lanternsLit)], ['Score', String(score)],
  ];
  rows.forEach(([k, v], i) => {
    text(c, k, w / 2 - 240, 164 + i * 29, 19, '#bfe0ea');
    text(c, v, w / 2 + 60, 164 + i * 29, 19, '#fff7e0');
  });
  c.fillStyle = '#c4452f'; c.beginPath(); c.arc(w / 2 + 218, 228, 56, 0, 7); c.fill();
  c.strokeStyle = '#ffd873'; c.lineWidth = 4; c.stroke();
  text(c, grade, w / 2 + 218, 218, 56, '#fff7e0', 'center');
  text(c, 'GRADE', w / 2 + 218, 258, 15, '#ffd873', 'center');
  text(c, 'Enter — wander on    R — a new day in the vale', w / 2, 333, 18, '#e8e4da', 'center');
}
