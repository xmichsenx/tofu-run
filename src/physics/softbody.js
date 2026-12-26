// Ciało miękkie: siatka czworościanów (XPBD, stabilny model neo-Hookean) z osadzoną w niej
// siatką renderowaną i punktami kontaktu. Dzięki temu galaretka faktycznie faluje, ugina się
// i zachowuje objętość, a po przecięciu każdy kawałek dostaje własną kratownicę.

const TET_A = [[0, 1, 2, 4], [3, 2, 1, 7], [5, 4, 7, 1], [6, 7, 4, 2], [1, 2, 4, 7]];
const TET_B = [[1, 0, 5, 3], [2, 3, 6, 0], [4, 5, 0, 6], [7, 6, 3, 5], [0, 3, 5, 6]];

export class SoftBody {
  constructor(mesh, planes, o = {}) {
    this.mesh = mesh;
    this.planes = planes;
    this.mu = o.mu ?? 150;
    this.lambda = o.lambda ?? 2600;
    this.damp = o.damp ?? 5;
    this.friction = o.friction ?? 0.6;
    this.gravity = o.gravity ?? 20;
    this.cell = o.cell ?? 0.25;
    this.maxCells = o.maxCells ?? 4;
    this.minCells = o.minCells ?? 2;
    this.boardHalf = o.boardHalf ?? 1e9;
    this.lowY = o.lowY ?? -0.9;
    this.floor = o.floor ?? 0;
    this.act = [1, 0, 1, 0]; // [skala wzdłuż osi, oś xyz] – "mięśnie" (kucanie / wyciąganie)
    this.contacts = 0;
    this.impact = 0;
    this.sleep = false;
    this.quiet = 0;
    this.q = [0, 0, 0, 1];
    this._lattice();
    this._embed();
    this._contactPoints();
    this.updateFrame();
  }

  contains(x, y, z, e = 1e-4) {
    for (const p of this.planes) if (p.n[0] * x + p.n[1] * y + p.n[2] * z > p.d + e) return false;
    return true;
  }

