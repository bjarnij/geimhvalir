import * as THREE from 'three';
import { Crowd, skin, time, type Models } from './models.ts';

const SKY = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n3(p);p=p*2.03+17.;a*=.5;}return s;}`;

/** The nebula is painted once into a cube map, so it costs nothing per frame. Ahead is red, behind is blue. */
export function makeSky(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const rt = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.CubeCamera(0.1, 10, rt), s = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 vP;${SKY}
    void main(){ vec3 d=normalize(vP); float ahead=.5-.5*d.z; vec3 q=vec3(fbm(d*2.1+3.),fbm(d*2.1+9.),fbm(d*2.1+21.));
      float a=fbm(d*2.6+q*1.9), b=fbm(d*5.5+q*2.6+40.), lanes=smoothstep(.42,.62,fbm(d*3.4+q*3.+70.));
      float cloud=smoothstep(.40,.78,a);
      vec3 near=mix(vec3(.010,.030,.060),vec3(.03,.13,.20),b), far=mix(vec3(.09,.010,.014),vec3(.62,.13,.035),b*b*1.5);
      vec3 c=mix(vec3(.0022,.0035,.008),vec3(.014,.0038,.006),ahead); c+=mix(near,far,smoothstep(.22,.72,ahead))*cloud*(1.-.82*lanes)*.62;
      vec3 sd=normalize(vec3(.34,.13,-1.)); float m=max(0.,dot(d,sd)); c+=vec3(1.,.28,.08)*(pow(m,14.)*.12+pow(m,90.)*.4)*(1.-.5*lanes)+vec3(1.,.62,.36)*smoothstep(.9991,.9995,m)*9.;
      gl_FragColor=vec4(c,1.); }` }));
  s.add(box); cam.update(renderer, s); scene.background = rt.texture;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromCubemap(rt.texture).texture; scene.environmentIntensity = 1.9; pm.dispose();
}

const rand = (n: number) => { const s = Math.sin(n * 91.17) * 43758.5453; return s - Math.floor(s); };
interface Prop { kind: 'rock0' | 'rock1' | 'rock2' | 'rib' | 'vertebra' | 'coral'; x: number; y: number; z: number; s: number; spin: number; rot: number; side: number; on: boolean; zone: 'any' | 'belt' | 'ribs' | 'open' }
const LEN = 260;

