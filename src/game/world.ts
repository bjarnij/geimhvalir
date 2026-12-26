import type { Body, Bullet, Enemy, EnemyKind, GameEvent, Input, Pickup, PickupKind, Player, Shooter, Shot } from './types.ts';
import { bossFire, drift, path, type Level, type Spawn } from './level1.ts';
import type { Loadout } from './upgrades.ts';

export const STEP = 1 / 60;
export const FIELD = { x: 11.5, near: 8.5, far: -13, spawn: -62 };
const MAX_POWER = 3;

interface Def { hp: number; r: number; score: number; cash: number; contact: number }
export const DEFS: Record<EnemyKind, Def> = {
  spore: { hp: 3, r: 1.05, score: 100, cash: 5, contact: 16 }, wasp: { hp: 2, r: 1.05, score: 120, cash: 5, contact: 15 },
  manta: { hp: 16, r: 1.55, score: 400, cash: 25, contact: 30 }, polyp: { hp: 18, r: 1.5, score: 450, cash: 25, contact: 34 },
  nautilus: { hp: 70, r: 1.9, score: 1500, cash: 90, contact: 40 }, rock: { hp: 6, r: 1.0, score: 40, cash: 3, contact: 14 },
  centihead: { hp: 34, r: 1.1, score: 900, cash: 60, contact: 34 }, centiseg: { hp: 9, r: 0.95, score: 150, cash: 9, contact: 26 },
  bossbody: { hp: 1e9, r: 3.1, score: 0, cash: 0, contact: 45 }, bossclaw: { hp: 170, r: 1.9, score: 4000, cash: 150, contact: 40 }, bosscore: { hp: 420, r: 1.45, score: 15000, cash: 500, contact: 45 },
};

export class World implements Shooter {
  level: Level; loadout: Loadout; time = 0; steps = 0; score = 0; cash = 0; kills = 0; total = 0; hits = 0;
  enemies: Enemy[] = []; shots: Shot[] = []; bullets: Bullet[] = []; pickups: Pickup[] = []; events: GameEvent[] = [];
  player: Player; state: 'play' | 'dock' | 'dead' | 'won' = 'play';
  boss: { t: number; phase: number; deadT: number; core: Enemy; claws: Enemy[]; body: Enemy } | null = null;
  private si = 0; private ci = 0; private ids = 0; private seed = 1337; private groups = new Map<number, number>(); private missileSide = 1;

  constructor(level: Level, loadout: Loadout) {
    this.level = level; this.loadout = loadout;
    for (const s of level.spawns) if (s.group) this.groups.set(s.group, (this.groups.get(s.group) ?? 0) + 1);
    const hull = 100 + loadout.hull * 25;
    this.player = { x: 0, y: 0, z: 5, px: 0, py: 0, pz: 5, r: 0.42, dead: false, vx: 0, vz: 0, bank: 0, hull, maxHull: hull, power: 0, novas: 1 + loadout.nova, shield: 0, mercy: 2, gunT: 0, wingT: 0, missileT: 1, podT: 0 };
  }
  private rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  /** After a shop visit: apply newly bought hull and charges without a free refill of what was used. */
  refit(before: Loadout) {
    const p = this.player, dh = (this.loadout.hull - before.hull) * 25;
    p.maxHull += dh; p.hull = Math.min(p.maxHull, p.hull + dh + p.maxHull * 0.3); p.novas += this.loadout.nova - before.nova; p.mercy = 2; this.state = 'play';
  }

