import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { woodBoard, stone, tiles, darkWood, radial, smoke, textTexture, pnoise } from './textures.js';
import { smin, smax, ell, cap, sph, sdfGeometry } from './sdf.js';
import { lightRig } from '../game/jelly.js';
import { makeKnife } from './chef.js';

export const BOARD = { half: 3.2, lowY: -0.9, start: 9 };
const V2 = (x, y) => new THREE.Vector2(x, y), COL = (...c) => new THREE.Color(...c);
let S = 99; const rnd = () => ((S = (S * 16807) % 2147483647) / 2147483647), rr = (a, b) => a + (b - a) * rnd();

// Profil (x,y) wyciągnięty wzdłuż Z; końce przesuwane co klatkę, UV zakotwiczone w świecie.
class Extrusion {
  constructor(profile, mat, su, sv, smooth = true) {
    const n = profile.length, pos = [], nr = [], uv = [], idx = []; let len = 0; this.sv = sv;
    const P = [];
    for (let i = 0; i < n - 1; i++) { const a = profile[i], b = profile[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), nn = [(b[1] - a[1]) / d, -(b[0] - a[0]) / d]; P.push([a, nn, len], [b, nn, (len += d)]); }
    if (smooth) for (let i = 1; i < P.length - 1; i += 2) { const a = P[i][1], b = P[i + 1][1]; if (a[0] * b[0] + a[1] * b[1] > 0.6) { const m = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...m); P[i][1] = P[i + 1][1] = [m[0] / l, m[1] / l]; } }
    for (let r = 0; r < 2; r++) for (const [p, q, l] of P) { pos.push(p[0], p[1], r); nr.push(q[0], q[1], 0); uv.push(l / su, 0); }
    const w = P.length; for (let i = 0; i < w; i += 2) idx.push(i, w + i + 1, i + 1, i, w + i, w + i + 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.w = w; this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
  }
  set(z0, z1) { // z0 bliżej kamery (większe z), z1 dalej
    this.mesh.position.z = z0; const p = this.mesh.geometry.attributes.position, u = this.mesh.geometry.attributes.uv, w = this.w, base = Math.floor(z0 / this.sv);
    for (let i = 0; i < w; i++) { p.setZ(i, 0); p.setZ(w + i, z1 - z0); u.setY(i, z0 / this.sv - base); u.setY(w + i, z1 / this.sv - base); }
    p.needsUpdate = u.needsUpdate = true;
  }
}

function boardProfile() {
  const h = BOARD.half, r = 0.16, L = [[h - 0.06, -0.9], [h, -0.84]]; // od prawej do lewej, normalne w górę
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; L.push([h - r + Math.cos(a) * r, -r + Math.sin(a) * r]); }
  const gr = (c, s) => { for (let i = 0; i <= 6; i++) { const a = Math.PI * (i / 6); L.push([c + s * Math.cos(a) * 0.12, -Math.sin(a) * 0.07]); } };
  gr(h - 0.42, 1); gr(-h + 0.42, 1);
  for (let i = 5; i >= 0; i--) { const a = (i / 5) * Math.PI / 2; L.push([-h + r - Math.cos(a) * r, -r + Math.sin(a) * r]); }
  L.push([-h, -0.84], [-h + 0.06, -0.9]); return L;
}

const paint = (g, fn) => { // kolor wierzchołków
  if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, c = new Float32Array(p.count * 3), t = COL(0), f = typeof fn === 'function' ? fn : (x, y, z, o) => o.set(fn);
  for (let i = 0; i < p.count; i++) { f(p.getX(i), p.getY(i), p.getZ(i), t); c[i * 3] = t.r; c[i * 3 + 1] = t.g; c[i * 3 + 2] = t.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2)); return g;
};
const lathe = (pts, seg = 40) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map((p) => V2(...p))).getPoints(pts.length * 5), seg);
const latheH = (pts, seg = 40) => new THREE.LatheGeometry(pts.map((p) => V2(...p)), seg);
const T = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : s));
const M = (o) => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, ...o });

