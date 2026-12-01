'use strict';
/* ============================================================
   FLIGHT DECK — shell: hangar, cockpit panels, strip, lower-DU
   panes, modals, lighting, embed mode, shortcuts, first flight.
   Displays (B), checklist/CDU/missions (C) and About/3D (D) plug
   in through the guarded window.X hooks in openAircraft()/frame().
   Until a module ships, the legacy fallbacks below keep it working.
   ============================================================ */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt0 = x => Math.round(x).toLocaleString('en-US');
/* module lookup: other streams declare `const X = ...` (not on window), so test with typeof */
const MODS = {
  Displays: () => typeof Displays !== 'undefined' ? Displays : null, ECL: () => typeof ECL !== 'undefined' ? ECL : null,
  CDU: () => typeof CDU !== 'undefined' ? CDU : null, About: () => typeof About !== 'undefined' ? About : null,
  View3D: () => typeof View3D !== 'undefined' ? View3D : null, Mission: () => typeof Mission !== 'undefined' ? Mission : null,
  Warn: () => typeof Warn !== 'undefined' ? Warn : null,
};
const has = (m, f) => { const o = MODS[m] && MODS[m](); return !!(o && typeof o[f] === 'function'); };

var UI = {   // var, so window.UI also works for other modules
  els: {}, area: '', inspect: false, chartK: 0, raf: 0, last: 0, run: null, openProc: 0,
  sound: false, volume: 2 / 3, volStep: 2, pane: 'ext', guideOpen: false, light: 'dusk', brt: 1, view: 'panel', keysOff: false,
  embed: (() => { try { return new URLSearchParams(location.search).has('embed') || window.self !== window.top; } catch (e) { return true; } })(),
};

/* ---------------- preferences (one key, storage may be blocked) ---------------- */
const Prefs = {
  all() { try { return JSON.parse(localStorage.getItem('fd_prefs') || '{}') || {}; } catch (e) { return {}; } },
  get(k, d) { const v = this.all()[k]; return v === undefined ? d : v; },
  set(k, v) { try { const p = this.all(); p[k] = v; localStorage.setItem('fd_prefs', JSON.stringify(p)); } catch (e) { } },
};
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };

/* ---------------- aircraft silhouette (home tiles + 2D outside view) ---------------- */
function planeSVG(sh, L) {
  L = L || {}; const blink = (per, dur, off = 0) => ((Date.now() / 1000 + off) % per) < dur;
  const eng = L.eng || [], P = [];
  const glow = (x, y, r, c, o = 1) => `<circle cx="${x}" cy="${y}" r="${r * 3}" fill="${c}" opacity="${0.25 * o}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`;
  let tipX, tipY, tailY;
  if (!sh.fighter) {
    tipX = 14; tipY = 131; tailY = 190;
    const f = 2 + 9 * (L.flap || 0), te = x => 112 + (100 - x) * 24 / 86;
    for (const m of [1, -1]) { const X = x => 100 - m * (100 - x); P.push(`<path class="fl" d="M${X(90)} ${te(90)} L${X(36)} ${te(36)} L${X(36)} ${te(36) + f} L${X(90)} ${te(90) + f}Z" fill="#8795a3"/>`);
      if (L.spd > 0.02) P.push(`<path d="M${X(84)} ${te(84) - 9} L${X(44)} ${te(44) - 9} L${X(44)} ${te(44) - 5} L${X(84)} ${te(84) - 5}Z" fill="#ffb020" opacity="${0.4 + 0.6 * L.spd}"/>`); }
    P.push(`<path class="pl" d="M100 78 L14 128 L14 136 L100 112 L186 136 L186 128Z"/><path class="pl" d="M100 166 L70 184 L70 189 L100 180 L130 189 L130 184Z"/><rect class="pl" x="92" y="10" width="16" height="180" rx="8"/>`);
    const xs = sh.n === 4 ? [48, 70, 130, 152] : [64, 136];
    xs.forEach((x, i) => { const y = 78 + Math.abs(100 - x) * 50 / 86, e = eng[i] || {}, t = clamp(Math.abs(e.thrPct || 0) / 100);
      if (e.lit) P.push(`<path d="M${x - 3} ${y + 9} L${x + 3} ${y + 9} L${x} ${y + 14 + 34 * t + (e.rev ? -60 * t : 0)}Z" fill="${e.rev ? '#4fd8ff' : '#ffd9a0'}" opacity="${0.35 + 0.5 * t}"/>`);
      P.push(`<rect class="en" x="${x - 4.5}" y="${y - 12}" width="9" height="21" rx="3" fill="${e.lit ? '#eef3f7' : '#9aa7b3'}" stroke="#39434d"/>`);
      if (e.stActive || e.starting) P.push(`<circle cx="${x}" cy="${y - 2}" r="8" fill="none" stroke="#4fd8ff" stroke-dasharray="3 3"/>`); });
  } else {
    tipX = 40; tipY = 134; tailY = 186;
    P.push(`<path class="pl" d="M100 66 L40 128 L40 140 L100 134 L160 140 L160 128Z"/><path class="pl" d="M100 150 L66 176 L66 184 L100 176 L134 184 L134 176Z"/><path class="pl" d="M100 8 C108 30 110 60 110 176 L90 176 C90 60 92 30 100 8Z"/>`);
    P.push(`<ellipse class="cn" cx="100" cy="44" rx="4.5" ry="12" fill="${L.canopy ? '#4fd8ff' : '#22303c'}" opacity=".9"/>`);
    const xs = sh.n === 2 ? [95, 105] : [100];
    xs.forEach((x, i) => { const e = eng[i] || {}, t = clamp((e.thrPct || 0) / 100);
      if (e.lit) P.push(`<path d="M${x - 4} 177 L${x + 4} 177 L${x} ${182 + 26 * t}Z" fill="${e.ab > 0.05 ? '#ff8a2a' : '#ffd9a0'}" opacity="${0.4 + 0.6 * t}"/>`);
      P.push(`<rect class="en" x="${x - 4}" y="170" width="8" height="8" rx="2" fill="${e.lit ? '#eef3f7' : '#6d7985'}" stroke="#39434d"/>`); });
  }
  const lt = L.lt || {};
  if (lt.land) for (const m of [1, -1]) P.push(`<path d="M${100 - m * 9} 84 L${100 - m * 26} 2 L${100 - m * 2} 2Z" fill="#fff" opacity=".22"/>`);
  if (lt.taxi) P.push(`<path d="M100 14 L88 0 L112 0Z" fill="#fff" opacity=".3"/>`);
  if (lt.wing) for (const m of [1, -1]) P.push(`<path d="M${100 - m * 8} 80 L${100 - m * 82} 124" stroke="#fff" stroke-width="3" opacity=".3"/>`);
  if (lt.logo) P.push(glow(100, 174, 4, '#fff', 0.8));
  if (lt.nav) P.push(glow(tipX, tipY, 2.4, '#ff3b30'), glow(200 - tipX, tipY, 2.4, '#30e060'), glow(100, tailY, 2, '#fff'));
  if (lt.strobe && blink(1.3, 0.08)) P.push(glow(tipX, tipY, 4, '#fff'), glow(200 - tipX, tipY, 4, '#fff'), glow(100, tailY, 4, '#fff'));
  if (lt.beacon && blink(1.1, 0.14, 0.4)) P.push(glow(100, 96, 4.5, '#ff3b30'));
  if (L.ext) P.push(`<path d="M92 40 C70 44 62 52 52 60" stroke="#ffb020" fill="none" stroke-width="1.5"/><rect x="40" y="56" width="14" height="9" rx="2" fill="#ffb020"/><text x="47" y="74" font-size="6" fill="#ffb020" text-anchor="middle" font-family="B612 Mono, monospace">GPU</text>`);
  if (L.air) P.push(`<path d="M108 120 C125 150 140 150 150 152" stroke="#4fd8ff" fill="none" stroke-width="1.5"/><rect x="148" y="148" width="14" height="9" rx="2" fill="#4fd8ff"/><text x="155" y="166" font-size="6" fill="#4fd8ff" text-anchor="middle" font-family="B612 Mono, monospace">AIR</text>`);
  return `<svg viewBox="0 0 200 200" aria-hidden="true">${P.join('')}</svg>`;
}

