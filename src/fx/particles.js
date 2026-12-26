import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { radial } from '../world/textures.js';

// Okruszki / krople / krążki szczypiorku – instancje z prostą fizyką odbić
class Debris {
  constructor(scene, geo, mat, n, half) { this.n = n; this.half = half; this.m = new THREE.InstancedMesh(geo, mat, n); this.m.castShadow = true; this.m.frustumCulled = false; scene.add(this.m); this.a = Array.from({ length: n }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: 0, l: 0, b: 0.3, g: 20, stay: 3 })); this.i = 0; this.M = new THREE.Matrix4(); this.S = new THREE.Vector3(); this.Q = new THREE.Quaternion(); this.live = true; }
  emit(p, v, s, l = 3, o = {}) { const a = this.a[(this.i = (this.i + 1) % this.n)]; a.p.copy(p); a.v.copy(v); a.s = s; a.l = l; a.g = o.g ?? 20; a.drag = o.drag ?? 0; a.stretch = o.stretch ?? 0; a.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(20); a.q.random?.(); a.rest = false; this.live = true; }
  update(dt) {
    if (!this.live) return; let any = false;
    this.a.forEach((a, i) => {
      if (a.l > 0) {
        any = true; a.l -= dt;
        if (!a.rest) {
          a.v.y -= a.g * dt; if (a.drag) a.v.multiplyScalar(Math.exp(-a.drag * dt)); a.p.addScaledVector(a.v, dt); const w = a.w.length(); if (w > 0.01) { this.Q.setFromAxisAngle(this.S.copy(a.w).divideScalar(w), w * dt); a.q.premultiply(this.Q); }
          const f = (Math.abs(a.p.x) < this.half ? 0 : -0.9) + a.s * 0.45;
          if (a.p.y < f && a.v.y < 0) { a.p.y = f; a.v.y *= -0.32; a.v.x *= 0.6; a.v.z *= 0.6; a.w.multiplyScalar(0.5); if (Math.abs(a.v.y) < 0.5) { a.rest = true; } }
        }
      }
      const k = a.l > 0 ? a.s * Math.min(1, a.l * 3) : 0; this.S.set(k, k, k); if (a.stretch && !a.rest) { this.S.y *= 1 + a.v.length() * a.stretch; a.q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.v.clone().normalize()); }
      this.M.compose(a.p, a.q, this.S); this.m.setMatrixAt(i, this.M);
    });
    this.m.instanceMatrix.needsUpdate = true; this.live = any;
  }
}

class Glow {
  constructor(scene, n = 700) {
    this.n = n; this.i = 0; this.a = Array.from({ length: n }, () => ({ l: 0 })); const g = (this.g = new THREE.BufferGeometry()); this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.z = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('aS', new THREE.BufferAttribute(this.z, 1));
    this.mat = new THREE.ShaderMaterial({ uniforms: { t: { value: radial(64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.65)'], [1, 'rgba(255,255,255,0)']]) }, h: { value: 900 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 aC;attribute float aS;uniform float h;varying vec4 vC;void main(){vC=aC;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=aS*h*projectionMatrix[1][1]*.5/max(.1,-m.z);}', fragmentShader: 'uniform sampler2D t;varying vec4 vC;void main(){gl_FragColor=vec4(vC.rgb*vC.a*texture2D(t,gl_PointCoord).r,1.);}' });
    const m = new THREE.Points(g, this.mat); m.frustumCulled = false; scene.add(m);
  }
  emit(x, y, z, vx, vy, vz, o) { const a = this.a[(this.i = (this.i + 1) % this.n)]; Object.assign(a, { x, y, z, vx, vy, vz, l: o.l, L: o.l, s: o.s, r: o.c[0], gC: o.c[1], b: o.c[2], g: o.g ?? 0, d: o.d ?? 0 }); }
  update(dt) {
    this.a.forEach((a, i) => { if (a.l > 0) { a.l -= dt; const k = Math.exp(-a.d * dt); a.vx *= k; a.vy = a.vy * k - a.g * dt; a.vz *= k; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt; const f = Math.max(0, a.l / a.L); this.p.set([a.x, a.y, a.z], i * 3); this.c.set([a.r, a.gC, a.b, f * f], i * 4); this.z[i] = a.s * (0.4 + 0.6 * f); } else this.z[i] = 0; });
    for (const k of ['position', 'aC', 'aS']) this.g.attributes[k].needsUpdate = true;
  }
}

export class Particles {
  constructor(scene, half) {
    const R = (a = 1) => (Math.random() - 0.5) * 2 * a; this.R = R;
    this.crumbs = new Debris(scene, new RoundedBoxGeometry(1, 0.8, 0.9, 2, 0.22), new THREE.MeshPhysicalMaterial({ color: 0xf7edd6, roughness: 0.45, clearcoat: 0.4 }), 220, half);
    this.drops = new Debris(scene, new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transmission: 0, transparent: true, opacity: 0.32, clearcoat: 1, envMapIntensity: 2.6 }), 160, half); this.drops.m.castShadow = false;
    this.rings = new Debris(scene, new THREE.TorusGeometry(0.5, 0.17, 7, 18), new THREE.MeshPhysicalMaterial({ color: 0x7db843, roughness: 0.4, clearcoat: 0.4 }), 200, half);
    this.glow = new Glow(scene); this.v = new THREE.Vector3(); this.p = new THREE.Vector3();
  }
  cut(c, n, size, k = 1) { const R = this.R; for (let i = 0; i < 26 * k; i++) { this.p.set(c[0] + R(size * 0.5), c[1] + R(size * 0.5), c[2] + R(size * 0.5)); this.v.set(R(2) + n[0] * R(5), 1 + Math.random() * 5, R(3) - 4); this.crumbs.emit(this.p, this.v, 0.02 + Math.random() ** 2 * 0.075, 4); } for (let i = 0; i < 22 * k; i++) { this.p.set(c[0] + R(size * 0.5), c[1] + R(size * 0.5), c[2] + R(size * 0.3)); this.v.set(R(3.5), 2 + Math.random() * 5, R(3) - 4); this.drops.emit(this.p, this.v, 0.025 + Math.random() * 0.05, 1.6, { stretch: 0.08 }); } }
  splash(x, y, z, n = 16, sp = 2.5, sz = 0.045) { const R = this.R; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = sp * (0.4 + Math.random() * 0.6); this.p.set(x + Math.cos(a) * 0.4, y + 0.05, z + Math.sin(a) * 0.4); this.v.set(Math.cos(a) * s, 0.7 * sp + R(0.4 * sp), Math.sin(a) * s); this.drops.emit(this.p, this.v, sz * (0.25 + Math.random() ** 2), 1.2, { stretch: 0.08 }); } }
  sparks(x, y, z, n = 14, sp = 5, c = [5, 1.6, 0.5]) { const R = this.R; for (let i = 0; i < n; i++) this.glow.emit(x, y, z, R(sp), Math.random() * sp, R(sp), { l: 0.25 + Math.random() * 0.4, s: 0.09, c, g: 12, d: 1.5 }); }
  dust(x, y, z, w = 6) { const R = this.R; this.glow.emit(x + R(w), y + Math.random() * 4, z + R(w), R(0.2), 0.1 + R(0.1), R(0.2), { l: 3 + Math.random() * 3, s: 0.05, c: [0.6, 0.4, 0.22], d: 0 }); }
  update(dt) { this.crumbs.update(dt); this.drops.update(dt); this.rings.update(dt); this.glow.update(dt); }
}
