// Plays the level with a simple dodging pilot, to check that it can be finished and how hard it is.
import { World } from '../src/game/world.ts';
import { pilot } from '../src/game/pilot.ts';
import { LEVEL1 } from '../src/game/level1.ts';
import { newLoadout, nextCost, type Loadout, type UpgradeId } from '../src/game/upgrades.ts';

const ORDER: UpgradeId[] = ['cannon', 'hull', 'rate', 'cannon', 'wings', 'magnet', 'hull', 'missiles', 'cannon', 'pods', 'rate', 'cannon', 'missiles', 'wings', 'hull', 'cannon'];
export function buy(l: Loadout, cash: number) { const want = [...ORDER]; const have = { ...l }; for (const id of want) { if (have[id] > 0) { have[id]--; continue; } const c = nextCost(l, id); if (c === undefined) continue; if (c > cash) break; cash -= c; l[id]++; } return cash; }

export function play(loadout: Loadout, wallet: number, react = 8, midShop = true, lag = 0) {
  const w = new World(LEVEL1, loadout); const fly = pilot(w, react, lag); let bank = wallet, spent = 0, maxB = 0, atDock = 0, bossAt = 0, n = 0;
  for (; n < 60 * 400; n++) {
    w.step(fly(n)); maxB = Math.max(maxB, w.bullets.length); if (w.boss && !bossAt) bossAt = w.time;
    if (w.state === 'dock') { atDock = w.player.hull; const before = { ...w.loadout }; if (midShop) { const have = bank + w.cash - spent; spent += have - buy(w.loadout, have); } w.refit(before); }
    if (w.state === 'dead' || w.state === 'won') break;
  }
  return { result: w.state, time: +w.time.toFixed(1), hull: Math.round(w.player.hull), hits: w.hits, cash: w.cash, left: bank + w.cash - spent, kills: `${w.kills}/${w.total}`, score: w.score, atDock: Math.round(atDock), boss: bossAt ? +(w.time - bossAt).toFixed(1) : 0, maxB, loadout: Object.values(w.loadout).join('') };
}
if (import.meta.main ?? process.argv[1]?.endsWith('bot.ts')) {
  for (const [react, lag] of [[8, 0], [10, 8], [12, 14], [14, 20], [18, 28]]) { const l = newLoadout(); let cash = 0; console.log(`pilot deciding every ${react} frames, ${Math.round(lag * 16.7)} ms lag`); for (let run = 1; run <= 4; run++) { cash = buy(l, cash); const r = play(l, cash, react, true, lag); cash = r.left; console.log(` run ${run}`, r.result, 'at', r.time, 's | hull', r.hull, '| hits', r.hits, '| boss fight', r.boss, 's | crystals', r.cash, '| kills', r.kills, '| ship', r.loadout); } }
}
