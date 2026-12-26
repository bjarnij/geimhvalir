import * as THREE from 'three';
import { time, Crowd, skin, type Models } from './models.ts';

const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}`;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
export const SPARK = 0, FIRE = 1, RING = 2, FLASH = 3;

/** GPU particles: written once when born, then animated entirely in the shader. */
export class Particles {
  mesh: THREE.Mesh; private a: THREE.InstancedBufferAttribute[]; private i = 0; private lo = Infinity; private hi = -1; private n: number;
  constructor(n = 5000) {
    this.n = n; const g = quad(); this.a = [['aPos', 4], ['aVel', 4], ['aCol', 4]].map(([k, s]) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * (s as number)), s as number).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k as string, b); return b; });
    for (let k = 0; k < n; k++) this.a[0].setW(k, -100); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: time }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aPos,aVel,aCol; uniform float uTime; varying vec2 vUv; varying vec3 vCol; varying vec3 vK; varying float vD;
      void main(){ vD=0.; float life=aVel.w, age=uTime-aPos.w, k=age/max(life,.001), type=floor(aCol.w/100.), size=mod(aCol.w,100.);
        if(k<0.||k>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
        vUv=position.xy; vCol=aCol.rgb; vK=vec3(k,type,fract(aPos.w*7.13+aPos.x)); float drag=type<.5?2.2:1.6;
        vec3 p=aPos.xyz+aVel.xyz*(1.-exp(-drag*age))/drag;
        if(type>1.5&&type<2.5){ float r=size*(1.-pow(1.-k,3.)); vec4 rv=viewMatrix*vec4(p+vec3(position.x,0.,position.y)*r,1.); vD=-rv.z; gl_Position=projectionMatrix*rv; return; }
        vec4 mv=viewMatrix*vec4(p,1.);
        if(type<.5){ vec3 v=(viewMatrix*vec4(aVel.xyz,0.)).xyz*exp(-drag*age); vec2 d=length(v.xy)>.01?normalize(v.xy):vec2(1.,0.); float L=size+length(v.xy)*.035; mv.xy+=d*position.x*L+vec2(-d.y,d.x)*position.y*size*(1.-k*.7); }
        else { float s=size*(type<1.5?.45+.9*sqrt(k):1.); float r=vK.z*6.28+k*1.2; mv.xy+=mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy*s; mv.z+=size*.4; }
        vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
      // rings and flashes dim right in front of the lens, so they never blind the cockpit view
      fragmentShader: `varying vec2 vUv; varying vec3 vCol; varying vec3 vK; varying float vD; ${NOISE}
      void main(){ float k=vK.x, d=length(vUv); vec4 c;
        if(vK.y<.5){ float a=smoothstep(1.,.0,abs(vUv.y))*smoothstep(1.,.2,abs(vUv.x)); c=vec4(vCol*a*a*(1.-k)*3.,0.); }
        else if(vK.y<1.5){ float n=vn(vUv*2.2+vK.z*40.)*.65+vn(vUv*5.+vK.z*90.)*.35; float a=smoothstep(1.,.25,d+(n-.5)*.9)*smoothstep(1.,.55,k+n*.35); float heat=clamp(1.25-k*2.3-d*.35+n*.35,0.,1.); vec3 hot=mix(vCol*.9,vec3(1.,.8,.5),heat*heat)*heat*2.4; c=vec4((hot+vec3(.022,.014,.014)*(1.-heat))*a,a*(.25+.45*(1.-heat))*(1.-k)); }
        else if(vK.y<2.5){ float w=mix(.22,.03,k); float a=smoothstep(w,0.,abs(d-.95+w))*(1.-k)*(1.-k); c=vec4(vCol*a*2.2,0.); }
        else { float a=pow(max(0.,1.-d),2.5)*(1.-k)*(1.-k); c=vec4(vCol*a*2.6,0.); }
        if(vK.y>1.5) c*=mix(.12,1.,smoothstep(2.,12.,vD));
        if(max(max(c.r,c.g),max(c.b,c.a))<.004) discard; gl_FragColor=c; }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  emit(type: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, r: number, g: number, b: number) {
    const i = this.i; this.i = (i + 1) % this.n; this.a[0].setXYZW(i, x, y, z, time.value); this.a[1].setXYZW(i, vx, vy, vz, life); this.a[2].setXYZW(i, r, g, b, type * 100 + Math.min(99, size)); this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i);
  }
  flush() { if (this.hi < 0) return; for (const a of this.a) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); a.needsUpdate = true; } this.lo = Infinity; this.hi = -1; }
}

