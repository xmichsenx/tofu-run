import * as THREE from 'three';
import { smin, smax, sph, ell, cap, rbox, sdfGeometry } from './sdf.js';
import { cloth } from './textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };

function knifeGeometry() {
  // gyuto: długie ostrze ze szlifem; oś +Y wzdłuż ostrza, tnąca krawędź w stronę +X
  const L = 7.6, rows = 40, cols = 7, pos = [], idx = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, y = t * L, back = -0.55 + 0.5 * Math.pow(t, 3.2), edge = 1.05 * Math.pow(1 - Math.pow(t, 2.6), 0.62) - 0.05;
    for (const s of [1, -1]) for (let j = 0; j < cols; j++) {
      const u = j / (cols - 1), x = back + (Math.max(edge, back) - back) * u, th = 0.085 * (1 - t * 0.55) * (u < 0.62 ? 1 : 1 - (u - 0.62) / 0.38);
      pos.push(x, y, s * th);
    }
  }
  const w = cols * 2;
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols - 1; j++) {
    const a = i * w + j, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, d, a, d, c);
    const e = a + cols, f = e + 1, g = e + w, h = g + 1; idx.push(e, h, f, e, g, h);
  }
  for (let i = 0; i < rows; i++) { const a = i * w, b = a + cols, c = a + w, d = b + w; idx.push(a, c, d, a, d, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const n = g.toNonIndexed(); n.computeVertexNormals(); return n;
}

export function makeKnife() {
  const k = new THREE.Group();
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xe4eaf0, metalness: 0.88, roughness: 0.26, envMapIntensity: 2.2, side: THREE.DoubleSide });
  steel.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vK;')
      .replace('#include <roughnessmap_fragment>', `float wv=sin(vK.y*3.1+sin(vK.y*7.)*.6)*.07+sin(vK.y*11.)*.025;float ham=smoothstep(.02,.1,vK.x-.38+wv);
       float roughnessFactor=mix(.22,.4,ham);diffuseColor.rgb*=mix(.62,1.05,ham);`);
  };
  const blade = new THREE.Mesh(knifeGeometry(), steel); blade.castShadow = true;
  const wood = new THREE.MeshStandardMaterial({ color: 0x2a1410, roughness: 0.42 }), brass = new THREE.MeshStandardMaterial({ color: 0xc79a4b, metalness: 1, roughness: 0.28 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 3.4, 8), wood); handle.position.y = -1.95; handle.scale.z = 0.8; handle.castShadow = true;
  const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.5, 8), brass); bol.position.y = -0.2; bol.scale.z = 0.8;
  k.add(blade, handle, bol); k.blade = blade; return k;
}