function protos() {
  const veg = M({ roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.35 }), matte = M({ roughness: 0.8 }), glaze = M({ roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }), glass = M({ roughness: 0.06, clearcoat: 1, envMapIntensity: 1.4 }), wood = M({ roughness: 0.6 });
  const P = {}, def = (k, ...parts) => (P[k] = parts);
  const mix = (a, b, t, o) => o.set(a).lerp(COL(b), Math.max(0, Math.min(1, t)));
  const n3 = (x, y, z, s) => pnoise(x * s + z * s * 1.7 + 50, y * s + z * s * 0.6 + 50, 256, 256, 3);

  def('daikon', [mergeGeometries([paint(T(lathe([[0, -2.1], [0.05, -1.95], [0.2, -1.5], [0.42, -0.6], [0.52, 0.5], [0.5, 1.2], [0.36, 1.48], [0, 1.52]], 32), 0, 0.5, 0, 0, 0, Math.PI / 2), (x, y, z, o) => mix(0xf1ede0, 0xb9cf86, (-x - 0.6) * 0.9 + n3(x, y, z, 5) * 0.3, o)),
    ...Array.from({ length: 9 }, (_, i) => paint(T(new THREE.CapsuleGeometry(0.06, 1.3 + rnd(), 4, 8), -2.1 - rnd() * 0.2, 0.55 + rr(-0.1, 0.3), rr(-0.4, 0.4), 0, rr(-0.6, 0.6), Math.PI / 2 + rr(-0.35, 0.2)), i % 2 ? 0x4e8a34 : 0x6fa644))]), veg]);
  const negi = []; for (let i = 0; i < 7; i++) { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(-3, 0.18, 0), new THREE.Vector3(-1, 0.18 + rr(0, 0.05), rr(-0.1, 0.1)), new THREE.Vector3(1.2, 0.2 + rr(0, 0.2), rr(-0.3, 0.3)), new THREE.Vector3(3 + rr(-0.5, 0.6), 0.2 + rr(0, 0.5), rr(-0.7, 0.7))]); negi.push(paint(T(new THREE.TubeGeometry(c, 28, 0.17, 10), 0, i > 3 ? 0.27 : 0, (i > 3 ? i - 5 : i - 1.5) * 0.33), (x, y, z, o) => mix(0xf4f3e2, 0x3f8a2e, (x + 1.6) * 0.55 + n3(x * 0.2, y, z, 9) * 0.25, o))); }
  def('negi', [mergeGeometries([...negi, paint(T(new THREE.TorusGeometry(0.62, 0.07, 8, 28), -0.6, 0.32, 0.02, 0, Math.PI / 2, 0, new THREE.Vector3(1, 0.55, 1)), 0xb02a20)]), veg]);
  def('garlic', [paint(sdfGeometry((x, y, z) => { const a = Math.atan2(z, x), r = Math.hypot(x, z); let d = ell(x, y, z, 0, 0.42, 0, 0.56, 0.44, 0.56) + 0.035 * Math.abs(Math.cos(a * 3.5)) * Math.min(1, r * 3) - 0.02; return smin(d, cap(x, y, z, 0, 0.7, 0, 0.06, 1.25, 0.03, 0.17, 0.07), 0.32); }, [-0.8, -0.1, -0.8], [0.8, 1.45, 0.8], 0.05), (x, y, z, o) => mix(0xefe6d8, 0xb58aa0, 0.35 * n3(x, y * 0.2, z, 12) + (y < 0.1 ? 0.4 : 0), o)), matte]);
  def('ginger', [paint(sdfGeometry((x, y, z) => { let d = ell(x, y, z, 0, 0.42, 0, 1.0, 0.4, 0.5); d = smin(d, ell(x, y, z, 0.95, 0.42, 0.45, 0.42, 0.36, 0.62), 0.2); d = smin(d, ell(x, y, z, -0.75, 0.4, -0.55, 0.36, 0.34, 0.6), 0.2); d = smin(d, ell(x, y, z, -0.35, 0.72, 0.35, 0.3, 0.42, 0.33), 0.18); return d + 0.018 * Math.sin(x * 17 + z * 5); }, [-1.5, -0.1, -1.4], [1.6, 1.4, 1.4], 0.065), (x, y, z, o) => mix(0xc9a06a, 0x8a5f38, n3(x * 3, y, z, 4), o)), matte]);
  def('shiitake', [paint(mergeGeometries([T(lathe([[0, 0.62], [0.3, 0.6], [0.58, 0.42], [0.66, 0.24], [0.6, 0.18], [0.45, 0.26], [0.14, 0.3]], 36)), T(new THREE.CylinderGeometry(0.13, 0.16, 0.36, 14).toNonIndexed(), 0, 0.14, 0)].map((g) => (g.index ? g.toNonIndexed() : g))), (x, y, z, o) => { const r = Math.hypot(x, z); if (y > 0.3) mix(0x5a341d, 0xc59a6c, Math.pow(Math.max(0, n3(x, y, z, 9) - 0.5) * 2, 0.7) * r * 1.2, o); else o.set(0xe5d3b3); }), matte]);
  const chili = (s) => { const c = new THREE.CatmullRomCurve3([[-0.95, 0.1, 0], [-0.3, 0.16, 0.14 * s], [0.4, 0.16, 0], [1.05, 0.08, -0.35 * s]].map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, 30, 0.17, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 13) / 30, q = c.getPoint(t), k = Math.min(1, 0.45 + t * 2.4) * Math.pow(1 - t, 0.55) + 0.03; p.setXYZ(i, q.x + (p.getX(i) - q.x) * k, q.y + (p.getY(i) - q.y) * k, q.z + (p.getZ(i) - q.z) * k); } g.computeVertexNormals(); return [paint(g, 0xc01c10), paint(T(new THREE.CapsuleGeometry(0.035, 0.4, 3, 8), -1.15, 0.15, 0, 0, 0, 1.4), 0x4d7a2a)]; };
  def('chili', [mergeGeometries([...chili(1), ...chili(-1).map((g) => T(g, 0.1, 0.03, 0.5, 0, 0.6, 0)), ...chili(1).map((g) => T(g, 0.2, 0.0, -0.55, 0, -0.5, 0))]), M({ roughness: 0.16, clearcoat: 1 })]);
  def('soy', [paint(lathe([[0, 0], [0.62, 0.02], [0.68, 0.2], [0.68, 1.7], [0.6, 2.05], [0.28, 2.5], [0.24, 2.9], [0.24, 3.05]], 40), 0x1a0805), glass], [mergeGeometries([paint(latheH([[0, 3.42], [0.26, 3.42], [0.31, 3.36], [0.31, 2.98], [0.24, 2.98]], 32), 0xb8231a), paint(new THREE.CylinderGeometry(0.692, 0.692, 0.95, 40, 1, true).translate(0, 1.05, 0), (x, y, z, o) => (Math.abs(y - 1.05) > 0.4 ? o.set(0xb8231a) : Math.hypot(x, y - 1.05) < 0.25 && z > 0 ? o.set(0xb8231a) : o.set(0xefe3c8)))]), M({ roughness: 0.5 })]);
  def('tokkuri', [mergeGeometries([paint(lathe([[0, 0], [0.42, 0.02], [0.56, 0.4], [0.5, 0.95], [0.22, 1.4], [0.19, 1.6], [0.3, 1.8], [0.24, 1.8], [0.14, 1.6]], 36), (x, y, z, o) => mix(0x2c4a5a, 0xd9d2c0, (y - 0.75 + 0.18 * Math.sin(Math.atan2(z, x) * 3)) * 5, o)), paint(T(lathe([[0, 0.02], [0.17, 0.02], [0.3, 0.2], [0.32, 0.36], [0.28, 0.36], [0.2, 0.12], [0, 0.08]], 28), 0.95, 0, 0.35), 0xcfc8b6)]), glaze]);
  const bowl = (c1, c2) => paint(lathe([[0, 0.1], [0.5, 0.1], [0.52, 0], [0.62, 0], [0.62, 0.14], [1.15, 0.5], [1.42, 1.08], [1.46, 1.2], [1.4, 1.2], [1.08, 0.56], [0.5, 0.24], [0, 0.2]], 56), (x, y, z, o) => { const a = Math.atan2(z, x), r = Math.hypot(x, z); o.set(r < 1.39 && y > 0.16 && y < 1.12 && r < 1.02 + (y - 0.5) * 0.62 ? 0xe9e0cd : c1); if (y > 0.72 && y < 0.98 + 0.06 * Math.sin(a * 12)) o.lerp(COL(c2), 0.85); if (y > 1.14) o.set(c2); });
  def('bowl', [bowl(0x23415c, 0xe8dcc0), glaze]); def('bowl2', [bowl(0x7c1a16, 0x1a1210), glaze]);
  def('stack', [mergeGeometries([0, 1, 2, 3].map((i) => T(bowl(i % 2 ? 0x274a52 : 0x31536e, 0xe6dcc6), 0, i * 0.42, 0, 0, i, 0, 0.8))), glaze]);
  const iron = M({ roughness: 0.55, metalness: 0.4 });
  def('donabe', [mergeGeometries([paint(lathe([[0, 0], [1.3, 0], [2.1, 0.5], [2.35, 1.3], [2.42, 1.7], [2.2, 1.72]], 56), (x, y, z, o) => mix(0x2a1c16, 0x6a4a34, (y - 1.1 + n3(x, y, z, 3) * 0.3) * 3, o)), paint(lathe([[2.38, 1.76], [2.3, 1.95], [1.6, 2.5], [0.7, 2.8], [0, 2.86]], 56), (x, y, z, o) => { const r = Math.hypot(x, z); mix(0x8a6648, 0xd8c6a2, Math.sin(r * 11) * 3, o); }), paint(T(lathe([[0, 0.3], [0.5, 0.32], [0.55, 0.2], [0.35, 0]], 28), 0, 2.8, 0), 0x5a3c28), ...[-1, 1].map((s) => paint(T(new THREE.TorusGeometry(0.42, 0.13, 10, 20), s * 2.5, 1.35, 0, Math.PI / 2, 0, 0), 0x3a281e))]), M({ roughness: 0.32, clearcoat: 0.6 })]);
  def('steamer', [mergeGeometries([...[0, 1].map((k) => paint(T(new THREE.CylinderGeometry(1.7, 1.7, 0.95, 48, 1), 0, 0.5 + k, 0), (x, y, z, o) => mix(0xc79a5e, 0xa8783f, (Math.sin(Math.atan2(z, x) * 34) * 0.5 + 0.5) * 0.6 + (Math.abs(y - 0.5 - k) > 0.36 ? 0.7 : 0), o))), paint(T(new THREE.SphereGeometry(1.74, 48, 12, 0, 6.3, 0, 1.2), 0, 1.72, 0, 0, 0, 0, new THREE.Vector3(1.06, 0.42, 1.06)), (x, y, z, o) => mix(0xd1a567, 0x99682f, (Math.sin(x * 12) * Math.sin(z * 12)) * 0.5 + 0.4, o))]), wood]);
  def('eggs', [mergeGeometries([[0, 0], [0.62, 0.1], [0.28, 0.58], [-0.4, 0.5]].map(([x, z], i) => paint(T(new THREE.SphereGeometry(0.3, 24, 18), x, 0.3, z, 0.4 * i, i, Math.PI / 2 - 0.2, new THREE.Vector3(1, 1.28, 1)), i % 2 ? 0xe8c7a0 : 0xd9a878))), matte]);
  def('carrot', [mergeGeometries([paint(T(lathe([[0, -1.9], [0.06, -1.8], [0.26, -0.7], [0.42, 0.7], [0.42, 1.0], [0.2, 1.18], [0, 1.14]], 30), 0, 0.42, 0, 0, 0, Math.PI / 2 - 0.05), (x, y, z, o) => mix(0xe8701a, 0xb84a0c, Math.pow(Math.max(0, Math.sin(x * 17 + Math.sin(z * 5))), 12) * 0.8, o)), ...Array.from({ length: 6 }, () => paint(T(new THREE.CapsuleGeometry(0.04, 0.7, 3, 8), -1.5, 0.5 + rr(-0.05, 0.25), rr(-0.2, 0.2), 0, rr(-0.5, 0.5), Math.PI / 2 + rr(-0.4, 0.1)), 0x4f8a30))]), veg]);
  def('chopsticks', [mergeGeometries([paint(T(new THREE.CylinderGeometry(0.05, 0.1, 4.6, 8), 0, 0.3, 0.13, 0, 0.02, Math.PI / 2 - 0.05), (x, y, z, o) => o.set(x < -1.4 ? 0x9a1d17 : 0x1b1311)), paint(T(new THREE.CylinderGeometry(0.05, 0.1, 4.6, 8), 0, 0.3, -0.13, 0, -0.03, Math.PI / 2 - 0.05), (x, y, z, o) => o.set(x < -1.4 ? 0x9a1d17 : 0x1b1311)), paint(T(new THREE.CapsuleGeometry(0.13, 0.5, 6, 14), 1.5, 0.12, 0, Math.PI / 2, 0, 0), 0x3d6a78)]), M({ roughness: 0.25, clearcoat: 1 })]);
  def('lemon', [mergeGeometries([paint(T(lathe([[0, -0.62], [0.1, -0.56], [0.36, -0.3], [0.44, 0], [0.36, 0.3], [0.1, 0.56], [0, 0.62]], 30), 0, 0.42, 0, 0, 0, 1.45), 0xf0c020), paint(T(lathe([[0, -0.62], [0.1, -0.56], [0.36, -0.3], [0.44, 0], [0.36, 0.3], [0.1, 0.56], [0, 0.62]], 30), 0.4, 0.42, 0.85, 0, 0.9, 1.6), 0xe8b414)]), veg]);
  def('nori', [mergeGeometries(Array.from({ length: 7 }, (_, i) => paint(T(new THREE.BoxGeometry(1.9, 0.03, 2.1), rr(-0.05, 0.05), 0.03 + i * 0.035, rr(-0.05, 0.05), 0, rr(-0.08, 0.08), 0), i % 2 ? 0x0e1c12 : 0x16261a))), M({ roughness: 0.35 })]);
  const onion = lathe([[0, 0.02], [0.35, 0.08], [0.6, 0.45], [0.45, 0.85], [0.14, 1.05], [0.07, 1.3], [0, 1.3]], 36);
  def('onion', [paint(onion, (x, y, z, o) => mix(0xc07a30, 0x8a4a18, Math.sin(Math.atan2(z, x) * 20) * 0.4 + 0.3, o)), veg]);
  return P;
}

