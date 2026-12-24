// Lanternmere Vale: the seeded world itself — biomes, roads, landmarks,
// villages, decor and collectibles. Pure data and geometry, no rendering,
// so Node tests can generate the same vale the browser draws.

export const WORLD_W = 2600;
export const WORLD_H = 1700;

// Deterministic PRNG (mulberry32) so a seed always grows the same vale.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cheap value noise from a hashed lattice, for biome edges and speckle.
export function hashNoise(x, y, seed = 7) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const h = (i, j) => {
    let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return h(xi, yi) * (1 - u) * (1 - v) + h(xi + 1, yi) * u * (1 - v)
       + h(xi, yi + 1) * (1 - u) * v + h(xi + 1, yi + 1) * u * v;
}

// Named places of the vale. Every landmark the map labels lives here.
export const PLACES = [
  { id: 'bramblewick', name: 'Bramblewick', kind: 'town', x: 520, y: 1150 },
  { id: 'windmill', name: 'Old Tomas Windmill', kind: 'windmill', x: 400, y: 610 },
  { id: 'pinewood', name: 'Pinewood Hollow', kind: 'forest', x: 760, y: 360 },
  { id: 'stones', name: 'The Nine Stones', kind: 'stones', x: 1080, y: 470 },
  { id: 'waterfall', name: 'Veilfall', kind: 'waterfall', x: 1270, y: 215 },
  { id: 'bridge', name: 'Tollbridge', kind: 'bridge', x: 1310, y: 820 },
  { id: 'saltford', name: 'Saltford Market', kind: 'market', x: 1150, y: 1460 },
  { id: 'lake', name: 'Lake Mirrowmere', kind: 'lake', x: 1750, y: 860 },
  { id: 'lighthouse', name: 'Mirrowmere Light', kind: 'lighthouse', x: 2075, y: 690 },
  { id: 'observatory', name: 'Dunewatch Observatory', kind: 'observatory', x: 2290, y: 1180 },
  { id: 'dunes', name: 'The Amber Dunes', kind: 'desert', x: 2050, y: 1430 },
  { id: 'shrine', name: 'Bell Shrine of the Snows', kind: 'shrine', x: 2290, y: 300 },
  { id: 'peaks', name: 'The White Teeth', kind: 'peaks', x: 2050, y: 240 },
];
export const placeById = (id) => PLACES.find((p) => p.id === id);

// The road network: polylines a cart rolls fast on, drawn as one route web.
export const ROADS = [
  [[520, 1150], [470, 950], [430, 780], [400, 640]],                       // town -> windmill
  [[520, 1150], [760, 1080], [1010, 950], [1210, 880], [1310, 820]],       // town -> bridge
  [[1310, 820], [1240, 660], [1130, 540], [1080, 480]],                    // bridge -> stones
  [[1080, 470], [900, 400], [760, 365]],                                   // stones -> pinewood
  [[520, 1150], [700, 1300], [950, 1400], [1150, 1460]],                   // town -> saltford
  [[1150, 1460], [1500, 1420], [1850, 1340], [2120, 1250], [2290, 1180]],  // saltford -> observatory
  [[1310, 820], [1410, 750], [1540, 630], [1700, 555], [1950, 600], [2075, 690]],                    // bridge -> lighthouse (north shore)
  [[2075, 690], [2180, 520], [2260, 400], [2290, 320]],                    // lighthouse -> shrine
  [[2290, 1180], [2330, 900], [2290, 620], [2290, 320]],                   // observatory -> shrine (east track)
  [[1150, 1460], [1240, 1200], [1290, 1000], [1310, 820]],                 // saltford -> bridge (river road)
];

const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return dist(px, py, ax + dx * t, ay + dy * t);
}
export function distanceToRoad(x, y) {
  let best = Infinity;
  for (const road of ROADS) for (let i = 0; i + 1 < road.length; i++) {
    best = Math.min(best, distToSegment(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]));
  }
  return best;
}
export const onRoad = (x, y) => distanceToRoad(x, y) < 34;

// Water: the lake, the river running south from Veilfall, and the southern sea.
export function isWater(x, y) {
  if (x > 1235 && x < 1470 && y > 758 && y < 862) return false; // Tollbridge deck
  const lake = ((x - 1750) / 340) ** 2 + ((y - 860) / 275) ** 2;
  if (lake < 1) return true;
  if (y > 1595 + hashNoise(x / 180, 3.3) * 45) return true;               // southern sea
  const riverX = 1305 + Math.sin(y / 260) * 55 + 150 * Math.exp(-(((y - 865) / 95) ** 2)); // river + lake channel
  if (y > 190 && y < 1610 && Math.abs(x - riverX) < 34) return true;
  return false;
}
export function waterDepth(x, y) {
  const lake = ((x - 1750) / 340) ** 2 + ((y - 860) / 275) ** 2;
  if (lake < 1) return 1 - lake;
  if (y > 1600) return Math.min(1, (y - 1600) / 90);
  return 0.45;
}

