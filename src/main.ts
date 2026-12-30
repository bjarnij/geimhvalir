import { UI, type Actions } from './ui/ui.ts';
import { Sound } from './audio.ts';
import { View, type CameraMode } from './render/view.ts';
import { FIELD, STEP, World } from './game/world.ts';
import { LEVELS } from './game/levels.ts';
import { newLoadout, nextCost, paid, type Loadout } from './game/upgrades.ts';
import type { Input } from './game/types.ts';
import { apple, askToInstall, ipad } from './install.ts';
import { Pacer } from './pace.ts';
import { startTracking, trackLevel } from './track.ts';

/** `wins` is also the shuffle: a level stays the same until you beat it, then comes back rearranged. `medals` are bits: 80% destroyed, all destroyed, untouched. */
export interface Record_ { best: number; medals: number; wins: number }

// ------------------------------------------------------------------ save
interface Save { at: number; levels: Record<number, Record_>; cash: number; loadout: Loadout; best: number; camera: CameraMode; zoom: number; tilt: number; music: boolean; effects: boolean }
const KEY = 'geimhvalir.v1', OLD_KEY = 'redshift.v1'; // the game's first name: progress saved under it still counts
const WON_BEFORE = 55000; // saves from when there was one level only kept a score; only a win could reach this
const load = (): Save => { const d: Save = { at: 1, levels: {}, cash: 0, loadout: newLoadout(), best: 0, camera: 'chase', zoom: 1, tilt: 0, music: true, effects: true }; try { const s = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? '{}'); const { muted, ...rest } = s; if (muted) d.music = d.effects = false; /* older saves had one switch for both */ if (!s.levels && s.best) d.levels[1] = { best: s.best, medals: 0, wins: s.best >= WON_BEFORE ? 1 : 0 }; return { ...d, ...rest, loadout: { ...d.loadout, ...s.loadout } }; } catch { return d; } };
const save = load(); const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window: play without saving */ } };

type Mode = 'loading' | 'title' | 'hangar' | 'play' | 'paused' | 'dock' | 'map' | 'results';
const record = (n: number) => (save.levels[n] ??= { best: 0, medals: 0, wins: 0 }), reached = () => { let n = 1; while (n < LEVELS.length && save.levels[n]?.wins) n++; return n; };
const make = () => { const seed = save.levels[save.at]?.wins ?? 0; return new World(LEVELS[save.at - 1].build(seed), { ...save.loadout }, seed); };
save.at = Math.min(Math.max(1, save.at), reached());
let mode: Mode = 'loading', world = make(), banked = 0, acc = 0, prev = 0, endT = 0, slowmo = 0;
const view = new View(document.querySelector<HTMLCanvasElement>('#view')!), sound = new Sound(); sound.set(save.music, save.effects); view.mode = save.camera; view.tuning = { zoom: save.zoom, tilt: save.tilt };

