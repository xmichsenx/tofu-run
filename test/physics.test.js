import assert from 'node:assert/strict';
import { roundedBox, boxPlanes, sliceMesh, meshVolume, cylinderMesh } from '../src/physics/slicer.js';
import { SoftBody } from '../src/physics/softbody.js';

const box = roundedBox(0.5, 0.5, 0.5, 0.05), V0 = meshVolume(box);
assert(V0 > 0.98 && V0 < 1, 'objętość kostki ' + V0);

// 1. cięcie zachowuje objętość – także wielokrotne, pod losowymi kątami
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (let t = 0; t < 60; t++) {
  let m = box, v = V0;
  for (let c = 0; c < 6; c++) {
    const n = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5];
    let cx = [0, 0, 0]; for (let i = 0; i < m.pos.length; i++) cx[i % 3] += m.pos[i] / (m.pos.length / 3);
    const s = sliceMesh(m, n, n[0] * cx[0] + n[1] * cx[1] + n[2] * cx[2]);
    assert(Math.abs(s.va + s.vb - v) < 2e-3 * v + 1e-6, `utrata objętości t${t} c${c}: ${s.va + s.vb} vs ${v}`);
    [m, v] = s.va > s.vb ? [s.a, s.va] : [s.b, s.vb];
  }
}
assert(meshVolume(cylinderMesh(0.3, 0.2, 2).mesh) > 0.35);

// 2. galaretka: spada, faluje, uspokaja się na desce z zachowaną objętością
const b = new SoftBody(box, boxPlanes(0.5, 0.5, 0.5));
b.place(0, 2, 0);
let minH = 9, log = [];
const P = new Float32Array(box.pos.length), N = new Float32Array(box.pos.length);
const height = () => { b.skin(P, N); let lo = 9, hi = -9; for (let i = 1; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); } return hi - lo; };
for (let f = 0; f < 240; f++) { b.step(1 / 60); const h = height(); minH = Math.min(minH, h); if (f % 6 === 0) log.push(h.toFixed(2)); }
console.log('wysokość:', log.join(' '));
console.log('min', minH.toFixed(3), 'com', b.com.map((e) => e.toFixed(3)), 'sleep', b.sleep);
assert(minH < 0.93 && minH > 0.35, 'brak widocznego ugięcia');
assert(Math.abs(b.com[1] - 0.5) < 0.05 && Math.abs(b.com[0]) < 0.1, 'nie leży na desce');
b.skin(P, N); const vol = meshVolume({ pos: P, idx: box.idx }); console.log('objętość po upadku', vol.toFixed(3)); assert(Math.abs(vol - V0) < 0.06);
for (let i = 0; i < N.length; i += 3) assert(Math.abs(Math.hypot(N[i], N[i + 1], N[i + 2]) - 1) < 1e-3);

// 3. cięcie w ruchu: kawałki dziedziczą kształt bez przeskoku
b.sleep = false; b.addVelocity(3, 4, 0); for (let i = 0; i < 6; i++) b.step(1 / 60);
const r = b.planeToRest([0.6, 0.8, 0], 0.6 * b.com[0] + 0.8 * b.com[1]);
const s = sliceMesh(box, r.N, r.D);
const A = new SoftBody(s.a, [...b.planes, s.pa], { cell: 0.33, maxCells: 3 }), B = new SoftBody(s.b, [...b.planes, s.pb], { cell: 0.33, maxCells: 3 });
A.inherit(b); B.inherit(b);
assert(Math.abs(s.va / V0 - 0.5) < 0.06, 'cięcie przez środek ' + s.va / V0);
let t0 = performance.now();
for (let i = 0; i < 300; i++) { A.step(1 / 60); B.step(1 / 60); }
console.log('kawałki', A.com.map((e) => e.toFixed(2)), B.com.map((e) => e.toFixed(2)), A.sleep, B.sleep, ((performance.now() - t0) / 300).toFixed(2) + 'ms/klatkę');
for (const q of [A, B]) assert(q.com.every(Number.isFinite) && q.com[1] > 0.05 && q.com[1] < 1);
b.place(0, .5, 0); t0 = performance.now(); for (let i = 0; i < 200; i++) { b.sleep = false; b.step(1 / 60); } console.log('główne ciało', ((performance.now() - t0) / 200).toFixed(2) + 'ms/klatkę');
console.log('OK');