function headGeometry() {
  // środek głowy w (0,0,0), twarz +Z, promień ok. 2.2
  const f = (X, y, z) => {
    const x = Math.abs(X);
    let d = ell(x, y, z, 0, 0.75, -0.25, 1.95, 2.05, 2.15);
    d = smin(d, ell(x, y, z, 0, -0.95, 0.35, 1.42, 1.35, 1.5), 0.9);           // żuchwa
    d = smin(d, ell(x, y, z, 0, -2.0, 1.25, 0.62, 0.42, 0.5), 0.7);            // broda
    d = smin(d, ell(x, y, z, 1.05, -0.32, 1.12, 0.62, 0.5, 0.55), 0.55);       // kości policzkowe
    d = smin(d, cap(x, y, z, 0.25, 0.52, 1.82, 1.25, 0.72, 1.32, 0.3, 0.2), 0.38); // łuk brwiowy
    d = smax(d, -ell(x, y, z, 0.76, 0.14, 2.05, 0.5, 0.3, 0.42), 0.32);        // oczodoły
    d = smin(d, cap(x, y, z, 0, 0.35, 1.85, 0, -0.55, 2.32, 0.2, 0.3), 0.3);   // nos
    d = smin(d, sph(x, y, z, 0.3, -0.62, 2.08, 0.2), 0.2);
    d = smax(d, -sph(x, y, z, 0.17, -0.82, 2.3, 0.08), 0.08);
    d = smin(d, ell(x, y, z, 0, -1.3, 1.72, 0.55, 0.13, 0.2), 0.16);           // usta
    d = smin(d, ell(x, y, z, 0, -1.52, 1.68, 0.46, 0.14, 0.2), 0.14);
    d = smax(d, -cap(x, y, z, 0, -1.41, 1.95, 0.6, -1.47, 1.72, 0.035), 0.07);
    let e = ell(x, y, z, 1.98, 0.05, -0.2, 0.24, 0.62, 0.42); e = smax(e, -ell(x, y, z, 2.2, 0.08, -0.08, 0.18, 0.4, 0.26), 0.12); d = smin(d, e, 0.16); // uszy
    d = smin(d, cap(x, y, z, 0, -1.6, -0.55, 0, -4.6, -0.9, 1.05, 1.35), 0.5);  // szyja
    d = smin(d, cap(x, y, z, 0.75, -1.6, -0.1, 0.25, -3.9, 0.35, 0.22, 0.26), 0.35);
    return d;
  };
  const skin = new THREE.Color(0xc98a62), dark = new THREE.Color(0x5e3322), red = new THREE.Color(0xa04c3c), hair = new THREE.Color(0x2a1a14);
  return sdfGeometry(f, [-2.5, -4.4, -2.7], [2.5, 3, 2.8], 0.085, (x, y, z, c) => {
    const ax = Math.abs(x); c.copy(skin);
    c.lerp(dark, 0.75 * Math.exp(-((ax - 0.76) ** 2 / 0.22 + (y - 0.14) ** 2 / 0.09)) * (z > 1 ? 1 : 0));
    c.lerp(red, 0.4 * Math.exp(-((ax - 1.0) ** 2 / 0.25 + (y + 0.4) ** 2 / 0.2)) * (z > 0.6 ? 1 : 0) + 0.5 * Math.exp(-(ax ** 2 / 0.12 + (y + 0.6) ** 2 / 0.1)) * (z > 1.8 ? 1 : 0));
    if (z > 1.4 && Math.abs(y + 1.42) < 0.24 && ax < 0.56) c.lerp(red, 0.7);
    if (y > -1.6 && y < 1.6 && z < 0.35 - (y > 0.2 ? 0 : 0.3) && !(ax > 1.8 && z > -0.75)) c.lerp(hair, 0.92); // podgolone boki
    // cień zarostu
    if (y < -1.05 && z > 0) c.lerp(dark, 0.32);
  });
}

function moustache() {
  const f = (X, y, z) => {
    const x = Math.abs(X);
    let d = cap(x, y, z, 0.08, -1.02, 2.12, 0.8, -1.28, 1.86, 0.17, 0.17); d = smin(d, cap(x, y, z, 0.8, -1.28, 1.86, 1.42, -1.62, 1.42, 0.16, 0.05), 0.15);
    d = smin(d, cap(x, y, z, 1.42, -1.62, 1.42, 1.75, -1.3, 1.25, 0.06, 0.02), 0.06);
    let b = cap(x, y, z, 0, -1.85, 1.72, 0, -2.75, 1.85, 0.27, 0.04); d = smin(d, b, 0.05);
    d = Math.min(d, smin(cap(x, y, z, 0.32, 0.5, 2.16, 1.0, 0.86, 1.85, 0.15, 0.15), cap(x, y, z, 1.0, 0.86, 1.85, 1.6, 0.72, 1.3, 0.13, 0.04), 0.1)); // brwi
    return d + 0.022 * Math.sin(x * 26 + y * 34) * Math.sin(y * 9 + x * 14);
  };
  return sdfGeometry(f, [-2, -3, 0.9], [2, 1.2, 2.6], 0.048);
}