/** Pays out what has been earned so far, when you reach a shop or the run ends. The rest of a first win comes when it is won. */
const bank = (firstWin = false) => { const due = paid(world.cash, firstWin); save.cash += due - banked; banked = due; store(); };
const fresh = () => { world = make(); banked = 0; acc = 0; endT = 0; keys.clear(); release(); };
const stage = (m: Mode) => { mode = m; view.staged = true; const l = LEVELS[save.at - 1]; view.dress(m === 'title' ? 'ember' : l.theme, m !== 'title' && !!l.dark && m !== 'hangar'); view.scenery.reset(m === 'title' ? 'ribs' : m === 'dock' ? world.zone : l.zone); view.scenery.pod = m === 'title' ? 1 : pod(); view.scenery.speed = 9; sound.mood = 'title'; };
/** Living whales that swim beside you, late in the story. */
const pod = () => ({ 14: 4, 19: 1, 20: 5 })[save.at] ?? 0;
const act: Actions = {
  launch() { sound.start(); sound.blip(); fresh(); const l = LEVELS[save.at - 1]; view.dress(l.theme, l.dark); mode = 'play'; view.staged = false; view.scenery.reset(l.zone); view.scenery.pod = pod(); sound.act = Math.floor((l.id - 1) / 5); sound.mood = 'play'; ui.playing(); immerse(); trackLevel(l, 'started'); },
  map() { sound.start(); sound.blip(); if (mode === 'paused') bank(); sound.pause(false); fresh(); stage('map'); ui.map(save.at, reached(), save.levels, save.cash); },
  pick(n) { if (n > reached()) return; save.at = n; store(); sound.blip(); fresh(); stage('map'); ui.map(save.at, reached(), save.levels, save.cash); },
  next() { save.at = Math.min(LEVELS.length, save.at + 1); store(); act.map(); },
  hangar() { sound.start(); sound.blip(); fresh(); stage('hangar'); ui.shop(save.loadout, save.cash, false, reached(), true); },
  title() { if (mode === 'paused') bank(); sound.pause(false); fresh(); stage('title'); ui.title(save.cash); },
  resume() { mode = 'play'; acc = 0; sound.pause(false); ui.playing(); immerse(); },
  buy(id) { const c = nextCost(save.loadout, id); if (c === undefined || c > save.cash) return; save.cash -= c; save.loadout[id]++; store(); sound.blip(); if (mode === 'hangar') world = make(); ui.shop(save.loadout, save.cash, mode === 'dock', reached()); },
  undock() { sound.blip(); const before = world.loadout; world.loadout = { ...save.loadout }; world.refit(before); mode = 'play'; acc = 0; keys.clear(); view.staged = false; view.dress(world.level.theme, world.level.dark); view.scenery.reset(world.zone); view.scenery.speed = 15; sound.mood = 'play'; ui.playing(); immerse(); },
  nova() { if (mode === 'play') nova = true; },
  camera() { if (mode === 'play') nextCamera(); },
  pause() { pause(); },
  music() { sound.start(); switchSound('music'); },
  effects() { sound.start(); switchSound('effects'); if (save.effects) sound.blip(); },
  help() { ui.help(mode === 'paused'); },
  install() { if (!askToInstall()) ui.install(apple); },
  back() { if (mode === 'paused') ui.pause(); else ui.title(save.cash); },
  consider(id) { view.consider(id); },
  spin(by) { view.spin += by; },
};
const ui = new UI(act);
ui.audio(save.music, save.effects); view.loadout = save.loadout; view.bay = () => (mode === 'hangar' || mode === 'dock' ? ui.bay() : undefined);
const switchSound = (k: 'music' | 'effects') => { save[k] = !save[k]; store(); sound.set(save.music, save.effects); ui.audio(save.music, save.effects); };
const pause = () => { if (mode === 'play' && world.state === 'play') { mode = 'paused'; release(); keys.clear(); sound.pause(true); ui.pause(); } else if (mode === 'paused') { mode = 'play'; acc = 0; sound.pause(false); ui.playing(); } };

