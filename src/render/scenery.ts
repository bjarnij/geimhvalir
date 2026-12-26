import * as THREE from 'three';
import { Crowd, plain, skin, time, type Models } from './models.ts';
import type { Zone } from '../game/waves.ts';
import { LOOKS, type Look } from './themes.ts';

const SKY = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n3(p);p=p*2.03+17.;a*=.5;}return s;}`;

/** The nebula is painted once into a cube map, so it costs nothing per frame. Ahead is one colour, behind another. */
let painted: { sky: THREE.WebGLCubeRenderTarget; env: THREE.WebGLRenderTarget } | undefined;
export function makeSky(renderer: THREE.WebGLRenderer, scene: THREE.Scene, k: Look, dark = false) {
  const rt = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.CubeCamera(0.1, 10, rt), s = new THREE.Scene(), v = (c: number[]) => ({ value: new THREE.Vector3(...c) });
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { n0: v(k.near[0]), n1: v(k.near[1]), f0: v(k.far[0]), f1: v(k.far[1]), sun: v(k.sun), at: v(k.sunAt), dim: { value: dark ? 0.16 : 1 } }, vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 vP;uniform vec3 n0,n1,f0,f1,sun,at;uniform float dim;${SKY}
    void main(){ vec3 d=normalize(vP); float ahead=.5-.5*d.z; vec3 q=vec3(fbm(d*2.1+3.),fbm(d*2.1+9.),fbm(d*2.1+21.));
      float a=fbm(d*2.6+q*1.9), b=fbm(d*5.5+q*2.6+40.), lanes=smoothstep(.42,.62,fbm(d*3.4+q*3.+70.));
      float cloud=smoothstep(.40,.78,a);
      vec3 near=mix(n0,n1,b), far=mix(f0,f1,b*b*1.5);
      vec3 c=mix(n0*.22,f0*.16,ahead); c+=mix(near,far,smoothstep(.22,.72,ahead))*cloud*(1.-.82*lanes)*.62;
      vec3 sd=normalize(at); float m=max(0.,dot(d,sd)); c+=sun*(pow(m,14.)*.12+pow(m,90.)*.4)*(1.-.5*lanes)+mix(sun,vec3(1.),.35)*smoothstep(.9991,.9995,m)*9.;
      gl_FragColor=vec4(c*dim,1.); }` });
  const box = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), mat); s.add(box); cam.update(renderer, s); scene.background = rt.texture;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromCubemap(rt.texture); scene.environment = env.texture; scene.environmentIntensity = dark ? 5 : 1.9; pm.dispose(); box.geometry.dispose(); mat.dispose(); painted?.sky.dispose(); painted?.env.dispose(); painted = { sky: rt, env };
}

const rand = (n: number) => { const s = Math.sin(n * 91.17) * 43758.5453; return s - Math.floor(s); };
interface Prop { kind: 'rock0' | 'rock1' | 'rock2' | 'rib' | 'vertebra' | 'coral' | 'shard' | 'wreck' | 'tooth' | 'brood'; x: number; y: number; z: number; s: number; spin: number; rot: number; side: number; on: boolean; zones: Zone[] }
const LEN = 260;
/** On a phone, detailed scenery gets a plainer model once its details are too small to see: how coarse, and from how far away (per unit of size). */
const PLAIN = { coral: 0.26, brood: 0.26, rib: 0.9, vertebra: 0.5, tooth: 0.5, wreck: 0.6 } as Partial<Record<Prop['kind'], number>>, AFAR = 150;

