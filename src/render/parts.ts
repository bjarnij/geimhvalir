import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { UPGRADES, type Loadout, type UpgradeId } from '../game/upgrades.ts';
import { time } from './models.ts';

// Hardware bolted onto the ship: one piece for every upgrade level, so what you buy is what you see.
// Ship space: -z is the nose, wings reach x = 1.47 at z = 0.8, engines sit at x = 0.44.
type V3 = [number, number, number];
interface Look { c: V3; glow?: number; metal?: number; rough?: number }
const STEEL: Look = { c: [0.09, 0.1, 0.12], metal: 0.9, rough: 0.3 }, PLATE: Look = { c: [0.5, 0.47, 0.45], metal: 0.75, rough: 0.3 }, RED: Look = { c: [0.55, 0.05, 0.02], metal: 0.4, rough: 0.35 };
const ICE: Look = { c: [0.12, 0.7, 1], glow: 2.4 }, AMBER: Look = { c: [1, 0.36, 0.05], glow: 2.4 }, GOLD: Look = { c: [1, 0.6, 0.1], glow: 1.5, metal: 0.6 }, WHITE: Look = { c: [1, 0.85, 0.6], glow: 2.2 };

/** Fill in the vertex data the shared skin material reads. */
export function paint(g: THREE.BufferGeometry, l: Look): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal') out.deleteAttribute(k); const n = out.getAttribute('position').count;
  const fill = (v: number[]) => new THREE.BufferAttribute(new Float32Array(n * v.length).map((_, i) => v[i % v.length]), v.length);
  for (const [k, v] of [['color', l.c], ['aglow', [l.glow ?? 0]], ['ametal', [l.metal ?? 0.3]], ['arough', [l.rough ?? 0.3]], ['aflex', [0]]] as [string, number[]][]) out.setAttribute(k, fill(v)); return out;
}
const rod = (a: V3, b: V3, r0: number, r1: number, l: Look, seg = 12) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), g = new THREE.CylinderGeometry(r1, r0, A.distanceTo(B), seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return paint(g, l); };
const ring = (p: V3, r: number, w: number, l: Look) => paint(new THREE.TorusGeometry(r, w, 8, 22).translate(...p), l);
const box = (p: V3, s: V3, l: Look, yaw = 0, roll = 0) => paint(new THREE.BoxGeometry(...s).rotateZ(roll).rotateY(yaw).translate(...p), l);
const ball = (p: V3, r: number, l: Look) => paint(new THREE.IcosahedronGeometry(r, 2).translate(...p), l);
const both = (f: (s: number) => THREE.BufferGeometry[]) => [...f(-1), ...f(1)];
const wingGun = (s: number, a: number, x: number) => { const z = 0.42, d = 0.62; return [rod([s * x, -0.06, z + 0.3], [s * (x + Math.sin(a) * d), -0.06, z - Math.cos(a) * d], 0.055, 0.032, STEEL), ring([s * (x + Math.sin(a) * d), -0.06, z - Math.cos(a) * d], 0.042, 0.014, ICE)]; };
const missile = (s: number, x: number, y: number, z: number) => [rod([s * x, y, z + 0.34], [s * x, y, z - 0.2], 0.058, 0.058, PLATE), rod([s * x, y, z - 0.2], [s * x, y, z - 0.4], 0.058, 0.006, RED), box([s * x, y, z + 0.28], [0.22, 0.014, 0.12], RED), box([s * x, y, z + 0.28], [0.014, 0.2, 0.12], RED), box([s * x, y - 0.07, z], [0.05, 0.06, 0.34], STEEL)];

