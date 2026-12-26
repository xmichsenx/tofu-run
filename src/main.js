import * as THREE from 'three';
import './style.css';
import { ui } from './ui.js';
import { t as tr, lang, setLang, onLang } from './i18n.js';
import { Sound } from './audio.js';
import { Post } from './fx/post.js';
import { Particles } from './fx/particles.js';
import { Kitchen, BOARD } from './world/kitchen.js';
import { Chef } from './world/chef.js';
import { Tofu, repel } from './game/jelly.js';
import { Slashes, Director, DOMAIN } from './game/slashes.js';
import { intro, domain, lose, win } from './cutscenes.js';

const LEN = 1000, V0 = 10.6, V1 = 4.4, cl = (x, a, b) => Math.max(a, Math.min(b, x)), V = (x, y, z) => new THREE.Vector3(x, y, z);
const tick = () => new Promise((r) => setTimeout(r, 0));
const G = { state: 'load', time: 0, ts: 1, stop: 0, freeze: false, focusZ: 0, chefZ: -100, trauma: 0, camCut: true, repel, domOn: localStorage.getItem('tofu-domain') !== '0', dom: { k: 0, target: 0, active: false, done: false } };
window.__G = G;

const busy = () => document.body.classList.toggle('busy', !['load', 'title', 'pause', 'end'].includes(G.state));
async function boot() {
  setLang(lang, false); onLang(() => { ui.muteIcon(G.snd?.muted); if (G.state === 'end' && ui._end) ui.end(...ui._end, true); });
  await Promise.all([document.fonts.load('400 40px "Dela Gothic One"', 'Tofuść'), document.fonts.load('700 20px "Zen Kaku Gothic New"', 'ąż')]).catch(() => {});
  const canvas = ui.$('c'), renderer = (G.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false;
  G.scene = new THREE.Scene(); G.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 260); G.look = V(0, 1, 0); G.post = new Post(renderer); await tick();
  G.kitchen = new Kitchen(G.scene, renderer, LEN); await tick();
  G.chef = new Chef(); G.kitchen.stage.add(G.chef.root); G.chef.lids = 0.36; await tick();
  G.P = new Particles(G.scene, BOARD.half); G.slashes = new Slashes(G.scene, G.P); G.tofu = new Tofu(G.scene, BOARD); G.snd = new Sound(); ui.muteIcon(G.snd.muted);
  G.dir = new Director({ player, onPhase, onWave, windup: (s) => G.chef.strike(s.a, G.dom.active ? 0.24 : 0.42), launch });
  G.quality = 1; resize(); addEventListener('resize', resize); bind(); title();
  step(1 / 60); renderer.compile(G.scene, G.camera); step(1 / 60);
  ui.$('load').classList.add('out'); setTimeout(() => ui.show('load', false), 800);
  let last = performance.now(), acc = 0, n = 0;
  const loop = (now) => {
    requestAnimationFrame(loop); if (G.manual) return; const raw = (now - last) / 1000; last = now; if (raw <= 0) return;
    if (G.state !== 'pause') step(Math.min(raw, 1 / 24));
    if (raw < 0.2 && !document.hidden) { acc += raw; if (++n >= 80) { adapt((acc / n) * 1000); acc = n = 0; } }
  };
  requestAnimationFrame(loop);
}

// Automatyczna jakość: obniża rozdzielczość tylko wtedy, gdy to faktycznie przyspiesza grę.
const Q = { slow: 0, before: 0, locked: false };
function adapt(ms) {
  if (Q.locked) return;
  if (Q.before) { if (ms > Q.before * 0.9) { G.quality = Q.prev; G.post.ao = Q.ao; Q.locked = true; resize(); } Q.before = 0; Q.slow = 0; return; }
  if (ms < 20) { Q.slow = 0; return; }
  if (++Q.slow >= 2 && G.quality > 0.5) { Q.before = ms; Q.prev = G.quality; Q.ao = G.post.ao; G.quality -= 0.18; if (G.quality < 0.7) G.post.ao = false; resize(); }
}