function torsoGeometry() {
  const f = (X, y, z) => {
    const x = Math.abs(X);
    let d = ell(x, y, z, 0, 4.2, 0, 4.0, 4.6, 2.75);
    d = smin(d, ell(x, y, z, 0, -0.5, 0.35, 3.7, 4.5, 3.0), 1.6);
    d = smin(d, cap(x, y, z, 0.6, 8.0, -0.2, 3.9, 6.9, 0, 1.15, 1.45), 1.2);
    d = smax(d, -(y + 3.4), 0.3);
    // fałdy materiału
    const fo = Math.sin(y * 1.35 + x * 1.1 + Math.sin(X * 1.7) * 0.8) * 0.07 * ease((6 - y) / 6) + Math.sin(X * 2.1 + y * 0.45) * 0.05 + Math.sin(x * 3 - y * 2.2) * 0.04 * ease(1 - Math.abs(y - 5.6) / 2);
    d += fo;
    // zakładka dwurzędówki
    const lap = 1.25 + 0.1 * (y - 3) * 0.6; if (z > 0) { const e = X - lap; d -= 0.075 * ease((-e) / 0.12) * ease((e + 5) / 0.5); }
    // stójka
    const cr = Math.hypot(x, (z + 0.35) * 1.05); let col = Math.max(Math.abs(cr - 1.62 + (y - 8.6) * 0.12) - 0.13, Math.abs(y - 8.75) - 0.75); if (z > 0.5) col = smax(col, 0.22 - x - (y - 8) * 0.12, 0.1);
    return smin(d, col, 0.18);
  };
  return sdfGeometry(f, [-5.8, -3.6, -3.6], [5.8, 9.8, 3.8], 0.16);
}

const upperArm = () => sdfGeometry((x, y, z) => cap(x, y, z, 0, 0, 0, 0, -5, 0, 1.42, 1.08) + Math.sin(y * 3.1 + x * 1.2) * 0.07 + Math.sin(y * 5 + z * 2) * 0.03, [-1.8, -6.5, -1.8], [1.8, 1.8, 1.8], 0.15);
const foreArm = () => sdfGeometry((x, y, z) => { let d = cap(x, y, z, 0, 0, 0, 0, -2.5, 0, 1.12, 1.0) + Math.sin(y * 3.6 + x) * 0.06; const r = Math.hypot(x, z); const c = Math.max(Math.abs(r - 1.05) - 0.14, Math.abs(y + 2.6) - 0.42) - 0.06; return smin(d, c, 0.12); }, [-1.6, -3.6, -1.6], [1.6, 1.5, 1.6], 0.12);
const bareArm = (sk) => sdfGeometry((x, y, z) => smin(cap(x, y, z, 0, -2, 0, 0, -4.7, 0, 0.82, 0.55), ell(x, y, z, 0.12, -2.6, 0.1, 0.85, 1.4, 0.8), 0.4), [-1.2, -5.4, -1.2], [1.2, -1, 1.2], 0.1, sk);
function fist(sk) { // dłoń zaciśnięta na rękojeści (rękojeść wzdłuż Y)
  return sdfGeometry((x, y, z) => {
    let d = rbox(x, y, z, 0.35, 0, -0.55, 0.62, 0.95, 0.42, 0.34);
    d = smin(d, cap(x, y, z, 0.9, 0, -0.6, 1.7, 0, -0.75, 0.6, 0.56), 0.5);
    for (let i = 0; i < 4; i++) {
      const Y = 0.72 - i * 0.47, r = 0.255 - (i === 3 ? 0.035 : 0);
      let g = cap(x, y, z, -0.02, Y, -0.85, -0.68, Y, -0.42, r, r); g = smin(g, cap(x, y, z, -0.68, Y, -0.42, -0.62, Y, 0.38, r, r * 0.95), 0.1); g = smin(g, cap(x, y, z, -0.62, Y, 0.38, 0.02, Y, 0.62, r * 0.95, r * 0.85), 0.1);
      d = smin(d, g, 0.09);
    }
    let t = cap(x, y, z, 0.72, 0.55, -0.25, 0.55, 0.92, 0.42, 0.3, 0.27); t = smin(t, cap(x, y, z, 0.55, 0.92, 0.42, -0.1, 0.98, 0.72, 0.27, 0.22), 0.1);
    return smin(d, t, 0.14);
  }, [-1.2, -1.5, -1.5], [2.5, 1.6, 1.2], 0.07, sk);
}

