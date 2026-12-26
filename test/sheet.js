// Narzędzie deweloperskie: arkusz klatek. W konsoli: (await import('/test/sheet.js')).sheet([60,120,...], 3)
export function sheet(frames, cols = 3, before) {
  const G = window.__G; G.manual = true; const c = document.getElementById('c'), rows = Math.ceil(frames.length / cols), W = innerWidth, H = innerHeight, w = W / cols, h = Math.min(H / rows, (w * c.height) / c.width);
  let o = document.getElementById('sheet'); if (!o) { o = document.createElement('canvas'); o.id = 'sheet'; o.style.cssText = 'position:fixed;inset:0;z-index:99;width:100%;height:100%;background:#000'; document.body.append(o); }
  o.width = W; o.height = H; const g = o.getContext('2d'); const log = []; before?.();
  frames.forEach((n, i) => { G.step(n); const sw = h * (c.width / c.height); g.drawImage(c, (i % cols) * w + (w - sw) / 2, Math.floor(i / cols) * h, sw, h); log.push([G.state, G.cine?.i, +(G.cine?.t ?? 0).toFixed(2), +G.tofu.ratio.toFixed(2)].join(':')); });
  return log.join(' ');
}
export const off = () => document.getElementById('sheet')?.remove();
