import * as THREE from 'three';
import { SoftBody, qbetween, qmul, qconj, qrot, quatMat } from '../physics/softbody.js';
import { roundedBox, boxPlanes, sliceMesh, meshVolume } from '../physics/slicer.js';

export const lightRig = { // aktualizowane przez świat; używane przez rozpraszanie podpowierzchniowe
  uKeyDir: { value: new THREE.Vector3(0.3, 0.8, 0.5) }, uKeyCol: { value: new THREE.Color(1, 0.93, 0.8) },
  uRimDir: { value: new THREE.Vector3(0, 0.4, -1) }, uRimCol: { value: new THREE.Color(1, 0.55, 0.3) },
};

const NOISE = /* glsl */`
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float pores(vec3 p){vec3 i=floor(p),f=fract(p);float d=1.;
 for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 g=vec3(x,y,z);vec3 c=i+g;
  float k=h13(c+7.);if(k<.55)continue;vec3 o=vec3(h13(c),h13(c+17.),h13(c+31.));d=min(d,length(g+o-f)/(.12+.3*(k-.55)));}
 return smoothstep(1.,.35,d);}
float tofuH(vec3 p,float cut){
 float h=vn(p*7.)*.5+vn(p*17.)*.3+vn(p*41.)*.16*(1.+cut);
 return h-pores(p*13.)*(.35+.45*cut);}
`;

export function fleshMaterial(o = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: o.rough ?? 0.46, clearcoat: o.coat ?? 0.55, clearcoatRoughness: 0.22, envMapIntensity: o.env ?? 0.75,
  });
  const U = {
    uSkin: { value: new THREE.Color(o.skin ?? 0xf2e9d6) }, uFlesh: { value: new THREE.Color(o.flesh ?? 0xfbf7ec) },
    uSSS: { value: new THREE.Color(o.sss ?? 0xffd9a8) }, uTrans: { value: o.trans ?? 1 }, uBump: { value: o.bump ?? 1 }, uHurt: { value: 0 }, uStripe: { value: o.stripe ?? 0 },
    ...lightRig,
  };
  m.userData.U = U;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRest;attribute vec2 aInfo;varying vec3 vRest;varying vec2 vInfo;varying vec3 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=aRest;vInfo=aInfo;vWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vRest;varying vec2 vInfo;varying vec3 vWp;
