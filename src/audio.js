// Cały dźwięk jest syntezowany w locie – bębny taiko, koto, noże i galareta.
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
export class Sound {
  constructor() { this.on = false; this.muted = localStorage.getItem('tofu-mute') === '1'; this.level = 0; this.beat = 0; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = (this.ctx = new (window.AudioContext || window.webkitAudioContext)()), g = (this.master = C.createGain()), cp = C.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; g.gain.value = this.muted ? 0 : 0.8; g.connect(cp).connect(C.destination);
    this.sfx = C.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(g); this.mus = C.createGain(); this.mus.gain.value = 0.55; this.mus.connect(g);
    const L = C.sampleRate * 2.4, ir = C.createBuffer(2, L, C.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / L) ** 3.2; }
    const cv = C.createConvolver(); cv.buffer = ir; this.rev = C.createGain(); this.rev.gain.value = 0.28; this.rev.connect(cv).connect(g); this.sfx.connect(this.rev); const ms = C.createGain(); ms.gain.value = 0.7; this.mus.connect(ms).connect(this.rev);
    const nb = (this.nb = C.createBuffer(1, C.sampleRate * 2, C.sampleRate)), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // ciche bulgotanie i szum kuchni
    const a = C.createBufferSource(); a.buffer = nb; a.loop = true; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; const ag = C.createGain(); ag.gain.value = 0.05; a.connect(f).connect(ag).connect(g); a.start();
    this.nt = C.currentTime + 0.1; this.timer = setInterval(() => this._seq(), 60); this.on = true;
  }
  mute(m = !this.muted) { this.muted = m; localStorage.setItem('tofu-mute', m ? '1' : '0'); if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03); return m; }
  pause(p) { if (this.ctx) p ? this.ctx.suspend() : this.ctx.resume(); }
  slow(k) { if (this.ctx) { this.mus.gain.setTargetAtTime(k ? 0.12 : 0.55, this.ctx.currentTime, 0.08); } }

  env(g, t, a, p, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  tone(f0, f1, dur, vol, type = 'sine', t = 0, out = this.sfx, a = 0.004) { if (!this.on) return; const C = this.ctx, T = Math.max(C.currentTime, t || C.currentTime), o = C.createOscillator(), g = C.createGain(); o.type = type; o.frequency.setValueAtTime(f0, T); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), T + dur); this.env(g, T, a, vol, dur); o.connect(g).connect(out); o.start(T); o.stop(T + dur + a + 0.05); }
  noise(dur, vol, type, f0, f1, q = 1, t = 0, out = this.sfx, pan = 0, a = 0.004) { if (!this.on) return; const C = this.ctx, T = Math.max(C.currentTime, t || C.currentTime), s = C.createBufferSource(); s.buffer = this.nb; const f = C.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, T); f.frequency.exponentialRampToValueAtTime(f1, T + dur); const g = C.createGain(); this.env(g, T, a, vol, dur); const p = C.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); s.connect(f).connect(g).connect(p).connect(out); s.start(T, Math.random()); s.stop(T + dur + a + 0.05); }

  jump() { this.tone(170, 420, 0.16, 0.22); this.noise(0.09, 0.12, 'bandpass', 500, 1400, 2); }
  duck() { this.tone(300, 120, 0.14, 0.18); this.noise(0.12, 0.12, 'lowpass', 900, 300, 3); }
  step() { this.tone(120 + Math.random() * 30, 60, 0.07, 0.11); this.noise(0.05, 0.05, 'bandpass', 700, 300, 3); }
  land(k = 1) { this.tone(140, 48, 0.16, 0.3 * k); this.noise(0.13, 0.24 * k, 'lowpass', 1300, 220, 4); for (let i = 1; i < 4; i++) this.tone(150 - i * 18, 90, 0.07, 0.07 * k / i, 'sine', this.ctx?.currentTime + i * 0.075); }
  whoosh(pan = 0, v = 1) { this.noise(0.32, 0.3 * v, 'bandpass', 700, 4200, 1.6, 0, this.sfx, pan, 0.06); }
  launch(pan = 0) { this.noise(0.2, 0.13, 'bandpass', 5200, 1500, 2.5, 0, this.sfx, pan); this.tone(2100, 1500, 0.35, 0.035, 'triangle'); }
  slice(k = 1) { this.noise(0.09, 0.7 * k, 'highpass', 5000, 2400, 0.8); this.noise(0.24, 0.55 * k, 'lowpass', 2600, 240, 5); this.tone(3300, 2500, 0.5, 0.09, 'triangle'); this.tone(105, 38, 0.3, 0.6 * k); }
  shing(v = 1) { [2093, 2794, 3520, 4186, 5587, 7040].forEach((f, i) => this.tone(f * (1 + Math.random() * 0.01), f * 0.995, 1.5 - i * 0.17, (0.055 * v) / (1 + i * 0.4), 'sine', 0, this.sfx, 0.01)); this.noise(0.4, 0.16 * v, 'highpass', 3500, 8000, 1, 0, this.sfx, 0, 0.1); }
  thunk() { this.tone(210, 60, 0.18, 0.7); this.noise(0.06, 0.5, 'lowpass', 2500, 500); this.tone(520, 480, 0.5, 0.12, 'triangle'); }
  splash() { this.noise(0.4, 0.4, 'bandpass', 900, 300, 1.2); for (let i = 0; i < 5; i++) this.tone(300 + Math.random() * 500, 700 + Math.random() * 600, 0.06, 0.09, 'sine', this.ctx?.currentTime + 0.06 + i * 0.05); }
  splat() { this.noise(0.25, 0.8, 'lowpass', 3000, 200, 6); this.tone(230, 60, 0.25, 0.6); for (let i = 0; i < 6; i++) this.tone(190 + 60 * Math.sin(i * 2), 120, 0.08, 0.15, 'sine', this.ctx?.currentTime + 0.1 + i * 0.07); }
  gong() { [58, 87, 131, 174.6, 233, 311].forEach((f, i) => this.tone(f, f * 0.985, 4 - i * 0.45, 0.24 / (1 + i * 0.55), 'sine', 0, this.sfx, 0.012)); this.noise(1.2, 0.09, 'bandpass', 900, 300, 0.8); }
  domain() { if (!this.on) return; const t = this.ctx.currentTime; this.tone(74, 27, 3.4, 0.9, 'sine', t, this.sfx, 0.02); [55, 58.3, 82.4, 87.3, 116.5, 123.5].forEach((f, i) => this.tone(f, f * 0.94, 3.2 - i * 0.2, 0.13 / (1 + i * 0.3), 'sawtooth', t, this.rev, 0.7)); this.noise(1.3, 0.3, 'lowpass', 140, 2600, 2, t, this.sfx, 0, 1.0); }
  shatter() { if (!this.on) return; const t = this.ctx.currentTime; this.noise(0.5, 0.5, 'highpass', 2600, 7000, 0.8); this.tone(90, 34, 0.7, 0.7); for (let i = 0; i < 14; i++) { const f = 1800 + Math.random() * 4600; this.tone(f, f * 0.97, 0.25 + Math.random() * 0.5, 0.045, 'triangle', t + i * 0.035 + Math.random() * 0.03); } }
  taiko(v = 1, f = 78, t = 0, out = this.sfx) { this.tone(f * 2.1, f * 0.72, 0.42, 0.8 * v, 'sine', t, out); this.noise(0.035, 0.35 * v, 'lowpass', 2200, 500, 1, t, out); }
  pluck(m, t, v = 0.2) { // struna koto (Karplus przez harmoniczne)
    const f = mtof(m); [1, 2, 3, 4, 6].forEach((h, i) => this.tone(f * h * 1.006, f * h, 1.1 / (1 + i * 0.7), (v * [1, 0.6, 0.32, 0.2, 0.1][i]), i ? 'sine' : 'triangle', t, this.mus, 0.002)); this.noise(0.02, v * 0.5, 'bandpass', 2600, 1600, 2, t, this.mus);
  }
  win() { if (!this.on) return; const t = this.ctx.currentTime; [62, 67, 69, 74, 79, 81, 86].forEach((m, i) => this.pluck(m, t + i * 0.11, 0.3)); [50, 57, 62].forEach((m) => this.tone(mtof(m), mtof(m), 3, 0.12, 'triangle', t + 0.75)); this.taiko(1, 78, t + 0.75); this.taiko(0.7, 100, t + 1.05); this.taiko(1, 78, t + 1.2); }
  lose() { if (!this.on) return; const t = this.ctx.currentTime; [74, 70, 69, 63, 62, 50].forEach((m, i) => this.pluck(m, t + i * 0.3, 0.26)); }

  // level: 0 cisza/menu, 1..4 rosnące napięcie, 5 Domain Expansion
  _seq() {
    const C = this.ctx; if (C.state !== 'running') { this.nt = C.currentTime + 0.1; return; } if (this.nt < C.currentTime - 0.3) this.nt = C.currentTime + 0.05;
    const L = this.level, bpm = 118 + L * 7, d = 60 / bpm / 4, sc = [50, 51, 55, 57, 58, 62, 63, 67, 69, 70, 74, 75, 79];
    while (this.nt < C.currentTime + 0.2) {
      const s = this.beat++, b = s % 16, bar = Math.floor(s / 16), t = this.nt; this.nt += L === 0 ? d * 1.35 : d;
      if (L < 0) continue;
      if (L === 0) { if (b % 8 === 0 && Math.random() < 0.8) this.pluck(sc[[5, 7, 4, 8, 3, 9][(bar * 2 + b / 8) % 6]], t, 0.13); if (b === 0 && bar % 2 === 0) this.tone(mtof(38), mtof(38), 4, 0.09, 'triangle', t, this.mus, 0.8); continue; }
      const K = ['x...x..xx...x...', 'x..xx..xx..xx.x.', 'x..x..x.x..x.xx.', 'xx.xx.xxx.xx.xxx'][Math.min(3, L - 1)]; if (K[b] === 'x') this.taiko(b % 8 === 0 ? 0.75 : 0.42, b % 8 === 0 ? 66 : 92, t, this.mus);
      if (L > 1 ? b % 2 === 0 : b % 4 === 2) this.noise(0.035, b % 4 === 2 ? 0.09 : 0.045, 'highpass', 7000, 9000, 1, t, this.mus);
      if (L > 4 && b % 4 === 0) this.tone(mtof(b % 8 ? 27 : 26), mtof(25), d * 3.4, 0.17, 'sawtooth', t, this.mus); // domena: niski pomruk
      if (L > 2 && b % 4 === 2) this.tone(1250, 1180, 0.05, 0.05, 'square', t, this.mus);
      const root = [38, 38, 39, 38, 43, 43, 39, 37][bar % 8]; if (b % 4 === 0 || (L > 1 && b % 4 === 3)) this.tone(mtof(root), mtof(root) * 0.995, d * 2.2, 0.2, 'triangle', t, this.mus);
      const mel = [5, -1, 6, 5, -1, 4, 3, -1, 5, -1, 8, 7, -1, 6, 5, -1, 9, -1, 8, 7, 5, -1, 6, -1, 5, 4, -1, 3, 4, -1, 5, -1]; const n = mel[s % 32]; if (n >= 0 && (L > 1 || bar % 4 > 1)) this.pluck(sc[n] + (L > 3 && bar % 2 ? 12 : 0), t, 0.15);
      if (L > 2 && b % 2 === 1) this.pluck(sc[(s * 5) % 6] + 12, t, 0.05);
    }
  }
}
