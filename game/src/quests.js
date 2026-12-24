// The Lanternmere errand chain: who asks, where it sends you, what it pays.
// One quest at a time, each leg crossing a different biome, so finishing the
// chain means crossing the whole vale on foot, by sail-cart and by boat.

export const NPCS = [
  { id: 'mira', name: 'Mira the Lantern-Keeper', x: 548, y: 1162, cloak: '#b5502f', hat: '#f2c14e',
    lines: ['Wren! The Festival of Nine Lanterns is tonight, and half the vale has gone dark.',
            'Take my parcel to Old Tomas at the windmill — and light every lantern you pass.'] },
  { id: 'tomas', name: 'Old Tomas', x: 452, y: 655, cloak: '#2e6b8c', hat: '#e8e0c8',
    lines: ['My flour! You rode the cart road, eh? Good legs on that sail-cart.',
            'Fern in Pinewood Hollow needs sunberries for the festival pies. Five, mind.'] },
  { id: 'fern', name: 'Fern of Pinewood', x: 788, y: 392, cloak: '#2e7d4f', hat: '#7a4a2b',
    lines: ['Five sunberries, still warm from the trees. The pies will sing.',
            'Now the hard part: the Mirrowmere Light has gone out. Boat waits at Tollbridge dock.'] },
  { id: 'keeper', name: 'Keeper Sella', x: 2130, y: 762, cloak: '#f2c14e', hat: '#8c3b3b',
    lines: ['You crossed the mere by boat to light my lamp? Then the vale still has friends.',
            'Dunewatch Observatory next — the star-reader owes the festival a chart of tonight.'] },
  { id: 'astro', name: 'Star-Reader Ivo', x: 2242, y: 1232, cloak: '#4a3b8c', hat: '#2b2b4a',
    lines: ['Tonight the Nine Lanterns align over the Bell Shrine. Here is the chart.',
            'Ring the snow bell at dusk and every lantern in the vale will answer.'] },
  { id: 'monk', name: 'Sister Alba', x: 2248, y: 352, cloak: '#e8e4da', hat: '#b5502f',
    lines: ['You carried the chart through dune and snow. Ring the bell, courier.',
            'Then home to Bramblewick, before the first star. We will all be watching.'] },
  { id: 'fisher', name: 'Bram the Fisher', x: 1188, y: 1508, cloak: '#2e7d6b', hat: '#c47b28',
    lines: ['Saltford market, best smoked eel this side of the sea!',
            'Road east runs to the dunes, road north to Tollbridge. Mind the cart on sand.'] },
];
export const npcById = (id) => NPCS.find((n) => n.id === id);

// stage: what the tracker shows, where the beacon stands, what finishes it.
export const QUESTS = [
  { title: 'The Darkening Vale', giver: 'mira', target: { x: 548, y: 1162 }, place: 'Bramblewick',
    text: 'Talk to Mira the Lantern-Keeper in Bramblewick', reward: 10, kind: 'talk' },
  { title: 'A Parcel for the Windmill', giver: 'tomas', target: { x: 452, y: 655 }, place: 'Old Tomas Windmill',
    text: 'Ride the sail-cart road north-west to Old Tomas Windmill', reward: 20, kind: 'talk' },
  { title: 'Sunberries for the Pies', giver: 'fern', target: { x: 788, y: 392 }, place: 'Pinewood Hollow',
    text: 'Gather 5 sunberries in Pinewood Hollow, then find Fern', reward: 30, kind: 'berries', need: 5 },
  { title: 'Relight the Mirrowmere Light', giver: 'keeper', target: { x: 2130, y: 762 }, place: 'Mirrowmere Light',
    text: 'Take the boat from Tollbridge dock across Lake Mirrowmere', reward: 40, kind: 'talk' },
  { title: 'The Star Chart', giver: 'astro', target: { x: 2242, y: 1232 }, place: 'Dunewatch Observatory',
    text: 'Cross the Amber Dunes to Dunewatch Observatory', reward: 40, kind: 'talk' },
  { title: 'Ring the Snow Bell', giver: 'monk', target: { x: 2248, y: 352 }, place: 'Bell Shrine of the Snows',
    text: 'Climb the east track and ring the Bell Shrine bell', reward: 50, kind: 'talk' },
  { title: 'Home Before the First Star', giver: 'mira', target: { x: 548, y: 1162 }, place: 'Bramblewick',
    text: 'Return to Bramblewick for the Festival of Nine Lanterns', reward: 60, kind: 'talk' },
];

// Waypoint routes the autopilot (and the map's suggested route) follows
// between quest legs: road junctions, docks and shore landings.
export const ROUTE_WAYPOINTS = [
  [],                                                                                 // already home
  [[520, 1150], [470, 950], [430, 780], [452, 665]],                                  // to windmill
  [[520, 560], [700, 430], [788, 402]],                                               // to pinewood
  [[900, 470], [1080, 480], [1180, 620], [1300, 800], [1450, 840], [1750, 855],
   [2010, 810], [2090, 775]],                                                         // boat across the lake
  [[2075, 780], [2180, 980], [2242, 1222]],                                           // to observatory
  [[2330, 900], [2290, 620], [2260, 420], [2248, 362]],                               // to shrine
  [[2180, 520], [2075, 690], [1950, 600], [1700, 555], [1540, 630], [1420, 745], [1405, 820], [1260, 830], [1210, 880],
   [1010, 950], [760, 1080], [548, 1152]],                                            // home
];

export function questProgressText(state) {
  const q = QUESTS[state.quest];
  if (!q) return 'Festival lit — the vale is yours to wander';
  if (q.kind === 'berries') return `${q.text}  (${Math.min(state.berries, q.need)}/${q.need})`;
  return q.text;
}
