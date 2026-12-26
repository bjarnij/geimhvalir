import './style.css';
import '@fontsource/saira-extra-condensed/700.css'; import '@fontsource/saira/400.css'; import '@fontsource/saira/500.css'; import '@fontsource/saira/600.css';
import type { World } from '../game/world.ts';
import { UPGRADES, nextCost, type Loadout, type UpgradeId } from '../game/upgrades.ts';
import { icon, type Icon } from './icons.ts';

const $ = <T extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const n = (v: number) => Math.floor(v).toLocaleString('en-US');
const gems = (v: number) => `${icon('gem', 'gem')}<span class="num">${n(v)}</span>`;
const SHIELD = 7, HULL_CELL = 25;
export interface Actions { launch(): void; hangar(): void; resume(): void; title(): void; buy(id: UpgradeId): void; undock(): void; nova(): void; camera(): void; pause(): void; consider(id: UpgradeId): void; spin(by: number): void; music(): void; effects(): void; help(): void; back(): void }
const button = (act: keyof Actions, ic: Icon, label: string, o: { go?: boolean; text?: string } = {}) => `<button class="btn ${o.go ? 'go' : ''} ${o.text ? '' : 'round'}" data-do="${act}" aria-label="${label}" title="${label}">${icon(ic)}${o.text ?? ''}</button>`;

export class UI {
  private root = $('#ui'); private act: Actions; private hurtA = 0; private msgT = 0; private cache = new Map<Element, string>(); private pick: UpgradeId = 'cannon';
  constructor(act: Actions) {
    this.act = act;
    this.root.innerHTML = `<div class="edge"></div><div class="hurt"></div>
    <div class="hud" hidden><div class="score num" id="score" aria-label="Score">0</div><div class="cash" aria-label="Crystals">${icon('gem', 'gem')}<span class="num" id="cash">0</span></div>
      <div class="vitals"><div class="row"><div id="power" role="img"></div><div id="shield" role="img" aria-label="Shield">${icon('shield')}<i></i></div></div><div class="bar" id="hullbar" role="img"><i></i></div></div>
      <div id="nova" role="img"></div>
      <div class="boss" hidden role="img"><div class="bar l"><i></i></div><div class="core"></div><div class="bar r"><i></i></div></div><div class="msg" aria-live="polite"><h2></h2></div><div class="pops" aria-hidden="true"></div>
      <div class="pads"><button class="pad" data-pad="camera" aria-label="Switch camera">${icon('camera')}</button><button class="pad" data-pad="pause" aria-label="Pause">${icon('pause')}</button></div>
      <button class="pad bomb" data-pad="nova" aria-label="Fire nova">${icon('nova')}<span class="pips"></span></button></div>
    <div class="menu" id="menu"><div>${icon('ship', 'loading')}</div></div>`;
    // act on touch down, not on release: a bomb cannot wait
    this.root.querySelectorAll<HTMLElement>('.pad').forEach(b => { const go = () => (this.act[b.dataset.pad as keyof Actions] as () => void)(); b.addEventListener('pointerdown', e => { e.preventDefault(); go(); }); b.addEventListener('click', e => { if (e.detail === 0) go(); }); });
  }
  private menu(html: string, cls = '') { const m = $('#menu'); m.hidden = false; m.className = `menu ${cls}`; m.innerHTML = `<div>${html}</div>`; m.querySelectorAll<HTMLElement>('[data-do]').forEach(b => b.addEventListener('click', () => (this.act[b.dataset.do as keyof Actions] as () => void)())); $<HTMLElement>('.go', m)?.focus({ preventScroll: true }); }
  playing() { $('#menu').hidden = true; $('.hud').hidden = false; $('.pops').innerHTML = ''; (document.activeElement as HTMLElement | null)?.blur(); }
  private stage() { $('.hud').hidden = true; }
  /** Music, effects and help: rows with labels when paused, a corner of icons on the title (behind the dots on a phone). */
  private options() { const sw = (k: 'music' | 'effects', label: string) => `<button class="opt" role="switch" data-do="${k}" data-sound="${k}" title="${label}"></button>`; return `<div class="opts">${sw('music', 'Music')}${sw('effects', 'Sound effects')}<button class="opt" data-do="help" title="How to play">${icon('help')}<span>How to play</span></button></div>`; }
  private on = { music: true, effects: true };
  audio(music: boolean, effects: boolean) { this.on = { music, effects }; this.paintAudio(); }
  private paintAudio() { this.root.querySelectorAll<HTMLElement>('[data-sound]').forEach(b => { const k = b.dataset.sound as 'music' | 'effects', on = this.on[k]; b.setAttribute('aria-checked', `${on}`); b.setAttribute('aria-label', b.title); b.innerHTML = `${icon(k === 'music' ? (on ? 'music' : 'nomusic') : on ? 'sound' : 'mute')}<span>${b.title}</span><i class="switch"></i>`; }); }
  title(cash: number) {
    this.stage(); this.menu(`<h1>Geimhvalir</h1><p class="lede">The space whales are dying. Something is eating what’s left.</p><div class="btns">${button('launch', 'play', 'Launch', { go: true, text: 'Launch' })}${button('hangar', 'hangar', 'Hangar', cash ? { text: gems(cash) } : {})}</div><div class="corner"><button class="btn round dots" aria-label="Menu" aria-expanded="false">${icon('dots')}</button>${this.options()}</div>`);
    this.paintAudio(); const c = $('.corner'), dots = $('.dots'), open = (on: boolean) => { c.classList.toggle('open', on); dots.setAttribute('aria-expanded', `${on}`); }; dots.addEventListener('click', () => open(!c.classList.contains('open'))); $('#menu > div').addEventListener('pointerdown', e => { if (!c.contains(e.target as Node)) open(false); }); $('#menu').onpointerdown = e => { if (e.target === e.currentTarget) open(false); };
  }
  pause() { this.menu(`<div class="btns big">${button('resume', 'play', 'Resume', { go: true })}${button('title', 'home', 'Quit to title')}</div>${this.options()}`, 'paused'); this.paintAudio(); }