export const BOLT = 0, HALO = 1, ORB = 2, CHARGE = 3;
/** Glowing billboards: enemy fire, the glow of an enemy about to fire, and halos behind pickups. */
export class Orbs {
  mesh: THREE.Mesh; private p: THREE.InstancedBufferAttribute; private k: THREE.InstancedBufferAttribute; private v: THREE.InstancedBufferAttribute; private g: THREE.InstancedBufferGeometry; n = 0; private max: number;
  constructor(max: number) {
    this.max = max; this.g = quad(); const at = (k: string, s: number) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s).setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(k, b); return b; }; this.p = at('aP', 4); this.k = at('aK', 4); this.v = at('aV', 2);
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({
      uniforms: { uTime: time }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // Bolts and orbs trail a tail along the way they appear to move on screen, and never shrink below a readable size.
      vertexShader: `attribute vec4 aP,aK; attribute vec2 aV; varying vec2 vUv; varying vec4 vK; varying float vTail; void main(){ vK=aK; vec4 mv=viewMatrix*vec4(aP.xyz,1.); float s=aP.w; vec2 dir=vec2(1.,0.); vTail=0.;
        if(aK.w<.5||(aK.w>1.5&&aK.w<2.5)){ s=max(s,-mv.z*.0165); vec3 vel=(viewMatrix*vec4(aV.x,0.,aV.y,0.)).xyz; vec3 q=mv.xyz-vel*.03; vec2 m=(mv.xy/mv.z-q.xy/min(q.z,-.1))*mv.z; float l=length(m); if(l>1e-4) dir=m/l; vTail=min(1.,l/max(.03*length(vel),1e-4))*(aK.w<.5?3.6+aK.g*3.4:1.5); }
        vUv=vec2(mix(-1.-vTail,1.,position.x*.5+.5),position.y); mv.xy+=(dir*vUv.x+vec2(-dir.y,dir.x)*vUv.y)*s; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec4 vK; varying float vTail; ${NOISE}
      vec3 plasma(float i){ return vec3(.32,.0,.75)*smoothstep(0.,.35,i)+vec3(.95,.0,.16)*smoothstep(.2,.65,i)+vec3(.9,.55,.35)*smoothstep(.8,1.15,i); } // violet, magenta, white-hot
      // a flame streaming backwards from the origin: noise tears it apart towards the tip
      float stream(vec2 p,float w,float t){ float k=clamp(-p.x/(.35+vTail),0.,1.); float n=vn(vec2(p.x*1.7+t*8.,p.y*2.6+vK.r*31.))*.62+vn(vec2(p.x*4.6+t*15.,p.y*6.+vK.r*57.))*.38; float y=abs(p.y+(n-.5)*.7*k)/(w*(1.-k*.72)); return max(0.,1.-y)*mix(1.,smoothstep(.25,.75,n+.22*(1.-k)),smoothstep(0.,.18,k))*(1.-k)*step(p.x,0.); }
      void main(){ vec2 p=vUv; float d=length(p), t=uTime+vK.r*9.; vec4 c=vec4(0.);
        if(vK.w<.5&&vK.g>.5){ // dart: thin, long and white-hot, so the fast ones stand out
          float i=max(max(0.,1.-length(vec2(p.x/.95,p.y/.24)))*step(0.,p.x),stream(p,.22,t)); float needle=exp(-p.y*p.y*300.)*smoothstep(-.6-vTail*.7,.3,p.x)*smoothstep(.85,.6,p.x); float glow=exp(-p.y*p.y*9.)*smoothstep(-vTail,.2,p.x)*smoothstep(1.,.5,p.x)*smoothstep(1.,.6,abs(p.y));
          c=vec4(vec3(1.5,.12,.2)*i+vec3(2.6,1.9,1.5)*needle+vec3(.75,.04,.2)*glow*.45,min(.9,i+needle+glow*.4)); }
        else if(vK.w<.5){ // bolt: a white-hot needle in a torn plasma sheath
          float flick=.9+.1*sin(t*47.); float nose=max(0.,1.-length(vec2(p.x/.92,p.y/.36)))*step(0.,p.x); float i=max(nose,stream(p,.36,t))*1.12*flick;
          float needle=exp(-p.y*p.y*420.)*smoothstep(-.3-vTail*.28,.25,p.x)*smoothstep(.74,.5,p.x); float glow=exp(-dot(p*vec2(p.x>0.?1.5:.55,2.),p*vec2(p.x>0.?1.5:.55,2.))*1.9)*smoothstep(1.,.6,abs(p.y));
          c=vec4(plasma(i)+vec3(1.9,1.3,1.2)*needle+vec3(.4,.0,.16)*glow*.3,min(.9,i*1.2+glow*.4)); }
        else if(vK.w<1.5){ float a=pow(max(0.,1.-d),2.2); c=vec4(vK.rgb*a,0.); }
        else if(vK.w<2.5){ // orb: a black heart in a boiling ring
          float s=t*3.+d*5.; vec2 q=mat2(cos(s),-sin(s),sin(s),cos(s))*p; float n=vn(q*4.2+vK.r*23.)*.6+vn(q*9.-t*2.)*.4; float edge=d-.5-(n-.5)*.2;
          float ring=smoothstep(.17,.0,abs(edge)), arcs=smoothstep(.5,.9,n)*smoothstep(.98,.5,d)*step(.0,edge), hole=smoothstep(.0,-.1,edge), eye=smoothstep(.17,.02,d)*(.8+.2*sin(t*19.));
          float i=max(ring*(.62+.75*n),arcs*.7); float tail=stream(p,.46,t)*(1.-hole)*.8; float glow=pow(max(0.,1.-d),1.5);
          c=vec4(plasma(max(i,tail))+vec3(2.,.5,.9)*eye+vec3(.4,.0,.18)*glow*(1.-hole)*.4,min(.94,max(max(i,tail),hole*.94)+glow*.35)); }
        else { float k=vK.r, r=mix(.95,.25,k); c=vec4(vec3(1.4,.05,.45)*(smoothstep(.09,0.,abs(d-r))*k+pow(max(0.,1.-d),2.)*k*k*1.4),0.); }
        if(c.a+c.r+c.g+c.b<.004) discard; gl_FragColor=c; }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8;
  }
  begin() { this.n = 0; }
  /** For CHARGE, `r` is how close the shot is, 0 to 1. For BOLT and ORB it is a random seed, so no two flicker alike, and `g` 1 turns a BOLT into a dart. */
  add(x: number, y: number, z: number, size: number, r: number, g: number, b: number, kind = BOLT, vx = 0, vz = 0) { if (this.n >= this.max) return; this.p.setXYZW(this.n, x, y, z, size); this.k.setXYZW(this.n, r, g, b, kind); this.v.setXY(this.n, vx, vz); this.n++; }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; this.p.needsUpdate = this.k.needsUpdate = this.v.needsUpdate = true; }
}

/** Health bars floating just above enemies. The pale part behind the fill is damage just dealt. */
export class Bars {
  mesh: THREE.Mesh; private p: THREE.InstancedBufferAttribute; private k: THREE.InstancedBufferAttribute; private g: THREE.InstancedBufferGeometry; private n = 0; private max = 64;
  constructor() {
    this.g = quad(); const at = (k: string) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4).setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(k, b); return b; }; this.p = at('aP'); this.k = at('aK');
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      vertexShader: `attribute vec4 aP,aK; varying vec2 vUv,vS; varying vec2 vK; void main(){ vK=aK.xy; vec4 mv=viewMatrix*vec4(aP.xyz,1.); float h=clamp(-mv.z*.0042,.03,.2); vS=vec2(max(aP.w,-mv.z*.015),h); vUv=position.xy*vS; mv.xy+=vUv+vec2(0.,aK.z+h*2.); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec2 vUv,vS; varying vec2 vK; void main(){ float b=vS.y*.34; vec2 q=abs(vUv)-(vS-b); if(max(q.x,q.y)>0.){ gl_FragColor=vec4(.012,.008,.012,.82); return; }
        float x=(vUv.x/(vS.x-b))*.5+.5; vec3 fill=mix(vec3(.8,.07,.03),vec3(.8,.62,.36),smoothstep(.2,.55,vK.x)); gl_FragColor=x<vK.x?vec4(fill,.96):x<vK.y?vec4(.85,.85,.85,.9):vec4(.07,.04,.05,.8); }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
  }
  begin() { this.n = 0; }
  add(x: number, y: number, z: number, halfWidth: number, lift: number, hp: number, ghost: number) { if (this.n >= this.max) return; this.p.setXYZW(this.n, x, y, z, halfWidth); this.k.setXYZW(this.n, hp, ghost, lift, 0); this.n++; }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; this.p.needsUpdate = this.k.needsUpdate = true; }
}