// rogi i kły na czas „Domain Expansion”
const horns = () => sdfGeometry((X, y, z) => {
  const x = Math.abs(X); let d = cap(x, y, z, 1.45, 0.95, 0.25, 2.75, 1.45, 0.5, 0.56, 0.47); d = smin(d, cap(x, y, z, 2.75, 1.45, 0.5, 3.6, 2.9, 0.7, 0.47, 0.32), 0.3); d = smin(d, cap(x, y, z, 3.6, 2.9, 0.7, 3.35, 5.0, 1.3, 0.32, 0.03), 0.25);
  return d + 0.035 * Math.sin((x * 0.6 + y) * 9);
}, [-4.3, 0.2, -0.6], [4.3, 5.3, 1.7], 0.09);

export function toque() {
  const g = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ color: 0xf6f2ea, roughness: 0.85, sheen: 0.4, side: THREE.DoubleSide });
  const seg = 144, prof = [[2.05, 0], [2.1, 0.08], [2.1, 1.7], [2.04, 1.8], [2.25, 2.1], [2.75, 2.8], [2.95, 3.6], [2.75, 4.4], [2.1, 4.95], [1.2, 5.15], [0, 5.12]];
  const curve = new THREE.CatmullRomCurve3(prof.map((p) => V(p[0], p[1], 0)), false, 'centripetal'), rows = 46, pos = [], idx = [];
  for (let j = 0; j <= rows; j++) {
    const p = curve.getPoint(j / rows), k = ease((p.y - 1.75) / 0.7);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * 6.28318, pl = k * (0.13 * Math.abs(Math.sin(a * 13)) + 0.13 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 5 + p.y)) * Math.min(1, p.x), r = Math.max(0, p.x + pl);
      pos.push(Math.cos(a) * r + k * 0.25 * (p.y - 1.7) * 0.3, p.y + k * 0.16 * Math.sin(a * 2 + 0.7) * p.x * 0.5, Math.sin(a) * r);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setIndex(idx); G.computeVertexNormals();
  const h = new THREE.Mesh(G, m); h.castShadow = true; g.add(h); return g;
}

