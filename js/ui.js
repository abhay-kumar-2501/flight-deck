'use strict';
/* ============================================================
   FLIGHT DECK — user interface: hangar, cockpit panels,
   displays, live metrics and the guide drawer.
   ============================================================ */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt0 = x => Math.round(x).toLocaleString('en-US');
const UI = { els: {}, area: '', inspect: false, chartK: 0, timer: 0, last: 0, run: null, openProc: 0, sound: false };

/* ---------------- aircraft silhouette (home cards + live outside view) ---------------- */
function planeSVG(sh, L) {
  L = L || {}; const blink = (per, dur, off = 0) => ((Date.now() / 1000 + off) % per) < dur;
  const eng = L.eng || [], P = [];
  const glow = (x, y, r, c, o = 1) => `<circle cx="${x}" cy="${y}" r="${r * 3}" fill="${c}" opacity="${0.25 * o}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`;
  let tipX, tipY, tailY;
  if (!sh.fighter) {
    tipX = 14; tipY = 131; tailY = 190;
    const f = 2 + 9 * (L.flap || 0), te = x => 112 + (100 - x) * 24 / 86;
    for (const m of [1, -1]) { const X = x => 100 - m * (100 - x); P.push(`<path d="M${X(90)} ${te(90)} L${X(36)} ${te(36)} L${X(36)} ${te(36) + f} L${X(90)} ${te(90) + f}Z" fill="#8795a3"/>`);
      if (L.spd > 0.02) P.push(`<path d="M${X(84)} ${te(84) - 9} L${X(44)} ${te(44) - 9} L${X(44)} ${te(44) - 5} L${X(84)} ${te(84) - 5}Z" fill="#ffb020" opacity="${0.4 + 0.6 * L.spd}"/>`); }
    P.push(`<path class="pl" d="M100 78 L14 128 L14 136 L100 112 L186 136 L186 128Z"/><path class="pl" d="M100 166 L70 184 L70 189 L100 180 L130 189 L130 184Z"/><rect class="pl" x="92" y="10" width="16" height="180" rx="8"/>`);
    const xs = sh.n === 4 ? [48, 70, 130, 152] : [64, 136];
    xs.forEach((x, i) => { const y = 78 + Math.abs(100 - x) * 50 / 86, e = eng[i] || {}, t = clamp(Math.abs(e.thrPct || 0) / 100);
      if (e.lit) P.push(`<path d="M${x - 3} ${y + 9} L${x + 3} ${y + 9} L${x} ${y + 14 + 34 * t + (e.rev ? -60 * t : 0)}Z" fill="${e.rev ? '#4fd8ff' : '#ffd9a0'}" opacity="${0.35 + 0.5 * t}"/>`);
      P.push(`<rect x="${x - 4.5}" y="${y - 12}" width="9" height="21" rx="3" fill="${e.lit ? '#eef3f7' : '#9aa7b3'}" stroke="#39434d"/>`);
      if (e.stActive || e.starting) P.push(`<circle cx="${x}" cy="${y - 2}" r="8" fill="none" stroke="#4fd8ff" stroke-dasharray="3 3"/>`); });
  } else {
    tipX = 40; tipY = 134; tailY = 186;
    P.push(`<path class="pl" d="M100 66 L40 128 L40 140 L100 134 L160 140 L160 128Z"/><path class="pl" d="M100 150 L66 176 L66 184 L100 176 L134 184 L134 176Z"/><path class="pl" d="M100 8 C108 30 110 60 110 176 L90 176 C90 60 92 30 100 8Z"/>`);
    P.push(`<ellipse cx="100" cy="44" rx="4.5" ry="12" fill="${L.canopy ? '#4fd8ff' : '#22303c'}" opacity=".9"/>`);
    const xs = sh.n === 2 ? [95, 105] : [100];
    xs.forEach((x, i) => { const e = eng[i] || {}, t = clamp((e.thrPct || 0) / 100);
      if (e.lit) P.push(`<path d="M${x - 4} 177 L${x + 4} 177 L${x} ${182 + 26 * t}Z" fill="${e.ab > 0.05 ? '#ff8a2a' : '#ffd9a0'}" opacity="${0.4 + 0.6 * t}"/>`);
      P.push(`<rect x="${x - 4}" y="170" width="8" height="8" rx="2" fill="${e.lit ? '#eef3f7' : '#6d7985'}" stroke="#39434d"/>`); });
  }
  const lt = L.lt || {};
  if (lt.land) for (const m of [1, -1]) P.push(`<path d="M${100 - m * 9} 84 L${100 - m * 26} 2 L${100 - m * 2} 2Z" fill="#fff" opacity=".22"/>`);
  if (lt.taxi) P.push(`<path d="M100 14 L88 0 L112 0Z" fill="#fff" opacity=".3"/>`);
  if (lt.wing) for (const m of [1, -1]) P.push(`<path d="M${100 - m * 8} 80 L${100 - m * 82} 124" stroke="#fff" stroke-width="3" opacity=".3"/>`);
  if (lt.logo) P.push(glow(100, 174, 4, '#fff', 0.8));
  if (lt.nav) P.push(glow(tipX, tipY, 2.4, '#ff3b30'), glow(200 - tipX, tipY, 2.4, '#30e060'), glow(100, tailY, 2, '#fff'));
  if (lt.strobe && blink(1.3, 0.08)) P.push(glow(tipX, tipY, 4, '#fff'), glow(200 - tipX, tipY, 4, '#fff'), glow(100, tailY, 4, '#fff'));
  if (lt.beacon && blink(1.1, 0.14, 0.4)) P.push(glow(100, 96, 4.5, '#ff3b30'));
  if (L.ext) P.push(`<path d="M92 40 C70 44 62 52 52 60" stroke="#ffb020" fill="none" stroke-width="1.5"/><rect x="40" y="56" width="14" height="9" rx="2" fill="#ffb020"/><text x="47" y="74" font-size="6" fill="#ffb020" text-anchor="middle" font-family="monospace">GPU</text>`);
  if (L.air) P.push(`<path d="M108 120 C125 150 140 150 150 152" stroke="#4fd8ff" fill="none" stroke-width="1.5"/><rect x="148" y="148" width="14" height="9" rx="2" fill="#4fd8ff"/><text x="155" y="166" font-size="6" fill="#4fd8ff" text-anchor="middle" font-family="monospace">AIR</text>`);
  return `<svg viewBox="0 0 200 200">${P.join('')}</svg>`;
}