function resize() {
  const w = innerWidth, h = innerHeight, cap = Math.sqrt((2560 * 1440) / (w * h)), pr = Math.min(devicePixelRatio, 2, Math.max(0.75, cap)) * G.quality; G.renderer.setPixelRatio(pr); G.renderer.setSize(w, h, false);
  const s = G.renderer.getDrawingBufferSize(new THREE.Vector2()); G.post.size(s.x, s.y); G.P.glow.mat.uniforms.h.value = s.y; G.camera.aspect = w / h; G.camera.updateProjectionMatrix();
}

// ───────── kamera ─────────
G.shake = (a) => (G.trauma = Math.min(1, G.trauma + a));
G.setCam = (p, l, fov, focus, ap = 0) => { G.cam = { pos: p.clone(), look: l.clone(), fov, focus: focus ?? p.distanceTo(l), ap }; };
G.gameCam = () => {
  const t = G.tofu, z = t.pos[2], x = t.pos[0], far = cl((66 - (z - G.chefZ)) / 50, 0, 1), tall = innerWidth < innerHeight ? 1 : 0;
  return { pos: V(x * 0.62, 2.5 + far * 0.1, z + 4.7 + tall * 1.5), look: V(x * 0.5, 1.25 + far * 2.4, z - 7), fov: 56 + tall * 12 };
};
function applyCam(dt) {
  const c = G.cam, k = G.camera; if (!c) return; G.trauma = Math.max(0, G.trauma - dt * 1.9); const s = G.trauma ** 2, t = G.time, hand = G.cine ? 0.012 : 0.004, n = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 1.7 + b * 2.3) * 0.4, d = c.pos.distanceTo(c.look);
  k.position.copy(c.pos); k.position.x += n(1.1, 1) * hand + n(47, 2) * s * 0.28; k.position.y += n(0.9, 4) * hand + n(53, 5) * s * 0.28;
  k.position.y = Math.max(k.position.y, -0.6); k.lookAt(c.look.x + n(0.8, 7) * hand * d * 0.25, c.look.y + n(0.7, 9) * hand * d * 0.25, c.look.z); k.rotation.z += n(41, 3) * s * 0.03;
  const f = innerWidth < innerHeight && G.cine ? c.fov * 1.45 : c.fov; if (Math.abs(k.fov - f) > 0.01) { k.fov = f; k.updateProjectionMatrix(); }
  G.post.p.focus = c.focus; G.post.p.ap = c.ap * 2.2;
}

// ───────── przebieg ─────────
function endCine() { G.cine?.abort?.(); G.cine = null; }
function clearRun() { endCine(); domainOff(); G.dom.done = false; G.kitchen.light('game'); G.tofu.reset(); G.slashes.clear(); G.dir.reset(); G.ts = 1; G.stop = 0; G.freeze = G.freezeRun = false; G.runNow = false; G.extra = null; G.stats = { time: 0, dodged: 0, cuts: 0 }; G.hRef = 1; G.wRef = 1; G.speed = 0; G.vx = 0; Object.assign(G.post.p, { flash: 0, impact: 0, fade: 0, speed: 0 }); G.post.p.tint.setRGB(1, 1, 1); G.kitchen.redK = 1; ui.show('end', false); ui.show('hud', false); ui.show('pause', false); ui.caption(''); ui.hint(); }
function title() { clearRun(); G.state = 'title'; ui.show('title'); ui.cine(false); G.tofu.placeAt(0, 0, 0, Math.PI - 0.25); G.focusZ = 0; G.chefZ = -62; G.snd.level = 0; }
function start(skip) { G.snd.start(); clearRun(); ui.show('title', false); G.snd.level = 0; if (skip) return play(); G.state = 'intro'; ui.cine(true); ui.show('skip'); G.cine = intro(G, () => play(true)); }
function play(cont) {
  if (!cont) { endCine(); G.kitchen.light('game'); G.tofu.reset(); G.tofu.placeAt(0, 0, 0, 0); } else G.cine = null;
  ui.cine(false); ui.show('skip', false); ui.show('hud'); ui.mass(1); ui.track(0); G.state = 'play'; G.runNow = true; G.tofu.face.fear = 0.4; G.chef.pose = 'ready'; G.chef.lids = 0.36; G.chef.glow = 1; G.chef.look.set(0, -0.15, 0); G.snd.level = 1; G.post.p.fade = 0; G.freeze = false;
}
function best(p) { const b = Math.max(p, +(localStorage.getItem('tofu-best-3') || 0)); localStorage.setItem('tofu-best-3', b); return b; } // numer w kluczu rośnie, gdy zmienia się długość deski