/* ---------------- HANGAR ---------------- */
const CATS = [['All', 'ALL'], ['Airliner', 'AIRLINERS'], ['Fighter', 'FIGHTERS']];
function pips(have, max) {
  const out = []; let left = have;
  for (let g = 0; g < Math.round(max / 3); g++) { let s = '<span class="pg">'; for (let i = 0; i < 3; i++) { s += `<i class="${left > 0 ? 'on' : ''}"></i>`; left--; } out.push(s + '</span>'); }
  return out.join('');
}
function renderHome(cat) {
  cat = cat || UI.cat || 'All'; UI.cat = cat;
  const rk = Mission.rank(), next = rk.next ? rk.next[0] : rk.t;
  $('#homerank').innerHTML = `<b>${esc(rk.name.toUpperCase())}</b><span class="pipbar" aria-hidden="true"><i style="width:${next ? Math.min(100, rk.t / next * 100) : 100}%"></i></span><span class="num">${rk.t}/${next}</span>`;
  $('#homerank').title = rk.next ? `${rk.next[0] - rk.t} more mission stars for ${rk.next[1]}` : 'Top rank';
  $('#filters').innerHTML = CATS.filter(c => c[0] === 'All' || ACLIST.some(a => a.cat === c[0])).map(([c, l]) => `<button class="sk${c === cat ? ' on' : ''}" aria-pressed="${c === cat}" data-cat="${c}">${l}</button>`).join('');
  $('#cards').innerHTML = ACLIST.filter(a => cat === 'All' || a.cat === cat).map(a => {
    const st = Mission.stars(a.id), mx = Mission.maxStars(a.id);
    return `<a class="tile bezel" href="#${a.id}" data-ac="${a.id}" aria-label="${esc(a.name)} — enter flight deck">
      <div class="ttop"><div class="tsil">${planeSVG(a.shape)}</div><div><div class="cat">${esc(a.cat.toUpperCase())} · ${esc(a.maker.toUpperCase())}</div><h2>${esc(a.name)}</h2><div class="sub">${esc(a.sub)}</div></div></div>
      <table class="spec">${a.specs.slice(0, 4).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>
      <div class="prog"><span>MISSIONS ${st}/${mx}</span><span class="pips" aria-hidden="true">${pips(st, mx)}</span></div>
      <span class="key key-go">ENTER FLIGHT DECK <span aria-hidden="true">▸</span></span></a>`;
  }).join('');
  $('#firstFlight').classList.toggle('fresh', !lsGet('fd_tut'));
}
$('#filters').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) renderHome(b.dataset.cat); });
$('#cards').addEventListener('click', e => { const c = e.target.closest('[data-ac]'); if (c && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); go(c.dataset.ac); } });
function tickUTC() { const d = new Date(); $('#utc').textContent = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`; }
tickUTC(); setInterval(tickUTC, 15000);

/* ---------------- ROUTING (embedded: replaceState so the host's Back button stays the host's) ---------------- */
function go(id) {
  const h = id ? '#' + id : '';
  if (UI.embed) { history.replaceState(null, '', location.pathname + location.search + h); route(); }
  else if ((location.hash || '') === h || (!id && location.hash === '#')) route();
  else location.hash = h;
}
window.addEventListener('hashchange', route);
function route() {
  const id = location.hash.slice(1).split('?')[0];
  closeMenu(); UI.closeModal();
  if (AC[id]) openAircraft(id);
  else {
    stopLoop(); View3D.stop(); Mission.reset(); Tut.stop();
    $('#sim').hidden = true; $('#home').hidden = false; document.documentElement.classList.remove('in-sim'); renderHome();
  }
  updateOpenFull();
}
function updateOpenFull() {
  const a = $('#openFull'); const q = new URLSearchParams(location.search); q.delete('embed');
  const qs = q.toString(); a.href = location.pathname + (qs ? '?' + qs : '') + location.hash; a.hidden = !UI.embed;
}

/* ---------------- COCKPIT BUILD ---------------- */
function ctlHTML(c) {
  let b = ''; const L = esc(c.label);
  if (c.t === 'pb') b = `<button class="pb" data-act="pb" aria-pressed="false" aria-label="${L}"><span class="lg s"></span><span class="lg p"></span></button>`;
  else if (c.t === 'sw' || c.t === 'rot') b = `<div class="${c.t}"><div class="knob" data-act="cyc" role="slider" tabindex="0" aria-label="${L}" aria-valuemin="0" aria-valuemax="${c.pos.length - 1}"><i></i></div><div class="poss">${c.pos.map(p => `<span class="pos" data-act="pos" data-v="${esc(p)}">${esc(p)}</span>`).join('')}</div></div>`;
  else if (c.t === 'num') b = `<div class="num"><button data-act="dec" aria-label="${L} down">−</button><span class="win" tabindex="0" role="spinbutton" aria-label="${L}"></span><button data-act="inc" aria-label="${L} up">+</button></div>`;
  else if (c.t === 'mom') b = `<button class="mom" data-act="mom">${esc(c.cap || 'PUSH')}</button>`;
  else if (c.t === 'ind') b = `<div class="indl">${esc(c.cap || c.label)}</div>`;
  else if (c.t === 'thr') {
    b = `<div class="thr"><div class="levs">${rng(c.n).map(i => `<label><em></em><input class="v" type="range" min="${c.rev && c.rev[i - 1] ? -1 : 0}" max="${c.max}" step="0.01" data-act="thr" data-i="${i - 1}" aria-label="${L} ${c.names ? c.names[i - 1] : i}"><b>${c.names ? c.names[i - 1] : i}</b></label>`).join('')}</div>
      <div class="dets">${c.det.map(([n, v]) => `<button data-act="det" data-v="${v}">${n}</button>`).join('')}</div>${c.n > 1 ? '<label class="link"><input type="checkbox" checked> move levers together</label>' : ''}</div>`;
  }
  return `<div class="ctl t-${c.t}${c.guard ? ' guarded' : ''}" data-id="${c.id}" title="${esc(c.d || '')}">${c.t === 'ind' ? '' : `<div class="lbl" data-info="1">${L}</div>`}${b}${c.guard ? '<div class="guard" data-act="guard" aria-hidden="true"></div>' : ''}</div>`;
}

const ackId = ev => { const sys = Sim.ac.sys; if (sys[ev] && Sim.C[sys[ev]]) return sys[ev]; if (Sim.C[ev]) return ev; const c = Object.values(Sim.C).find(x => x.ev === ev); return c ? c.id : null; };
function openAircraft(id) {
  const ac = Sim.load(id);
  $('#home').hidden = true; $('#sim').hidden = false; document.documentElement.classList.add('in-sim');
  $('#sim').className = ac.fam; setLight(UI.light, true);
  $('#acname').innerHTML = `<b>${esc(ac.name)}</b><small>${esc(ac.sub)}</small>`;
  $('#areas').innerHTML = ac.areas.map((a, i) => `<button class="sk" data-area="${esc(a.name)}" title="${i < 9 ? 'Key ' + (i + 1) : ''}">${esc(a.name)}</button>`).join('');
  $('#panels').innerHTML = ac.areas.map(a => `<div class="area" data-area="${esc(a.name)}" hidden>${a.groups.map(g => `<div class="grp"><h4>${esc(g.t)}</h4><div class="cs">${g.c.map(ctlHTML).join('')}</div></div>`).join('')}</div>`).join('');
  UI.els = {};
  for (const el of $$('#panels .ctl')) { UI.els[el.dataset.id] = el; el._s = el.querySelector('.lg.s'); el._p = el.querySelector('.lg.p'); el._k = el.querySelector('.knob i'); el._kn = el.querySelector('.knob'); el._w = el.querySelector('.win'); el._b = el.querySelector('.pb,.mom,.indl'); el._pos = [...el.querySelectorAll('.pos')]; el._r = [...el.querySelectorAll('input.v')]; el._e = [...el.querySelectorAll('.levs em')]; }
  showArea(ac.areas[0].name);
  $('#engTitle').textContent = ac.engTitle || 'ENGINE DISPLAY';
  UI.mwId = ackId('mw'); UI.mcId = ackId('mc');
  $('#annun-mw').hidden = !UI.mwId; $('#annun-mc').hidden = !UI.mcId;
  UI.run = null; UI.openProc = 0;
  Guide.build(); Mission.reset();
  UI.v3d = View3D.load(ac); $('#v3d').hidden = !UI.v3d; $('#v3dbar').hidden = !UI.v3d; $('#g-warn').innerHTML = Warn.html();
  if (UI.light === 'night' && has('View3D', 'setTod')) View3D.setTod(2);
  if (has('Displays', 'init')) Displays.init(ac);
  if (has('ECL', 'init')) ECL.init(ac);
  if (has('CDU', 'init')) CDU.init(ac);
  UI.guideOpen = false; UI.showPane('ext');
  $$('#panels, .du-body, #displays').forEach(el => el.scrollTop = 0);
  startLoop();
  Tut.onOpen(ac);
}
function showArea(name) {
  UI.area = name;
  $$('#areas button').forEach(b => { const on = b.dataset.area === name; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $$('#panels .area').forEach(a => a.hidden = a.dataset.area !== name);
}
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; $('#toasts').append(d); setTimeout(() => d.remove(), 4200); }
UI.toast = toast;
/** UI.announce(text) — polite screen-reader announcement without a visible toast */
UI.announce = t => { const r = $('#sr-live'); if (r) { r.textContent = ''; setTimeout(() => { r.textContent = t; }, 30); } };

function numFmt(c, v) {
  if (c.fmt) return c.fmt(v);
  let s = c.dec ? v.toFixed(c.dec) : String(v);
  if (c.pad) s = s.padStart(c.pad, '0');
  return s;
}
function numStep(c, dir, big) {
  let v = Sim.V[c.id];
  if (c.oct) { let x = parseInt(String(v), 8) + dir * (big ? 64 : 1); x = (x + 4096) % 4096; v = Number(x.toString(8)); }
  else { v = v + dir * c.step * (big ? 10 : 1); if (c.wrap) v = (v - c.min + (c.max - c.min + c.step)) % (c.max - c.min + c.step) + c.min; v = clamp(v, c.min, c.max); v = Math.round(v / c.step) * c.step; if (c.dec) v = +v.toFixed(c.dec); }
  return Sim.set(c.id, v);
}
const guardShut = ce => ce.classList.contains('guarded') && !ce.classList.contains('open');
function liftGuard(ce, open) { ce.classList.toggle('open', open); click(); }

$('#areas').addEventListener('click', e => { const b = e.target.closest('[data-area]'); if (b) showArea(b.dataset.area); });
$('#panels').addEventListener('click', e => {
  const ce = e.target.closest('.ctl'); if (!ce) return;
  const id = ce.dataset.id, c = Sim.C[id], V = Sim.V, a = e.target.closest('[data-act]');
  if (Mission.click(id)) return;
  if (e.target.closest('[data-info]') || UI.inspect) { Guide.show(id); return; }
  if (!a) return;
  if (a.dataset.act === 'guard') { liftGuard(ce, !ce.classList.contains('open')); return; }
  if (guardShut(ce)) { liftGuard(ce, true); return; }   // guarded: first activation lifts, second operates
  let r = null;
  switch (a.dataset.act) {
    case 'pb': r = Sim.set(id, !V[id]); break;
    case 'pos': r = Sim.set(id, a.dataset.v); spring(c); break;
    case 'cyc': { const i = c.pos.indexOf(V[id]); ce._dir = ce._dir || 1; let j = i + ce._dir; if (j < 0 || j >= c.pos.length) { ce._dir = -ce._dir; j = i + ce._dir; } r = Sim.set(id, c.pos[j]); spring(c); break; }
    case 'inc': r = numStep(c, 1, e.shiftKey); break;
    case 'dec': r = numStep(c, -1, e.shiftKey); break;
    case 'mom': Sim.press(id); break;
    case 'det': { const v = +a.dataset.v; r = Sim.set(id, V[id].map((_, i) => v < 0 && !(c.rev && c.rev[i]) ? 0 : v)); break; }
    default: return;
  }
  if (r) toast(r); else click();
  refresh();
});
/* keyboard: knobs step with arrows, Enter/Space cycles; numeric windows step with up/down */
$('#panels').addEventListener('keydown', e => {
  const ce = e.target.closest('.ctl'); if (!ce) return;
  const c = Sim.C[ce.dataset.id];
  const fwd = e.key === 'ArrowRight' || e.key === 'ArrowDown', back = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
  if (e.target.classList.contains('knob')) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.target.click(); return; }
    if (!fwd && !back) return;
    e.preventDefault();
    if (Mission.click(ce.dataset.id)) return;
    if (guardShut(ce)) { liftGuard(ce, true); return; }
    const i = c.pos.indexOf(Sim.V[c.id]), j = clamp(i + (fwd ? 1 : -1), 0, c.pos.length - 1);
    if (j !== i) { const r = Sim.set(c.id, c.pos[j]); spring(c); r ? toast(r) : click(); refresh(); }
  } else if (e.target.classList.contains('win')) {
    const up = e.key === 'ArrowUp' || e.key === 'ArrowRight', dn = e.key === 'ArrowDown' || e.key === 'ArrowLeft';
    if (!up && !dn) return; e.preventDefault();
    if (guardShut(ce)) { liftGuard(ce, true); return; }
    const r = numStep(c, up ? 1 : -1, e.shiftKey); if (r) toast(r); refresh();
  }
});
function spring(c) { if (c.spring && Sim.V[c.id] === c.spring[0]) setTimeout(() => { if (Sim.V[c.id] === c.spring[0]) Sim.V[c.id] = c.spring[1]; }, c.spring[2] || 700); }
$('#panels').addEventListener('input', e => {
  const r = e.target.closest('input.v'); if (!r) return;
  const ce = r.closest('.ctl'), id = ce.dataset.id, c = Sim.C[id], i = +r.dataset.i, v = +r.value;
  const link = ce.querySelector('.link input');
  const arr = Sim.V[id].map((x, j) => (j === i || (link && link.checked)) ? (v < 0 && !(c.rev && c.rev[j]) ? 0 : v) : x);
  Sim.set(id, arr);
});
/* wheel steps a numeric window only when it is focused or hovered for > 300 ms; otherwise the pane scrolls */
let hoverNum = null, hoverT = 0;
$('#panels').addEventListener('pointerover', e => { const w = e.target.closest('.num'); if (w !== hoverNum) { hoverNum = w; hoverT = performance.now(); } });
$('#panels').addEventListener('wheel', e => {
  const w = e.target.closest('.num'); if (!w) return;
  const armed = w.contains(document.activeElement) || (w === hoverNum && performance.now() - hoverT > 300);
  if (!armed) return; e.preventDefault();
  const c = Sim.C[w.closest('.ctl').dataset.id]; numStep(c, e.deltaY < 0 ? 1 : -1, e.shiftKey); refresh();
}, { passive: false });

/* ---------------- REFRESH CONTROLS ---------------- */
function setLg(el, lit, dimTxt) { const t = lit ? lit[0] : dimTxt || ''; if (el.textContent !== t) el.textContent = t; const cn = 'lg ' + (el === el.parentNode.firstChild ? 's' : 'p') + (lit ? ' lit c-' + lit[1] : ''); if (el.className !== cn) el.className = cn; }
function refresh() {
  const { S, V, C } = Sim, pwr = S.elec.dc, test = pwr && S.lampTest > 0, boe = Sim.ac.style === 'boeing';
  const sim = $('#sim'); if (sim.classList.contains('dc') !== !!pwr) sim.classList.toggle('dc', !!pwr);
  for (const id in UI.els) {
    const el = UI.els[id], c = C[id], v = V[id];
    if (c.t === 'pb') {
      let st = null, pos = null;
      const dimS = c.flt || c.av || (boe || c.nf ? '' : 'FAULT'), dimP = boe ? (c.onT || 'ON') : c.norm ? (c.offT || 'OFF') : (c.onT || 'ON');
      if (pwr) {
        if (S.fl[id] && dimS && c.flt !== '') st = [c.flt || 'FAULT', 'a'];
        else if (S.av[id]) st = [c.av || 'AVAIL', 'g'];
        else if (S.lamp[id]) st = [c.lampT || dimS || '●', S.lamp[id]];
        else if (boe && !v && c.flt && c.offFlt !== false && !c.av) st = [c.flt, 'a'];
        if (boe) pos = v ? [c.onT || 'ON', c.col || 'w'] : null;
        else pos = c.norm ? (v ? null : [c.offT || 'OFF', 'w']) : (v ? [c.onT || 'ON', c.col || 'b'] : null);
        if (test) { st = [dimS || '●', 'a']; pos = [dimP, 'w']; }
      }
      if (boe) { setLg(el._s, pos, dimP); setLg(el._p, st, dimS); } else { setLg(el._s, st, dimS); setLg(el._p, pos, dimP); }
      const cn = 'pb' + (v ? ' in' : '') + (pwr && S.lamp[id] === 'r' ? ' glow-r' : ''); if (el._b.className !== cn) { el._b.className = cn; el._b.setAttribute('aria-pressed', !!v); }
    } else if (c.t === 'sw' || c.t === 'rot') {
      const i = c.pos.indexOf(v), n = c.pos.length;
      if (el._kv === i) continue;
      el._kv = i;
      el._pos.forEach((p, j) => p.classList.toggle('on', j === i));
      if (c.t === 'sw') { const ang = n === 1 ? 0 : -28 + 56 * i / (n - 1); el._k.style.transform = `translateY(${ang * 0.28}px) scaleY(${ang === 0 ? 0.75 : 1}) rotate(${ang > 0 ? 180 : 0}deg)`; }
      else { const st = Math.min(42, 270 / (n - 1)); el._k.style.transform = `rotate(${-st * (n - 1) / 2 + st * i}deg)`; }
      el._kn.setAttribute('aria-valuenow', i); el._kn.setAttribute('aria-valuetext', v);
    } else if (c.t === 'num') {
      const t = numFmt(c, v); if (el._w.textContent !== t) { el._w.textContent = t; el._w.setAttribute('aria-valuetext', t); }
      el._w.classList.toggle('off', !pwr && !c.mech);
    } else if (c.t === 'mom' || c.t === 'ind') {
      let col = pwr ? (S.lamp[id] || (test ? (c.testCol || 'a') : '')) : '';
      const cn = (c.t === 'mom' ? 'mom' : 'indl') + (col ? ' lit-' + col : ''); if (el._b.className !== cn) el._b.className = cn;
    } else if (c.t === 'thr') {
      el._r.forEach((r, i) => { if (document.activeElement !== r && +r.value !== v[i]) r.value = v[i]; const t = c.lab ? c.lab(v[i]) : Math.round(v[i] * 100) + '%'; if (el._e[i].textContent !== t) el._e[i].textContent = t; });
    }
  }
}

/* ---------------- STRIP: elapsed time, master annunciators ---------------- */
const mmss = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function drawStrip() {
  const S = Sim.S, t = `ET ${mmss(S.t)} ×${S.rate}`, et = $('#et');
  if (et.textContent !== t) et.textContent = t;
}
function ackMaster() {
  const S = Sim.S, D = has('Displays', 'ack'); let any = false;
  if (S.mw) { D ? Displays.ack('w') : UI.mwId ? Sim.press(UI.mwId) : (S.mw = false); any = true; }
  if (S.mc) { D ? Displays.ack('c') : UI.mcId ? Sim.press(UI.mcId) : (S.mc = false); any = true; }
  if (any) refresh();
  return any;
}
// lamp clicks are handled by displays.js (Displays.ack); the shell only wires Space to the same action
const RATES = [1, 2, 5, 10];
function stepRate(d) { const S = Sim.S, i = clamp(RATES.indexOf(S.rate) + d, 0, RATES.length - 1); S.rate = RATES[i < 0 ? 0 : i]; drawStrip(); UI.announce(`Time ×${S.rate}`); }

function drawExt() {
  const { S, ac } = Sim;
  if (UI.pane !== 'ext') return;
  $('#ext-view').innerHTML = (UI.v3d ? '' : planeSVG(ac.shape, { eng: S.eng, lt: S.lt, flap: S.flap, spd: S.spd, ext: S.gnd.ext && (ac.sys.elec.ext || []).length, air: S.gnd.air, canopy: ac.canopy && ac.canopy(Sim.V) }))
    + `<div class="cap">PARKED · CHOCKS IN · ${Object.keys(S.lt).filter(k => S.lt[k]).length ? 'LIGHTS: ' + Object.keys(S.lt).filter(k => S.lt[k]).join(', ').toUpperCase() : 'EXTERIOR LIGHTS OFF'}</div>`;
}

/* ---------------- LOWER DU PANES + GUIDE ---------------- */
const guideDocked = () => innerWidth >= 1500;
function applyPane() {
  const docked = guideDocked(), p = UI.guideOpen && !docked ? 'guide' : UI.pane;
  $$('#du-lower .pane').forEach(el => el.classList.toggle('on', el.dataset.pane === p || (el.id === 'guide' && UI.guideOpen && docked)));
  $$('#duTabs .sk').forEach(b => { const on = b.dataset.pane === p; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  $('#duTabs [data-pane=guide]').hidden = docked;
  const sim = $('#sim'); sim.classList.toggle('gopen', UI.guideOpen); sim.classList.toggle('gdock', UI.guideOpen && docked);
  $('#guideBtn').classList.toggle('on', UI.guideOpen);
  $('#chkBtn').classList.toggle('on', p === 'chk'); $('#cduBtn').classList.toggle('on', p === 'cdu');
}
/** UI.showPane(name[, {reveal}]) — name: ext | sd | data | cdu | chk | guide. reveal also flips the phone view to DISPLAYS. */
UI.showPane = (name, o = {}) => {
  if (name === 'guide') { setGuide(true); if (o.reveal) setView('displays'); return; }
  const changed = UI.pane !== name; UI.pane = name;
  if (!guideDocked()) UI.guideOpen = false;
  applyPane();
  const pe = document.getElementById('pane-' + name); if (pe && changed) pe.scrollTop = 0;
  if (o.reveal) setView('displays');
};
function setGuide(b) { UI.guideOpen = !!b; applyPane(); }
addEventListener('resize', () => { if (!$('#sim').hidden) applyPane(); });
$('#duTabs').addEventListener('click', e => { const b = e.target.closest('[data-pane]'); if (b) UI.showPane(b.dataset.pane); });

function setView(v) {
  UI.view = v; $('#sim').dataset.view = v;
  $$('#viewSw [data-view]').forEach(b => { const on = b.dataset.view === v; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
}
$('#viewSw').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });

/** UI.locate(controlId) — switch to its area, scroll to it and pulse it (was Guide.locate). */
UI.locate = id => {
  const el = UI.els[id]; if (!el) return;
  showArea(Sim.loc[id].area); if (innerWidth < 860) setView('panel');
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); setTimeout(() => el.classList.remove('pulse'), 3600);
};

const Guide = {
  build() {
    const ac = Sim.ac;
    this.index = Object.values(Sim.C).map(c => ({ c, hay: (c.label + ' ' + Sim.loc[c.id].group + ' ' + Sim.loc[c.id].area + ' ' + (c.d || '') + ' ' + (c.pos || []).join(' ') + ' ' + (c.kw || '')).toLowerCase() }));
    $('#gsearch').value = ''; this.search(''); this.tab('find', true);
    $('#g-facts').innerHTML = `<div class="facts">${ac.facts.map(([h, rows]) => `<div class="gh">${h}</div>` + (typeof rows === 'string' ? `<p>${rows}</p>` : `<table>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>`)).join('')}
      <div class="gh">ABOUT THE MODEL</div><p>Start-up timing, spool speeds, temperatures, fuel flow and thrust come from a simplified model tuned by hand against publicly available figures for this engine type. Thrust falls with field elevation and above the flat-rating temperature; EGT rises with outside air temperature. Change OAT and elevation in the CDU and watch the numbers move. Real aircraft vary with engine age, bleed load and software standard.</p></div>`;
  },
  item(c, hl) {
    const L = Sim.loc[c.id];
    const state = c.t === 'thr' || c.t === 'mom' || c.t === 'ind' ? '' : `<span class="st">NOW: ${esc(c.t === 'pb' ? (Sim.V[c.id] ? 'IN / ON' : 'OUT / OFF') : c.t === 'num' ? numFmt(c, Sim.V[c.id]) : Sim.V[c.id])}</span>`;
    return `<div class="gi${hl ? ' hl' : ''}"><b>${esc(c.label)}</b><small>${esc(L.area)} › ${esc(L.group)}${c.guard ? ' · GUARDED' : ''}</small><p>${esc(c.d || 'No description.')}${c.pos ? `<br><span class="st">POSITIONS: ${c.pos.map(esc).join(' · ')}</span>` : ''}</p><button class="gbtn" data-loc="${c.id}">SHOW ME</button>${state}</div>`;
  },
  search(q) {
    q = q.trim().toLowerCase(); const ws = q.split(/\s+/).filter(Boolean);
    let res = this.index.filter(x => ws.every(w => x.hay.includes(w)));
    if (q) res.sort((a, b) => (b.c.label.toLowerCase().includes(q) - a.c.label.toLowerCase().includes(q)));
    const out = [];
    if (!q) { let last = ''; for (const x of res) { const L = Sim.loc[x.c.id], h = L.area + ' › ' + L.group; if (h !== last) { out.push(`<div class="gh">${esc(h)}</div>`); last = h; } out.push(`<div class="gi gi-row"><b>${esc(x.c.label)}</b><button class="gbtn" data-loc="${x.c.id}">SHOW</button><p>${esc(x.c.d || '')}</p></div>`); } }
    else out.push(`<div class="gh">${res.length} MATCH${res.length === 1 ? '' : 'ES'}</div>`, ...res.slice(0, 60).map(x => this.item(x.c)));
    $('#gresults').innerHTML = out.join('') || '<p class="pnote">Nothing found.</p>';
  },
  show(id) { this.open('find'); $('#gsearch').value = Sim.C[id].label; $('#gresults').innerHTML = `<div class="gh">SELECTED CONTROL</div>` + this.item(Sim.C[id], true) + `<button class="gbtn" id="gall">SHOW ALL CONTROLS</button>`; },
  open(tab, focus) { setGuide(true); if (innerWidth < 860) setView('displays'); if (tab) this.tab(tab, !focus); },
  tab(t, noFocus) { $$('#gtabs button').forEach(b => b.classList.toggle('on', b.dataset.g === t)); for (const k of ['find', 'warn', 'facts']) $('#g-' + k).hidden = k !== t; if (t === 'find' && !noFocus) setTimeout(() => $('#gsearch').focus(), 50); },
  locate: id => UI.locate(id),
  /* kept as forwarders for older callers; the checklist logic lives in ecl.js */
  stepDone: s => has('ECL', 'stepDone') && ECL.stepDone(s),
  doStep: s => has('ECL', 'doStep') && ECL.doStep(s),
};
$('#gsearch').addEventListener('input', e => Guide.search(e.target.value));
$('#gtabs').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) Guide.tab(b.dataset.g); });
$('#guide').addEventListener('click', e => {
  const t = e.target;
  if (t.id === 'gall') { $('#gsearch').value = ''; Guide.search(''); return; }
  const wn = t.closest('[data-warn]'); if (wn) { UI.setSound(true); Warn.play(wn.dataset.warn); return; }
  const loc = t.closest('[data-loc]'); if (loc) { UI.locate(loc.dataset.loc); }
});
$('#guideClose').onclick = () => setGuide(false);

/* ---------------- MODALS: one root, focus trapped, Esc closes, focus returns ---------------- */
const FOCUSABLE = 'button:not([disabled]):not([hidden]),a[href],input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';
UI._modal = null;
/** UI.modal(html, {label, onClose, cls}) → the dialog element */
UI.modal = (html, o = {}) => {
  const ov = $('#overlay'), prev = UI._modal;
  if (prev && prev.onClose) { const f = prev.onClose; prev.onClose = null; f(); }
  ov.innerHTML = `<div class="modal bezel ${o.cls || ''}" role="dialog" aria-modal="true" aria-label="${esc(o.label || 'Dialog')}" tabindex="-1"><button class="key mclose" data-close>CLOSE <kbd>ESC</kbd></button><div class="mbody">${html}</div></div>`;
  ov.hidden = false;
  UI._modal = { opener: prev ? prev.opener : document.activeElement, onClose: o.onClose };
  const box = ov.firstElementChild, first = box.querySelector('[data-autofocus]') || box.querySelector('.mbody ' + FOCUSABLE) || box.querySelector(FOCUSABLE);
  (first || box).focus({ preventScroll: true });
  return box;
};
UI.closeModal = () => {
  const ov = $('#overlay'); if (ov.hidden) return;
  ov.hidden = true; ov.innerHTML = '';
  const m = UI._modal; UI._modal = null;
  if (m && m.onClose) m.onClose();
  if (m && m.opener && document.contains(m.opener)) m.opener.focus({ preventScroll: true });
};
/** UI.confirm(text, {ok, cancel}) → Promise<bool>. Replaces native confirm(), which the site's iframe sandbox blocks. */
UI.confirm = (text, o = {}) => new Promise(res => {
  let done = false; const fin = v => { if (!done) { done = true; res(v); } };
  const box = UI.modal(`<p class="cfm">${esc(text)}</p><div class="mact"><button class="key" data-cfm="0">${esc(o.cancel || 'CANCEL')}</button><button class="key key-pri" data-cfm="1">${esc(o.ok || 'OK')}</button></div>`, { label: 'Confirm', cls: 'small', onClose: () => fin(false) });
  box.querySelector('[data-cfm="1"]').focus();
  box.addEventListener('click', e => { const b = e.target.closest('[data-cfm]'); if (b) { fin(b.dataset.cfm === '1'); UI.closeModal(); } });
});
$('#overlay').addEventListener('click', e => { if (e.target.id === 'overlay' || e.target.closest('[data-close]')) UI.closeModal(); });

const openLayer = () => !$('#overlay').hidden ? $('#overlay .modal') : null;
function trapTab(e, root) {
  const f = [...root.querySelectorAll(FOCUSABLE)].filter(x => x.offsetParent !== null); if (!f.length) { e.preventDefault(); return; }
  const a = f[0], z = f[f.length - 1];
  if (!root.contains(document.activeElement)) { e.preventDefault(); a.focus(); }
  else if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
  else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
}

/* ---------------- STRIP + MENU ACTIONS ---------------- */
function closeMenu() { const m = $('#moreMenu'); if (!m.hidden) { m.hidden = true; $('#moreBtn').setAttribute('aria-expanded', 'false'); } }
$('#moreBtn').onclick = e => { const m = $('#moreMenu'); m.hidden = !m.hidden; $('#moreBtn').setAttribute('aria-expanded', String(!m.hidden)); if (!m.hidden) m.querySelector('button:not([hidden])')?.focus({ preventScroll: true }); e.stopPropagation(); };
document.addEventListener('click', e => { if (!e.target.closest('.morewrap')) closeMenu(); });

const ACTIONS = {
  chk: () => { if (has('ECL', 'open')) ECL.open(ECL.current); UI.showPane('chk', { reveal: true }); },
  cdu: () => UI.showPane('cdu', { reveal: true }),
  msn: () => Mission.open(),
  guide: () => UI.guideOpen ? setGuide(false) : Guide.open(),
  snd: () => UI.setSound(!UI.sound),
  lt: () => setLight(LIGHTS[(LIGHTS.indexOf(UI.light) + 1) % 3]),
  inspect: () => { UI.inspect = !UI.inspect; $('#inspect').classList.toggle('on', UI.inspect); $('#inspect').setAttribute('aria-pressed', UI.inspect); document.body.classList.toggle('inspect', UI.inspect); toast(UI.inspect ? 'Inspect mode: click any control to read about it.' : 'Inspect mode off: controls operate again.'); },
  reset: () => UI.confirm('Reset this aircraft to cold and dark? Engines, power and every switch go back to their parked state.', { ok: 'RESET' }).then(ok => { if (ok) openAircraft(Sim.ac.id); }),
  keys: () => showKeys(),
  about: () => showAbout(),
  'brt-': () => setBrt(UI.brt - 0.1), 'brt+': () => setBrt(UI.brt + 0.1),
  'vol-': () => UI.setVolume(UI.volStep - 1), 'vol+': () => UI.setVolume(UI.volStep + 1),
  bestx: () => { $('#bestNote').hidden = true; Prefs.set('bestx', true); },
};
document.addEventListener('click', e => {
  if (e.target.closest('#v3dbar .cred')) { showAbout(); return; }
  const b = e.target.closest('[data-ui]'); if (!b || !ACTIONS[b.dataset.ui]) return;
  if (b.closest('#moreMenu') && !b.closest('.mrow')) closeMenu();
  ACTIONS[b.dataset.ui]();
});
$('#chkBtn').onclick = () => ACTIONS.chk();
$('#cduBtn').onclick = () => ACTIONS.cdu();
$('#guideBtn').onclick = () => ACTIONS.guide();
$('#missionBtn').onclick = () => ACTIONS.msn();
$('#snd').onclick = () => ACTIONS.snd();
$('#ltBtn').onclick = () => ACTIONS.lt();
$('#back').onclick = () => go('');
$('#firstFlight').onclick = () => Tut.start();

/* ---------------- LIGHTING + BRIGHTNESS ---------------- */
const LIGHTS = ['day', 'dusk', 'night'];
function setLight(l, quiet) {
  const was = UI.light; UI.light = l; $('#sim').dataset.light = l;
  $$('.ltVal').forEach(x => x.textContent = l.toUpperCase());
  if (!quiet) { Prefs.set('light', l); if (has('View3D', 'setTod') && Sim.ac) { if (l === 'night') View3D.setTod(2); else if (was === 'night') View3D.setTod(0); } }
}
function setBrt(v) { UI.brt = Math.round(clamp(v, 0.6, 1) * 10) / 10; document.documentElement.style.setProperty('--brt', UI.brt); $('#brtVal').textContent = Math.round(UI.brt * 100); Prefs.set('brt', UI.brt); }

/* ---------------- ABOUT + SHORTCUTS ---------------- */
function showAbout() {
  const body = has('About', 'html') ? About.html() : `<h2>Flight Deck</h2>
    <p>A ground systems simulator: six aircraft, a live model of their electrical, pneumatic, hydraulic, fuel and engine systems, and an outside view that follows the switches.</p>
    <p>Engine and systems behaviour is a simplified model tuned by hand against publicly available figures. It is a learning toy for enthusiasts, not a training device, and is not affiliated with or endorsed by any manufacturer. Display styling follows each family's conventions; it is not a reproduction of real display formats.</p>
    <h3>Credits</h3><p>3D aircraft models © FlightGear contributors, GPL-2.0; source files are in this repository's <code>models/</code> folder. Fonts: B612 and B612 Mono (SIL Open Font License 1.1). three.js (MIT).</p>`;
  UI.modal(has('About', 'html') ? body : `<div class="about">${body}</div>`, { label: 'About Flight Deck' });
}
const KEYS = [['1 – 9', 'Panel areas'], ['X  S  D', 'Lower display: EXT / SD / DATA'], ['E', 'CDU (setup unit)'], ['C', 'Checklist'], ['M', 'Missions'], ['G', 'Guide'], ['/', 'Find a control'], ['I', 'Inspect mode'], ['L', 'Panel lighting'], ['[  ]', 'Time acceleration'], ['Space', 'Acknowledge master warning / caution'], ['Esc', 'Close dialog, menu or guide'], ['?', 'This list'], ['Tab, arrows', 'Move to a switch or knob; arrows step it, Enter cycles']];
function showKeys() { UI.modal(`<h2>Keyboard shortcuts</h2><table class="keys">${KEYS.map(([k, d]) => `<tr><th><kbd>${esc(k)}</kbd></th><td>${esc(d)}</td></tr>`).join('')}</table><p class="pnote">Shortcuts pause while you type in a field or the CDU scratchpad.</p>`, { label: 'Keyboard shortcuts' }); }

