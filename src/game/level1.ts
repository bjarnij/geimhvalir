import type { Enemy, FirePattern, Move, PickupKind, EnemyKind } from './types.ts';

export interface Spawn { at: number; kind: EnemyKind; x: number; z?: number; move: Move; fire?: FirePattern; drop?: PickupKind; scale?: number; group?: number; variant?: number }
export type Cue = { at: number } & ({ cue: 'message'; title: string } | { cue: 'dock' } | { cue: 'boss' });
export interface Level { name: string; subtitle: string; spawns: Spawn[]; cues: Cue[]; length: number }

// ------------------------------------------------------------------ movement
const TAU = Math.PI * 2;
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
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
const flip = (pts: [number, number][]): [number, number][] => pts.map(([x, z]) => [-x, z]);
const SWOOP: [number, number][] = [[-15, -46], [-9, -28], [2, -17], [8, -9], [4, -1], [-6, 5], [-16, 14]];
const LOOP: [number, number][] = [[7, -60], [7, -30], [4, -14], [-3, -10], [-6, -18], [0, -26], [7, -18], [9, -4], [9, 18]];
const CROSS: [number, number][] = [[-17, -30], [-8, -24], [0, -20], [8, -16], [18, -12]];
const SNAKE: [number, number][] = [[-8, -64], [-8, -40], [6, -30], [9, -20], [0, -14], [-9, -18], [-6, -28], [6, -26], [9, -12], [0, -5], [-9, -9], [-8, -24], [4, -30], [9, -18], [7, 0], [5, 20]];

// ---------------------------------------------------------------- firing
const aimed = (first: number, every: number, speed = 11, n = 1, spread = 0.2): FirePattern => ({ first, every, run: (w, e) => w.aimed(e, speed, n, spread) });
const ring = (first: number, every: number, n: number, speed = 8): FirePattern => ({ first, every, run: (w, e, i) => w.ring(e, n, speed, (i % 2) * (Math.PI / n)) });

// ---------------------------------------------------------------- the script
const S: Spawn[] = [];
let group = 0;
type Opt = Partial<Omit<Spawn, 'at' | 'kind' | 'x' | 'move'>>;
const add = (at: number, kind: EnemyKind, x: number, move: Move, o: Opt = {}) => { S.push({ at, kind, x, move, ...o }); };
/** A string of enemies on one path. Kill them all and the last drops `drop`. */
const train = (at: number, n: number, gap: number, kind: EnemyKind, mv: Move, drop?: PickupKind, fire?: (i: number) => FirePattern | undefined, x = 0) => {
  const g = ++group; for (let i = 0; i < n; i++) add(at + i * gap, kind, x, mv, { group: g, drop, fire: fire?.(i) });
};
const row = (at: number, xs: number[], kind: EnemyKind, mv: Move, o: Opt = {}) => { const g = ++group; for (const x of xs) add(at, kind, x, mv, { group: g, ...o }); };
const some = (every: number, f: FirePattern) => (i: number) => (i % every === 1 ? f : undefined);
// Rocks look scattered but are fixed, so the level always plays the same.
const rocks = (from: number, to: number, every: number, speed: number) => {
  let k = Math.round(from * 7);
  for (let t = from; t < to; t += every) { k++; const h = (n: number) => { const s = Math.sin(k * 127.1 + n * 311.7) * 43758.5453; return s - Math.floor(s); };
    add(t, 'rock', -11 + h(1) * 22, drift(speed + h(2) * 4), { scale: 0.8 + h(3) * 1.1, variant: Math.floor(h(4) * 3) }); }
};
const cues: Cue[] = [{ at: 0.6, cue: 'message', title: 'Hvalreki' }];

// 1. Warm-up: nothing shoots at first
row(3, [-6, 0, 6], 'spore', drift(11));
row(5.5, [-9, -3, 3, 9], 'spore', drift(11));
train(8.5, 6, 0.32, 'wasp', path(SWOOP, 4.6), 'power');
train(13, 6, 0.32, 'wasp', path(flip(SWOOP), 4.6), 'crystal');
row(17, [-8, -4, 0, 4, 8], 'spore', sine(11, 2, 3));
train(20.5, 5, 0.45, 'wasp', path(LOOP, 6), 'repair', some(3, aimed(1.6, 9)));
row(25, [-6, 6], 'manta', hold(-20, 5), { fire: aimed(3, 1.7, 10), drop: 'bigcrystal' });
row(29, [-9, -5, 5, 9], 'spore', drift(12));

