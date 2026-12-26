import * as THREE from 'three';
import { ui } from './ui.js';
import { BOARD } from './world/kitchen.js';
import { makeKnife, toque } from './world/chef.js';
import { Jelly, fleshMaterial, splitJelly, surfacePoint } from './game/jelly.js';
import { SoftBody } from './physics/softbody.js';
import { cylinderMesh, roundedBox, boxPlanes } from './physics/slicer.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), S = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }, L = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => V(L(a[0], b[0], t), L(a[1], b[1], t), L(a[2], b[2], t));

// Sekwencja ujęć: { d, in, up(t,u,dt), at:[[czas, fn]] } – czas rzeczywisty, spowolnienie przez G.ts
export class Cine {
  constructor(G, shots, onDone) { this.G = G; this.shots = shots; this.i = -1; this.onDone = onDone; this.next(); }
  next() { this.i++; this.t = 0; this.fired = 0; const s = this.shots[this.i]; if (!s) { this.done = true; this.onDone(); return; } this.G.camCut = true; s.in?.(); }
  update(dt) { if (this.done) return; const s = this.shots[this.i]; this.t += dt; for (const e of s.at ?? []) if (!e.f && this.t >= e[0]) { e.f = true; e[1](); } s.up?.(this.t, Math.min(1, this.t / s.d), dt); if (this.t >= s.d) this.next(); }
}

