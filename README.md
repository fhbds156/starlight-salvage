# Starlight Salvage

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/fhbds156/starlight-salvage/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/fhbds156/starlight-salvage/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

An original space exploration game for the [make.fun bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200): fly a salvage ship across three star systems, scan the dark for wrecks and wonders, survey them for credits, and bring the haul home before the six-minute expedition clock runs out.

## Play

Serve `game/` with any static server and open it in a desktop browser:

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` from any static host. The game needs no network
request: every script, image and sound is a file under `game/` or drawn and
synthesised in code.

## Controls

- **Thrust** W / ↑ — burns fuel, and the ship drifts on inertia
- **Steer** A D / ← → — turn the nose
- **Brake** S / ↓ — reverse thrusters
- **Scan** E (or the SCAN button) — reveals hidden sites nearby, costs fuel
- **Rescue tug** R — once per expedition, when fuel is nearly gone
- **Pause** P — **Mute** M — **Start / restart** Space or click

## The game

Fuel and time make every route a decision: thrusting burns fuel, stations
refuel for credits, and the richest finds — the SS Meridian, the Choir
Stone — wait in the far Pale Verge, behind a denser asteroid belt. A scan
answers what is near; a survey hold beside a site logs the find and pays
salvage. A nav beacon in Vela Drift lights up the far system on the minimap,
an Ancient Relay lights every hidden site at once, and a Warp Gate throws
you straight to the Verge — if you dare cross the belt to reach it. A
Shield Cell eats one asteroid hit for you. Asteroids hurt; the rescue
tug costs half your credits.

All art is procedural canvas drawing (stars, nebulae, banded planets,
stations, the ship) and all sound is synthesised WebAudio — no image or
audio files, no copyrighted anything.

## Layout

- `game/index.html` — the page
- `game/src/main.js` — boot and the game loop
- `game/src/world.js` — the rules: fuel, clock, surveying, refuelling, scoring
- `game/src/ship.js` — inertia flight physics
- `game/src/map.js` — the three-system star map, built from a seed
- `game/src/scan.js` — the survey scan and its ring
- `game/src/render.js` — all canvas drawing
- `game/src/hud.js` — top bar, discovery log, minimap, buttons, panels
- `game/src/audio.js` — synthesised sound effects
- `game/src/log.js` — the discovery log
- `game/src/input.js` — keyboard and pointer input
- `game/src/config.js` — tuning, places, colours
- `game/src/shots.js` — the staged screenshot scenes
- `game/src/random.js` — seeded random numbers
- `main.ts` — hands the entry in (copies `game/` and `screenshots/`, writes `dossier.json`)
- `screenshots/` — real renders of the game running in desktop Chrome
