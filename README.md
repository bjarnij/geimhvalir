# Geimhvalir

A 3D top-down shooter in the spirit of Xenon 2 and Sky Force. Everything flies on one flat plane, seen through three cameras.

## Story
Geimhvalir, the space whales, once swam between the stars. Now they are dying, and their bodies strand near the settlements at the edge of space. People call a stranding a *hvalreki*: bone for hulls, crystallised blood for fuel, enough to keep a settlement alive for years. But things hatch in the flesh, and if they are not cleared out they strip the carcass and move on to the settlement.

You fly Eldhrafn ("fire raven"), the salvage ship that goes in first. Each carcass makes it clearer that the whales are not dying of old age. Something is killing them, and it follows the same route you do. 
The campaign has 20 levels in four acts. Each level brings something new to learn, and each act ends with a large boss.

| Act | Levels | What happens |
|---|---|---|
| Strandings | 1–5 | Clearing carcasses. The parasites are being laid on purpose, by a queen. |
| The whale road | 6–10 | Following the blood trail. The carcasses get fresher. |
| The living | 11–15 | Flying over and inside whales that are still alive, and fighting what clings to them. |
| The source | 16–20 | Into the mouth of Hafgufa, the sea monster of the old sagas that whales swim into, taking it for a bay. |

## How the difficulty works
- Creatures get tougher and hit harder each level, faster than you can earn upgrades by skill alone. From about level 5 a bare ship does not last; the last levels need nearly everything in the hangar.
- A level is scripted, and stays exactly the same until you beat it, so you can learn it. Beat it and it is reshuffled: waves mirrored, pickups moved, a few golden elites added. The balance stays the same.
- Guns lose power with distance, down to 40%, so flying close pays off. Missiles and the lance keep their strength.
- Power-ups are rare: a handful per level, and a boss gives one repair and nothing else. You shop between levels; only the last level of each act stops at the hangar on the way, before its boss.
- Thin red darts are fast and aim where you are heading. Enemy shots only disappear when a nova, a dock or the death of a boss clears them.
- The first win on a level pays all the crystals you collected. A lost try, or a level you have beaten before, pays half.
- Levels can be replayed for crystals and medals. Aegis and Lance reach the hangar at levels 4 and 8.

## Running it

    pnpm install
    pnpm dev         # play at the address it prints

| Command | What it does |
|---|---|
| `pnpm phone` | Try it on a phone on the same Wi-Fi: open the "Network" address it prints |
| `pnpm build` | Type-check and build to `dist/` |
| `pnpm test` | Simulation tests |
| `pnpm bot` | Bot pilots of varying skill play the campaign, buying upgrades as they go. `pnpm bot 7` plays one level, `pnpm bot curve` draws the difficulty curve |
| `pnpm models` | Rebuild every 3D model from `tools/build_models.py` with Blender |
| `pnpm icon` | Rebuild the home screen icons from the ship model with Blender |

## Where things are
- `src/game/` is the simulation, with no graphics. It runs in fixed steps, so the same seed always plays the same.
  - `levels/` has one script per level, listed in `levels.ts`: story lines, sky, waves, boss. `edge` makes one level harder or easier.
  - `waves.ts` holds the building blocks: formations, movement, fire patterns, and the reshuffle. `bosses.ts` holds bosses and their attacks.
  - `upgrades.ts` holds shop items and prices. `world.ts` holds hit points, damage and weapons.
- `src/render/` draws it: models, particles, scenery, cameras.
- `src/ui/` is the HUD and menus. `src/audio.ts` synthesises all sound and music.

On a phone or tablet the game can be put on the home screen, where it opens without the browser around it. `src/install.ts` and `public/manifest.webmanifest` handle that.

In development, add `?autopilot` to the address to watch it play itself, or in the console `rs.go(12)` to start a level and `rs.skip(150)` to jump ahead in it.

## Publishing
Work happens on `develop`. Pushing to `main` tests the game, builds it and puts it online at https://bjarnij.github.io/geimhvalir/ (see `.github/workflows/deploy.yml`).

The published game counts visits, and levels started, won and lost, with [GoatCounter](https://www.goatcounter.com), without cookies. `src/track.ts` holds the address: change or remove it if you publish your own version.

## License
Copyright © 2026 Bjarni Þór Jónsson. Geimhvalir is free software under the [GNU Affero General Public License](LICENSE), version 3 or later: you may use, change and share it, but if you share a changed version, or let people play one online, you must offer them its source under the same license.