/** Lines of fire down the lane, theirs and yours. `state` runs 0 to 1 while a beam warns, then 1 to 2 while it burns. */
export class Beams {
  mesh: THREE.Mesh; private p: THREE.InstancedBufferAttribute; private k: THREE.InstancedBufferAttribute; private g: THREE.InstancedBufferGeometry; private n = 0; private max = 40;
  constructor() {
    this.g = quad(); const at = (k: string, s: number) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(this.max * s), s).setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(k, b); return b; }; this.p = at('aP', 4); this.k = at('aK', 2);
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ uniforms: { uTime: time }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aP; attribute vec2 aK; varying vec2 vUv; varying vec2 vK; varying float vZ,vD; void main(){ vK=aK; vUv=position.xy; float z=mix(aP.y,aP.z,position.y*.5+.5); vZ=z; vec4 mv=viewMatrix*vec4(aP.x+position.x*aP.w*1.6,0.,z,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec2 vK; varying float vZ,vD; ${NOISE}
      void main(){ float x=abs(vUv.x)*1.6, ends=smoothstep(1.,.96,abs(vUv.y)), near=mix(.25,1.,smoothstep(1.,10.,vD)); vec4 c;
        if(vK.x<1.){ float k=vK.x; float edge=smoothstep(.10,.0,abs(x-mix(1.4,1.,k)))*(.35+.65*k), mid=smoothstep(.09,.0,x)*(.5+.5*k); float dash=.55+.45*step(.35,fract(vZ*.28-uTime*2.4)); float a=(edge*.8+mid*dash)*(.75+.25*sin(uTime*40.*k)); c=vec4(vec3(1.5,.06,.5)*a+vec3(.25,0.,.08)*step(x,1.)*k*.5,a*.3); }
        else { float t=vK.x-1.; float open=smoothstep(0.,.08,t)*smoothstep(1.,.82,t); float n=vn(vec2(vUv.x*3.,vZ*.5+uTime*30.))*.5+vn(vec2(vUv.x*7.,vZ*1.3+uTime*55.))*.5; float w=open*(.86+.24*n); float core=smoothstep(w*.42,0.,x), body=smoothstep(w,w*.3,x), glow=exp(-x*2.4)*open;
          c=vK.y>.5?vec4(vec3(.8,1.8,2.4)*core+vec3(.05,.55,1.2)*body+vec3(.0,.18,.4)*glow,body*.35):vec4(vec3(1.7,1.4,1.6)*core+vec3(1.15,.02,.42)*body+vec3(.4,.0,.2)*glow,body*.6); }
        gl_FragColor=c*ends*near; if(gl_FragColor.a+gl_FragColor.r+gl_FragColor.b<.004) discard; }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  begin() { this.n = 0; }
  add(x: number, far: number, near: number, width: number, state: number, own = false) { if (this.n >= this.max) return; this.p.setXYZW(this.n, x, far, near, width); this.k.setXY(this.n, state, own ? 1 : 0); this.n++; }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; this.p.needsUpdate = this.k.needsUpdate = true; }
}