class Scatter {
  constructor(scene) { this.scene = scene; this.kinds = {}; this.items = []; }
  add(kind, parts, cap = 26) { this.kinds[kind] = { meshes: parts.map(([g, m]) => { const i = new THREE.InstancedMesh(g, m, cap); i.frustumCulled = false; i.castShadow = i.receiveShadow = true; i.count = 0; this.scene.add(i); return i; }), cap }; }
  put(kind, x, y, z, ry = 0, s = 1) { this.items.push({ kind, z, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s)) }); }
  update(z0, z1) {
    const c = {}; for (const k in this.kinds) c[k] = 0;
    for (const i of this.items) if (i.z < z0 && i.z > z1 && c[i.kind] < this.kinds[i.kind].cap) { for (const m of this.kinds[i.kind].meshes) m.setMatrixAt(c[i.kind], i.m); c[i.kind]++; }
    for (const k in this.kinds) for (const m of this.kinds[k].meshes) { m.count = c[k]; m.visible = c[k] > 0; m.instanceMatrix.needsUpdate = true; }
  }
}

// Instancje noża kucharza (halo za jego plecami i szpaler wzdłuż deski w domenie)
class Knives {
  constructor(parent, n) { this.M = new THREE.Matrix4(); this.parts = makeKnife().children.map((c) => { c.updateMatrix(); const m = new THREE.InstancedMesh(c.geometry, c.material, n); m.frustumCulled = false; m.userData.l = c.matrix.clone(); parent.add(m); return m; }); }
  set(i, m) { for (const p of this.parts) { p.setMatrixAt(i, this.M.multiplyMatrices(m, p.userData.l)); p.instanceMatrix.needsUpdate = true; } }
  set visible(v) { for (const p of this.parts) p.visible = v; }
}

