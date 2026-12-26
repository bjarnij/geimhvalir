import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { falloff, type World } from '../game/world.ts';
import type { Enemy, EnemyKind, GameEvent, PickupKind } from '../game/types.ts';
import { Crowd, loadModels, skin, time, type Models } from './models.ts';
import { Bars, Beams, BOLT, CHARGE, Debris, FIRE, FLASH, HALO, ORB, Orbs, Particles, RING, SPARK } from './effects.ts';
import { makeSky, Scenery } from './scenery.ts';
import { LOOKS } from './themes.ts';
import type { Theme } from '../game/waves.ts';
import { Fittings, paint } from './parts.ts';
import { ICONS } from '../ui/icons.ts';
import { newLoadout, type Loadout, type UpgradeId } from '../game/upgrades.ts';

export type CameraMode = 'chase' | 'classic' | 'cockpit';
const lerp = (a: number, b: number, t: number) => a + (b - a) * t, R = () => Math.random() - 0.5;
const PICKUP: Record<PickupKind, [number, number, number]> = { crystal: [1, 0.62, 0.12], bigcrystal: [1, 0.72, 0.2], repair: [0.25, 1, 0.45], power: [0.2, 0.75, 1], shield: [0.55, 0.6, 1], nova: [1, 0.95, 0.85] };
export interface CameraTuning { zoom: number; tilt: number }