/* ---------------- HOME ---------------- */
function renderHome(cat) {
  const cats = ['All', ...new Set(ACLIST.map(a => a.cat))];
  cat = cat || 'All';
  const rk = Mission.rank(); $('#homerank').innerHTML = `Your rank: <b>${rk.name}</b> · ${rk.t} ★${rk.next ? ` · ${rk.next[0] - rk.t} more for ${rk.next[1]}` : ''}`;
  $('#filters').innerHTML = cats.map(c => `<button class="${c === cat ? 'on' : ''}" data-cat="${c}">${c}${c === 'All' ? '' : 's'}</button>`).join('');
  $('#cards').innerHTML = ACLIST.filter(a => cat === 'All' || a.cat === cat).map(a => `
    <div class="card" data-ac="${a.id}"><div class="top">${planeSVG(a.shape)}<div><div class="cat">${a.cat.toUpperCase()} · ${a.maker.toUpperCase()}</div><h2>${a.name}</h2><div class="sub">${a.sub}</div></div></div>
    <dl>${a.specs.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl><div class="cstars">★ ${Mission.stars(a.id)} / ${Mission.maxStars(a.id)} mission stars</div><button class="go">Enter cockpit ▸</button></div>`).join('');
}
$('#filters').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) renderHome(b.dataset.cat); });
$('#cards').addEventListener('click', e => { const c = e.target.closest('[data-ac]'); if (c) { location.hash = c.dataset.ac; } });
window.addEventListener('hashchange', route);
function route() {
  const id = location.hash.slice(1);
  if (AC[id]) openAircraft(id); else { stopLoop(); View3D.stop(); Mission.reset(); $('#sim').hidden = true; $('#home').hidden = false; renderHome(); }
}

/* ---------------- COCKPIT BUILD ---------------- */
function ctlHTML(c) {
  let b = '';
  if (c.t === 'pb') b = `<button class="pb" data-act="pb"><span class="lg s"></span><span class="lg p"></span></button>`;
  else if (c.t === 'sw' || c.t === 'rot') b = `<div class="${c.t}"><div class="knob" data-act="cyc"><i></i></div><div class="poss">${c.pos.map(p => `<span class="pos" data-act="pos" data-v="${esc(p)}">${esc(p)}</span>`).join('')}</div></div>`;
  else if (c.t === 'num') b = `<div class="num"><button data-act="dec">−</button><span class="win"></span><button data-act="inc">+</button></div>`;
  else if (c.t === 'mom') b = `<button class="mom" data-act="mom">${esc(c.cap || 'PUSH')}</button>`;
  else if (c.t === 'ind') b = `<div class="indl">${esc(c.cap || c.label)}</div>`;
  else if (c.t === 'thr') {
    b = `<div class="thr"><div class="levs">${rng(c.n).map(i => `<label><em></em><input class="v" type="range" min="${c.rev && c.rev[i - 1] ? -1 : 0}" max="${c.max}" step="0.01" data-act="thr" data-i="${i - 1}"><b>${c.names ? c.names[i - 1] : i}</b></label>`).join('')}</div>
      <div class="dets">${c.det.map(([n, v]) => `<button data-act="det" data-v="${v}">${n}</button>`).join('')}</div>${c.n > 1 ? '<label class="link"><input type="checkbox" checked> move levers together</label>' : ''}</div>`;
  }
  return `<div class="ctl t-${c.t}${c.guard ? ' guarded' : ''}" data-id="${c.id}" title="${esc(c.d || '')}">${c.t === 'ind' ? '' : `<div class="lbl" data-info="1">${esc(c.label)}</div>`}${b}${c.guard ? '<div class="guard" data-act="guard" title="Guarded — click to lift the guard">GUARD</div>' : ''}</div>`;
}

function openAircraft(id) {
  const ac = Sim.load(id);
  $('#home').hidden = true; $('#sim').hidden = false;
  $('#sim').className = ac.fam; setGuide(false);
  $('#acname').innerHTML = `${ac.name}<small>${ac.sub}</small>`;
  $('#areas').innerHTML = ac.areas.map(a => `<button data-area="${a.name}">${a.name}</button>`).join('');
  $('#panels').innerHTML = ac.areas.map(a => `<div class="area" data-area="${a.name}" hidden>${a.groups.map(g => `<div class="grp"><h4>${esc(g.t)}</h4><div class="cs">${g.c.map(ctlHTML).join('')}</div></div>`).join('')}</div>`).join('');
  UI.els = {};
  for (const el of $$('#panels .ctl')) { UI.els[el.dataset.id] = el; el._s = el.querySelector('.lg.s'); el._p = el.querySelector('.lg.p'); el._k = el.querySelector('.knob i'); el._w = el.querySelector('.win'); el._b = el.querySelector('.pb,.mom,.indl'); el._pos = [...el.querySelectorAll('.pos')]; el._r = [...el.querySelectorAll('input.v')]; el._e = [...el.querySelectorAll('.levs em')]; }
  showArea(ac.areas[0].name);
  $('#pageTabs').innerHTML = ac.pages.map(p => `<button data-page="${p}">${ac.pageNames?.[p] || p}</button>`).join('');
  $('#chartTabs').innerHTML = [ac.sys.eng.spec.fighter ? 'RPM' : 'N1', ac.egtName || 'EGT', 'THRUST', 'FUEL FLOW'].map((n, i) => `<button data-ck="${i}">${n}</button>`).join('');
  $('#engTitle').textContent = ac.engTitle || 'ENGINE DISPLAY';
  $('#airwrap').hidden = !ac.sys.bleed; $('#ext').parentElement.hidden = !(ac.sys.elec.ext || []).length;
  $('#oat').value = 15; $('#elev').value = 0; $('#fuelpct').value = 45; $('#fuelpctv').textContent = '45%'; $('#rate').value = '1'; $('#ext').checked = true; $('#air').checked = false;
  UI.run = null; UI.openProc = 0;
  Guide.build(); Mission.reset();
  UI.v3d = View3D.load(ac); $('#v3d').hidden = !UI.v3d; $('#v3dbar').hidden = !UI.v3d; $('#g-warn').innerHTML = Warn.html();
  startLoop();
}
function showArea(name) {
  UI.area = name;
  $$('#areas button').forEach(b => b.classList.toggle('on', b.dataset.area === name));
  $$('#panels .area').forEach(a => a.hidden = a.dataset.area !== name);
}
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; $('#toasts').append(d); setTimeout(() => d.remove(), 4200); }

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

