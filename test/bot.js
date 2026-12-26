// Bot testowy: gra sam, żeby sprawdzić, że każda fala jest do ominięcia. skill 0..1
export function bot(skill = 1, max = 130, render = false) {
  const G = window.__G, K = G.K, r = G.post.render; G.manual = true; if (!render) G.post.render = () => {};
  const waves = {}, log = []; let last = 1, t = 0, tx = 0, seed = 0;
  const hits = (s, x, y0, y1, w) => { const co = Math.cos(s.ang), si = Math.sin(s.ang); let lo = 9, hi = -9, near = false; for (const [a, b] of [[x - w, y0], [x + w, y0], [x - w, y1], [x + w, y1]]) { const d = -(a - s.cx) * si + (b - s.cy) * co; lo = Math.min(lo, d); hi = Math.max(hi, d); } return lo < 0 && hi > 0; };
  while ((G.state === 'play' || G.state === 'domain') && t < max) {
    if (G.state === 'domain') { K.left = K.right = K.down = false; G.step(1); continue; } // cutscenka nie liczy się do czasu
    const T = G.tofu, z = T.pos[2], w = T.ext.w / 2 + 0.08, H = G.hRef, L = G.slashes.list.filter((s) => !s.done).map((s) => ({ s, eta: (z - s.z) / (s.v + G.speed) })).filter((e) => e.eta < 0.95 * skill + 0.05).sort((a, b) => a.eta - b.eta);
    const flat = (e) => Math.abs(Math.sin(e.s.ang)) < 0.2, verts = L.filter((e) => !flat(e)), fl = L.filter(flat)[0];
    let best = 1e9, bx = T.pos[0]; for (let x = -2.45; x <= 2.46; x += 0.1) { let c = Math.abs(x - T.pos[0]) * 0.3 + Math.abs(x) * 0.05; for (const e of verts) if (hits(e.s, x, 0, H + 0.1, w)) c += 10 / (0.2 + e.eta); if (c < best) { best = c; bx = x; } }
    tx = bx; const d = tx - T.pos[0]; K.left = d < -0.07; K.right = d > 0.07; K.down = false;
    if (fl) { if (fl.s.cy < H * 0.5) { if (fl.eta < 0.27) T.jump(); } else if (fl.eta < 0.3) K.down = true; }
    G.step(1); t += 1 / 60;
    if (T.ratio < last - 1e-3) { const near = G.slashes.list.filter((s) => s.done && s.out < 0.06).map((s) => `a${s.ang.toFixed(1)}@${s.cx.toFixed(1)},${s.cy.toFixed(2)}`); log.push(`${Math.round(-z / G.LEN * 100)}%:${(last - T.ratio).toFixed(2)} x${T.pos[0].toFixed(1)} h${H.toFixed(2)} [${near}]`); last = T.ratio; }
  }
  K.left = K.right = K.down = false; G.post.render = r; return { state: G.state, t: +t.toFixed(1), ratio: +G.tofu.ratio.toFixed(2), prog: +(-G.tofu.pos[2] / G.LEN).toFixed(2), dodged: G.stats.dodged, log };
}
