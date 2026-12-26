import type { Enemy, EnemyKind, FirePattern, Move, PickupKind } from './types.ts';
import type { World } from './world.ts';
import { dive, drift, path, SHAPES } from './waves.ts';

const TAU = Math.PI * 2, STEP = 1 / 60, still: Move = () => {}, noop: FirePattern = { first: 1e9, every: 9, run: () => {} };
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return 1 - (1 - k) ** 3; }, clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v)), left = (e: Enemy) => (e.dead ? 0 : Math.max(0, e.hp / e.maxHp));

/** `step` runs the fight and returns true once it is won. `bar` is what the health display shows; `open` means the heart of it can be hurt. */
export interface Boss { t: number; dying: boolean; deadT: number; lead: Enemy; step(w: World): boolean; bar(): { l: number; r: number; open: boolean } }
const mk = (w: World, kind: EnemyKind, hp: number, o: { scale?: number; x?: number; cash?: number; z?: number } = {}) => { const e = w.spawn({ at: 0, kind, x: o.x ?? 0, z: o.z ?? -80, move: still, hp: hp * w.level.tough, scale: o.scale, cash: o.cash ?? 500 }); e.boss = true; e.fire = noop; e.fireAt = 1e9; return e; };
const helper = (w: World, kind: EnemyKind, x: number, z: number, move: Move, o: object = {}) => w.spawn({ at: 0, kind, x, z, move, counts: false, cash: 2, ...o });

// ------------------------------------------------------------------ attacks
/** `run` is called every step with the frame number; `at` can take over where the boss is. */
export interface Attack { dur: number; run?: (w: World, e: Enemy, f: number) => void; at?: (w: World, e: Enemy, t: number, home: { x: number; z: number }) => void }
const sp = (w: World, v: number) => v * (1 + 0.25 * w.level.d);
export const spiral = (arms: number, every = 9, twist = 0.29, speed = 7.2, dur = 4): Attack => ({ dur, run: (w, e, f) => { if (f % every === 0) for (let k = 0; k < arms; k++) w.shot(e.x, e.z, (f / every) * twist + (k * TAU) / arms, sp(w, speed), true); } });
export const fan = (n: number, spread = 0.17, every = 42, speed = 11.5, dur = 3): Attack => ({ dur, run: (w, e, f) => { if (f % every === 0) w.aimed(e, sp(w, speed), n + ((f / every) % 2), spread); } });
export const rings = (n: number, every = 55, speed = 7, dur = 3.4): Attack => ({ dur, run: (w, e, f) => { if (f % every === 0) w.ring(e, n, sp(w, speed), (f / every) * 0.5 * (TAU / n)); } });
/** Rows of shots falling from above, each with a gap that wanders. */
export const hail = (every = 52, gap = 5.4, speed = 9, dur = 5): Attack => ({ dur, run: (w, e, f) => { if (f % every) return; const c = clamp(Math.sin(e.id + (f / every) * 0.9 + w.time) * 9, 8.5); for (let x = -12; x <= 12; x += 1.7) if (Math.abs(x - c) > gap / 2) w.shot(x, -34, 0, sp(w, speed)); } });
export const whip = (every = 5, speed = 10.5, dur = 3.6, reach = 1): Attack => ({ dur, run: (w, e, f) => { if (f % every === 0) w.shot(e.x, e.z, Math.sin(f * 0.045) * reach, sp(w, speed)); } });
export const beams = (n: number, every = 95, dur = 3.4): Attack => ({ dur, run: (w, _, f) => { if (f % every === 0) for (let i = 0; i < n; i++) w.beam(i ? -11 + w.rnd() * 22 : clamp(w.player.x, 11), -60, 1.05, 0.4, 1.4); } });
/** One wide beam that swings with the boss. */
export const lance = (width = 2.2, dur = 4): Attack => ({ dur, run: (w, e, f) => { if (f === 0) w.beam(e.x, e.z + e.r, 1.1, dur - 1.3, width, e); }, at: (w, e, t) => { if (t > 1.1) e.x += clamp((w.player.x - e.x) * 1.4, 3.6 + w.level.d * 1.6) * STEP; } });
export const ram = (): Attack => { let x = 0; return { dur: 2.7, at: (w, e, t, h) => { if (t < 0.7) { e.x += clamp((w.player.x - e.x) * 4, 14) * STEP; x = e.x; } else if (t < 1.05) e.x = x + Math.sin(t * 75) * 0.2; else if (t < 1.85) e.z = h.z + (8 - h.z) * Math.sin(((t - 1.05) / 1.6) * Math.PI); else e.z = Math.max(h.z, e.z - 34 * STEP); } }; };
export const brood = (kind: EnemyKind, n: number, dur = 1.6): Attack => ({ dur, run: (w, e, f) => { if (f % 16 || f / 16 >= n) return; const i = f / 16, s = i % 2 ? 1 : -1, x = clamp(e.x + s * (2 + i), 10); helper(w, kind, x, e.z, kind === 'tick' ? dive(sp(w, 13), 6) : kind === 'wasp' ? path(SHAPES.swoop.map(([a, b]) => [a * s, b]), 4) : drift(6 + i * 0.4), kind === 'urchin' ? { onDeath: (v: World, u: Enemy) => { if (!v.scorched) v.ring(u, 10, sp(v, 6.5), u.id); } } : {}); } });

