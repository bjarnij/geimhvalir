import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const time = { value: 0 };
export type Models = Record<string, THREE.BufferGeometry>;

export async function loadModels(): Promise<Models> {
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/geimhvalir.glb`); const out: Models = {};
  gltf.scene.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return; const g = o.geometry as THREE.BufferGeometry;
    for (const k of ['glow', 'metal', 'rough', 'flex']) { const a = g.getAttribute(`_${k}`); if (!a) throw new Error(`${o.name} lacks _${k}`); g.deleteAttribute(`_${k}`); g.setAttribute(`a${k}`, a); }
    out[o.name] = g;
  });
  return out;
}

/** A plainer copy for things far away: all points within one `cell` become one, and triangles that collapse are dropped. Glowing points are kept apart, so lights stay crisp. */
export function plain(geo: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const pos = geo.getAttribute('position'), glow = geo.getAttribute('aglow'), normal = geo.getAttribute('normal'), first: number[] = [], ix = geo.index!, cells = new Map<string, number>(), of: number[] = [], size: number[] = [], out = new THREE.BufferGeometry(), keep: number[] = [];
  for (let i = 0; i < pos.count; i++) { const k = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(v => Math.round(v / cell)).join() + (glow.getX(i) > 0.4); let c = cells.get(k); if (c === undefined) { cells.set(k, c = cells.size); first[c] = i; } of[i] = c; size[c] = (size[c] ?? 0) + 1; }
  for (const [name, a] of Object.entries(geo.attributes)) { const n = a.itemSize, d = new Float32Array(cells.size * n); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) d[of[i] * n + j] += a.getComponent(i, j) / size[of[i]]; out.setAttribute(name, new THREE.BufferAttribute(d, n)); }
  for (let i = 0; i < ix.count; i += 3) { const a = of[ix.getX(i)], b = of[ix.getX(i + 1)], c = of[ix.getX(i + 2)]; if (a !== b && b !== c && c !== a) keep.push(a, b, c); }
  const N = new THREE.Vector3(), n = out.getAttribute('normal'); for (let c = 0; c < n.count; c++) { N.fromBufferAttribute(n, c); if (N.length() < 0.2) N.fromBufferAttribute(normal, first[c]); /* opposite sides cancelled out */ N.normalize(); n.setXYZ(c, N.x, N.y, N.z); }
  out.setIndex(keep); return out;
}

export interface SkinOptions { rim?: number | THREE.Color; rimPower?: number; flap?: number; /** How tight the ripple is: large animals need a small number. */ wave?: number; speed?: number; breathe?: number; glow?: number; dim?: number; instanced?: boolean }
/** One physically based material that reads its look from the vertex data baked in Blender. */
export function skin(o: SkinOptions = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const inst = o.instanced ?? true;
  m.customProgramCacheKey = () => `skin-${inst}`;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: time, uRim: { value: o.rim instanceof THREE.Color ? o.rim : new THREE.Color(o.rim ?? 0xff4a22) }, uRimPower: { value: o.rimPower ?? 0.9 }, uMotion: { value: new THREE.Vector3(o.flap ?? 1, o.speed ?? 6, o.breathe ?? 0.02) }, uWave: { value: o.wave ?? 1 }, uGlow: { value: o.glow ?? 1 }, uDim: { value: o.dim ?? 1 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aglow, ametal, arough, aflex; ${inst ? 'attribute vec2 iFx;' : ''}
      uniform float uWave; uniform float uTime; uniform vec3 uMotion; varying vec3 vPbr; varying vec2 vFx;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vPbr = vec3(aglow, ametal, arough); vFx = ${inst ? 'iFx' : 'vec2(0.0)'};
      transformed *= 1.0 + uMotion.z * sin(uTime * 2.6 + vFx.y);
      transformed.y += sin(uTime * uMotion.y + vFx.y + (abs(position.x) * 0.7 + position.z * 0.9) * uWave) * aflex * uMotion.x;
      transformed.x += cos(uTime * uMotion.y * 0.6 + vFx.y + position.z * 1.3 * uWave) * aflex * uMotion.x * 0.35;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPbr; varying vec2 vFx; uniform vec3 uRim; uniform float uRimPower, uTime, uGlow, uDim;`)
      .replace('#include <opaque_fragment>', 'outgoingLight *= uDim;\n#include <opaque_fragment>')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vPbr.z, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPbr.y;')
      .replace('#include <emissivemap_fragment>', `
      float pulse = 0.82 + 0.18 * sin(uTime * 4.0 + vFx.y);
      totalEmissiveRadiance += vColor.rgb * vPbr.x * pulse * uGlow * 1.25;
      diffuseColor.rgb *= 1.0 - min(vPbr.x, 0.85);
      float ndv = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
      totalEmissiveRadiance += uRim * uRimPower * pow(1.0 - ndv, 3.2) * 0.55;
      totalEmissiveRadiance += vec3(1.0, 0.72, 0.5) * vFx.x * 0.42;`);
  };
  return m;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), B = new THREE.Sphere();
/** Instanced crowd of one model, refilled every frame. */
export class Crowd {
  mesh: THREE.InstancedMesh; private fx: THREE.InstancedBufferAttribute; n = 0; max: number;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, max: number) {
    const g = geo.clone(); this.max = max; this.fx = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iFx', this.fx);
    this.mesh = new THREE.InstancedMesh(g, mat, max); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false;
  }
  /** When set, whatever lies outside it is left out: it would cost as much to draw as something you can see. */ sight?: THREE.Frustum;
  begin() { this.n = 0; }
  add(x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number, flash = 0, phase = 0, sx = 1) {
    if (this.n >= this.max) return; Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')); M.compose(P.set(x, y, z), Q, S.set(s * sx, s, s)); if (this.sight) { const g = this.mesh.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); B.copy(g.boundingSphere!).applyMatrix4(M); B.radius += s * 1.5; /* room to sway */ if (!this.sight.intersectsSphere(B)) return; } this.mesh.setMatrixAt(this.n, M); this.fx.setXY(this.n, flash, phase); this.n++;
  }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.fx.needsUpdate = true; } }
}
