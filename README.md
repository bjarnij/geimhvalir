# Geimhvalir

A 3D top-down shooter in the spirit of Xenon 2 and Sky Force. Everything flies on one flat plane, seen through three cameras.

## Story
Geimhvalir, the space whales, once swam between the stars. Now they are dying, and their bodies strand near the settlements at the edge of space. People call a stranding a *hvalreki*: bone for hulls, crystallised blood for fuel, enough to keep a settlement alive for years. But things hatch in the flesh, and if they are not cleared out they strip the carcass and move on to the settlement.

You fly Eldhrafn ("fire raven"), the salvage ship that goes in first. Each carcass makes it clearer that the whales are not dying of old age. Something is killing them, and it follows the same route you do. Later levels are fresher and more dangerous whales, until one is still alive.

Level 1, "Hvalreki", is the first stranding. Its boss, the Gnawer, is what has been feeding on it.

## Running it

    pnpm install
    pnpm dev         # play at the address it prints

| Command | What it does |
|---|---|
| `pnpm phone` | Try it on a phone on the same Wi-Fi: open the "Network" address it prints |
| `pnpm build` | Type-check and build to `dist/` |
| `pnpm test` | Simulation tests |
| `pnpm bot` | Bot pilots of varying skill play the level, for tuning difficulty |
| `pnpm models` | Rebuild every 3D model from `tools/build_models.py` with Blender |

## Where things are
- `src/game/` is the simulation, with no graphics. It runs in fixed steps, so a level always plays the same.
  - `level1.ts` is the level script: what appears, when, how it moves and fires.
  - `upgrades.ts` holds shop items and prices. `world.ts` holds hit points, damage and the boss.
- `src/render/` draws it: models, particles, scenery, cameras.
- `src/ui/` is the HUD and menus. `src/audio.ts` synthesises all sound and music.

In development, add `?autopilot` to the address to watch it play itself, or use `rs.skip(150)` in the console to jump ahead.
