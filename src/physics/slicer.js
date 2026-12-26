// Cięcie zamkniętych, wypukłych siatek płaszczyzną w przestrzeni spoczynkowej (rest space).
// Mesh = { pos:[x,y,z...], nrm:[...], kind:[0 skórka | 1 świeże cięcie], idx:[...] }

export function roundedBox(hx, hy, hz, r, flat = 10, bev = 3) {
  const mesh = { pos: [], nrm: [], kind: [], idx: [] };
  const line = (h) => {
    const a = [], inner = h - r;
    for (let i = 0; i <= bev; i++) a.push(-inner - r * Math.tan((Math.PI / 4) * (1 - i / bev)));
    for (let i = 1; i < flat; i++) a.push(-inner + (2 * inner * i) / flat);
    for (let i = 0; i <= bev; i++) a.push(inner + r * Math.tan((Math.PI / 4) * (i / bev)));
    return a;
  };
  const H = [hx, hy, hz], L = H.map(line);
  for (let ax = 0; ax < 3; ax++) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3;
    for (const s of [-1, 1]) {
      const base = mesh.pos.length / 3, nu = L[u].length, nv = L[v].length;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const p = [0, 0, 0];
        p[ax] = s * H[ax]; p[u] = L[u][i]; p[v] = L[v][j];
        const c = p.map((q, k) => Math.max(-(H[k] - r), Math.min(H[k] - r, q)));
        let n = p.map((q, k) => q - c[k]);
        const l = Math.hypot(...n) || 1;
        n = n.map((q) => q / l);
        mesh.pos.push(c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r);
        mesh.nrm.push(...n);
        mesh.kind.push(0);
      }
      for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
        const a = base + j * nu + i, b = a + 1, c = a + nu, d = c + 1;
        if (s > 0) mesh.idx.push(a, b, d, a, d, c);
        else mesh.idx.push(a, d, b, a, c, d);
      }
    }
  }
  return mesh;
}

export function boxPlanes(hx, hy, hz) {
  return [
    { n: [1, 0, 0], d: hx }, { n: [-1, 0, 0], d: hx },
    { n: [0, 1, 0], d: hy }, { n: [0, -1, 0], d: hy },
    { n: [0, 0, 1], d: hz }, { n: [0, 0, -1], d: hz },
  ];
}

// Walec/stożek (marchewka, por) – też wypukły, więc tnie się tym samym kodem.
export function cylinderMesh(r0, r1, len, seg = 28, rows = 10) {
  const m = { pos: [], nrm: [], kind: [], idx: [] };
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, r = r0 + (r1 - r0) * t;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      m.pos.push(Math.cos(a) * r, (t - 0.5) * len, Math.sin(a) * r);
      m.nrm.push(Math.cos(a), 0, Math.sin(a)); m.kind.push(0);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
    m.idx.push(a, c, b, b, c, d);
  }
  const planes = [];
  for (const s of [-1, 1]) {
    const r = s < 0 ? r0 : r1, base = m.pos.length / 3, rings = 5;
    for (let k = 0; k <= rings; k++) for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, q = r * (1 - k / rings);
      m.pos.push(Math.cos(a) * q, (s * len) / 2, Math.sin(a) * q);
      m.nrm.push(0, s, 0); m.kind.push(1);
    }
    for (let k = 0; k < rings; k++) for (let i = 0; i < seg; i++) {
      const a = base + k * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
      if (s > 0) m.idx.push(a, c, b, b, c, d); else m.idx.push(a, b, c, b, d, c);
    }
    planes.push({ n: [0, s, 0], d: len / 2 });
  }
  const slope = (r0 - r1) / len, q = Math.hypot(1, slope);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    planes.push({ n: [Math.cos(a) / q, slope / q, Math.sin(a) / q], d: (r0 + r1) / 2 / q });
  }
  return { mesh: m, planes };
}

export function meshVolume(m) {
  let v = 0; const p = m.pos, id = m.idx;
  for (let i = 0; i < id.length; i += 3) {
    const a = id[i] * 3, b = id[i + 1] * 3, c = id[i + 2] * 3;
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1])
       - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c])
       + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return v / 6;
}