// ------------------------------------------------------------------ input
const keys = new Set<string>(); let nova = false, pointer: { x: number; y: number } | undefined, drag: { id: number; x: number; y: number; tx: number; tz: number } | undefined, pinch: { id: number; x: number; y: number; gap: number } | undefined;
const camera = (m: CameraMode) => { view.mode = save.camera = m; store(); };
const MODES: CameraMode[] = ['chase', 'classic', 'cockpit']; const nextCamera = () => camera(MODES[(MODES.indexOf(view.mode) + 1) % 3]);
const zoom = (k: number) => { view.tuning.zoom = save.zoom = Math.min(1.5, Math.max(0.7, view.tuning.zoom * k)); };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.code;
  if (k === 'KeyM' && !e.repeat) { switchSound('music'); ui.pop(save.music ? 'music' : 'nomusic'); }
  if (k === 'KeyN' && !e.repeat) { switchSound('effects'); ui.pop(save.effects ? 'sound' : 'mute'); }
  if ((k === 'KeyP' || k === 'Escape') && !e.repeat) { if (ui.helping) ui.leaveHelp(); else pause(); return; }
  if (mode !== 'play') return; keys.add(k); if (k.startsWith('Arrow') || k === 'Space') e.preventDefault();
  if (e.repeat) return; if (k === 'Space') nova = true; if (k === 'KeyC') nextCamera(); const d = ['Digit1', 'Digit2', 'Digit3'].indexOf(k); if (d >= 0) camera(MODES[d]);
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); if (mode === 'play' && !touching()) pause(); }); /* on a tablet, a stray system gesture takes the focus for a moment; really leaving hides the page */ document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(); sound.sleep(document.hidden); stale = true; }); addEventListener('resize', () => { stale = true; });
const canvas = view.renderer.domElement;
// A mouse points at where to fly. A finger drags the ship from wherever it touches, so it never has to cover the ship; a second finger pinches to zoom.
const reach = () => (FIELD.x * 2) / (Math.min(innerWidth, 560) * 0.72); // field units per pixel dragged
const release = () => { pointer = drag = undefined; if (pinch) { pinch = undefined; store(); } };
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId); if (e.pointerType !== 'touch') { pointer = { x: e.clientX, y: e.clientY }; return; }
  if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: world.player.x, tz: world.player.z }; else if (!pinch) pinch = { id: e.pointerId, x: e.clientX, y: e.clientY, gap: Math.hypot(e.clientX - drag.x, e.clientY - drag.y) };
});
canvas.addEventListener('pointermove', e => {
  if (pointer && e.pointerType !== 'touch') { pointer = { x: e.clientX, y: e.clientY }; return; } if (!drag) return;
  if (e.pointerId === drag.id) { if (!pinch) { const k = reach(); drag.tx = Math.max(-FIELD.x, Math.min(FIELD.x, drag.tx + (e.clientX - drag.x) * k)); drag.tz = Math.max(FIELD.far, Math.min(FIELD.near, drag.tz + (e.clientY - drag.y) * k)); } drag.x = e.clientX; drag.y = e.clientY; }
  else if (pinch?.id === e.pointerId) { pinch.x = e.clientX; pinch.y = e.clientY; } else return;
  if (pinch) { const gap = Math.hypot(pinch.x - drag.x, pinch.y - drag.y); if (mode === 'play') zoom(pinch.gap / Math.max(20, gap)); pinch.gap = Math.max(20, gap); }
});
for (const t of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(t, e => {
  if (e.pointerType !== 'touch') pointer = undefined; else if (pinch?.id === e.pointerId) { pinch = undefined; store(); }
  else if (drag?.id === e.pointerId) { const p = pinch; release(); if (p) drag = { id: p.id, x: p.x, y: p.y, tx: world.player.x, tz: world.player.z }; }
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
// Buttons on screen follow whatever was used last: fingers, or mouse and keys.
const touching = () => document.documentElement.classList.contains('touch'), touch = (on: boolean) => document.documentElement.classList.toggle('touch', on);
touch(matchMedia('(pointer: coarse)').matches); addEventListener('pointerdown', e => touch(e.pointerType === 'touch'), true); addEventListener('keydown', () => touch(false), true);
/** On a phone, fill the screen and keep it awake while flying. Both are optional: some browsers refuse. Not on an iPad: it leaves full screen when you swipe down, which is how you fly backwards, and a page cannot prevent it. */
let awake: WakeLockSentinel | undefined;
const immerse = () => {
  if (!document.documentElement.classList.contains('touch')) return;
  if (!ipad && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  if (!awake || awake.released) navigator.wakeLock?.request('screen').then(l => { awake = l; }).catch(() => {});
};
canvas.addEventListener('wheel', e => { e.preventDefault(); if (mode !== 'play') return; zoom(Math.exp(e.deltaY * 0.0012)); store(); }, { passive: false });
let padHeld = false;
function input(): Input {
  const on = (...k: string[]) => (k.some(c => keys.has(c)) ? 1 : 0); let x = on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'), z = on('ArrowDown', 'KeyS') - on('ArrowUp', 'KeyW');
  const pad = navigator.getGamepads?.().find(p => p?.connected); if (pad) { const [ax, az] = pad.axes; if (Math.hypot(ax, az) > 0.18) { x = ax; z = az; } const b = pad.buttons[0]?.pressed ?? false; if (b && !padHeld) nova = true; padHeld = b; }
  const i: Input = { x, z, nova }; nova = false; if (!x && !z) { if (drag) i.target = { x: drag.tx, z: drag.tz }; else if (pointer) i.target = view.toField(pointer.x, pointer.y); } return i;
}

// ------------------------------------------------------------------ loop
const buzz = (ms: number) => { if (document.documentElement.classList.contains('touch')) navigator.vibrate?.(ms); };
// Phones draw at most 60 frames a second, and 30 in the menus, where little moves. A paused game is drawn once and then left alone.
const pacer = new Pacer(), phone = matchMedia('(pointer: coarse)').matches; let stale = true;
let pilot: ((n: number) => Input) | undefined, frameNo = 0;
function events() {
  for (const e of world.events) {
    view.event(e); sound.event(e);
    if (e.type === 'message') ui.message(e.title); else if (e.type === 'pickup' && e.kind !== 'crystal' && e.kind !== 'bigcrystal') ui.pop(e.kind, view.project(world.player.x, world.player.z)); else if (e.type === 'hurt') { ui.hurt(); buzz(45); slowmo = 0.09; } else if (e.type === 'bossin') sound.mood = 'boss'; else if (e.type === 'died') { buzz(260); slowmo = 1.1; sound.mood = 'off'; }
    else if (e.type === 'dock') { bank(); release(); stage('dock'); ui.shop(save.loadout, save.cash, true, reached(), true); }
  }
}
function tick(now: number) {
  requestAnimationFrame(tick); const limit = !phone ? Infinity : mode === 'play' ? 60 : 30; if (!pacer.due(now, limit)) return; view.goal = pacer.goal(limit);
  const dt = Math.min(0.1, Math.max(0, (now - prev) / 1000)); prev = now; if (mode === 'loading') return;
  if (mode !== 'play' && awake) { void awake.release().catch(() => {}); awake = undefined; } // let the screen turn itself off in the menus
  if (mode === 'paused' && !stale) return; stale = mode !== 'paused';
  let vdt = dt;
  if (mode === 'play') {
    slowmo = Math.max(0, slowmo - dt); const rate = slowmo > 0 ? 0.3 : 1; vdt = dt * rate; acc += vdt; let n = 0;
    while (acc >= STEP && mode === 'play') { acc -= STEP; world.step(pilot ? pilot(frameNo) : input()); frameNo++; events(); if (++n > 8) { acc = 0; break; } }
    if (mode === 'play') { view.scenery.zone = world.zone; const v = world.boss ? 6 : 15; view.scenery.speed += (v - view.scenery.speed) * dt; }
    if (world.state === 'dead' || world.state === 'won') { endT += dt; if (endT > (world.state === 'dead' ? 2.4 : 0.6)) { const won = world.state === 'won'; trackLevel(world.level, won ? 'won' : 'lost'); const r = record(save.at), best = r.best; bank(won && !r.wins); r.best = Math.max(best, world.score); save.best = Math.max(save.best, world.score);
      if (won) { r.wins++; r.medals |= (world.kills >= world.total * 0.8 ? 1 : 0) | (world.kills >= world.total ? 2 : 0) | (world.hits === 0 ? 4 : 0); } store(); mode = 'results'; view.scenery.speed = 9; sound.mood = 'title'; ui.results(world, won, best, won && save.at < LEVELS.length, banked); } }
    if (keys.has('KeyQ') || keys.has('KeyE')) { view.tuning.tilt = save.tilt = Math.min(1, Math.max(-0.45, view.tuning.tilt + (keys.has('KeyE') ? 1 : -1) * dt * 0.8)); store(); }
  } else if (mode === 'paused') vdt = 0;
  view.frame(world, mode === 'play' ? Math.min(1, acc / STEP) : 1, vdt); ui.update(world, dt);
}
requestAnimationFrame(tick); startTracking();
view.load().then(async () => {
  stage('title'); ui.title(save.cash);
  if (import.meta.env.DEV) { // handles for playtesting: ?autopilot, and rs.skip(seconds)
    const { pilot: make } = await import('./game/pilot.ts'); const auto = new URLSearchParams(location.search).has('autopilot');
    Object.assign(window, { rs: { view, sound, save, get world() { return world; }, get mode() { return mode; }, go(n: number) { for (let i = 1; i < n; i++) record(i).wins ||= 1; save.at = n; act.launch(); }, auto(on = true) { pilot = on ? n => make(world, 6)(n) : undefined; }, skip(to: number) { const fly = make(world, 6); world.player.mercy = 1e9; let n = 0; while (world.time < to && n < 60 * 400) { world.step(fly(n++)); if (world.state === 'dock') world.refit(world.loadout); } world.player.mercy = 0; world.events.length = 0; view.cut(); if (world.boss) sound.mood = 'boss'; } } });
    if (auto) (window as unknown as { rs: { auto(): void } }).rs.auto();
  }
}).catch(e => { console.error(e); document.querySelector('#menu > div')!.innerHTML = '<h2>Could not start</h2><p class="lede">Geimhvalir needs a browser with WebGL 2. Reload to try again.</p>'; });