export class View {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(52, 1, 0.1, 1500); scenery!: Scenery;
  mode: CameraMode = 'chase'; staged = true; tuning: CameraTuning = { zoom: 1, tilt: 0 }; scale = 1; fps = 60; /** Frames a second to aim for. */ goal = 60; private phone = matchMedia('(pointer: coarse)').matches;
  private composer: EffectComposer; private bloom: UnrealBloomPass; private crowds = new Map<EnemyKind | 'rock1' | 'rock2' | 'bossarm', Crowd>(); private particles = new Particles(); private orbs = new Orbs(1200); private halos = new Orbs(260); private bars = new Bars(); private beams = new Beams(); private lances: { x: number; z: number; w: number; t: number }[] = []; private theme = ''; private dark = false; private shown = new WeakMap<Enemy, number>(); private debris!: Debris;
  private ship = new THREE.Group(); private shipBody!: THREE.Mesh; private pods: THREE.Mesh[] = []; private flames: THREE.Mesh[] = []; private shield!: THREE.Mesh; private marker!: THREE.Mesh; private cockpit = new THREE.Group(); private shots!: THREE.InstancedMesh; private gems!: Crowd; private badges = new Map<PickupKind, THREE.Sprite[]>(); private fittings!: Fittings; private dais = new THREE.Group();
  /** What the ship is wearing. In the hangar, `bay` says which part of the screen to show it in. */
  loadout: Loadout = newLoadout(); private sun!: Record<'key' | 'back' | 'fill', THREE.DirectionalLight>; bay?: () => DOMRect | undefined; spin = 0; private yaw = 0.6;
  private lights: { l: THREE.PointLight; t: number; power: number }[] = []; private shake = 0; private pos = new THREE.Vector3(0, 11, 18); private look = new THREE.Vector3(0, 0, -10); private up = new THREE.Vector3(0, 1, 0); private snap = true; private ceiling = this.phone ? 1.5 : 2; private floor = this.phone ? 0.6 : 0.75; private capped = false; private trial?: { fps: number; scale: number; t: number }; private slow = 0; private fast = 0; private orbit = 0.6;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.12;
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.phone ? 2 : 4 }));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.55, 0.95); this.composer.addPass(new RenderPass(this.scene, this.camera)); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.scene.fog = new THREE.FogExp2(0x14060a, 0.0072); this.scale = Math.min(devicePixelRatio, 1.5); this.resize(); addEventListener('resize', () => this.resize());
  }
  async load() {
    const m = await loadModels(); this.build(m); this.scenery = new Scenery(m); this.scene.add(this.scenery.group); this.dress('ember'); await this.renderer.compileAsync(this.scene, this.camera);
  }
  /** Repaint sky, light and fog for a level. */
  dress(theme: Theme, dark = false) {
    if (this.theme === theme + dark) return; this.theme = theme + dark; this.dark = dark; const k = LOOKS[theme], fog = this.scene.fog as THREE.FogExp2; makeSky(this.renderer, this.scene, k, dark); fog.color.set(k.fog); fog.density = dark ? 0.021 : k.density; this.sun.key.color.set(k.key); this.sun.back.color.set(k.back); this.sun.fill.color.set(k.fill); this.scenery.look(k, dark);
  }
  private build(m: Models) {
    const sc = this.scene, key = new THREE.DirectionalLight(0xffe6d2, 3.3), back = new THREE.DirectionalLight(0xff4418, 2.6), fill = new THREE.DirectionalLight(0x3a86c8, 0.9);
    key.position.set(-7, 14, 8); back.position.set(6, 5, -14); fill.position.set(10, 3, 9); this.sun = { key, back, fill }; sc.add(key, back, fill, new THREE.HemisphereLight(0x6a7a92, 0x2a0d0a, 0.55));
    for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xff8a3c, 0, 34, 1.6); sc.add(l); this.lights.push({ l, t: 0, power: 0 }); }
    const make = (k: EnemyKind | 'rock1' | 'rock2' | 'bossarm', geo: string, n: number, o = {}) => { const c = new Crowd(m[geo], skin(o), n); this.crowds.set(k, c); sc.add(c.mesh); };
    make('spore', 'spore', 40, { flap: 1, speed: 3 }); make('wasp', 'wasp', 40, { flap: 1, speed: 34, breathe: 0.01 }); make('manta', 'manta', 16, { rim: 0x9adf3a, rimPower: 0.55, flap: 1.1, speed: 3.4 }); make('polyp', 'polyp', 16, { rim: 0x9adf3a, rimPower: 0.4, speed: 3, glow: 0.5 }); make('nautilus', 'nautilus', 6, { speed: 3, breathe: 0.012 });
    make('centihead', 'centihead', 4, { speed: 9 }); make('centiseg', 'centiseg', 40, { speed: 14, flap: 1.2 }); for (const [k, g] of [['rock', 'rock0'], ['rock1', 'rock1'], ['rock2', 'rock2']] as const) make(k, g, 40, { breathe: 0, rim: 0xff7a3a, rimPower: 1.5, dim: 1.5, glow: 2 });
    make('bossbody', 'bossbody', 1, { speed: 2.4, breathe: 0.008, rimPower: 0.8 }); make('bosscore', 'bosscore', 1, { breathe: 0.03 }); make('bossclaw', 'bossclaw', 2, { breathe: 0.01 }); make('bossarm', 'bossarm', 40, { breathe: 0.01 });
    make('urchin', 'urchin', 24, { rim: 0xff5a2a, rimPower: 0.7 }); make('jelly', 'jelly', 14, { rim: 0x5ad0ff, rimPower: 1.1, flap: 1.2, speed: 3.2, breathe: 0.06 }); make('tick', 'tick', 60, { rim: 0xa8e04a, rimPower: 0.8, flap: 1, speed: 38 }); make('brood', 'brood', 10, { rim: 0xa8e04a, rimPower: 0.5, speed: 3, breathe: 0.03, glow: 0.8 }); make('crab', 'crab', 12, { speed: 6 }); make('leech', 'leech', 40, { rim: 0xff4030, rimPower: 1, speed: 6, breathe: 0.03 });
    make('wraith', 'wraith', 10, { rim: 0x7a5cff, rimPower: 1.3, speed: 3.5 }); make('lancer', 'lancer', 10, { rim: 0x9ab8d8, rimPower: 0.8, breathe: 0 }); make('seer', 'seer', 6, { rim: 0x8a6cff, rimPower: 0.8, speed: 3 }); make('reaper', 'reaper', 8, { rim: 0xff3a20, rimPower: 1.1, speed: 22, flap: 0.8, breathe: 0.008 }); make('tooth', 'tooth', 60, { rim: 0xd8c090, rimPower: 0.5, breathe: 0 });
    make('queen', 'queen', 1, { rim: 0xffa030, rimPower: 0.9, speed: 26, breathe: 0.01 }); make('hafgufa', 'hafgufa', 1, { rim: 0x9adf3a, rimPower: 0.55, speed: 1.4, breathe: 0.01 }); make('hafeye', 'hafeye', 6, { rim: 0x9adf3a, breathe: 0.03 }); make('heart', 'heart', 1, { rim: 0xff6030, speed: 7, breathe: 0.07 }); make('tentacle', 'tentacle', 4, { rim: 0x9adf3a, rimPower: 0.8, breathe: 0.02 });
    // player
    const ps = skin({ rim: 0x4ab8ff, rimPower: 0.75, breathe: 0, instanced: false }); this.shipBody = new THREE.Mesh(m.player, ps); this.ship.add(this.shipBody);
    const flameMat = new THREE.ShaderMaterial({ uniforms: { uTime: time, uPower: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying vec3 vP;uniform float uTime,uPower;void main(){vP=position;vec3 p=position;p.z*=uPower*(1.+.13*sin(uTime*61.)+.07*sin(uTime*97.));gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'varying vec3 vP;uniform float uTime;void main(){float k=clamp(vP.z,0.,1.);float s=.8+.2*sin(vP.z*26.-uTime*70.);gl_FragColor=vec4(mix(vec3(.75,1.5,2.),vec3(.05,.35,1.5),smoothstep(0.,.5,k))*pow(1.-k,1.5)*s,1.);}' });
    const cone = new THREE.ConeGeometry(0.105, 1, 16, 8, true).rotateX(Math.PI / 2).translate(0, 0, 0.5); for (const s of [-1, 1]) { const f = new THREE.Mesh(cone, flameMat); f.position.set(s * 0.44, 0, 1.1); f.scale.set(1, 1, 1.5); this.ship.add(f); this.flames.push(f); }
    const podGeo = m.player; for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(podGeo, ps); p.scale.setScalar(0.36); p.visible = false; sc.add(p); this.pods.push(p); }
    this.shield = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 5), new THREE.ShaderMaterial({ uniforms: { uTime: time, uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vN,vV,vP;void main(){vP=position;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}', fragmentShader: 'varying vec3 vN,vV,vP;uniform float uTime,uA;void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.6);float b=smoothstep(.93,1.,sin(vP.z*7.+uTime*8.));gl_FragColor=vec4(vec3(.35,.6,1.5)*(f*1.3+b*.16)*uA,1.);}' })); this.ship.add(this.shield);
    // The small dot marks the only part of the ship that can be hit.
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.25, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.2, 2.4), transparent: true, opacity: 0.75, depthTest: false, blending: THREE.AdditiveBlending })); this.marker.position.y = 0.3; this.marker.renderOrder = 9; this.ship.add(this.marker); sc.add(this.ship);
    const bar = (a: number[], b: number[], w: number) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), me = new THREE.Mesh(new THREE.CylinderGeometry(w, w * 1.25, A.distanceTo(B), 8), new THREE.MeshStandardMaterial({ color: 0x15191f, metalness: 0.8, roughness: 0.4 })); me.position.copy(A).lerp(B, 0.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); this.cockpit.add(me); };
    bar([-0.62, -0.34, -0.55], [-0.34, 0.42, -0.6], 0.012); bar([0.62, -0.34, -0.55], [0.34, 0.42, -0.6], 0.012); bar([-0.34, 0.42, -0.6], [0.34, 0.42, -0.6], 0.012); this.camera.add(this.cockpit); sc.add(this.camera);
    // Your shots look the same in every camera, but dim right in front of the lens so the guns never flash in your eyes.
    const shotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    shotMat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace('#include <project_vertex>', '#include <project_vertex>\nmat3 im=mat3(instanceMatrix); vec3 sn=normalize(normalMatrix*(im*(normal/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2]))))); float face=abs(dot(sn,normalize(mvPosition.xyz))), far=-mvPosition.z; vNear=smoothstep(4.,18.,far)*mix(face*face,1.,smoothstep(9.,20.,far));'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vNear;'); };
    this.shots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 7), shotMat, 700); this.shots.frustumCulled = false; this.shots.setColorAt(0, new THREE.Color()); sc.add(this.shots);
    this.gems = new Crowd(paint(new THREE.CylinderGeometry(0, 0.24, 0.42, 6).translate(0, 0.21, 0), { c: [1, 0.5, 0.06], glow: 0.55, rough: 0.12 }), skin({ rim: 0xffd080, breathe: 0 }), 240); sc.add(this.gems.mesh);
    for (const k of ['repair', 'power', 'shield', 'nova'] as const) { // pickups carry their icon, so you know what you are chasing
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d')!, col = `rgb(${PICKUP[k].map(v => Math.round(255 * (0.35 + v * 0.65))).join()})`; g.fillStyle = 'rgba(8,3,8,.88)'; g.strokeStyle = col; g.lineWidth = 8; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill(); g.stroke();
      g.translate(26, 26); g.scale(76 / 24, 76 / 24); g.lineWidth = 2.6; g.lineJoin = g.lineCap = 'round'; g.stroke(new Path2D(ICONS[k])); const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
      const mat = new THREE.SpriteMaterial({ map, color: new THREE.Color(1.15, 1.15, 1.15), depthTest: false, depthWrite: false, fog: false }); this.badges.set(k, Array.from({ length: 6 }, () => { const b = new THREE.Sprite(mat); b.renderOrder = 7; b.visible = false; sc.add(b); return b; }));
    }
    this.fittings = new Fittings(ps); this.ship.add(this.fittings.group);
    const dais = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.5, 0.8), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); for (const [a, b, n] of [[2.02, 2.05, 96], [2.2, 2.3, 96], [2.55, 2.56, 96]]) this.dais.add(new THREE.Mesh(new THREE.RingGeometry(a, b, n, 1, 0, a === 2.2 ? 1.2 : 6.2832).rotateX(-Math.PI / 2), dais)); this.dais.position.y = -0.55; this.ship.add(this.dais);
    this.debris = new Debris(m); sc.add(this.debris.crowd.mesh, this.particles.mesh, this.orbs.mesh, this.halos.mesh, this.bars.mesh, this.beams.mesh); this.halos.mesh.renderOrder = 4;
  }
  resize() { const w = innerWidth, h = innerHeight; this.camera.aspect = w / h; this.renderer.setPixelRatio(this.scale); this.renderer.setSize(w, h, false); this.composer.setPixelRatio(this.scale); this.composer.setSize(w, h); }
  /** Lower the resolution if the machine cannot keep up, raise it again when there is room. */
  private adapt(dt: number) {
    if (dt <= 0 || dt > 0.25 || document.hidden) return; // ignore hitches and pauses
    this.fps = lerp(this.fps, 1 / Math.max(dt, 0.001), 0.05); const top = Math.min(devicePixelRatio, this.ceiling);
    if (this.fps < this.goal * 0.87) { this.slow += dt; this.fast = 0; } else { this.slow = 0; this.fast += dt; }
    if (this.trial) { // did the last step down help? If not, the display is capped (30 Hz, power saving), so undo it
      this.trial.t += dt; if (this.trial.t > 2.5) { if (this.fps < this.trial.fps * 1.06) { this.scale = this.trial.scale; this.ceiling = this.scale; this.capped = true; this.resize(); } this.trial = undefined; this.slow = 0; }
      return;
    }
    if (this.slow > 2 && this.scale > this.floor && !this.capped) { this.trial = { fps: this.fps, scale: this.scale, t: 0 }; this.ceiling = this.scale * 0.9; this.scale = Math.max(this.floor, this.scale * 0.8); this.resize(); }
    else if (this.slow > 4 && this.fps < 28 && this.bloom.enabled) { this.bloom.enabled = false; this.slow = 0; } // last resort: drop the glow
    else if (this.fast > 20 && this.scale < top) { this.scale = Math.min(top, this.scale * 1.12); this.fast = 0; this.resize(); }
  }

  // ------------------------------------------------------------ events
  private explode(x: number, z: number, s: number, vx: number, vz: number, col: [number, number, number]) {
    const p = this.particles, n = Math.min(60, Math.round(10 + s * 9));
    p.emit(FLASH, x, 0, z, 0, 0, 0, 0.16 + s * 0.03, s * 3.2, 1, 0.62, 0.32); p.emit(RING, x, 0, z, 0, 0, 0, 0.4 + s * 0.07, s * 2.6, col[0], col[1], col[2]);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (6 + Math.random() * 20) * (0.7 + s * 0.2); p.emit(SPARK, x, 0, z, vx * 0.3 + Math.cos(a) * v, R() * v, vz * 0.3 + Math.sin(a) * v, 0.3 + Math.random() * 0.5, 0.06 + Math.random() * 0.05, col[0], col[1], col[2]); }
    for (let i = 0; i < 5 + s * 4; i++) p.emit(FIRE, x + R() * s, R() * s, z + R() * s, vx * 0.3 + R() * s * 7, R() * 5, vz * 0.3 + R() * s * 7, 0.45 + Math.random() * 0.5, s * (0.6 + Math.random() * 0.7), 1, 0.25, 0.05);
    this.debris.burst(x, z, Math.min(26, Math.round(3 + s * 4)), s, vx, vz); const l = this.lights.sort((a, b) => a.t - b.t)[0]; l.l.position.set(x, 3, z); l.t = 1; l.power = 60 + s * 90;
  }
  event(e: GameEvent) {
    const p = this.particles;
    switch (e.type) {
      case 'hit': if (e.stopped) { for (let i = 0; i < 2; i++) p.emit(SPARK, e.x, 0.1, e.z, R() * 26, R() * 12, 8 + Math.random() * 12, 0.22, 0.045, 1, 0.8, 0.5); break; } for (let i = 0; i < 3; i++) p.emit(SPARK, e.x, 0.1, e.z, R() * 16, R() * 10, 4 + Math.random() * 10, 0.18, 0.05, 0.5, 0.85, 1); if (e.heavy) { p.emit(FIRE, e.x, 0, e.z, 0, 0, 0, 0.4, 0.9, 1, 0.3, 0.05); p.emit(FLASH, e.x, 0, e.z, 0, 0, 0, 0.12, 1.6, 1, 0.6, 0.3); } break;
      case 'explode': this.explode(e.x, e.z, e.size, e.vx, e.vz, ['manta', 'polyp', 'tick', 'brood', 'tentacle', 'hafeye'].includes(e.kind) ? [0.5, 1, 0.15] : e.kind === 'jelly' ? [0.3, 0.8, 1] : e.kind === 'wraith' || e.kind === 'seer' ? [0.6, 0.4, 1] : [1, 0.45, 0.1]); this.shake = Math.min(1.6, this.shake + e.size * e.size * 0.035); break;
      case 'hurt': this.shake = Math.min(1.6, this.shake + 0.7); for (let i = 0; i < 22; i++) p.emit(SPARK, e.x, 0, e.z, R() * 26, R() * 18, R() * 26, 0.45, 0.07, 1, 0.3, 0.1); p.emit(FLASH, e.x, 0, e.z, 0, 0, 0, 0.2, 4, 1, 0.2, 0.1); break;
      case 'blocked': p.emit(RING, e.x, 0, e.z, 0, 0, 0, 0.3, 3, 0.4, 0.6, 1); break;
      case 'died': this.explode(e.x, e.z, 3.6, 0, 0, [0.4, 0.8, 1]); this.shake = 1.6; break;
      case 'pickup': { const c = PICKUP[e.kind]; p.emit(FLASH, e.x, 0, e.z, 0, 0, 0, 0.2, e.kind === 'crystal' ? 0.9 : 2.4, ...c); if (e.kind !== 'crystal') p.emit(RING, e.x, 0, e.z, 0, 0, 0, 0.5, 2.8, ...c); break; }
      case 'nova': p.emit(FLASH, e.x, 0, e.z, 0, 0, 0, 0.5, 26, 1, 0.75, 0.5); for (let i = 0; i < 4; i++) p.emit(RING, e.x, 0.1 * i, e.z, 0, 0, 0, 0.8 + i * 0.22, 46 - i * 6, 1, 0.55 - i * 0.08, 0.25); for (let i = 0; i < 130; i++) { const a = Math.random() * 6.283, v = 40 + Math.random() * 70; p.emit(SPARK, e.x, 0, e.z, Math.cos(a) * v, R() * 14, Math.sin(a) * v, 0.8, 0.09, 1, 0.6, 0.3); } this.shake = 1.2; break;
      case 'fizzle': for (let i = 0; i < 4; i++) p.emit(SPARK, e.x, 0, e.z, R() * 14, R() * 8, R() * 14, 0.35, 0.06, 1, 0.2, 0.6); p.emit(FLASH, e.x, 0, e.z, 0, 0, 0, 0.25, 1.6, 1, 0.1, 0.5); break;
      case 'enemyfire': p.emit(FLASH, e.x, 0, e.z + 0.8, 0, 0, 0, 0.16, 2.4, 1, 0.08, 0.5); for (let i = 0; i < 7; i++) p.emit(SPARK, e.x, 0, e.z + 0.8, R() * 16, R() * 8, 3 + Math.random() * 10, 0.3, 0.05, 1, 0.1, 0.6); break;
      case 'lance': this.lances.push({ x: e.x, z: e.z, w: 0.55 + e.level * 0.12, t: 0 }); this.shake = Math.min(1.6, this.shake + 0.12); break;
      case 'beam': this.shake = Math.min(1.6, this.shake + 0.22); break;
      case 'aegis': p.emit(RING, e.x, 0, e.z, 0, 0, 0, 0.5, 2.4, 0.4, 0.75, 1); break;
      case 'bossphase': this.shake = 1.4; break;
    }
  }
  cut() { this.snap = true; }
  consider(id?: UpgradeId) { this.fittings.preview = id; this.spin = 0; }
  /** Where something on the flight plane appears on screen. */
  project(x: number, z: number): { x: number; y: number } { const v = new THREE.Vector3(x, 0, z).project(this.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }

  // ------------------------------------------------------------ frame
  frame(w: World, alpha: number, dt: number) {
    time.value += dt; const t = time.value, p = w.player, ix = (b: { x: number; px: number }) => lerp(b.px, b.x, alpha), iz = (b: { z: number; pz: number }) => lerp(b.pz, b.z, alpha), x = ix(p), z = iz(p);
    this.adapt(dt); this.scenery.wind = this.staged ? 0 : w.wind;
    // player
    this.ship.visible = !p.dead; this.ship.position.set(x, this.staged ? Math.sin(t * 1.3) * 0.08 : 0, z); this.ship.rotation.set(-p.vz * 0.008, -p.bank * 0.12, this.staged ? Math.sin(t * 0.9) * 0.05 : p.bank);
    const blink = p.mercy > 0 && w.hits > 0 && !this.staged && Math.sin(t * 50) > 0.3; this.shipBody.visible = !blink; const first = this.mode === 'cockpit' && !this.staged; this.marker.visible = !this.staged && !first; this.cockpit.visible = first; for (const f of this.flames) { f.visible = !first; f.scale.z = 1.35 + -p.vz * 0.04; }
    (this.shield.material as THREE.ShaderMaterial).uniforms.uA.value = p.shield > 0 ? (p.shield < 1.5 ? 0.5 + 0.5 * Math.sin(t * 22) : 1) : 0.3; this.shield.visible = (p.shield > 0 || (this.loadout.aegis > 0 && p.aegisT === 0)) && !first && (!this.staged || this.fittings.preview === 'aegis');
    const bay = this.staged ? this.bay?.() : undefined, want = this.fittings.preview; this.fittings.group.visible = !blink; this.dais.visible = !!bay; this.dais.rotation.y = t * 0.25;
    this.sun.key.intensity = bay ? 1.5 : 3.3; this.sun.back.intensity = bay ? 0.5 : 2.6; this.sun.fill.intensity = bay ? 1.5 : 0.9; // softer light in the hangar, or bare metal burns out
    if (this.fittings.update(this.loadout, dt, !!bay)) { for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283; this.particles.emit(SPARK, x + Math.cos(a) * 0.9, 0.1, z + Math.sin(a) * 0.9, Math.cos(a) * 9, R() * 8, Math.sin(a) * 9, 0.5, 0.03, 0.3, 0.85, 1); } this.particles.emit(RING, x, -0.2, z, 0, 0, 0, 0.6, 2.6, 0.3, 0.8, 1); }
    const count = bay ? Math.min(4, this.loadout.pods + (want === 'pods' ? 1 : 0)) : 0, bob = Math.sin(t * 2.2) * 0.08, pods: [number, number][] = bay ? ([[p.x + 2.1, p.z + 0.5 + bob], [p.x - 2.1, p.z + 0.5 - bob], [p.x + 3.1, p.z + 1.4 - bob], [p.x - 3.1, p.z + 1.4 + bob]] as [number, number][]).slice(0, count) : w.podPositions();
    this.pods.forEach((m, i) => { m.visible = !p.dead && i < pods.length; m.material = bay && i >= this.loadout.pods ? this.fittings.ghost : this.shipBody.material; if (m.visible) { m.position.set(pods[i][0] - p.x + x, 0, pods[i][1] - p.z + z); m.rotation.z = p.bank * 0.7; } });
    // enemies
    for (const c of this.crowds.values()) c.begin(); this.orbs.begin(); this.bars.begin(); this.halos.begin(); this.beams.begin();
    for (const b of w.beams) this.beams.add(lerp(b.px, b.x, alpha), b.z, 15, b.w / 2, b.t < b.warn ? (b.t / b.warn) * 0.999 : 1 + Math.min(1, (b.t - b.warn) / b.live)); this.lances = this.lances.filter(l => (l.t += dt * 3.6) < 1); for (const l of this.lances) this.beams.add(l.x, -46, l.z - 1.8, l.w, 1 + l.t, true); this.beams.end();
    for (const e of w.enemies) {
      const ex = ix(e), ez = iz(e), ph = e.id * 1.7; let rx = 0, ry = e.rot, rz = e.tilt, key: Parameters<typeof this.crowds.get>[0] = e.kind;
      if (e.kind === 'spore') { ry = t * 0.7 + ph; rx = t * 0.5 + ph; } else if (e.kind === 'rock') { rx = t * 0.6 + ph; ry = t * 0.4 + ph; key = e.variant === 0 ? 'rock' : e.variant === 1 ? 'rock1' : 'rock2'; } else if (e.kind === 'urchin') { rx = t * 0.5 + ph; rz = t * 0.35 + ph; } else if (e.kind === 'tooth') ry = ph; else if (e.kind === 'seer') { ry = Math.atan2(x - ex, z - ez) * 0.7; rz = Math.sin(t * 0.9) * 0.12; } else if (e.kind === 'jelly') rx = 0.35; else if (e.kind === 'nautilus') { ry = Math.atan2(x - ex, z - ez) * 0.6; rz = Math.sin(t * 1.2) * 0.1; }
      const ey = e.boss ? e.y - (e.kind === 'hafgufa' ? 2.2 : e.kind === 'heart' ? 0.6 : 0) : e.kind === 'polyp' ? -0.4 : 0, open = e.kind === 'crab' && !e.guard && e.t > 2 ? 0.45 + 0.25 * Math.sin(t * 16) : 0; if (e.hidden < 1) this.crowds.get(key)!.add(ex, ey, ez, rx, ry, rz, e.scale * (1 - e.hidden), Math.max(e.flash * (e.boss ? 0.3 : 0.62), open), ph);
      if (e.hidden > 0 && dt > 0 && Math.random() < 0.6) this.particles.emit(SPARK, ex + R() * 3 * e.scale, R(), ez + R() * 3 * e.scale, R() * 5, R() * 5, R() * 5, 0.5, 0.05, 0.5, 0.35, 1);
      if (e.elite) this.halos.add(ex, -0.3, ez, e.r * 2.1 + 0.2 * Math.sin(t * 6), 0.75, 0.48, 0.1, HALO); if (e.kind === 'reaper' && e.z > -18 && e.fireAt - e.t < 0.01 && dt > 0) this.particles.emit(FIRE, ex, 0, ez - 1, 0, 0, -6, 0.4, 0.8, 1, 0.2, 0.05);
      // a ring closes in on whatever is about to fire
      const wait = e.fireAt - e.t; if (e.fire && e.fire.every > 0.4 && wait > 0 && wait < 0.45 && ez > -46 && ez < z - 4) this.orbs.add(ex, 0, ez, e.r * 1.7, 0.999 * (1 - wait / 0.45), 0, 0, CHARGE);
      if (!e.invulnerable && !e.dead && e.hidden < 0.5 && (e.kind !== 'centiseg' || e.hp < e.maxHp) && ez > (this.dark ? -24 : -50)) this.healthBar(e, ex, ey, ez, dt);
      if ((e.kind === 'bossclaw' || e.kind === 'tentacle') && w.boss) { const b = w.boss.lead, side = e.kind === 'tentacle' ? (e.variant < 2 ? -1 : 1) : e.variant, bx = ix(b) + side * (e.kind === 'tentacle' ? 7.5 : 4.4), bz = iz(b) + (e.kind === 'tentacle' ? 5 : 0.4); for (let i = 1; i <= 7; i++) { const k = i / 8; this.crowds.get('bossarm')!.add(lerp(bx, ex, k) + Math.sin(k * Math.PI) * side * 1.8, Math.sin(k * Math.PI) * -0.6, lerp(bz, ez - 1.4, k), 0, Math.atan2(ex - bx, ez - bz), 0, 1.25 - k * 0.35, 0, i); } }
    }
    for (const c of this.crowds.values()) c.end(); this.bars.end();
    // shots
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color(); let n = 0;
    for (const s of w.shots) { if (n >= 700 || this.staged) break; const miss = s.type === 2; Q.setFromAxisAngle(Y, Math.atan2(s.vx, s.vz)); M4.compose(V.set(ix(s), 0, iz(s)), Q, miss ? S.set(0.12, 0.12, 0.4) : S.set(0.075, 0.075, s.type ? 0.6 : 0.85)); this.shots.setMatrixAt(n, M4); /* they fade as they weaken */ this.shots.setColorAt(n, (miss ? C.setRGB(3, 1.4, 0.5) : s.type ? C.setRGB(0.3, 1.3, 1.5) : C.setRGB(0.55, 1.9, 2.9)).multiplyScalar(falloff(s) ** 1.3)); n++; if (miss && dt > 0) this.particles.emit(FIRE, ix(s), 0, iz(s), -s.vx * 0.1, 0, -s.vz * 0.1, 0.35, 0.34, 1, 0.35, 0.08); }
    this.shots.count = n; this.shots.visible = n > 0; this.shots.instanceMatrix.needsUpdate = true; this.shots.instanceColor!.needsUpdate = true;
    for (const b of w.bullets) {
      const bx = ix(b), bz = iz(b); this.orbs.add(bx, 0, bz, (b.big ? 0.88 : 1.12) * Math.min(1, 0.4 + b.age * 6), Math.abs(Math.sin(b.vx * 12.9 + b.vz * 78.2)), b.fast ? 1 : 0, 0, b.big ? ORB : BOLT, b.vx, b.vz);
      if (Math.random() < dt * 11) this.particles.emit(SPARK, bx + R() * 0.4, R() * 0.3, bz + R() * 0.4, b.vx * 0.25 + R() * 3.5, R() * 3, b.vz * 0.25 + R() * 3.5, 0.3 + Math.random() * 0.4, 0.045, 1, 0.08, 0.55);
    }
    this.orbs.end();
    const used: Partial<Record<PickupKind, number>> = {}; for (const l of this.badges.values()) for (const b of l) b.visible = false; this.gems.begin();
    for (const c of w.pickups) { const [r, g, b] = PICKUP[c.kind], cx = ix(c), cz = iz(c), bob = Math.sin(t * 4 + c.x) * 0.1; if (c.kind === 'crystal' || c.kind === 'bigcrystal') { const s = c.kind === 'crystal' ? 0.9 : 1.6; this.gems.add(cx, bob, cz, 0, t * 3 + c.x, 0, s); this.gems.add(cx, bob, cz, Math.PI, -t * 3 - c.x, 0, s); this.halos.add(cx, bob, cz, s * 0.75, r * 0.5, g * 0.5, b * 0.5, HALO); } else { const i = used[c.kind] = (used[c.kind] ?? -1) + 1, m = this.badges.get(c.kind)?.[i]; if (m) { m.visible = true; m.position.set(cx, bob, cz); m.scale.setScalar(1.75 + 0.12 * Math.sin(t * 6)); } this.halos.add(cx, bob, cz, 1.7 + 0.2 * Math.sin(t * 6), r * 1.5, g * 1.5, b * 1.5, HALO); } }
    this.gems.end(); this.halos.end(); this.debris.update(dt); this.particles.flush();
    for (const l of this.lights) { l.t = Math.max(0, l.t - dt * 3.2); l.l.intensity = l.power * l.t * l.t; }
    this.moveCamera(x, z, p.bank, dt); this.scenery.update(dt, this.camera); this.composer.render(dt);
  }
  /** Tough enemies always show their health; small ones once they have been hit. */
  private healthBar(e: Enemy, x: number, y: number, z: number, dt: number) {
    const hp = Math.max(0, e.hp / e.maxHp); let ghost = this.shown.get(e) ?? hp; ghost = Math.max(hp, ghost - dt * 0.7); this.shown.set(e, ghost);
    if (hp < 1 || (e.maxHp >= 16 && e.kind !== 'rock')) this.bars.add(x, y, z, Math.min(2.2, Math.max(0.55, e.r * 0.7)), e.r * 1.15, hp, ghost);
  }
  private moveCamera(x: number, z: number, bank: number, dt: number) {
    const cam = this.camera, a = cam.aspect, far = Math.max(1, 1.25 / a), P = new THREE.Vector3(), L = new THREE.Vector3(), U = new THREE.Vector3(0, 1, 0); let fov = 52, k = 9;
    const rect = this.staged ? this.bay?.() : undefined; if (!rect) cam.clearViewOffset();
    if (rect) { // hangar: frame the ship inside its bay, turned towards the part being looked at
      const want = this.fittings.preview, face = { cannon: 2.35, wings: 2.0, missiles: 0.75, pods: 0.7, rate: 0.45, hull: 2.2, magnet: 0.35, nova: 0.55, aegis: 2.2, lance: 2.5 }[want ?? 'cannon'], W = innerWidth, H = innerHeight, wide = want === 'pods' || this.loadout.pods ? (this.loadout.pods > 1 || want === 'pods' ? 7.6 : 6) : 4.8; fov = 32; k = 5;
      this.yaw += (face + Math.sin(time.value * 0.35) * 0.28 + this.spin - this.yaw) * (1 - Math.exp(-dt * 4)); const tan = 2 * Math.tan((fov * Math.PI) / 360), d = Math.max((2.7 * H) / (tan * rect.height), (wide * H) / (tan * rect.width));
      P.set(x + Math.sin(this.yaw) * d * 0.86, d * 0.5, z + Math.cos(this.yaw) * d * 0.86); L.set(x, -0.05, z); cam.setViewOffset(W, H, W / 2 - (rect.left + rect.width / 2), H / 2 - (rect.top + rect.height / 2), W, H);
    } else if (this.staged) { this.orbit += dt * 0.13; const o = Math.sin(this.orbit) * 0.75 + 0.5, d = 6.4 * Math.max(1, 1.1 / a); P.set(x + Math.sin(o) * d, 2.3, z - Math.cos(o) * d * -1); const side = a > 1.1 ? 2.0 : 0; L.set(x - Math.cos(o) * side, a > 1.1 ? 0.2 : -1.2, z + Math.sin(o) * side); fov = 40; k = 3; }
    else if (this.mode === 'chase') { const h = (10.5 + this.tuning.tilt * 9) * this.tuning.zoom * far, b = (15.5 - this.tuning.tilt * 6) * this.tuning.zoom * far; P.set(x * 0.6, h, z * 0.35 + b); L.set(x * 0.62, 0, z * 0.35 - 10.5); }
    else if (this.mode === 'classic') { P.set(x * 0.12, 45 * this.tuning.zoom * Math.max(1, 0.62 / a), -10.5); L.set(x * 0.12, 0, -11); U.set(0, 0, -1); fov = 50; }
    else { P.set(x, 1.0, z - 0.55); L.set(x, -1.6, z - 14); U.set(-Math.sin(bank * -0.45), Math.cos(bank * 0.45), 0); fov = 72; k = 26; }
    const f = this.snap ? 1 : 1 - Math.exp(-dt * k); this.snap = false; this.pos.lerp(P, f); this.look.lerp(L, f); this.up.lerp(U, f).normalize(); cam.fov = lerp(cam.fov, fov, f);
    this.shake = Math.max(0, this.shake - dt * 2.4); const s = this.shake * this.shake * (this.mode === 'cockpit' ? 0.1 : 0.42); cam.position.set(this.pos.x + R() * s, this.pos.y + R() * s, this.pos.z + R() * s); cam.up.copy(this.up); cam.lookAt(this.look); cam.updateProjectionMatrix();
  }
  /** Where a screen point lands on the flight plane. */
  toField(cx: number, cy: number): { x: number; z: number } | undefined {
    const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((cx / innerWidth) * 2 - 1, 1 - (cy / innerHeight) * 2), this.camera); const v = r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); return v ? { x: v.x, z: v.z } : undefined;
  }
}
