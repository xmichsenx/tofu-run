import { t } from './i18n.js';
const $ = (i) => document.getElementById(i);
const re = (e, c) => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
export const ui = {
  $, show: (i, v = true) => ($(i).hidden = !v), cine: (v) => document.body.classList.toggle('cine', v),
  caption(k, shout = false) { const c = $('caption'); if (this._cap === k) return; this._cap = k; const t_ = k && t(k); c.classList.remove('on', 'shout', 'curse'); if (t_) { c.textContent = t_; if (shout) void c.offsetWidth, c.classList.add(shout === true ? 'shout' : shout); c.classList.add('on'); } },
  mass(r) { const p = r * 100; $('pct').textContent = p > 99.5 ? 100 : Math.max(0, Math.round(p)); $('gaugeFill').style.width = $('gaugeLag').style.width = p + '%'; $('mass').classList.toggle('low', r < 0.3); },
  bump() { re($('mass'), 'bump'); }, track(p) { p = Math.min(1, p) * 100; $('trackFill').style.width = p + '%'; $('trackTofu').style.left = p + '%'; },
  hit(f) { const h = $('hit'); h.textContent = '−' + Math.max(1, Math.round(f * 100)) + '%'; re(h, 'go'); },
  announce(s) { $('phase').textContent = s; re($('phase'), 'go'); }, phase(i) { this.announce(t('phases')[i]); },
  // przełącznik jest na ekranie startowym, w pauzie i na końcu gry
  domain(on, from, to) { document.querySelectorAll('[data-domain]').forEach((b) => b.setAttribute('aria-checked', String(on))); const m = $('trackDomain'); m.hidden = !on; m.style.left = from * 100 + '%'; m.style.width = (to - from) * 100 + '%'; },
  hint(k, id) { const h = $('hint'); if (!id) { h.classList.remove('on'); return; } h.innerHTML = k.map((e) => `<kbd>${e}</kbd>`).join('') + `<span>${t(id)}</span>`; h.classList.add('on'); },
  end(win, s, refresh = false) {
    this._end = [win, s];
    $('endTitle').textContent = t(win ? 'win' : 'lose');
    $('endText').textContent = t(win ? (s.ratio > 0.95 ? 'winClean' : 'winCut') : 'loseText');
    const m = Math.floor(s.time / 60), c = String(Math.floor(s.time % 60)).padStart(2, '0');
    const L = win ? [[t('sTofu'), Math.round(s.ratio * 100) + '%'], [t('sDodged'), s.dodged], [t('sTime'), `${m}:${c}`]] : [[t('sDist'), Math.round(s.progress * 100) + '%'], [t('sDodged'), s.dodged], [t('sBest'), Math.round(s.best * 100) + '%']];
    $('stats').innerHTML = L.map(([a, b]) => `<li><b>${b}</b>${a}</li>`).join(''); $('again').textContent = t(win ? 'again' : 'retry'); if (refresh) return; this.show('end'); $('again').focus({ preventScroll: true });
  },
  muteIcon(m) { $('mute').innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/>${m ? '<path d="m17 9 5 6m0-6-5 6"/>' : '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'}</svg>`; $('mute').setAttribute('aria-label', t(m ? 'unmute' : 'mute')); },
};