// ---------------------------------------------------------------- champions
export interface ChampionSpec {
  title: string; heads: { kind: EnemyKind; hp: number; scale?: number; x?: number }[]; z?: number; sway?: number; pace?: number;
  /** One list of attacks per phase; the phase follows the health that is left. */
  phases: Attack[][]; pause?: number; gift?: PickupKind; each?: (w: World, e: Enemy, phase: number) => void;
}
interface Mind { cur?: Attack; f: number; pause: number; bag: Attack[]; seen: number; home: { x: number; z: number } }
/** A single creature, or a pair, grown huge. Attacks come in shuffled order, never the same twice running. */
export class Champion implements Boss {
  t = 0; dying = false; deadT = 0; heads: Enemy[]; private spec: ChampionSpec; private minds: Mind[]; private phase = 0; private drops = 0;
  constructor(w: World, spec: ChampionSpec) { this.spec = spec; w.herald(spec.title); this.heads = spec.heads.map(h => mk(w, h.kind, h.hp, { scale: h.scale, x: h.x, cash: Math.round(500 / spec.heads.length) })); this.minds = this.heads.map((_, i) => ({ f: 0, pause: 1 + i * 1.6, bag: [], seen: 0, home: { x: 0, z: 0 } })); }
  get lead() { return this.heads.find(h => !h.dead) ?? this.heads[this.heads.length - 1]; }
  bar() { const [a, b] = this.heads; return { l: left(a), r: left(b ?? a), open: true }; }
  step(w: World) {
    const s = this.spec, t = (this.t += STEP), k = ease(t / 4.5); if (this.heads.every(h => h.dead)) return true;
    const hp = this.heads.reduce((a, h) => a + left(h), 0) / this.heads.length, phase = Math.min(s.phases.length - 1, Math.floor((1 - hp) * s.phases.length));
    if (phase > this.phase) { this.phase = phase; w.clear(); w.events.push({ type: 'bossphase', phase }); const e = this.lead; w.drop(this.drops++ % 2 ? 'power' : s.gift ?? 'repair', e.x, e.z + 2, 0); for (const m of this.minds) { m.cur = undefined; m.pause = 1.1; m.bag = []; } }
    this.heads.forEach((e, i) => {
      if (e.dead) return; const m = this.minds[i], pace = s.pace ?? 0.5, sway = s.sway ?? 6, off = i * Math.PI; e.invulnerable = t < 2.5;
      m.home.x = (s.heads[i].x ?? 0) * 0.35 + Math.sin(t * pace + off) * sway * k; m.home.z = -80 + ((s.z ?? -22) + 80) * k + Math.sin(t * 0.8 + off) * 1.4; s.each?.(w, e, phase);
      if (!m.cur?.at) { const c = 1 - Math.exp(-STEP * 4); e.x += t < 4.5 ? m.home.x - e.x : (m.home.x - e.x) * c; e.z += t < 4.5 ? m.home.z - e.z : (m.home.z - e.z) * c; e.tilt = -Math.cos(t * pace + off) * 0.12; }
      if (t < 4.5) return;
      if (m.cur) { m.cur.at?.(w, e, m.f * STEP, m.home); m.cur.run?.(w, e, m.f); if (++m.f * STEP >= m.cur.dur) { m.cur = undefined; m.pause = (s.pause ?? 1) * (1 - 0.35 * w.level.d); e.fireAt = e.t + m.pause; } }
      else if ((m.pause -= STEP) <= 0) { if (!m.bag.length) { m.bag = [...s.phases[phase]]; for (let j = m.bag.length - 1; j > 0; j--) { const r = Math.floor(w.rnd() * (j + 1)); [m.bag[j], m.bag[r]] = [m.bag[r], m.bag[j]]; } } m.cur = m.bag.pop(); m.f = 0; e.fireAt = 1e9; }
    }); return false;
  }
}
export const champion = (spec: ChampionSpec) => (w: World): Boss => new Champion(w, spec);

