// Plays the campaign with dodging pilots of varying skill, spending what they earn, to see how hard each level is.
//   pnpm bot            the whole campaign, three pilots
//   pnpm bot curve      damage taken on every level by a pilot with the ship you would have by then
//   pnpm bot 7          one level, with ships from bare to complete
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { World } from '../src/game/world.ts';
import { pilot } from '../src/game/pilot.ts';
import { LEVELS } from '../src/game/levels.ts';
import { newLoadout, nextCost, paid, UPGRADES, type Loadout, type UpgradeId } from '../src/game/upgrades.ts';

const ORDER: UpgradeId[] = ['cannon', 'hull', 'rate', 'cannon', 'wings', 'magnet', 'hull', 'missiles', 'cannon', 'pods', 'rate', 'cannon', 'hull', 'missiles', 'aegis', 'cannon', 'wings', 'hull', 'rate', 'pods', 'lance', 'aegis', 'missiles', 'hull', 'cannon', 'wings', 'lance', 'hull', 'rate', 'nova', 'pods', 'magnet', 'cannon', 'missiles', 'lance', 'hull', 'aegis', 'rate', 'cannon', 'pods', 'hull', 'wings', 'missiles', 'lance', 'hull', 'nova', 'magnet'];
export function buy(l: Loadout, cash: number, at = 1) { const have = { ...l }; for (const id of ORDER) { if (have[id] > 0) { have[id]--; continue; } if ((UPGRADES.find(u => u.id === id)!.from ?? 0) > at) continue; const c = nextCost(l, id); if (c === undefined) continue; if (c > cash) break; cash -= c; l[id]++; } return cash; }
export const spent = (l: Loadout) => UPGRADES.reduce((a, u) => a + u.costs.slice(0, l[u.id]).reduce((x, y) => x + y, 0), 0);

export function play(n: number, loadout: Loadout, o: { wallet?: number; react?: number; lag?: number; shop?: boolean; seed?: number; immortal?: boolean } = {}) {
  const { wallet = 0, react = 8, lag = 0, shop = true, seed = 0 } = o, w = new World(LEVELS[n - 1].build(seed), loadout, seed), fly = pilot(w, react, lag); let used = 0, maxB = 0, maxE = 0, maxS = 0, bossAt = 0, i = 0, lost = 0, hull = w.player.hull;
  for (; i < 60 * 600; i++) {
    w.step(fly(i)); if (w.player.hull < hull) lost += hull - w.player.hull; hull = w.player.hull; if (o.immortal && w.player.hull < 60) hull = w.player.hull = w.player.maxHull;
    maxB = Math.max(maxB, w.bullets.length); maxE = Math.max(maxE, w.enemies.length); maxS = Math.max(maxS, w.shots.length); if (w.boss && !bossAt) bossAt = w.time;
    if (w.state === 'dock') { const before = { ...w.loadout }; if (shop) { const have = wallet + paid(w.cash, false) - used; used += have - buy(w.loadout, have, n); } w.refit(before); hull = w.player.hull; }
    if (w.state !== 'play') break;
  }
  return { result: w.state, time: Math.round(w.time), hull: Math.round(w.player.hull), hits: w.hits, lost: Math.round(lost), cash: w.cash, left: wallet + paid(w.cash, w.state === 'won') - used, kills: w.kills / Math.max(1, w.total), score: w.score, boss: bossAt ? Math.round(w.time - bossAt) : 0, maxB, maxE, maxS };
}
const BUDGET = [500, 2400, 4500, 7000, 9800, 12800, 16000, 19500, 23500, 28000, 33000, 38500, 44000, 50000, 56500, 63500, 71000, 79000, 88000, 98000];
/** Average damage, in whole hulls, that pilots of three skills take on a level with the ship they could afford by then. */
export function measure(n: number, seeds = [0, 1, 2, 3], ship?: Loadout) {
  const l = ship ?? newLoadout(); if (!ship) buy(l, BUDGET[n - 1], n); const runs = seeds.flatMap(seed => [[8, 4], [12, 14], [14, 20]].map(([react, lag]) => play(n, { ...l }, { react, lag, seed, shop: false, immortal: true }))), avg = (f: (r: (typeof runs)[0]) => number) => runs.reduce((a, r) => a + f(r), 0) / runs.length;
  return { l, k: avg(r => r.lost) / (100 + l.hull * 25), boss: avg(r => r.boss), time: avg(r => r.time) };
}
type Job = { measure: Parameters<typeof measure> } | { play: Parameters<typeof play> } | { career: [number, number] };
type Done<J> = J extends { measure: unknown } ? ReturnType<typeof measure> : J extends { play: unknown } ? ReturnType<typeof play> : string;
const work = (j: Job) => ('measure' in j ? measure(...j.measure) : 'play' in j ? play(...j.play) : career(...j.career));
/** Runs jobs side by side on a few cores, leaving some free for whatever else is going on. */
export function pool<J extends Job>(jobs: J[], size = 6): Promise<Done<J>[]> {
  return new Promise((ok, fail) => { const out: Done<J>[] = []; let next = 0, open = jobs.length;
    for (let i = 0; i < Math.min(size, jobs.length); i++) { const w = new Worker(new URL(import.meta.url), { workerData: 'bot' }); let at = 0; const give = () => { if (next < jobs.length) w.postMessage(jobs[(at = next++)]); else void w.terminate(); }; w.on('message', r => { out[at] = r; if (!--open) ok(out); give(); }); w.on('error', fail); give(); } });
}
if (workerData === 'bot') parentPort?.on('message', (j: Job) => parentPort!.postMessage(work(j)));

