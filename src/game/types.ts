/**
 * The field is the plane y = 0: x runs left/right, -z is ahead of the player.
 * Positions keep a `y` that is always 0 for now, so free flight can be tried later.
 */
export type EnemyKind = 'spore' | 'wasp' | 'manta' | 'polyp' | 'nautilus' | 'centihead' | 'centiseg' | 'rock' | 'bossbody' | 'bosscore' | 'bossclaw';
export type PickupKind = 'crystal' | 'bigcrystal' | 'repair' | 'power' | 'shield' | 'nova';

export interface Body { x: number; y: number; z: number; px: number; py: number; pz: number; r: number; dead: boolean }
export type Move = (t: number, e: Enemy, w: WorldView) => void;
export interface WorldView { player: Player; time: number }

export interface Enemy extends Body {
  id: number; kind: EnemyKind; hp: number; maxHp: number; t: number; move: Move; fireAt: number; shots: number;
  rot: number; tilt: number; scale: number; flash: number; variant: number; x0: number; z0: number;
  drop?: PickupKind; cash: number; invulnerable: boolean; counts: boolean; group: number; fire: FirePattern | null; seen: boolean;
}
export interface FirePattern { first: number; every: number; run: (w: Shooter, e: Enemy, n: number) => void }
export interface Shooter { aimed(e: Enemy, speed: number, count?: number, spread?: number): void; ring(e: Enemy, n: number, speed: number, offset?: number): void; shot(x: number, z: number, angle: number, speed: number, big?: boolean): void }

export interface Shot extends Body { vx: number; vz: number; dmg: number; age: number; type: 0 | 1 | 2 } // 0 cannon, 1 angled/pod, 2 missile
export interface Bullet extends Body { vx: number; vz: number; age: number; big: boolean }
export interface Pickup extends Body { kind: PickupKind; vx: number; vz: number; age: number; value: number }
export interface Player extends Body {
  vx: number; vz: number; bank: number; hull: number; maxHull: number; power: number; novas: number;
  shield: number; mercy: number; gunT: number; wingT: number; missileT: number; podT: number;
}

/** Things that happened this step, for effects and sound. */
export type GameEvent =
  | { type: 'shoot' } | { type: 'missile' } | { type: 'hit'; x: number; z: number; heavy: boolean }
  | { type: 'explode'; x: number; z: number; size: number; kind: EnemyKind; vx: number; vz: number }
  | { type: 'hurt'; x: number; z: number; amount: number } | { type: 'blocked'; x: number; z: number } | { type: 'died'; x: number; z: number }
  | { type: 'pickup'; kind: PickupKind; x: number; z: number; value: number }
  | { type: 'nova'; x: number; z: number } | { type: 'enemyfire'; x: number; z: number }
  | { type: 'message'; title: string } | { type: 'dock' } | { type: 'bossin' } | { type: 'bossphase'; phase: number } | { type: 'win' };

export interface Input { x: number; z: number; nova: boolean; target?: { x: number; z: number } }