export function intro(G, onDone) {
  const { tofu, chef, snd, slashes } = G; let props = []; const F = tofu.face;
  const end = () => { props.forEach((j) => j.dispose()); props = []; G.extra = null; };
  const shots = [
    { d: 4.0, in() { ui.caption('c1'); G.focusZ = 2; G.chefZ = -78; tofu.placeAt(0, 30, 0, 0); G.freeze = true; chef.pose = 'down'; chef.glow = 0; chef.lids = 0.95; G.post.p.fade = 1; snd.gong(); },
      up(t, u) { G.post.p.fade = 1 - S(t / 1.3); const k = S(u); G.setCam(mix3([-6.6, 0.25, 15.5], [-3.9, 1.5, 8.5], k), mix3([-1.5, 1.6, -6], [0, 4.5, -40], k), 36, L(7, 26, k), 0.9); } },
    { d: 3.9, in() { G.kitchen.light('front'); ui.caption('c2'); G.freeze = false; tofu.placeAt(0, 5.4, 0, 0); F.shut = 1; G.ts = 1; },
      at: [[0.72, () => { G.ts = 0.16; snd.splat(); G.shake(0.25); G.P.splash(0, 0, 0, 26, 2.6, 0.05); }], [2.0, () => (G.ts = 0.75)], [2.5, () => { F.shut = 0; F.blink = 2; snd.tone(700, 1100, 0.07, 0.1); }], [3.1, () => { F.shut = 0; F.blink = 0; }]],
      up(t, u) { G.setCam(mix3([1.9, 0.55, -3.1], [1.05, 0.8, -2.55], S(u)), mix3([0, 0.75, 0], [0, 0.55, 0], S(t / 1)), 34, null, 0.5); } },
    { d: 3.3, in() { G.kitchen.light('game'); ui.caption(''); G.ts = 1; G.chefZ = -44; G.focusZ = -30; chef.pose = 'down'; tofu.input.drive = false; },
      at: [[0.5, () => { chef.pose = 'raise'; }], [1.05, () => { snd.shing(1.2); G.post.p.flash = 0.14; }], [1.1, () => ui.caption('c3')]],
      up(t, u) { const k = S((t - 0.75) / 0.8); chef.glow = k; chef.lids = L(0.95, 0.34, k); chef.look.set(0, L(-0.5, -0.12, k), 0); G.setCam(mix3([-3.4, 8.4, -27], [-1.7, 9.4, -31.5], S(u)), mix3([0.6, 10.5, -44], [0.35, 12.7, -44], S(t / 1.6)), 38, null, 0.32); } },
    { d: 3.5, in() { G.kitchen.light('front'); ui.caption(''); G.focusZ = 0; G.chefZ = -84; G.ts = 1; tofu.placeAt(-0.55, 0, 0, 0); F.fear = 0.2;
        const c = cylinderMesh(0.38, 0.2, 2.3), b = new SoftBody(c.mesh, c.planes, { mu: 2600, lambda: 16000, damp: 8, cell: 0.4, maxCells: 5, friction: 0.7 }); b.place(1.0, 1.16, 0); props = [new Jelly(b, fleshMaterial({ skin: 0xe56a14, flesh: 0xf7892c, sss: 0xff7020, bump: 0.6, trans: 0.4, rough: 0.5, coat: 0.25, stripe: 1 }), G.scene)]; G.extra = (dt) => props.forEach((j) => { j.body.step(dt); j.sync(); }); },
      at: [0, 1, 2, 3].map((i) => [0.75 + i * 0.09, () => { const y = 1.85 - i * 0.45, a = (i & 1 ? -1 : 1) * 0.16, n = [-Math.sin(a), Math.cos(a), 0]; snd.slice(0.7); G.ts = 0.14; slashes.flash(1.0, y, 0.1, a, 2.2, 0.45); let o = []; for (const j of props) o.push(...splitJelly(j, n, n[0] * 1.0 + n[1] * y, G.scene, { push: 0.25, cells: 3 })); props = o; if (i === 3) { G.shake(0.3); props.forEach((j, k) => { j.body.addVelocity(0.6 + Math.random() * 1.6, 0.8, (Math.random() - 0.5) * 2.4); j.body.spin(Math.random() * 3, 1, -2 - Math.random() * 3); }); } }]).concat([[1.25, () => { F.fear = 1; }], [1.7, () => (G.ts = 0.8)], [2.0, () => (tofu.yawT = -1.0)], [2.9, () => (tofu.yawT = 0.0)]]),
      up(t, u, dt) { tofu.yaw += ((tofu.yawT ?? 0) - tofu.yaw) * Math.min(1, dt * 7); if (t > 1.2 && t < 3) tofu.body.addVelocity(Math.sin(t * 60) * 0.22, 0, 0); G.setCam(mix3([0.1, 1.15, -4.7], [-0.15, 0.95, -3.9], S(u)), mix3([0.35, 0.95, 0], [0.1, 0.62, 0], S(u)), 36, null, 0.45); } },
    { d: 2.6, in() { G.kitchen.light('game'); G.ts = 1; tofu.yaw = tofu.yawT = 0; tofu.placeAt(0, 0, 0, 0); end(); G.useGameChef(); chef.pose = 'ready'; F.fear = 0.5; F.mood = 'angry'; snd.level = 1; },
      at: [[1.35, () => { ui.caption('run', true); snd.taiko(1); G.shake(0.2); G.runNow = true; }], [2.2, () => ui.caption('')]],
      up(t, u) { const k = S(t / 1.7), a = L(2.6, 0, k), r = L(3.0, 5.3, k), z = tofu.pos[2], g = G.gameCam(); const p = V(Math.sin(a) * r, L(0.9, g.pos.y, k), z + Math.cos(a) * r); const q = S((t - 1.3) / 0.9); p.lerp(g.pos, q); G.setCam(p, V(0, 0.7, z).lerp(g.look, S((k - 0.35) / 0.65)), L(38, g.fov, k), null, 0.35 * (1 - k)); } },
  ];
  const c = new Cine(G, shots, () => { end(); G.ts = 1; ui.caption(''); onDone(); }); c.abort = () => { end(); G.freeze = false; G.post.p.fade = 0; chef.lids = 0.36; chef.glow = 1; ui.caption(''); }; return c;
}