// Zostawia część, dla której s*(N·X − D) <= 0, i domyka ją gęsto podzieloną "pokrywką".
function clipHalf(m, N, D, s) {
  const nv = m.pos.length / 3, dist = new Float64Array(nv);
  for (let i = 0; i < nv; i++) {
    let d = s * (N[0] * m.pos[i * 3] + N[1] * m.pos[i * 3 + 1] + N[2] * m.pos[i * 3 + 2] - D);
    if (Math.abs(d) < 1e-7) d = 1e-7;
    dist[i] = d;
  }
  const out = { pos: [], nrm: [], kind: [], idx: [] };
  const remap = new Int32Array(nv).fill(-1), edges = new Map(), loop = [];
  const vert = (i) => {
    if (remap[i] >= 0) return remap[i];
    const k = out.pos.length / 3;
    out.pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]);
    out.nrm.push(m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2]);
    out.kind.push(m.kind[i]);
    return (remap[i] = k);
  };
  const cutEdge = (i, j) => {
    if (i > j) { const t = i; i = j; j = t; }
    const key = i * nv + j;
    if (edges.has(key)) return edges.get(key);
    const t = dist[i] / (dist[i] - dist[j]), k = out.pos.length / 3;
    const L = (arr, c) => arr[i * 3 + c] + (arr[j * 3 + c] - arr[i * 3 + c]) * t;
    const p = [L(m.pos, 0), L(m.pos, 1), L(m.pos, 2)];
    out.pos.push(...p);
    let nx = L(m.nrm, 0), ny = L(m.nrm, 1), nz = L(m.nrm, 2);
    const l = Math.hypot(nx, ny, nz) || 1;
    out.nrm.push(nx / l, ny / l, nz / l);
    out.kind.push(m.kind[i]);
    loop.push(p);
    edges.set(key, k);
    return k;
  };
  for (let t = 0; t < m.idx.length; t += 3) {
    const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]];
    const poly = [];
    for (let k = 0; k < 3; k++) {
      const a = v[k], b = v[(k + 1) % 3], ia = dist[a] < 0, ib = dist[b] < 0;
      if (ia) poly.push(vert(a));
      if (ia !== ib) poly.push(cutEdge(a, b));
    }
    for (let k = 1; k + 1 < poly.length; k++) out.idx.push(poly[0], poly[k], poly[k + 1]);
  }
  if (loop.length < 3) return out;

  // pokrywka
  const n = [N[0] * s, N[1] * s, N[2] * s];
  const c = [0, 0, 0];
  loop.forEach((p) => { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; });
  c[0] /= loop.length; c[1] /= loop.length; c[2] /= loop.length;
  const ref = Math.abs(n[0]) < 0.7 ? [1, 0, 0] : [0, 1, 0];
  let u = [n[1] * ref[2] - n[2] * ref[1], n[2] * ref[0] - n[0] * ref[2], n[0] * ref[1] - n[1] * ref[0]];
  const ul = Math.hypot(...u); u = u.map((q) => q / ul);
  const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const pts = loop.map((p) => {
    const q = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
    const x = q[0] * u[0] + q[1] * u[1] + q[2] * u[2], y = q[0] * w[0] + q[1] * w[1] + q[2] * w[2];
    return { p, a: Math.atan2(y, x), r: Math.hypot(x, y) };
  }).sort((a, b) => a.a - b.a);
  const ring = [];
  for (const q of pts) {
    const l = ring[ring.length - 1];
    if (!l || Math.hypot(q.p[0] - l.p[0], q.p[1] - l.p[1], q.p[2] - l.p[2]) > 1e-5) ring.push(q);
  }
  const f = ring[0], e = ring[ring.length - 1];
  if (ring.length > 3 && Math.hypot(f.p[0] - e.p[0], f.p[1] - e.p[1], f.p[2] - e.p[2]) < 1e-5) ring.pop();
  const R = ring.length;
  if (R < 3) return out;
  const scales = [1, 0.95, 0.82, 0.64, 0.45, 0.25], base = out.pos.length / 3;
  scales.forEach((q, k) => {
    for (const g of ring) {
      out.pos.push(c[0] + (g.p[0] - c[0]) * q, c[1] + (g.p[1] - c[1]) * q, c[2] + (g.p[2] - c[2]) * q);
      if (k === 0) { // delikatnie zaokrąglona krawędź cięcia (tylko normalna)
        const l = g.r || 1, b = 0.55;
        const nx = n[0] + ((g.p[0] - c[0]) / l) * b, ny = n[1] + ((g.p[1] - c[1]) / l) * b, nz = n[2] + ((g.p[2] - c[2]) / l) * b;
        const ll = Math.hypot(nx, ny, nz);
        out.nrm.push(nx / ll, ny / ll, nz / ll);
      } else out.nrm.push(...n);
      out.kind.push(1);
    }
  });
  out.pos.push(...c); out.nrm.push(...n); out.kind.push(1);
  const mid = base + scales.length * R;
  for (let k = 0; k < scales.length; k++) for (let i = 0; i < R; i++) {
    const j = (i + 1) % R, a = base + k * R + i, b = base + k * R + j;
    if (k === scales.length - 1) out.idx.push(a, b, mid);
    else { const c2 = a + R, d = b + R; out.idx.push(a, b, d, a, d, c2); }
  }
  return out;
}

export function sliceMesh(m, N, D) {
  const l = Math.hypot(N[0], N[1], N[2]);
  N = [N[0] / l, N[1] / l, N[2] / l]; D /= l;
  const a = clipHalf(m, N, D, 1), b = clipHalf(m, N, D, -1);
  return {
    a, b, va: meshVolume(a), vb: meshVolume(b),
    pa: { n: N, d: D }, pb: { n: [-N[0], -N[1], -N[2]], d: -D },
  };
}