/** Several bosses, one after the other, with a repair between them. */
export const gauntlet = (...make: ((w: World) => Boss)[]) => (w: World): Boss => {
  let cur = make[0](w), i = 0, rest = 0;
  return { t: 0, dying: false, deadT: 0, get lead() { return cur.lead; }, bar: () => cur.bar(), step(v) {
    this.t += STEP; if (rest > 0) { if ((rest -= STEP) <= 0) cur = make[i](v); return false; }
    if (!cur.step(v)) return false; const e = cur.lead; v.clear(); v.boom(e.x, e.z, 5); if (++i >= make.length) return true; v.drop('repair', e.x, e.z, 0); v.drop(i % 2 ? 'shield' : 'nova', e.x + 2, e.z, 0); rest = 3; return false;
  } };
};

/** A leech that splits, and splits again. Won when every piece is gone. */
export const splitter = (title: string, hp: number) => (w: World): Boss => {
  w.herald(title); const first = mk(w, 'leech', hp, { scale: 3.4, cash: 200 }); let all = [first]; const full = first.maxHp * 2.2; let lead = first; const beat = new Map<Enemy, number>();
  const grow = (e: Enemy, left: number) => { e.onDeath = v => { if (!left) return; for (const s of [-1, 1]) { const c = mk(v, 'leech', 0, { scale: e.scale * 0.68, x: e.x + s * 1.5, z: e.z, cash: 60 }); c.hp = c.maxHp = e.maxHp * 0.42; c.counts = false; v.total--; c.x0 = s * (3 + 4 * v.rnd()); c.variant = c.id; grow(c, left - 1); all.push(c); } v.clear(); }; }; grow(first, 2);
  return { t: 0, dying: false, deadT: 0, get lead() { return lead; }, bar() { const k = Math.min(1, all.reduce((a, e) => a + (e.dead ? 0 : e.hp), 0) / full + (first.dead ? 0 : 1 - 1 / 2.2)); return { l: k, r: k, open: true }; }, step(v) {
    const t = (this.t += STEP); all = all.filter(e => !e.dead || e === first); const live = all.filter(e => !e.dead); if (!live.length) return true; lead = live[0]; const calm = 0.7 + live.length * 0.3;
    for (const e of live) {
      const k = ease(e === first ? t / 4.5 : 1), a = e.t * (e === first ? 0.6 : 0.9) + e.id, tx = e === first ? Math.sin(t * 0.6) * 5 : clamp(e.x0 + Math.sin(a) * 5, 10), tz = (e === first ? -80 + 60 * k : -20 + Math.sin(a * 1.3) * 7); e.x += (tx - e.x) * 0.05; e.z += e === first && t < 4.5 ? tz - e.z : (tz - e.z) * 0.04; e.tilt = Math.sin(e.t * 4) * 0.2; e.invulnerable = e === first && t < 2.5;
      if (t < 4.5) continue; const b = (beat.get(e) ?? 1) - STEP; beat.set(e, b); if (b > 0) continue; beat.set(e, 1.5 * calm); if (e.scale > 2) (Math.floor(e.t) % 2 ? v.ring(e, 18, sp(v, 7), e.t) : v.aimed(e, sp(v, 11), 7, 0.16)); else if (e.scale > 1.2) v.aimed(e, sp(v, 10.5), 4, 0.2); else v.aimed(e, sp(v, 9.5), 2, 0.3);
    } return false;
  } };
};