export class Scenery {
  group = new THREE.Group(); private props: Prop[] = []; private crowds = new Map<string, Crowd>(); private afar = matchMedia('(pointer: coarse)').matches ? AFAR : Infinity; private dust: THREE.LineSegments; private planet: THREE.Mesh; private stars: THREE.Points; zone: Zone = 'ribs'; speed = 15; private rim = new THREE.Color(0xff3a18); private flesh: THREE.Mesh; private rise = 0; private whales: Crowd; private sight = new THREE.Frustum(); private seen = new THREE.Matrix4();
  /** How many living whales swim along. */ pod = 0; /** The sideways current, shown by slanting speed lines. */ wind = 0;
  constructor(models: Models) {
    // Scenery is kept dark on purpose: anything bright is something you can hit, collect or be hit by.
    const mat = skin({ rim: this.rim, rimPower: 0.3, breathe: 0, flap: 0.8, speed: 1.6, dim: 0.34, glow: 0.55 });
    const hush = skin({ rim: this.rim, rimPower: 0.15, breathe: 0, flap: 0.3, speed: 1, dim: 0.13, glow: 0.08 }); // old, empty nests: must not look like the ones that hatch
    for (const [k, n] of [['rock0', 90], ['rock1', 90], ['rock2', 90], ['rib', 44], ['vertebra', 40], ['coral', 110], ['shard', 90], ['wreck', 12], ['tooth', 70], ['brood', 24]] as const) { const c = new Crowd(models[k], k === 'brood' ? hush : mat, n); c.sight = this.sight; this.crowds.set(k, c); this.group.add(c.mesh); const cell = PLAIN[k]; if (cell && this.afar < Infinity) { const f = new Crowd(plain(models[k], cell), k === 'brood' ? hush : mat, n); f.sight = this.sight; this.crowds.set(`${k} afar`, f); this.group.add(f.mesh); } }
    for (let i = 0; i < 190; i++) { // rocks drifting beneath and beside the lane
      const side = rand(i) < 0.5 ? -1 : 1, deep = rand(i + 500) < 0.55, x = deep ? (rand(i + 90) - 0.5) * 90 : side * (19 + rand(i + 90) * 42), y = deep ? -13 - rand(i + 300) * 34 : -9 + rand(i + 300) * 16;
      this.props.push({ kind: (['rock0', 'rock1', 'rock2'] as const)[i % 3], x, y, z: -LEN + 40 + rand(i + 40) * LEN, s: 0.7 + Math.pow(rand(i + 7), 3) * (deep ? 6 : 3.4), spin: (rand(i + 11) - 0.5) * 0.7, rot: rand(i + 13) * 6, side: 1, on: true, zones: i % 5 === 0 ? ['belt', 'open', 'ribs', 'ice', 'wreck', 'nest'] : i % 5 < 3 ? ['belt', 'ice', 'wreck'] : ['belt'] });
    }
    for (let i = 0; i < 18; i++) for (const side of [-1, 1]) this.props.push({ kind: 'rib', x: side * 3.6, y: -19.5, z: -LEN + 40 + (i / 18) * LEN, s: 1 + 0.12 * Math.sin(i * 1.9), spin: 0, rot: 0.1 * Math.sin(i * 2.7 + side), side, on: true, zones: ['ribs'] });
    for (let i = 0; i < 36; i++) this.props.push({ kind: 'vertebra', x: 0, y: -20, z: -LEN + 40 + (i / 36) * LEN, s: 1.35, spin: 0, rot: 0.06 * Math.sin(i * 1.7), side: 1, on: true, zones: ['ribs'] });
    for (let i = 0; i < 60; i++) { const s = rand(i + 70) < 0.5 ? -1 : 1; this.props.push({ kind: 'coral', x: s * (4 + rand(i + 71) * 13), y: -18.5 + rand(i + 75) * 2, z: -LEN + 40 + rand(i + 72) * LEN, s: 0.9 + rand(i + 73) * 1.5, spin: 0, rot: rand(i + 74) * 6, side: 1, on: true, zones: ['ribs', 'nest'] }); }
    const put = (kind: Prop['kind'], n: number, zones: Zone[], make: (i: number, r: (k: number) => number) => Partial<Prop>) => { for (let i = 0; i < n; i++) { const r = (k: number) => rand(i * 3.1 + k * 17.7 + kind.length * 91); this.props.push({ kind, x: 0, y: -14, z: -LEN + 40 + (i / n) * LEN, s: 1, spin: 0, rot: r(9) * 6, side: 1, on: true, zones, ...make(i, r) }); } };
    put('shard', 86, ['ice'], (_, r) => { const s = r(1) < 0.5 ? -1 : 1, deep = r(2) < 0.5; return { x: deep ? (r(3) - 0.5) * 70 : s * (18 + r(3) * 34), y: deep ? -17 - r(4) * 24 : -10 + r(4) * 8, s: 1.1 + r(5) ** 2 * (deep ? 5 : 3), spin: (r(6) - 0.5) * 0.25 }; });
    put('wreck', 11, ['wreck'], (i, r) => ({ x: (i % 2 ? 1 : -1) * (6 + r(1) * 26), y: -13 - r(2) * 14, s: 1 + r(3) * 1.6, spin: (r(4) - 0.5) * 0.12 }));
    put('coral', 44, ['nest'], (_, r) => ({ x: (r(1) - 0.5) * 62, y: -17 - r(2) * 3, s: 1.5 + r(3) * 2.2 })); put('brood', 22, ['nest'], (_, r) => ({ x: (r(1) - 0.5) * 54, y: -15 - r(2) * 4, s: 1.6 + r(3) * 1.9 }));
    put('tooth', 68, ['teeth'], (i, r) => ({ x: (i % 2 ? 1 : -1) * (17 + r(1) * 3 + (i % 4 > 1 ? 7 : 0)), y: -7 - (i % 4 > 1 ? 3 : 0), s: 1.9 + r(2) * 1.5, rot: 0 }));
    // speed lines
    const n = 260, p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = (rand(i + 1) - 0.5) * 70, y = -24 + rand(i + 2.5) * 34, z = rand(i + 3.7) * 120; p.set([x, y, z, x, y, z], i * 6); e.set([0, 1], i * 2); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(p, 3)); dg.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
    this.dust = new THREE.LineSegments(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uS: { value: 0 } }, vertexShader: 'attribute float aEnd;uniform float uS;varying float vA;void main(){vec3 p=position;p.z=mod(p.z+uS,120.)-92.-aEnd*2.6;vA=(1.-aEnd)*smoothstep(-92.,-40.,p.z)*smoothstep(28.,10.,p.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'varying float vA;void main(){gl_FragColor=vec4(vec3(.75,.5,.42)*vA*.42,1.);}' })); this.dust.frustumCulled = false; this.group.add(this.dust);
    const sp = new Float32Array(2200 * 3), sc = new Float32Array(2200 * 3); for (let i = 0; i < 2200; i++) { const u = rand(i + 0.3) * 2 - 1, a = rand(i + 0.7) * 6.283, r = Math.sqrt(1 - u * u); sp.set([r * Math.cos(a) * 700, u * 700, r * Math.sin(a) * 700], i * 3); const b = 0.25 + Math.pow(rand(i + 0.9), 9) * 2.6, w = rand(i + 0.1); sc.set([b, b * (0.72 + w * 0.2), b * (0.55 + w * 0.5)], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.BufferAttribute(sc, 3)); this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false })); this.stars.renderOrder = -5; this.group.add(this.stars);
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(150, 96, 64), new THREE.ShaderMaterial({ uniforms: { uTime: time, a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, k: { value: new THREE.Vector3() }, edge: { value: new THREE.Vector3() } }, vertexShader: 'varying vec3 vN,vV,vO;void main(){vO=normalize(position);vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: `varying vec3 vN,vV,vO;uniform float uTime;uniform vec3 a,b,k,edge;${SKY.replace('i<6', 'i<4')}
      void main(){vec3 N=normalize(vN);vec3 L=normalize(vec3(.55,.35,-.75));float w=fbm(vO*3.+vec3(uTime*.004,0.,0.));float s=fbm(vec3(vO.y*9.+w*2.6,w*3.,2.));float l=smoothstep(-.15,.85,dot(N,L));vec3 c=mix(a,b,s);c=mix(c,k,smoothstep(.52,.72,w)*.6);float f=pow(1.-max(0.,dot(N,normalize(vV))),3.);gl_FragColor=vec4(c*l*.42+edge*f*(l*.9+.04),1.);}` }));
    this.group.add(this.planet);
    // the back of a living whale, or the floor of a mouth: skin that rolls past, with light running through its veins at the pace of a heart
    this.flesh = new THREE.Mesh(new THREE.PlaneGeometry(150, 250, 90, 130).rotateX(-Math.PI / 2).translate(0, 0, -85), new THREE.ShaderMaterial({ uniforms: { uTime: time, uS: { value: 0 }, skin: { value: new THREE.Vector3() }, vein: { value: new THREE.Vector3() }, fog: { value: new THREE.Color() } }, vertexShader: `uniform float uTime,uS;varying vec3 vP,vW;varying float vD;${SKY.replace('i<6', 'i<4')}
      float hgt(vec2 p){ float x=p.x; return -x*x*.0075+sin(p.y*.045+uTime*.5)*.9+(fbm(vec3(p*.09,0.))-.5)*5.; }
      void main(){ vec2 g=vec2(position.x,position.z-uS); float h=hgt(g); vec3 p=vec3(position.x,h,position.z); vP=vec3(g.x,h,g.y); vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`, fragmentShader: `uniform float uTime;uniform vec3 skin,vein,fog;varying vec3 vP,vW;varying float vD;${SKY.replace('i<6', 'i<4')}
      void main(){ vec3 N=normalize(cross(dFdx(vW),dFdy(vW))); if(N.y<0.) N=-N; vec2 p=vP.xz; float n=fbm(vec3(p*.35,2.)), warp=fbm(vec3(p*.11,5.)); float fine=n3(vec3(p*vec2(3.2,1.1),1.)); N=normalize(N+vec3(dFdx(n),0.,dFdy(n))*2.5);
        float beat=fract(uTime*.8); float pulse=exp(-beat*5.)+.6*exp(-fract(beat-.28)*7.); float r=abs(n3(vec3(p*.085+warp*3.,9.))-.5), r2=abs(n3(vec3(p*.23+warp*4.,19.))-.5); float v=smoothstep(.035,.0,r)+.45*smoothstep(.03,.0,r2); float run=.45+.55*sin(p.y*.09-uTime*3.);
        float l=max(0.,dot(N,normalize(vec3(-.4,.8,.45)))); float groove=.75+.25*sin(p.x*2.1+warp*9.); vec3 c=skin*(.25+.9*l)*(.55+.8*n)*groove*(.85+.3*fine)+pow(max(0.,dot(N,normalize(vec3(.3,.5,-.75)))),6.)*skin*1.6; c+=vein*v*(.10+.30*pulse*run); float f=1.-exp(-vD*vD*.00011); gl_FragColor=vec4(mix(c,fog,f),1.); }` })); this.flesh.frustumCulled = false; this.group.add(this.flesh);
    this.whales = new Crowd(models.whale, skin({ rim: 0x4ad8ff, rimPower: 0.12, breathe: 0.002, flap: 1.5, wave: 0.07, speed: 1.1, dim: 0.6, glow: 1.1 }), 6); this.group.add(this.whales.mesh); this.look(LOOKS.ember);
  }
  look(k: Look, dark = false) {
    this.rim.set(k.rim); const f = (this.flesh.material as THREE.ShaderMaterial).uniforms, u = (this.planet.material as THREE.ShaderMaterial).uniforms; f.skin.value.set(...k.skin); f.vein.value.set(...k.vein); f.fog.value.set(k.fog); this.planet.visible = !!k.planet && !dark;
    if (k.planet) { u.a.value.set(...k.planet.a); u.b.value.set(...k.planet.b); u.k.value.set(...k.planet.c); u.edge.value.set(...k.planet.edge); this.planet.position.set(...k.planet.at); }
  }
  update(dt: number, camera: THREE.Camera) {
    camera.updateMatrixWorld(); this.sight.setFromProjectionMatrix(this.seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const near = this.zone === 'flesh' || this.zone === 'teeth' ? 1 : 0; this.rise += (near - this.rise) * (1 - Math.exp(-dt * 0.7)); this.flesh.visible = this.rise > 0.02; this.flesh.position.y = -13.5 - (1 - this.rise) * 70; (this.flesh.material as THREE.ShaderMaterial).uniforms.uS.value += this.speed * dt;
    this.dust.rotation.y += (-this.wind * 0.07 - this.dust.rotation.y) * (1 - Math.exp(-dt * 2)); this.whales.begin(); const T = time.value; for (let i = 0; i < this.pod; i++) { const s = i % 2 ? 1 : -1; this.whales.add(s * (44 + (i >> 1) * 34) + Math.sin(T * 0.13 + i * 2) * 5, -17 - (i % 3) * 7 + Math.sin(T * 0.4 + i) * 2.2, -62 - i * 24 + Math.sin(T * 0.1 + i * 1.7) * 16, Math.sin(T * 0.4 + i + 1) * 0.05, Math.sin(T * 0.13 + i * 2 + 1.5) * -0.08 * s, Math.sin(T * 0.3 + i) * 0.08, 0.95, 0, i * 1.3); } this.whales.end();
    const v = this.speed * dt; for (const c of this.crowds.values()) c.begin();
    (this.dust.material as THREE.ShaderMaterial).uniforms.uS.value += v * 2.2; this.planet.rotation.y += dt * 0.004;
    for (const p of this.props) {
      p.z += v; p.rot += p.spin * dt; if (p.z > 40) { p.z -= LEN; p.on = p.zones.includes(this.zone); }
      if (p.on) { const rock = p.kind.startsWith('rock') || p.kind === 'wreck' || p.kind === 'shard', far = Math.min(1, (p.z + 220) / 35); const cell = PLAIN[p.kind], afar = cell && camera.position.z - p.z > cell * p.s * this.afar; this.crowds.get(afar ? `${p.kind} afar` : p.kind)!.add(p.x, p.y, p.z, p.kind === 'shard' ? p.rot * 0.2 : rock ? p.rot * 0.7 : 0, p.side < 0 ? Math.PI + p.rot : p.rot, 0, p.s * Math.max(0.01, far), 0, p.x); }
    }
    for (const c of this.crowds.values()) c.end();
  }
  /** Jump straight to a zone, for the title screen and level starts. */
  reset(zone: Scenery['zone']) { this.zone = zone; for (const p of this.props) p.on = p.zones.includes(zone); this.rise = zone === 'flesh' || zone === 'teeth' ? 1 : 0; }
}