const code = (l: Loadout) => UPGRADES.map(u => l[u.id]).join('');
/** One pilot playing the whole campaign, buying as it goes. */
function career(react: number, lag: number) {
  const l = newLoadout(); let cash = 0, out = `\npilot deciding every ${react} frames, ${Math.round(lag * 16.7)} ms late\nlevel tries  ship spent   boss  hits  lost/hull  kills  cash  most shots/creatures/own`;
  for (let n = 1; n <= LEVELS.length; n++) { let tries = 0, r; do { tries++; cash = buy(l, cash, n); r = play(n, l, { wallet: cash, react, lag }); cash = r.left; } while (r.result !== 'won' && tries < 12); out += '\n' + [String(n).padStart(4), String(tries).padStart(5), ' ', code(l), String(spent(l)).padStart(6), String(r.boss).padStart(5), String(r.hits).padStart(5), `${String(r.lost).padStart(5)}/${100 + l.hull * 25}`, r.kills.toFixed(2).padStart(6), String(r.cash).padStart(6), ` ${r.maxB}/${r.maxE}/${r.maxS}`, r.result === 'won' ? '' : 'NOT BEATEN'].join(' '); if (r.result !== 'won') break; }
  return out;
}
if (isMainThread && process.argv[1]?.endsWith('bot.ts')) {
  const one = Number(process.argv[2]), curve = process.argv[2] === 'curve';
  if (curve) (await pool(LEVELS.map(l => ({ measure: [l.id] as [number] })))).forEach(({ l, k, boss, time }, i) => { const n = i + 1;
    console.log(String(n).padStart(2), code(l), 'damage / hull', k.toFixed(2), '#'.repeat(Math.round(k * 12)).padEnd(40), 'boss', Math.round(boss) + 's', 'level', Math.round(time) + 's');
  }); else
  if (one) for (const budget of [0, 2000, 5000, 10000, 20000, 40000, 80000, 200000]) { const l = newLoadout(); buy(l, budget, one); const r = [0, 1, 2].map(seed => play(one, { ...l }, { react: 10, lag: 8, shop: false, seed })); console.log(`${String(budget).padStart(6)} ${code(l)}`, r.map(x => `${x.result} ${x.time}s hits ${x.hits} boss ${x.boss}s`).join(' | ')); }
  else for (const t of await pool([[8, 2], [12, 14], [14, 20]].map(c => ({ career: c as [number, number] })))) console.log(t);
}