/* ---------------- KEYBOARD ---------------- */
document.addEventListener('keydown', e => {
  const layer = openLayer(), tg = e.target instanceof Element ? e.target : document.body;
  if (e.key === 'Escape') {
    // only consume Esc when something inside is open, so a host dialog can still close
    if (!$('#overlay').hidden) { e.preventDefault(); UI.closeModal(); }
    else if (!$('#moreMenu').hidden) { e.preventDefault(); closeMenu(); $('#moreBtn').focus(); }
    else if (tg.matches('input,select,textarea')) { e.preventDefault(); tg.blur(); }
    else if (UI.guideOpen && !$('#sim').hidden) { e.preventDefault(); setGuide(false); }
    return;
  }
  if (e.key === 'Tab' && layer) { trapTab(e, layer); return; }
  if (layer || UI.keysOff || e.metaKey || e.ctrlKey || e.altKey) return;
  if (tg.matches('input,select,textarea,[contenteditable]') || tg.closest('#pane-cdu')) return;
  if (e.key === '?') { e.preventDefault(); showKeys(); return; }
  if ($('#sim').hidden) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === ' ') { if (tg.closest('button,a,[tabindex],.ctl')) return; if (ackMaster()) e.preventDefault(); return; }
  if (/^[1-9]$/.test(k)) { const a = Sim.ac.areas[+k - 1]; if (a) showArea(a.name); return; }
  const map = { x: () => UI.showPane('ext', { reveal: true }), s: () => UI.showPane('sd', { reveal: true }), d: () => UI.showPane('data', { reveal: true }), e: ACTIONS.cdu, c: ACTIONS.chk, m: ACTIONS.msn, g: ACTIONS.guide, i: ACTIONS.inspect, l: ACTIONS.lt, '[': () => stepRate(-1), ']': () => stepRate(1), '/': () => Guide.open('find', true) };
  if (map[k]) { e.preventDefault(); map[k](); }
});

