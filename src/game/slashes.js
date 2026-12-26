import * as THREE from 'three';

const PRE = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
const VS = 'varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const N = 'float h(float n){return fract(sin(n)*43758.5);}float ns(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(i),h(i+1.),f);}';

export class Slashes {
  constructor(scene, P) {
    this.scene = scene; this.P = P; this.list = []; this.time = 0;
    const front = () => new THREE.ShaderMaterial({ ...PRE, uniforms: { k: { value: 1 }, t: { value: 0 }, hl: { value: 3 } }, vertexShader: VS, fragmentShader: `varying vec2 vU;uniform float k,t,hl;${N}
void main(){float u=vU.x*1.06,v=vU.y*1.5;float e=max(0.,1.-u*u);float w=.075*pow(e,.6)+.004;float j=(ns(u*hl*5.+t*30.)-.5)*.05*e;v+=j*.6;float d=abs(v);
 float core=smoothstep(w,w*.35,d)*step(.001,e);float halo=exp(-d*5.5)*pow(e,.8);float wisp=exp(-abs(v-.16*(ns(u*hl*2.-t*14.)-.5)*2.)*22.)*e;
 float dark=smoothstep(w*3.4,w*1.1,d)*pow(e,.5);
 vec3 c=vec3(6.,5.1,4.6)*core+vec3(2.4,.15,.06)*halo*.6+vec3(3.2,.4,.15)*wisp*.5;gl_FragColor=vec4(c*k,clamp(dark*.92-core,0.,1.)*k);}` });
    const tail = () => new THREE.ShaderMaterial({ ...PRE, uniforms: { k: { value: 1 }, t: { value: 0 } }, vertexShader: VS, fragmentShader: `varying vec2 vU;uniform float k,t;${N}
void main(){float u=vU.x,z=vU.y*.5+.5;float e=max(0.,1.-u*u);float lead=1.-.35*u*u;float a=smoothstep(0.,1.,z/lead)*step(z,lead)*e;float st=.55+.45*ns(u*46.+3.);float edge=exp(-(lead-z)*26.)*step(z,lead)*e;
 vec3 c=vec3(1.5,.1,.05)*a*a*st+vec3(7.,5.,4.4)*edge;gl_FragColor=vec4(c*k,a*.32*k);}` });
    const ghost = () => new THREE.ShaderMaterial({ ...PRE, depthTest: false, uniforms: { k: { value: 0 }, hl: { value: 3 }, t: { value: 0 } }, vertexShader: VS, fragmentShader: `varying vec2 vU;uniform float k,hl,t;void main(){float d=abs(vU.y);float e=smoothstep(1.,.8,abs(vU.x));float l=smoothstep(.055,.02,d)*(.45+.55*step(.35,fract(vU.x*hl*1.6+t*.6)));float g=exp(-d*6.)*.32;gl_FragColor=vec4(vec3(3.,.24,.1)*(l+g)*e*k,l*e*k*.35);}` });
    const groove = () => new THREE.ShaderMaterial({ ...PRE, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { age: { value: 0 }, len: { value: 1 }, k: { value: 1 } }, vertexShader: 'varying vec2 vU;varying float vZ;void main(){vU=uv*2.-1.;vec4 w=modelMatrix*vec4(position,1.);vZ=w.z;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: `varying vec2 vU;varying float vZ;uniform float age,k;${N}
void main(){float j=(ns(vZ*6.)-.5)*.18+(ns(vZ*31.)-.5)*.1;float d=abs(vU.x+j*.5);float c=smoothstep(.34,.16,d),l=smoothstep(.75,.4,d)*(1.-c)*step(.35,ns(vZ*17.));float em=exp(-age*2.6);vec3 g=vec3(4.,.7,.14)*em*c+vec3(1.2,.2,.05)*em*exp(-d*3.)*.6;gl_FragColor=vec4((g+vec3(.52,.36,.2)*l*.5)*k,(c*.86+l*.5)*k);}` });
    const plane = new THREE.PlaneGeometry(1, 1), tg = new THREE.PlaneGeometry(1, 1, 24, 1).rotateX(Math.PI / 2);
    this.mk = () => { const g = new THREE.Group(), a = new THREE.Mesh(plane, front()), b = new THREE.Mesh(tg, tail()), c = new THREE.Mesh(plane, ghost()), d = new THREE.Mesh(plane, groove()); d.rotation.x = -Math.PI / 2; a.renderOrder = 5; b.renderOrder = 4; c.renderOrder = 6; d.renderOrder = 1; for (const m of [a, b, c, d]) m.frustumCulled = false; g.add(a, b); scene.add(g, c, d); return { g, a, b, c, d }; };
    this.pool = []; this.grooves = [];
  }

  spawn(o) {
    const m = this.pool.pop() ?? this.mk(), s = { ...o, m, t: 0, done: false, out: 0, z0: o.z }; s.half = o.half ?? 4; s.v = o.v ?? 40; s.rot = o.rot ?? 0; s.dx = o.dx ?? 0; s.see = o.see ?? 1.25;
    m.g.visible = true; m.a.scale.set(s.half * 2.12, 3, 1); m.b.scale.set(s.half * 2, 1, 5.5); m.b.position.z = -2.75; m.c.scale.set(s.half * 2, 1, 1); m.a.material.uniforms.hl.value = m.c.material.uniforms.hl.value = s.half;
    const si = Math.sin(s.ang), co = Math.cos(s.ang); s.gx = null; if (Math.abs(si) > 0.15) { const u = -s.cy / si; if (Math.abs(u) < s.half * 0.98 && !s.noGroove && !o.dx) { const x = s.cx + u * co; if (Math.abs(x) < 3.08) { s.gx = x; s.gw = 0.1 / Math.max(0.35, Math.abs(si)); } } }
    m.d.visible = s.gx !== null; m.c.visible = !!o.ghost; this.list.push(s); return s;
  }

  // błysk cięcia w miejscu (cutscenki)
  flash(cx, cy, z, ang, half, life = 0.35) { const s = this.spawn({ cx, cy, z, ang, half, v: 0, noGroove: true }); s.life = life; s.static = true; return s; }

  update(dt, pz, pv, onCross, rdt = dt) {
    this.time += dt;
    for (let i = 0; i < this.list.length; i++) {
      const s = this.list[i], m = s.m; s.t += s.static ? rdt : dt; s.z += s.v * dt; const eta = (pz - s.z) / Math.max(1, s.v + pv);
      const ang = s.ang + s.rot * Math.max(0, eta);
      m.g.position.set(s.cx + s.dx * Math.max(0, eta), s.cy, s.z); m.g.rotation.z = ang;
      let k = Math.min(1, s.t * 6); if (s.static) k = Math.max(0, 1 - s.t / s.life); else if (s.z > pz) { s.out += dt; k = Math.max(0, Math.min(1 - s.out * 3.5, 1 - (s.z - pz) / 2.6)); k *= k; } // gaśnie, zanim doleci do kamery
      m.a.material.uniforms.k.value = m.b.material.uniforms.k.value = k; m.a.material.uniforms.t.value = this.time; if (s.static) m.a.scale.y = 1.5 * (0.15 + 0.85 * k); m.b.visible = !s.static;
      if (s.ghost && !s.done) { m.c.position.set(s.cx, s.cy, pz + 0.55); m.c.rotation.z = s.ang; m.c.material.uniforms.k.value = Math.max(0, Math.min(1, (s.see - eta) * 2.4)) * 0.95; m.c.material.uniforms.t.value = this.time; }
      if (s.gx !== null) { const a = s.z0, b = Math.min(s.z, 9); m.d.position.set(s.gx, 0.004, (a + b) / 2); m.d.scale.set(s.gw * 1.7, Math.max(0.01, b - a), 1); m.d.material.uniforms.age.value = Math.max(0, s.t - 0.4); if (Math.random() < 0.7 && s.z < pz + 3 && s.z < 9) this.P.sparks(s.gx, 0.05, s.z, 2, 3.4); }
      if (!s.done && !s.static && s.z >= pz) { s.done = true; m.c.visible = false; onCross?.(s); }
      if ((s.static && s.t > s.life) || s.out > 0.3 || (s.out > 0 && k <= 0) || s.dead) { this.list.splice(i--, 1); m.g.visible = m.c.visible = false; if (s.gx !== null) { m.d.userData.age = s.t; m.d.userData.z1 = Math.min(s.z0, s.z); this.grooves.push(m.d); const n = this.mk; m.d = null; const e = n(); this.scene.remove(e.g, e.c); m.d = e.d; m.d.visible = false; if (this.grooves.length > 30) { const o = this.grooves.shift(); this.scene.remove(o); o.material.dispose(); } } this.pool.push(m); }
    }
    for (const g of this.grooves) { g.userData.age += dt; g.material.uniforms.age.value = g.userData.age; }
  }

  clear() { for (const s of this.list) { s.m.g.visible = s.m.c.visible = s.m.d.visible = false; this.pool.push(s.m); } this.list = []; for (const g of this.grooves) this.scene.remove(g); this.grooves = []; }
}

// ───────────── reżyser ataków ─────────────
// p: { x, lead, w, h, m } – pozycja, wyprzedzenie, szerokość i wysokość tofu, m = połowa luki, w której się zmieści.
// Fala to lista cięć: x,y,a(kąt),h(połowa długości),d(opóźnienie), aim(celuj w chwili strzału), rot(obrót w locie), dx(znoszenie w bok), k('L' skok | 'H' kucnięcie)
const H = Math.PI / 2, R = Math.random, pm = () => (R() < 0.5 ? -1 : 1), cl = (v, a) => Math.max(-a, Math.min(a, v));
const vert = (x, d = 0, o) => ({ x, y: 2.4, a: H, h: 3.3, d, ...o });
const LOW = (p, d = 0) => ({ x: 0, y: Math.max(0.12, p.h * 0.34), a: 0, h: 4.2, d, k: 'L' }), HIGH = (p, d = 0) => ({ x: 0, y: p.h * 0.66, a: 0, h: 4.2, d, k: 'H' });
// krata pionów z jedną luką w punkcie g
const comb = (p, g, d = 0) => { const o = []; o.gap = g; for (const s of [-1, 1]) for (let i = 0, x = g + s * p.m; Math.abs(x) < 3.1; i++, x = g + s * (p.m + i * 0.85)) o.push(vert(x, d + i * 0.03)); return o; };
const away = (p, a, b) => { let s = p.x > 1.2 ? -1 : p.x < -1.2 ? 1 : pm(); return cl(p.x + s * (a + R() * (b - a)), 2.45 - Math.max(0, p.w - 0.6) * 0.4); };
// zapamiętaj, gdzie fala kończy się luką – następna liczy się od tego miejsca, a nie od chwilowej pozycji tofu
const plan = (g, o) => { o.gap = g; return o; };
// slalom: kolejne kraty, każda z luką kawałek dalej
const walk = (p, n, dt, a, b) => { p = { ...p, m: p.m + 0.08 }; const o = []; let g = away(p, a, b); for (let i = 0; i < n; i++) { if (i) g = away({ ...p, x: g }, a, b); for (const s of comb(p, g, i * dt)) o.push(i ? { ...s, see: dt + 0.16 } : s); } return plan(g, o); }; // krótszy podgląd, żeby luki sąsiednich krat się nie nakładały
const W = {
  vAim: (p) => [vert(p.lead)],
  low: (p) => [LOW(p)],
  high: (p) => [HIGH(p)],
  diag: (p) => [{ x: p.lead, y: p.h * 0.45, a: pm() * (0.7 + R() * 0.3), h: 4.6 }],
  cross: (p) => { const a = 0.85 + R() * 0.15, y = p.h * 0.5; return [{ x: p.lead, y, a, h: 4.4 }, { x: p.lead, y, a: -a, h: 4.4, d: 0.05 }]; },
  chase: (p) => [vert(p.lead), vert(0, 0.38, { aim: 1 }), vert(0, 0.76, { aim: 1 })],
  storm: (p) => [0, 1, 2, 3, 4].map((i) => (i % 2 ? { x: 0, y: p.h * 0.45, a: pm() * (0.9 + R() * 0.35), h: 4.6, aim: 1, d: i * 0.33 } : vert(p.lead, i * 0.33, { aim: i ? 1 : 0 }))),
  fan: (p) => comb(p, away(p, 1.1, 2.3)),
  zigzag: (p) => { const a = away(p, 1.0, 1.9), b = away({ ...p, x: a }, 1.3, 2.3); return plan(b, [...comb(p, a), ...comb(p, b, 0.74)]); },
  lowHigh: (p) => (R() < 0.5 ? [LOW(p), HIGH(p, 0.62)] : [HIGH(p), LOW(p, 0.5)]),
  triple: (p) => (R() < 0.5 ? [LOW(p), HIGH(p, 0.62), LOW(p, 1.12)] : [HIGH(p), LOW(p, 0.5), HIGH(p, 1.12)]),
  spin: (p) => [{ x: p.lead, y: p.h * 0.5, a: R() < 0.5 ? H : pm() * 0.8, h: 4.2, rot: pm() * (6 + R() * 5) }, { x: 0, y: p.h * 0.5, a: pm() * 0.9, h: 4.4, rot: pm() * 8, aim: 1, d: 0.5 }],
  drift: (p) => { const s = pm(); return [vert(p.lead, 0, { dx: s * 3.2 }), vert(0, 0.42, { aim: 1, dx: -s * 3.2 })]; },
  // rozpłaszczone tofu jest szersze, więc krata z wysokim cięciem dostaje szerszą lukę
  grid: (p) => { const low = R() < 0.5, g = low ? away(p, 0.8, 1.8) : cl(away(p, 0.6, 1.6), 1.9); return plan(g, low ? [...comb(p, g), LOW(p, 0.04)] : [...comb({ ...p, m: p.w * 0.8 + 0.24 }, g), HIGH(p, 0.04)]); },
  sweep: (p) => { const s = p.x > 0 ? 1 : -1, o = [], n = 6; for (let i = 0; i < n; i++) o.push(vert(s * (2.9 - i * 0.85), i * 0.1)); return [...o, HIGH(p, 0.95)]; },
  vee: (p) => { const s = pm(), a = 0.95; return [{ x: p.lead, y: 0.4, a: s * a, h: 4.6 }, { x: 0, aim: 1, y: 0.4, a: -s * a, h: 4.6, d: 0.42 }, LOW(p, 0.95)]; },
  // szczęki: piony zamykają się od obu krawędzi, bezpieczny zostaje środek – a na koniec trzeba skoczyć albo się rozpłaszczyć
  jaws: (p) => { const g = cl(p.x * 0.4, 0.9), o = []; for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const x = g + s * (p.m + 0.12 + (2 - i) * 0.85); if (Math.abs(x) < 3.1) o.push(vert(x, i * 0.16)); } o.push(R() < 0.5 ? LOW(p, 0.85) : HIGH(p, 0.85)); return plan(g, o); },
  // namiot: dwa skosy schodzą się nad luką
  tent: (p) => { const g = away(p, 0.7, 1.6), a = 1.0, y = p.h + 0.75; return plan(g, [{ x: g, y, a, h: 4.2 }, { x: g, y, a: -a, h: 4.2, d: 0.06 }]); },
  // płot: dwa rzędy sztachet, drugi przesunięty o pół odstępu
  fence: (p) => { const w = 2 * p.m + 0.1, g = away(p, 0.3, 0.9), s = g > 0 ? -1 : 1, o = []; for (const [c, d] of [[g, 0], [g + (s * w) / 2, 0.6]]) for (let k = -4; k < 4; k++) { const x = c + (k + 0.5) * w; if (Math.abs(x) < 3.1) o.push(vert(x, d)); } return plan(g + (s * w) / 2, o); },
  // imadło: dwa cięcia zjeżdżają się po bokach (nie ruszaj się!), trzecie celuje w środek
  pinch: (p) => { const g = cl(p.lead, 1.9), m = p.m + 0.1; return [vert(g - m, 0, { dx: -2.6 }), vert(g + m, 0, { dx: 2.6 }), vert(0, 0.6, { aim: 1 })]; },
  slalom: (p) => walk(p, 3, 0.66, 0.8, 1.4),
};
// Fale z „Domain Expansion”: szybsze i dłuższe serie
const DW = {
  dismantle: (p) => [0, 1, 2, 3, 4, 5, 6].map((i) => (i % 3 === 2 ? { x: 0, y: p.h * 0.45, a: pm() * (1.0 + R() * 0.3), h: 4.6, aim: 1, d: i * 0.24 } : vert(p.lead, i * 0.24, { aim: i ? 1 : 0 }))),
  cleave: (p) => [...W.cross(p), ...[1, -1].map((s) => ({ x: 0, aim: 1, y: p.h * 0.5, a: s * 1.0, h: 4.4, d: 0.5 })), LOW(p, 1.05)],
  shrine: (p) => walk(p, 4, 0.54, 0.7, 1.2),
  rush: (p) => [LOW(p), HIGH(p, 0.7), LOW(p, 1.28), HIGH(p, 1.98)],
  bite: (p) => { const a = W.jaws(p), g = away({ ...p, x: a.gap }, 0.8, 1.4); return plan(g, [...a, ...comb(p, g, 1.4)]); },
  whirl: (p) => [0, 1, 2].map((i) => ({ x: i ? 0 : p.lead, aim: i ? 1 : 0, y: p.h * 0.5, a: i & 1 ? H : pm() * 0.85, h: 4.3, rot: pm() * (7 + R() * 4), d: i * 0.4 })),
};
export const DOMAIN = { from: 0.56, to: 0.72, gap: 0.46, travel: 0.98, see: 0.84 };
// [od postępu, przerwa między falami (s), pula fal, najpierw po kolei]
const PH = [
  [0, 1.05, ['vAim', 'low', 'high', 'diag', 'chase', 'lowHigh'], true],
  [0.12, 0.85, ['chase', 'diag', 'lowHigh', 'fan', 'tent', 'cross', 'drift', 'fence', 'high', 'low']],
  [0.3, 0.8, ['fan', 'jaws', 'cross', 'triple', 'pinch', 'spin', 'vee', 'fence', 'chase', 'tent', 'drift', 'grid']],
  [0.52, 0.72, ['zigzag', 'grid', 'jaws', 'storm', 'triple', 'slalom', 'vee', 'spin', 'pinch', 'sweep', 'cross', 'fence', 'drift']],
  [0.75, 0.62, ['zigzag', 'grid', 'storm', 'slalom', 'triple', 'sweep', 'jaws', 'spin', 'vee', 'pinch', 'slalom', 'cross']],
];
// najmniejszy odstęp (s) między poziomymi cięciami, przy którym da się jeszcze zdążyć
const REST = { LL: 0.86, LH: 0.6, HL: 0.48, HH: 0 };
export const travel = (p) => 1.5 - 0.5 * p;
export class Director {
  constructor(g) { this.g = g; this.reset(); }
  reset() { this.t = 0.9; this.q = []; this.n = 0; this.phase = -1; this.bag = []; this.clock = 0; this.last = null; this.plan = null; this.hold = false; this.dom = false; }
  // wejście do domeny i wyjście z niej: czyści kolejkę i zmienia zestaw fal
  domain(on) { this.dom = on; this.hold = false; this.q = []; this.bag = []; this.last = this.plan = null; this.t = on ? 0.15 : 1.1; this.first = on; }
  update(dt, p, dist) {
    let k = 0; while (k + 1 < PH.length && p >= PH[k + 1][0]) k++;
    if (k !== this.phase) { this.phase = k; this.bag = []; this.n = 0; this.g.onPhase(k); if (k) this.t = Math.max(this.t, 0.9); }
    const pl = this.g.player(); this.clock += dt; this.t -= dt;
    if (this.t <= 0 && dist > 24 && !this.hold) {
      const [, gap, set, order] = this.dom ? [0, DOMAIN.gap, Object.keys(DW)] : PH[k]; let name;
      if (this.first) { name = 'dismantle'; this.first = false; } else if (order && this.n < set.length) name = set[this.n]; else { if (!this.bag.length) this.bag = [...set].sort(() => R() - 0.5); name = this.bag.pop(); }
      this.n++; pl.m = pl.w / 2 + 0.36 - 0.1 * p;
      if (this.plan && this.clock < this.plan.t) pl.x = pl.lead = this.plan.x; // tofu dopiero biegnie do poprzedniej luki
      const wave = (this.dom ? DW : W)[name](pl), L = wave.map((s) => ({ d: 0, ...s })), T = this.dom ? DOMAIN.travel : travel(p); let last = 0, shift = 0;
      const first = L.filter((s) => s.k).sort((a, b) => a.d - b.d); // nie każ skakać i kucać szybciej, niż się da
      if (first.length && this.last) shift = Math.max(0, this.last.t + REST[this.last.k + first[0].k] - (this.clock + first[0].d + T));
      for (const s of L) { last = Math.max(last, s.d); this.q.push({ ...s, name, t: s.d + shift, T }); }
      if (first.length) { const e = first[first.length - 1]; this.last = { k: e.k, t: this.clock + e.d + shift + T }; }
      this.plan = wave.gap === undefined ? null : { x: wave.gap, t: this.clock + T + shift + last };
      this.g.onWave(name, T + shift); this.t = gap + shift + last * 0.9;
    }
    for (let i = 0; i < this.q.length; i++) { const s = this.q[i]; s.t -= dt; if (!s.w && s.t < 0.02) { s.w = 1; this.g.windup(s); s.t = 0.2; } else if (s.w && s.t <= 0) { if (s.aim) s.x = pl.lead; this.q.splice(i--, 1); this.g.launch(s); } }
  }
}
