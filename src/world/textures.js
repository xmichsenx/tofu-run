import * as THREE from 'three';

// okresowy szum wartości + fbm
const PERM = new Float32Array(65536); { let s = 1337; for (let i = 0; i < 65536; i++) { s = (s * 16807) % 2147483647; PERM[i] = s / 2147483647; } }
const hash = (x, y, z) => PERM[((x * 73 + y * 7919 + z * 104729) & 65535)];
export function pnoise(x, y, px, py, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y); let f = x - xi, g = y - yi; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  const a = ((xi % px) + px) % px, b = ((yi % py) + py) % py, c = (a + 1) % px, d = (b + 1) % py;
  const u = hash(a, b, seed), v = hash(c, b, seed), w = hash(a, d, seed), t = hash(c, d, seed);
  return u + (v - u) * f + (w - u) * g + (u - v - w + t) * f * g;
}
export function fbm(x, y, px, py, oct = 4, seed = 0) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { s += a * pnoise(x, y, px, py, seed + i * 13); n += a; a *= 0.5; x *= 2; y *= 2; px *= 2; py *= 2; } return s / n; }

const c01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), ss = (a, b, x) => { x = c01((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// fn(u,v,out) → out = [r,g,b (0..1 sRGB), chropowatość, wysokość]
export function bake(w, h, fn, { nrm = 2, wrap = true, aniso = 8 } = {}) {
  const C = new Uint8Array(w * h * 4), R = new Uint8Array(w * h * 4), N = new Uint8Array(w * h * 4), H = new Float32Array(w * h), o = [0, 0, 0, 0.5, 0];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    fn(x / w, y / h, o); const q = i * 4;
    C[q] = c01(o[0]) * 255; C[q + 1] = c01(o[1]) * 255; C[q + 2] = c01(o[2]) * 255; C[q + 3] = 255;
    R[q] = 255; R[q + 1] = c01(o[3]) * 255; R[q + 2] = 0; R[q + 3] = 255; H[i] = o[4];
  }
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const a = H[y * w + ((x + 1) % w)] - H[y * w + ((x - 1 + w) % w)], b = H[((y + 1) % h) * w + x] - H[((y - 1 + h) % h) * w + x];
    let nx = -a * nrm, ny = -b * nrm; const l = 1 / Math.hypot(nx, ny, 1), q = i * 4;
    N[q] = (nx * l * 0.5 + 0.5) * 255; N[q + 1] = (ny * l * 0.5 + 0.5) * 255; N[q + 2] = (l * 0.5 + 0.5) * 255; N[q + 3] = 255;
  }
  const T = (d, srgb) => { const t = new THREE.DataTexture(d, w, h); t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: T(C, true), roughnessMap: T(R), normalMap: T(N) };
}

export function woodBoard() { // klejonka z desek wzdłuż osi v
  const tones = [[0.70, 0.47, 0.28], [0.58, 0.36, 0.2], [0.77, 0.55, 0.34], [0.5, 0.3, 0.17], [0.72, 0.5, 0.3], [0.63, 0.41, 0.24], [0.8, 0.59, 0.38], [0.55, 0.34, 0.19]];
  return bake(2048, 1024, (u, v, o) => {
    const P = 8, k = Math.floor(u * P), f = u * P - k, joint = (v + (k * 0.37) % 1) % 1, seg = joint < 0.5 ? 0 : 1;
    const t = tones[(k * 3 + seg * 5) % 8], sd = k * 7 + seg * 31;
    const warp = fbm(u * 8, v * 4, 8, 4, 3, sd) * 1.6;
    const ring = 0.5 + 0.5 * Math.sin((f * 5 + warp * 3.2 + k) * 6.283);
    const grain = pnoise(u * 256, v * 6, 256, 6, sd), fine = pnoise(u * 900, v * 24, 900, 24, sd + 3);
    const pore = ss(0.8, 0.95, pnoise(u * 700, v * 36, 700, 36, sd + 9));
    let l = 0.82 + 0.2 * ring * 0.7 + 0.16 * (grain - 0.5) + 0.1 * (fine - 0.5) - pore * 0.22;
    const e = Math.min(f, 1 - f) * 256, j = Math.min(Math.abs(joint - 0.5), joint, 1 - joint) * 1024;
    const seam = 1 - 0.5 * (1 - ss(0, 2.6, e)) - 0.45 * (1 - ss(0, 1.8, j)); l *= seam;
    const stain = 1 - 0.14 * ss(0.5, 0.8, fbm(u * 4, v * 4, 4, 4, 4, 77)); l *= stain;
    o[0] = t[0] * l; o[1] = t[1] * l; o[2] = t[2] * l * (0.96 + 0.05 * ring);
    o[3] = 0.5 + 0.18 * (1 - ring) + pore * 0.2 - 0.12 * ss(0.5, 0.75, fbm(u * 4, v * 4, 4, 4, 3, 5));
    o[4] = grain * 0.5 + fine * 0.35 - pore * 1.2 - (1 - seam) * 3;
  }, { nrm: 0.55, aniso: 16 });
}
export function stone() {
  return bake(512, 512, (u, v, o) => {
    const a = fbm(u * 6, v * 6, 6, 6, 5, 3), b = pnoise(u * 180, v * 180, 180, 180, 8), c = pnoise(u * 90, v * 90, 90, 90, 21);
    const vein = Math.pow(1 - Math.abs(fbm(u * 3, v * 3, 3, 3, 5, 44) * 2 - 1), 14);
    let l = 0.10 + 0.09 * a + (b > 0.86 ? 0.1 : 0) + (c > 0.9 ? 0.07 : 0) + vein * 0.12;
    o[0] = l * 1.02; o[1] = l * 1.02; o[2] = l * 1.08; o[3] = 0.34 + 0.25 * a; o[4] = b * 0.3 + a;
  }, { nrm: 0.5 });
}
export function tiles() {
  return bake(512, 512, (u, v, o) => {
    const X = u * 4, Y = v * 8, r = Math.floor(Y), x = X + (r & 1) * 0.5, k = Math.floor(x), fx = x - k, fy = Y - r;
    const e = Math.min(Math.min(fx, 1 - fx) * 2, Math.min(fy, 1 - fy)), g = ss(0.03, 0.09, e), t = hash(k & 3, r, 5), n = fbm(u * 16, v * 16, 16, 16, 3, 9);
    const l = 0.8 + 0.28 * t + 0.1 * n;
    o[0] = (0.17 * l) * g + 0.06 * (1 - g); o[1] = (0.31 * l) * g + 0.055 * (1 - g); o[2] = (0.33 * l) * g + 0.05 * (1 - g);
    o[3] = 0.2 + 0.7 * (1 - g) + 0.12 * n; o[4] = ss(0.02, 0.16, e) * 6 + n * 0.7;
  }, { nrm: 0.9 });
}
export function darkWood() {
  return bake(512, 512, (u, v, o) => {
    const w = fbm(u * 4, v * 2, 4, 2, 3, 2), r = 0.5 + 0.5 * Math.sin((u * 14 + w * 5) * 6.283), g = pnoise(u * 256, v * 6, 256, 6, 4);
    const l = 0.65 + 0.3 * r * 0.6 + 0.25 * g; o[0] = 0.27 * l; o[1] = 0.155 * l; o[2] = 0.09 * l; o[3] = 0.55 + 0.2 * g; o[4] = g + r * 0.4;
  }, { nrm: 0.8 });
}
export function cloth() {
  return bake(256, 256, (u, v, o) => {
    const a = Math.sin(u * 256 * 0.785), b = Math.sin(v * 256 * 0.785), n = fbm(u * 8, v * 8, 8, 8, 4, 6), l = 0.9 + 0.1 * n + 0.03 * a * b;
    o[0] = o[1] = o[2] = l; o[3] = 0.9; o[4] = Math.max(a, b) * 0.4 + n * 2;
  }, { nrm: 0.45 });
}

export function radial(size = 128, stops = [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([a, b]) => r.addColorStop(a, b)); g.fillStyle = r; g.fillRect(0, 0, size, size); return new THREE.CanvasTexture(c);
}
export function smoke(size = 128) {
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, r = Math.hypot(u - 0.5, v - 0.5) * 2, n = fbm(u * 5, v * 5, 5, 5, 5, 12), a = ss(1, 0.1, r + (n - 0.5) * 0.9) * n, q = (y * size + x) * 4;
    d[q] = d[q + 1] = d[q + 2] = 255; d[q + 3] = c01(a) * 255;
  }
  const t = new THREE.DataTexture(d, size, size); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export function textTexture(txt, { w = 256, h = 512, bg = null, fg = '#fff', font = '900 200px "Dela Gothic One"', vertical = true, draw } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  draw?.(g, w, h);
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  const L = [...txt]; if (vertical) L.forEach((s, i) => g.fillText(s, w / 2, (h * (i + 0.5)) / L.length)); else g.fillText(txt, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