export class Chef {
  constructor() {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const T = cloth();
    for (const t of Object.values(T)) t.repeat.set(1.2, 1.2);
    const jacket = new THREE.MeshPhysicalMaterial({ color: 0xdcd6ca, roughness: 0.82, normalMap: T.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), sheen: 0.35, sheenColor: new THREE.Color(0xfff0dd) });
    const skinM = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.52, clearcoat: 0.12, clearcoatRoughness: 0.5, sheen: 0.4, sheenColor: new THREE.Color(0xff8a60) });
    const armSkin = (x, y, z, c) => { c.set(0xc98a62); const a = 0.5 + 0.5 * Math.sin(x * 4 + y * 3); c.multiplyScalar(0.93 + 0.08 * a); };
    const add = (p, g, m) => { const e = new THREE.Mesh(g, m); e.castShadow = e.receiveShadow = true; p.add(e); return e; };
    this.torso = new THREE.Group(); this.body.add(this.torso); add(this.torso, torsoGeometry(), jacket);
    // guziki, chusta, fartuch
    const btn = new THREE.MeshPhysicalMaterial({ color: 0x191512, roughness: 0.25, clearcoat: 1 });
    for (let r = 0; r < 4; r++) for (const s of [-1, 1]) { const y = 6.2 - r * 1.75, x = s * (0.95 + r * 0.02); const b = add(this.torso, new THREE.SphereGeometry(0.2, 16, 10), btn); b.position.set(x, y, 2.62 + 0.42 * Math.sin((r / 3) * 1.3) + (r === 0 ? -0.25 : 0)); b.scale.z = 0.5; }
    const red = new THREE.MeshPhysicalMaterial({ color: 0x9e1a17, roughness: 0.7, sheen: 1, sheenColor: new THREE.Color(0xff5540) });
    const sc = add(this.torso, sdfGeometry((x, y, z) => {
      const r = Math.hypot(x, z + 0.3) - 1.72 - Math.sin(Math.atan2(z, x) * 5 + y * 3) * 0.05; let d = Math.hypot(r, (y - 9.25 + z * 0.16) * 0.8) - 0.36;
      d = smin(d, ell(x, y, z, 0, 8.85, 1.72, 0.42, 0.36, 0.34), 0.14); d = smin(d, cap(x, y, z, 0.1, 8.7, 1.85, 0.75, 7.35, 2.45, 0.22, 0.4) + 0.05 * Math.sin(x * 9), 0.12); d = smin(d, cap(x, y, z, -0.1, 8.7, 1.85, -0.55, 7.6, 2.45, 0.2, 0.36), 0.12); return d;
    }, [-2.6, 6.8, -2.6], [2.6, 10, 3.1], 0.1), red);
    this.head = new THREE.Group(); this.head.position.set(0, 12.6, 0.35); this.torso.add(this.head);
    add(this.head, headGeometry(), skinM);
    add(this.head, moustache(), new THREE.MeshStandardMaterial({ color: 0x17100d, roughness: 0.6 }));
    this.hat = toque(); this.hat.position.set(0, 1.35, -0.25); this.hat.rotation.x = -0.1; this.hat.scale.setScalar(1.03); this.head.add(this.hat);
    // oczy
    this.iris = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.09, 0.04) }); this.iris.toneMapped = false;
    const white = new THREE.MeshPhysicalMaterial({ color: 0xd8cfc4, roughness: 0.2, clearcoat: 1 }), blk = new THREE.MeshBasicMaterial({ color: 0x050101 });
    const lid = new THREE.MeshPhysicalMaterial({ color: 0x8a5539, roughness: 0.6 });
    this.eyes = [-1, 1].map((s) => {
      const g = new THREE.Group(); g.position.set(s * 0.76, 0.14, 1.42); this.head.add(g);
      const ball = new THREE.Group(); g.add(ball); ball.add(new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 18), white));
      const i = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), this.iris); i.position.z = 0.385; const ir = new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 12, 0, 6.3, 0, 0.44), this.iris); ir.rotation.x = Math.PI / 2; ir.scale.setScalar(1.012);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 8, 0, 6.3, 0, 0.17), blk); pu.rotation.x = Math.PI / 2; pu.scale.setScalar(1.024); ball.add(ir, pu);
      const up = new THREE.Mesh(new THREE.SphereGeometry(0.44, 24, 14, 0, 6.3, 0, Math.PI / 2), lid), lo = new THREE.Mesh(new THREE.SphereGeometry(0.44, 24, 14, 0, 6.3, 0, Math.PI / 2), lid); g.add(up, lo); g.up_ = up; g.lo_ = lo; g.ball = ball; g.s = s; return g;
    });
    this.lids = 0.42; this.glow = 1; this.look = V(0, -0.15, 0);
    // ręce
    const ua = upperArm(), fa = foreArm(), ba = bareArm(armSkin), fi = fist(armSkin);
    const fiL = fi.clone(); { const p = fiL.attributes.position, n = fiL.attributes.normal; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); } const id = [...fiL.index.array]; for (let i = 0; i < id.length; i += 3) [id[i], id[i + 1]] = [id[i + 1], id[i]]; fiL.setIndex(id); }
    this.arms = [-1, 1].map((s) => {
      const A = new THREE.Group(), F = new THREE.Group(), H = new THREE.Group(); this.torso.add(A, F, H);
      add(A, ua, jacket); add(F, fa, jacket); add(F, ba, skinM); add(H, s > 0 ? fi : fiL, skinM);
      const k = makeKnife(); k.position.y = 1.9; if (s > 0) k.rotation.y = Math.PI; H.add(k); // ostrze zawsze po przeciwnej stronie nadgarstka
      return { s, A, F, H, knife: k, shoulder: V(s * 4.1, 6.9, 0.1), pos: V(s * 5.2, 3.2, 5.0), quat: new THREE.Quaternion(), t: 9, from: V(), to: V(), ang: 0, dir: 1 };
    });
    // postać demona: rogi, kły i druga para oczu; kolory przechodzą płynnie z k = 0..1
    const horn = new THREE.MeshPhysicalMaterial({ color: 0x1a0907, roughness: 0.38, clearcoat: 0.6, emissive: 0x5a0a02, emissiveIntensity: 0.5 }), bone = new THREE.MeshPhysicalMaterial({ color: 0xf1e2c4, roughness: 0.3, clearcoat: 0.6 });
    this.horns = new THREE.Group(); add(this.horns, horns(), horn); this.fangs = new THREE.Group(); this.eyes2 = new THREE.Group(); this.head.add(this.horns, this.fangs, this.eyes2);
    for (const s of [-1, 1]) {
      const f = add(this.fangs, new THREE.ConeGeometry(0.1, 0.62, 10), bone); f.position.set(s * 0.36, -1.66, 2.02); f.rotation.set(Math.PI - 0.12, 0, s * 0.1);
      const e = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), this.iris); e.position.set(s * 1.12, -0.42, 1.6); e.scale.set(0.24, 0.055, 0.08); e.rotation.set(0, s * 0.6, s * 0.35); this.eyes2.add(e);
    }
    this._dem = [[jacket.color, 0x2a1114], [skinM.color, 0xc8402c], [lid.color, 0x3a0d08], [white.color, 0x0a0202], [this.hat.children[0].material.color, 0x3a0d0f], [red.color, 0xff2a12]].map(([c, d]) => ({ c, a: c.clone(), b: new THREE.Color(d) }));
    this.setDemon(0);
    this.next = 0; this.pose = 'ready'; this.time = 0; this.flinch = 0; this.breath = 1;
    this.eyeGlow = [];
    this.update(0.001);
  }

  setDemon(k) {
    this.demon = k; for (const e of this._dem) e.c.copy(e.a).lerp(e.b, k);
    this.horns.visible = this.fangs.visible = this.eyes2.visible = k > 0.01; this.horns.scale.setScalar(0.45 + 0.75 * ease(k)); this.fangs.scale.y = this.eyes2.scale.y = Math.max(0.01, k); this.fangs.position.y = -1.36 * (1 - this.fangs.scale.y); this.eyes2.position.y = -0.42 * (1 - this.eyes2.scale.y);
  }

  // zamach wzdłuż linii cięcia
  strike(ang, dur = 0.42) {
    const a = this.arms[(this.next ^= 1)]; a.t = 0; a.dur = dur; a.ang = ang;
    a.dir = Math.cos(ang) * a.s > 0 ? -1 : 1; if (Math.abs(Math.cos(ang)) < 0.25) a.dir = Math.sin(ang) > 0 ? -1 : 1;
    return a;
  }

  _rest(a, o) {
    const t = this.time, s = a.s, w = Math.sin(t * 1.4 + s) * 0.18;
    o.e.set(s * 0.95, -0.35, -0.3); // kierunek nadgarstka
    if (this.pose === 'raise' && s < 0) { o.p.set(-5.6, 0.6 + w, 4.0); o.d.set(0.7, -0.35, 0.9); o.e.set(-0.4, 0.9, -0.4); }
    else if (this.pose === 'raise') { o.p.set(4.9, 14.2 + w, 3.4); o.d.set(-0.45, 1, 0.1); }
    else if (this.pose === 'cross') { o.p.set(s * 1.5, 5.0 + w, 5.2 + s * 0.45); o.d.set(-s * 0.85, 1, 0.12); }
    else if (this.pose === 'sign') { o.p.set(s * 2.3, 6.2 + w * 0.4, 5.4 + s * 0.45); o.d.set(-s * 1.25, 1, 0.1); }
    else if (this.pose === 'both') { o.p.set(s * 5.4, 13.6 + w, 3.0); o.d.set(-s * 0.4, 1, 0.2); }
    else if (this.pose === 'down') { o.p.set(s * 5.4, 1.6 + w, 4.2); o.d.set(-s * 0.7, -0.35, 0.9); o.e.set(s * 0.4, 0.9, -0.4); }
    else if (this.pose === 'surrender') { o.p.set(s * 6.2, 13.2 + Math.sin(t * 9 + s) * 0.35, 2.0); o.d.set(s * 0.2, 1, 0); }
    else { o.p.set(s * 5.6, 4.2 + w, 5.0); o.d.set(-s * 0.42, 1, 0.3); }
  }

  update(dt) {
    this.time += dt; const t = this.time, o = (this._o ??= { p: V(), d: V(), e: V() });
    this.torso.scale.set(1 + 0.006 * Math.sin(t * 1.4), 1 + 0.004 * Math.sin(t * 1.4), 1 + 0.012 * Math.sin(t * 1.4) * this.breath);
    let twist = 0, lean = 0;
    for (const a of this.arms) {
      this._rest(a, o); a.t += dt;
      const P = o.p.clone(), D = o.d.clone().normalize(), E = o.e.clone().normalize();
      let sp = 7;
      if (a.t < a.dur + 0.25) {
        const u = a.t / a.dur, L = V(Math.cos(a.ang), Math.sin(a.ang), 0).multiplyScalar(a.dir), C = V(a.s * 1.4, 6.6, 6.4);
        const k = u < 0.42 ? -1 : -1 + 2 * ease((u - 0.42) / 0.3), reach = 4.6;
        P.copy(C).addScaledVector(L, k * reach); P.z -= u < 0.42 ? 3.5 : 0; P.z += (1 - k * k) * 2.2;
        const swing = V(L.x * (0.4 + k * 0.7), L.y * (0.4 + k * 0.7) + 0.25, 0.9 - 0.3 * Math.abs(k)); D.copy(swing).normalize(); E.copy(L).multiplyScalar(-1).add(V(0, -0.25, -0.55)); sp = u < 0.42 ? 14 : 34;
        twist += k * L.x * 0.16; lean += (u > 0.42 ? 0.07 : -0.04) * Math.min(1, (a.dur + 0.25 - a.t) * 5);
      }
      const f = 1 - Math.exp(-dt * sp);
      a.pos.lerp(P, f);
      const y = D, x = E.multiplyScalar(a.s).addScaledVector(y, -E.dot(y)).normalize(), z = V().crossVectors(x, y);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); a.quat.slerp(q, f);
      // IK dwukostne
      const la = 5, lb = 5.1, wrist = a.pos.clone().add(V(a.s * 1.25, 0, -0.6).applyQuaternion(a.quat).multiplyScalar(0.8)), S = a.shoulder, d = wrist.clone().sub(S); let l = d.length(); if (l > la + lb - 0.05) { l = la + lb - 0.05; }
      d.normalize(); const ca = (la * la + l * l - lb * lb) / (2 * la * l), h = la * Math.sqrt(Math.max(0, 1 - ca * ca)), pole = V(a.s * 1.0, -1.1, -0.25); pole.addScaledVector(d, -pole.dot(d)).normalize();
      const el = S.clone().addScaledVector(d, la * ca).addScaledVector(pole, h), end = S.clone().addScaledVector(d, l);
      const aim = (g, from, to) => { g.position.copy(from); g.quaternion.setFromUnitVectors(V(0, -1, 0), to.clone().sub(from).normalize()); };
      aim(a.A, S, el); aim(a.F, el, end); a.H.position.copy(end).sub(V(a.s * 1.25, 0, -0.6).applyQuaternion(a.quat).multiplyScalar(0.8)); a.H.quaternion.copy(a.quat);
    }
    this.tw = (this.tw ?? 0) + (twist - (this.tw ?? 0)) * Math.min(1, dt * 14); this.ln = (this.ln ?? 0) + (lean - (this.ln ?? 0)) * Math.min(1, dt * 10);
    this.torso.rotation.set(this.ln - this.flinch * 0.12, this.tw, Math.sin(t * 0.7) * 0.012);
    this.head.rotation.set(this.look.y * -1 + this.flinch * -0.1, this.look.x - this.tw * 0.6, Math.sin(t * 0.9) * 0.02 + (this.tilt ?? 0));
    for (const e of this.eyes) {
      e.up_.rotation.x = -0.55 + this.lids * 0.87; e.up_.rotation.z = e.s * 0.24 * (1 - this.flinch); e.lo_.rotation.x = Math.PI + 0.3 + this.flinch * 0.3;
      e.ball.rotation.set((this.gaze?.y ?? 0.15), (this.gaze?.x ?? 0) - e.s * (this.cross ?? 0), 0);
    }
    const gl = this.glow * (1 + 1.2 * this.demon); this.iris.color.setRGB(0.5 + 5 * gl, 0.03 + 0.35 * gl, 0.02 + 0.16 * gl);
  }
}