  _lattice() {
    const p = this.mesh.pos, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < p.length; i++) { const k = i % 3; if (p[i] < lo[k]) lo[k] = p[i]; if (p[i] > hi[k]) hi[k] = p[i]; }
    for (let k = 0; k < 3; k++) { lo[k] -= 1e-4; hi[k] += 1e-4; }
    const N = [0, 1, 2].map((k) => Math.max(this.minCells, Math.min(this.maxCells, Math.round((hi[k] - lo[k]) / this.cell))));
    const H = [0, 1, 2].map((k) => (hi[k] - lo[k]) / N[k]);
    this.lo = lo; this.hi = hi; this.N = N; this.H = H;
    const nx = N[0] + 1, ny = N[1] + 1, nz = N[2] + 1, n = nx * ny * nz;
    this.n = n; this.sx = 1; this.sy = nx; this.sz = nx * ny;
    this.X = new Float64Array(n * 3); this.x = new Float64Array(n * 3);
    this.v = new Float64Array(n * 3); this.p = new Float64Array(n * 3);
    this.m = new Float64Array(n); this.w = new Float64Array(n);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = (k * this.sz + j * this.sy + i) * 3;
      this.X[q] = lo[0] + i * H[0]; this.X[q + 1] = lo[1] + j * H[1]; this.X[q + 2] = lo[2] + k * H[2];
    }
    this.x.set(this.X);
    const tid = [], tq = [], tv = [];
    const cv = H[0] * H[1] * H[2];
    for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) {
      let hit = 0; const S = 4;
      for (let c = 0; c < S; c++) for (let b = 0; b < S; b++) for (let a = 0; a < S; a++)
        if (this.contains(lo[0] + (i + (a + 0.5) / S) * H[0], lo[1] + (j + (b + 0.5) / S) * H[1], lo[2] + (k + (c + 0.5) / S) * H[2])) hit++;
      const fill = Math.max(0.06, hit / (S * S * S));
      const o = k * this.sz + j * this.sy + i;
      const cr = [o, o + 1, o + this.sy, o + this.sy + 1, o + this.sz, o + this.sz + 1, o + this.sz + this.sy, o + this.sz + this.sy + 1];
      for (const T of ((i + j + k) & 1) ? TET_B : TET_A) {
        const t = T.map((q) => cr[q]);
        const X = this.X, a = t[0] * 3;
        const e = [];
        for (let c = 1; c < 4; c++) for (let r = 0; r < 3; r++) e.push(X[t[c] * 3 + r] - X[a + r]);
        // Dm kolumnowo: e[c*3+r]
        let det = e[0] * (e[4] * e[8] - e[7] * e[5]) - e[3] * (e[1] * e[8] - e[7] * e[2]) + e[6] * (e[1] * e[5] - e[4] * e[2]);
        if (det < 0) { [t[2], t[3]] = [t[3], t[2]]; for (let r = 0; r < 3; r++) [e[3 + r], e[6 + r]] = [e[6 + r], e[3 + r]]; det = -det; }
        const I = 1 / det;
        // inv(Dm): wiersz k (krawędź), kolumna j (oś)
        tq.push(
          (e[4] * e[8] - e[7] * e[5]) * I, (e[6] * e[5] - e[3] * e[8]) * I, (e[3] * e[7] - e[6] * e[4]) * I,
          (e[7] * e[2] - e[1] * e[8]) * I, (e[0] * e[8] - e[6] * e[2]) * I, (e[6] * e[1] - e[0] * e[7]) * I,
          (e[1] * e[5] - e[4] * e[2]) * I, (e[3] * e[2] - e[0] * e[5]) * I, (e[0] * e[4] - e[3] * e[1]) * I);
        const V = (det / 6) * fill;
        tid.push(...t); tv.push(V);
        for (const q of t) this.m[q] += V / 4;
      }
    }
    this.tid = Int32Array.from(tid); this.tq0 = Float64Array.from(tq); this.tq = Float64Array.from(tq); this.tv = Float64Array.from(tv);
    this.mass = 0;
    for (let i = 0; i < n; i++) { this.w[i] = 1 / this.m[i]; this.mass += this.m[i]; }
    this.c0 = [0, 0, 0];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) this.c0[k] += (this.X[i * 3 + k] * this.m[i]) / this.mass;
    this._cv = cv;
  }

  // wagi trójliniowe punktu spoczynkowego
  weights(x, y, z, out, o = 0) {
    const { lo, H, N } = this;
    let a = (x - lo[0]) / H[0], b = (y - lo[1]) / H[1], c = (z - lo[2]) / H[2];
    const i = Math.max(0, Math.min(N[0] - 1, Math.floor(a))), j = Math.max(0, Math.min(N[1] - 1, Math.floor(b))), k = Math.max(0, Math.min(N[2] - 1, Math.floor(c)));
    a -= i; b -= j; c -= k;
    out[o] = a; out[o + 1] = b; out[o + 2] = c;
    return k * this.sz + j * this.sy + i;
  }

  // próbka dowolnego pola węzłowego w punkcie spoczynkowym
  sample(field, x, y, z) {
    const t = [0, 0, 0], o = this.weights(x, y, z, t), r = [0, 0, 0];
    for (let c = 0; c < 8; c++) {
      const i = c & 1, j = (c >> 1) & 1, k = c >> 2;
      const w = (i ? t[0] : 1 - t[0]) * (j ? t[1] : 1 - t[1]) * (k ? t[2] : 1 - t[2]);
      const q = (o + i + j * this.sy + k * this.sz) * 3;
      r[0] += field[q] * w; r[1] += field[q + 1] * w; r[2] += field[q + 2] * w;
    }
    return r;
  }

  _embed() {
    const p = this.mesh.pos, n = p.length / 3;
    this.vc = new Int32Array(n); this.vt = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.vc[i] = this.weights(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], this.vt, i * 3);
    this.F = new Float64Array(this.n * 9);
  }

  _contactPoints() {
    // punkty podparcia siatki w ~70 kierunkach
    const p = this.mesh.pos, set = new Set(), M = 40;
    for (let k = 0; k < M; k++) {
      const y = 1 - (2 * (k + 0.5)) / M, r = Math.sqrt(1 - y * y), a = k * 2.399963;
      const dx = Math.cos(a) * r, dy = y, dz = Math.sin(a) * r;
      let b = -1e9, bi = 0;
      for (let i = 0; i < p.length; i += 3) { const d = p[i] * dx + p[i + 1] * dy + p[i + 2] * dz; if (d > b) { b = d; bi = i / 3; } }
      set.add(bi);
    }
    // plus po jednym punkcie powierzchni na każdy węzeł kratownicy – żadna część spodu nie zapada się w deskę
    const best = new Map(), { lo, H } = this;
    for (let i = 0; i < p.length; i += 3) {
      const a = (p[i] - lo[0]) / H[0], b = (p[i + 1] - lo[1]) / H[1], c = (p[i + 2] - lo[2]) / H[2];
      const ia = Math.round(a), ib = Math.round(b), ic = Math.round(c), key = ia + ib * 32 + ic * 1024;
      const d = (a - ia) ** 2 + (b - ib) ** 2 + (c - ic) ** 2, o = best.get(key);
      if (!o || d < o[0]) best.set(key, [d, i / 3]);
    }
    for (const [, i] of best.values()) set.add(i);
    this.cp = [...set].map((i) => {
      const t = [this.vt[i * 3], this.vt[i * 3 + 1], this.vt[i * 3 + 2]], o = this.vc[i], ids = [], ws = [];
      let den = 0;
      for (let c = 0; c < 8; c++) {
        const a = c & 1, b = (c >> 1) & 1, d = c >> 2;
        const w = (a ? t[0] : 1 - t[0]) * (b ? t[1] : 1 - t[1]) * (d ? t[2] : 1 - t[2]);
        if (w < 1e-6) continue;
        const id = o + a + b * this.sy + d * this.sz;
        ids.push(id); ws.push(w); den += w * w * this.w[id];
      }
      return { ids, ws, den, hit: false };
    });
  }

  // Przeniesienie stanu ruchu ze starego ciała (po cięciu)
  inherit(old) {
    for (let i = 0; i < this.n; i++) {
      const q = i * 3, a = old.sample(old.x, this.X[q], this.X[q + 1], this.X[q + 2]), b = old.sample(old.v, this.X[q], this.X[q + 1], this.X[q + 2]);
      for (let k = 0; k < 3; k++) { this.x[q + k] = a[k]; this.v[q + k] = b[k]; }
    }
    this.p.set(this.x);
    this.q = [...old.q];
    this.act = [...old.act];
    this.updateFrame();
  }

  place(x, y, z, R = null) {
    for (let i = 0; i < this.n; i++) {
      const q = i * 3; let a = this.X[q] - this.c0[0], b = this.X[q + 1] - this.c0[1], c = this.X[q + 2] - this.c0[2];
      if (R) { const A = R[0] * a + R[1] * b + R[2] * c, B = R[3] * a + R[4] * b + R[5] * c, C = R[6] * a + R[7] * b + R[8] * c; a = A; b = B; c = C; }
      this.x[q] = x + a; this.x[q + 1] = y + b; this.x[q + 2] = z + c;
    }
    this.p.set(this.x); this.v.fill(0); this.q = [0, 0, 0, 1];
    this.updateFrame();
  }

  shift(dx, dy, dz) {
    for (let i = 0; i < this.n; i++) { this.x[i * 3] += dx; this.x[i * 3 + 1] += dy; this.x[i * 3 + 2] += dz; }
    this.updateFrame();
  }

  addVelocity(x, y, z) { for (let i = 0; i < this.n; i++) { this.v[i * 3] += x; this.v[i * 3 + 1] += y; this.v[i * 3 + 2] += z; } this.sleep = false; }

  spin(x, y, z) {
    const { x: P, v, com } = this;
    for (let i = 0; i < this.n; i++) {
      const a = P[i * 3] - com[0], b = P[i * 3 + 1] - com[1], c = P[i * 3 + 2] - com[2];
      v[i * 3] += y * c - z * b; v[i * 3 + 1] += z * a - x * c; v[i * 3 + 2] += x * b - y * a;
    }
  }

  // lokalne szturchnięcie
  poke(px, py, pz, dx, dy, dz, rad = 0.45) {
    for (let i = 0; i < this.n; i++) {
      const q = i * 3, r2 = (this.x[q] - px) ** 2 + (this.x[q + 1] - py) ** 2 + (this.x[q + 2] - pz) ** 2, g = Math.exp(-r2 / (rad * rad));
      this.v[q] += dx * g; this.v[q + 1] += dy * g; this.v[q + 2] += dz * g;
    }
    this.sleep = false;
  }

  // środek masy, prędkość, najlepsza transformacja afiniczna (rest→świat) i obrót
  updateFrame() {
    const { n, m, x, v, X, c0, mass } = this;
    let cx = 0, cy = 0, cz = 0, vx = 0, vy = 0, vz = 0;
    for (let i = 0; i < n; i++) { const w = m[i], q = i * 3; cx += w * x[q]; cy += w * x[q + 1]; cz += w * x[q + 2]; vx += w * v[q]; vy += w * v[q + 1]; vz += w * v[q + 2]; }
    this.com = [cx / mass, cy / mass, cz / mass]; this.vel = [vx / mass, vy / mass, vz / mass];
    const A = new Float64Array(9), B = new Float64Array(9);
    for (let i = 0; i < n; i++) {
      const q = i * 3, w = m[i];
      const a = [x[q] - this.com[0], x[q + 1] - this.com[1], x[q + 2] - this.com[2]], b = [X[q] - c0[0], X[q + 1] - c0[1], X[q + 2] - c0[2]];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { A[r * 3 + c] += w * a[r] * b[c]; B[r * 3 + c] += w * b[r] * b[c]; }
    }
    this.A = mul3(A, inv3(B));
    // obrót: iteracyjna ekstrakcja (Müller 2016), ciepły start
    let q = this.q; const M = this.A;
    for (let it = 0; it < 12; it++) {
      const R = quatMat(q);
      let ox = 0, oy = 0, oz = 0, den = 1e-9;
      for (let c = 0; c < 3; c++) {
        const r0 = R[c], r1 = R[3 + c], r2 = R[6 + c], a0 = M[c], a1 = M[3 + c], a2 = M[6 + c];
        ox += r1 * a2 - r2 * a1; oy += r2 * a0 - r0 * a2; oz += r0 * a1 - r1 * a0; den += r0 * a0 + r1 * a1 + r2 * a2;
      }
      den = 1 / Math.max(Math.abs(den), 1e-6); ox *= den; oy *= den; oz *= den;
      const w = Math.hypot(ox, oy, oz);
      if (w < 1e-7) break;
      q = qmul(axisQuat(ox / w, oy / w, oz / w, w), q);
    }
    const l = Math.hypot(...q); this.q = q.map((e) => e / l);
    this.R = quatMat(this.q);
  }

  omega() {
    const { n, m, x, v, com, vel } = this;
    let lx = 0, ly = 0, lz = 0; const I = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const q = i * 3, w = m[i], a = x[q] - com[0], b = x[q + 1] - com[1], c = x[q + 2] - com[2];
      const u = v[q] - vel[0], s = v[q + 1] - vel[1], t = v[q + 2] - vel[2];
      lx += w * (b * t - c * s); ly += w * (c * u - a * t); lz += w * (a * s - b * u);
      I[0] += w * (b * b + c * c); I[4] += w * (a * a + c * c); I[8] += w * (a * a + b * b);
      I[1] -= w * a * b; I[2] -= w * a * c; I[5] -= w * b * c;
    }
    I[3] = I[1]; I[6] = I[2]; I[7] = I[5];
    const J = inv3(I);
    return [J[0] * lx + J[1] * ly + J[2] * lz, J[3] * lx + J[4] * ly + J[5] * lz, J[6] * lx + J[7] * ly + J[8] * lz];
  }

  _activation() {
    // Q_eff = Q0 * S^-1, S = a·I + (s-a)·uuᵀ, z zachowaniem objętości
    const [s, ux, uy, uz] = this.act;
    if (Math.abs(s - 1) < 1e-3) { if (this._act) { this.tq.set(this.tq0); this._act = false; } return; }
    this._act = true;
    const a = 1 / Math.sqrt(s), ia = 1 / a, k = 1 / s - ia;
    const S = [ia + k * ux * ux, k * ux * uy, k * ux * uz, k * uy * ux, ia + k * uy * uy, k * uy * uz, k * uz * ux, k * uz * uy, ia + k * uz * uz];
    const q = this.tq0, o = this.tq;
    for (let i = 0; i < q.length; i += 3) {
      const x = q[i], y = q[i + 1], z = q[i + 2];
      o[i] = x * S[0] + y * S[3] + z * S[6]; o[i + 1] = x * S[1] + y * S[4] + z * S[7]; o[i + 2] = x * S[2] + y * S[5] + z * S[8];
    }
  }

  // ctrl(body, h) – opcjonalne siły sterujące
  step(dt, ctrl) {
    if (this.sleep || dt <= 0) return;
    this._activation();
    const sub = Math.max(2, Math.ceil(dt / (1 / 480))), h = dt / sub;
    this.impact = 0;
    for (let s = 0; s < sub; s++) this._sub(h, ctrl);
    this.updateFrame();
    if (!ctrl && this.contacts > 0) {
      let e = 0; for (let i = 0; i < this.v.length; i++) e += this.v[i] ** 2;
      this.quiet = e / this.n < 0.004 ? this.quiet + dt : 0;
      if (this.quiet > 0.5) this.sleep = true;
    }
  }

  _sub(h, ctrl) {
    const { n, x, v, p, m, w } = this;
    // prędkość bryły + tłumienie samych odkształceń
    let cx = 0, cy = 0, cz = 0, vx = 0, vy = 0, vz = 0;
    for (let i = 0; i < n; i++) { const W = m[i], q = i * 3; cx += W * x[q]; cy += W * x[q + 1]; cz += W * x[q + 2]; vx += W * v[q]; vy += W * v[q + 1]; vz += W * v[q + 2]; }
    const M = 1 / this.mass;
    const com = (this.com = [cx * M, cy * M, cz * M]), vel = (this.vel = [vx * M, vy * M, vz * M]);
    const om = this.omega(), kd = Math.min(1, this.damp * h);
    for (let i = 0; i < n; i++) {
      const q = i * 3, a = x[q] - com[0], b = x[q + 1] - com[1], c = x[q + 2] - com[2];
      v[q] += kd * (vel[0] + om[1] * c - om[2] * b - v[q]);
      v[q + 1] += kd * (vel[1] + om[2] * a - om[0] * c - v[q + 1]);
      v[q + 2] += kd * (vel[2] + om[0] * b - om[1] * a - v[q + 2]);
      v[q + 1] -= this.gravity * h;
    }
    if (ctrl) ctrl(this, h, om);
    for (let i = 0; i < n * 3; i++) { p[i] = x[i]; x[i] += v[i] * h; }
    this._tets(h);
    this._contacts(h);
    if (this.collide) this.collide(this, h);
    const I = 1 / h;
    for (let i = 0; i < n * 3; i++) { let u = (x[i] - p[i]) * I; if (u > 60) u = 60; else if (u < -60) u = -60; v[i] = u; }
  }

  _tets(h) {
    const { x, w, tid, tq, tv } = this, nt = tv.length, i2 = 1 / (h * h), g = 1 + this.mu / this.lambda;
    const aD = i2 / this.mu, aH = i2 / this.lambda;
    for (let t = 0; t < nt; t++) {
      const a = tid[t * 4] * 3, b = tid[t * 4 + 1] * 3, c = tid[t * 4 + 2] * 3, d = tid[t * 4 + 3] * 3, k = t * 9;
      const w0 = w[a / 3], w1 = w[b / 3], w2 = w[c / 3], w3 = w[d / 3];
      const q0 = tq[k], q1 = tq[k + 1], q2 = tq[k + 2], q3 = tq[k + 3], q4 = tq[k + 4], q5 = tq[k + 5], q6 = tq[k + 6], q7 = tq[k + 7], q8 = tq[k + 8];
      for (let pass = 0; pass < 2; pass++) {
        const X = x[a], Y = x[a + 1], Z = x[a + 2];
        const ax = x[b] - X, ay = x[b + 1] - Y, az = x[b + 2] - Z, bx = x[c] - X, by = x[c + 1] - Y, bz = x[c + 2] - Z, cx = x[d] - X, cy = x[d + 1] - Y, cz = x[d + 2] - Z;
        const f0 = ax * q0 + bx * q3 + cx * q6, f1 = ay * q0 + by * q3 + cy * q6, f2 = az * q0 + bz * q3 + cz * q6;
        const g0 = ax * q1 + bx * q4 + cx * q7, g1 = ay * q1 + by * q4 + cy * q7, g2 = az * q1 + bz * q4 + cz * q7;
        const h0 = ax * q2 + bx * q5 + cx * q8, h1 = ay * q2 + by * q5 + cy * q8, h2 = az * q2 + bz * q5 + cz * q8;
        let C, al, a0, a1, a2, b0, b1, b2, c0, c1, c2;
        if (pass === 0) {
          C = Math.sqrt(f0 * f0 + f1 * f1 + f2 * f2 + g0 * g0 + g1 * g1 + g2 * g2 + h0 * h0 + h1 * h1 + h2 * h2);
          if (C < 1e-8) continue;
          const r = 1 / C; al = aD / tv[t];
          a0 = f0 * r; a1 = f1 * r; a2 = f2 * r; b0 = g0 * r; b1 = g1 * r; b2 = g2 * r; c0 = h0 * r; c1 = h1 * r; c2 = h2 * r;
        } else {
          a0 = g1 * h2 - g2 * h1; a1 = g2 * h0 - g0 * h2; a2 = g0 * h1 - g1 * h0;
          b0 = h1 * f2 - h2 * f1; b1 = h2 * f0 - h0 * f2; b2 = h0 * f1 - h1 * f0;
          c0 = f1 * g2 - f2 * g1; c1 = f2 * g0 - f0 * g2; c2 = f0 * g1 - f1 * g0;
          C = f0 * a0 + f1 * a1 + f2 * a2 - g; al = aH / tv[t];
        }
        const r1x = a0 * q0 + b0 * q1 + c0 * q2, r1y = a1 * q0 + b1 * q1 + c1 * q2, r1z = a2 * q0 + b2 * q1 + c2 * q2;
        const r2x = a0 * q3 + b0 * q4 + c0 * q5, r2y = a1 * q3 + b1 * q4 + c1 * q5, r2z = a2 * q3 + b2 * q4 + c2 * q5;
        const r3x = a0 * q6 + b0 * q7 + c0 * q8, r3y = a1 * q6 + b1 * q7 + c1 * q8, r3z = a2 * q6 + b2 * q7 + c2 * q8;
        const r0x = -r1x - r2x - r3x, r0y = -r1y - r2y - r3y, r0z = -r1z - r2z - r3z;
        const den = w0 * (r0x * r0x + r0y * r0y + r0z * r0z) + w1 * (r1x * r1x + r1y * r1y + r1z * r1z) + w2 * (r2x * r2x + r2y * r2y + r2z * r2z) + w3 * (r3x * r3x + r3y * r3y + r3z * r3z) + al;
        const s = -C / den, s0 = s * w0, s1 = s * w1, s2 = s * w2, s3 = s * w3;
        x[a] += s0 * r0x; x[a + 1] += s0 * r0y; x[a + 2] += s0 * r0z;
        x[b] += s1 * r1x; x[b + 1] += s1 * r1y; x[b + 2] += s1 * r1z;
        x[c] += s2 * r2x; x[c + 1] += s2 * r2y; x[c + 2] += s2 * r2z;
        x[d] += s3 * r3x; x[d + 1] += s3 * r3y; x[d + 2] += s3 * r3z;
      }
    }
  }

  // przesunięcie osadzonego punktu kontaktu o wektor
  push(c, dx, dy, dz) {
    const { x, w } = this, s = 1 / c.den;
    for (let i = 0; i < c.ids.length; i++) { const id = c.ids[i], k = c.ws[i] * w[id] * s, q = id * 3; x[q] += dx * k; x[q + 1] += dy * k; x[q + 2] += dz * k; }
  }

  point(c, f) {
    let a = 0, b = 0, d = 0;
    for (let i = 0; i < c.ids.length; i++) { const q = c.ids[i] * 3, k = c.ws[i]; a += f[q] * k; b += f[q + 1] * k; d += f[q + 2] * k; }
    return [a, b, d];
  }

  _contacts(h) {
    if (this.noGround) return;
    let cnt = 0;
    for (const c of this.cp) {
      const P = this.point(c, this.x);
      let g = this.floor;
      const ax = Math.abs(P[0]);
      if (ax > this.boardHalf) g = this.lowY;
      else if (P[1] < g - 0.35) { // bok deski
        const s = Math.sign(P[0]); this.push(c, s * (this.boardHalf - ax), 0, 0); g = this.lowY;
      }
      const pen = g - P[1];
      if (pen > 0) {
        cnt++;
        const O = this.point(c, this.p), vy = (O[1] - P[1]) / h;
        if (vy > this.impact) this.impact = vy;
        let dx = O[0] - P[0], dz = O[2] - P[2]; const l = Math.hypot(dx, dz), mx = this.friction * pen;
        const k = l > mx ? mx / l : 1;
        this.push(c, this.friction ? dx * k : 0, pen, this.friction ? dz * k : 0);
      }
    }
    this.contacts = cnt;
  }

  // Zapis zdeformowanych wierzchołków (względem com) i normalnych
  skin(outP, outN) {
    const { n, x, F, H, N, sy, sz, vc, vt, com } = this;
    const nx = N[0] + 1, ny = N[1] + 1, nz = N[2] + 1;
    let o = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) {
      const L = [[i, nx, 1, H[0]], [j, ny, sy, H[1]], [k, nz, sz, H[2]]];
      const G = [];
      for (let a = 0; a < 3; a++) {
        const [q, m, s, hh] = L[a], lo = q > 0 ? o - s : o, hi = q < m - 1 ? o + s : o, d = 1 / (((hi - lo) / s) * hh);
        G.push((x[hi * 3] - x[lo * 3]) * d, (x[hi * 3 + 1] - x[lo * 3 + 1]) * d, (x[hi * 3 + 2] - x[lo * 3 + 2]) * d);
      }
      // macierz kofaktorów – poprawna transformacja normalnych
      const e = o * 9;
      F[e] = G[4] * G[8] - G[5] * G[7]; F[e + 1] = G[5] * G[6] - G[3] * G[8]; F[e + 2] = G[3] * G[7] - G[4] * G[6];
      F[e + 3] = G[7] * G[2] - G[8] * G[1]; F[e + 4] = G[8] * G[0] - G[6] * G[2]; F[e + 5] = G[6] * G[1] - G[7] * G[0];
      F[e + 6] = G[1] * G[5] - G[2] * G[4]; F[e + 7] = G[2] * G[3] - G[0] * G[5]; F[e + 8] = G[0] * G[4] - G[1] * G[3];
    }
    const R = this.mesh.nrm, cnt = vc.length, off = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1];
    for (let i = 0; i < cnt; i++) {
      const a = vt[i * 3], b = vt[i * 3 + 1], c = vt[i * 3 + 2], a1 = 1 - a, b1 = 1 - b, c1 = 1 - c, O = vc[i];
      const W0 = a1 * b1 * c1, W1 = a * b1 * c1, W2 = a1 * b * c1, W3 = a * b * c1, W4 = a1 * b1 * c, W5 = a * b1 * c, W6 = a1 * b * c, W7 = a * b * c;
      let px = 0, py = 0, pz = 0, m0 = 0, m1 = 0, m2 = 0, m3 = 0, m4 = 0, m5 = 0, m6 = 0, m7 = 0, m8 = 0;
      for (let q = 0; q < 8; q++) {
        const w = q === 0 ? W0 : q === 1 ? W1 : q === 2 ? W2 : q === 3 ? W3 : q === 4 ? W4 : q === 5 ? W5 : q === 6 ? W6 : W7;
        if (w === 0) continue;
        const id = O + off[q], z = id * 3, e = id * 9;
        px += x[z] * w; py += x[z + 1] * w; pz += x[z + 2] * w;
        m0 += F[e] * w; m1 += F[e + 1] * w; m2 += F[e + 2] * w; m3 += F[e + 3] * w; m4 += F[e + 4] * w; m5 += F[e + 5] * w; m6 += F[e + 6] * w; m7 += F[e + 7] * w; m8 += F[e + 8] * w;
      }
      const r0 = R[i * 3], r1 = R[i * 3 + 1], r2 = R[i * 3 + 2];
      const u = m0 * r0 + m3 * r1 + m6 * r2, s = m1 * r0 + m4 * r1 + m7 * r2, t = m2 * r0 + m5 * r1 + m8 * r2, l = 1 / (Math.sqrt(u * u + s * s + t * t) || 1);
      outP[i * 3] = px - com[0]; outP[i * 3 + 1] = py - com[1]; outP[i * 3 + 2] = pz - com[2];
      outN[i * 3] = u * l; outN[i * 3 + 1] = s * l; outN[i * 3 + 2] = t * l;
    }
  }

  // płaszczyzna świata n·x=d → przestrzeń spoczynkowa
  planeToRest(n, d) {
    const A = this.A, c = this.com, X = this.c0;
    const N = [A[0] * n[0] + A[3] * n[1] + A[6] * n[2], A[1] * n[0] + A[4] * n[1] + A[7] * n[2], A[2] * n[0] + A[5] * n[1] + A[8] * n[2]];
    const D = d - (n[0] * c[0] + n[1] * c[1] + n[2] * c[2]) + N[0] * X[0] + N[1] * X[1] + N[2] * X[2];
    const l = Math.hypot(...N);
    return { N: N.map((e) => e / l), D: D / l };
  }
}

