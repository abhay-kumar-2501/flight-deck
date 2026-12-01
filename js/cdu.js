'use strict';
/* ============================================================
   FLIGHT DECK — CDU-style setup unit (#pane-cdu)
   An honest "setup unit in CDU clothing": six line-select keys
   (LSK) either side, a title line, a scratchpad and page keys
   INIT / GND SVC / PERF / DATA / MENU. No route, no V-speeds, no
   FMS claims: every number is a model value or one you type.

   Entry works like a real CDU. Type into the scratchpad, press the
   line key beside a field to enter it; press a field's key with an
   empty scratchpad to copy its value down. Bad input leaves the
   field unchanged and shows FORMAT ERROR / ENTRY OUT OF RANGE.

   Also owns the shareable URL state (#a350?oat=35&elev=5000&fuel=60&m=fire):
   aircraft + environment + mission only, written with replaceState so
   the browser (or an embedding page) never gets history entries.
   Writes: Sim.S.amb, Sim.S.gnd, Sim.S.rate, Sim.S.tank.
   Depends on globals: Sim, $, esc, fmt0; guarded: UI, Mission, About, ECL.
   ============================================================ */
const CDU = (() => {
  const ENV = { oat: [-40, 50, 15], elev: [0, 14000, 0], fuel: [2, 100, 45] };   // [min, max, default]
  const RATES = [1, 2, 5, 10];
  let ac = null, root = null, page = 'INIT', dataPg = 0, sp = '', msg = '', sel = 0, fuelPct = ENV.fuel[2], cur = null, pendingUrl = false;
  const PAGES = ['INIT', 'GND', 'PERF', 'DATA', 'MENU'];
  const TITLES = { INIT: 'INIT', GND: 'GND SVC', PERF: 'PERF', DATA: 'DATA', MENU: 'MENU' };

  /* ---------------- shareable URL state ---------------- */
  const NUM = /^-?\d+(\.\d+)?$/;
  const hashParams = () => { const h = location.hash.slice(1), q = h.indexOf('?'); return q < 0 ? null : new URLSearchParams(h.slice(q + 1)); };
  const hashId = () => location.hash.slice(1).split('?')[0];
  const nice = v => String(+(+v).toFixed(1));

  /** share link: aircraft + environment (+ mission). Never a score: scores cannot be verified. */
  function shareUrl(o = {}) {
    const p = new URLSearchParams(), S = Sim.S;
    if (S.amb.oat !== ENV.oat[2]) p.set('oat', nice(S.amb.oat));
    if (S.amb.elev !== ENV.elev[2]) p.set('elev', nice(S.amb.elev));
    if (fuelPct !== ENV.fuel[2]) p.set('fuel', nice(fuelPct));
    if (o.mission) p.set('m', o.mission);
    let base; try { const u = new URL(location.href); u.hash = ''; u.searchParams.delete('embed'); base = u.href; } catch (e) { base = location.href.split('#')[0]; }
    return base + '#' + Sim.ac.id + (p.toString() ? '?' + p : '');
  }
  /** keep the address bar in step with the environment, without adding history entries */
  function syncUrl() {
    if (!ac || hashId() !== ac.id) return;
    const mid = typeof Mission !== 'undefined' && Mission && Mission.activeId && Mission.activeId();
    try { history.replaceState(history.state, '', '#' + shareUrl({ mission: mid }).split('#')[1]); } catch (e) { /* sandboxed or file: URL */ }
  }
  function applyUrl(p) {
    const num = (k, lo, hi) => { const s = p.get(k); if (s == null || !NUM.test(s)) return null; const v = +s; return v >= lo && v <= hi ? v : null; };
    const oat = num('oat', ENV.oat[0], ENV.oat[1]), elev = num('elev', ENV.elev[0], ENV.elev[1]), fuel = num('fuel', ENV.fuel[0], ENV.fuel[1]);
    if (oat != null) Sim.S.amb.oat = oat;
    if (elev != null) Sim.S.amb.elev = elev;
    if (fuel != null) setFuel(fuel);
    const m = p.get('m');
    if (m && typeof Mission !== 'undefined' && Mission && Mission.has && Mission.has(m)) setTimeout(() => { if (Sim.ac === ac) Mission.brief(m); }, 0);
  }
  /** clipboard first; resolves false when the (sandboxed) page may not use it */
  function copyText(text) {
    const legacy = () => { try { const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } catch (e) { return false; } };
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(() => true, () => legacy()); } catch (e) { /* fall through */ }
    return Promise.resolve(legacy());
  }
  function shareLink() {
    const url = shareUrl();
    copyText(url).then(ok => {
      if (ok) { toast('Link copied.'); return; }
      const box = root && root.querySelector('.cdu-link'); if (!box) return;
      box.hidden = false; const i = box.querySelector('input'); i.value = url; i.focus(); i.select();
    });
  }

  /* ---------------- environment setters (logic moved from ui.js) ---------------- */
  function setFuel(pct) {
    fuelPct = pct; const f = pct / 100;
    for (const t of Sim.ac.sys.fuel.tanks) { const q = t.q ?? 0.45; Sim.S.tank[t.k] = t.cap * (f <= 0.45 ? q * f / 0.45 : q + (1 - q) * (f - 0.45) / 0.55); }
  }
  const entry = (lo, hi, set) => s => { if (!NUM.test(s)) return 'FORMAT ERROR'; const v = +s; if (v < lo || v > hi) return 'ENTRY OUT OF RANGE'; set(v); syncUrl(); };
  function resetEnv() { const S = Sim.S; S.amb.oat = ENV.oat[2]; S.amb.elev = ENV.elev[2]; setFuel(ENV.fuel[2]); syncUrl(); }

  /* ---------------- page definitions ---------------- */
  // cell: { lab, val, cls: c cyan = enterable / w white = read-only / g green = active / d dim,
  //         set(text) -> error|undefined, copy() -> text, tap() }
  const arrow = (text, tap, cls = 'c') => ({ val: text, cls, tap });
  const ro = (lab, val, cls = 'w') => ({ lab, val, cls });

  function pageRows() {
    const S = Sim.S, sys = ac.sys, spec = sys.eng.spec, u = ac.units || {}, rows = [];
    if (page === 'INIT') {
      rows.push({ L: { lab: 'OAT  °C', val: nice(S.amb.oat), cls: 'c', set: entry(...ENV.oat.slice(0, 2), v => S.amb.oat = v), copy: () => nice(S.amb.oat) },
                  R: { lab: 'ELEVATION  FT', val: nice(S.amb.elev), cls: 'c', set: entry(...ENV.elev.slice(0, 2), v => S.amb.elev = v), copy: () => nice(S.amb.elev) } });
      rows.push({ L: { lab: 'FUEL LOAD  %', val: nice(fuelPct), cls: 'c', set: entry(...ENV.fuel.slice(0, 2), setFuel), copy: () => nice(fuelPct) },
                  R: ro(`FOB  ${u.fuel || ''}`, fmt0(S.fob || 0)) });
      rows.push({ hint: `OAT ${ENV.oat[0]} TO ${ENV.oat[1]}   ELEV ${ENV.elev[0]} TO ${fmt0(ENV.elev[1])}   FUEL ${ENV.fuel[0]} TO ${ENV.fuel[1]} %` });
      rows.push({ hint: 'TYPE A VALUE INTO THE SCRATCHPAD, THEN PRESS THE LINE KEY NEXT TO ITS FIELD' });
      rows.push({});
      rows.push({ L: arrow('<DEFAULTS', resetEnv), R: arrow('SHARE LINK>', shareLink) });
    } else if (page === 'GND') {
      if ((sys.elec.ext || []).length) rows.push({ L: { lab: 'EXT PWR', val: S.gnd.ext ? 'CONNECTED' : 'DISCONNECTED', cls: S.gnd.ext ? 'g' : 'w', tap: () => { S.gnd.ext = !S.gnd.ext; } }, R: { val: S.gnd.ext ? 'DISCONNECT>' : 'CONNECT>', cls: 'c', tap: () => { S.gnd.ext = !S.gnd.ext; } } });
      if (sys.bleed) rows.push({ L: { lab: 'AIR CART', val: S.gnd.air ? 'CONNECTED' : 'DISCONNECTED', cls: S.gnd.air ? 'g' : 'w', tap: () => { S.gnd.air = !S.gnd.air; } }, R: { val: S.gnd.air ? 'DISCONNECT>' : 'CONNECT>', cls: 'c', tap: () => { S.gnd.air = !S.gnd.air; } } });
      const rate = { lab: 'TIME ACCEL', val: '×' + S.rate, cls: 'c', copy: () => String(S.rate),
        set: s => { if (!NUM.test(s)) return 'FORMAT ERROR'; if (!RATES.includes(+s)) return 'ENTRY OUT OF RANGE'; S.rate = +s; },
        tap: () => { S.rate = RATES[(RATES.indexOf(S.rate) + 1) % RATES.length]; } };
      rows.push({ L: rate, R: { val: RATES.map(r => '×' + r).join(' '), cls: 'd' } });
      rows.push({ hint: 'GROUND SUPPLIES AND TIME ACCELERATION. TIME ×10 HURRIES IRS ALIGNMENT.' });
    } else if (page === 'PERF') {
      const E = S.env || {}, fighter = !!spec.fighter;
      const tmax = E.tmax, idleEgt = spec.idle.egt + 1.3 * (S.amb.oat - 15) + (1 - E.delta) * 40, idleN1 = spec.idle.n1 * Math.sqrt(E.theta);
      const f = (v, d = 0) => Number.isFinite(v) ? (d ? v.toFixed(d) : fmt0(v)) : '--';
      rows.push({ L: ro('PRESSURE RATIO  δ', f(E.delta, 3)), R: ro('TEMP RATIO  θ', f(E.theta, 3)) });
      rows.push({ L: ro('THRUST AVAILABLE  % RATED', f(E.delta * E.rated * 100, 1)), R: ro('FLAT RATED TO  °C', f(spec.flatT)) });
      rows.push({ L: ro(`MAX THRUST TODAY${fighter ? ' (MIL)' : ''}  LBF`, f(tmax)), R: ro('KN', Number.isFinite(tmax) ? (tmax * 0.0044482).toFixed(1) : '--') });
      rows.push({ L: ro(fighter ? 'RPM MAX  %' : 'N1 MAX  %', f(E.n1max, 1)), R: ro(fighter ? 'RPM IDLE  %' : 'N1 IDLE  %', f(idleN1, 1)) });
      rows.push({ L: ro('IDLE EGT ESTIMATE  °C', f(idleEgt)), R: ro('START EGT LIMIT  °C', f(spec.startLim)) });
      rows.push({ hint: 'VALUES FROM THE SYSTEMS MODEL AT THE OAT AND ELEVATION ON INIT' });
    } else if (page === 'DATA') {
      const all = factRows(), n = Math.max(1, Math.ceil(all.length / 5));
      dataPg = Math.min(dataPg, n - 1);
      for (const r of all.slice(dataPg * 5, dataPg * 5 + 5)) rows.push({ L: { lab: r.sec + '  ' + r.k, val: r.v, cls: 'w', wide: true } });
      while (rows.length < 5) rows.push({});
      rows.push({ L: dataPg > 0 ? arrow('<PREV', () => { dataPg--; }) : {}, R: dataPg < n - 1 ? arrow('NEXT>', () => { dataPg++; }) : {} });
      rows.pages = n; rows.pageNo = dataPg + 1;
    } else {
      rows.push({ L: arrow('<MISSIONS', () => typeof Mission !== 'undefined' && Mission && Mission.open()), R: arrow('CHECKLISTS>', () => typeof ECL !== 'undefined' && ECL && ECL.open(ECL.current)) });
      rows.push({ L: typeof About !== 'undefined' && About && typeof UI !== 'undefined' && UI && UI.modal ? arrow('<ABOUT / CREDITS', () => UI.modal(About.html(), { label: 'About Flight Deck' })) : {}, R: arrow('SHARE LINK>', shareLink) });
      rows.push({ hint: 'ABOUT HOLDS THE MODEL SOURCES, LICENCES AND WHAT THIS SIMULATOR IS NOT.' });
    }
    while (rows.length < 6) rows.push({});
    return rows;
  }

  /** the aircraft's own facts tables, flattened (strings are prose and stay in the guide) */
  function factRows() {
    const out = [];
    for (const [h, rows] of ac.facts || []) if (Array.isArray(rows)) for (const [k, v] of rows) out.push({ sec: String(h).toUpperCase(), k: String(k).toUpperCase(), v: String(v).replace(/<[^>]+>/g, '') });
    return out;
  }

  /* ---------------- DOM ---------------- */
  function build() {
    root = $('#pane-cdu'); if (!root) return;
    const lsk = s => [0, 1, 2, 3, 4, 5].map(i => `<button type="button" class="lsk" data-lsk="${s}${i + 1}" style="grid-area:${i + 2}/${s === 'L' ? 1 : 3}"><span aria-hidden="true">–</span></button>`).join('');
    root.innerHTML = `<div class="cdu" role="group" aria-label="Setup unit">
      <div class="cdu-grid">
        <div class="cdu-title"><span class="t"></span><span class="pg"></span></div>
        ${[0, 1, 2, 3, 4, 5].map(i => `<div class="cdu-row" style="grid-area:${i + 2}/2" data-r="${i}"><div class="cl"><span class="lab"></span><span class="val"></span></div><div class="cr"><span class="lab"></span><span class="val"></span></div><div class="hint"></div></div>`).join('')}
        <div class="cdu-sp" style="grid-area:8/2"><input type="text" class="sp" aria-label="Scratchpad" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="14" placeholder="​"></div>
        ${lsk('L')}${lsk('R')}
      </div>
      <div class="cdu-link" hidden><label>Copy this link <input type="text" readonly aria-label="Shareable link"></label></div>
      <div class="cdu-keys" role="toolbar" aria-label="Pages">
        ${PAGES.map(p => `<button type="button" class="ck pg" data-page="${p}">${TITLES[p]}</button>`).join('')}
        <button type="button" class="ck" data-ck="PREV" aria-label="Previous page">PREV</button><button type="button" class="ck" data-ck="NEXT" aria-label="Next page">NEXT</button>
        <button type="button" class="ck clr" data-ck="CLR" aria-label="Clear scratchpad">CLR</button>
      </div></div>`;
    cur = null;
  }

  const put = (el, txt, cls) => { if (el._t !== txt) { el._t = txt; el.textContent = txt; } if (cls !== undefined && el._c !== cls) { el._c = cls; el.className = el.className.replace(/\s*\bv-\w+/g, '') + (cls ? ' v-' + cls : ''); } };

  function draw() {
    if (!ac || !root || !root.firstChild) return;
    const pane = $('#pane-cdu'); if (pane && pane.hidden) return;
    const rows = pageRows(); cur = rows;
    const n = page === 'DATA' ? rows.pages : 1;
    put(root.querySelector('.cdu-title .t'), TITLES[page]);
    put(root.querySelector('.cdu-title .pg'), n > 1 ? `${rows.pageNo}/${n}` : '');
    root.querySelectorAll('.cdu-row').forEach((el, i) => {
      const r = rows[i] || {}, hint = r.hint != null;
      if (el._h !== hint) { el._h = hint; el.classList.toggle('is-hint', hint); }
      put(el.querySelector('.hint'), hint ? r.hint : '');
      for (const [side, q] of [['L', '.cl'], ['R', '.cr']]) {
        const c = r[side] || {}, cell = el.querySelector(q);
        put(cell.querySelector('.lab'), c.lab || ''); put(cell.querySelector('.val'), c.val || '', c.cls || '');
        cell.classList.toggle('wide', !!c.wide);
        const b = root.querySelector(`[data-lsk="${side}${i + 1}"]`), live = !!(c.set || c.tap || c.copy);
        if (b._on !== live) { b._on = live; b.disabled = !live; }
        const al = live ? `${(c.lab || c.val || '').toString().replace(/\s+/g, ' ')}${c.set ? ', ' + c.val : ''}` : ''; if (b._a !== al) { b._a = al; b.setAttribute('aria-label', al || 'line key ' + side + (i + 1)); }
      }
      el.classList.toggle('sel', i === sel && !hint);
    });
    const inp = root.querySelector('.sp'), show = msg || sp;
    if (inp.value !== show) inp.value = show;
    inp.classList.toggle('msg', !!msg);
    root.querySelectorAll('.ck.pg').forEach(b => { const on = b.dataset.page === page; if (b._on !== on) { b._on = on; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } });
    root.querySelector('[data-ck=PREV]').disabled = n < 2 || dataPg < 1; root.querySelector('[data-ck=NEXT]').disabled = n < 2 || dataPg >= n - 1;
  }

  /* ---------------- keys ---------------- */
  function selectable(i) { const r = cur && cur[i]; return !!(r && ((r.L && (r.L.set || r.L.tap || r.L.copy)) || (r.R && (r.R.set || r.R.tap || r.R.copy)))); }
  function setPage(p) { if (!PAGES.includes(p)) return; page = p; msg = ''; dataPg = p === 'DATA' ? dataPg : 0; sel = 0; draw(); for (let i = 0; i < 6 && !selectable(i); i++) sel = i + 1; sel = Math.min(sel, 5); draw(); }
  function pressLsk(side, i) {
    draw(); const c = cur && cur[i] && cur[i][side]; if (!c) return;
    msg = '';
    if (c.set && sp) { const err = c.set(sp); if (err) msg = err; else sp = ''; }
    else if (c.set && !sp && c.copy && !c.tap) sp = c.copy();
    else if (c.tap) c.tap();
    else if (c.copy) sp = c.copy();
    sel = i; draw();
  }
  function key(k) {
    if (!ac) return;
    k = String(k);
    if (/^[LR][1-6]$/.test(k)) return pressLsk(k[0], +k[1] - 1);
    const up = k.toUpperCase();
    if (up === 'GND SVC') return setPage('GND');
    if (PAGES.includes(up)) return setPage(up);
    if (up === 'CLR') { if (msg) msg = ''; else sp = sp.slice(0, -1); return draw(); }
    if (up === 'PREV') { if (page === 'DATA' && dataPg > 0) dataPg--; return draw(); }
    if (up === 'NEXT') { if (page === 'DATA') { dataPg++; } return draw(); }
    if (/^[0-9A-Za-z.\-\/ ]$/.test(k)) { msg = ''; if (sp.length < 14) sp += k.toUpperCase(); draw(); }
  }

  function bind() {
    document.addEventListener('click', e => {
      const t = ac && e.target.closest && e.target.closest('#pane-cdu button'); if (!t) return;
      if (t.dataset.lsk) key(t.dataset.lsk); else if (t.dataset.page) setPage(t.dataset.page); else if (t.dataset.ck) key(t.dataset.ck);
    });
    document.addEventListener('keydown', e => {
      const inCdu = ac && e.target.closest && e.target.closest('#pane-cdu'); if (!inCdu) return;
      if (e.target.matches('.cdu-link input')) { if (e.key === 'Escape') { e.target.closest('.cdu-link').hidden = true; e.stopPropagation(); } return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const isSp = e.target.matches('.sp');
      if (isSp && msg && e.key !== 'Tab') { msg = ''; e.target.value = sp; }
      if (e.key === 'Enter' && isSp) { e.preventDefault(); e.stopPropagation(); key((e.shiftKey ? 'R' : 'L') + (sel + 1)); return; }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && isSp) { e.preventDefault(); e.stopPropagation(); const d = e.key === 'ArrowDown' ? 1 : -1; for (let i = sel + d; i >= 0 && i < 6; i += d) if (selectable(i)) { sel = i; break; } draw(); return; }
      if ((e.key === 'PageUp' || e.key === 'PageDown') && isSp) { e.preventDefault(); e.stopPropagation(); key(e.key === 'PageUp' ? 'PREV' : 'NEXT'); return; }
      if (e.key === 'Escape' && isSp && sp) { e.preventDefault(); e.stopPropagation(); sp = ''; draw(); return; }
      if (isSp) { e.stopPropagation(); return; }   // typing into the scratchpad must never trigger shell shortcuts
      // a character typed while a CDU key has focus goes to the scratchpad
      if (e.key.length === 1 && /[0-9A-Za-z.\-\/]/.test(e.key)) { e.preventDefault(); e.stopPropagation(); key(e.key); const i = root.querySelector('.sp'); i.focus(); }
    }, true);
    document.addEventListener('input', e => {
      if (!ac || !e.target.matches || !e.target.matches('#pane-cdu .sp')) return;
      msg = ''; sp = e.target.value.toUpperCase().replace(/[^0-9A-Z.\-\/ ]/g, '').slice(0, 14); e.target.value = sp;
    });
    window.addEventListener('hashchange', () => { pendingUrl = !!hashParams(); });
  }

  /* ---------------- API ---------------- */
  function init(aircraft) {
    ac = aircraft; page = 'INIT'; dataPg = 0; sp = ''; msg = ''; sel = 0; fuelPct = ENV.fuel[2];
    build();
    if (pendingUrl) { pendingUrl = false; const p = hashParams(); if (p) applyUrl(p); }
    syncUrl(); draw();
  }

  pendingUrl = !!hashParams();
  bind();

  return { init, draw, key, shareUrl, syncUrl, copyText,
    get page() { return page; }, get scratchpad() { return msg || sp; } };
})();