export class Scenery {
  group = new THREE.Group(); private props: Prop[] = []; private crowds = new Map<string, Crowd>(); private dust: THREE.LineSegments; private planet: THREE.Mesh; private stars: THREE.Points; zone: 'open' | 'belt' | 'ribs' = 'ribs'; speed = 15;
  constructor(models: Models) {
    // Scenery is kept dark on purpose: anything bright is something you can hit, collect or be hit by.
    const mat = skin({ rim: 0xff3a18, rimPower: 0.3, breathe: 0, flap: 0.8, speed: 1.6, dim: 0.34, glow: 0.55 });
    for (const [k, n] of [['rock0', 90], ['rock1', 90], ['rock2', 90], ['rib', 44], ['vertebra', 40], ['coral', 70]] as const) { const c = new Crowd(models[k], mat, n); this.crowds.set(k, c); this.group.add(c.mesh); }
    for (let i = 0; i < 190; i++) { // rocks drifting beneath and beside the lane
      const side = rand(i) < 0.5 ? -1 : 1, deep = rand(i + 500) < 0.55, x = deep ? (rand(i + 90) - 0.5) * 90 : side * (19 + rand(i + 90) * 42), y = deep ? -13 - rand(i + 300) * 34 : -9 + rand(i + 300) * 16;
      this.props.push({ kind: (['rock0', 'rock1', 'rock2'] as const)[i % 3], x, y, z: -LEN + 40 + rand(i + 40) * LEN, s: 0.7 + Math.pow(rand(i + 7), 3) * (deep ? 6 : 3.4), spin: (rand(i + 11) - 0.5) * 0.7, rot: rand(i + 13) * 6, side: 1, on: true, zone: i % 5 === 0 ? 'any' : 'belt' });
    }
    for (let i = 0; i < 18; i++) for (const side of [-1, 1]) this.props.push({ kind: 'rib', x: side * 3.6, y: -19.5, z: -LEN + 40 + (i / 18) * LEN, s: 1 + 0.12 * Math.sin(i * 1.9), spin: 0, rot: 0.1 * Math.sin(i * 2.7 + side), side, on: true, zone: 'ribs' });
    for (let i = 0; i < 36; i++) this.props.push({ kind: 'vertebra', x: 0, y: -20, z: -LEN + 40 + (i / 36) * LEN, s: 1.35, spin: 0, rot: 0.06 * Math.sin(i * 1.7), side: 1, on: true, zone: 'ribs' });
    for (let i = 0; i < 60; i++) { const s = rand(i + 70) < 0.5 ? -1 : 1; this.props.push({ kind: 'coral', x: s * (4 + rand(i + 71) * 13), y: -18.5 + rand(i + 75) * 2, z: -LEN + 40 + rand(i + 72) * LEN, s: 0.9 + rand(i + 73) * 1.5, spin: 0, rot: rand(i + 74) * 6, side: 1, on: true, zone: 'ribs' }); }
    // speed lines
    const n = 260, p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = (rand(i + 1) - 0.5) * 70, y = -24 + rand(i + 2.5) * 34, z = rand(i + 3.7) * 120; p.set([x, y, z, x, y, z], i * 6); e.set([0, 1], i * 2); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(p, 3)); dg.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
    this.dust = new THREE.LineSegments(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uS: { value: 0 } }, vertexShader: 'attribute float aEnd;uniform float uS;varying float vA;void main(){vec3 p=position;p.z=mod(p.z+uS,120.)-92.-aEnd*2.6;vA=(1.-aEnd)*smoothstep(-92.,-40.,p.z)*smoothstep(28.,10.,p.z);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: 'varying float vA;void main(){gl_FragColor=vec4(vec3(.75,.5,.42)*vA*.42,1.);}' })); this.dust.frustumCulled = false; this.group.add(this.dust);
    const sp = new Float32Array(2200 * 3), sc = new Float32Array(2200 * 3); for (let i = 0; i < 2200; i++) { const u = rand(i + 0.3) * 2 - 1, a = rand(i + 0.7) * 6.283, r = Math.sqrt(1 - u * u); sp.set([r * Math.cos(a) * 700, u * 700, r * Math.sin(a) * 700], i * 3); const b = 0.25 + Math.pow(rand(i + 0.9), 9) * 2.6, w = rand(i + 0.1); sc.set([b, b * (0.72 + w * 0.2), b * (0.55 + w * 0.5)], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.BufferAttribute(sc, 3)); this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false })); this.stars.renderOrder = -5; this.group.add(this.stars);
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(150, 96, 64), new THREE.ShaderMaterial({ uniforms: { uTime: time }, vertexShader: 'varying vec3 vN,vV,vO;void main(){vO=normalize(position);vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: `varying vec3 vN,vV,vO;uniform float uTime;${SKY.replace('i<6', 'i<4')}
      void main(){vec3 N=normalize(vN);vec3 L=normalize(vec3(.55,.35,-.75));float w=fbm(vO*3.+vec3(uTime*.004,0.,0.));float b=fbm(vec3(vO.y*9.+w*2.6,w*3.,2.));float l=smoothstep(-.15,.85,dot(N,L));vec3 c=mix(vec3(.05,.085,.12),vec3(.36,.24,.17),b);c=mix(c,vec3(.5,.13,.06),smoothstep(.52,.72,w)*.6);float f=pow(1.-max(0.,dot(N,normalize(vV))),3.);gl_FragColor=vec4(c*l*.42+vec3(1.,.36,.14)*f*(l*.9+.04),1.);}` }));
    this.planet.position.set(-165, -205, -330); this.group.add(this.planet);
  }
  update(dt: number) {
    const v = this.speed * dt; for (const c of this.crowds.values()) c.begin();
    (this.dust.material as THREE.ShaderMaterial).uniforms.uS.value += v * 2.2; this.planet.rotation.y += dt * 0.004;
    for (const p of this.props) {
      p.z += v; p.rot += p.spin * dt; if (p.z > 40) { p.z -= LEN; p.on = p.zone === 'any' || p.zone === this.zone; }
      if (p.on) { const rock = p.kind.startsWith('rock'), far = Math.min(1, (p.z + 220) / 35); this.crowds.get(p.kind)!.add(p.x, p.y, p.z, rock ? p.rot * 0.7 : 0, p.side < 0 ? Math.PI + p.rot : p.rot, 0, p.s * Math.max(0.01, far), 0, p.x); }
    }
    for (const c of this.crowds.values()) c.end();
  }
  /** Jump straight to a zone, for the title screen and level starts. */
  reset(zone: Scenery['zone']) { this.zone = zone; for (const p of this.props) p.on = p.zone === 'any' || p.zone === zone; }
}