/* ---------------- SOUND ---------------- */
/* Engine ambience. sounds.js (stream B) may define its own Snd with the same shape
   ({ctx, init, update, beep, mute}); this is the fallback. No AudioContext before a user gesture. */
if (typeof Snd === 'undefined') window.Snd = { ctx: null, master: null,
  init() { const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.master = C.createGain(); this.routed = has('Warn', 'out'); this.master.gain.value = this.routed ? 1 : UI.volume; this.master.connect(this.routed ? Warn.out() : C.destination);
    const len = C.sampleRate * 2, buf = C.createBuffer(1, len, C.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = C.createBufferSource(); src.buffer = buf; src.loop = true; this.f = C.createBiquadFilter(); this.f.type = 'bandpass'; this.f.Q.value = 0.6; this.g = C.createGain(); this.g.gain.value = 0; src.connect(this.f).connect(this.g).connect(this.master); src.start();
    this.o = C.createOscillator(); this.o.type = 'sawtooth'; this.og = C.createGain(); this.og.gain.value = 0; this.of = C.createBiquadFilter(); this.of.type = 'lowpass'; this.of.frequency.value = 2400; this.o.connect(this.of).connect(this.og).connect(this.master); this.o.start(); },
  update() { if (!UI.sound || !this.ctx) return; const S = Sim.S, t = this.ctx.currentTime; let nc = 0, p = 0; for (const e of S.eng) { nc = Math.max(nc, e.nc); p += Math.abs(e.thrPct) / 100; } p /= S.eng.length; const apu = S.apu.n / 100;
    this.f.frequency.setTargetAtTime(300 + 2600 * p + 400 * (nc / 100), t, 0.2); this.g.gain.setTargetAtTime(Math.min(0.5, 0.02 * apu + 0.05 * (nc / 100) + 0.4 * p), t, 0.2);
    this.o.frequency.setTargetAtTime(Math.max(40, nc > 3 ? 60 + nc * 14 : apu * 900), t, 0.2); this.og.gain.setTargetAtTime(nc > 3 ? 0.012 + 0.02 * (nc / 100) : apu * 0.012, t, 0.2); },
  beep(f, dur, n = 1) { if (!UI.sound || !this.ctx) return; for (let i = 0; i < n; i++) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime + i * (dur + 0.08); o.frequency.value = f; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(this.master || this.ctx.destination); o.start(t); o.stop(t + dur); } },
  setVolume(v) { if (this.master && !this.routed) this.master.gain.value = v; },
  mute() { if (this.ctx && this.g) { this.g.gain.value = 0; this.og.gain.value = 0; } } };