// ───────── Domain Expansion ─────────
const DOM = G.dom;
function setDom(k) { DOM.k = k; G.kitchen.domain(k); G.chef.setDemon(k); }
function grade(p) { const q = cl((p - 0.74) / 0.08, 0, 1), k = DOM.k, pp = G.post.p; pp.tint.setRGB(1 + 0.12 * q + 0.1 * k, 1 - 0.1 * q - 0.12 * k, 1 - 0.13 * q - 0.12 * k); G.kitchen.redK = 1 + 3 * q; pp.ca = 0.004 + 0.004 * q + 0.005 * k; pp.speed = 0.16 + 0.3 * p + 0.12 * k; }
function startDomain() { G.state = 'domain'; DOM.done = true; G.dir.domain(true); G.slashes.list.forEach((s) => (s.dead = true)); ui.show('hud', false); ui.hint(); ui.cine(true); ui.show('skip'); G.post.p.speed = 0; G.cine = domain(G, fightDomain); G.cine.update(0); }
function fightDomain() { G.cine = G.cam = null; ui.cine(false); ui.show('skip', false); ui.show('hud'); DOM.target = 1; setDom(1); DOM.active = true; G.snd.level = 5; G.state = 'play'; }
function endDomain() { DOM.active = false; DOM.target = 0; G.dir.domain(false); G.slashes.list.forEach((s) => (s.dead = true)); G.chef.lids = 0.36; G.snd.level = Math.min(4, 1 + G.dir.phase); G.snd.shatter(); if (!calm) G.post.p.flash = 0.45; G.shake(0.5); ui.announce(tr('d3')); }
function domainOff() { if (DOM.k > 0) G.post.p.tint.setRGB(1, 1, 1); DOM.active = false; DOM.target = 0; setDom(0); G.chef.lids = 0.36; }
function domainStep(p) {
  if (DOM.active) { if (p >= DOMAIN.to || !G.domOn) endDomain(); return; }
  const near = G.domOn && !DOM.done && p < DOMAIN.from + 0.02; G.dir.hold = near && p > DOMAIN.from - 0.02; if (near && p >= DOMAIN.from) startDomain(); // tuż przed domeną kucharz milknie, żeby deska była czysta
}
function setDomain(on) { G.domOn = on; localStorage.setItem('tofu-domain', on ? '1' : '0'); ui.domain(on, DOMAIN.from, DOMAIN.to); }
function doLose() { G.state = 'lose'; ui.show('hud', false); ui.cine(true); ui.hint(); ui.show('skip'); const s = G.stats; s.progress = progress(); s.best = best(s.progress); G.cine = lose(G, () => { ui.show('skip', false); ui.cine(false); G.state = 'end'; ui.end(false, s); }); }
function doWin() { G.state = 'win'; ui.show('hud', false); ui.cine(true); ui.hint(); ui.show('skip'); const s = G.stats; s.ratio = G.tofu.ratio; s.progress = 1; best(1); domainOff(); G.kitchen.redK = 0; G.post.p.tint.setRGB(1, 1, 1); G.cine = win(G, () => { ui.show('skip', false); ui.cine(false); G.state = 'end'; ui.end(true, s); }); }
function skipCine() { if (!G.cine) return; if (G.state === 'intro') return play(); if (G.state === 'domain') { endCine(); return fightDomain(); } if (G.cine.i === G.cine.shots.length - 1) return G.cine.next(); while (G.cine && !G.cine.done && G.cine.i < G.cine.shots.length - 1) { G.cine.next(); } }
G.useGameChef = () => { const z = G.tofu.pos[2]; G.focusZ = z; G.chefZ = z - dist(LEN + z); };
const dist = (r) => 8 + 66 * (1 - Math.exp(-Math.max(0, r) / 66)), progress = () => cl(-G.tofu.pos[2] / LEN, 0, 1);