$('#areas').addEventListener('click', e => { const b = e.target.closest('[data-area]'); if (b) showArea(b.dataset.area); });
$('#panels').addEventListener('click', e => {
  const ce = e.target.closest('.ctl'); if (!ce) return;
  const id = ce.dataset.id, c = Sim.C[id], V = Sim.V, a = e.target.closest('[data-act]');
  if (Mission.click(id)) return;
  if (e.target.closest('[data-info]') || UI.inspect) { Guide.show(id); return; }
  if (!a) return;
  let r = null;
  switch (a.dataset.act) {
    case 'guard': ce.classList.toggle('open'); click(); return;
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
function spring(c) { if (c.spring && Sim.V[c.id] === c.spring[0]) setTimeout(() => { if (Sim.V[c.id] === c.spring[0]) Sim.V[c.id] = c.spring[1]; }, c.spring[2] || 700); }
$('#panels').addEventListener('input', e => {
  const r = e.target.closest('input.v'); if (!r) return;
  const ce = r.closest('.ctl'), id = ce.dataset.id, c = Sim.C[id], i = +r.dataset.i, v = +r.value;
  const link = ce.querySelector('.link input');
  const arr = Sim.V[id].map((x, j) => (j === i || (link && link.checked)) ? (v < 0 && !(c.rev && c.rev[j]) ? 0 : v) : x);
  Sim.set(id, arr);
});
$('#panels').addEventListener('wheel', e => {
  const w = e.target.closest('.num'); if (!w) return; e.preventDefault();
  const c = Sim.C[w.closest('.ctl').dataset.id]; numStep(c, e.deltaY < 0 ? 1 : -1, e.shiftKey); refresh();
}, { passive: false });

/* ---------------- REFRESH CONTROLS ---------------- */
function setLg(el, lit, dimTxt) { const t = lit ? lit[0] : dimTxt || ''; if (el.textContent !== t) el.textContent = t; const cn = 'lg ' + (el === el.parentNode.firstChild ? 's' : 'p') + (lit ? ' lit c-' + lit[1] : ''); if (el.className !== cn) el.className = cn; }
function refresh() {
  const { S, V, C } = Sim, pwr = S.elec.dc, test = pwr && S.lampTest > 0, boe = Sim.ac.style === 'boeing';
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
      el._b.className = 'pb' + (v ? ' in' : '') + (pwr && S.lamp[id] === 'r' ? ' glow-r' : '');
    } else if (c.t === 'sw' || c.t === 'rot') {
      const i = c.pos.indexOf(v), n = c.pos.length;
      el._pos.forEach((p, j) => p.classList.toggle('on', j === i));
      const ang = c.t === 'sw' ? (n === 1 ? 0 : -28 + 56 * i / (n - 1)) : (() => { const st = Math.min(42, 270 / (n - 1)); return -st * (n - 1) / 2 + st * i; })();
      el._k.style.transform = c.t === 'sw' ? `rotate(${-ang}deg) scaleY(${1 - Math.abs(ang) / 90})` : `rotate(${ang}deg)`;
      if (c.t === 'sw') el._k.style.transform = `translateY(${ang * 0.28}px) scaleY(${ang === 0 ? 0.75 : 1}) rotate(${ang > 0 ? 180 : 0}deg)`;
    } else if (c.t === 'num') {
      const t = numFmt(c, v); if (el._w.textContent !== t) el._w.textContent = t;
      el._w.classList.toggle('off', !pwr && !c.mech);
    } else if (c.t === 'mom' || c.t === 'ind') {
      let col = pwr ? (S.lamp[id] || (test ? (c.testCol || 'a') : '')) : '';
      const cn = (c.t === 'mom' ? 'mom' : 'indl') + (col ? ' lit-' + col : ''); if (el._b.className !== cn) el._b.className = cn;
    } else if (c.t === 'thr') {
      el._r.forEach((r, i) => { if (document.activeElement !== r && +r.value !== v[i]) r.value = v[i]; el._e[i].textContent = c.lab ? c.lab(v[i]) : Math.round(v[i] * 100) + '%'; });
    }
  }
}

/* ---------------- DISPLAYS ---------------- */
function gauge(cx, cy, r, val, g) {
  const min = g.min || 0, f = clamp((val - min) / (g.max - min)), a0 = 140, sw = 260;
  const pt = (fr, rr) => { const a = (a0 + sw * fr) * Math.PI / 180; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; };
  const arc = (f0, f1, rr) => { const [x0, y0] = pt(f0, rr), [x1, y1] = pt(f1, rr); return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${rr} ${rr} 0 ${(f1 - f0) * sw > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  const col = g.red && val >= g.red ? '#ff4d3d' : g.amb && val >= g.amb ? '#ffb020' : '#3df07a';
  let s = `<path d="${arc(0, 1, r)}" class="ga"/>`;
  if (g.red) s += `<path d="${arc(clamp((g.red - min) / (g.max - min)), 1, r)}" class="gr"/>`;
  const [nx, ny] = pt(f, r + 4);
  s += `<line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="${col}" stroke-width="2.4" stroke-linecap="round"/>`;
  s += `<rect x="${cx - 2}" y="${cy + 3}" width="${r + 6}" height="17" rx="2" fill="#04070a" stroke="#56616d"/><text x="${cx + r + 1}" y="${cy + 16}" text-anchor="end" font-size="13" font-weight="700" style="fill:${col}">${val.toFixed(g.dec || 0)}</text>`;
  return s;
}
function drawEngines() {
  const { S, ac } = Sim, d = ac.disp, n = S.eng.length, box = $('#engDisp');
  if (!S.elec.dc) { box.innerHTML = '<div class="blank">— DISPLAY UNPOWERED —<br>switch on a battery to wake the aircraft</div>'; $('#msgs').innerHTML = ''; return; }
  const W = 440; let s = '', y = 0;
  if (n === 1) {
    const cw = W / d.g.length, r = Math.min(36, cw * 0.34);
    d.g.forEach((g, i) => { const cx = cw * (i + 0.5) - 6; s += gauge(cx, 46, r, S.eng[0][g.k] * (g.mul || 1), g) + `<text x="${cx}" y="${46 + r + 26}" text-anchor="middle" font-size="10" style="fill:#4fd8ff">${g.l} ${g.u}</text>`; });
    y = 46 + r + 34;
  } else {
    const cw = (W - 50) / n, r = Math.min(36, cw * 0.36);
    d.g.forEach((g, gi) => { const cy = 44 + gi * (r * 2 + 22);
      S.eng.forEach((e, i) => { const cx = (i < n / 2 ? 0 : 50) + cw * (i + 0.5) - 6; s += gauge(cx, cy, r, e[g.k] * (g.mul || 1), g); if (g.k === 'thrPct' && e.rev) s += `<text x="${cx}" y="${cy - 8}" text-anchor="middle" font-size="10" style="fill:#3df07a">REV</text>`; });
      s += `<text x="${W / 2}" y="${cy - 4}" text-anchor="middle" font-size="12" style="fill:#4fd8ff">${g.l}</text><text x="${W / 2}" y="${cy + 10}" text-anchor="middle" font-size="9" style="fill:#4fd8ff">${g.u}</text>`;
      y = cy + r + 14; });
  }
  d.rows.forEach(rw => {
    y += 17;
    if (n === 1) s += `<text x="20" y="${y}" font-size="11" style="fill:#4fd8ff">${rw.l}</text><text x="${W - 20}" y="${y}" text-anchor="end" font-size="13" style="fill:#3df07a">${rowVal(rw, 0)} <tspan font-size="9" style="fill:#4fd8ff">${rw.u}</tspan></text>`;
    else { const cw = (W - 50) / n; S.eng.forEach((e, i) => { const cx = (i < n / 2 ? 0 : 50) + cw * (i + 0.5); s += `<text x="${cx + 18}" y="${y}" text-anchor="end" font-size="13" style="fill:#3df07a">${rowVal(rw, i)}</text>`; });
      s += `<text x="${W / 2}" y="${y - 2}" text-anchor="middle" font-size="10" style="fill:#4fd8ff">${rw.l}</text><text x="${W / 2}" y="${y + 7}" text-anchor="middle" font-size="7" style="fill:#4fd8ff">${rw.u}</text>`; }
  });
  y += 12;
  if (n > 1) { const cw = (W - 50) / n; S.eng.forEach((e, i) => { const cx = (i < n / 2 ? 0 : 50) + cw * (i + 0.5) - 6; s += `<text x="${cx}" y="${y + 6}" text-anchor="middle" font-size="10" style="fill:#8a97a6">${ac.sys.eng.names[i]}</text>`; }); y += 12; }
  const fc = ac.sys.fc;
  s += `<text x="8" y="${y + 14}" font-size="11" style="fill:#4fd8ff">FOB</text><text x="40" y="${y + 14}" font-size="13" style="fill:#3df07a">${fmt0(S.fob || 0)} ${ac.units.fuel}</text>`;
  if (fc && fc.flaps) s += `<text x="${W - 8}" y="${y + 14}" text-anchor="end" font-size="11" style="fill:#4fd8ff">FLAPS <tspan font-size="13" style="fill:${Math.abs(S.flap - (S.flapTgt || 0)) > 0.01 ? '#4fd8ff' : '#3df07a'}">${esc(Sim.V[fc.flaps])}</tspan></text>`;
  box.innerHTML = `<svg viewBox="0 0 ${W} ${y + 22}">${s}</svg>`;
  $('#msgs').innerHTML = S.msgs.map(m => `<div class="m-${m.l}">${esc(m.t)}</div>`).join('') || '<div style="color:#2a333d">NO MESSAGES</div>';
}
function rowVal(rw, i) { const e = Sim.S.eng[i]; let v = e[rw.k] * (rw.mul || 1); return rw.dec ? v.toFixed(rw.dec) : fmt0(v); }

const tile = (l, v, u = '', cls = '', bar) => `<div class="tile"><b>${l}</b><span class="${cls}">${v}</span><small>${u}</small>${bar != null ? `<div class="bar"><i style="width:${clamp(bar) * 100}%"></i></div>` : ''}</div>`;
const PAGES = {
  ENG(S, ac) { const sp = ac.sys.eng.spec; return S.eng.map((e, i) => tile(`ENG ${ac.sys.eng.names[i]} OIL PRESS`, e.oilP.toFixed(0), 'PSI', e.lit && !e.starting && e.oilP < sp.oil[0] ? 'r' : '') + tile(`ENG ${ac.sys.eng.names[i]} OIL TEMP`, e.oilT.toFixed(0), '°C') + tile(`ENG ${ac.sys.eng.names[i]} VIB`, e.vib.toFixed(1), sp.fighter ? '' : 'N1') + tile(`ENG ${ac.sys.eng.names[i]} STATE`, e.lit ? (e.starting ? 'STARTING' : e.rev ? 'REVERSE' : e.ab > 0.05 ? 'AFTERBURNER' : 'RUNNING') : e.stActive ? 'CRANKING' : e.nc > 1 ? 'RUN-DOWN' : 'OFF', '', e.lit && !e.starting ? '' : 'c')).join(''); },
  ELEC(S, ac) { const E = S.elec, el = ac.sys.elec, src = E.src;
    return tile('BATTERY', E.batV.toFixed(1), 'V', E.batV < 22 ? 'a' : '') + tile('DC BUS', E.dc ? 'POWERED' : 'OFF', '', E.dc ? '' : 'a') + tile('AC BUS', E.ac ? 'POWERED' : 'OFF', '', E.ac ? '' : 'a')
      + ((el.ext || []).length ? tile('EXT POWER', !S.gnd.ext ? 'NOT CONNECTED' : src.includes('EXT') ? 'ON BUS' : 'AVAIL', '', src.includes('EXT') ? '' : 'w') : '')
      + (ac.sys.apu && (el.apuGen || []).length ? tile('APU GEN', src.includes('APU') ? 'ON BUS' : S.apu.avail ? 'AVAIL' : 'OFF', '', src.includes('APU') ? '' : 'w') : '')
      + (el.gen || []).map((g, i) => { const ok = S.eng[g.eng].lit && !S.eng[g.eng].starting && Sim.on(g.id) && !(g.drive && Sim.V[g.drive] === true); return tile(g.name || `GEN ${i + 1}`, ok ? (el.vf ? Math.round(360 + S.eng[g.eng].nc * 4.2) + ' HZ' : '400 HZ') : (g.drive && Sim.V[g.drive] === true ? 'DISCONNECTED' : 'OFF'), ok ? (el.volts || '115 V') : '', ok ? '' : 'a'); }).join('')
      + tile('POWER SOURCE', src.length ? [...new Set(src)].join(' + ') : E.dc ? 'BATTERY' : 'NONE', '', 'c'); },
  HYD(S, ac) { return ac.sys.hyd.map((h, k) => tile(`${h.name} SYSTEM`, fmt0(S.hyd[k].psi), 'PSI', S.hyd[k].psi < h.psi * 0.6 ? 'a' : '', S.hyd[k].psi / h.psi) + tile(`${h.name} PUMPS`, h.pumps.map(p => (Sim.S.fl[p.id] ? '✕' : Sim.on(p.id) ? '●' : '○')).join(' '), '● on ○ off ✕ low', 'w')).join('') + tile('BRAKE ACCU', fmt0(S.brk), 'PSI'); },
  FUEL(S, ac) { const F = ac.sys.fuel; return F.tanks.map(t => tile(t.name, fmt0(S.tank[t.k]), ac.units.fuel, S.tank[t.k] < 1 ? 'a' : '', S.tank[t.k] / t.cap)).join('') + tile('FUEL ON BOARD', fmt0(S.fob || 0), ac.units.fuel, 'c') + tile('TOTAL FUEL FLOW', fmt0(S.eng.reduce((a, e) => a + e.ff, 0) + S.apu.ff), ac.units.ff, 'c') + ((F.xfeed || []).length ? tile('CROSSFEED', F.xfeed.some(id => Sim.on(id)) ? 'OPEN' : 'CLOSED', '', 'w') : ''); },
  AIR(S, ac) { const B = S.bleed, bl = ac.sys.bleed;
    return (bl ? tile('LEFT DUCT', B.L.toFixed(0), 'PSI', B.L < 15 ? 'a' : '', B.L / 50) + tile('RIGHT DUCT', B.R.toFixed(0), 'PSI', B.R < 15 ? 'a' : '', B.R / 50) + tile('CROSS / ISOLATION', B.linked ? 'OPEN' : 'CLOSED', '', 'w') : tile('BLEED', 'NONE', 'electric architecture', 'c'))
      + (ac.sys.packs || []).map((p, i) => tile(p.name || `PACK ${i + 1}`, S.packs[i] ? 'RUNNING' : 'OFF', '', S.packs[i] ? '' : 'w')).join('')
      + tile('CABIN TEMP', S.cab.temp.toFixed(1), '°C') + (ac.sys.temp ? tile('SELECTED', Sim.V[ac.sys.temp], '°C', 'c') : '') + tile('CABIN ALT', fmt0(S.amb.elev), 'FT', 'w') + tile('OUTFLOW VALVE', 'OPEN', 'on ground', 'w'); },
  APU(S, ac) { const A = S.apu, ap = ac.sys.apu; if (!ap) return tile('APU', 'NOT FITTED', '', 'w');
    return tile((ap.name || 'APU') + ' STATE', { off: 'OFF', start: 'STARTING', run: 'RUNNING', cool: 'COOL-DOWN', stop: 'SHUTTING DOWN' }[A.st], '', A.avail ? '' : 'w') + tile('SPEED N', A.n.toFixed(0), '%', '', A.n / 100) + tile('EGT', A.egt.toFixed(0), '°C', A.egt > ap.egtPk + 60 ? 'a' : '') + tile('FUEL FLOW', fmt0(A.ff), ac.units.ff) + (ap.bleed ? tile('APU BLEED', Sim.on(ap.bleed) && A.avail ? 'OPEN' : 'CLOSED', '', 'w') : ''); },
  FCTL(S, ac) { const fc = ac.sys.fc || {};
    return (fc.flaps ? tile('FLAP LEVER', Sim.V[fc.flaps], '', 'c') + tile('FLAP POSITION', (S.flap * 100).toFixed(0), '% travel', '', S.flap) : '') + (fc.spd ? tile('SPEED BRAKE', (S.spd * 100).toFixed(0), '%', S.spd > 0.02 ? 'a' : '', S.spd) : '')
      + tile('LANDING GEAR', '▼ ▼ ▼', 'down & locked') + tile('PARK BRAKE', fc.pbrk && Sim.on(fc.pbrk) ? 'SET' : 'RELEASED', '', fc.pbrk && Sim.on(fc.pbrk) ? '' : 'a') + tile('BRAKE ACCU', fmt0(S.brk), 'PSI') + tile('WEIGHT ON WHEELS', 'GROUND', '', 'w'); },
  STS(S, ac) { const env = S.env || {};
    return S.irs.map((I, i) => tile(`${ac.sys.irsName || 'IRS'} ${i + 1}`, I.st === 'off' ? 'OFF' : I.st === 'nav' ? 'ALIGNED' : `ALIGN ${Math.floor(I.t / 60)}:${String(Math.floor(I.t % 60)).padStart(2, '0')}`, '', I.st === 'nav' ? '' : I.st === 'off' ? 'w' : 'c')).join('')
      + tile('OAT', S.amb.oat, '°C', 'w') + tile('PRESSURE RATIO δ', (env.delta || 1).toFixed(3), '', 'w') + tile('THRUST AVAILABLE', ((env.delta || 1) * (env.rated || 1) * 100).toFixed(0), '% of rated', (env.rated || 1) < 1 ? 'a' : '')
      + tile('LIGHTS ON', Object.keys(S.lt).filter(k => S.lt[k]).join(' ').toUpperCase() || 'NONE', '', 'w') + tile('ELAPSED', `${Math.floor(S.t / 60)}:${String(Math.floor(S.t % 60)).padStart(2, '0')}`, 'min', 'w') + (ac.sts ? ac.sts(S, Sim.V, tile) : ''); },
};
function drawSys() {
  const { S, ac } = Sim;
  $$('#pageTabs button').forEach(b => b.classList.toggle('on', b.dataset.page === S.page));
  $('#sysDisp').innerHTML = !S.elec.dc ? '<div class="blank">— DISPLAY UNPOWERED —</div>' : `<div class="sg">${(PAGES[S.page] || PAGES.STS)(S, ac)}</div>`;
}
$('#pageTabs').addEventListener('click', e => { const b = e.target.closest('[data-page]'); if (b) { Sim.S.page = b.dataset.page; drawSys(); } });

function drawMetrics() {
  const { S, ac } = Sim, sp = ac.sys.eng.spec, nm = ac.sys.eng.names, u = ac.units;
  const rows = [];
  const R = (l, f) => rows.push(`<tr><td>${l}</td>${S.eng.map(f).map(x => `<td>${x}</td>`).join('')}</tr>`);
  if (sp.fighter) R('RPM %', e => e.nc.toFixed(1));
  else { R('N1 % (fan)', e => e.n1.toFixed(1)); R(sp.spools === 3 ? 'N2 % (IP)' : 'N2 % (core)', e => e.n2.toFixed(1)); if (sp.spools === 3) R('N3 % (HP core)', e => e.n3.toFixed(1)); }
  R((ac.egtName || 'EGT') + ' °C', e => e.egt.toFixed(0));
  R('Thrust lbf', e => fmt0(e.thr)); R('Thrust kN', e => (e.thr * 0.0044482).toFixed(1));
  R('% of max rated', e => (e.thr / (sp.abThrust || sp.thrust) * 100).toFixed(1));
  R(`Fuel flow ${u.ff.toLowerCase()}`, e => fmt0(e.ff));
  if (sp.fighter) R('Nozzle %', e => (e.noz * 100).toFixed(0));
  R('Oil press psi', e => e.oilP.toFixed(0)); R('Oil temp °C', e => e.oilT.toFixed(0)); R('Vibration', e => e.vib.toFixed(2));
  const tot = S.eng.reduce((a, e) => a + e.thr, 0), ff = S.eng.reduce((a, e) => a + e.ff, 0) + S.apu.ff;
  const end = ff > 1 ? (S.fob / ff) : 0;
  $('#metrics').innerHTML = `<table><tr><th></th>${nm.map(x => `<th>${sp.fighter && nm.length === 1 ? sp.name : 'ENG ' + x}</th>`).join('')}</tr>${rows.join('')}</table>
    <div class="tot">${tile('TOTAL THRUST', fmt0(tot), 'lbf', 'c')}${tile('TOTAL THRUST', (tot * 0.0044482).toFixed(0), 'kN', 'c')}${tile('TOTAL FUEL FLOW', fmt0(ff), u.ff, 'c')}${tile('ENDURANCE AT THIS FLOW', ff > 1 ? `${Math.floor(end)}h ${String(Math.floor(end % 1 * 60)).padStart(2, '0')}m` : '—', '', 'w')}${tile('MAX THRUST TODAY', fmt0((S.env?.tmax || 0) + (sp.abThrust ? (sp.abThrust - sp.thrust) * S.env.delta : 0)), 'lbf / eng', (S.env?.rated || 1) < 1 ? 'a' : 'w')}${ac.sys.apu ? tile(ac.sys.apu.name || 'APU', `${S.apu.n.toFixed(0)}% · ${S.apu.egt.toFixed(0)}°C`, '', S.apu.avail ? '' : 'w') : ''}</div>`;
}
const COLS = ['#4fd8ff', '#ffb020', '#3df07a', '#ff6ad5'];
function drawChart() {
  const cv = $('#chart'), g = cv.getContext('2d'), H = Sim.S.hist, k = UI.chartK, W = cv.width, Hh = cv.height;
  g.clearRect(0, 0, W, Hh);
  $$('#chartTabs button').forEach((b, i) => b.classList.toggle('on', i === k));
  let mx = 1; for (const s of H) for (const e of s) mx = Math.max(mx, Math.abs(e[k]));
  mx *= 1.1; g.strokeStyle = '#18222c'; g.lineWidth = 1; g.font = '20px monospace'; g.fillStyle = '#5b6875';
  for (let i = 0; i <= 4; i++) { const y = Hh - 10 - (Hh - 30) * i / 4; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.fillText(fmt0(mx * i / 4), 6, y - 4); }
  g.fillText('last 3 min', W - 130, 22);
  const n = Sim.S.eng.length;
  for (let e = 0; e < n; e++) { g.strokeStyle = COLS[e]; g.lineWidth = 3; g.beginPath(); H.forEach((s, i) => { const x = W - (H.length - 1 - i) * (W / 360), y = Hh - 10 - (Hh - 30) * Math.max(0, s[e][k]) / mx; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
}
$('#chartTabs').addEventListener('click', e => { const b = e.target.closest('[data-ck]'); if (b) { UI.chartK = +b.dataset.ck; drawChart(); } });
function drawExt() {
  const { S, ac } = Sim;
  $('#ext-view').innerHTML = (UI.v3d ? '' : planeSVG(ac.shape, { eng: S.eng, lt: S.lt, flap: S.flap, spd: S.spd, ext: S.gnd.ext && (ac.sys.elec.ext || []).length, air: S.gnd.air, canopy: ac.canopy && ac.canopy(Sim.V) }))
    + `<div class="cap">parked · chocks in · ${Object.keys(S.lt).filter(k => S.lt[k]).length ? 'lights: ' + Object.keys(S.lt).filter(k => S.lt[k]).join(', ') : 'all exterior lights off'}</div>`;
}

/* ---------------- GUIDE ---------------- */
function setGuide(b) { $('#guide').classList.toggle('open', b); $('#sim').classList.toggle('gopen', b); }
const Guide = {
  build() {
    const ac = Sim.ac;
    this.index = Object.values(Sim.C).map(c => ({ c, hay: (c.label + ' ' + Sim.loc[c.id].group + ' ' + Sim.loc[c.id].area + ' ' + (c.d || '') + ' ' + (c.pos || []).join(' ') + ' ' + (c.kw || '')).toLowerCase() }));
    $('#gsearch').value = ''; this.search('');
    $('#g-facts').innerHTML = `<div class="facts">${ac.facts.map(([h, rows]) => `<div class="gh">${h}</div>` + (typeof rows === 'string' ? `<p>${rows}</p>` : `<table>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>`)).join('')}
      <div class="gh">ABOUT THE MODEL</div><p>Start-up timing, spool speeds, temperatures, fuel flow and thrust come from a physics-based model tuned to published figures for this engine type. Thrust falls with field elevation and above the flat-rating temperature; EGT rises with outside air temperature. Change OAT and elevation in the top bar and watch the numbers move. Exact values in a real aircraft vary with engine age, bleed load and software standard.</p></div>`;
    this.procs();
  },
  item(c, hl) {
    const L = Sim.loc[c.id];
    const state = c.t === 'thr' || c.t === 'mom' || c.t === 'ind' ? '' : `<span class="st">now: ${esc(c.t === 'pb' ? (Sim.V[c.id] ? 'IN / ON' : 'OUT / OFF') : c.t === 'num' ? numFmt(c, Sim.V[c.id]) : Sim.V[c.id])}</span>`;
    return `<div class="gi${hl ? ' hl' : ''}"><b>${esc(c.label)}</b><small>${esc(L.area)} › ${esc(L.group)}${c.guard ? ' · GUARDED' : ''}</small><p>${esc(c.d || 'No description.')}${c.pos ? `<br><span class="st">positions: ${c.pos.map(esc).join(' · ')}</span>` : ''}</p><button class="gbtn" data-loc="${c.id}">⌖ Take me there</button>${state}</div>`;
  },
  search(q) {
    q = q.trim().toLowerCase(); const ws = q.split(/\s+/).filter(Boolean);
    let res = this.index.filter(x => ws.every(w => x.hay.includes(w)));
    if (q) res.sort((a, b) => (b.c.label.toLowerCase().includes(q) - a.c.label.toLowerCase().includes(q)));
    const out = [];
    if (!q) { let last = ''; for (const x of res) { const L = Sim.loc[x.c.id], h = L.area + ' › ' + L.group; if (h !== last) { out.push(`<div class="gh">${esc(h)}</div>`); last = h; } out.push(`<div class="gi"><b>${esc(x.c.label)}</b> <button class="gbtn" style="float:right" data-loc="${x.c.id}">⌖</button><p style="margin:4px 0 0">${esc(x.c.d || '')}</p></div>`); } }
    else out.push(`<div class="gh">${res.length} MATCH${res.length === 1 ? '' : 'ES'}</div>`, ...res.slice(0, 60).map(x => this.item(x.c)));
    $('#gresults').innerHTML = out.join('') || '<p style="color:var(--dim)">Nothing found.</p>';
  },
  show(id) { this.open('find'); $('#gsearch').value = Sim.C[id].label; $('#gresults').innerHTML = `<div class="gh">SELECTED CONTROL</div>` + this.item(Sim.C[id], true) + `<button class="gbtn" id="gall">← show all controls</button>`; },
  open(tab) { setGuide(true); if (tab) this.tab(tab); },
  tab(t) { $$('#gtabs button').forEach(b => b.classList.toggle('on', b.dataset.g === t)); for (const k of ['find', 'proc', 'warn', 'facts']) $('#g-' + k).hidden = k !== t; if (t === 'find') setTimeout(() => $('#gsearch').focus(), 50); },
  locate(id) {
    const el = UI.els[id]; if (!el) return;
    showArea(Sim.loc[id].area); el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); setTimeout(() => el.classList.remove('pulse'), 3600);
    if (innerWidth < 900) setGuide(false);
  },
  stepDone(s) {
    const { S, V, C } = Sim; const c = C[s.c];
    if (!c) return s.w ? s.w(S, V) : false;
    if (s.l) return !!s.w(S, V);
    let ok;
    if (c.t === 'mom') ok = s.w ? true : S.pressed[s.c] != null;
    else if (c.t === 'thr') ok = V[s.c].every(x => Math.abs(x - s.v) < 0.03);
    else ok = V[s.c] === s.v;
    return ok && (!s.w || s.w(S, V));
  },
  procs() {
    const ac = Sim.ac;
    $('#g-proc').innerHTML = `<p style="color:#b9c4cf;font-size:12.5px;line-height:1.5;margin-top:0">Follow these in order from cold &amp; dark. Steps tick themselves off when the aircraft is actually in that state. <b>⌖</b> shows you the control; <b>Do it</b> operates it for you.</p>`
      + ac.procs.map((p, pi) => `<div class="proc" data-p="${pi}"><header><b>${pi + 1}. ${esc(p.name)}</b><span class="cnt"></span><button class="gbtn" data-runp="${pi}">▶ Run for me</button></header>
        <ol ${pi === UI.openProc ? '' : 'hidden'}>${p.steps.map((s, si) => `<li data-s="${si}"><span class="tk"></span><span class="tx">${esc(s.t)}${s.c && Sim.C[s.c] ? ` <i>[${esc(Sim.loc[s.c].area)}]</i>` : ''}</span>${s.c && Sim.C[s.c] ? `<button class="gbtn" data-loc="${s.c}" title="Show me">⌖</button><button class="gbtn" data-do="${pi}:${si}">Do it</button>` : ''}</li>`).join('')}</ol></div>`).join('');
  },
  doStep(s) {
    const c = Sim.C[s.c]; if (!c) return;
    if (c.guard) UI.els[s.c].classList.add('open');
    let r = null;
    if (c.t === 'mom') Sim.press(s.c);
    else if (c.t === 'thr') r = Sim.set(s.c, Sim.V[s.c].map(() => s.v));
    else { r = Sim.set(s.c, s.v); spring(c); }
    if (r) toast(r);
  },
  refresh() {
    if ($('#g-proc').hidden && !UI.run) return;
    const ac = Sim.ac;
    $$('#g-proc .proc').forEach((pe, pi) => {
      const p = ac.procs[pi]; let done = 0;
      pe.querySelectorAll('li').forEach((li, si) => { const d = this.stepDone(p.steps[si]); if (d) done++; li.classList.toggle('done', d); li.firstChild.textContent = d ? '✓' : ''; li.classList.toggle('cur', !!UI.run && UI.run.p === pi && UI.run.i === si); });
      pe.querySelector('.cnt').textContent = `${done}/${p.steps.length}`;
      pe.querySelector('[data-runp]').textContent = UI.run && UI.run.p === pi ? '■ Stop' : '▶ Run for me';
    });
    // auto-runner
    const R = UI.run; if (!R) return;
    const p = ac.procs[R.p], now = performance.now();
    if (R.i >= p.steps.length) { toast(`“${p.name}” complete.`); UI.run = null; return; }
    const s = p.steps[R.i];
    if (this.stepDone(s) && (R.applied || !Sim.C[s.c] || Sim.C[s.c].t !== 'mom')) { if (now - R.t > 350) { R.i++; R.applied = false; R.t = now; } return; }
    if (!R.applied && now - R.t > 350) { if (s.c && Sim.C[s.c]) { this.locate(s.c); this.doStep(s); } R.applied = true; R.t = now; }
  },
};
$('#gsearch').addEventListener('input', e => Guide.search(e.target.value));
$('#gtabs').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) { Guide.tab(b.dataset.g); Guide.refresh(); } });
$('#guide').addEventListener('click', e => {
  const t = e.target;
  if (t.id === 'gall') { $('#gsearch').value = ''; Guide.search(''); return; }
  const wn = t.closest('[data-warn]'); if (wn) { Warn.play(wn.dataset.warn); return; }
  const loc = t.closest('[data-loc]'); if (loc) { Guide.locate(loc.dataset.loc); return; }
  const d = t.closest('[data-do]'); if (d) { Mission.assist(); const [p, s] = d.dataset.do.split(':').map(Number); const st = Sim.ac.procs[p].steps[s]; Guide.locate(st.c); Guide.doStep(st); refresh(); return; }
  const rp = t.closest('[data-runp]'); if (rp) { Mission.assist(); const p = +rp.dataset.runp; UI.run = UI.run && UI.run.p === p ? null : { p, i: 0, t: 0, applied: false }; UI.openProc = p; $$('#g-proc ol').forEach((o, i) => o.hidden = i !== p); e.stopPropagation(); return; }
  const h = t.closest('.proc>header'); if (h) { const ol = h.nextElementSibling; ol.hidden = !ol.hidden; UI.openProc = ol.hidden ? -1 : +h.parentNode.dataset.p; }
});
$('#guideBtn').onclick = () => $('#guide').classList.contains('open') ? setGuide(false) : Guide.open();
$('#guideClose').onclick = () => setGuide(false);
$('#inspect').onclick = () => { UI.inspect = !UI.inspect; $('#inspect').classList.toggle('on', UI.inspect); document.body.classList.toggle('inspect', UI.inspect); if (UI.inspect) toast('Inspect mode: click any control to read about it. Click Inspect again to operate controls.'); };
$('#missionBtn').onclick = () => Mission.open();
$('#back').onclick = () => { location.hash = ''; };
$('#reset').onclick = () => { if (confirm('Reset this aircraft to cold & dark?')) openAircraft(Sim.ac.id); };
$('#oat').onchange = e => Sim.S.amb.oat = clamp(+e.target.value || 0, -40, 50);
$('#elev').onchange = e => Sim.S.amb.elev = clamp(+e.target.value || 0, 0, 14000);
$('#rate').onchange = e => Sim.S.rate = +e.target.value;
$('#ext').onchange = e => Sim.S.gnd.ext = e.target.checked;
$('#air').onchange = e => Sim.S.gnd.air = e.target.checked;
$('#fuelpct').oninput = e => { const f = e.target.value / 100; $('#fuelpctv').textContent = e.target.value + '%'; for (const t of Sim.ac.sys.fuel.tanks) { const q = t.q ?? 0.45; Sim.S.tank[t.k] = t.cap * (f <= 0.45 ? q * f / 0.45 : q + (1 - q) * (f - 0.45) / 0.55); } };
document.addEventListener('keydown', e => {
  if ($('#sim').hidden || e.target.matches('input,select,textarea')) { if (e.key === 'Escape') { e.target.blur(); setGuide(false); } return; }
  if (e.key === 'g' || e.key === 'G') $('#guideBtn').click();
  else if (e.key === '/') { e.preventDefault(); Guide.open('find'); }
  else if (e.key === 'i' || e.key === 'I') $('#inspect').click();
  else if (e.key === 'Escape') setGuide(false);
});

/* ---------------- SOUND ---------------- */
const Snd = { ctx: null,
  init() { const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); const len = C.sampleRate * 2, buf = C.createBuffer(1, len, C.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = C.createBufferSource(); src.buffer = buf; src.loop = true; this.f = C.createBiquadFilter(); this.f.type = 'bandpass'; this.f.Q.value = 0.6; this.g = C.createGain(); this.g.gain.value = 0; src.connect(this.f).connect(this.g).connect(C.destination); src.start();
    this.o = C.createOscillator(); this.o.type = 'sawtooth'; this.og = C.createGain(); this.og.gain.value = 0; this.of = C.createBiquadFilter(); this.of.type = 'lowpass'; this.of.frequency.value = 2400; this.o.connect(this.of).connect(this.og).connect(C.destination); this.o.start(); },
  update() { if (!UI.sound || !this.ctx) return; const S = Sim.S, t = this.ctx.currentTime; let nc = 0, p = 0; for (const e of S.eng) { nc = Math.max(nc, e.nc); p += Math.abs(e.thrPct) / 100; } p /= S.eng.length; const apu = S.apu.n / 100;
    this.f.frequency.setTargetAtTime(300 + 2600 * p + 400 * (nc / 100), t, 0.2); this.g.gain.setTargetAtTime(Math.min(0.5, 0.02 * apu + 0.05 * (nc / 100) + 0.4 * p), t, 0.2);
    this.o.frequency.setTargetAtTime(Math.max(40, nc > 3 ? 60 + nc * 14 : apu * 900), t, 0.2); this.og.gain.setTargetAtTime(nc > 3 ? 0.012 + 0.02 * (nc / 100) : apu * 0.012, t, 0.2); },
  beep(f, dur, n = 1) { if (!UI.sound || !this.ctx) return; for (let i = 0; i < n; i++) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime + i * (dur + 0.08); o.frequency.value = f; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur); } },
  mute() { if (this.ctx) { this.g.gain.value = 0; this.og.gain.value = 0; } } };
function click() { Snd.beep(1800, 0.025); }
$('#snd').onclick = () => { UI.sound = !UI.sound; if (UI.sound && !Snd.ctx) Snd.init(); if (!UI.sound) Snd.mute(); $('#snd').textContent = UI.sound ? '🔊 Sound' : '🔇 Sound'; $('#snd').classList.toggle('on', UI.sound); };

/* ---------------- MAIN LOOP ---------------- */
function frame() {
  const now = performance.now(), dt = Math.min(0.5, (now - UI.last) / 1000); UI.last = now;
  Sim.tick(dt);
  const S = Sim.S;
  while (S.toasts.length) toast(S.toasts.shift());
  Warn.auto(S); Mission.tick();
  refresh(); drawEngines(); drawSys(); drawMetrics(); drawChart(); drawExt(); Guide.refresh(); Snd.update();
}
function startLoop() { stopLoop(); UI.last = performance.now(); frame(); UI.timer = setInterval(frame, 110); }
function stopLoop() { clearInterval(UI.timer); Snd.mute(); }

route();
