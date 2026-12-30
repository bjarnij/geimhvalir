import type { Beam, Body, Bullet, Enemy, EnemyKind, GameEvent, Input, Pickup, PickupKind, Player, Shot } from './types.ts';
import type { Level, Spawn, Zone } from './waves.ts';
import type { Boss } from './bosses.ts';
import type { Loadout } from './upgrades.ts';

export const STEP = 1 / 60;
export const FIELD = { x: 11.5, near: 8.5, far: -13, spawn: -62 };
const MAX_POWER = 3, SHOT_SPEED = 58;
/** Guns bite hardest up close: full damage for the first stretch, then fading with the distance flown. Missiles and the lance keep their strength. */
export const falloff = (s: Shot) => (s.type === 2 ? 1 : 1 - 0.6 * Math.min(1, Math.max(0, (s.age * SHOT_SPEED - 10) / 24)));

interface Def { hp: number; r: number; score: number; cash: number; contact: number }
export const DEFS: Record<EnemyKind, Def> = {
  spore: { hp: 3, r: 1.05, score: 100, cash: 5, contact: 16 }, wasp: { hp: 2, r: 1.05, score: 120, cash: 5, contact: 15 },
  manta: { hp: 16, r: 1.55, score: 400, cash: 25, contact: 30 }, polyp: { hp: 18, r: 1.5, score: 450, cash: 25, contact: 34 },
  nautilus: { hp: 70, r: 1.9, score: 1500, cash: 90, contact: 40 }, rock: { hp: 6, r: 1.0, score: 40, cash: 3, contact: 14 },
  centihead: { hp: 34, r: 1.1, score: 900, cash: 60, contact: 34 }, centiseg: { hp: 9, r: 0.95, score: 150, cash: 9, contact: 26 },
  bossbody: { hp: 1e9, r: 3.1, score: 0, cash: 0, contact: 45 }, bossclaw: { hp: 170, r: 1.9, score: 4000, cash: 150, contact: 40 }, bosscore: { hp: 420, r: 1.45, score: 15000, cash: 500, contact: 45 },
  urchin: { hp: 9, r: 1.15, score: 200, cash: 9, contact: 26 }, jelly: { hp: 20, r: 1.5, score: 450, cash: 22, contact: 26 }, tick: { hp: 2, r: 0.75, score: 90, cash: 4, contact: 14 }, brood: { hp: 46, r: 1.8, score: 1100, cash: 60, contact: 34 },
  crab: { hp: 40, r: 1.75, score: 1200, cash: 60, contact: 36 }, leech: { hp: 26, r: 1.2, score: 500, cash: 24, contact: 26 }, wraith: { hp: 26, r: 1.35, score: 900, cash: 50, contact: 28 }, lancer: { hp: 30, r: 1.3, score: 900, cash: 50, contact: 30 },
  seer: { hp: 80, r: 1.7, score: 1800, cash: 90, contact: 36 }, reaper: { hp: 85, r: 1.6, score: 2000, cash: 100, contact: 40 }, tooth: { hp: 1e9, r: 1.0, score: 0, cash: 0, contact: 26 },
  queen: { hp: 500, r: 2.7, score: 18000, cash: 500, contact: 45 }, hafgufa: { hp: 1e9, r: 6.5, score: 0, cash: 0, contact: 50 }, hafeye: { hp: 100, r: 1.25, score: 4000, cash: 90, contact: 40 }, heart: { hp: 1000, r: 2.1, score: 60000, cash: 1000, contact: 50 }, tentacle: { hp: 190, r: 1.5, score: 5000, cash: 150, contact: 40 },
};

export class World {
  level: Level; loadout: Loadout; time = 0; steps = 0; score = 0; cash = 0; kills = 0; total = 0; hits = 0;
  enemies: Enemy[] = []; shots: Shot[] = []; bullets: Bullet[] = []; pickups: Pickup[] = []; events: GameEvent[] = [];
  player: Player; state: 'play' | 'dock' | 'dead' | 'won' = 'play';
  boss: Boss | null = null; beams: Beam[] = []; zone: Zone; /** sideways current, and the pull towards a mouth */ wind = 0; pull = 0; /** true while a nova burns, so nothing bursts */ scorched = false;
  private si = 0; private ci = 0; private ids = 0; private seed: number; private groups = new Map<number, number>(); private missileSide = 1;

