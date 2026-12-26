// A simple dodging pilot, used by the balance bot and by `?autopilot` in development.
import { STEP, FIELD, type World } from './world.ts';
import type { Input } from './types.ts';

/** `lag` (in frames) makes it act on what it saw a moment ago, the way a person does. */
export function pilot(w: World, react: number, lag = 0): (n: number) => Input {
  let cur: Input = { x: 0, z: 0, nova: false }; const s = lag / 60;
  const queue: Input[] = [];
  return n => {
    if (lag) { queue.push(think(n)); return queue.length > lag ? queue.shift()! : { x: 0, z: 0, nova: false }; }
    return think(n);
  };
  function think(n: number): Input {
    if (n % react) return { ...cur, nova: false };
    const p = w.player; let best = 1e9, bx = 0, bz = 0;
    const prey = w.enemies.filter(e => !e.invulnerable && !e.guard && e.hidden < 0.5 && e.z < p.z - 3 && e.z > -45).sort((a, b) => b.z - a.z)[0];
    const loot = w.pickups.filter(c => c.z > -9).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    let gap: number | undefined; const row = w.enemies.filter(e => e.kind === 'tooth' && e.z < p.z + 1.5 && e.z > p.z - 26).sort((a, b) => b.z - a.z);
    if (row.length) { const xs = row.filter(e => e.z > row[0].z - 1).map(e => e.x); let bd = 1e9; for (let x = -11; x <= 11; x += 0.5) { const d = Math.min(...xs.map(o => Math.abs(o - x))); if (d > 2.3 && Math.abs(x - p.x) < bd) { bd = Math.abs(x - p.x); gap = x; } } }
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      let cost = 0; const m = Math.hypot(dx, dz) || 1;
      for (const t of [0.12, 0.25, 0.4, 0.6]) {
        const x = Math.max(-FIELD.x, Math.min(FIELD.x, p.x + (dx / m) * 14 * t)), z = Math.max(FIELD.far, Math.min(FIELD.near, p.z + (dz / m) * 14 * t));
        for (const b of w.bullets) { if (b.age < s) continue; const d = Math.hypot(b.x + b.vx * t - x, b.z + b.vz * t - z); if (d < 1.5) cost += (1.5 - d) * 40; }
        for (const e of w.enemies) { if (e.t < s) continue; const v = (e.x - e.px) / STEP, u = (e.z - e.pz) / STEP, d = Math.hypot(e.x + v * t - x, e.z + u * t - z) - e.r; if (d < 1.6) cost += (1.6 - d) * 45; }
        if (t === 0.4) { cost += Math.abs(x - (loot ? loot.x : prey ? prey.x : 0)) * 1.1 + Math.abs(z - (loot ? loot.z : 4)) * 0.7; }
      }
      { const x = Math.max(-FIELD.x, Math.min(FIELD.x, p.x + (dx / m) * 5)); for (const b of w.beams) if (b.t > s && b.z < p.z) { const near = Math.abs(x - b.x) - b.w / 2; if (near < 1.4) cost += (1.4 - near) * (b.t > b.warn - 0.5 ? 60 : 18); } if (gap !== undefined) cost += Math.abs(x - gap) * 14; }
      if (cost < best) { best = cost; bx = dx / m; bz = dz / m; }
    }
    cur = { x: bx, z: bz, nova: best > 110 && p.hull < p.maxHull * 0.45 }; return cur;
  }
}
