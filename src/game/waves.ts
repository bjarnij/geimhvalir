import type { Enemy, EnemyKind, FirePattern, Move, PickupKind } from './types.ts';
import type { Boss } from './bosses.ts';
import type { World } from './world.ts';

export type Zone = 'open' | 'belt' | 'ribs' | 'ice' | 'wreck' | 'nest' | 'flesh' | 'teeth';
export type Theme = 'ember' | 'ice' | 'toxic' | 'blood' | 'abyss' | 'gold' | 'storm' | 'living' | 'bone' | 'maw';
export interface Spawn { at: number; kind: EnemyKind; x: number; z?: number; move: Move; fire?: FirePattern; drop?: PickupKind; scale?: number; group?: number; variant?: number; hp?: number; cash?: number; elite?: boolean; counts?: boolean; onDeath?: (w: World, e: Enemy) => void; fixed?: boolean }
export type Cue = { at: number } & ({ cue: 'message'; title: string } | { cue: 'dock' } | { cue: 'boss'; make: (w: World) => Boss } | { cue: 'zone'; zone: Zone } | { cue: 'wind'; x: number } | { cue: 'do'; run: (w: World) => void });
/** `line` is told before the level, `after` once it is won. */
export interface LevelInfo { id: number; name: string; meaning: string; line: string; after: string; theme: Theme; zone: Zone; dark?: boolean; /** Fine tuning found with `pnpm bot curve`: above 1 is tougher and fires more often. */ edge?: number; /** Pays this many times the usual crystals. */ rich?: number }
export interface Level extends LevelInfo { spawns: Spawn[]; cues: Cue[]; length: number; d: number; tough: number; bite: number; pay: number }
export interface LevelDef extends LevelInfo { build(seed?: number): Level }