  constructor(level: Level, loadout: Loadout, seed = 0) {
    this.level = level; this.loadout = loadout; this.seed = 1337 + seed * 65537; this.zone = level.zone;
    for (const s of level.spawns) if (s.group) this.groups.set(s.group, (this.groups.get(s.group) ?? 0) + 1);
    const hull = 100 + loadout.hull * 25;
    this.player = { x: 0, y: 0, z: 5, px: 0, py: 0, pz: 5, r: 0.42, dead: false, vx: 0, vz: 0, bank: 0, hull, maxHull: hull, power: 0, novas: 1 + loadout.nova, shield: 0, mercy: 2, gunT: 0, wingT: 0, missileT: 1, podT: 0, lanceT: 1, aegisT: 0 };
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  /** After a shop visit: apply newly bought hull and charges without a free refill of what was used. */
  refit(before: Loadout) {
    const p = this.player, dh = (this.loadout.hull - before.hull) * 25;
    p.maxHull += dh; p.hull = Math.min(p.maxHull, p.hull + dh + p.maxHull * 0.3); p.novas += this.loadout.nova - before.nova; p.mercy = 2; this.state = 'play';
  }

  step(input: Input) {
    this.events.length = 0;
    if (this.state !== 'play') return;
    this.steps++; this.time = this.steps * STEP;
    for (const b of this.beams) b.px = b.x;
    for (const l of [this.enemies, this.shots, this.bullets, this.pickups, [this.player]] as Body[][]) for (const b of l) { b.px = b.x; b.py = b.y; b.pz = b.z; }
    this.script(); this.movePlayer(input); this.fireGuns(); this.moveEnemies(); this.moveShots(); this.moveBeams(); this.collide(); this.movePickups(); this.runBoss();
    const alive = (b: Body) => !b.dead;
    this.enemies = this.enemies.filter(alive); this.shots = this.shots.filter(alive); this.bullets = this.bullets.filter(alive); this.pickups = this.pickups.filter(alive);
  }

  // ------------------------------------------------------------ level script
  private script() {
    const { spawns, cues } = this.level;
    while (this.si < spawns.length && spawns[this.si].at <= this.time) this.spawn(spawns[this.si++]);
    while (this.ci < cues.length && cues[this.ci].at <= this.time) {
      const c = cues[this.ci++];
      if (c.cue === 'message') this.events.push({ type: 'message', title: c.title });
      else if (c.cue === 'zone') this.zone = c.zone; else if (c.cue === 'wind') this.wind = c.x; else if (c.cue === 'do') c.run(this);
      else if (c.cue === 'dock') { this.clear(); this.state = 'dock'; this.events.push({ type: 'dock' }); }
      else this.boss = c.make(this);
    }
  }
  spawn(s: Spawn): Enemy {
    const d = DEFS[s.kind], scale = (s.scale ?? 1) * (s.elite ? 1.25 : 1), z = s.z ?? FIELD.spawn, hp = Math.ceil(s.hp ?? d.hp * (s.kind === 'rock' ? scale * scale * (1 + this.level.d * 2) : d.hp > 1e6 ? 1 : this.level.tough * (s.elite ? 2.5 : 1)));
    const e: Enemy = { id: ++this.ids, kind: s.kind, x: s.x, y: 0, z, px: s.x, py: 0, pz: z, x0: s.x, z0: z, r: d.r * scale, hp, maxHp: hp, t: 0, move: s.move, fire: s.fire ?? null, fireAt: s.fire?.first ?? 0, shots: 0, rot: 0, tilt: 0, scale, flash: 0, variant: s.variant ?? 0, drop: s.drop, cash: (s.cash ?? d.cash) * (s.elite ? 4 : 1), dead: false, invulnerable: s.kind === 'tooth', counts: s.counts ?? s.kind !== 'rock', group: s.group ?? 0, seen: false, guard: 0, hidden: 0, elite: !!s.elite, boss: false, onDeath: s.onDeath };
    if (e.counts) this.total++;
    e.move(0, e, this); e.px = e.x; e.pz = e.z; this.enemies.push(e); return e;
  }

  // ------------------------------------------------------------ player
  private movePlayer(i: Input) {
    const p = this.player, max = 15.5; let tx = i.x, tz = i.z; const m = Math.hypot(tx, tz); if (m > 1) { tx /= m; tz /= m; }
    let gx = tx * max, gz = tz * max;
    if (i.target) { const dx = i.target.x - p.x, dz = i.target.z - p.z, d = Math.hypot(dx, dz), v = Math.min(max * 1.25, d * 11); gx = d > 0.02 ? (dx / d) * v : 0; gz = d > 0.02 ? (dz / d) * v : 0; }
    const k = 1 - Math.exp(-STEP * 16); p.vx += (gx - p.vx) * k; p.vz += (gz - p.vz) * k;
    p.x = Math.max(-FIELD.x, Math.min(FIELD.x, p.x + (p.vx + this.wind) * STEP)); p.z = Math.max(FIELD.far, Math.min(FIELD.near, p.z + (p.vz + this.pull) * STEP));
    p.bank += (-p.vx / max * 0.75 - p.bank) * (1 - Math.exp(-STEP * 9));
    p.mercy = Math.max(0, p.mercy - STEP); p.shield = Math.max(0, p.shield - STEP); if (p.aegisT > 0 && (p.aegisT -= STEP) <= 0) { p.aegisT = 0; this.events.push({ type: 'aegis', x: p.x, z: p.z }); }
    if (i.nova && p.novas > 0) { p.novas--; this.nova(); }
  }
  private nova() {
    const p = this.player; this.events.push({ type: 'nova', x: p.x, z: p.z }); this.clear(); p.mercy = Math.max(p.mercy, 1.2); this.scorched = true;
    for (const e of [...this.enemies]) if (e.z > -45) this.damage(e, 45 * this.level.tough); this.scorched = false;
  }
  private shoot(x: number, z: number, a: number, dmg: number, type: 0 | 1 | 2) {
    const v = type === 2 ? 20 : SHOT_SPEED; this.shots.push({ x, y: 0, z, px: x, py: 0, pz: z, r: type === 2 ? 0.4 : 0.28, vx: Math.sin(a) * v, vz: -Math.cos(a) * v, dmg, age: 0, type, dead: false });
  }
  podPositions(): [number, number][] {
    const p = this.player, n = this.loadout.pods, b = Math.sin(this.time * 2.2) * 0.25;
    if (n > 2) return [[p.x + 2.5, p.z + 0.6 + b], [p.x - 2.5, p.z + 0.6 - b], [p.x + 4.1, p.z + 1.7 - b], [p.x - 4.1, p.z + 1.7 + b]].slice(0, n) as [number, number][];
    return n === 0 ? [] : n === 1 ? [[p.x + 2.5, p.z + 0.6 + b]] : [[p.x + 2.5, p.z + 0.6 + b], [p.x - 2.5, p.z + 0.6 - b]];
  }
  private fireGuns() {
    const p = this.player, L = this.loadout, rate = [1, 1.15, 1.3, 1.5, 1.7, 1.95][L.rate];
    p.gunT -= STEP; p.wingT -= STEP; p.missileT -= STEP; p.podT -= STEP;
    if (!L.wings) p.wingT = 0; if (!L.missiles) p.missileT = 0; if (!L.pods) p.podT = 0; // a gun bought mid-level must not fire everything it missed
    if (p.gunT <= 0) {
      p.gunT += 0.125 / rate; const c = L.cannon, dmg = [1, 1.4, 1.15, 1.4, 1, 1.4, 1.75, 1.8, 2.4][c] * (1 + p.power * 0.2);
      const xs = c > 6 ? [-1.1, -0.75, -0.38, 0, 0.38, 0.75, 1.1] : c < 2 ? [-0.2, 0.2] : c < 4 ? [-0.42, 0, 0.42] : [-0.8, -0.4, 0, 0.4, 0.8];
      for (const x of xs) this.shoot(p.x + x, p.z - 1.5 + Math.abs(x) * 0.8, x * 0.03, dmg, 0);
      if (p.power >= 2) for (const s of [-1, 1]) this.shoot(p.x + s * 0.7, p.z - 0.8, s * 0.07, dmg, 0);
      this.events.push({ type: 'shoot' });
    }
    if (L.wings && p.wingT <= 0) { p.wingT += 0.24 / rate; const d = [0, 1, 1, 1.6, 2.6, 4][L.wings]; for (const s of [-1, 1]) { this.shoot(p.x + s * 1.45, p.z, s * 0.2, d, 1); if (L.wings > 1) this.shoot(p.x + s * 1.45, p.z, s * 0.42, d, 1); } }
    if (L.pods && p.podT <= 0) { p.podT += 0.2 / rate; for (const [x, z] of this.podPositions()) this.shoot(x, z - 0.5, 0, [0, 1, 1.4, 1.8, 2.6][L.pods], 1); }
    if (L.lance && (p.lanceT -= STEP) <= 0) { p.lanceT += 2.6 / rate; const dmg = [0, 16, 30, 52, 85][L.lance], half = 0.55 + L.lance * 0.12; this.events.push({ type: 'lance', x: p.x, z: p.z, level: L.lance }); for (const e of [...this.enemies]) if (e.z < p.z && e.z > -46 && Math.abs(e.x - p.x) < half + e.r) this.damage(e, dmg); }
    if (L.missiles && p.missileT <= 0) { p.missileT += (L.missiles >= 2 ? 1 : 1.6) / rate; for (let k = 0; k < (L.missiles >= 3 ? 4 : 2); k++) { this.missileSide *= -1; this.shoot(p.x + this.missileSide * 0.9, p.z, this.missileSide * (0.7 + (k >> 1) * 0.6), [0, 5, 5, 5, 9, 15][L.missiles], 2); } this.events.push({ type: 'missile' }); }
  }
  hurt(amount: number) {
    const p = this.player; if (p.mercy > 0 || p.dead) return;
    if (p.shield > 0) { this.events.push({ type: 'blocked', x: p.x, z: p.z }); p.mercy = 0.15; return; }
    const every = [0, 22, 15, 10][this.loadout.aegis]; if (every && p.aegisT === 0) { p.aegisT = every; p.mercy = 0.9; this.events.push({ type: 'blocked', x: p.x, z: p.z }); return; }
    amount *= this.level.bite; p.hull -= amount; p.mercy = 0.9; this.hits++; p.power = Math.max(0, p.power - 1);
    this.events.push({ type: 'hurt', x: p.x, z: p.z, amount });
    if (p.hull <= 0) { p.hull = 0; p.dead = true; this.state = 'dead'; this.events.push({ type: 'died', x: p.x, z: p.z }); }
  }

  // ------------------------------------------------------------ enemies
  aimed(e: Enemy, speed: number, count = 1, spread = 0.2) {
    const a = Math.atan2(this.player.x - e.x, this.player.z - e.z); for (let i = 0; i < count; i++) this.shot(e.x, e.z, a + (i - (count - 1) / 2) * spread, speed);
  }
  ring(e: Enemy, n: number, speed: number, offset = 0) { for (let i = 0; i < n; i++) this.shot(e.x, e.z, offset + (i / n) * Math.PI * 2, speed, true); }
  /** angle 0 points straight at the player's side of the field */
  shot(x: number, z: number, a: number, speed: number, big = false, fast = false) {
    const vx = Math.sin(a) * speed, vz = Math.cos(a) * speed; this.bullets.push({ x, y: 0, z, px: x, py: 0, pz: z, r: big ? 0.34 : 0.27, vx, vz, age: 0, big, fast, dead: false });
  }
  /** A fast shot. `lead` 1 aims at where the player will be if they keep going, 0 at where they are. */
  dart(e: Enemy, speed: number, lead = 1, off = 0) {
    const p = this.player, t = (Math.hypot(p.x - e.x, p.z - e.z) / speed) * lead, x = Math.max(-FIELD.x, Math.min(FIELD.x, p.x + p.vx * t)), z = Math.max(FIELD.far, Math.min(FIELD.near, p.z + p.vz * t));
    this.shot(e.x, e.z, Math.atan2(x - e.x, z - e.z) + off, speed, false, true);
  }
  /** Only for a nova, the end of a boss and docking. Anything else must leave shots flying, or they seem to vanish. */
  clear() { for (const b of this.bullets) this.events.push({ type: 'fizzle', x: b.x, z: b.z }); this.bullets = []; this.beams = []; }
  /** `owner` makes the beam follow that enemy, and end with it. */
  beam(x: number, z: number, warn = 1, live = 0.6, w = 1.1, owner?: Enemy) { this.beams.push({ x, px: x, z, w, t: 0, warn, live, owner }); }
  private moveBeams() {
    const p = this.player;
    for (const b of this.beams) {
      const was = b.t; b.t += STEP; if (b.owner) { b.x = b.owner.x; b.z = b.owner.z + b.owner.r * 0.6; if (b.owner.dead) b.t = 99; } if (was < b.warn && b.t >= b.warn) this.events.push({ type: 'beam', x: b.x, z: b.z });
      if (b.t >= b.warn && b.t < b.warn + b.live && p.z > b.z && Math.abs(p.x - b.x) < b.w / 2 + p.r * 0.6) { this.hurt(20); if (p.dead) return; }
    }
    this.beams = this.beams.filter(b => b.t < b.warn + b.live);
  }
  private moveEnemies() {
    for (const e of [...this.enemies]) {
      e.t += STEP; e.flash = Math.max(0, e.flash - STEP * 9); e.move(e.t, e, this);
      if (e.z > -50) e.seen = true;
      // Never fire from off screen or from right on top of the player.
      if (e.fire && !e.dead && e.hidden < 0.5 && e.t >= e.fireAt && e.z > -46 && e.z < this.player.z - 4) { e.fire.run(this, e, e.shots++); e.fireAt += e.fire.every; if (e.fireAt < e.t) e.fireAt = e.t + e.fire.every; if (e.fire.every > 0.3 || e.shots % 3 === 0) this.events.push({ type: 'enemyfire', x: e.x, z: e.z }); }
      if (!e.boss && (e.z > 17 || (e.t > 3 && Math.abs(e.x) > 24))) e.dead = true;
    }
  }
  private damage(e: Enemy, dmg: number) {
    if (e.dead || e.invulnerable || e.hidden > 0.5) return; e.hp -= dmg * (1 - e.guard); e.flash = 1; if (e.hp <= 0) this.kill(e);
  }
  private kill(e: Enemy) {
    e.dead = true; e.onDeath?.(this, e); this.score += DEFS[e.kind].score; if (e.counts) this.kills++;
    this.events.push({ type: 'explode', x: e.x, z: e.z, size: e.r, kind: e.kind, vx: (e.x - e.px) / STEP, vz: (e.z - e.pz) / STEP });
    let cash = Math.round(e.cash * this.level.pay); while (cash > 0) { const big = cash >= 25; const v = big ? 25 : Math.min(5, cash); cash -= v; this.drop(big ? 'bigcrystal' : 'crystal', e.x, e.z, v, true); }
    if (e.group && e.drop) { const left = this.groups.get(e.group)! - 1; this.groups.set(e.group, left); if (left === 0) this.drop(e.drop, e.x, e.z, e.drop === 'bigcrystal' ? 50 : e.drop === 'crystal' ? 20 : 0); }
  }
  drop(kind: PickupKind, x: number, z: number, value: number, burst = false) {
    const a = this.rnd() * Math.PI * 2, v = burst ? 2 + this.rnd() * 5 : 0;
    this.pickups.push({ kind, x, y: 0, z, px: x, py: 0, pz: z, r: 0.5, vx: Math.cos(a) * v, vz: Math.sin(a) * v, age: 0, value, dead: false });
  }

  // ------------------------------------------------------------ projectiles
  private moveShots() {
    for (const s of this.shots) {
      s.age += STEP;
      if (s.type === 2) {
        let best: Enemy | null = null, bd = 1e9; for (const e of this.enemies) if (!e.invulnerable && !e.guard && e.hidden < 0.5 && e.z > -40 && e.z < s.z + 4) { const d = (e.x - s.x) ** 2 + (e.z - s.z) ** 2; if (d < bd) { bd = d; best = e; } }
        const sp = Math.min(38, 14 + s.age * 40); let a = Math.atan2(s.vx, -s.vz);
        if (best) { let da = Math.atan2(best.x - s.x, -(best.z - s.z)) - a; da = Math.atan2(Math.sin(da), Math.cos(da)); a += Math.max(-7 * STEP, Math.min(7 * STEP, da)); }
        s.vx = Math.sin(a) * sp; s.vz = -Math.cos(a) * sp;
      }
      s.x += s.vx * STEP; s.z += s.vz * STEP; if (s.z < -48 || Math.abs(s.x) > 34 || s.age > 3) s.dead = true;
    }
    for (const b of this.bullets) { b.age += STEP; b.x += b.vx * STEP; b.z += b.vz * STEP; if (b.z > 20 || b.z < -75 || Math.abs(b.x) > 46) b.dead = true; /* well outside every camera */ }
  }
  private collide() {
    const p = this.player;
    for (const s of this.shots) for (const e of this.enemies) {
      if (e.dead || s.dead || e.hidden > 0.5) continue;
      // sweep along z so fast shots cannot skip over thin targets
      const r = s.r + e.r, z = Math.max(Math.min(s.z, s.pz), Math.min(Math.max(s.z, s.pz), e.z)); if (Math.abs(e.x - s.x) < r && (e.x - s.x) ** 2 + (e.z - z) ** 2 < r * r) { s.dead = true; this.events.push({ type: 'hit', x: s.x, z: z, heavy: s.type === 2, stopped: e.guard > 0 || e.invulnerable }); this.damage(e, s.dmg * falloff(s)); }
    }
    // while the ship cannot be hurt, shots fly on through it; only a shield soaks them up
    for (const b of this.bullets) if ((b.x - p.x) ** 2 + (b.z - p.z) ** 2 < (b.r + p.r) ** 2 && (p.mercy <= 0 || p.shield > 0)) { b.dead = true; this.hurt(b.big ? 16 : 14); if (p.dead) return; }
    for (const e of this.enemies) if (!e.dead && e.hidden < 0.3 && (e.x - p.x) ** 2 + (e.z - p.z) ** 2 < (e.r * 0.85 + p.r) ** 2) { this.hurt(DEFS[e.kind].contact); this.damage(e, 6 * STEP * 10); if (p.dead) return; }
  }
  private movePickups() {
    const p = this.player, reach = [2.5, 4, 6, 9][this.loadout.magnet];
    for (const c of this.pickups) {
      c.age += STEP; const damp = Math.exp(-STEP * 2.5); c.vx *= damp; c.vz = c.vz * damp + 5 * (1 - damp);
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d < reach && c.age > 0.25) { const pull = 16 + (reach - d) * 4; c.vx = (dx / d) * pull; c.vz = (dz / d) * pull; }
      c.x = Math.max(-FIELD.x - 1, Math.min(FIELD.x + 1, c.x + (c.vx + this.wind * 0.6) * STEP)); c.z += c.vz * STEP;
      if (d < 1.15) { c.dead = true; this.collect(c); } else if (c.z > 14) c.dead = true;
    }
  }
  private collect(c: Pickup) {
    const p = this.player; let value = c.value;
    if (c.kind === 'power') { if (p.power < MAX_POWER) p.power++; else value = 50; } else if (c.kind === 'repair') p.hull = Math.min(p.maxHull, p.hull + 35); else if (c.kind === 'shield') p.shield = 7; else if (c.kind === 'nova') p.novas++;
    this.cash += value; this.score += value * 10; this.events.push({ type: 'pickup', kind: c.kind, x: c.x, z: c.z, value });
  }