const PARTS: Record<Exclude<UpgradeId, 'pods'>, (() => THREE.BufferGeometry[])[]> = {
  cannon: [
    () => both(s => [rod([s * 0.2, -0.05, -0.4], [s * 0.2, -0.05, -0.95], 0.075, 0.06, STEEL), ring([s * 0.2, -0.05, -1.1], 0.04, 0.02, ICE)]),
    () => [rod([0, -0.13, -0.6], [0, -0.1, -1.75], 0.07, 0.04, STEEL), ring([0, -0.1, -1.75], 0.045, 0.018, ICE)],
    () => [rod([0, -0.13, -0.7], [0, -0.115, -1.3], 0.095, 0.075, PLATE), ring([0, -0.11, -1.35], 0.07, 0.02, ICE)],
    () => both(s => [box([s * 0.44, -0.03, -0.42], [0.13, 0.11, 0.42], PLATE), rod([s * 0.44, -0.02, -0.5], [s * 0.44, -0.02, -1.3], 0.05, 0.032, STEEL), ring([s * 0.44, -0.02, -1.3], 0.038, 0.016, ICE)]),
    () => both(s => [rod([s * 0.44, -0.02, -0.65], [s * 0.44, -0.02, -1.02], 0.07, 0.06, PLATE), ring([s * 0.44, -0.02, -1.05], 0.058, 0.018, ICE), ring([s * 0.2, -0.05, -0.98], 0.066, 0.018, ICE)]),
    () => both(s => [box([s * 0.32, -0.12, -0.3], [0.2, 0.1, 0.6], STEEL), box([s * 0.32, -0.12, -0.62], [0.16, 0.06, 0.06], ICE)]),
    () => both(s => [rod([s * 0.68, -0.05, -0.05], [s * 0.68, -0.05, -1.05], 0.06, 0.036, STEEL), ring([s * 0.68, -0.05, -1.05], 0.045, 0.018, ICE), box([s * 0.6, -0.05, 0.02], [0.24, 0.12, 0.26], PLATE)]),
    () => both(s => [box([s * 0.2, 0.0, -0.62], [0.09, 0.05, 0.5], GOLD), ring([s * 0.68, -0.05, -0.72], 0.066, 0.02, GOLD), ring([s * 0.44, -0.02, -0.82], 0.066, 0.02, GOLD)]),
  ],
  wings: [
    () => both(s => [box([s * 1.2, -0.05, 0.66], [0.2, 0.12, 0.34], PLATE, s * -0.2), ...wingGun(s, 0.2, 1.2)]),
    () => both(s => [box([s * 1.36, -0.07, 0.72], [0.16, 0.12, 0.28], PLATE, s * -0.42), ...wingGun(s, 0.42, 1.34)]),
    () => both(s => [box([s * 1.27, 0.03, 0.72], [0.26, 0.05, 0.2], AMBER, s * -0.3), rod([s * 1.24, -0.06, 0.3], [s * 1.28, -0.06, 0.08], 0.062, 0.055, PLATE), rod([s * 1.45, -0.06, 0.32], [s * 1.53, -0.06, 0.12], 0.062, 0.055, PLATE)]),
    () => both(s => [box([s * 1.52, 0.06, 0.95], [0.05, 0.3, 0.34], PLATE, 0, s * -0.3), box([s * 1.56, 0.2, 0.95], [0.03, 0.04, 0.3], ICE, 0, s * -0.3)]),
    () => both(s => [box([s * 1.27, -0.12, 0.6], [0.3, 0.06, 0.36], GOLD, s * -0.3), ring([s * 1.32, -0.06, -0.18], 0.06, 0.02, GOLD), ring([s * 1.59, -0.06, -0.14], 0.06, 0.02, GOLD)]),
  ],
  missiles: [() => both(s => missile(s, 0.74, 0.16, 0.42)), () => both(s => [box([s * 0.74, 0.075, 0.42], [0.18, 0.03, 0.62], AMBER)]), () => both(s => missile(s, 0.98, 0.12, 0.56)), () => both(s => missile(s, 0.62, -0.16, 0.5)), () => both(s => [box([s * 0.86, 0.02, 0.5], [0.4, 0.04, 0.12], GOLD), ...missile(s, 0.86, -0.14, 0.62)])],
  rate: [0.42, 0.57, 0.72, 0.87, 0.27].map(z => () => both(s => [box([s * 0.17, 0.215, z], [0.17, 0.05, 0.085], AMBER, 0, s * -0.25)])),
  hull: [
    () => both(s => [box([s * 0.2, 0.09, -0.82], [0.05, 0.13, 0.62], PLATE, s * 0.16, s * 0.35)]),
    () => both(s => [paint(new THREE.CylinderGeometry(0.2, 0.19, 0.46, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(s * 0.44, 0.02, 0.1), PLATE)]),
    () => both(s => [box([s * 1.0, -0.035, 0.22], [1.0, 0.1, 0.09], PLATE, s * -0.735), box([s * 1.0, -0.03, 0.2], [0.8, 0.03, 0.1], RED, s * -0.735)]),
    () => both(s => [box([s * 0.44, 0.19, 0.72], [0.26, 0.05, 0.46], PLATE), box([s * 0.6, 0.12, 0.72], [0.05, 0.16, 0.46], PLATE)]),
    () => both(s => [box([s * 0.1, 0.13, -1.05], [0.1, 0.06, 0.4], PLATE, s * 0.08, s * 0.3), box([s * 0.27, 0.0, -0.4], [0.05, 0.18, 0.5], RED, s * 0.12)]),
    () => both(s => [box([s * 0.85, 0.06, 0.52], [0.42, 0.05, 0.3], PLATE, s * -0.5), box([s * 0.85, 0.09, 0.52], [0.3, 0.02, 0.05], ICE, s * -0.5)]),
    () => both(s => [box([s * 0.62, -0.1, 0.4], [0.06, 0.2, 0.9], PLATE), box([s * 0.3, -0.18, 0.3], [0.3, 0.05, 0.9], PLATE)]),
    () => both(s => [box([s * 1.05, 0.0, 0.16], [0.9, 0.13, 0.05], GOLD, s * -0.735), box([s * 0.44, 0.225, 0.72], [0.12, 0.03, 0.4], GOLD)]),
  ],
  magnet: [0.98, 0.86, 0.74].map((z, i) => () => [ring([0, 0.03, z], 0.235 + i * 0.03, 0.026, GOLD)]),
  nova: [[0, 0.5], [0, 0.68], [0.15, 0.59], [-0.15, 0.59]].map(([x, z]) => () => [ring([x, 0.25, z], 0.085, 0.018, STEEL), ball([x, 0.26, z], 0.075, WHITE)]),
  aegis: [
    () => both(s => [rod([s * 0.3, 0.12, -0.28], [s * 0.52, 0.36, -0.2], 0.03, 0.02, STEEL), ball([s * 0.53, 0.38, -0.2], 0.06, ICE)]),
    () => both(s => [rod([s * 0.5, 0.1, 0.95], [s * 0.72, 0.4, 1.05], 0.03, 0.02, STEEL), ball([s * 0.73, 0.42, 1.05], 0.06, ICE)]),
    () => both(s => [ring([s * 0.53, 0.38, -0.2], 0.11, 0.016, GOLD), ring([s * 0.73, 0.42, 1.05], 0.11, 0.016, GOLD)]),
  ],
  lance: [
    () => [rod([0, -0.2, 0.3], [0, -0.2, -1.2], 0.085, 0.07, STEEL), ring([0, -0.2, -1.2], 0.075, 0.025, ICE), ball([0, -0.2, -1.2], 0.05, WHITE)],
    () => [-0.95, -0.7, -0.45].map(z => ring([0, -0.2, z], 0.115, 0.024, ICE)),
    () => both(s => [rod([s * 0.13, -0.2, 0.2], [s * 0.1, -0.2, -1.45], 0.026, 0.012, PLATE), ball([s * 0.1, -0.2, -1.45], 0.025, ICE)]),
    () => [box([0, -0.31, -0.2], [0.08, 0.1, 1.0], GOLD), ring([0, -0.2, -1.32], 0.13, 0.02, GOLD)],
  ],
};

/** Shows what is fitted, plus a glowing outline of whatever is being considered in the hangar. */
export class Fittings {
  group = new THREE.Group(); preview?: UpgradeId; ghost: THREE.ShaderMaterial; private parts: { id: UpgradeId; level: number; mesh: THREE.Mesh; pop: number }[] = []; private skin: THREE.Material; private seen = '';
  constructor(skin: THREE.Material) {
    this.skin = skin;
    this.ghost = new THREE.ShaderMaterial({ uniforms: { uTime: time }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vN,vV,vP;void main(){vP=position;vN=normalMatrix*normal;vec4 mv=modelViewMatrix*vec4(position,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}', fragmentShader: 'varying vec3 vN,vV,vP;uniform float uTime;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));float scan=.6+.4*sin(vP.z*60.+uTime*9.);gl_FragColor=vec4(vec3(.15,.75,1.3)*(.22+f*1.1)*scan*(.75+.25*sin(uTime*5.)),1.);}' });
    for (const [id, levels] of Object.entries(PARTS)) levels.forEach((make, i) => { const mesh = new THREE.Mesh(mergeGeometries(make()), skin); mesh.visible = false; this.group.add(mesh); this.parts.push({ id: id as UpgradeId, level: i + 1, mesh, pop: 1 }); });
    if (import.meta.env.DEV) for (const u of UPGRADES) if (u.id !== 'pods' && PARTS[u.id].length !== u.costs.length) throw new Error(`${u.id}: a part is missing for a level`);
  }
  /** True when `id` was just raised, so the caller can celebrate. */
  update(l: Loadout, dt: number, hangar: boolean): boolean {
    const now = Object.values(l).join(), bought = this.seen !== '' && now !== this.seen && hangar; this.seen = now;
    for (const p of this.parts) {
      const on = l[p.id] >= p.level, maybe = hangar && this.preview === p.id && l[p.id] === p.level - 1; if (on && p.mesh.material === this.ghost && p.mesh.visible) p.pop = 0;
      p.mesh.visible = on || maybe; p.mesh.material = maybe ? this.ghost : this.skin; p.mesh.renderOrder = maybe ? 6 : 0; p.pop = Math.min(1, p.pop + dt * 3.5); const s = 1 + Math.sin(p.pop * Math.PI) * 0.16; p.mesh.scale.setScalar(s);
    }
    return bought;
  }
}