/** A worm that never leaves. Its armour is its body: the head can only be hurt once the segments are gone. */
export const worm = (title: string, n: number, hp: number) => (w: World): Boss => {
  w.herald(title); const head = mk(w, 'centihead', hp, { scale: 1.7 }), segs = Array.from({ length: n }, () => { const e = mk(w, 'centiseg', hp * 0.055, { scale: 1.45, cash: 12 }); return e; }), gait = (s: number): [number, number] => [Math.sin(s * 0.62) * 9.5, -19 + Math.sin(s * 0.97 + 1) * 10 - 50 * Math.max(0, 1 - s / 6)];
  return { t: 0, dying: false, deadT: 0, lead: head, bar() { const k = segs.filter(s => !s.dead).length / n, h = left(head); return k ? { l: k, r: k, open: false } : { l: h, r: h, open: true }; }, step(v) {
    if (head.dead) return true; const live = segs.filter(s => !s.dead), bare = !live.length, t = (this.t += STEP * (bare ? 1.45 : 1 + 0.35 * (1 - live.length / n))); head.invulnerable = !bare;
    [head, ...live].forEach((e, i) => { const s = t - i * 0.13, [x, z] = gait(s), [x2, z2] = gait(s + 0.05); e.x = x; e.z = z; e.rot = Math.atan2(x2 - x, z2 - z); }); const f = Math.round(v.time * 60);
    if (t > 5) { if (f % (bare ? 55 : 80) === 0) v.aimed(head, sp(v, 11), bare ? 7 : 5, 0.18); if (f % 34 === 0 && live.length) { const e = live[Math.floor(v.rnd() * live.length)]; if (e.z < v.player.z - 5) v.aimed(e, sp(v, 9.5), 2, 0.25); } if (bare && f % 150 === 0) v.ring(head, 22, sp(v, 7), f); } return false;
  } };
};