// 2. Asteroid belt with polyps
cues.push({ at: 33, cue: 'message', title: 'Debris belt' });
rocks(33, 56, 0.95, 8);
row(35, [-5], 'polyp', drift(6.5), { fire: aimed(3.6, 1.6, 10) });
row(39, [6], 'polyp', drift(6.5), { fire: aimed(3.6, 1.6, 10), drop: 'power' });
train(42, 6, 0.3, 'wasp', path(CROSS, 3.2), 'shield');
row(45.5, [-8, 8], 'polyp', drift(6.5), { fire: ring(4, 1.9, 8, 7) });
train(49, 6, 0.3, 'wasp', path(flip(CROSS), 3.2), 'repair');
row(53, [0], 'nautilus', hold(-19, 9, 5), { fire: { first: 3.2, every: 1.5, run: (w, e, n) => (n % 3 === 2 ? w.ring(e, 14, 7) : w.aimed(e, 11, 3, 0.22)) }, drop: 'power' });

// 3. Centipede
cues.push({ at: 67, cue: 'message', title: 'It has legs' });
const centi = (at: number, pts: [number, number][], dur: number, n: number, drop: PickupKind) => {
  const g = ++group; for (let i = 0; i < n; i++) add(at + i * 0.17, i ? 'centiseg' : 'centihead', 0, path(pts, dur), { group: g, drop, fire: i === 0 ? aimed(3, 1.5, 11, 3, 0.24) : i % 4 === 0 ? aimed(3.4 + i * 0.2, 3.4, 9) : undefined });
};
centi(69, SNAKE, 19, 13, 'bigcrystal');
row(74, [-9, 9], 'spore', drift(11)); row(79, [-4, 4], 'spore', drift(11)); row(84, [-9, 0, 9], 'spore', drift(12));

cues.push({ at: 92, cue: 'dock' });

// 4. Into the ribcage: the same creatures, mixed and angrier
cues.push({ at: 93, cue: 'message', title: 'Inside the ribs' });
row(95, [-8, 0, 8], 'manta', hold(-21, 5, 2.5), { fire: aimed(2.9, 1.5, 11), drop: 'power' });
train(99, 8, 0.27, 'wasp', path(SWOOP, 3.9), 'crystal', some(3, aimed(1.3, 9, 12)));
train(101.5, 8, 0.27, 'wasp', path(flip(SWOOP), 3.9), 'repair', some(3, aimed(1.3, 9, 12)));
row(106, [-10, -6, -2, 2, 6, 10], 'spore', sine(12, 1.6, 2.6), { fire: aimed(2.7, 5, 9) });
row(110, [-7, 7], 'nautilus', hold(-20, 9, 2), { fire: { first: 3, every: 1.5, run: (w, e, n) => (n % 2 ? w.ring(e, 12, 7.5, n * 0.2) : w.aimed(e, 12, 3, 0.2)) }, drop: 'bigcrystal' });
train(116, 6, 0.3, 'wasp', path(LOOP, 5), 'nova', some(2, aimed(1.5, 9, 12)));
rocks(121, 134, 0.8, 11);
row(122, [-9, 9], 'polyp', drift(7.5), { fire: aimed(3, 1.1, 11) });
row(126, [-3, 4], 'polyp', drift(7.5), { fire: ring(3.2, 1.6, 10, 7.5), drop: 'shield' });
row(131, [-6, 0, 6], 'manta', hold(-18, 5, 3), { fire: aimed(2.8, 1.35, 11.5, 2, 0.16), drop: 'power' });
centi(137, flip(SNAKE), 16, 15, 'repair');
row(141, [-8, 8], 'spore', sine(12, 2, 3)); row(146, [-5, 5], 'manta', hold(-22, 4), { fire: aimed(3, 1.6, 11) });

cues.push({ at: 157, cue: 'boss' });

export const LEVEL1: Level = { name: 'Hvalreki', subtitle: 'The first stranding', length: 157, spawns: S.sort((a, b) => a.at - b.at), cues: cues.sort((a, b) => a.at - b.at) };

export const bossFire = {
  claw: (side: number): FirePattern => ({ first: 5 + (side > 0 ? 0.9 : 0), every: 1.8, run: (w, e, n) => (n % 4 === 3 ? w.ring(e, 12, 7, n) : w.aimed(e, 11, 3, 0.22)) }),
  core: { first: 0.5, every: 0.16, run: (w, e: Enemy, n: number) => {
    const c = n % 60, hurt = e.hp < e.maxHp * 0.5;
    if (c < 34) { const a = n * 0.31; for (let k = 0; k < (hurt ? 3 : 2); k++) w.shot(e.x, e.z, a + (k * TAU) / (hurt ? 3 : 2), 7.5); }
    else if (c === 42 || c === 50) w.aimed(e, 12, hurt ? 7 : 5, 0.17);
    else if (c === 56 && hurt) w.ring(e, 20, 6.5);
  } } as FirePattern,
};