uniform vec3 uSkin,uFlesh,uSSS,uKeyDir,uKeyCol,uRimDir,uRimCol;uniform float uTrans,uBump,uHurt,uStripe;
${NOISE}`)
      .replace('#include <color_fragment>', `
 float cutK=clamp(vInfo.x,0.,1.);
 float mott=vn(vRest*5.)*.6+vn(vRest*13.)*.4;
 vec3 base=mix(uSkin,uFlesh,cutK*.85+.15*mott);
 float po=pores(vRest*13.);
 base*=1.-po*.16*(.5+cutK*.5);
 base*=.95+.07*mott;
 if(uStripe>0.){float an=atan(vRest.z,vRest.x);base*=1.-.38*(1.-cutK)*smoothstep(.70,.86,vn(vec3(cos(an)*1.6,vRest.y*15.,sin(an)*1.6)));float rr=length(vRest.xz);base=mix(base,vec3(.98,.55,.12),cutK*smoothstep(.17,.13,rr)*.7);}
 diffuseColor.rgb=base;`)
      .replace('#include <normal_fragment_maps>', `
 {
  float e=.006;float fade=1.-smoothstep(.004,.03,length(fwidth(vRest)));
  float h0=tofuH(vRest,cutK);
  vec3 g=vec3(tofuH(vRest+vec3(e,0,0),cutK)-h0,tofuH(vRest+vec3(0,e,0),cutK)-h0,tofuH(vRest+vec3(0,0,e),cutK)-h0)/e;
  // gradient z przestrzeni spoczynkowej -> widok (przez pochodne ekranowe)
  vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);vec3 drx=dFdx(vRest),dry=dFdy(vRest);
  float hx=dot(g,drx),hy=dot(g,dry);
  vec3 r1=cross(dpy,normal),r2=cross(normal,dpx);float det=dot(dpx,r1);
  vec3 sg=sign(det)*(hx*r1+hy*r2);
  normal=normalize(abs(det)*normal-sg*.0065*uBump*fade);
 }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness*(.8+.35*mott)-cutK*.1;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
 {
  vec3 V=normalize(vViewPosition);vec3 N=normal;
  vec3 K=normalize((viewMatrix*vec4(uKeyDir,0.)).xyz),R=normalize((viewMatrix*vec4(uRimDir,0.)).xyz);
  float th=exp(-vInfo.y*2.4)*uTrans;
  float nk=dot(N,K),nr=dot(N,R);
  float wrap=max(0.,(nk+.65)/1.65);wrap=wrap*wrap-max(0.,nk)*max(0.,nk)*.8;
  float backK=pow(max(0.,dot(V,-normalize(K+N*.4))),3.);
  float backR=pow(max(0.,dot(V,-normalize(R+N*.35))),2.5);
  vec3 sss=uKeyCol*max(0.,wrap)*.30*mix(vec3(1.),uSSS,.55);
  sss+=uKeyCol*uSSS*backK*(.25+th)*.5;
  sss+=uRimCol*uSSS*(backR*(.3+1.6*th)+max(0.,nr+.35)*.12);
  reflectedLight.directDiffuse+=sss*diffuseColor.rgb;
  float gy=smoothstep(.0,.35,vWp.y+.02);
  reflectedLight.indirectDiffuse*=mix(vec3(.62,.5,.4),vec3(1.),gy);
  reflectedLight.directDiffuse+=uHurt*vec3(1.,.12,.08)*.6;
 }`);
  };
  m.customProgramCacheKey = () => 'flesh';
  return m;
}

// siatka renderowana podpięta do ciała miękkiego
export class Jelly {
  constructor(body, material, scene) {
    this.body = body; this.material = material; this.scene = scene;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.rebuild();
  }

  rebuild() {
    const m = this.body.mesh, n = m.pos.length / 3, g = new THREE.BufferGeometry();
    this.P = new Float32Array(n * 3); this.N = new Float32Array(n * 3);
    const info = new Float32Array(n * 2), pl = this.body.planes;
    for (let i = 0; i < n; i++) {
      // grubość materiału za wierzchołkiem – steruje prześwitywaniem krawędzi
      const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], a = m.nrm[i * 3], b = m.nrm[i * 3 + 1], c = m.nrm[i * 3 + 2];
      let s = 0;
      for (let k = 0; k < 5; k++) {
        const j = 0.75; let dx = -a + (k === 1 ? j : k === 2 ? -j : 0), dy = -b + (k === 3 ? j : k === 4 ? -j : 0), dz = -c + (k ? (k & 1 ? 0.35 : -0.35) : 0);
        const l = 1 / Math.hypot(dx, dy, dz); dx *= l; dy *= l; dz *= l;
        let t = 2;
        for (const p of pl) { const q = p.n[0] * dx + p.n[1] * dy + p.n[2] * dz; if (q > 1e-4) t = Math.min(t, Math.max(0, (p.d - p.n[0] * x - p.n[1] * y - p.n[2] * z) / q)); }
        s += t;
      }
      info[i * 2] = m.kind[i]; info[i * 2 + 1] = s / 5;
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.N, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aRest', new THREE.BufferAttribute(Float32Array.from(m.pos), 3));
    g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
    g.setIndex(m.idx);
    this.mesh.geometry.dispose(); this.mesh.geometry = g;
    this.sync(true);
  }

  sync(force) {
    if (this.body.sleep && !force && this._slept) return;
    this._slept = this.body.sleep;
    this.body.skin(this.P, this.N);
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    this.mesh.position.set(...this.body.com);
  }

  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
}

// ───────────────────────── buzia ─────────────────────────
class Face {
  constructor(scene) {
    const ink = new THREE.MeshPhysicalMaterial({ color: 0x0b0706, roughness: 0.12, clearcoat: 1, envMapIntensity: 1.3 });
    const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const S = new THREE.SphereGeometry(1, 24, 18);
    this.eyes = [-1, 1].map(() => {
      const g = new THREE.Group(), e = new THREE.Mesh(S, ink), h = new THREE.Mesh(S, glint), h2 = new THREE.Mesh(S, glint);
      e.scale.set(1, 1.25, 0.5); h.scale.setScalar(0.3); h.position.set(0.32, 0.5, 0.42); h2.scale.setScalar(0.13); h2.position.set(-0.35, -0.35, 0.46);
      g.add(e, h, h2); scene.add(g); return g;
    });
    this.mouth = new THREE.Group();
    this.smile = new THREE.Mesh(new THREE.TorusGeometry(1, 0.24, 8, 20, Math.PI), ink); this.smile.rotation.z = Math.PI;
    this.o = new THREE.Mesh(S, new THREE.MeshPhysicalMaterial({ color: 0x3a0f0c, roughness: 0.3 })); this.o.scale.set(0.8, 1, 0.25);
    this.mouth.add(this.smile, this.o); scene.add(this.mouth);
    this.brows = [-1, 1].map(() => { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 1.5, 4, 8), ink); const g = new THREE.Group(); b.rotation.z = Math.PI / 2; g.add(b); scene.add(g); return g; });
    this.off = [0, 0.06]; this.size = 1; this.open = 1; this.mood = 'calm'; this.fear = 0; this.blink = 2; this.joy = 0; this.shut = 0;
  }

  set visible(v) { [...this.eyes, this.mouth, ...this.brows].forEach((e) => (e.visible = v)); }

  // rzut na powierzchnię z przodu tofu
  update(dt, body, fwd, time) {
    this.blink -= dt; if (this.blink < -0.13) this.blink = 1.5 + Math.random() * 3;
    const q = qconj(body.q), f = qrot(q, fwd), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let rt = cross(qrot(q, [0, 1, 0]), f); const rl = Math.hypot(...rt) || 1; rt = rt.map((e) => e / rl); const up0 = cross(f, rt);
    const vol = Math.cbrt(body.volume ?? 1);
    this.size += (vol - this.size) * Math.min(1, dt * 8);
    const s = this.size, fear = this.fear;
    const place = (obj, a, b, lift, scale) => {
      const X = [0, 1, 2].map((k) => body.c0[k] + rt[k] * a + up0[k] * b);
      let t = 3, n = null;
      for (const p of body.planes) {
        const d = p.n[0] * f[0] + p.n[1] * f[1] + p.n[2] * f[2]; if (d < 1e-3) continue;
        const u = (p.d - p.n[0] * X[0] - p.n[1] * X[1] - p.n[2] * X[2]) / d; if (u < t) { t = u; n = p.n; }
      }
      const S = X.map((e, k) => e + f[k] * t), W = body.sample(body.x, ...S);
      const M = body.A, Nw = [0, 1, 2].map((r) => M[r * 3] * n[0] + M[r * 3 + 1] * n[1] + M[r * 3 + 2] * n[2]);
      const nrm = new THREE.Vector3(...Nw).normalize();
      const upv = new THREE.Vector3(...qrot(body.q, up0));
      const xa = new THREE.Vector3().crossVectors(upv, nrm).normalize(), ya = new THREE.Vector3().crossVectors(nrm, xa);
      obj.matrixAutoUpdate = true;
      obj.position.set(...W).addScaledVector(nrm, lift);
      obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xa, ya, nrm));
      obj.scale.copy(scale);
    };
    const v = new THREE.Vector3(), er = 0.062 * s * (1 + 0.28 * fear), bl = this.blink < 0 ? 0.1 : 1, op = Math.max(0.07, Math.min(bl, 1 - this.shut) * (1 - 0.45 * this.joy));
    this.eyes.forEach((e, i) => place(e, (i ? 1 : -1) * 0.2 * s, this.off[1] * s + Math.sin(time * 40) * 0.004 * fear, 0.004, v.set(er, er * op, er)));
    const w = this.joy > 0.3, o = fear > 0.35;
    this.smile.visible = !o; this.o.visible = o;
    this.smile.scale.set(1, w ? 1 : 0.55, 1);
    const mr = (o ? 0.04 + 0.025 * fear : 0.035 + this.joy * 0.03) * s;
    place(this.mouth, 0, (this.off[1] - 0.115) * s, 0.003, v.set(mr, mr, mr));
    this.brows.forEach((b, i) => {
      const k = i ? 1 : -1, br = 0.045 * s; place(b, k * 0.2 * s, (this.off[1] + 0.125 + fear * 0.03) * s, 0.003, v.set(br, br, br));
      b.children[0].rotation.z = Math.PI / 2 + k * (this.mood === 'angry' ? 0.4 : -0.4 * fear);
      b.visible = this.eyes[0].visible && (fear > 0.2 || this.mood === 'angry');
    });
  }
}

const SIZE = 0.5;
export class Tofu {
  constructor(scene, board) {
    this.scene = scene; this.board = board;
    this.material = fleshMaterial();
    this.face = new Face(scene);
    this.offcuts = [];
    this.reset();
  }

  reset() {
    this.jelly?.dispose(); this.offcuts.forEach((o) => o.dispose()); this.offcuts = [];
    const mesh = roundedBox(SIZE, SIZE, SIZE, 0.06, 10, 3);
    this.V0 = this.volume = meshVolume(mesh);
    const b = new SoftBody(mesh, boxPlanes(SIZE, SIZE, SIZE), { mu: 78, lambda: 1900, damp: 2.3, cell: 0.25, maxCells: 4, boardHalf: this.board.half, lowY: this.board.lowY });
    b.volume = 1; this.body = b;
    this.jelly = new Jelly(b, this.material, this.scene);
    this.Rt = [0, 0, 0, 1];
    this.fwd = [0, 0, -1]; this.yaw = 0;
    this.extra = null; this.lean = 0; this.face.off[1] = 0.06; this.actT = 1; this.actV = 1; this.pulse = 0; this.pulseA = 1;
    this.stand = 1; this.input = { x: 0, vz: 0, drive: false }; this.air = 0; this.hop = 0; this.stride = 0; this.duckT = 0; this.jumpQ = 0; this.landed = false;
    this.face.visible = true; this.face.fear = 0; this.face.joy = 0; this.face.shut = 0; this.face.mood = 'calm';
    this.material.userData.U.uHurt.value = 0;
    this.measure();
  }

  get ratio() { return this.volume / this.V0; }
  get pos() { return this.body.com; }

  measure() {
    const P = this.jelly.P; let a = 9, b = -9, c = 9, d = -9;
    for (let i = 0; i < P.length; i += 3) { if (P[i] < a) a = P[i]; if (P[i] > b) b = P[i]; if (P[i + 1] < c) c = P[i + 1]; if (P[i + 1] > d) d = P[i + 1]; }
    const m = this.body.com; this.ext = { x0: m[0] + a, x1: m[0] + b, y0: m[1] + c, y1: m[1] + d, w: b - a, h: d - c };
  }

  jump() { this.jumpQ = 0.13; }

  placeAt(x, y, z, yaw = 0) {
    const b = this.body, q = qmul([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], this.Rt);
    this.yaw = yaw; b.act = [1, 0, 1, 0]; this.actV = 1; b.place(0, 0, 0, quatMat(q)); b.q = [...q]; b.updateFrame(); this.stand = 1; b.sleep = false;
    this.jelly.sync(true); this.measure(); b.shift(x, y - this.ext.y0, z); this.jelly.sync(true); this.measure(); this.wasGround = false; this.face.update(0, b, this.fwd = [-Math.sin(yaw), 0, -Math.cos(yaw)], 0);
  }

  update(dt, time) {
    if (dt <= 0) { this.face.update(0, this.body, this.fwd, time); return; }
    const b = this.body, I = this.input;
    const ground = b.contacts > 0; this.air = ground ? 0 : this.air + dt;
    this.jumpQ -= dt; this.duckT -= dt; this.pulse -= dt;
    this.events = {};
    if (ground && !this.wasGround && b.impact > 2.5) this.events.land = b.impact;
    this.wasGround = ground;
    let boost = 0;
    if (this.jumpQ > 0 && this.air < 0.09 && !(this.lockJump > 0)) {
      boost = 7.0; this.jumpQ = 0; this.lockJump = 0.25; this.pulse = 0.16; this.pulseA = 1.3; this.events.jump = true; this.duckT = 0;
    }
    this.lockJump = (this.lockJump ?? 0) - dt;
    if (boost) for (let i = 0; i < b.n; i++) { const k = 0.8 + 0.4 * ((b.x[i * 3 + 1] - this.ext.y0) / Math.max(0.1, this.ext.h)); b.v[i * 3 + 1] = Math.max(b.v[i * 3 + 1], 0) * 0.2 + boost * k; }
    // chód: małe, sprężyste podskoki z przechyłem na boki
    if (I.drive && I.gait !== 0) {
      this.hop -= dt;
      if (this.hop <= 0 && ground && this.duckT <= 0 && !(this.lockJump > 0)) {
        this.hop = 0.27; this.stride ^= 1; b.addVelocity(0, 1.55, 0); this.pulse = 0.09; this.pulseA = 1.12; this.events.step = true;
      }
    }
    const duck = this.duckT > 0 || I.duck;
    if (duck && !ground && this.air > 0.05 && !(this.lockJump > 0.1)) b.addVelocity(0, -45 * dt, 0);
    this.actT = duck ? 0.43 : this.pulse > 0 ? this.pulseA : 1;
    this.actV += (this.actT - this.actV) * (1 - Math.exp(-dt * (duck ? 24 : 16)));
    const upR = qrot(qconj(b.q), [0, 1, 0]);
    b.act = [this.actV, ...upR];
    // orientacja docelowa
    const roll = I.drive ? ((this.stride ? 1 : -1) * 0.07 - b.vel[0] * 0.022) * (duck ? 0.12 : 1) : 0, pitch = I.drive && I.gait !== 0 ? -0.07 : this.lean;
    const tilt = qmul([0, Math.sin(this.yaw / 2), 0, Math.cos(this.yaw / 2)], qmul([Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)], [0, 0, Math.sin(roll / 2), Math.cos(roll / 2)]));
    this.fwd = this.lean ? qrot(tilt, [0, 0, -1]) : [-Math.sin(this.yaw), 0, -Math.cos(this.yaw)];
    let e = qmul(qmul(tilt, this.Rt), qconj(b.q)); if (e[3] < 0) e = e.map((q) => -q);
    const an = 2 * Math.acos(Math.min(1, e[3])), sn = Math.sin(an / 2) || 1, ax = [e[0] / sn * an, e[1] / sn * an, e[2] / sn * an];
    this.stand = Math.min(1, this.stand + dt * 1.5);
    const kP = (I.free ? 0 : 150) * this.stand ** 2, kD = (I.free ? 0 : 16) * (0.2 + 0.8 * this.stand);
    b.friction = I.drive ? 0 : 0.6;
    b.damp = duck ? 7 : 2.3; // rozpłaszczone tofu mniej faluje, żeby kucnięcie w porę zawsze chroniło
    const y0 = this.ext.y0, hh = Math.max(0.1, this.ext.h);
    b.step(dt, (B, h, om) => {
      const al = [kP * ax[0] - kD * om[0], kP * ax[1] - kD * om[1], kP * ax[2] - kD * om[2]], c = B.com;
      let axx = 0, azz = 0;
      if (I.drive) {
        axx = Math.max(-105, Math.min(105, (I.vx - B.vel[0]) * 21)); azz = Math.max(-60, Math.min(60, (I.vz - B.vel[2]) * 12));
      }
      for (let i = 0; i < B.n; i++) {
        const q = i * 3, x = B.x[q] - c[0], y = B.x[q + 1] - c[1], z = B.x[q + 2] - c[2];
        const g = 1 + 0.9 * (0.5 - Math.max(0, Math.min(1, (B.x[q + 1] - y0) / hh))); // siła idzie od spodu → góra zostaje w tyle
        B.v[q] += (al[1] * z - al[2] * y + axx * g) * h;
        B.v[q + 1] += (al[2] * x - al[0] * z) * h;
        B.v[q + 2] += (al[0] * y - al[1] * x + azz * g) * h;
      }
      this.extra?.(B, h);
    });
    this.jelly.sync(); this.measure();
    const U = this.material.userData.U.uHurt; U.value = Math.max(0, U.value - dt * 5);
    this.face.update(dt, b, this.fwd, time);
  }

  updateOffcuts(dt, zLimit) {
    const L = this.offcuts;
    for (let i = 0; i < L.length; i++) {
      const a = L[i];
      if (a.body.com[2] > zLimit || a.body.com[1] < -30) { a.dispose(); L.splice(i--, 1); continue; }
      for (let j = i + 1; j < L.length; j++) repel(a.body, L[j].body, dt);
      if (!a.body.sleep) { repel(a.body, this.body, dt, true); a.body.step(dt); a.sync(); }
    }
  }

  // linia cięcia w płaszczyźnie xy (płaszczyzna zawiera oś biegu)
  testLine(cx, cy, ang, half) {
    const n = [-Math.sin(ang), Math.cos(ang)], t = [Math.cos(ang), Math.sin(ang)], P = this.jelly.P, m = this.body.com;
    let lo = 9, hi = -9, a = 9, b = -9; const near = 0.09;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i] + m[0] - cx, y = P[i + 1] + m[1] - cy, d = x * n[0] + y * n[1];
      if (d < lo) lo = d; if (d > hi) hi = d;
      if (Math.abs(d) < near) { const u = x * t[0] + y * t[1]; if (u < a) a = u; if (u > b) b = u; }
    }
    if (lo > 0 || hi < 0) return { hit: false, gap: Math.min(Math.abs(lo), Math.abs(hi)) };
    const ov = Math.min(b, half) - Math.max(a, -half);
    return { hit: ov > (b - a) * 0.5, gap: 0 };
  }

  // właściwe cięcie płaszczyzną świata; zwraca odcięty ułamek
  slice(n, d, o = {}) {
    const old = this.body, r = old.planeToRest(n, d), s = sliceMesh(old.mesh, r.N, r.D);
    const keepA = o.keep ? (o.keep > 0 ? false : true) : s.va >= s.vb;
    const big = keepA ? [s.a, s.pa, s.va] : [s.b, s.pb, s.vb], small = keepA ? [s.b, s.pb, s.vb] : [s.a, s.pa, s.va];
    if (small[2] < 0.004 * this.V0 || big[2] < 1e-5) return 0;
    const opt = { mu: old.mu, lambda: old.lambda, boardHalf: old.boardHalf, lowY: old.lowY, floor: old.floor };
    const mk = (m, q, w) => {
      const l = Math.cbrt(m[2]), b = new SoftBody(m[0], [...old.planes, m[1]], { ...opt, damp: 3.2, cell: l * q, maxCells: w });
      b.inherit(old); b.volume = m[2] / this.V0; return b;
    };
    const cut = mk(small, 0.36, 3), side = keepA ? 1 : -1, imp = o.impulse ?? 1.7;
    cut.gravity = old.gravity; cut.damp = 3.5; cut.friction = 0.5;
    cut.addVelocity(n[0] * side * imp, n[1] * side * imp + 1.1, n[2] * side * imp - cut.vel[2] * (o.lag ?? 0.35));
    cut.spin(-(1 + Math.random() * 2), (Math.random() - 0.5) * 3, -n[0] * side * 3);
    const J = new Jelly(cut, this.material, this.scene); this.offcuts.push(J);
    while (this.offcuts.length > 26) this.offcuts.shift().dispose();
    const b = mk(big, 0.25, 4); this.volume = big[2]; b.addVelocity(-n[0] * side * 0.5, 0, 0);
    b.damp = old.damp; b.gravity = old.gravity;
    this.body = b; this.jelly.body = b; this.jelly.rebuild(); this.measure();
    this.settle();
    this.material.userData.U.uHurt.value = 0.35;
    return small[2] / this.V0;
  }

  // wybór nowej podstawy: tofu przewraca się na stabilną ścianę, jak prawdziwy kawałek
  settle() {
    const b = this.body, P = b.mesh.pos, size = Math.cbrt(this.volume); let best = 1e9, bn = null;
    for (const p of b.planes) {
      let c = [0, 0, 0], k = 0, pts = [];
      for (let i = 0; i < P.length; i += 3) if (P[i] * p.n[0] + P[i + 1] * p.n[1] + P[i + 2] * p.n[2] > p.d - 0.004) { pts.push([P[i], P[i + 1], P[i + 2]]); c[0] += P[i]; c[1] += P[i + 1]; c[2] += P[i + 2]; k++; }
      if (k < 8) continue;
      c = c.map((e) => e / k); let rad = 0; for (const q of pts) rad += Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]); rad /= k;
      const h = p.d - (p.n[0] * b.c0[0] + p.n[1] * b.c0[1] + p.n[2] * b.c0[2]);
      const off = Math.hypot(...[0, 1, 2].map((q) => b.c0[q] + p.n[q] * h - c[q]));
      const w = qrot(b.q, p.n), ang = Math.acos(Math.max(-1, Math.min(1, -w[1])));
      const cost = ang * 0.75 + (h / size) * 1.1 + (off / (rad + 0.01)) * 0.8 + (rad < size * 0.2 ? 1 : 0);
      if (cost < best) { best = cost; bn = w; }
    }
    if (!bn) return;
    const unYaw = [0, -Math.sin(this.yaw / 2), 0, Math.cos(this.yaw / 2)];
    this.Rt = qmul(unYaw, qmul(qbetween(bn, [0, -1, 0]), b.q));
    this.stand = 0.25;
  }
}

export function repel(a, b, dt, oneWay) {
  const r = (Math.cbrt(a.volume ?? 1) + Math.cbrt(b.volume ?? 1)) * 0.5;
  const d = [a.com[0] - b.com[0], a.com[1] - b.com[1], a.com[2] - b.com[2]], l = Math.hypot(...d);
  if (l > r || l < 1e-4) return;
  const k = ((r - l) * 60 * dt) / l; // sprężyste rozpychanie
  if (!a.sleep) a.addVelocity(d[0] * k, d[1] * k * 0.6, d[2] * k);
  if (!oneWay && !b.sleep) b.addVelocity(-d[0] * k, -d[1] * k * 0.6, -d[2] * k);
}

// punkt na powierzchni ciała w kierunku świata dir (np. czubek głowy pod czapkę)
export function surfacePoint(b, dir) {
  const f = qrot(qconj(b.q), dir); let t = 3, n = [0, 1, 0];
  for (const p of b.planes) { const d = p.n[0] * f[0] + p.n[1] * f[1] + p.n[2] * f[2]; if (d < 1e-3) continue; const u = (p.d - p.n[0] * b.c0[0] - p.n[1] * b.c0[1] - p.n[2] * b.c0[2]) / d; if (u < t) { t = u; n = p.n; } }
  return { p: b.sample(b.x, ...b.c0.map((e, k) => e + f[k] * t)), n: qrot(b.q, n) };
}

// podział dowolnej galaretki na dwie
export function splitJelly(j, n, d, scene, o = {}) {
  const old = j.body, r = old.planeToRest(n, d), s = sliceMesh(old.mesh, r.N, r.D), out = [], tot = s.va + s.vb;
  if (Math.min(s.va, s.vb) < 0.03 * tot) return [j];
  for (const [m, p, v, sd] of [[s.a, s.pa, s.va, -1], [s.b, s.pb, s.vb, 1]]) {
    const b = new SoftBody(m, [...old.planes, p], { mu: old.mu, lambda: old.lambda, damp: old.damp, boardHalf: old.boardHalf, lowY: old.lowY, cell: Math.cbrt(v) * 0.4, maxCells: o.cells ?? 2, friction: 0.5 });
    b.inherit(old); b.volume = ((old.volume ?? 1) * v) / tot; b.gravity = old.gravity; const k = (o.push ?? 0.6) * sd; b.addVelocity(n[0] * k, n[1] * k, n[2] * k); out.push(new Jelly(b, j.material, scene));
  }
  j.dispose(); return out;
}