function player() { const t = G.tofu; return { x: t.pos[0], lead: cl(t.pos[0] + t.body.vel[0] * 0.12, -2.65, 2.65), w: G.wRef, h: G.hRef }; }
function onPhase(k) { G.snd.level = Math.min(4, 1 + k); if (k) { ui.phase(k); G.snd.gong(); } }
const HINT = { vAim: [['←', '→'], 'hSide'], low: [['↑'], 'hJump'], high: [['↓'], 'hDuck'], diag: [['←', '→'], 'hSide'] }, seen = {};
function onWave(name, T) { if (HINT[name] && !seen[name]) { seen[name] = 1; ui.hint(...HINT[name]); clearTimeout(G.ht); G.ht = setTimeout(() => ui.hint(), T * 1000 + 500); } }
function launch(s) { const z = G.chefZ + 9, d = G.tofu.pos[2] - z, v = cl(d / s.T - G.speed, 24, 90); G.slashes.spawn({ cx: s.x, cy: s.y, z, ang: s.a, half: s.h, v, rot: s.rot, dx: s.dx, ghost: true, see: s.see ?? (DOM.active ? DOMAIN.see : 1.0 - 0.3 * progress()) }); G.snd.launch(cl(s.x / 4, -1, 1)); }
function onCross(s) {
  if (G.state !== 'play') return; const r = G.tofu.testLine(s.cx, s.cy, s.ang, s.half), pan = cl((s.cx - G.tofu.pos[0]) / 3, -1, 1);
  if (!r.hit) { G.stats.dodged++; G.snd.whoosh(pan, r.gap < 0.4 ? 1.3 : 0.6); if (r.gap < 0.35) G.shake(0.22); return; }
  const n = [-Math.sin(s.ang), Math.cos(s.ang), 0], c = [...G.tofu.pos], f = G.tofu.slice(n, n[0] * s.cx + n[1] * s.cy); if (!f) { G.snd.whoosh(pan, 1.2); return; }
  G.stats.cuts++; G.snd.slice(1); G.P.cut(c, n, Math.cbrt(f + 0.2), 0.7 + f); G.shake(0.45 + f); G.stop = 0.1; G.slowT = 0.35; if (f > 0.08 && G.time - (G.lastImp ?? -9) > 1 && !calm) { G.post.p.impact = 1; G.impT = 0.05; G.lastImp = G.time; } ui.mass(G.tofu.ratio); ui.bump(); ui.hit(f); G.tofu.face.fear = 1;
  if (document.body.classList.contains('touch')) navigator.vibrate?.(60);
  if (G.tofu.ratio <= 0.1) doLose();
}