// Domain Expansion: czas staje, kucharz krzyżuje noże, kuchnia tonie w mroku
export function domain(G, onDone) {
  const { tofu, chef, snd, slashes } = G, F = tofu.face, z = G.chefZ, D = G.dom; D.target = 0;
  const flash = (n) => { for (let i = 0; i < n; i++) slashes.flash((Math.random() - 0.5) * 16, 6 + Math.random() * 14, z + 7 + Math.random() * 10, Math.random() * 3.14, 7 + Math.random() * 5, 0.3 + Math.random() * 0.2); snd.slice(0.55); };
  const shots = [
    { d: 2.0, in() { G.freeze = true; G.ts = 1; G.focusZ = z + 12; chef.pose = 'sign'; chef.lids = 0.8; chef.look.set(0, -0.3, 0); snd.slow(true); snd.gong(); },
      at: [[0.25, () => ui.caption('d1')], [0.6, () => { D.target = 1; snd.domain(); }], [1.0, () => snd.shing(1)]],
      up(t, u) { const k = S((t - 0.75) / 0.5); chef.lids = L(0.8, 0.3, k); chef.look.set(0, L(-0.3, -0.1, k), 0); G.setCam(mix3([3.0, 11.6, z + 16], [1.0, 12.0, z + 13], S(u)), mix3([0.3, 11.6, z], [0, 12.6, z], S(u)), 40, null, 0.2); } },
    { d: 1.9, in() { D.k = D.target = 1; chef.pose = 'both'; chef.lids = 0.3; chef.look.set(0, -0.15, 0); ui.caption('d2', 'curse'); snd.taiko(1.2, 60); G.shake(0.6); if (!G.calm) { G.post.p.impact = 1; G.impT = 0.07; } },
      at: [0.35, 0.6, 0.8, 0.95, 1.1, 1.22].map((a, i) => [a, () => { flash(2); if (i % 3 === 0) G.shake(0.25); }]),
      up(t, u) { G.setCam(mix3([-1.9, 2.2, z + 31], [-0.8, 1.8, z + 25], S(u)), mix3([0, 11.5, z], [0, 12.5, z], u), 50, null, 0.1); } },
    { d: 1.9, in() { ui.caption(''); G.freeze = false; chef.pose = 'ready'; F.fear = 1; G.useGameChef(); snd.slow(false); snd.level = 5; },
      up(t) { G.useGameChef(); F.fear = 1; const k = S((t - 0.45) / 1.3), a = L(2.75, 0, k), r = L(2.6, 5.0, k), p = tofu.pos, g = G.gameCam(), q = S((t - 1.2) / 0.65); G.setCam(V(p[0] + Math.sin(a) * r, L(0.9, g.pos.y, k), p[2] + Math.cos(a) * r).lerp(g.pos, q), V(p[0], 0.6, p[2]).lerp(g.look, S((k - 0.35) / 0.65)), L(40, g.fov, k), null, 0.3 * (1 - k)); } },
  ];
  const c = new Cine(G, shots, () => { c0(); onDone(); }), c0 = () => { G.freeze = false; chef.pose = 'ready'; chef.lids = 0.3; chef.look.set(0, -0.15, 0); G.post.p.impact = 0; snd.slow(false); ui.caption(''); };
  c.abort = c0; return c;
}