// ---------------------------------------------------------------- the Gnawer
const claw = (side: number, k: number): FirePattern => ({ first: 5 + (side > 0 ? 0.9 : 0), every: 1.8 / k, run: (w, e, n) => (n % 4 === 3 ? w.ring(e, Math.round(12 * k), sp(w, 7), n) : w.aimed(e, sp(w, 11), 3, 0.22)) });
const core: FirePattern = { first: 0.5, every: 0.16, run: (w, e, n) => {
  const c = n % 60, hurt = e.hp < e.maxHp * 0.5, v = (s: number) => sp(w, s);
  if (c < 34) { const a = n * 0.31; for (let k = 0; k < (hurt ? 3 : 2); k++) w.shot(e.x, e.z, a + (k * TAU) / (hurt ? 3 : 2), v(7.5)); }
  else if (c === 42 || c === 50) w.aimed(e, v(12), hurt ? 7 : 5, 0.17); else if (c === 56 && hurt) w.ring(e, 20, v(6.5));
} };
/** Two claws guard an eye. `old` is the one that comes back: it burns beams across the lane as well. */
export const gnawer = (title: string, open: string, old = false) => (w: World): Boss => {
  w.herald(title); const m = old ? 1.35 : 1, body = mk(w, 'bossbody', 1e6, { cash: 0 }), eye = mk(w, 'bosscore', (old ? 420 : 340) * m), claws = [-1, 1].map(s => { const c = mk(w, 'bossclaw', 170 * m, { cash: 150 }); c.variant = s; c.fire = claw(s, m); c.fireAt = c.fire.first; return c; });
  body.invulnerable = eye.invulnerable = true; body.counts = false; w.total--; let phase = 1;
  return { t: 0, dying: false, deadT: 0, lead: body, bar: () => (phase === 1 ? { l: left(claws[0]), r: left(claws[1]), open: false } : { l: left(eye), r: left(eye), open: true }), step(v) {
    const t = (this.t += STEP), k = ease(t / 5), anger = phase === 2 ? 1.5 : 1;
    body.z = -80 + 53 * k + Math.sin(t * 0.7) * 1.2; body.x = Math.sin(t * 0.42 * anger) * 4 * k; body.tilt = -Math.cos(t * 0.42 * anger) * 0.07; eye.x = body.x; eye.z = body.z + 3.1;
    for (const c of claws) if (!c.dead) { const s = c.variant, lunge = Math.max(0, Math.sin(t * 0.8 + (s > 0 ? Math.PI : 0)) - 0.55) * (t > 7 ? 1 : 0); c.x = body.x + s * (7.2 + Math.sin(t * 1.1 + s) * 0.9 - lunge * 5); c.z = body.z + 4 + Math.sin(t * 1.4 + s) * 0.8 + lunge * 27; c.rot = s * (-0.15 + Math.sin(t * 1.1) * 0.15); }
    const f = Math.round(t * 60); if (old && t > 8 && f % 330 === 0) for (const s of [-1, 0, 1]) v.beam(clamp(v.player.x + s * 6, 11.5), -60, 1.2, 0.5, 1.5);
    if (phase === 1 && claws.every(c => c.dead)) { phase = 2; eye.invulnerable = false; eye.fire = core; eye.fireAt = eye.t + 1.5; v.clear(); v.events.push({ type: 'bossphase', phase: 2 }, { type: 'message', title: open }); v.drop('repair', body.x, eye.z + 2, 0); }
    if (phase === 2) {
      if (eye.dead) return true; const n = Math.floor(eye.t / 7);
      if (n !== Math.floor((eye.t - STEP) / 7)) for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1; helper(v, i < 2 ? (old ? 'urchin' : 'spore') : 'wasp', s * 9, -55 - i * 2, i < 2 ? drift(13) : path([[s * 16, -30], [s * 9, -18], [s * 2, -8], [-s * 8, 4], [-s * 14, 18]], 3.6)); }
    } return false;
  } };
};

