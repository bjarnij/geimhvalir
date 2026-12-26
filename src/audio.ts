import type { GameEvent } from './game/types.ts';

/** Everything you hear is synthesised here; there are no audio files. */
export class Sound {
  private c?: AudioContext; private master!: GainNode; private sfx!: GainNode; private music!: GainNode; private noise!: AudioBuffer; private echo!: DelayNode; private last = new Map<string, number>(); private on = { music: true, effects: true }; private hushed = false; mood: 'title' | 'play' | 'boss' | 'off' = 'title'; private next = 0; private step = 0;
  /** Each act plays in its own key and tempo. */ act = 0;
  /** Browsers only allow sound after a click or key press. */
  start() {
    if (this.c) { if (this.c.state === 'suspended') void this.c.resume(); return; }
    const c = (this.c = new AudioContext()), comp = c.createDynamicsCompressor(); this.master = c.createGain(); this.master.gain.value = 1.15; this.master.connect(comp).connect(c.destination); this.sfx = c.createGain(); this.sfx.gain.value = this.level('effects'); this.sfx.connect(this.master); this.music = c.createGain(); this.music.gain.value = this.level('music'); this.music.connect(this.master);
    this.echo = c.createDelay(1); this.echo.delayTime.value = 0.402; const fb = c.createGain(); fb.gain.value = 0.38; const wet = c.createGain(); wet.gain.value = 0.5; this.echo.connect(fb).connect(this.echo); this.echo.connect(wet).connect(this.music);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.next = c.currentTime + 0.1; setInterval(() => this.schedule(), 60);
  }
  private level(k: 'music' | 'effects') { return !this.on[k] ? 0 : k === 'effects' ? 0.8 : this.hushed ? 0.12 : 0.42; }
  private apply() { if (!this.c) return; const t = this.c.currentTime; this.music.gain.setTargetAtTime(this.level('music'), t, 0.06); this.sfx.gain.setTargetAtTime(this.level('effects'), t, 0.03); }
  set(music: boolean, effects: boolean) { this.on = { music, effects }; this.apply(); }
  /** Music drops to a murmur while the game is paused. */
  /** Nothing should keep playing, or using battery, behind a locked screen or another app. */
  sleep(on: boolean) { if (this.c) void (on ? this.c.suspend() : this.c.resume()).catch(() => {}); }
  pause(on: boolean) { this.hushed = on; this.apply(); }
  private tone(f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'square', at = 0, out: AudioNode = this.sfx, cut = 0, attack = 0.003) {
    const c = this.c!, t = Math.max(c.currentTime, at || c.currentTime), o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(80, cut * 0.25), t + dur); f.Q.value = 5; o.connect(f).connect(g); } else o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02); return g;
  }
  private hiss(dur: number, vol: number, f0: number, f1: number, type: BiquadFilterType = 'lowpass', at = 0, out: AudioNode = this.sfx) {
    const c = this.c!, t = Math.max(c.currentTime, at || c.currentTime), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  private ok(k: string, gap: number) { const t = this.c!.currentTime; if (t - (this.last.get(k) ?? -9) < gap) return false; this.last.set(k, t); return true; }
  event(e: GameEvent) {
    if (!this.c || this.c.state !== 'running') return; const r = 0.94 + Math.random() * 0.12;
    switch (e.type) {
      case 'shoot': if (this.ok('s', 0.07)) { this.tone(980 * r, 210, 0.075, 0.045, 'triangle'); this.hiss(0.03, 0.025, 5200, 2500, 'bandpass'); } break;
      case 'missile': this.hiss(0.4, 0.09, 700, 2600, 'bandpass'); break;
      case 'hit': if (this.ok('h', 0.045)) this.tone(320 * r, 140, 0.04, 0.05, 'square', 0, this.sfx, 1800); break;
      case 'explode': if (this.ok('e', 0.04)) { const s = Math.min(3, e.size); this.hiss(0.28 + s * 0.3, 0.22 + s * 0.12, 1700 / s, 70); this.tone(150 * r / Math.sqrt(s), 32, 0.22 + s * 0.16, 0.25 + s * 0.07, 'sine'); if (e.size > 5) this.hiss(2.6, 0.7, 900, 40); } break;
      case 'hurt': this.tone(210, 60, 0.32, 0.32, 'sawtooth', 0, this.sfx, 1600); this.hiss(0.2, 0.3, 2600, 300); break;
      case 'blocked': this.tone(700, 1300, 0.14, 0.12, 'sine'); break;
      case 'died': this.hiss(1.8, 0.7, 1500, 40); this.tone(240, 24, 1.5, 0.5, 'sawtooth', 0, this.sfx, 1200); break;
      case 'pickup': if (e.kind === 'crystal' || e.kind === 'bigcrystal') { if (this.ok('c', 0.035)) this.tone(1320 * (0.97 + Math.random() * 0.2), 1980, 0.09, 0.055, 'sine'); } else [523, 784, 1047, 1568].forEach((f, i) => this.tone(f, f, 0.16, 0.11, 'triangle', this.c!.currentTime + i * 0.055)); break;
      case 'nova': this.hiss(1.5, 0.75, 4200, 60); this.tone(90, 26, 1.3, 0.7, 'sine'); break;
      case 'enemyfire': if (this.ok('f', 0.09)) this.tone(420 * r, 760, 0.09, 0.03, 'sine'); break;
      case 'bossin': case 'bossphase': this.tone(62, 38, 2.6, 0.5, 'sawtooth', 0, this.sfx, 700, 0.3); this.tone(93, 55, 2.4, 0.3, 'sawtooth', 0, this.sfx, 600, 0.4); break;
      case 'lance': this.tone(1800, 240, 0.28, 0.09, 'sawtooth', 0, this.sfx, 4200); this.hiss(0.22, 0.12, 6500, 900, 'bandpass'); break;
      case 'beam': if (this.ok('b', 0.06)) { this.tone(160, 74, 0.5, 0.2, 'sawtooth', 0, this.sfx, 2400); this.hiss(0.35, 0.16, 5200, 500, 'bandpass'); } break;
      case 'aegis': this.tone(660, 990, 0.2, 0.08, 'sine'); break;
      case 'win': [392, 523, 659, 784].forEach((f, i) => this.tone(f, f, 1.6 - i * 0.2, 0.12, 'triangle', this.c!.currentTime + i * 0.12)); break;
    }
  }
  blip(up = true) { if (this.c) this.tone(up ? 520 : 300, up ? 1040 : 200, 0.12, 0.12, 'triangle'); }
  private schedule() {
    const c = this.c!; if (c.state !== 'running') return; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.2) { this.bar(this.step++, this.next); this.next += 60 / (this.mood === 'boss' ? 126 : 112 + this.act * 3) / 4; }
  }
  private bar(s: number, t: number) {
    if (this.mood === 'off') return; const m = this.mood, i = s % 16, b = Math.floor(s / 16) % 8, hz = (n: number) => 55 * 2 ** ((n + (m === 'title' ? 0 : [0, 3, -2, 1][this.act])) / 12), out = this.music;
    const root = m === 'boss' ? [0, 0, 1, 0, 0, 0, 3, 1][b] : [[0, 0, -4, -4, 3, 3, -2, -2], [0, 0, 3, 3, -4, -4, -2, 0], [0, -4, 3, -2, 0, -4, 3, -2], [0, 0, 0, 0, -4, -4, -2, 1]][m === 'title' ? 0 : this.act][b], minor = root === -4 || root === 3 || root === -2 ? [0, 4, 7] : [0, 3, 7];
    if (i === 0 && (m !== 'boss' || b % 2 === 0)) for (const k of minor) for (const det of [0.997, 1.004]) this.tone(hz(root + k + 24) * det, hz(root + k + 24) * det, 2.6, 0.032, 'sawtooth', t, out, 1500, 0.35);
    if (m !== 'title') {
      if (m === 'boss' ? i % 4 === 0 || i === 14 : i === 0 || i === 6 || i === 8 || (i === 14 && b % 2)) this.tone(140, 38, 0.2, 0.7, 'sine', t, out);
      if (i === 4 || i === 12) { this.hiss(0.16, 0.3, 2600, 900, 'bandpass', t, out); this.tone(200, 120, 0.09, 0.2, 'triangle', t, out); }
      if (i % 2 === 0) this.hiss(i % 4 === 2 ? 0.07 : 0.03, 0.08, 9000, 8000, 'highpass', t, out);
      const line = m === 'boss' ? [0, 0, 12, 0, 0, 1, 0, 12, 0, 0, 12, 0, 3, 1, 0, -2] : [0, -99, 0, 12, -99, 0, -99, 7, 0, -99, 0, 12, -99, 10, 7, -99]; if (line[i] > -50) this.tone(hz(root + line[i]), hz(root + line[i]), 0.17, 0.3, 'sawtooth', t, out, m === 'boss' ? 900 : 620);
    }
    const arp = [0, 7, 12, 15, 19, 15, 12, 7]; if ((m === 'title' ? i % 4 === 0 : i % 2 === 1 && b % 4 >= (m === 'boss' ? 0 : 2))) { const k = arp[(s >> 1) % 8], q = minor[1] === 4 && k === 15 ? 16 : k; const g = this.tone(hz(root + q + 24), hz(root + q + 24), 0.2, 0.06, 'square', t, out, 2400); g.connect(this.echo); }
  }
}