export class Kitchen {
  constructor(scene, renderer, length) {
    this.scene = scene; this.length = length;
    scene.fog = new THREE.FogExp2(0x1a1220, 0.0072); scene.background = COL(0x0d0910);
    this._env(renderer);
    // światła
    const key = (this.key = new THREE.DirectionalLight(0xffe6c4, 3.1)); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.035; key.shadow.radius = 5;
    const c = key.shadow.camera; c.left = -13; c.right = 13; c.top = 20; c.bottom = -13; c.near = 1; c.far = 60; this.keyOff = new THREE.Vector3(-10, 16, 6); scene.add(key, key.target);
    const rim = (this.rim = new THREE.DirectionalLight(0xffa870, 1.3)); this.rimOff = new THREE.Vector3(5, 9, -16); scene.add(rim, rim.target);
    this.hemi = new THREE.HemisphereLight(0x6d86b8, 0x4a2c18, 0.55); scene.add(this.hemi);
    lightRig.uKeyCol.value.set(0xffe6c4).multiplyScalar(2.6); lightRig.uRimCol.value.set(0xffb07c).multiplyScalar(1.5); this.light('game');

    // deska
    const wb = woodBoard(); this.boardMat = new THREE.MeshPhysicalMaterial({ ...wb, normalScale: V2(0.8, 0.8), roughness: 0.95, clearcoat: 0.22, clearcoatRoughness: 0.38, envMapIntensity: 0.7 });
    this.board = new Extrusion(boardProfile(), this.boardMat, 8.4, 8.4); scene.add(this.board.mesh);
    const endCap = (hole) => { const h = BOARD.half, s = new THREE.Shape(); const R = 1.1, D = 2.4; s.moveTo(-h, 0); s.lineTo(-h, D - R); s.quadraticCurveTo(-h, D, -h + R, D); s.lineTo(h - R, D); s.quadraticCurveTo(h, D, h, D - R); s.lineTo(h, 0); if (hole) { const p = new THREE.Path(); p.absellipse(0, 1.35, 0.95, 0.34, 0, 6.2832, true); s.holes.push(p); }
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.66, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 4, bevelOffset: -0.12, curveSegments: 20 }), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (3.2 - p.getX(i) + 1.15) / 8.4, p.getY(i) / 8.4); g.rotateX(-Math.PI / 2); g.translate(0, -0.78, 0); const m = new THREE.Mesh(g, this.boardMat); m.castShadow = m.receiveShadow = true; return m; };
    const start = endCap(true); start.rotation.y = Math.PI; start.position.z = BOARD.start - 0.13; scene.add(start);
    // blat i ściany
    const st = stone(); this.counter = new Extrusion([[24, -0.9], [-24, -0.9]], new THREE.MeshPhysicalMaterial({ ...st, roughness: 1, envMapIntensity: 1.1, clearcoat: 0.35, clearcoatRoughness: 0.25 }), 9, 9); scene.add(this.counter.mesh);
    const tl = tiles(); this.wallL = new Extrusion([[-24, -0.9], [-24, 40]], new THREE.MeshPhysicalMaterial({ ...tl, roughness: 1, normalScale: V2(0.55, 0.55), envMapIntensity: 0.9 }), 12, 12); scene.add(this.wallL.mesh);
    const dw = darkWood(), dwm = (this.dwm = new THREE.MeshStandardMaterial({ ...dw, roughness: 1 }));
    const sh = textTexture('', { w: 512, h: 512, bg: '#ffd9a0', draw: (g) => { const r = g.createLinearGradient(0, 0, 0, 512); r.addColorStop(0, '#d98d45'); r.addColorStop(0.55, '#ffcf8c'); r.addColorStop(1, '#ffe2b0'); g.fillStyle = r; g.fillRect(0, 0, 512, 512); g.fillStyle = '#1c0f09'; for (let i = 0; i <= 4; i++) g.fillRect(i * 128 - (i % 4 ? 5 : 14), 0, i % 4 ? 10 : 28, 512); for (let i = 0; i <= 5; i++) g.fillRect(0, i * 102.4 - 5, 512, 10); } });
    sh.wrapS = sh.wrapT = THREE.RepeatWrapping;
    this.wallR = new Extrusion([[24, 26], [24, 6]], new THREE.MeshBasicMaterial({ map: sh, color: COL(0.62, 0.5, 0.4) }), 10, 10); this.wallRb = new Extrusion([[23.8, 6.4], [23.4, 6.4], [23.4, -0.9]], dwm, 8, 8); this.wallRt = new Extrusion([[24, 42], [23.6, 25.6]], dwm, 8, 8); scene.add(this.wallR.mesh, this.wallRb.mesh, this.wallRt.mesh);
    this.shelfL = new Extrusion([[-24, 9.0], [-20.4, 9.0], [-20.4, 9.5], [-24, 9.5]], dwm, 6, 6); scene.add(this.shelfL.mesh);
    this.beams = []; const bg = new THREE.BoxGeometry(50, 1.8, 1.4); for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(bg, dwm); scene.add(b); this.beams.push(b); }

    const back = new THREE.Mesh(new THREE.PlaneGeometry(48, 44), dwm); back.position.set(0, 21, 46); back.rotation.y = Math.PI; const bs = sh.clone(); bs.repeat.set(1.5, 1); bs.needsUpdate = true; scene.add(back);
    for (const x of [-13, 13]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(15, 11), new THREE.MeshBasicMaterial({ map: bs, color: COL(0.7, 0.55, 0.42) })); w.position.set(x, 12, 45.8); w.rotation.y = Math.PI; scene.add(w); }

    // rekwizyty
    const P = (this.P = protos()); this.scatter = new Scatter(scene); for (const k in P) this.scatter.add(k, P[k], k === 'stack' ? 30 : 16);
    const bag = ['daikon', 'negi', 'garlic', 'ginger', 'shiitake', 'chili', 'soy', 'tokkuri', 'bowl', 'bowl2', 'donabe', 'steamer', 'eggs', 'carrot', 'chopsticks', 'lemon', 'nori', 'onion'], big = { donabe: 1, steamer: 1, soy: 1 };
    let pool = []; const pick = () => { if (!pool.length) { pool = [...bag]; for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; } } return pool.pop(); };
    for (const s of [-1, 1]) for (let z = 14; z > -length - 30; z -= rr(3.2, 4.6)) {
      const k = pick(), x = s * (big[k] ? rr(8, 11.5) : rr(5.4, 8.5)); this.scatter.put(k, x, -0.9, z, rr(-0.7, 0.7) + (rnd() < 0.5 ? Math.PI : 0), big[k] ? rr(1, 1.35) : rr(1, 1.3));
      if (rnd() < 0.75) { const k2 = pick(); this.scatter.put(k2, s * rr(13, 20), -0.9, z + rr(-2, 2), rr(0, 6.3), rr(1.1, 1.6)); }
    }
    for (let z = 16; z > -length - 30; z -= rr(3.4, 5)) this.scatter.put('stack', -22.2, 9.5, z, rr(0, 6), rr(0.9, 1.25));

    // lampiony
    const glyph = () => textTexture('', { w: 1024, h: 512, bg: '#e0401c', draw: (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#8e1c0c'); r.addColorStop(0.5, '#ff6a2a'); r.addColorStop(1, '#a3240f'); g.fillStyle = r; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(60,5,0,.35)'; for (let y = 0; y < h; y += 34) g.fillRect(0, y, w, 6); g.fillStyle = '#190503'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 150px "Yu Mincho","Hiragino Mincho ProN","Noto Serif JP",serif'; for (let i = 0; i < 3; i++) { g.fillText('豆', (i + 0.5) * w / 3, h * 0.33); g.fillText('腐', (i + 0.5) * w / 3, h * 0.67); } } });
    const lt = glyph(), lm = (this.lanternMat = new THREE.MeshBasicMaterial({ map: lt, color: COL(1.7, 1.5, 1.4) }));
    const lg = lathe([[0.75, -2.0], [1.25, -1.7], [1.62, -0.8], [1.7, 0], [1.62, 0.8], [1.25, 1.7], [0.75, 2.0]], 36), rg = mergeGeometries([paint(new THREE.CylinderGeometry(0.8, 0.8, 0.3, 24).translate(0, 2.1, 0), 0x120a08), paint(new THREE.CylinderGeometry(0.8, 0.8, 0.3, 24).translate(0, -2.1, 0), 0x120a08), paint(new THREE.CylinderGeometry(0.04, 0.04, 16, 6).translate(0, 10, 0), 0x120a08)]);
    const glowT = radial(128, [[0, 'rgba(255,150,80,.55)'], [0.35, 'rgba(255,90,30,.18)'], [1, 'rgba(255,60,10,0)']]), gm = new THREE.SpriteMaterial({ map: glowT, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.lanterns = []; for (let i = 0; i < 12; i++) { const g = new THREE.Group(); g.add(new THREE.Mesh(lg, lm), new THREE.Mesh(rg, M({ roughness: 0.6 }))); const s = new THREE.Sprite(gm); s.scale.setScalar(12); g.add(s); g.userData = { i, side: i & 1 ? 1 : -1 }; scene.add(g); this.lanterns.push(g); }

    // scena kucharza
    const cg = (this.stage = new THREE.Group()); scene.add(cg);
    const end = endCap(false); end.rotation.y = 0; this.endCap = end; end.position.set(0, 0, 0.13); this.endGroup = new THREE.Group(); this.endGroup.add(end); scene.add(this.endGroup);
    const wall = new THREE.Shape(); wall.moveTo(-26, -6); wall.lineTo(26, -6); wall.lineTo(26, 44); wall.lineTo(-26, 44); const wh = new THREE.Path(); wh.absarc(0, 14.5, 11.5, 0, Math.PI * 2, true); wall.holes.push(wh);
    const wgm = new THREE.ExtrudeGeometry(wall, { depth: 1, bevelEnabled: false, curveSegments: 64 }); { const u = wgm.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) / 9, u.getX(i) / 9); } const wm = new THREE.Mesh(wgm, dwm); wm.position.z = -17; wm.receiveShadow = true; cg.add(wm);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(11.6, 0.55, 14, 96), new THREE.MeshStandardMaterial({ color: 0x1b0f0a, roughness: 0.4 })); ring.position.set(0, 14.5, -15.9); cg.add(ring);
    const moon = textTexture('', { w: 1024, h: 1024, bg: '#0a1230', draw: (g, w) => {
      const s = g.createRadialGradient(512, 470, 60, 512, 480, 560); s.addColorStop(0, '#9fc0ff'); s.addColorStop(0.45, '#33539c'); s.addColorStop(1, '#0a1230'); g.fillStyle = s; g.fillRect(0, 0, w, w);
      const m = g.createRadialGradient(470, 400, 40, 512, 440, 270); m.addColorStop(0, '#ffffff'); m.addColorStop(0.75, '#e6efff'); m.addColorStop(1, '#bcd2ff'); g.fillStyle = m; g.beginPath(); g.arc(512, 440, 265, 0, 7); g.fill();
      g.globalAlpha = 0.13; g.fillStyle = '#6a86c0'; [[430, 380, 60], [560, 330, 40], [600, 480, 75], [470, 540, 48], [390, 470, 30], [540, 590, 34]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); g.globalAlpha = 1;
      g.strokeStyle = g.fillStyle = '#060a18'; g.lineCap = 'round'; // bambusy
      [[90, 26, 30], [190, 18, -20], [850, 24, -40], [950, 30, 15]].forEach(([x, lw, dx]) => { g.lineWidth = lw; g.beginPath(); g.moveTo(x, 1024); g.lineTo(x + dx, 0); g.stroke(); for (let i = 0; i < 9; i++) { const y = 60 + i * 95, X = x + dx * (1 - y / 1024), sd = i & 1 ? 1 : -1; for (let k = 0; k < 3; k++) { g.save(); g.translate(X, y); g.rotate(sd > 0 ? 0.35 + k * 0.32 : Math.PI - 0.35 - k * 0.32); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(60, -15, 140 - k * 18, 6); g.quadraticCurveTo(60, 14, 0, 0); g.fill(); g.restore(); } } });
    } });
    const md = new THREE.Mesh(new THREE.CircleGeometry(11.6, 64), new THREE.MeshBasicMaterial({ map: moon, color: COL(1.25, 1.3, 1.45), fog: false })); md.position.set(0, 14.5, -17.4); cg.add(md); this.moon = md.material;
    for (const s of [-1, 1]) { const b = new THREE.Group(); b.add(new THREE.Mesh(lg, lm), new THREE.Mesh(rg, M({ roughness: 0.6 }))); const sp = new THREE.Sprite(gm); sp.scale.setScalar(13); b.add(sp); b.scale.setScalar(1.7); b.position.set(s * 16, 15, -9); cg.add(b); }
    const nor = new THREE.MeshStandardMaterial({ color: 0x1d2747, roughness: 0.9, side: THREE.DoubleSide }); for (let i = 0; i < 6; i++) { const g = new THREE.PlaneGeometry(6.6, 7, 14, 8), p = g.attributes.position; for (let q = 0; q < p.count; q++) p.setZ(q, Math.sin(p.getX(q) * 1.9 + i) * 0.35 * (1 - (p.getY(q) + 3.5) / 9)); g.computeVertexNormals(); const m = new THREE.Mesh(g, nor); m.position.set(-17.2 + i * 6.9, 30, -11); cg.add(m); }
    this.chefKey = new THREE.SpotLight(0xffd9ae, 820, 70, 0.62, 0.7, 1.7); this.chefKey.position.set(-13, 25, 17); this.chefKey.target.position.set(0, 9, 0); cg.add(this.chefKey, this.chefKey.target);
    this.chefRed = new THREE.PointLight(0xff3a18, 260, 46, 1.7); this.chefRed.position.set(9, -0.5, 15); cg.add(this.chefRed);
    this.chefBack = new THREE.SpotLight(0x9dbdff, 1000, 60, 0.8, 0.8, 1.7); this.chefBack.position.set(4, 25, -14); this.chefBack.target.position.set(0, 9, 0); cg.add(this.chefBack, this.chefBack.target);

    // para
    this.steamT = smoke(); this.steam = []; for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.steamT, transparent: true, depthWrite: false, opacity: 0, color: 0xffe9d2 })); s.userData = { t: i / 26, r: rnd() }; scene.add(s); this.steam.push(s); }
    this.pots = this.scatter.items.filter((i) => i.kind === 'donabe' || i.kind === 'steamer').map((i) => new THREE.Vector3().setFromMatrixPosition(i.m));
    this._domain(cg);
    this.update(0, 0, -100, 0, true);
  }

  // „Domain Expansion”: ta sama kuchnia, ale po ciemnej stronie. domain(k) przechodzi płynnie między światami (0..1).
  _domain(cg) {
    const lac = new THREE.MeshPhysicalMaterial({ color: 0x5e0d08, roughness: 0.35, clearcoat: 0.6, emissive: 0x2a0300 }), g = (this.gate = new THREE.Group()); cg.add(g);
    const beam = (w, h, d, y, up) => { const b = new THREE.BoxGeometry(w, h, d, 32, 1, 1), p = b.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + y + up * Math.pow(Math.abs(p.getX(i)) / (w / 2), 2.4)); b.computeVertexNormals(); return b; };
    g.add(new THREE.Mesh(mergeGeometries([...[-1, 1].map((s) => T(new THREE.CylinderGeometry(1.0, 1.35, 30, 24), s * 13.4, 8.6, 0, 0, 0, s * 0.05)), beam(32, 1.7, 1.5, 20, 0), beam(41, 2.1, 2.4, 25, 3.4), T(new THREE.BoxGeometry(1.8, 3.6, 1.2), 0, 22.6, 0)]), lac)); g.position.z = -7;
    this.halo = new Knives(cg, 17); this.row = new Knives(this.scene, 36);
    const D = (c, d, m = 1) => ({ c, a: c.clone(), b: COL(d).multiplyScalar(m) }), s = this.scene;
    this.dCol = [D(s.fog.color, 0x120205), D(s.background, 0x070103), D(this.key.color, 0xff9c84), D(this.rim.color, 0xff2408), D(this.hemi.color, 0x7a1a20), D(this.hemi.groundColor, 0x2a0402), D(lightRig.uKeyCol.value, 0xffb09a, 1.5), D(lightRig.uRimCol.value, 0xff2a10, 2.4),
      D(this.boardMat.color, 0x8a3a32), D(this.counter.mesh.material.color, 0xa01a14), D(this.wallL.mesh.material.color, 0x4a0a0a), D(this.wallR.mesh.material.color, 0xff1a08, 0.35), D(this.dwm.color, 0x5a1a16), D(this.lanternMat.color, 0xff3a20, 2.6), D(this.moon.color, 0xff1c0c, 2.4), D(this.chefKey.color, 0xff8a66), D(this.chefBack.color, 0xff2a14)];
    this.dNum = [[s, 'environmentIntensity', 0.2], [this.key, 'intensity', 2.0], [this.rim, 'intensity', 2.6], [this.hemi, 'intensity', 0.45], [this.chefKey, 'intensity', 620], [this.chefBack, 'intensity', 1500]].map(([o, k, b]) => ({ o, k, a: o[k], b }));
    this.domain(0);
  }

  domain(k) {
    const was = this.dk > 0.5; this.dk = k; for (const e of this.dCol) e.c.copy(e.a).lerp(e.b, k); for (const e of this.dNum) e.o[e.k] = e.a + (e.b - e.a) * k;
    this.gate.visible = this.halo.visible = this.row.visible = k > 0.01; this.gate.position.y = -34 * (1 - k) ** 2; if (was !== k > 0.5) this.scatT = 0; // rekwizyty znikają razem z normalną kuchnią
  }

  _knives(fz, chefZ, time) {
    const k = this.dk, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (let i = 0; i < 17; i++) { const a = -0.35 + (i / 16) * (Math.PI + 0.7), r = 7 + 4.5 * k + Math.sin(time * 1.6 + i) * 0.2; this.halo.set(i, m.compose(p.set(Math.cos(a) * r, 14.5 + Math.sin(a) * r, -12.5), q.setFromEuler(e.set(0, 0, a - Math.PI / 2)), s.setScalar(Math.max(0.001, 1.5 * k)))); }
    const st = 5.5, l0 = Math.floor((fz + 12) / st), h = (n) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
    for (let i = 0; i < 36; i++) { const n = (l0 - (i >> 1)) * 2 + (i & 1), sd = i & 1 ? 1 : -1, z = (l0 - (i >> 1)) * st + h(n + 3) * 2, c = 0.75 + h(n) * 0.4; this.row.set(i, m.compose(p.set(sd * (5.4 + h(n + 7) * 1.8), -1.5 + 7.6 * c - (1 - k) * 12, z), q.setFromEuler(e.set((h(n + 1) - 0.5) * 0.4, h(n + 5) * 6.28, Math.PI + (h(n + 2) - 0.5) * 0.45)), s.setScalar(z > chefZ + 8 ? c : 0.001))); }
  }

  _env(renderer) {
    const s = new THREE.Scene(), add = (c, i, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: COL(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
    s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12), new THREE.MeshBasicMaterial({ color: 0x120d14, side: THREE.BackSide })));
    add(0xffe9cc, 9, -8, 16, 8, 9, 0.2, 6); add(0xffb070, 3.2, 18, 6, 0, 0.2, 9, 26); add(0x7fa4ff, 3, 0, 9, -24, 12, 12, 0.2); add(0xff5a20, 7, -9, 8, -10, 2, 2.6, 2); add(0xff5a20, 7, 9, 8, -10, 2, 2.6, 2); add(0x6b4226, 0.7, 0, -4, 0, 60, 0.2, 60); add(0x2a4a50, 0.8, -20, 6, 0, 0.2, 18, 50);
    const p = new THREE.PMREMGenerator(renderer); this.scene.environment = p.fromScene(s, 0.03).texture; this.scene.environmentIntensity = 0.62; p.dispose();
  }

  // ustawienie światła pod kierunek kamery: gra (zza tofu) albo zbliżenie od przodu
  light(k) {
    if (k === 'front') { this.keyOff.set(9, 13, -9); this.rimOff.set(-6, 9, 15); } else if (k === 'final') { this.keyOff.set(-6, 10, 13); this.rimOff.set(6, 9, -14); } else { this.keyOff.set(-10, 16, 6); this.rimOff.set(5, 9, -16); }
    lightRig.uKeyDir.value.copy(this.keyOff).normalize(); lightRig.uRimDir.value.copy(this.rimOff).normalize();
  }

  // focus: punkt zainteresowania (gracz); chefZ: gdzie stoi kucharz
  update(dt, fz, chefZ, time, force) {
    const edge = chefZ + 6;
    this.board.set(BOARD.start, edge); this.counter.set(fz + 34, chefZ + 3.7);
    for (const e of [this.wallL, this.wallR, this.wallRb, this.wallRt, this.shelfL]) e.set(fz + 40, chefZ - 16.2);
    this.endGroup.position.z = edge; this.stage.position.z = chefZ;
    this.scatT = (this.scatT ?? 0) - dt; if (this.scatT <= 0 || force) { this.scatT = 0.2; this.dk > 0.5 ? this.scatter.update(0, 0) : this.scatter.update(fz + 24, chefZ + 6); } if (this.dk > 0.01) this._knives(fz, chefZ, time);
    const x = Math.round(0 * 40) / 40, z = Math.round(fz * 40) / 40;
    this.key.target.position.set(x, 0, z - 3); this.key.position.copy(this.key.target.position).add(this.keyOff);
    this.rim.target.position.set(x, 0, z); this.rim.position.copy(this.rim.target.position).add(this.rimOff);
    const st = 13, b0 = Math.floor((fz + 26) / st); this.beams.forEach((b, i) => { b.position.set(0, 31, (b0 - i) * st); b.visible = b.position.z > chefZ - 8; });
    const ls = 17, l0 = Math.floor((fz + 20) / ls); this.lanterns.forEach((l, i) => { const k = l0 - (i >> 1); l.position.set(l.userData.side * 13.5 + Math.sin(time * 0.7 + k) * 0.12, 13 + ((k * 7) % 3) * 0.5, k * ls + (i & 1 ? 8 : 0)); l.rotation.y = k * 1.3 + i; l.visible = l.position.z > chefZ + 5; });
    const near = this.dk > 0.5 ? [] : this.pots.filter((p) => p.z < fz + 10 && p.z > Math.max(chefZ + 6, fz - 60)).slice(0, 5);
    this.steam.forEach((s, i) => { const u = s.userData; u.t += dt * 0.22; if (u.t > 1) u.t -= 1; const p = near[i % Math.max(1, near.length)]; if (!p) { s.visible = false; return; } s.visible = true; s.position.set(p.x + Math.sin(u.t * 4 + i) * 0.5 * u.t, p.y + 3 + u.t * 7, p.z + Math.cos(u.t * 3 + i * 2) * 0.5); s.scale.setScalar(1.6 + u.t * 4.5); s.material.opacity = 0.2 * Math.sin(u.t * Math.PI); s.material.rotation = i + u.t * 0.8; });
    const fl = 1 + 0.04 * Math.sin(time * 9) + 0.03 * Math.sin(time * 23); this.chefRed.intensity = 260 * fl * (this.redK ?? 1) * (1 + 2 * this.dk);
  }
}