export function quatMat([x, y, z, w]) {
  return [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
}
export function axisQuat(x, y, z, a) { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; }
export function qmul(a, b) {
  return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
}
export function qconj(q) { return [-q[0], -q[1], -q[2], q[3]]; }
export function qrot(q, v) { const R = quatMat(q); return [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]]; }
export function qbetween(a, b) { // najkrótszy obrót a→b (jednostkowe)
  const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (d < -0.9999) { const o = Math.abs(a[0]) < 0.7 ? [1, 0, 0] : [0, 0, 1]; const k = [a[1] * o[2] - a[2] * o[1], a[2] * o[0] - a[0] * o[2], a[0] * o[1] - a[1] * o[0]], l = Math.hypot(...k); return [k[0] / l, k[1] / l, k[2] / l, 0]; }
  const q = [c[0], c[1], c[2], 1 + d], l = Math.hypot(...q); return q.map((e) => e / l);
}
export function inv3(m) {
  const a = m[4] * m[8] - m[5] * m[7], b = m[5] * m[6] - m[3] * m[8], c = m[3] * m[7] - m[4] * m[6], d = 1 / (m[0] * a + m[1] * b + m[2] * c || 1e-12);
  return [a * d, (m[2] * m[7] - m[1] * m[8]) * d, (m[1] * m[5] - m[2] * m[4]) * d, b * d, (m[0] * m[8] - m[2] * m[6]) * d, (m[2] * m[3] - m[0] * m[5]) * d, c * d, (m[1] * m[6] - m[0] * m[7]) * d, (m[0] * m[4] - m[1] * m[3]) * d];
}
export function mul3(a, b) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return r;
}