// Biome at a point, with noisy edges so regions melt into each other.
export function biomeAt(x, y) {
  if (isWater(x, y)) return 'water';
  const n = hashNoise(x / 230, y / 230, 11) * 260 - 130;
  const lakeEdge = ((x - 1750) / 385) ** 2 + ((y - 860) / 318) ** 2;
  if (lakeEdge < 1 || y > 1545 + hashNoise(x / 160, 8.1) * 40) return 'beach';
  if (y + n < 400 && x > 1680) return 'snow';
  if (x + n > 1870 && y > 980) return 'desert';
  if (x - n < 1120 && y + n < 700) return 'forest';
  if (y + n < 330) return 'highland';
  return 'meadow';
}

// Solid circles: peaks, houses and landmark bases the walker cannot cross.
export const SOLIDS = [
  { x: 1980, y: 205, r: 105 }, { x: 2160, y: 165, r: 120 }, { x: 2340, y: 190, r: 95 },
  { x: 400, y: 600, r: 46 }, { x: 2075, y: 678, r: 40 }, { x: 2290, y: 1168, r: 58 },
  { x: 2290, y: 292, r: 44 },
  { x: 430, y: 1085, r: 42 }, { x: 610, y: 1095, r: 42 }, { x: 445, y: 1225, r: 40 },
  { x: 620, y: 1230, r: 40 }, { x: 520, y: 1040, r: 34 },
  { x: 1060, y: 1410, r: 36 }, { x: 1245, y: 1415, r: 36 },
];
export const isSolid = (x, y) => SOLIDS.some((s) => dist(x, y, s.x, s.y) < s.r);

// Houses of the two settlements (roof colour + footprint), drawn by render.js.
export const HOUSES = [
  { x: 430, y: 1085, w: 84, h: 62, roof: '#b5502f', wall: '#f3e2c2' },
  { x: 610, y: 1095, w: 84, h: 62, roof: '#7a4a8c', wall: '#f6ead2' },
  { x: 445, y: 1225, w: 80, h: 58, roof: '#2e7d6b', wall: '#efe0bd' },
  { x: 620, y: 1230, w: 80, h: 58, roof: '#c47b28', wall: '#f3e2c2' },
  { x: 520, y: 1040, w: 72, h: 54, roof: '#8c3b3b', wall: '#f8efdb' },
  { x: 1060, y: 1410, w: 74, h: 56, roof: '#2e6b8c', wall: '#f3e2c2' },
  { x: 1245, y: 1415, w: 74, h: 56, roof: '#b5502f', wall: '#efe0bd' },
];

// Generate all scattered dressing + collectibles for a seed.
export function generateWorld(seed = 7) {
  const rng = makeRng(seed * 7919 + 13);
  const decor = [];
  const kindsByBiome = {
    forest: ['pine', 'pine', 'pine', 'roundtree', 'rock', 'fern'],
    meadow: ['roundtree', 'flowers', 'flowers', 'grass', 'rock', 'bush'],
    highland: ['pine', 'rock', 'rock', 'grass'],
    snow: ['snowpine', 'snowpine', 'rock'],
    desert: ['cactus', 'cactus', 'rock', 'drybush'],
    beach: ['palm', 'shell', 'grass'],
  };
  for (let i = 0; i < 2600; i++) {
    const x = 30 + rng() * (WORLD_W - 60), y = 30 + rng() * (WORLD_H - 60);
    const biome = biomeAt(x, y);
    if (biome === 'water' || isSolid(x, y) || distanceToRoad(x, y) < 46) continue;
    const kinds = kindsByBiome[biome] || ['grass'];
    decor.push({ kind: kinds[Math.floor(rng() * kinds.length)], x, y, s: 0.75 + rng() * 0.7, v: rng() });
  }
  // Lantern posts along every road: the vale's lit route network.
  const lanterns = [];
  for (const road of ROADS) for (let i = 0; i + 1 < road.length; i++) {
    const [ax, ay] = road[i], [bx, by] = road[i + 1];
    const len = dist(ax, ay, bx, by), steps = Math.floor(len / 150);
    for (let sIdx = 1; sIdx <= steps; sIdx++) {
      const t = sIdx / (steps + 1);
      lanterns.push({ x: ax + (bx - ax) * t + 26, y: ay + (by - ay) * t - 10 });
    }
  }
  // Glowshards: optional collectibles sprinkled off the roads.
  const shards = [];
  while (shards.length < 24) {
    const x = 60 + rng() * (WORLD_W - 120), y = 60 + rng() * (WORLD_H - 180);
    if (biomeAt(x, y) === 'water' || isSolid(x, y)) continue;
    shards.push({ x, y, taken: false });
  }
  // Sunberries for the Pinewood errand, glowing in the forest.
  const berries = [];
  while (berries.length < 9) {
    const x = 480 + rng() * 620, y = 150 + rng() * 460;
    if (biomeAt(x, y) !== 'forest' || isSolid(x, y)) continue;
    berries.push({ x, y, taken: false });
  }
  return { seed, decor, lanterns, shards, berries };
}