  // ------------------------------------------------------------ boss
  herald(title: string) { this.events.push({ type: 'bossin' }, { type: 'message', title }); }
  boom(x: number, z: number, size: number) { this.events.push({ type: 'explode', x, z, size, kind: 'bossclaw', vx: 0, vz: 0 }); }
  private runBoss() {
    const b = this.boss; if (!b) return; const e = b.lead;
    if (!b.dying) {
      // between its own attacks a boss snaps darts at you: one where you are, one where you are heading
      const every = Math.round((2.5 - 1.1 * this.level.d) * 60); if (b.t > 6.5 && this.steps % every === 0 && e.z < this.player.z - 6) { const v = 19 * (1 + 0.2 * this.level.d); this.dart(e, v, 0); this.dart(e, v, 1); if (this.level.d > 0.5) this.dart(e, v, 0.5); this.events.push({ type: 'enemyfire', x: e.x, z: e.z }); }
      if (!b.step(this)) return; b.dying = true; this.clear(); this.pull = 0; for (const o of [...this.enemies]) if (!o.dead && o !== e) { o.onDeath = undefined; o.invulnerable = false; o.guard = o.hidden = 0; this.damage(o, 1e9); } this.events.push({ type: 'bossphase', phase: 3 }); if (!this.enemies.includes(e)) { e.dead = false; this.enemies.push(e); } e.invulnerable = true; e.fire = null; }
    // death throes: it shakes, burns and falls away
    b.deadT += STEP; if (Math.floor(b.deadT * 9) !== Math.floor((b.deadT - STEP) * 9) && b.deadT < 3) this.boom(e.x + (this.rnd() - 0.5) * e.r * 3.5, e.z + (this.rnd() - 0.5) * e.r * 2.6, 1.5 + this.rnd() * 1.5);
    e.tilt = Math.sin(b.deadT * 23) * 0.04; e.y = -b.deadT * b.deadT * 0.6;
    if (b.deadT >= 3 && !e.dead) { e.dead = true; this.boom(e.x, e.z, 7); for (const c of this.pickups) if (c.z > -45) c.age = 1; }
    if (b.deadT >= 6.5) { for (const c of this.pickups) this.cash += c.value; this.pickups = []; this.state = 'won'; this.events.push({ type: 'win' }); }
  }
}