const TAU = Math.PI * 2, DT = 1 / 60;
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
export const random = (seed: number) => { let s = (seed * 2654435761 + 977) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ------------------------------------------------------------------ movement
export const drift = (speed = 7): Move => (t, e) => { e.z = e.z0 + speed * t; e.x = e.x0; };
export const sine = (speed: number, amp: number, period: number, phase = 0): Move => (t, e) => {
  e.z = e.z0 + speed * t; e.x = e.x0 + amp * Math.sin(TAU * (t / period + phase)); e.tilt = -Math.cos(TAU * (t / period + phase)) * 0.45;
};
/** Fly in to `z`, hold there swaying, then leave past the player. */
export const hold = (z: number, stay: number, sway = 2, inTime = 2.6): Move => (t, e) => {
  const k = ease(t / inTime), out = Math.max(0, t - inTime - stay);
  e.z = e.z0 + (z - e.z0) * k + out * out * 5; e.x = e.x0 + Math.sin(t * 0.9) * sway * k; e.tilt = -Math.cos(t * 0.9) * 0.2 * k;
};
/** A smooth curve through the given points, taking `dur` seconds. */
export const path = (pts: [number, number][], dur: number): Move => (t, e) => {
  const at = (u: number): [number, number] => {
    const f = Math.min(pts.length - 1.0001, Math.max(0, u * (pts.length - 1))), i = Math.floor(f), k = f - i;
    const p = (j: number) => pts[Math.min(pts.length - 1, Math.max(0, j))];
    const c = (a: number) => { const [p0, p1, p2, p3] = [p(i - 1)[a], p(i)[a], p(i + 1)[a], p(i + 2)[a]]; return 0.5 * (2 * p1 + (p2 - p0) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k * k + (3 * p1 - p0 - 3 * p2 + p3) * k * k * k); };
    return [c(0), c(1)];
  };
  const u = t / dur, [x, z] = at(u), [x2, z2] = at(u + 0.01);
  if (u >= 1) { e.z += 0.4; return; }
  e.x = x; e.z = z; e.rot = Math.atan2(x2 - x, z2 - z); e.tilt = Math.max(-0.7, Math.min(0.7, (x2 - x) * -2));
};
/** Falls towards the player, steering until it is too close to turn. */
export const dive = (speed: number, turn = 5): Move => (_, e, w) => {
  const p = w.player; let vx = 0; if (e.z < p.z - 5) vx = clamp((p.x - e.x) * 1.3, turn); e.x += vx * DT; e.z += speed * DT; e.rot = Math.atan2(vx, speed); e.tilt = -vx * 0.08;
};
/** Vanishes and comes back somewhere else. Untouchable while it is gone. */
const haunt = (stays: number, every = 2.8): Move => (t, e) => {
  const i = Math.floor(t / every), u = t - i * every, h = (k: number) => { const s = Math.sin((e.id * 7 + i) * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
  if (i >= stays) { e.dead = true; return; } e.x = -9 + h(1) * 18; e.z = -26 + h(2) * 11; e.hidden = u < 0.45 ? 1 - u / 0.45 : u > every - 0.4 ? (u - every + 0.4) / 0.4 : 0; e.tilt = Math.sin(t * 2) * 0.15;
};
/** Holds the line above the player and follows sideways, but stands still while its beam burns. */
const stalk = (z: number, stay: number, speed: number): Move => (t, e, w) => {
  const k = ease(t / 2.4), out = Math.max(0, t - 2.4 - stay); e.z = e.z0 + (z - e.z0) * k + out * out * 5; if (!w.beams.some(b => b.owner === e)) { const v = clamp((w.player.x - e.x) * 1.5, speed); e.x += v * DT; e.tilt = -v * 0.08; }
};
/** Takes aim, shakes, then cuts straight through the lane and comes round again. */
const reap = (z: number, dives: number): Move => {
  let lock = 0; const P = 4.4; return (t, e, w) => {
    if (t < 2.2) { e.z = e.z0 + (z - e.z0) * ease(t / 2.2); return; } const s = t - 2.2, i = Math.floor(s / P), u = s - i * P; if (i >= dives) { e.z -= 30 * DT; if (e.z < -60) e.dead = true; return; }
    if (u < 1.5) { e.z = i && u < 0.9 ? -62 + (z + 62) * ease(u / 0.9) : z; e.x += clamp((w.player.x - e.x) * 2, 7) * DT; lock = e.x; e.fireAt = e.t + 1.5 - u + 0.7; }
    else if (u < 2.2) { e.x = lock + Math.sin(u * 70) * 0.14; e.fireAt = e.t + 2.2 - u; } else if (u < 3.3) { e.x = lock; e.z = z + (15 - z) * ((u - 2.2) / 1.1) ** 1.4; } else { e.z = -62; e.x = clamp(w.player.x, 9); }
  };
};

export const flip = (pts: [number, number][]): [number, number][] => pts.map(([x, z]) => [-x, z]);
export const SHAPES = {
  swoop: [[-15, -46], [-9, -28], [2, -17], [8, -9], [4, -1], [-6, 5], [-16, 14]], loop: [[7, -60], [7, -30], [4, -14], [-3, -10], [-6, -18], [0, -26], [7, -18], [9, -4], [9, 18]],
  cross: [[-17, -30], [-8, -24], [0, -20], [8, -16], [18, -12]], hook: [[-10, -62], [-10, -30], [-9, -12], [-2, -6], [4, -14], [3, -30], [-4, -42], [-10, -62]], weave: [[0, -62], [-9, -40], [9, -28], [-9, -16], [9, -6], [0, 18]],
  snake: [[-8, -64], [-8, -40], [6, -30], [9, -20], [0, -14], [-9, -18], [-6, -28], [6, -26], [9, -12], [0, -5], [-9, -9], [-8, -24], [4, -30], [9, -18], [7, 0], [5, 20]],
} satisfies Record<string, [number, number][]>;
export type Shape = keyof typeof SHAPES;

// ---------------------------------------------------------------- firing
export const aimed = (first: number, every: number, speed = 11, n = 1, spread = 0.2): FirePattern => ({ first, every, run: (w, e) => w.aimed(e, speed, n, spread) });
export const ring = (first: number, every: number, n: number, speed = 8): FirePattern => ({ first, every, run: (w, e, i) => w.ring(e, n, speed, (i % 2) * (Math.PI / n)) });

// What a few creatures do when they die
const burst = (n: number, speed: number) => (w: World, e: Enemy) => { if (e.z > -46 && !w.scorched) w.ring(e, n, speed, e.id); };
const hatch = (n: number, speed: number) => (w: World, e: Enemy) => { if (!w.scorched) for (let i = 0; i < n; i++) w.spawn({ at: 0, kind: 'tick', x: e.x + (i - (n - 1) / 2) * 1.6, z: e.z, move: dive(speed), counts: false, cash: 0 }); };
export const split = (left: number, hp: number, speed: number) => (w: World, e: Enemy) => {
  if (left > 0) for (const s of [-1, 1]) w.spawn({ at: 0, kind: 'leech', x: e.x + s, z: e.z, scale: e.scale * 0.72, hp: hp / 2, cash: Math.round(e.cash / 2), counts: false, onDeath: split(left - 1, hp / 2, speed), move: (t, c) => { c.z = c.z0 + speed * t; c.x = c.x0 + s * Math.min(3.4, t * 7) + Math.sin(t * 2.4) * s * 1.2; c.tilt = Math.sin(t * 5) * 0.3; } });
};

/** Writes a level as a timeline. Every wave starts at `t` and moves `t` on by the pause that should follow it. */
export class Builder {
  t = 2.5; d: number; rnd: () => number; spawns: Spawn[] = []; cues: Cue[] = []; private group = 0;
  private edge: number;
  constructor(d: number, rnd: () => number, edge = 1) { this.d = d; this.rnd = rnd; this.edge = edge; }
  /** Later levels shoot faster and more often. */
  sp(v: number) { return v * (1 + 0.34 * this.d); } ev(v: number) { return (v * (1 - 0.42 * this.d)) / this.edge ** 0.7; }
  pick<T>(...o: T[]): T { return o[Math.floor(this.rnd() * o.length)]; } side() { return this.rnd() < 0.5 ? -1 : 1; }
  wait(s: number) { this.t += s; return this; }
  add(s: Omit<Spawn, 'at'> & { at?: number }) { this.spawns.push({ at: this.t, ...s }); }
  say(title: string) { this.cues.push({ at: this.t, cue: 'message', title }); }
  zone(zone: Zone) { this.cues.push({ at: this.t, cue: 'zone', zone }); }
  /** A current that pushes the ship sideways. */
  wind(x: number) { this.cues.push({ at: this.t, cue: 'wind', x }); }
  dock(zone: Zone) { this.t += 4; this.cues.push({ at: this.t, cue: 'dock' }); this.t += 0.2; this.zone(zone); this.t += 2; }
  boss(make: (w: World) => Boss) { this.t += 6; this.cues.push({ at: this.t, cue: 'wind', x: 0 }, { at: this.t, cue: 'boss', make }); }
  private xs(n: number, w = 9) { return n === 1 ? [0] : Array.from({ length: n }, (_, i) => -w + (2 * w * i) / (n - 1)); }
  private line(kind: EnemyKind, n: number, make: (i: number, x: number) => Partial<Spawn> & { move: Move }, drop?: PickupKind, w = 9) { const group = ++this.group; this.xs(n, w).forEach((x, i) => this.add({ kind, x, group, drop, ...make(i, x) })); }

  spores(n: number, drop?: PickupKind, pause = 3) { this.line('spore', n, i => ({ move: sine(this.sp(11), 1.7, 2.8), fire: this.d > 0.12 && i % 2 ? aimed(2.4, this.ev(4), this.sp(9)) : undefined }), drop, 9.5); this.t += pause; }
  /** Wasps in single file along a curve. `side` -1 mirrors it, 0 sends one file down each side. */
  wasps(shape: Shape, n: number, drop?: PickupKind, side = 1, pause = 3.6) {
    const dur = { swoop: 4.2, loop: 5.6, cross: 3, hook: 5.4, weave: 6, snake: 14 }[shape] * (1 - 0.15 * this.d);
    for (const s of side ? [side] : [1, -1]) { const group = ++this.group, pts = SHAPES[shape] as [number, number][]; for (let i = 0; i < n; i++) this.add({ at: this.t + i * 0.3, kind: 'wasp', x: 0, group, drop: s === (side || 1) ? drop : 'crystal', move: path(s < 0 ? flip(pts) : pts, dur), fire: i % (this.d > 0.5 ? 2 : 3) === 1 ? aimed(1.3 + this.rnd() * 0.5, 9, this.sp(11.5)) : undefined }); }
    this.t += pause + n * 0.12;
  }
  mantas(n: number, drop?: PickupKind, pause = 5) { this.line('manta', n, i => ({ move: hold(-21 + (i % 2) * 3, 5, 2.4), fire: aimed(2.9 + i * 0.15, this.ev(1.6), this.sp(11), this.d > 0.3 ? 2 : 1, 0.16) }), drop, n > 3 ? 9 : 7); this.t += pause; }
  polyps(n: number, drop?: PickupKind, pause = 4) { this.line('polyp', n, i => ({ move: drift(6.8 + this.d * 1.6), fire: i % 2 ? ring(3.4, this.ev(1.8), 8 + Math.round(this.d * 6), this.sp(7.2)) : aimed(3.3, this.ev(1.4), this.sp(10.5)) }), drop, 8); this.t += pause; }
  nautilus(n: number, drop?: PickupKind, pause = 8) { this.line('nautilus', n, () => ({ move: hold(-20, 9, n > 1 ? 2 : 5), fire: { first: 3.1, every: this.ev(1.5), run: (w, e, k) => (k % 3 === 2 ? w.ring(e, 12 + Math.round(this.d * 8), this.sp(7), k * 0.2) : w.aimed(e, this.sp(11), 3, 0.21)) } }), drop, 7); this.t += pause; }
  centipede(n: number, drop?: PickupKind, side = 1, dur = 17, pause = 9) { const group = ++this.group, pts = SHAPES.snake as [number, number][]; for (let i = 0; i < n; i++) this.add({ at: this.t + i * 0.17, kind: i ? 'centiseg' : 'centihead', x: 0, group, drop, move: path(side < 0 ? flip(pts) : pts, dur), fire: i === 0 ? aimed(3, this.ev(1.5), this.sp(11), 3, 0.24) : i % 4 === 0 ? aimed(3.4 + i * 0.2, this.ev(3.4), this.sp(9)) : undefined }); this.t += pause; }
  rocks(secs: number, every: number, speed = 9) { for (let t = 0; t < secs; t += every) this.add({ at: this.t + t, kind: 'rock', x: -11 + this.rnd() * 22, move: drift(speed + this.rnd() * 4), scale: 0.8 + this.rnd() * 1.1, variant: Math.floor(this.rnd() * 3) }); }
  /** Drifting mines: shooting one lets its spines go in a ring, so pick when. */
  urchins(n: number, drop?: PickupKind, pause = 3.6) { this.line('urchin', n, (_, x) => ({ x: x + (this.rnd() - 0.5) * 2, move: drift(6.5 + this.rnd() * 2.5), onDeath: burst(8 + Math.round(this.d * 7), this.sp(6.8)) }), drop, 9.5); this.t += pause; }
  jellies(n: number, drop?: PickupKind, pause = 4.5) { this.line('jelly', n, i => ({ move: sine(4.8 + this.d * 2, 2.6, 5, i * 0.31), fire: { first: 3.4 + (i % 2) * 0.6, every: this.ev(1.7), run: (w, e) => { for (const a of this.d > 0.45 ? [-0.6, -0.3, 0, 0.3, 0.6] : [-0.38, 0, 0.38]) w.shot(e.x, e.z, a, this.sp(7.5), true); } } }), drop, 8); this.t += pause; }
  ticks(n: number, secs: number, drop?: PickupKind, pause = secs + 0.8) { const group = ++this.group; for (let i = 0; i < n; i++) this.add({ at: this.t + (secs * i) / n, kind: 'tick', x: -10 + this.rnd() * 20, z: -58, group, drop, move: dive(this.sp(17)), fixed: true }); this.t += pause; }
  broods(n: number, drop?: PickupKind, pause = 7) { this.line('brood', n, i => ({ move: hold(-23, 13, 1), onDeath: hatch(3, this.sp(15)), fire: { first: 3 + i * 0.5, every: this.ev(1.9), run: (w, e) => w.spawn({ at: 0, kind: 'tick', x: e.x, z: e.z + 1, move: dive(this.sp(14), 7), counts: false, cash: 1 }) } }), drop, 7); this.t += pause; }
  /** Armoured: shots bounce off until it opens up to fire. */
  crabs(n: number, drop?: PickupKind, pause = 7) {
    this.line('crab', n, i => { const go = hold(-19, 14, 3.5, 2.8), P = 3.6, o = i * 0.6; return { move: (t, e, w) => { go(t, e, w); const u = (t + o) % P; e.guard = u > 1.7 ? 0 : 0.92; }, fire: { first: P - o + 1.9, every: P / 2 / 3, run: (w, e, k) => { if (!e.guard) w.aimed(e, this.sp(10.5), k % 3 === 1 ? 4 : 3, 0.24); } } }; }, drop, 7); this.t += pause;
  }
  leeches(n: number, drop?: PickupKind, splits = 2, pause = 4.5) { this.line('leech', n, (_, x) => ({ move: sine(6 + this.d * 1.5, 2.2, 3.4, x), scale: 1.25, onDeath: split(splits, 26 * this.tough, 7.5), fire: aimed(3, this.ev(2.6), this.sp(9.5)) }), drop, 7.5); this.t += pause; }
  wraiths(n: number, drop?: PickupKind, pause = 6) { this.line('wraith', n, i => ({ x: i, move: haunt(5), fixed: true, fire: { first: 1.1, every: 2.8, run: (w, e, k) => (k % 2 ? w.ring(e, 10 + Math.round(this.d * 5), this.sp(7.5)) : w.aimed(e, this.sp(12), 3 + Math.round(this.d * 2), 0.17)) } }), drop, 8); this.t += pause; }
  /** Beam guns: a thin line shows where the beam will burn. */
  lancers(n: number, drop?: PickupKind, pause = 6) { this.line('lancer', n, i => ({ move: stalk(-24 + (i % 2) * 2.5, 11, 3 + this.d * 2.5), fixed: true, fire: { first: 2.8 + i * 1.1, every: this.ev(3.4), run: (w, e) => w.beam(e.x, e.z + 1.2, 1 - 0.2 * this.d, 0.7, 1.1, e) } }), drop, 8); this.t += pause; }
  seers(n: number, drop?: PickupKind, pause = 9) { this.line('seer', n, i => ({ move: hold(-20, 11, 2), fire: { first: 2.9, every: 0.13, run: (w, e, k) => { const c = k % 44; if (c < 26) for (const a of [0, Math.PI, ...(this.d > 0.75 ? [Math.PI / 2, -Math.PI / 2] : [])]) w.shot(e.x, e.z, a + k * (i % 2 ? -0.23 : 0.23), this.sp(7), true); else if (c === 34) w.aimed(e, this.sp(12), 5, 0.15); } } }), drop, 6.5); this.t += pause; }
  reapers(n: number, drop?: PickupKind, pause = 9) { const group = ++this.group; this.xs(n, 7).forEach((x, i) => this.add({ at: this.t + i * 2.1, kind: 'reaper', x, group, drop, move: reap(-20, 3), fixed: true, fire: { first: 99, every: 9, run: (w, e) => w.aimed(e, this.sp(10), 3, 0.3) } })); this.t += pause; }
  /** A wall of teeth with one way through. */
  gate(gap: number, width = 5.6, speed = 8.5, pause = 3) { const group = ++this.group; for (let x = -12.6; x <= 12.7; x += 2.1) if (Math.abs(x - gap) > width / 2) this.add({ kind: 'tooth', x, group, move: drift(speed), counts: false }); this.t += pause; }
  /** Lightning: lines show where it will strike, and one is always close to you. */
  storm(secs: number, every: number, n = 2) { for (let t = 0; t < secs; t += every) this.cues.push({ at: this.t + t, cue: 'do', run: w => { for (let i = 0; i < n; i++) w.beam(i ? -11 + w.rnd() * 22 : clamp(w.player.x + (w.rnd() - 0.5) * 3, 11), -60, 1.15 - this.d * 0.2, 0.3, 1.3); } }); }
  get tough() { return tough(this.d) * this.edge; }
}
export const tough = (d: number) => 1 + 11 * d ** 1.12;

/** Reshuffles a level you have already beaten: same waves and rhythm, different details. */
function vary(l: Level, rnd: () => number) {
  const mirror = new Map<number, boolean>(), half = l.cues.find(c => c.cue === 'dock')?.at ?? l.length / 2, plain = new Set<EnemyKind>(['spore', 'wasp', 'manta', 'polyp', 'urchin', 'jelly', 'crab', 'lancer', 'leech']);
  for (const s of l.spawns) {
    if (s.kind === 'rock') { s.x = -11 + rnd() * 22; continue; } if (s.fixed || !s.group) continue;
    if (!mirror.has(s.group)) mirror.set(s.group, rnd() < 0.5); if (mirror.get(s.group)) { const go = s.move; s.x *= -1; const x0 = -s.x; s.move = (t, e, w) => { e.x *= -1; e.x0 = x0; go(t, e, w); e.x *= -1; e.rot *= -1; e.tilt *= -1; }; }
    if (plain.has(s.kind) && rnd() < 0.05) s.elite = true;
  }
  for (const [a, b] of [[0, half], [half, 1e9]]) { // pickups change places within each half, so there are always as many
    const groups = [...new Map(l.spawns.filter(s => s.drop && s.at >= a && s.at < b).map(s => [s.group, s.drop])).entries()], drops = groups.map(g => g[1]); for (let i = drops.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [drops[i], drops[j]] = [drops[j], drops[i]]; }
    const to = new Map(groups.map((g, i) => [g[0], drops[i]])); for (const s of l.spawns) if (s.drop && to.has(s.group)) s.drop = to.get(s.group);
    if (rnd() < 0.75) { const at = a + 12 + rnd() * (Math.min(b, l.length) - a - 24), pts = SHAPES.cross as [number, number][]; l.spawns.push({ at, kind: 'manta', x: 0, elite: true, cash: 45, counts: false, move: path(rnd() < 0.5 ? pts : flip(pts), 5.5) }); }
  }
}

/** Fires a dart instead of every `n`th volley. */
const darts = (f: FirePattern, n: number, speed: number, pair: boolean): FirePattern => ({ ...f, run: (w, e, i) => { if (i % n !== n - 1) return f.run(w, e, i); w.dart(e, speed); if (pair) w.dart(e, speed, 0); } });
const TIMED = new Set<EnemyKind>(['wraith', 'crab', 'seer', 'reaper', 'lancer', 'brood']);
/** How eagerly creatures shoot, the same for every level: sooner, more often, some with darts, and fewer that never shoot. */
function arm(l: Level) {
  const v = 19 * (1 + 0.25 * l.d), quiet = 22 * (1 - l.d); let n = 0;
  for (const s of l.spawns) {
    const small = s.kind === 'wasp' || s.kind === 'spore'; if (small) n++;
    if (s.fire && !TIMED.has(s.kind)) s.fire = { ...s.fire, first: s.fire.first * 0.8, every: s.fire.every * (l.id === 1 ? 0.8 : 0.68) };
    else if (small && !s.fire && s.at > quiet && n % (l.d > 0.4 ? 2 : 3) === 0) s.fire = s.kind === 'wasp' ? { first: 1.2, every: 2.2, run: (w, e) => w.dart(e, v) } : aimed(1.9, 2.4, 10 * (1 + 0.34 * l.d));
    if (s.fire && ['manta', 'centihead', 'nautilus', 'polyp'].includes(s.kind)) s.fire = darts(s.fire, 3, v, l.d > 0.3); else if (s.fire && s.kind === 'wasp' && n % 2) s.fire = darts(s.fire, 1, v, false);
  }
}

/** The scripts say where a power-up fits; this decides how many really appear: one of `n`, always starting with the first. Repairs and shields are counted together. */
const RARE: Partial<Record<PickupKind, number>> = { power: 4, repair: 3, shield: 3 };
function thin(l: Level) {
  const seen: Partial<Record<PickupKind, number>> = {}, gone = new Set<number>(), met = new Set<number>();
  for (const s of [...l.spawns].sort((a, b) => a.at - b.at)) { const n = s.drop && RARE[s.drop]; if (!n || !s.group || met.has(s.group)) continue; met.add(s.group); const as = s.drop === 'shield' ? 'repair' : s.drop!, i = seen[as] ?? 0; seen[as] = i + 1; if (i % n) gone.add(s.group); }
  for (const s of l.spawns) if (s.group && gone.has(s.group)) s.drop = undefined;
}
/** Only the last level of an act stops at the hangar on the way, to get ready for its boss. */
const stops = (id: number) => id % 5 === 0;

export const LEVELS_TOTAL = 20;
export function level(info: LevelInfo, script: (b: Builder) => void): LevelDef {
  const def: LevelDef = { ...info, build(seed = 0) {
    const d = (info.id - 1) / (LEVELS_TOTAL - 1), b = new Builder(d, random(info.id * 101 + seed * 7919), def.edge); script(b);
    const l: Level = { ...info, spawns: b.spawns, cues: b.cues, length: b.t, d, tough: b.tough, bite: 1 + 0.75 * d, pay: (1 + 0.15 * d) * (info.rich ?? 1) }; arm(l); thin(l); if (seed) vary(l, random(seed * 31 + info.id));
    if (!stops(info.id)) l.cues = l.cues.filter(c => c.cue !== 'dock');
    l.spawns.sort((x, y) => x.at - y.at); l.cues.sort((x, y) => x.at - y.at); return l;
  } }; return def;
}
