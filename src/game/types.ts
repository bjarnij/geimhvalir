import type { World } from './world.ts';
/**
 * The field is the plane y = 0: x runs left/right, -z is ahead of the player.
 * Positions keep a `y` that is always 0 for now, so free flight can be tried later.
 */
export type EnemyKind = 'spore' | 'wasp' | 'manta' | 'polyp' | 'nautilus' | 'centihead' | 'centiseg' | 'rock' | 'bossbody' | 'bosscore' | 'bossclaw'
  | 'urchin' | 'jelly' | 'tick' | 'brood' | 'crab' | 'leech' | 'wraith' | 'lancer' | 'seer' | 'reaper' | 'tooth' | 'queen' | 'hafgufa' | 'hafeye' | 'heart' | 'tentacle';
export type PickupKind = 'crystal' | 'bigcrystal' | 'repair' | 'power' | 'shield' | 'nova';

export interface Body { x: number; y: number; z: number; px: number; py: number; pz: number; r: number; dead: boolean }
export type Move = (t: number, e: Enemy, w: World) => void;

export interface Enemy extends Body {
  id: number; kind: EnemyKind; hp: number; maxHp: number; t: number; move: Move; fireAt: number; shots: number;
  rot: number; tilt: number; scale: number; flash: number; variant: number; x0: number; z0: number;
  drop?: PickupKind; cash: number; invulnerable: boolean; counts: boolean; group: number; fire: FirePattern | null; seen: boolean;
  /** Part of each hit that armour stops, 0 to 1. */ guard: number; /** 1 is vanished: cannot be seen, hit or touched. */ hidden: number; elite: boolean; boss: boolean; onDeath?: (w: World, e: Enemy) => void;
}
export interface FirePattern { first: number; every: number; run: (w: World, e: Enemy, n: number) => void }

export interface Shot extends Body { vx: number; vz: number; dmg: number; age: number; type: 0 | 1 | 2 } // 0 cannon, 1 angled/pod, 2 missile
/** A line of fire down the lane: harmless while it warns, deadly while it lives. */
export interface Beam { x: number; px: number; z: number; w: number; t: number; warn: number; live: number; owner?: Enemy }
export interface Bullet extends Body { vx: number; vz: number; age: number; big: boolean; /** A dart: fast, and aimed at where you are heading. */ fast: boolean }
export interface Pickup extends Body { kind: PickupKind; vx: number; vz: number; age: number; value: number }
export interface Player extends Body {
  vx: number; vz: number; bank: number; hull: number; maxHull: number; power: number; novas: number;
  shield: number; mercy: number; gunT: number; wingT: number; missileT: number; podT: number; lanceT: number;
  /** Seconds until the aegis can take a hit again; 0 is ready. */ aegisT: number;
}

/** Things that happened this step, for effects and sound. */
export type GameEvent =
  | { type: 'shoot' } | { type: 'missile' } | { type: 'hit'; x: number; z: number; heavy: boolean; stopped?: boolean } | { type: 'lance'; x: number; z: number; level: number } | { type: 'beam'; x: number; z: number } | { type: 'aegis'; x: number; z: number }
  | { type: 'explode'; x: number; z: number; size: number; kind: EnemyKind; vx: number; vz: number }
  | { type: 'hurt'; x: number; z: number; amount: number } | { type: 'blocked'; x: number; z: number } | { type: 'died'; x: number; z: number }
  | { type: 'pickup'; kind: PickupKind; x: number; z: number; value: number }
  | { type: 'nova'; x: number; z: number } | { type: 'fizzle'; x: number; z: number } | { type: 'enemyfire'; x: number; z: number }
  | { type: 'message'; title: string } | { type: 'dock' } | { type: 'bossin' } | { type: 'bossphase'; phase: number } | { type: 'win' };

export interface Input { x: number; z: number; nova: boolean; target?: { x: number; z: number } }