const calm = (G.calm = matchMedia('(prefers-reduced-motion: reduce)').matches), K = {}; let touchX = null;
function runStep(dt) {
  const t = G.tofu, I = t.input, z = t.pos[2], r = LEN + z, p = progress(); G.stats.time += dt; G.speed += ((V0 + V1 * p) - G.speed) * Math.min(1, dt * 2.2);
  let ix = (K.right ? 1 : 0) - (K.left ? 1 : 0); G.vx += (ix * 8.8 - G.vx) * Math.min(1, dt * 22); if (touchX !== null) G.vx = cl((touchX - t.pos[0]) * 12, -9.5, 9.5);
  const lim = 2.98 - Math.min(0.5, t.ext.w / 2), x = t.pos[0]; if (x > lim) G.vx = Math.min(G.vx, (lim - x) * 14); if (x < -lim) G.vx = Math.max(G.vx, (-lim - x) * 14);
  I.drive = true; I.vx = G.vx; I.vz = -G.speed; I.duck = !!K.down;
  if (t.body.contacts > 0 && Math.abs(t.actV - 1) < 0.06) G.hRef += (Math.min(1.05, t.ext.h) - G.hRef) * Math.min(1, dt * 6), G.wRef += (Math.min(1.1, t.ext.w) - G.wRef) * Math.min(1, dt * 6);
  G.focusZ = z; G.chefZ = z - dist(r); G.dir.update(dt, p, r); t.face.fear += (0.35 + 0.3 * p - t.face.fear) * dt * 1.5; ui.track(p);
  grade(p);
  const e = t.events ?? {}; if (e.land) { G.snd.land(cl(e.land / 7, 0.25, 1)); if (e.land > 4.5) G.P.splash(t.pos[0], 0, t.pos[2], 9, 1.9, 0.035); } if (e.jump) G.snd.jump(); if (e.step) G.snd.step();
  if (r < 7.5) return doWin(); domainStep(p);
}

function step(rdt) {
  busy();
  G.time += rdt; const pp = G.post.p; pp.flash = Math.max(0, pp.flash - rdt * 2.2); if (G.impT !== undefined) { G.impT -= rdt; if (G.impT <= 0) { pp.impact = 0; G.impT = undefined; } }
  let ts = G.ts; if (G.state === 'play') { G.stop -= rdt; G.slowT = (G.slowT ?? 0) - rdt; ts = G.stop > 0 ? 0.04 : G.slowT > 0 ? 0.45 : 1; } if (G.state !== 'play') pp.ca = 0.004;
  const dt = rdt * ts; G.dt = dt;
  if (G.state === 'title') { G.setCam(V(-1.55 + Math.sin(G.time * 0.3) * 0.12, 1.15, 4.1), V(innerWidth < innerHeight ? 0 : -1.05, innerWidth < innerHeight ? 0.1 : 0.95, 0), 40, 4.1, 0.34); G.idle = (G.idle ?? 3) - rdt; if (G.idle < 0) { G.idle = 2.5 + Math.random() * 3; Math.random() < 0.5 ? G.tofu.body.addVelocity((Math.random() - 0.5) * 2, 2.6, 0) : G.tofu.body.poke(...G.tofu.pos, 2.5, 0, 0, 0.6); } }
  if (G.cine && !G.cine.done) G.cine.update(rdt); else if (G.cine?.hold) { G.holdT = (G.holdT ?? 0) + rdt; G.cine.hold(G.holdT, rdt); }
  if (G.state !== 'end') G.holdT = 0;
  if (DOM.k !== DOM.target) { const d = rdt * (DOM.target ? 1 : 1.8); setDom(DOM.target ? Math.min(1, DOM.k + d) : Math.max(0, DOM.k - d)); }
  if (DOM.k > 0.3) for (let i = 0; i < 3; i++) G.P.glow.emit((Math.random() - 0.5) * 18, Math.random() * 5 - 0.5, G.focusZ + 3 - Math.random() * 26, (Math.random() - 0.5) * 0.8, 1 + Math.random() * 1.8, 1, { l: 1.4 + Math.random(), s: 0.05 + Math.random() * 0.05, c: [4, 0.6, 0.15] });
  if (G.state === 'play') runStep(dt); else if (G.runNow && (G.state === 'intro' || (G.state === 'domain' && !G.freeze))) { G.speed += (V0 + V1 * progress() - G.speed) * Math.min(1, rdt * 2.2); Object.assign(G.tofu.input, { drive: true, vx: 0, vz: -G.speed }); G.useGameChef(); }
  if (!G.freeze) G.tofu.update(dt, G.time); G.tofu.updateOffcuts(dt, G.focusZ + 16); G.extra?.(dt);
  G.slashes.update(dt, G.tofu.pos[2], G.state === 'play' ? G.speed : 0, onCross, rdt); G.P.update(dt); if (Math.random() < 0.3) G.P.dust(0, 0.5, G.focusZ - 4, 8);
  G.chef.update(dt); G.kitchen.update(dt, G.focusZ, G.chefZ, G.time, G.camCut); G.camCut = false;
  if (G.state === 'play') { const g = G.gameCam(); const c = G.cam; if (c && !c.cine) { c.pos.x += (g.pos.x - c.pos.x) * Math.min(1, dt * 9); c.look.x += (g.look.x - c.look.x) * Math.min(1, dt * 8); g.pos.x = c.pos.x; g.look.x = c.look.x; } G.setCam(g.pos, g.look, g.fov, 7, 0.0); }
  applyCam(rdt); G.renderer.info.reset(); G.post.render(G.scene, G.camera, G.time);
}
G.step = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) step(dt); };
Object.assign(G, { title, start, play, doLose, doWin, skipCine, setDomain, domainOff, K, LEN, resize });