function click() { Snd.beep(1800, 0.025); }
/** UI.setSound(on) — the single place sound is switched. Creates the AudioContext only when turned on (a user gesture). */
UI.setSound = on => {
  on = !!on; UI.sound = on;
  if (on) { if (!Snd.ctx) Snd.init(); else if (Snd.ctx.state === 'suspended') Snd.ctx.resume(); }
  else { Snd.mute(); try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { } }
  const b = $('#snd'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); $$('.sndVal').forEach(x => x.textContent = on ? 'ON' : 'OFF');
  if (!UI.embed) Prefs.set('sound', on);
};
/** UI.setVolume(step 1..3) → UI.volume 0.33 / 0.67 / 1 */
UI.setVolume = step => { UI.volStep = clamp(Math.round(step), 1, 3); UI.volume = UI.volStep / 3; $('#volVal').textContent = UI.volStep; if (Snd.setVolume) Snd.setVolume(UI.volume); Prefs.set('vol', UI.volStep); };

/* ---------------- FIRST-FLIGHT TUTORIAL ---------------- */
const Tut = (() => {
  let i = -1, t0 = 0;
  const done = () => { lsSet('fd_tut', '1'); };
  const STEPS = [
    { t: 'This is the OVERHEAD panel, where a cold aircraft wakes up. Systems sit on painted plates; click a label to read about any control.', next: true, enter() { showArea(Sim.ac.areas[0].name); setView('panel'); } },
    { t: 'Switch BAT 1 on. It is pulsing on the ELEC plate.', enter() { UI.locate('bat1'); }, ok: () => Sim.V.bat1 === true },
    { t: 'The displays now have power. Watch the engine display come alive on the right.', next: true, enter() { if (innerWidth < 860) setView('displays'); }, ok: () => Sim.S.elec.dc && performance.now() - t0 > 2500 },
    { t: 'Open the checklist: press CHECKLIST in the strip, or C.', ok: () => UI.pane === 'chk' && !UI.guideOpen },
    { t: 'Run the first checklist, "Power up", yourself. Items tick as the aircraft really reaches each state.', enter() { if (has('ECL', 'open')) ECL.open(0); }, ok: () => has('ECL', 'progress') ? (p => p.done >= p.total)(ECL.progress(0)) : Sim.ac.procs[0].steps.every(s => Guide.stepDone(s)) },
  ];
  function render() {
    const c = $('#coach'); if (i < 0) { c.hidden = true; return; }
    const s = STEPS[i];
    c.innerHTML = `<span class="ctag">FIRST FLIGHT ${i + 1}/${STEPS.length}</span><span class="ctx">${esc(s.t)}</span><span class="cact">${s.next ? '<button class="key key-pri" data-tut="next">NEXT</button>' : ''}<button class="key" data-tut="skip">${i === STEPS.length - 1 ? 'CLOSE' : 'SKIP'}</button></span>`;
    c.hidden = false;
  }
  function stepTo(n) {
    i = n; t0 = performance.now();
    if (i >= STEPS.length) { done(); i = -1; render(); toast('First flight complete. The aircraft is yours: try Missions next.'); return; }
    STEPS[i].enter && STEPS[i].enter(); render();
  }
  $('#coach').addEventListener('click', e => { const b = e.target.closest('[data-tut]'); if (!b) return; if (b.dataset.tut === 'skip') { done(); stop(); } else stepTo(i + 1); });
  function stop() { i = -1; render(); }
  let pending = false;
  return {
    start() { pending = true; go('a350'); },
    onOpen(ac) { if (pending && ac.id === 'a350') { pending = false; stepTo(0); } else if (!pending) stop(); },
    tick() { if (i < 0) return; const s = STEPS[i]; if (s.ok && s.ok()) stepTo(i + 1); },
    stop, active: () => i >= 0,
  };
})();