// ------------------------------------------------------------------- Hafgufa
/** The last one: arms, then eyes, then the heart behind the open maw. */
export const hafgufa = (title: string) => (w: World): Boss => {
  w.herald(title); const body = mk(w, 'hafgufa', 1e6, { cash: 0 }), arms = [0, 1, 2, 3].map(i => { const a = mk(w, 'tentacle', 190, { cash: 150 }); a.variant = i; return a; }), eyes: Enemy[] = []; let heart: Enemy | undefined, phase = 1, since = 0;
  body.invulnerable = true; body.counts = false; w.total--; const share = (l: Enemy[]) => ({ l: (left(l[0]) + left(l[l.length === 4 ? 1 : 2])) / 2, r: (left(l[l.length - 1]) + left(l[l.length - 2])) / 2, open: false });
  const enter = (v: World, p: number, say: string) => { phase = p; since = 0; v.clear(); v.events.push({ type: 'bossphase', phase: 2 }, { type: 'message', title: say }); v.drop('repair', body.x, body.z + 9, 0); v.drop(p === 2 ? 'power' : 'shield', body.x + 3, body.z + 9, 0); };
  return { t: 0, dying: false, deadT: 0, lead: body, bar: () => (phase === 1 ? share(arms) : phase === 2 ? share(eyes) : { l: left(heart!), r: left(heart!), open: true }), step(v) {
    const t = (this.t += STEP), k = ease(t / 6), f = Math.round(t * 60); since += STEP; body.z = -95 + 61 * k + Math.sin(t * 0.5) * 1; body.x = Math.sin(t * 0.3) * 2 * k; body.tilt = Math.sin(t * 0.3) * 0.03; body.variant = phase === 3 ? 1 : 0;
    if (phase === 1) {
      arms.forEach((a, i) => { if (a.dead) return; const s = i < 2 ? -1 : 1, outer = i === 0 || i === 3, u = (t * 0.55 + [0, 0.5, 0.75, 0.25][i] * TAU) % TAU, strike = t > 8 ? Math.max(0, Math.sin(u) - 0.6) * 2.5 : 0; const x = body.x + s * (outer ? 11 : 5.5) + Math.sin(t * 1.3 + i) * 1.4; a.x = x + (strike ? (a.x0 - x) * strike * 0.8 : 0); if (!strike) a.x0 = clamp(v.player.x, 10); a.z = body.z + (outer ? 11 : 14) + strike * 23; a.rot = s * 0.25 * (1 - strike);
        if (t > 7 && (f + i * 37) % 150 === 0) v.aimed(a, sp(v, 10.5), 5, 0.2); }); if (t > 9 && f % 330 === 0) hail(1, 6.4, 8).run!(v, body, 0);
      if (arms.every(a => a.dead)) { enter(v, 2, 'It is looking at you'); for (let i = 0; i < 6; i++) { const e = mk(v, 'hafeye', 105, { cash: 90, x: body.x, z: body.z }); e.variant = i; eyes.push(e); } }
    } else if (phase === 2) {
      const live = eyes.filter(e => !e.dead); eyes.forEach((e, i) => { e.x = body.x + [-9.5, -6.2, -2.4, 2.4, 6.2, 9.5][i]; e.z = body.z + [7, 9.3, 10.8, 10.8, 9.3, 7][i]; if (e.dead || since < 2) return; const g = f + i * 40; if (g % 240 < 96 && g % 8 === 0) v.shot(e.x, e.z, Math.sin(g * 0.06) * 0.9, sp(v, 8.5), true); if (g % 240 === 150) v.aimed(e, sp(v, 11.5), 3, 0.16); });
      if (since > 3 && f % 260 === 0) for (let i = 0; i < 3; i++) v.beam(i ? -11 + v.rnd() * 22 : clamp(v.player.x, 11), -60, 1.1, 0.45, 1.5); if (!live.length) { enter(v, 3, 'The maw is open'); heart = mk(v, 'heart', 1150, { cash: 1000, x: body.x, z: body.z }); }
    } else {
      const h = heart!; h.x = body.x; h.z = body.z + 7.5; if (h.dead) { v.pull = 0; return true; } const mad = h.hp < h.maxHp * 0.45, c = Math.floor(since * 60) % 900; v.pull = since > 3 && c > 560 && c < 800 ? -5.5 : 0; // it breathes in
      if (since > 2) { if (c < 260 && c % 9 === 0) spiral(mad ? 5 : 4, 1, 0.21, 7.4).run!(v, h, c / 9); else if (c > 290 && c < 540 && c % 50 === 0) v.aimed(h, sp(v, 11.5), mad ? 9 : 7, 0.15); else if (c > 560 && c < 800 && c % 40 === 0) v.ring(h, mad ? 20 : 16, sp(v, 6.5), c); else if (c === 830) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) helper(v, 'tick', s * (4 + i * 3), body.z + 4, dive(sp(v, 13), 6)); if (mad && c % 300 === 150) v.beam(clamp(v.player.x, 11), -60, 1, 0.5, 1.6); }
    } return false;
  } };
};