  step(input: Input) {
    this.events.length = 0;
    if (this.state !== 'play') return;
    this.steps++; this.time = this.steps * STEP;
    for (const l of [this.enemies, this.shots, this.bullets, this.pickups, [this.player]] as Body[][]) for (const b of l) { b.px = b.x; b.py = b.y; b.pz = b.z; }
    this.script(); this.movePlayer(input); this.fireGuns(); this.moveEnemies(); this.moveShots(); this.collide(); this.movePickups(); this.runBoss();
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
      else if (c.cue === 'dock') { this.bullets = []; this.state = 'dock'; this.events.push({ type: 'dock' }); }
      else this.startBoss();
    }
  }
  spawn(s: Spawn): Enemy {
    const d = DEFS[s.kind], scale = s.scale ?? 1, z = s.z ?? FIELD.spawn, hp = Math.ceil(d.hp * (s.kind === 'rock' ? scale * scale : 1));
    const e: Enemy = { id: ++this.ids, kind: s.kind, x: s.x, y: 0, z, px: s.x, py: 0, pz: z, x0: s.x, z0: z, r: d.r * scale, hp, maxHp: hp, t: 0, move: s.move, fire: s.fire ?? null, fireAt: s.fire?.first ?? 0, shots: 0, rot: 0, tilt: 0, scale, flash: 0, variant: s.variant ?? 0, drop: s.drop, cash: d.cash, dead: false, invulnerable: false, counts: s.kind !== 'rock', group: s.group ?? 0, seen: false };
    if (e.counts) this.total++;
    e.move(0, e, this); e.px = e.x; e.pz = e.z; this.enemies.push(e); return e;
  }

  // ------------------------------------------------------------ player
  private movePlayer(i: Input) {
    const p = this.player, max = 15.5; let tx = i.x, tz = i.z; const m = Math.hypot(tx, tz); if (m > 1) { tx /= m; tz /= m; }
    let gx = tx * max, gz = tz * max;
    if (i.target) { const dx = i.target.x - p.x, dz = i.target.z - p.z, d = Math.hypot(dx, dz), v = Math.min(max * 1.25, d * 11); gx = d > 0.02 ? (dx / d) * v : 0; gz = d > 0.02 ? (dz / d) * v : 0; }
    const k = 1 - Math.exp(-STEP * 16); p.vx += (gx - p.vx) * k; p.vz += (gz - p.vz) * k;
    p.x = Math.max(-FIELD.x, Math.min(FIELD.x, p.x + p.vx * STEP)); p.z = Math.max(FIELD.far, Math.min(FIELD.near, p.z + p.vz * STEP));
    p.bank += (-p.vx / max * 0.75 - p.bank) * (1 - Math.exp(-STEP * 9));
    p.mercy = Math.max(0, p.mercy - STEP); p.shield = Math.max(0, p.shield - STEP);
    if (i.nova && p.novas > 0) { p.novas--; this.nova(); }
  }
  private nova() {
    const p = this.player; this.events.push({ type: 'nova', x: p.x, z: p.z }); this.bullets = []; p.mercy = Math.max(p.mercy, 1.2);
    for (const e of this.enemies) if (e.z > -45) this.damage(e, 45);
  }
  private shoot(x: number, z: number, a: number, dmg: number, type: 0 | 1 | 2) {
    const v = type === 2 ? 20 : 58; this.shots.push({ x, y: 0, z, px: x, py: 0, pz: z, r: type === 2 ? 0.4 : 0.28, vx: Math.sin(a) * v, vz: -Math.cos(a) * v, dmg, age: 0, type, dead: false });
  }
  podPositions(): [number, number][] {
    const p = this.player, n = this.loadout.pods, b = Math.sin(this.time * 2.2) * 0.25;
    return n === 0 ? [] : n === 1 ? [[p.x + 2.5, p.z + 0.6 + b]] : [[p.x + 2.5, p.z + 0.6 + b], [p.x - 2.5, p.z + 0.6 - b]];
  }
  private fireGuns() {
    const p = this.player, L = this.loadout, rate = [1, 1.15, 1.3, 1.5][L.rate];
    p.gunT -= STEP; p.wingT -= STEP; p.missileT -= STEP; p.podT -= STEP;
    if (!L.wings) p.wingT = 0; if (!L.missiles) p.missileT = 0; if (!L.pods) p.podT = 0; // a gun bought mid-level must not fire everything it missed
    if (p.gunT <= 0) {
      p.gunT += 0.125 / rate; const c = Math.min(5, L.cannon), dmg = 1 + (c % 2) * 0.4 + p.power * 0.25;
      const xs = c < 2 ? [-0.2, 0.2] : c < 4 ? [-0.42, 0, 0.42] : [-0.8, -0.4, 0, 0.4, 0.8];
      for (const x of xs) this.shoot(p.x + x, p.z - 1.5 + Math.abs(x) * 0.8, x * 0.03, dmg, 0);
      if (p.power >= 2) for (const s of [-1, 1]) this.shoot(p.x + s * 0.7, p.z - 0.8, s * 0.07, dmg, 0);
      this.events.push({ type: 'shoot' });
    }
    if (L.wings && p.wingT <= 0) { p.wingT += 0.24 / rate; const d = L.wings === 3 ? 1.6 : 1; for (const s of [-1, 1]) { this.shoot(p.x + s * 1.45, p.z, s * 0.2, d, 1); if (L.wings > 1) this.shoot(p.x + s * 1.45, p.z, s * 0.42, d, 1); } }
    if (L.pods && p.podT <= 0) { p.podT += 0.2 / rate; for (const [x, z] of this.podPositions()) this.shoot(x, z - 0.5, 0, 1, 1); }
    if (L.missiles && p.missileT <= 0) { p.missileT += (L.missiles >= 2 ? 1 : 1.6) / rate; for (let k = 0; k < (L.missiles === 3 ? 4 : 2); k++) { this.missileSide *= -1; this.shoot(p.x + this.missileSide * 0.9, p.z, this.missileSide * (0.7 + (k >> 1) * 0.6), 5, 2); } this.events.push({ type: 'missile' }); }
  }
  hurt(amount: number) {
    const p = this.player; if (p.mercy > 0 || p.dead) return;
    if (p.shield > 0) { this.events.push({ type: 'blocked', x: p.x, z: p.z }); p.mercy = 0.15; return; }
    p.hull -= amount; p.mercy = 0.9; this.hits++; p.power = Math.max(0, p.power - 1);
    this.events.push({ type: 'hurt', x: p.x, z: p.z, amount });
    if (p.hull <= 0) { p.hull = 0; p.dead = true; this.state = 'dead'; this.events.push({ type: 'died', x: p.x, z: p.z }); }
  }

  // ------------------------------------------------------------ enemies
  aimed(e: Enemy, speed: number, count = 1, spread = 0.2) {
    const a = Math.atan2(this.player.x - e.x, this.player.z - e.z); for (let i = 0; i < count; i++) this.shot(e.x, e.z, a + (i - (count - 1) / 2) * spread, speed);
  }
  ring(e: Enemy, n: number, speed: number, offset = 0) { for (let i = 0; i < n; i++) this.shot(e.x, e.z, offset + (i / n) * Math.PI * 2, speed, true); }
  /** angle 0 points straight at the player's side of the field */
  shot(x: number, z: number, a: number, speed: number, big = false) {
    const vx = Math.sin(a) * speed, vz = Math.cos(a) * speed; this.bullets.push({ x, y: 0, z, px: x, py: 0, pz: z, r: big ? 0.34 : 0.27, vx, vz, age: 0, big, dead: false });
  }
  private moveEnemies() {
    for (const e of this.enemies) {
      e.t += STEP; e.flash = Math.max(0, e.flash - STEP * 9); e.move(e.t, e, this);
      if (e.z > -50) e.seen = true;
      // Never fire from off screen or from right on top of the player.
      if (e.fire && e.t >= e.fireAt && e.z > -46 && e.z < this.player.z - 4) { e.fire.run(this, e, e.shots++); e.fireAt += e.fire.every; if (e.fireAt < e.t) e.fireAt = e.t + e.fire.every; if (e.fire.every > 0.3 || e.shots % 3 === 0) this.events.push({ type: 'enemyfire', x: e.x, z: e.z }); }
      if (e.z > 17 || (e.t > 3 && Math.abs(e.x) > 24)) e.dead = true;
    }
  }
  private damage(e: Enemy, dmg: number) {
    if (e.dead || e.invulnerable) return; e.hp -= dmg; e.flash = 1; if (e.hp <= 0) this.kill(e);
  }
  private kill(e: Enemy) {
    e.dead = true; this.score += DEFS[e.kind].score; if (e.counts) this.kills++;
    this.events.push({ type: 'explode', x: e.x, z: e.z, size: e.r, kind: e.kind, vx: (e.x - e.px) / STEP, vz: (e.z - e.pz) / STEP });
    let cash = e.cash; while (cash > 0) { const big = cash >= 25; const v = big ? 25 : Math.min(5, cash); cash -= v; this.drop(big ? 'bigcrystal' : 'crystal', e.x, e.z, v, true); }
    if (e.group && e.drop) { const left = this.groups.get(e.group)! - 1; this.groups.set(e.group, left); if (left === 0) this.drop(e.drop, e.x, e.z, e.drop === 'bigcrystal' ? 50 : e.drop === 'crystal' ? 20 : 0); }
  }
  private drop(kind: PickupKind, x: number, z: number, value: number, burst = false) {
    const a = this.rnd() * Math.PI * 2, v = burst ? 2 + this.rnd() * 5 : 0;
    this.pickups.push({ kind, x, y: 0, z, px: x, py: 0, pz: z, r: 0.5, vx: Math.cos(a) * v, vz: Math.sin(a) * v, age: 0, value, dead: false });
  }

  // ------------------------------------------------------------ projectiles
  private moveShots() {
    for (const s of this.shots) {
      s.age += STEP;
      if (s.type === 2) {
        let best: Enemy | null = null, bd = 1e9; for (const e of this.enemies) if (!e.invulnerable && e.z > -40 && e.z < s.z + 4) { const d = (e.x - s.x) ** 2 + (e.z - s.z) ** 2; if (d < bd) { bd = d; best = e; } }
        const sp = Math.min(38, 14 + s.age * 40); let a = Math.atan2(s.vx, -s.vz);
        if (best) { let da = Math.atan2(best.x - s.x, -(best.z - s.z)) - a; da = Math.atan2(Math.sin(da), Math.cos(da)); a += Math.max(-7 * STEP, Math.min(7 * STEP, da)); }
        s.vx = Math.sin(a) * sp; s.vz = -Math.cos(a) * sp;
      }
      s.x += s.vx * STEP; s.z += s.vz * STEP; if (s.z < -48 || Math.abs(s.x) > 22 || s.age > 3) s.dead = true;
    }
    for (const b of this.bullets) { b.age += STEP; b.x += b.vx * STEP; b.z += b.vz * STEP; if (b.z > 14 || b.z < -50 || Math.abs(b.x) > 20) b.dead = true; }
  }
  private collide() {
    const p = this.player;
    for (const s of this.shots) for (const e of this.enemies) {
      if (e.dead || s.dead) continue;
      // sweep along z so fast shots cannot skip over thin targets
      const r = s.r + e.r, z = Math.max(Math.min(s.z, s.pz), Math.min(Math.max(s.z, s.pz), e.z)); if (Math.abs(e.x - s.x) < r && (e.x - s.x) ** 2 + (e.z - z) ** 2 < r * r) { s.dead = true; this.events.push({ type: 'hit', x: s.x, z: z, heavy: s.type === 2 }); this.damage(e, s.dmg); }
    }
    for (const b of this.bullets) if ((b.x - p.x) ** 2 + (b.z - p.z) ** 2 < (b.r + p.r) ** 2) { b.dead = true; this.hurt(b.big ? 14 : 12); if (p.dead) return; }
    for (const e of this.enemies) if (!e.dead && (e.x - p.x) ** 2 + (e.z - p.z) ** 2 < (e.r * 0.85 + p.r) ** 2) { this.hurt(DEFS[e.kind].contact); this.damage(e, 6 * STEP * 10); if (p.dead) return; }
  }
  private movePickups() {
    const p = this.player, reach = [2.5, 4, 6, 9][this.loadout.magnet];
    for (const c of this.pickups) {
      c.age += STEP; const damp = Math.exp(-STEP * 2.5); c.vx *= damp; c.vz = c.vz * damp + 5 * (1 - damp);
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d < reach && c.age > 0.25) { const pull = 16 + (reach - d) * 4; c.vx = (dx / d) * pull; c.vz = (dz / d) * pull; }
      c.x = Math.max(-FIELD.x - 1, Math.min(FIELD.x + 1, c.x + c.vx * STEP)); c.z += c.vz * STEP;
      if (d < 1.15) { c.dead = true; this.collect(c); } else if (c.z > 14) c.dead = true;
    }
  }
  private collect(c: Pickup) {
    const p = this.player; let value = c.value;
    if (c.kind === 'power') { if (p.power < MAX_POWER) p.power++; else value = 50; } else if (c.kind === 'repair') p.hull = Math.min(p.maxHull, p.hull + 35); else if (c.kind === 'shield') p.shield = 7; else if (c.kind === 'nova') p.novas++;
    this.cash += value; this.score += value * 10; this.events.push({ type: 'pickup', kind: c.kind, x: c.x, z: c.z, value });
  }

  // ------------------------------------------------------------ boss
  private startBoss() {
    this.events.push({ type: 'bossin' }, { type: 'message', title: 'The Gnawer' });
    const still = () => {}; const mk = (kind: EnemyKind) => this.spawn({ at: 0, kind, x: 0, z: -80, move: still });
    const body = mk('bossbody'), core = mk('bosscore'), claws = [mk('bossclaw'), mk('bossclaw')];
    body.invulnerable = true; body.counts = false; this.total--; core.invulnerable = true;
    claws.forEach((c, i) => { c.variant = i ? 1 : -1; c.fire = bossFire.claw(c.variant); c.fireAt = c.fire.first; });
    this.boss = { t: 0, phase: 1, deadT: 0, core, claws, body };
  }
  private runBoss() {
    const b = this.boss; if (!b) return; b.t += STEP; const t = b.t;
    if (b.phase === 3) { // death throes
      b.deadT += STEP; if (Math.floor(b.deadT * 9) !== Math.floor((b.deadT - STEP) * 9) && b.deadT < 3) this.events.push({ type: 'explode', x: b.body.x + (this.rnd() - 0.5) * 11, z: b.body.z + (this.rnd() - 0.5) * 8, size: 1.5 + this.rnd() * 1.5, kind: 'bossclaw', vx: 0, vz: 0 });
      b.body.tilt = Math.sin(b.deadT * 23) * 0.04; b.body.y = -b.deadT * b.deadT * 0.6;
      if (b.deadT >= 3 && !b.body.dead) { b.body.dead = true; this.events.push({ type: 'explode', x: b.body.x, z: b.body.z, size: 7, kind: 'bossbody', vx: 0, vz: 0 }); for (const c of this.pickups) if (c.z > -45) c.age = 1; }
      if (b.deadT >= 6.5) { for (const c of this.pickups) { this.cash += c.value; } this.pickups = []; this.state = 'won'; this.events.push({ type: 'win' }); }
      return;
    }
    const k = 1 - Math.pow(1 - Math.min(1, t / 5), 3), anger = b.phase === 2 ? 1.5 : 1;
    b.body.z = -80 + 53 * k + Math.sin(t * 0.7) * 1.2; b.body.x = Math.sin(t * 0.42 * anger) * 4 * k; b.body.tilt = -Math.cos(t * 0.42 * anger) * 0.07;
    b.core.x = b.body.x; b.core.z = b.body.z + 3.1;
    for (const c of b.claws) if (!c.dead) {
      const s = c.variant, lunge = Math.max(0, Math.sin(t * 0.8 + (s > 0 ? Math.PI : 0)) - 0.55) * (t > 7 ? 1 : 0);
      c.x = b.body.x + s * (7.2 + Math.sin(t * 1.1 + s) * 0.9 - lunge * 5); c.z = b.body.z + 4 + Math.sin(t * 1.4 + s) * 0.8 + lunge * 27; c.rot = s * (-0.15 + Math.sin(t * 1.1) * 0.15);
    }
    if (b.phase === 1 && b.claws.every(c => c.dead)) {
      b.phase = 2; b.core.invulnerable = false; b.core.fire = bossFire.core; b.core.fireAt = b.core.t + 1.5; this.bullets = []; this.events.push({ type: 'bossphase', phase: 2 }, { type: 'message', title: 'The eye is open' }); this.drop('repair', b.body.x, b.core.z + 2, 0);
    }
    if (b.phase === 2) {
      if (b.core.dead) { b.phase = 3; this.bullets = []; for (const e of this.enemies) if (!e.dead && e !== b.body) this.damage(e, 1e6); this.events.push({ type: 'bossphase', phase: 3 }); return; }
      const n = Math.floor(b.core.t / 7); if (n !== Math.floor((b.core.t - STEP) / 7)) for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1; const e = this.spawn({ at: 0, kind: i < 2 ? 'spore' : 'wasp', x: s * 9, z: -55 - i * 2, move: i < 2 ? drift(13) : path([[s * 16, -30], [s * 9, -18], [s * 2, -8], [-s * 8, 4], [-s * 14, 18]], 3.6) }); e.counts = false; this.total--; }
    }
  }
}
