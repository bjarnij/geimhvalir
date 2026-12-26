// Anonymous visit counts through GoatCounter: no cookies, nothing that identifies a player.
// Only the published game counts, not development, `pnpm phone` or someone else's copy.
const SITE = 'bjarnij.github.io', ENDPOINT = 'https://geimhvalir.goatcounter.com/count';
interface Hit { path: string; title: string; event: true }
declare global { interface Window { goatcounter?: { count?: (hit: Hit) => void } } }

let on = false; const waiting: Hit[] = [];
const flush = () => { while (window.goatcounter?.count && waiting.length) window.goatcounter.count(waiting.shift()!); };

/** Loading the script counts the visit. If it is blocked, the game carries on without it. */
export function startTracking(live = location.hostname === SITE) {
  if (!live || on) return; on = true;
  const s = document.createElement('script'); s.async = true; s.src = 'https://gc.zgo.at/count.js'; s.dataset.goatcounter = ENDPOINT; s.onload = flush; document.head.append(s);
}
/** GoatCounter counts each of these once per player in a sitting, however often they retry. */
export function trackLevel(level: { id: number; name: string }, what: 'started' | 'won' | 'lost') {
  if (!on) return; waiting.push({ path: `level-${String(level.id).padStart(2, '0')}-${what}`, title: `Level ${level.id}, ${level.name}: ${what}`, event: true }); flush();
}