  // ------------------------------------------------------------ how to play
  get helping() { return !$('#menu').hidden && !!document.querySelector('.menu.help'); }
  leaveHelp() { this.act.back(); }
  help(paused: boolean) {
    const k = (c: string, cls = '') => `<kbd class="${cls}">${c}</kbd>`, row = (art: string, name: string, text: string) => `<li><div class="art">${art}</div><div><h3>${name}</h3><p>${text}</p></div></li>`, pair = (art: string, t: string) => `<span class="pair">${art}<small>${t}</small></span>`;
    const cluster = (u: string, l: string, d: string, r: string) => `<span class="cluster">${k(u)}${k(l)}${k(d)}${k(r)}</span>`, pad = (ic: Icon, cls = '') => `<span class="disc ${cls}">${icon(ic)}</span>`, find = (ic: Icon, cls: string) => `<span class="disc ${cls}">${icon(ic)}</span>`;
    this.menu(`<header><button class="btn round back" data-do="back" aria-label="Back">${icon('back')}</button><h2>How to play</h2></header>
      <div class="cols"><section>
        <ul class="bykey">${row(`${cluster('↑', '←', '↓', '→')}${cluster('W', 'A', 'S', 'D')}`, 'Fly', 'Arrow keys or WASD. You can also hold the mouse button and point. Your guns fire by themselves.')}
          ${row(k('Space', 'wide'), 'Nova', 'Wipes out every enemy shot and burns everything in view. You only carry a few.')}
          ${row(`${pair(k('C'), 'Switch')}${pair(icon('mouse', 'how'), 'Zoom')}${pair(k('Q') + k('E'), 'Tilt')}`, 'Camera', 'Fly from behind, from above or from the cockpit. Zoom works from behind and above, tilt only from behind.')}
          ${row(`${pair(k('P'), 'Pause')}${pair(k('M'), 'Music')}${pair(k('N'), 'Effects')}`, 'Game', 'The game also pauses if you switch to another window.')}</ul>
        <ul class="byhand">${row(`${icon('finger', 'big')}${icon('move', 'big dim')}`, 'Fly', 'Drag anywhere. The ship copies your finger, so your thumb never has to cover it. Your guns fire by themselves.')}
          ${row(pad('nova', 'gold'), 'Nova', 'Wipes out every enemy shot and burns everything in view. You only carry a few.')}
          ${row(`${pair(pad('camera'), 'Switch')}${pair(icon('pinch', 'big'), 'Zoom')}`, 'Camera', 'Fly from behind, from above or from the cockpit.')}
          ${row(pad('pause'), 'Pause', 'Music and sound switches are here too.')}</ul>
      </section><section><ul>
          ${row('<span class="shot bolt"></span><span class="shot orb"></span>', 'Dodge', 'Everything magenta is enemy fire. Protect the small ring in the middle of your ship: shots pass through the wings.')}
          ${row(icon('gem', 'gem big'), 'Crystals', 'Spend them on your ship in the hangar. You keep them even if you lose.')}
          ${row(find('power', 'ice'), 'Gun power', 'Three levels. Every hit you take costs one.')}
          ${row(find('shield', 'blue'), 'Shield', 'Nothing can hurt you for seven seconds.')}
          ${row(`${find('repair', 'green')}${find('nova', 'gold')}`, 'Repair and nova', 'Patch the hull, or carry one more bomb.')}</ul></section></div>`, `help ${paused ? 'over' : ''}`);
    $('.back').focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ hangar
  shop(l: Loadout, cash: number, docked: boolean, fresh = false) {
    this.stage(); const was = document.activeElement as HTMLElement | null, on = was?.dataset?.id ?? (was?.classList.contains('buy') ? 'buy' : undefined);
    const can = (id: UpgradeId) => { const c = nextCost(l, id); return c !== undefined && c <= cash; };
    if (fresh) this.pick = UPGRADES.find(u => can(u.id))?.id ?? 'cannon';
    const pips = (id: UpgradeId, max: number, next = false) => `<span class="pips">${Array.from({ length: max }, (_, i) => `<i class="${i < l[id] ? 'on' : next && i === l[id] ? 'next' : ''}"></i>`).join('')}</span>`;
    const u = UPGRADES.find(x => x.id === this.pick)!, cost = nextCost(l, u.id);
    this.menu(`<div class="wallet" aria-label="${n(cash)} crystals">${gems(cash)}</div><div class="bay" aria-label="Your ship. Drag to turn it"></div>
      <div class="tiles">${UPGRADES.map(t => { const c = nextCost(l, t.id); return `<button class="tile ${can(t.id) ? 'can' : ''} ${t.id === this.pick ? 'sel' : ''} ${c === undefined ? 'max' : ''}" data-id="${t.id}" aria-pressed="${t.id === this.pick}" aria-label="${t.name}, level ${l[t.id]} of ${t.costs.length}${c === undefined ? '' : `, ${c} crystals`}">${icon(t.id)}${pips(t.id, t.costs.length)}</button>`; }).join('')}</div>
      <div class="detail"><div><h3>${u.name}</h3><p>${u.blurb}</p>${pips(u.id, u.costs.length, true)}</div>${cost === undefined ? `<span class="buy done" aria-label="Fully upgraded">${icon('check')}</span>` : `<button class="btn buy" aria-disabled="${!can(u.id)}" aria-label="Buy for ${cost} crystals">${gems(cost)}</button>`}</div>
      <div class="btns">${docked ? button('undock', 'play', 'Continue', { go: true, text: 'Launch' }) : button('title', 'home', 'Back to title') + button('launch', 'play', 'Launch', { go: true, text: 'Launch' })}</div>`, 'shop');
    const m = $('#menu'), again = () => this.shop(l, cash, docked);
    m.querySelectorAll<HTMLElement>('.tile').forEach(b => b.addEventListener('click', () => { this.pick = b.dataset.id as UpgradeId; this.act.consider(this.pick); again(); }));
    $('button.buy', m)?.addEventListener('click', () => { if (can(this.pick)) this.act.buy(this.pick); else { const w = $('.wallet', m); w.classList.remove('no'); void w.offsetWidth; w.classList.add('no'); } });
    const bay = $('.bay', m); let from: number | undefined; bay.addEventListener('pointerdown', e => { from = e.clientX; bay.setPointerCapture(e.pointerId); }); bay.addEventListener('pointermove', e => { if (from !== undefined) { this.act.spin((from - e.clientX) * 0.012); from = e.clientX; } }); for (const t of ['pointerup', 'pointercancel']) bay.addEventListener(t, () => { from = undefined; });
    if (fresh) this.act.consider(this.pick); else if (on) (on === 'buy' ? $('.buy', m) : $(`[data-id=${on}]`, m))?.focus({ preventScroll: true });
  }
  /** The part of the screen the hangar keeps free for the ship. */
  bay(): DOMRect | undefined { return document.querySelector('.bay')?.getBoundingClientRect(); }

  results(w: World, won: boolean, best: number) {
    this.stage(); const pct = Math.floor((w.kills / Math.max(1, w.total)) * 100), md = (on: boolean, ic: Icon, t: string, note = '') => `<li class="${on ? 'on' : ''}" aria-label="${t}: ${on ? 'earned' : 'not earned'}" title="${t}">${icon(ic)}<small class="num">${note}</small></li>`;
    this.menu(`<h2>${won ? 'Gnawer down' : 'Eldhrafn lost'}</h2>${won ? '<p class="lede">But this whale did not die of old age.</p>' : ''}
      ${won ? `<ul class="medals">${md(true, 'claw', 'Level cleared')}${md(pct >= 80, 'skull', 'Destroy 80% of creatures', '80%')}${md(pct >= 100, 'skull', 'Destroy every creature', '100%')}${md(w.hits === 0, 'shield', 'Take no damage', w.hits ? `${w.hits}` : '')}</ul>` : ''}
      <div class="stats"><div class="${w.score >= best ? 'best' : ''}" aria-label="Score${w.score >= best ? ', your best yet' : ''}">${icon('crown')}<span class="num">${n(w.score)}</span></div><div aria-label="Crystals collected">${icon('gem', 'gem')}<span class="num">+${n(w.cash)}</span></div></div>
      <div class="btns">${button('hangar', 'hangar', 'Hangar', { go: true, text: 'Hangar' })}${button('launch', 'retry', 'Fly again')}</div>`);
  }

  // ------------------------------------------------------------ in flight
  message(t: string) { $('.msg h2').textContent = t; $('.msg').classList.add('on'); this.msgT = 2.4; }
  /** An icon that rises and fades: from the ship when something is picked up, else mid-screen. */
  pop(ic: Icon, at?: { x: number; y: number }) { const e = document.createElement('div'); e.className = `pop ${ic}`; e.innerHTML = icon(ic); e.style.left = `${at?.x ?? innerWidth / 2}px`; e.style.top = `${at?.y ?? innerHeight * 0.4}px`; $('.pops').append(e); setTimeout(() => e.remove(), 1000); }
  hurt() { this.hurtA = 1; }
  private set(sel: string, v: string, f: (e: HTMLElement) => void) { const e = $(sel); if (this.cache.get(e) !== v) { this.cache.set(e, v); f(e); } }
  update(w: World, dt: number) {
    const p = w.player, txt = (s: string, v: string) => this.set(s, v, e => { e.textContent = v; }), fill = (s: string, k: number) => this.set(s, k.toFixed(3), e => { (e.firstElementChild as HTMLElement).style.transform = `scaleX(${k})`; });
    txt('#score', n(w.score)); txt('#cash', n(w.cash));
    this.set('#hullbar', `${p.hull.toFixed(1)}/${p.maxHull}`, e => { const k = Math.max(0, p.hull / p.maxHull); (e.firstElementChild as HTMLElement).style.transform = `scaleX(${k})`; e.style.setProperty('--cells', `${p.maxHull / HULL_CELL}`); e.classList.toggle('low', k < 0.35); e.setAttribute('aria-label', `Hull ${Math.ceil(p.hull)} of ${p.maxHull}`); });
    this.set('#power', `${p.power}`, e => { e.innerHTML = [0, 1, 2].map(i => `<i class="${i < p.power ? 'on' : ''}"></i>`).join(''); e.setAttribute('aria-label', `Gun power ${p.power} of 3`); });
    this.set('#shield', p.shield > 0 ? p.shield.toFixed(1) : '', e => { e.classList.toggle('on', p.shield > 0); e.style.setProperty('--k', `${Math.min(1, p.shield / SHIELD)}`); });
    this.set('#nova', `${p.novas}`, e => { e.innerHTML = icon('nova').repeat(p.novas); e.setAttribute('aria-label', `${p.novas} nova charges`); $('.bomb .pips').innerHTML = '<i class="on"></i>'.repeat(p.novas); $('.bomb').classList.toggle('empty', p.novas === 0); });
    const b = w.boss; $('.boss').hidden = !b || b.phase === 3 || b.t < 2;
    if (b) { const k = (hp: number, max: number) => Math.max(0, hp / max), open = b.phase > 1, c = k(b.core.hp, b.core.maxHp); fill('.boss .l', open ? c : k(b.claws[0].hp, b.claws[0].maxHp)); fill('.boss .r', open ? c : k(b.claws[1].hp, b.claws[1].maxHp)); this.set('.boss .core', `${open}`, e => { e.innerHTML = icon(open ? 'eye' : 'shut'); e.classList.toggle('open', open); $('.boss').setAttribute('aria-label', open ? 'The Gnawer: eye' : 'The Gnawer: claws'); }); }
    if ((this.msgT -= dt) < 0) $('.msg').classList.remove('on');
    this.hurtA = Math.max(0, this.hurtA - dt * 1.8); const low = p.hull < p.maxHull * 0.3 && !p.dead ? 0.22 + 0.1 * Math.sin(w.time * 6) : 0; $('.hurt').style.opacity = `${Math.max(low, this.hurtA * 0.9)}`;
  }
}