/** Tumbling wreckage. */
export class Debris {
  crowd: Crowd; private d: { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; s: number; t: number; life: number }[] = [];
  constructor(models: Models) { this.crowd = new Crowd(models.rock0, skin({ rim: 0xff5522, rimPower: 1.6, breathe: 0, glow: 5 }), 160); }
  burst(x: number, z: number, n: number, size: number, vx: number, vz: number) {
    for (let i = 0; i < n; i++) { if (this.d.length >= 160) this.d.shift(); const a = Math.random() * 6.283, v = 3 + Math.random() * 9; this.d.push({ x, y: 0, z, vx: vx * 0.4 + Math.cos(a) * v, vy: Math.random() * 9 - 3, vz: vz * 0.4 + Math.sin(a) * v, r: Math.random() * 9, s: size * (0.08 + Math.random() * 0.17), t: 0, life: 0.8 + Math.random() * 0.8 }); }
  }
  update(dt: number) {
    this.crowd.begin(); this.d = this.d.filter(p => p.t < p.life);
    for (const p of this.d) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; this.crowd.add(p.x, p.y, p.z, p.r + p.t * 7, p.r * 2 + p.t * 5, 0, p.s * Math.min(1, (p.life - p.t) * 4), Math.max(0, 0.7 - p.t * 2), p.r); }
    this.crowd.end();
  }
}