export function lose(G, onDone) {
  const { tofu, chef, snd, slashes, scene } = G, F = tofu.face; let parts = [], soup = null, cubes = [];
  const c0 = [...tofu.pos]; c0[1] = Math.max(0.3, c0[1]);
  const planes = [[0.06, 0, 0], [Math.PI / 2 - 0.07, 0, 0], [0.9, 0, 6], [Math.PI / 2 + 0.05, 0.18, 0], [-0.7, 0.06, 0], [-0.05, 0.16, 0]];
  const shots = [
    { d: 3.5, in() { slashes.list.forEach((s) => (s.dead = true)); G.ts = 0.1; tofu.input.drive = false; tofu.body.addVelocity(0, 0, -tofu.body.vel[2] * 0.93); snd.slow(true); snd.level = -1; F.fear = 1; tofu.yaw = Math.PI * 0.86; },
      at: [[0.55, () => { F.visible = false; tofu.jelly.mesh.visible = false; parts = [new Jelly(tofu.body, tofu.material, scene)]; parts[0].body.friction = 0.5; G.freeze = true;
          // świeżo odcięte kawałki obok też idą pod nóż
          tofu.offcuts = tofu.offcuts.filter((j) => { if (Math.hypot(...j.body.com.map((e, k) => e - tofu.pos[k])) > 1.7) return true; j.body.addVelocity(0, 0, -j.body.vel[2] * 0.95); parts.push(j); return false; });
          G.extra = (dt) => { for (let i = 0; i < parts.length; i++) { for (let k = i + 1; k < parts.length; k++) G.repel(parts[i].body, parts[k].body, dt); parts[i].body.step(dt); parts[i].sync(); } }; }],
        ...planes.map(([a, o, nz], i) => [0.6 + i * 0.1, () => { const c = tofu.pos, n = [-Math.sin(a), Math.cos(a), nz], l = Math.hypot(...n); n.forEach((e, k) => (n[k] = e / l)); slashes.flash(c[0], c[1], c[2] + 0.4, a, 2.6, 0.3); snd.slice(0.8); G.post.p.impact = i % 2 ? 0 : 0.85; G.shake(0.3); let q = []; for (const j of parts) { const near = Math.hypot(...j.body.com.map((e, k) => e - c[k])) < 0.35, m = near ? c : j.body.com; q.push(...(q.length + parts.length < 30 && j.body.volume > 0.004 ? splitJelly(j, n, n[0] * m[0] + n[1] * m[1] + n[2] * m[2] + (near ? o * Math.cbrt(tofu.ratio) : 0), scene, { push: 0.35 }) : [j])); } parts = q; }]),
        [1.24, () => { G.post.p.impact = 0; G.ts = 0.07; G.P.cut(tofu.pos, [0, 1, 0], 0.7, 1.6); parts.forEach((j) => { const d = j.body.com.map((e, k) => e - tofu.pos[k]); j.body.addVelocity(d[0] * 5 - j.body.vel[0], 2.6 + d[1] * 5, d[2] * 5 - j.body.vel[2] * 0.9); j.body.spin(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4); }); }], [2.0, () => (G.ts = 0.4)], [2.6, () => (G.ts = 1)]],
      up(t, u) { const z = tofu.pos[2], a = L(0.55, -0.5, S(u)), r = L(3.4, 2.7, S(u)); G.setCam(V(c0[0] + Math.sin(a) * r, L(1.1, 0.75, u), z + Math.cos(a) * r), V(c0[0], 0.42, z), 40, null, 0.45); } },
    { d: 3.0, in() { parts.forEach((j) => j.dispose()); parts = []; G.extra = null; G.ts = 1; const z = (G.chefZ = tofu.pos[2] - 40); G.focusZ = z + 12; chef.pose = 'cross'; ui.caption('served'); snd.lose(); },
      at: [[0.9, () => { chef.pose = 'down'; snd.shing(0.6); }]],
      up(t, u) { chef.lids = L(0.34, 0.9, S((t - 0.8) / 0.9)); chef.glow = 1 - S((t - 0.7) / 1); chef.look.set(0, L(-0.1, -0.35, u), 0); const z = G.chefZ; G.setCam(mix3([4.6, 10.2, z + 15.5], [3.4, 10.8, z + 13.5], u), V(0, 11.4, z), 38, null, 0.28); } },
    { d: 6.2, in() {
        G.domainOff(); G.kitchen.light('final'); ui.caption(''); G.chefZ = -90; const z = (G.focusZ = -13); G.ts = 1; snd.level = 0; snd.slow(false); chef.glow = 1; chef.lids = 0.36;
        soup = makeSoup(G); soup.g.position.set(0, 0, z); scene.add(soup.g); const lev = soup.level;
        tofu.reset(); tofu.placeAt(0.2, 8.6, z + 0.4, Math.PI); tofu.input.free = true; G.freeze = false; F.visible = true; F.shut = 0; F.fear = 0.8;
        const buoy = (b, up = 34) => { b.lowY = b.floor = -50; b.boardHalf = 99; b.wet = false; return (B, h) => { let w = 0; for (let i = 0; i < B.n; i++) { const q = i * 3, d = lev - B.x[q + 1]; if (d > 0) { w++; const k = Math.min(1, d * 5); B.v[q + 1] += up * k * h; const g = Math.exp(-3.4 * h); B.v[q] *= g; B.v[q + 1] *= g; B.v[q + 2] *= g; } } const r = Math.hypot(B.com[0], B.com[2] - z); if (r > 2.7) { const f = (r - 2.7) * 40 * h; for (let i = 0; i < B.n; i++) { B.v[i * 3] -= (B.com[0] / r) * f; B.v[i * 3 + 2] -= ((B.com[2] - z) / r) * f; } } if (w && !B.wet) { B.wet = true; snd.splash(); G.P.splash(B.com[0], lev, B.com[2], 26, 3, 0.07); soup.ripple(B.com[0], B.com[2] - z); } }; };
        tofu.extra = buoy(tofu.body, 46); tofu.lean = 0.42; F.off[1] = 0.12;
        cubes = [[-1.7, 6.4, 0.9], [1.9, 7.4, -0.7], [-0.9, 9.4, -1.7], [1.5, 10.6, 1.7], [-2.2, 11.8, -0.4]].map(([x, y, dz], i) => { const s = 0.36 + 0.05 * (i % 3), b = new SoftBody(roundedBox(s, s, s, 0.045, 7, 2), boxPlanes(s, s, s), { mu: 120, lambda: 2200, damp: 3, cell: 0.3, maxCells: 3 }); b.volume = (2 * s) ** 3; b.place(x, y, z + dz); b.spin(i, 2 - i, 1); const j = new Jelly(b, tofu.material, scene); j.ctrl = buoy(b); return j; });
        G.extra = (dt) => { soup.update(dt); cubes.forEach((j, i) => { for (let k = i + 1; k < cubes.length; k++) G.repel(j.body, cubes[k].body, dt); G.repel(j.body, tofu.body, dt); j.body.step(dt, j.ctrl); j.sync(); }); };
      }, at: [[1.6, () => (F.fear = 0.3)], [3.0, () => (F.shut = 0.55)], [4.2, () => { F.fear = 0; }]],
      up(t, u) { const z = -13, k = S(t / 5), a = 0.5 - t * 0.09; if (t > 1.4) { tofu.input.free = false; tofu.stand = Math.min(tofu.stand, 0.6); } G.setCam(V(Math.sin(a) * L(8.8, 6.2, k), L(8.6, 6.3, k), z + Math.cos(a) * L(8.8, 6.2, k)), V(L(0, -1.3, S((t - 5) / 1.6)), L(3.4, 2.5, k), z + L(0, 0.7, k)), 40, null, 0.32); } },
  ];
  const last = shots[2], c = new Cine(G, shots, () => { onDone(); c.hold = (t, dt) => last.up(6.2 + t * 0.6, 1, dt); });
  c.abort = () => { parts.forEach((j) => j.dispose()); cubes.forEach((j) => j.dispose()); if (soup) { scene.remove(soup.g); } G.extra = null; G.freeze = false; tofu.extra = null; G.post.p.impact = 0; snd.slow(false); ui.caption(''); };
  return c;
}

