# Lanternmere Vale

[![make.fun competition](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/1WEIpeng1/lanternmere-vale/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/1WEIpeng1/lanternmere-vale/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

An original open-world courier game in the browser: one lamplit vale with
seven biomes — meadow, pinewood, highland, snow peaks, amber dunes, beach
and lake — crossed on foot, by sail-cart on the lantern-post roads, and by
boat across Lake Mirrowmere.

You are Wren, lantern-courier of Bramblewick. Tonight is the Festival of
Nine Lanterns and the vale has gone dark. Finish seven errands — a parcel
for the windmill, sunberries from Pinewood Hollow, relighting the
Mirrowmere Light, a star chart from the desert observatory, ringing the
snow bell — and bring the light home.

## How to play

- **WASD / arrows** walk, **Shift** run, click to walk there
- **E** talk to people, board the sail-cart or boat, step off again
- **M** full map with your errand route, **H** help, **P** pause, **N** mute
- Sail-carts are fast on roads and slow on sand and snow; boats sail the
  lake, river and sea. Pass road lanterns to light them, hunt 24 glowshards
  off the roads, and mind the day turning to dusk, night and rain.

## Run it

Static files, no build step, no network: serve `game/` with any static
server, or `node serve.ts` and open the printed localhost address.
`main.ts` (Node 22) is the make.fun hand-in program; it copies `game/` and
`screenshots/` to the output directory and writes `dossier.json`.

Built for the make.fun best-open-world-game competition. MIT licensed.