/* ---------------- MAIN LOOP (rAF, 20 fps; pauses with the page) ---------------- */
const FRAME_MS = 50;
function frame(now) {
  UI.raf = requestAnimationFrame(frame);
  if (now - UI.last < FRAME_MS - 2) return;
  const dt = Math.min(0.5, (now - UI.last) / 1000); UI.last = now;
  Sim.tick(dt);
  const S = Sim.S;
  while (S.toasts.length) toast(S.toasts.shift());
  if (has('Warn', 'auto')) Warn.auto(S);
  if (has('Mission', 'tick')) Mission.tick();
  refresh(); drawStrip();
  if (has('Displays', 'draw')) Displays.draw();
  if (has('ECL', 'refresh')) ECL.refresh();
  if (has('CDU', 'draw')) CDU.draw();
  drawExt(); Tut.tick(); Snd.update();
}
function startLoop() { stopLoop(); UI.last = performance.now() - FRAME_MS; UI.raf = requestAnimationFrame(frame); }
function stopLoop() { cancelAnimationFrame(UI.raf); UI.raf = 0; Snd.mute(); }
function pageHidden() { if (!UI.raf) return; cancelAnimationFrame(UI.raf); UI.raf = -1; if (has('View3D', 'pause')) View3D.pause(); }
function pageShown() { if (UI.raf !== -1) return; UI.last = performance.now(); UI.raf = requestAnimationFrame(frame); if (has('View3D', 'resume')) View3D.resume(); }
document.addEventListener('visibilitychange', () => document.hidden ? pageHidden() : pageShown());
addEventListener('pagehide', pageHidden);
addEventListener('pageshow', pageShown);

/* ---------------- BOOT ---------------- */
setLight(Prefs.get('light', 'dusk'), true);
setBrt(Prefs.get('brt', 1));
UI.setVolume(Prefs.get('vol', 2));
setView('panel');
if (Prefs.get('bestx')) $('#bestNote').remove(); else $('#bestNote').hidden = false;
if (!UI.embed && Prefs.get('sound', false)) addEventListener('pointerdown', () => { if (!UI.sound) UI.setSound(true); }, { once: true });
route();