function makeSoup(G) {
  const g = new THREE.Group(), [geo, mat] = G.kitchen.P.bowl2[0], b = new THREE.Mesh(geo, mat), K = 3.1; b.scale.setScalar(K); b.castShadow = b.receiveShadow = true; g.add(b); const level = 0.93 * K;
  const m = new THREE.MeshPhysicalMaterial({ color: 0xc07a34, roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.2, specularIntensity: 0.5, envMapIntensity: 0.9 }), U = { t: { value: 0 }, rp: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, 0, -9)) } };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=position.xy*vec2(1.,-1.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vS;uniform float t;uniform vec3 rp[6];float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return nn(p)*.5+nn(p*2.1+3.)*.3+nn(p*4.3+9.)*.2;}
float wav(vec2 p){float h=nn(p*2.2+t*.6)*.02;for(int i=0;i<6;i++){float a=t-rp[i].z;if(a<0.||a>4.)continue;float d=length(p-rp[i].xy);h+=sin(d*9.-a*13.)*exp(-a*1.3)*exp(-abs(d-a*1.5)*1.5)*.055;}return h;}`)
      .replace('#include <color_fragment>', 'float w0=fb(vS*.9+vec2(fb(vS*1.3+t*.05),fb(vS*1.1-t*.04))*1.6);diffuseColor.rgb=mix(vec3(.27,.105,.028),vec3(.62,.35,.13),smoothstep(.28,.72,w0));float oil=smoothstep(.72,.76,nn(vS*3.1+20.+t*.02));diffuseColor.rgb+=oil*vec3(.12,.06,.0);')
      .replace('#include <normal_fragment_maps>', 'float e=.02;vec2 gw=vec2(wav(vS+vec2(e,0.))-wav(vS-vec2(e,0.)),wav(vS+vec2(0.,e))-wav(vS-vec2(0.,e)))/(2.*e);normal=normalize((viewMatrix*vec4(normalize(vec3(-gw.x,1.,-gw.y)),0.)).xyz);'); };
  const s = new THREE.Mesh(new THREE.CircleGeometry(1.335 * K, 72), m); s.rotation.x = -Math.PI / 2; s.position.y = level; s.receiveShadow = true; g.add(s);
  const n = 46, rings = new THREE.InstancedMesh(new THREE.TorusGeometry(0.13, 0.045, 8, 20), new THREE.MeshPhysicalMaterial({ color: 0x79b83e, roughness: 0.35, clearcoat: 0.6 }), n), R = Array.from({ length: n }, () => { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 3.7; return [Math.cos(a) * r, Math.sin(a) * r, 0.7 + Math.random() * 0.7, Math.random() * 6]; }); g.add(rings);
  const wk = new THREE.MeshPhysicalMaterial({ color: 0x14301c, roughness: 0.25, clearcoat: 1, side: THREE.DoubleSide }); for (let i = 0; i < 7; i++) { const q = new THREE.PlaneGeometry(0.9 + Math.random() * 0.6, 0.5, 8, 4), p = q.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 6 + i) * 0.07 + Math.sin(p.getY(k) * 9 + i) * 0.05); q.computeVertexNormals(); const w = new THREE.Mesh(q, wk), a = i * 0.9 + 0.4; w.rotation.set(-Math.PI / 2, 0, a); w.position.set(Math.cos(a) * 2.9, level + 0.02, Math.sin(a) * 2.9); g.add(w); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); let k = 0;
  const update = (dt) => { U.t.value += dt; const t = U.t.value; R.forEach(([x, z, s, p], i) => { E.set(-Math.PI / 2 + Math.sin(t * 1.3 + p) * 0.08, Math.cos(t * 1.1 + p) * 0.08, p); M.compose(V(x + Math.sin(t * 0.2 + p) * 0.1, level + 0.015 + Math.sin(t * 1.6 + p) * 0.012, z), Q.setFromEuler(E), V(s, s, s)); rings.setMatrixAt(i, M); }); rings.instanceMatrix.needsUpdate = true; };
  update(0.01); return { g, level, update, ripple: (x, z) => U.rp.value[k++ % 6].set(x, z, U.t.value) };
}

export function win(G, onDone) {
  const { tofu, chef, snd, slashes, scene } = G, F = tofu.face, zc = G.chefZ, head = V(0, 12.75, zc + 0.35), edge = zc + 6; let hat = null, knife = null, hv = V(0, 0, 0), hatMode = '', kv = V(0, 0, 0), side = 1;
  const y0 = tofu.ext.y0; let hit = false, stuck = 0;
  const launch = (T) => { const c = tofu.pos, b = tofu.body, d = [head.x + 0.1 - c[0], head.y + 0.35 - c[1], zc + 2.6 - c[2]]; tofu.input.drive = false; b.v.fill(0); b.addVelocity(d[0] / T, d[1] / T + 0.5 * 20 * T, d[2] / T); tofu.actV = 1.35; };
  const shots = [
    { d: 3.1, in() { G.freezeRun = true; tofu.input.drive = false; snd.slow(true); snd.level = -1; launch(1.3); G.ts = 0.42; snd.jump(); snd.whoosh(0, 1.2); F.fear = 0; F.mood = 'angry'; chef.pose = 'both'; },
      at: [[0.35, () => { chef.strike(0.9, 0.7); }], [0.5, () => chef.strike(-0.9, 0.7)], [1.0, () => { const c = tofu.pos; slashes.flash(c[0] * 0.5, c[1] - 1.7, c[2], 0.55, 5, 0.7); snd.slice(0.6); G.shake(0.2); G.ts = 0.13; }], [1.12, () => { const c = tofu.pos; slashes.flash(c[0] * 0.5, c[1] - 1.7, c[2] - 0.3, -0.55, 5, 0.7); snd.slice(0.6); }], [2.2, () => (G.ts = 0.35)]],
      up(t, u) { const c = tofu.pos; G.setCam(V(L(6.8, 4.4, S(u)), L(1.6, c[1] - 1.2, 0.75), c[2] + L(3.4, 5.2, S(u))), V(c[0], c[1] + 0.2 + u * 1.1, c[2] - L(0.5, 3, S(u))), 46, V(6.8, 0, 4).length() * 0.8, 0.3); G.post.p.speed = 0.5; } },
    { d: 3.0, in() { G.post.p.speed = 0; G.ts = 0.35; chef.pose = 'down'; chef.look.set(0, 0.02, 0); chef.gaze = { x: 0, y: -0.05 }; const b = tofu.body; const c = tofu.pos; b.shift(head.x + 0.05 - c[0], head.y - 0.35 - c[1], zc + 7.4 - c[2]); b.v.fill(0); b.addVelocity(0, 0.4, -19); b.gravity = 5; tofu.input.free = false; tofu.Rt0 = 1;
        b.collide = (B, h) => { for (const c of B.cp) { const P = B.point(c, B.x), d = V(P[0] - head.x, P[1] - head.y + 0.1, (P[2] - head.z) * 0.96), l = d.length(), r = 2.18; if (l < r) { d.multiplyScalar((r - l) / l); const O = B.point(c, B.p), f = stuck > 1.0 ? 0.1 : 0.92; B.push(c, d.x + (O[0] - P[0]) * f, d.y + (O[1] - P[1]) * f, d.z); if (!hit) { hit = true; G.ts = 0.12; snd.splat(); G.shake(0.5); G.post.p.flash = 0.35; G.P.splash(P[0], P[1], P[2], 34, 5, 0.09); } } } }; },
      up(t, u, dt) { chef.head.getWorldPosition(head); head.y += 0.15; if (hit) { stuck += dt * 0.55; const k = S(stuck * 7); chef.flinch = k; chef.lids = L(0.34, -0.25, k); chef.cross = 0.2 * k; chef.gaze = { x: 0.22 * k, y: 0.12 * k }; chef.glow = 1 - k; if (stuck > 0.3) G.ts = 0.75; if (stuck < 1) { const b = tofu.body, q = Math.exp(-dt * G.ts * 9); for (let i = 0; i < b.v.length; i++) b.v[i] *= q; b.addVelocity(0, 0, -(stuck < 0.2 ? 120 : 55) * dt * G.ts); } if (stuck > 0.42 && !hatMode) { hatMode = 'fly'; hat = chef.hat; chef.head.updateWorldMatrix(true, true); scene.attach(hat); hv.set(1.5, 13, 1.5); snd.tone(300, 900, 0.3, 0.2); } if (stuck > 1.0) { tofu.body.gravity = 14; } }
        G.setCam(mix3([7.6, 13.4, zc + 7.6], [5.6, 13.3, zc + 8.6], S(u)), mix3([0.3, 13.1, zc + 2.4], [0.2, 12.9, zc + 1.8], S(u)), 38, null, 0.3); } },
    { d: 2.5, in() { G.ts = 0.85; tofu.body.collide = null; tofu.placeAt(0, 40, edge + 2.4, Math.PI); G.freeze = true; F.visible = false; tofu.jelly.mesh.visible = false; if (!hat) { hat = chef.hat; } hat.visible = false; chef.pose = 'surrender'; chef.arms.forEach((a) => (a.knife.visible = false)); knife = makeKnife(); knife.position.set(2.45, 11, edge + 3.6); scene.add(knife); kv.set(0, 0, 0); side = 0; },
      at: [[0.15, () => snd.whoosh(0.3, 0.8)]],
      up(t, u, dt) { const k = S((t - 0.35) / 1.3); chef.body.rotation.x = -1.25 * k * k; chef.body.position.set(0, -7 * k * k, -4 * k); if (t > 1.45 && !side) { side = 1; snd.thunk(); G.shake(0.55); } if (knife && !kv.x) { kv.y -= 20 * dt * 0.85; knife.position.y += kv.y * dt * 0.85; const y = Math.max(7.1, knife.position.y); knife.rotation.set(0.12, -0.45, Math.PI + Math.max(0, y - 7.1) * 1.4); if (knife.position.y <= 7.1) { knife.position.y = 7.1; kv.x = 1; kv.z = 1; snd.thunk(); snd.shing(0.6); G.shake(0.5); G.P.sparks(2.45, 0.05, edge + 3.6, 26, 6); } } else if (kv.z > 0) { kv.z = Math.max(0, kv.z - dt * 0.9); knife.rotation.z = Math.PI + Math.sin(t * 46) * 0.06 * kv.z; }
        G.setCam(mix3([-4.6, 1.5, edge + 9.5], [-3.6, 1.7, edge + 8.8], u), mix3([0.8, 5.6, edge], [0.6, 3.4, edge], S(u)), 50, null, 0.18); } },
    { d: 4.6, in() { G.kitchen.light('final'); G.ts = 1; G.freeze = false; F.visible = true; tofu.jelly.mesh.visible = true; tofu.body.gravity = 20; tofu.placeAt(0, 0, edge + 2.4, Math.PI); F.joy = 1; F.fear = 0; F.mood = 'calm'; snd.slow(false); snd.level = 0; snd.win(); chef.flinch = 0.2; chef.lids = 0.1; chef.cross = 0; chef.body.rotation.x = 0; chef.look.set(0, -0.25, 0);
        scene.attach(hat); hat.visible = true; const s = Math.cbrt(tofu.ratio) * 0.2; hat.scale.setScalar(s); hat.position.set(0.3, 5.2, edge + 2.4); hat.rotation.set(0.5, 0, 0.9); hv.set(0, 0, 0); hatMode = 'drop'; },
      at: [[1.7, () => tofu.jump()], [2.5, () => tofu.jump()], [3.4, () => tofu.jump()]],
      up(t, u, dt) { chef.body.position.set(0, L(-13.4, -11.9, S((t - 1.2) / 1.6)) + Math.sin(t * 2) * 0.12, 0); if (Math.random() < 0.4 && t < 9) { G.P.rings.emit(V((Math.random() - 0.5) * 9, 6.5, edge + 2.2 - Math.random() * 3.6), V(0, -1, 0), 0.13 + Math.random() * 0.12, 6, { g: 3.2, drag: 0.6 }); }
        const s = surfacePoint(tofu.body, [0, 1, 0]), hs = hat.scale.x;
        if (hatMode === 'drop') { hv.y -= 12 * dt; hat.position.y += hv.y * dt; hat.position.x += (s.p[0] - hat.position.x) * dt * 5; hat.rotation.x *= 1 - dt * 4; hat.rotation.z *= 1 - dt * 4; if (hat.position.y <= s.p[1]) { hatMode = 'on'; tofu.body.poke(s.p[0], s.p[1], s.p[2], 0, -4.5, 0, 0.8); snd.land(0.8); } }
        else if (hatMode === 'on') { const n = V(...s.n); hat.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.16))), Math.min(1, dt * 18)); hat.position.set(...s.p).addScaledVector(n, -0.12 * hs); }
        if (tofu.wasGround && t > 4.6 && Math.random() < dt * 0.7) tofu.jump();
        const a = 0.42 - t * 0.07, r = L(4.6, 3.7, S(t / 4)); G.setCam(V(Math.sin(a) * r - 0.5, L(1.0, 0.95, u), edge + 2.4 + Math.cos(a) * r), V(L(-0.35, -1.15, S((t - 3.4) / 1.6)), L(1.5, 0.95, S(t / 2)), edge + 2.4), 40, r, 0.35); } },
  ];
  const last = shots[3], c = new Cine(G, shots, () => { onDone(); c.hold = (t, dt) => last.up(4.6 + t, 1, dt); });
  c.abort = () => { G.freeze = G.freezeRun = false; if (hat) { chef.head.add(hat); hat.visible = true; hat.position.set(0, 1.35, -0.25); hat.rotation.set(-0.1, 0, 0); hat.scale.setScalar(1.03); } if (knife) scene.remove(knife); chef.arms.forEach((a) => (a.knife.visible = true)); chef.body.rotation.x = 0; chef.body.position.set(0, 0, 0); chef.flinch = 0; chef.cross = 0; chef.gaze = null; chef.lids = 0.36; chef.glow = 1; chef.look.set(0, -0.15, 0); G.post.p.speed = 0; snd.slow(false); };
  return c;
}