function bind() {
  const map = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down' };
  const pause = (v) => { if (v && G.state === 'play') { G.state = 'pause'; busy(); ui.show('pause'); ui.$('resume').focus(); G.snd.pause(true); for (const k in K) K[k] = false; } else if (!v && G.state === 'pause') { G.state = 'play'; ui.show('pause', false); G.snd.pause(false); } };
  addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'KeyP') { if (G.cine && !G.cine.done) return skipCine(); return pause(G.state === 'play'); } if (e.code === 'KeyM') return ui.muteIcon(G.snd.mute()); const k = map[e.code]; if (!k || G.state !== 'play') return; e.preventDefault(); if (k === 'up' && !e.repeat) G.tofu.jump(); if (k === 'down' && !e.repeat) { G.tofu.duckT = 0.42; G.snd.duck(); } K[k] = true; });
  addEventListener('keyup', (e) => { const k = map[e.code]; if (k) K[k] = false; }); addEventListener('blur', () => pause(true)); document.addEventListener('visibilitychange', () => document.hidden && pause(true));
  ui.$('play').onclick = () => start(false); ui.$('again').onclick = () => start(true); ui.$('skip').onclick = skipCine; ui.$('resume').onclick = () => pause(false); ui.$('mute').onclick = (e) => { ui.muteIcon(G.snd.mute()); e.currentTarget.blur(); };
  setDomain(G.domOn); document.querySelectorAll('[data-domain]').forEach((b) => (b.onclick = () => setDomain(!G.domOn)));
  document.querySelectorAll('[data-lang]').forEach((b) => (b.onclick = () => { setLang(b.dataset.lang); b.blur(); }));
  const c = ui.$('c'), ray = new THREE.Raycaster(); let s = null;
  c.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') document.body.classList.add('touch');
    if (G.state === 'title') { ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), G.camera); G.tofu.jelly.mesh.geometry.computeBoundingSphere(); const h = ray.intersectObject(G.tofu.jelly.mesh)[0]; if (h) { const d = ray.ray.direction; G.tofu.body.poke(h.point.x, h.point.y, h.point.z, d.x * 11, d.y * 11, d.z * 11, 0.42); G.tofu.face.blink = 0; G.snd.on && G.snd.step(); } return; }
    if (G.state !== 'play') return; s = { x: e.clientX, y: e.clientY, tx: G.tofu.pos[0], used: false }; touchX = s.tx; c.setPointerCapture(e.pointerId);
  });
  c.addEventListener('pointermove', (e) => { if (!s) return; touchX = cl(s.tx + ((e.clientX - s.x) / innerWidth) * 9, -2.7, 2.7); const dy = e.clientY - s.y; if (!s.used && dy < -38) { s.used = true; G.tofu.jump(); } else if (!s.used && dy > 38) { s.used = true; K.down = true; G.tofu.duckT = 0.42; G.snd.duck(); } });
  const up = () => { s = null; touchX = null; K.down = false; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
}
boot().catch((e) => { console.error(e); ui.$('load').querySelector('p').textContent = tr('nogl'); });
