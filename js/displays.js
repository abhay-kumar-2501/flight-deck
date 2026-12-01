'use strict';
/* ============================================================
   FLIGHT DECK — displays and alerting (stream B)
   Upper engine display (Airbus E/WD, Boeing EICAS, F-16 round
   gauges, F/A-18 IFEI), the alert message block, master WARN /
   CAUT lamp state, the narrow-screen alert bar, the system display
   pages and the live data pane.

   Rendering: every display is built once per aircraft in init()
   and then patched (attributes, text, classes), never rebuilt with
   innerHTML. A requestAnimationFrame loop renders at up to 30 fps
   while the cockpit is on screen and stops when the tab or the
   cockpit is hidden. Needles are eased between sim ticks; the
   digits always show the model's current value.

   Public: Displays.init(ac), draw(), setPage(p), ack(level).
   ============================================================ */
const Displays = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const FRAME_MS = 1000 / 30, SD_MS = 100, DATA_MS = 200, CHART_MS = 500;
  const W = 440;                    // upper display viewBox width (about CSS px in a 440 px column)

  let ac = null, up = null, msg = null, sd = null, data = null;
  let raf = 0, last = 0, lastSd = 0, lastData = 0, lastChart = 0, chartK = 0;

  /* ---------------- small DOM helpers ---------------- */
  const $id = id => document.getElementById(id);
  function h(tag, cls_, parent, text) {
    const e = document.createElement(tag);
    if (cls_) e.className = cls_;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function s(tag, at, parent, text) {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  // write-through caches: touch the DOM only when something actually changed
  const txt = (n, t) => { if (n._t !== t) { n._t = t; n.textContent = t; } };
  const cls = (n, c) => { if (n._c !== c) { n._c = c; n.setAttribute('class', c); } };
  const att = (n, k, v) => { const key = '_a' + k; if (n[key] !== v) { n[key] = v; n.setAttribute(k, v); } };
  const f0 = x => Math.round(x).toLocaleString('en-US');
  const fmt = (v, dec) => (Number.isFinite(v) ? (dec ? v.toFixed(dec) : f0(v)) : '--');
  const shown = n => !!n && !n.hidden && n.offsetParent !== null;
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  /** replace any previous root of ours inside a mount point */
  function mount(parent, cls_) {
    if (!parent) return null;
    const first = cls_.split(' ')[0];
    for (const old of [...parent.children]) if (old.classList.contains(first)) old.remove();
    return h('div', cls_, parent);
  }

  /* ================================================================
     UPPER DISPLAY
     ================================================================ */
  /** a round dial; returns an updater (value, state, easing).
      o: a0 / sweep in degrees (SVG, clockwise), box 'lr' | 'top' | 'in', lim 'tick' | 'band', face, ticks */
  function dial(g, cx, cy, r, o, parent, fs) {
    const min = g.min || 0, span = (g.max - min) || 1;
    const fr = v => clamp((v - min) / span);
    const pt = (f, rr) => { const a = (o.a0 + o.sweep * f) * Math.PI / 180; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; };
    const arc = (fa, fb, rr) => { const [x0, y0] = pt(fa, rr), [x1, y1] = pt(fb, rr); return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${rr} ${rr} 0 ${(fb - fa) * o.sweep > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
    const radial = (f, r0, r1, c) => { const [x0, y0] = pt(f, r0), [x1, y1] = pt(f, r1); return s('line', { x1: x0.toFixed(1), y1: y0.toFixed(1), x2: x1.toFixed(1), y2: y1.toFixed(1), class: c }, G); };
    const G = s('g', { class: 'dial' }, parent);
    if (o.face) s('circle', { cx, cy, r: r + 5, class: 'face' }, G);
    s('path', { d: arc(0, 1, r), class: 'sc' }, G);
    const nt = o.ticks || 4;
    for (let i = 0; i <= nt; i++) radial(i / nt, r - (o.face ? 6 : 4), r, 'tk');
    if (o.lim === 'band' && g.amb != null && g.red != null) s('path', { d: arc(fr(g.amb), fr(g.red), r + 3), class: 'lim-a' }, G);
    if (o.lim && g.red != null) radial(fr(g.red), r - 5, r + 6, 'lim-r');
    const N = s('g', { class: 'ndl', transform: `translate(${cx} ${cy}) rotate(${o.a0})` }, G);
    s('line', { x1: 0, y1: 0, x2: r + 2, y2: 0 }, N);
    if (o.face) s('circle', { cx, cy, r: 3, class: 'hub' }, G);
    let box = null, val;
    const bw = Math.max(fs * 3.4, r * 1.25), bh = fs + 4;
    if (o.box === 'lr') {                       // Airbus: readout to the lower right of the hub, clear of the needle's sweep
      const top = cy + (r + 3) * Math.sin((o.a0 + o.sweep - 360) * Math.PI / 180) + 2;
      box = s('rect', { x: cx - 4, y: top.toFixed(1), width: bw.toFixed(1), height: bh, class: 'box' }, G);
      val = s('text', { x: (cx - 4 + bw - 3).toFixed(1), y: (top + bh - 4).toFixed(1), 'text-anchor': 'end', class: 'v', 'font-size': fs }, G, '');
    } else if (o.box === 'top') {               // Boeing: readout above the dial
      const x = cx - bw * 0.3, y = cy - r - bh - 3;
      box = s('rect', { x: x.toFixed(1), y: y.toFixed(1), width: bw.toFixed(1), height: bh, class: 'box' }, G);
      val = s('text', { x: (x + bw - 3).toFixed(1), y: (y + bh - 4).toFixed(1), 'text-anchor': 'end', class: 'v', 'font-size': fs }, G, '');
    } else {                                    // analogue: value in the dial's open bottom
      val = s('text', { x: cx, y: (cy + r * 0.62).toFixed(1), 'text-anchor': 'middle', class: 'v', 'font-size': fs }, G, '');
    }
    let eased = null;
    return (v, state, k) => {
      const f = fr(v);
      eased = eased == null ? f : eased + (f - eased) * k;
      att(N, 'transform', `translate(${cx} ${cy}) rotate(${(o.a0 + o.sweep * eased).toFixed(1)})`);
      txt(val, fmt(v, g.dec));
      const c = state ? ' ' + state : '';
      cls(N, 'ndl' + c); cls(val, 'v' + c); if (box) cls(box, 'box' + c);
    };
  }

  /** colour state of a gauge value, from the model's own limits (fighter instruments carry no colour) */
  function stateOf(g, e, v, sp, style) {
    if (style === 'fighter') return '';
    if (g.k === 'egt' && e.starting && v > sp.startLim) return 'red';
    if (g.k === 'oilP' && e.lit && !e.starting && v < sp.oil[0]) return 'red';
    if (g.red != null && v >= g.red) return 'red';
    if (g.amb != null && v >= g.amb) return 'amb';
    return '';
  }
  const valOf = (e, g) => (e[g.k] ?? 0) * (g.mul || 1);

  function buildUpper(root) {
    const S = Sim.S, d = ac.disp, n = S.eng.length, sp = ac.sys.eng.spec, style = ac.style;
    const ifei = ac.id === 'f18';
    const svg = s('svg', { class: 'ewd-svg', role: 'img', 'aria-label': ac.engTitle || 'Engine display' }, root);
    const upd = [];      // per-frame updaters (S, easing)
    let y = 8;
    const label = (x, yy, t, c = 'lbl', anchor = 'middle', size = 12) => s('text', { x, y: yy, 'text-anchor': anchor, class: c, 'font-size': size }, svg, t);

    if (ifei) {
      /* ---- F/A-18 IFEI: monochrome LCD block, left value / label / right value ---- */
      const rws = [...d.g, ...d.rows], top = y, rh = 22;
      s('rect', { x: 60, y: top, width: W - 120, height: rh * (rws.length + 1) + 14, rx: 2, class: 'lcd-bg' }, svg);
      y += 24;
      for (const g of rws) {
        label(W / 2, y, g.l, 'lcd lcd-l', 'middle', 12);
        const vs = S.eng.map((_, i) => s('text', { x: i ? W / 2 + 44 : W / 2 - 44, y, 'text-anchor': i ? 'start' : 'end', class: 'lcd lcd-v', 'font-size': 17 }, svg, ''));
        upd.push(S2 => S2.eng.forEach((e, i) => txt(vs[i], fmt(valOf(e, g), g.dec))));
        y += rh;
      }
      label(W / 2, y, 'FUEL', 'lcd lcd-l', 'middle', 12);
      const fuel = s('text', { x: W / 2 + 44, y, 'text-anchor': 'start', class: 'lcd lcd-v', 'font-size': 17 }, svg, '');
      const bingo = s('text', { x: W / 2 - 44, y, 'text-anchor': 'end', class: 'lcd lcd-v', 'font-size': 12 }, svg, '');
      upd.push(S2 => { txt(fuel, f0(S2.fob || 0)); txt(bingo, Sim.V.bingo != null ? 'BINGO ' + f0(Sim.V.bingo) : ''); });
      y = top + rh * (rws.length + 1) + 14;
    } else if (n === 1) {
      /* ---- single engine (F-16): analogue round gauges, then digital rows ---- */
      const G = d.g.length, cw = W / G, r = Math.min(38, cw * 0.34), cy = y + r + 8;
      d.g.forEach((g, i) => {
        const cx = cw * (i + 0.5);
        const u = dial(g, cx, cy, r, { a0: 135, sweep: 270, box: 'in', face: true, ticks: 10 }, svg, 13);
        label(cx, (cy - r * 0.32).toFixed(1), g.l, 'lbl', 'middle', 11);
        label(cx, cy + r + 20, g.u, 'unit', 'middle', 11);
        upd.push((S2, k) => { const e = S2.eng[0], v = valOf(e, g); u(v, stateOf(g, e, v, sp, style), k); });
      });
      y = cy + r + 26;
      for (const rw of d.rows) {
        y += 18;
        label(24, y, rw.l, 'lbl', 'start', 12);
        const v = s('text', { x: W - 64, y, 'text-anchor': 'end', class: 'v', 'font-size': 14 }, svg, '');
        label(W - 58, y, rw.u, 'unit', 'start', 11);
        upd.push(S2 => txt(v, fmt(valOf(S2.eng[0], rw), rw.dec)));
      }
    } else {
      /* ---- multi-engine E/WD (Airbus) or EICAS (Boeing) ---- */
      const mid = 54, cw = (W - mid) / n, col = i => (i < n / 2 ? 0 : mid) + cw * (i + 0.5);
      const bus = style === 'airbus';
      const r = Math.min(n >= 4 ? 27 : 36, cw * 0.34), fs = n >= 4 ? 12 : 14;
      const o = bus ? { a0: 160, sweep: 220, box: 'lr', lim: 'tick' } : { a0: 180, sweep: 210, box: 'top', lim: 'band' };
      for (const g of d.g) {
        if (!bus) y += fs + 7;                                     // room for the readout above the dial
        const cy = y + r + 4;
        S.eng.forEach((_, i) => {
          const cx = col(i) - (bus ? 6 : 0);
          const u = dial(g, cx, cy, r, o, svg, fs);
          const rev = (g.k === 'thrPct' || g.k === 'n1') && ac.sys.eng.rev && ac.sys.eng.rev[i]
            ? s('text', { x: cx, y: (cy - r * 0.3).toFixed(1), 'text-anchor': 'middle', class: 'rev', 'font-size': 11, visibility: 'hidden' }, svg, 'REV') : null;
          upd.push((S2, k) => { const e = S2.eng[i], v = valOf(e, g); u(v, stateOf(g, e, v, sp, style), k); if (rev) att(rev, 'visibility', e.rev ? 'visible' : 'hidden'); });
        });
        label(W / 2, cy - 2, g.l, 'lbl', 'middle', 13);
        label(W / 2, cy + 12, g.u, 'unit', 'middle', 11);
        y = cy + (bus ? (r + 3) * 0.342 + fs + 8 : (r + 3) * 0.5 + 6);
      }
      for (const rw of d.rows) {
        y += 17;
        const vs = S.eng.map((_, i) => s('text', { x: (col(i) + 20).toFixed(1), y, 'text-anchor': 'end', class: 'v', 'font-size': 14 }, svg, ''));
        const t = label(W / 2, y, '', 'lbl', 'middle', 11);
        s('tspan', {}, t, rw.l + ' '); s('tspan', { class: 'unit' }, t, rw.u);
        upd.push(S2 => S2.eng.forEach((e, i) => txt(vs[i], fmt(valOf(e, rw), rw.dec))));
      }
      y += 16;
      S.eng.forEach((_, i) => label(col(i), y, ac.sys.eng.names[i], 'dim', 'middle', 11));
      y += 2;
    }

    /* ---- bottom line: fuel on board, and the flap lever (magenta while the flaps travel to it) ---- */
    const fc = ac.sys.fc;
    if (!ifei) {
      y += 20;
      label(8, y, 'FOB', 'lbl', 'start', 12);
      const fob = s('text', { x: 116, y, 'text-anchor': 'end', class: 'v', 'font-size': 14 }, svg, '');
      label(122, y, ac.units.fuel, 'unit', 'start', 11);
      upd.push(S2 => txt(fob, f0(S2.fob || 0)));
      if (fc && fc.flaps) {
        label(W - 60, y, 'FLAPS', 'lbl', 'end', 12);
        const fl = s('text', { x: W - 8, y, 'text-anchor': 'end', class: 'v', 'font-size': 14 }, svg, '');
        upd.push(S2 => { txt(fl, String(Sim.V[fc.flaps])); cls(fl, Math.abs(S2.flap - (S2.flapTgt || 0)) > 0.01 ? 'tgt' : 'v'); });
      }
    }
    y += 8;
    att(svg, 'viewBox', `0 0 ${W} ${Math.ceil(y)}`);
    const off = h('div', 'dsp-off', root);
    h('b', null, off, 'DISPLAY UNPOWERED');
    h('span', null, off, 'Switch on a battery to wake the aircraft.');
    return { root, upd };
  }

  function drawUpper(S, k) {
    const on = S.elec.dc;
    up.root.classList.toggle('is-off', !on);
    if (on) for (const u of up.upd) u(S, k);
  }

  /* ================================================================
     MESSAGES, MASTER LAMPS, ALERT BAR
     ================================================================ */
  const SEV = { w: 'Warning', c: 'Caution', i: 'Advisory', g: 'Memo' };
  function buildMsgs(root) {
    // Airbus: warnings/cautions on the left, memos on the right. Others: one prioritised list.
    const lists = ac.style === 'airbus' ? [h('div', 'ml ml-alert', root), h('div', 'ml ml-memo', root)] : [h('div', 'ml', root)];
    for (const l of lists) l._map = new Map();
    return { root, lists };
  }
  /** keyed patch of one list: reuse a node per message text, move only what moved, drop what went */
  function patch(list, items) {
    let cur = list.firstChild;
    for (const it of items) {
      let node = list._map.get(it.t);
      if (!node) {
        node = h('div'); node._key = it.t;
        h('span', 'sr', node, SEV[it.l] + ': '); node.appendChild(document.createTextNode(it.t));
        list._map.set(it.t, node);
      }
      cls(node, it.c);
      if (node === cur) cur = cur.nextSibling; else list.insertBefore(node, cur);
    }
    while (cur) { const nx = cur.nextSibling; list._map.delete(cur._key); cur.remove(); cur = nx; }
  }
  function drawMsgs(S) {
    const boxed = m => S.newAlerts && S.newAlerts.has(m.t) && (m.l === 'w' ? S.mw : S.mc);
    const item = m => ({ t: m.t, l: m.l, c: 'm m-' + m.l + (boxed(m) ? ' is-new' : '') });
    if (msg.lists.length === 2) {
      patch(msg.lists[0], S.msgs.filter(m => m.l === 'w' || m.l === 'c').map(item));
      patch(msg.lists[1], S.msgs.filter(m => m.l === 'i' || m.l === 'g').map(item));
    } else patch(msg.lists[0], S.msgs.map(item));
  }

  const lampId = lv => (lv === 'w' ? (ac.sys.mw || (Sim.C.mw && 'mw')) : (ac.sys.mc || (Sim.C.mc && 'mc'))) || null;
  function lamp(el, lit, absent) {
    if (!el) return;
    el.classList.toggle('is-lit', lit);
    el.classList.toggle('is-absent', absent);
    const st = absent ? 'absent' : lit ? 'lit' : 'off';
    if (el.dataset.state !== st) {
      el.dataset.state = st;
      el.setAttribute('aria-label', (el.id === 'annun-mw' ? 'Master warning' : 'Master caution') + (lit ? ', lit: press to acknowledge' : ''));
    }
  }
  function drawLamps(S) {
    const pwr = S.elec.dc, test = pwr && S.lampTest > 0;
    lamp($id('annun-mw'), pwr && (S.mw || test), !lampId('w'));
    lamp($id('annun-mc'), pwr && (S.mc || test), !lampId('c'));
  }
  function drawAlertbar(S) {
    const bar = $id('alertbar'); if (!bar) return;
    const al = S.elec.dc ? S.msgs.filter(m => m.l === 'w' || m.l === 'c') : [];
    if (!al.length) { if (!bar.hidden) bar.hidden = true; return; }
    const top = al[0];
    if (bar.hidden) bar.hidden = false;
    cls(bar, 'ab-' + top.l);
    txt(bar, `${top.l === 'w' ? 'WARNING' : 'CAUTION'} · ${top.t}${al.length > 1 ? ` (+${al.length - 1})` : ''}`);
  }

  /** acknowledge one level: press the aircraft's own MASTER WARN / CAUT control so checklists see it */
  function ack(level) {
    if (!ensure()) return;
    const id = lampId(level);
    if (id && Sim.C[id]) Sim.press(id); else Sim.ack(level);
    if (typeof refresh === 'function') refresh();
    draw(true);
  }

  /* ================================================================
     SYSTEM DISPLAY PAGES (logic moved from ui.js, values unchanged)
     ================================================================ */
  let rows = null;
  /** collector: pages call tile() as before; it records a row and returns '' so their string concatenation still works */
  const tile = (l, v, u = '', c = '', bar) => { rows.push({ l, v: String(v), u, c, bar }); return ''; };
  const genOk = (S, g) => S.eng[g.eng].lit && !S.eng[g.eng].starting && Sim.on(g.id) && !(g.drive && Sim.V[g.drive] === true);
  const pumpId = p => (typeof p.id === 'object' ? p.id.id : p.id);
  // a pump shows LO only when it is commanded on (Boeing pump lights also come on for a switched-off pump)
  const pumpState = (S, p) => (!Sim.on(p.id) ? 'OFF' : S.fl[pumpId(p)] ? 'LO' : 'ON');
  const PAGES = {
    ENG(S, ac) { const sp = ac.sys.eng.spec; return S.eng.map((e, i) => tile(`ENG ${ac.sys.eng.names[i]} OIL PRESS`, e.oilP.toFixed(0), 'PSI', e.lit && !e.starting && e.oilP < sp.oil[0] ? 'r' : '') + tile(`ENG ${ac.sys.eng.names[i]} OIL TEMP`, e.oilT.toFixed(0), '°C') + tile(`ENG ${ac.sys.eng.names[i]} VIB`, e.vib.toFixed(1), sp.fighter ? '' : 'N1') + tile(`ENG ${ac.sys.eng.names[i]} STATE`, e.lit ? (e.starting ? 'STARTING' : e.rev ? 'REVERSE' : e.ab > 0.05 ? 'AFTERBURNER' : 'RUNNING') : e.stActive ? 'CRANKING' : e.nc > 1 ? 'RUN-DOWN' : 'OFF', '', e.lit && !e.starting ? '' : 'c')).join(''); },
    ELEC(S, ac) { const E = S.elec, el = ac.sys.elec, src = E.src;
      return tile('BATTERY', E.batV.toFixed(1), 'V', E.batV < 22 ? 'a' : '') + tile('DC BUS', E.dc ? 'POWERED' : 'OFF', '', E.dc ? '' : 'a') + tile('AC BUS', E.ac ? 'POWERED' : 'OFF', '', E.ac ? '' : 'a')
        + ((el.ext || []).length ? tile('EXT POWER', !S.gnd.ext ? 'NOT CONNECTED' : src.includes('EXT') ? 'ON BUS' : 'AVAIL', '', src.includes('EXT') ? '' : 'w') : '')
        + (ac.sys.apu && (el.apuGen || []).length ? tile('APU GEN', src.includes('APU') ? 'ON BUS' : S.apu.avail ? 'AVAIL' : 'OFF', '', src.includes('APU') ? '' : 'w') : '')
        + (el.gen || []).map((g, i) => { const ok = genOk(S, g); return tile(g.name || `GEN ${i + 1}`, ok ? (el.vf ? Math.round(360 + S.eng[g.eng].nc * 4.2) + ' HZ' : '400 HZ') : (g.drive && Sim.V[g.drive] === true ? 'DISCONNECTED' : 'OFF'), ok ? (el.volts || '115 V') : '', ok ? '' : 'a'); }).join('')
        + tile('POWER SOURCE', src.length ? [...new Set(src)].join(' + ') : E.dc ? 'BATTERY' : 'NONE', '', 'c'); },
    HYD(S, ac) { return ac.sys.hyd.map((hs, k) => tile(`${hs.name} SYSTEM`, f0(S.hyd[k].psi), 'PSI', S.hyd[k].psi < hs.psi * 0.6 ? 'a' : '', S.hyd[k].psi / hs.psi) + tile(`${hs.name} PUMPS`, hs.pumps.map(p => pumpState(S, p)).join(' '), 'per pump', 'w')).join('') + tile('BRAKE ACCU', f0(S.brk), 'PSI'); },
    FUEL(S, ac) { const F = ac.sys.fuel; return F.tanks.map(t => tile(t.name, f0(S.tank[t.k]), ac.units.fuel, S.tank[t.k] < 1 ? 'a' : '', S.tank[t.k] / t.cap)).join('') + tile('FUEL ON BOARD', f0(S.fob || 0), ac.units.fuel, 'c') + tile('TOTAL FUEL FLOW', f0(S.eng.reduce((a, e) => a + e.ff, 0) + S.apu.ff), ac.units.ff, 'c') + ((F.xfeed || []).length ? tile('CROSSFEED', F.xfeed.some(id => Sim.on(id)) ? 'OPEN' : 'CLOSED', '', 'w') : ''); },
    AIR(S, ac) { const B = S.bleed, bl = ac.sys.bleed;
      return (bl ? tile('LEFT DUCT', B.L.toFixed(0), 'PSI', B.L < 15 ? 'a' : '', B.L / 50) + tile('RIGHT DUCT', B.R.toFixed(0), 'PSI', B.R < 15 ? 'a' : '', B.R / 50) + tile('CROSS / ISOLATION', B.linked ? 'OPEN' : 'CLOSED', '', 'w') : tile('BLEED', 'NONE', 'electric architecture', 'c'))
        + (ac.sys.packs || []).map((p, i) => tile(p.name || `PACK ${i + 1}`, S.packs[i] ? 'RUNNING' : 'OFF', '', S.packs[i] ? '' : 'w')).join('')
        + tile('CABIN TEMP', S.cab.temp.toFixed(1), '°C') + (ac.sys.temp ? tile('SELECTED', Sim.V[ac.sys.temp], '°C', 'm') : '') + tile('CABIN ALT', f0(S.amb.elev), 'FT', 'w') + tile('OUTFLOW VALVE', 'OPEN', 'on ground', 'w'); },
    APU(S, ac) { const A = S.apu, ap = ac.sys.apu; if (!ap) return tile('APU', 'NOT FITTED', '', 'w');
      return tile((ap.name || 'APU') + ' STATE', { off: 'OFF', start: 'STARTING', run: 'RUNNING', cool: 'COOL-DOWN', stop: 'SHUTTING DOWN' }[A.st], '', A.avail ? '' : 'w') + tile('SPEED N', A.n.toFixed(0), '%', '', A.n / 100) + tile('EGT', A.egt.toFixed(0), '°C', A.egt > ap.egtPk + 60 ? 'a' : '') + tile('FUEL FLOW', f0(A.ff), ac.units.ff) + (ap.bleed ? tile('APU BLEED', Sim.on(ap.bleed) && A.avail ? 'OPEN' : 'CLOSED', '', 'w') : ''); },
    FCTL(S, ac) { const fc = ac.sys.fc || {};
      return (fc.flaps ? tile('FLAP LEVER', Sim.V[fc.flaps], '', 'm') + tile('FLAP POSITION', (S.flap * 100).toFixed(0), '% travel', '', S.flap) : '') + (fc.spd ? tile('SPEED BRAKE', (S.spd * 100).toFixed(0), '%', S.spd > 0.02 ? 'a' : '', S.spd) : '')
        + tile('LANDING GEAR', 'DOWN', '& locked') + tile('PARK BRAKE', fc.pbrk && Sim.on(fc.pbrk) ? 'SET' : 'RELEASED', '', 'w') + tile('BRAKE ACCU', f0(S.brk), 'PSI') + tile('WEIGHT ON WHEELS', 'GROUND', '', 'w'); },
    STS(S, ac) { const env = S.env || {};
      return S.irs.map((I, i) => tile(`${ac.sys.irsName || 'IRS'} ${i + 1}`, I.st === 'off' ? 'OFF' : I.st === 'nav' ? 'ALIGNED' : `ALIGN ${mmss(I.t)}`, '', I.st === 'nav' ? '' : I.st === 'off' ? 'w' : 'c')).join('')
        + tile('OAT', S.amb.oat, '°C', 'w') + tile('PRESSURE RATIO δ', (env.delta || 1).toFixed(3), '', 'w') + tile('THRUST AVAILABLE', ((env.delta || 1) * (env.rated || 1) * 100).toFixed(0), '% of rated', (env.rated || 1) < 1 ? 'a' : '')
        + tile('LIGHTS ON', Object.keys(S.lt).filter(k => S.lt[k]).join(' ').toUpperCase() || 'NONE', '', 'w') + tile('ELAPSED', mmss(S.t), 'min', 'w') + (ac.sts ? ac.sts(S, Sim.V, tile) : ''); },
  };

  function buildSd() {
    const pane = $id('pane-sd'); if (!pane) return null;
    const keys = mount($id('sdTabs') || pane, 'dsp-sdkeys sk-row');
    keys.setAttribute('role', 'group'); keys.setAttribute('aria-label', 'System display page');
    const btn = {};
    for (const p of ac.pages) {
      const b = h('button', 'sk', keys, (ac.pageNames && ac.pageNames[p]) || p);
      b.type = 'button'; b.dataset.page = p; btn[p] = b;
    }
    const root = mount(pane, 'dsp-sd');
    root.dataset.style = ac.style; root.dataset.ac = ac.id;
    const syn = h('div', 'sd-syn', root);
    const list = h('div', 'sd-rows', root);
    const off = h('div', 'dsp-off', root); h('b', null, off, 'DISPLAY UNPOWERED');
    return { keys, btn, root, syn, list, rowEls: [], page: null, synUpd: [] };
  }

  /* ---------------- schematic synoptics (ELEC / HYD / FUEL / AIR) ----------------
     Drawn from the model's own topology (sys.elec, sys.hyd[].pumps, sys.fuel, sys.bleed,
     sys.packs): sources -> buses / ducts -> consumers. Green = powered / pressurised /
     flowing, amber = commanded but failed or lost, dim = off, white outline = available.
     It is a schematic of the simulator's model, not the aircraft's synoptic layout. */
  function buildSynoptic(host, page) {
    const sys = ac.sys, upd = [];
    if (!['ELEC', 'HYD', 'FUEL', 'AIR'].includes(page) || (page === 'AIR' && !sys.bleed)) return upd;
    const svg = s('svg', { class: 'syn-svg', role: 'img', 'aria-label': `${page} schematic of the simulator's model` }, host);
    const live = (el, base, fn) => upd.push(S => cls(el, base + ' ' + (fn(S) || 'off')));
    const box = (x, y, w, hh, label, fn, o = {}) => {
      const g = s('g', {}, svg), r = s('rect', { x, y, width: w, height: hh, rx: 2, class: 'sn' }, g);
      s('text', { x: x + w / 2, y: y + (o.sub ? hh / 2 - 1 : hh / 2 + 4), 'text-anchor': 'middle', class: 'st', 'font-size': o.fs || 10 }, g, label);
      if (fn) live(r, 'sn', fn);
      let sub = null;
      if (o.sub) { sub = s('text', { x: x + w / 2, y: y + hh - 5, 'text-anchor': 'middle', class: 'sv', 'font-size': 10 }, g, ''); upd.push(S => txt(sub, o.sub(S))); }
      return { x, y, w, h: hh, cx: x + w / 2, g, r };
    };
    const line = (pts, fn) => { const p = s('path', { d: 'M' + pts.map(q => q.map(v => v.toFixed(1)).join(' ')).join(' L'), class: 'sl' }, svg); if (fn) live(p, 'sl', fn); return p; };
    const valve = (x, y, open) => {
      const g = s('g', {}, svg), c = s('circle', { cx: x, cy: y, r: 6, class: 'sv-c' }, g), b = s('line', { x1: x - 5, y1: y, x2: x + 5, y2: y, class: 'sv-b' }, g);
      upd.push(S => { const o = open(S); cls(c, 'sv-c ' + (o ? 'on' : 'off')); att(b, 'transform', o ? '' : `rotate(90 ${x} ${y})`); });
    };
    const row = (n, y, hh, maxW, label, fn, o) => { const gap = 6, w = Math.min(maxW, (W - 8 - gap * (n - 1)) / n), x0 = (W - (w * n + gap * (n - 1))) / 2; return [...Array(n)].map((_, i) => box(x0 + i * (w + gap), y, w, hh, label(i), fn && (S => fn(S, i)), o && o(i))); };
    let H = 0;

    if (page === 'ELEC') {
      const el = sys.elec, src = [];
      (el.ext || []).forEach((id, k) => src.push({ l: el.ext.length > 1 ? 'EXT ' + (k + 1) : 'EXT', st: S => (!S.gnd.ext ? 'off' : Sim.on(id) ? 'on' : 'avail') }));
      (el.apuGen || []).forEach((id, k) => src.push({ l: el.apuGen.length > 1 ? 'APU ' + (k + 1) : 'APU', st: S => (!S.apu.avail ? 'off' : Sim.on(id) ? 'on' : 'avail') }));
      (el.gen || []).forEach((g, i) => src.push({ l: g.name || 'GEN ' + (i + 1), st: S => (genOk(S, g) ? 'on' : S.fail['gen' + i] && Sim.on(g.id) ? 'flt' : 'off') }));
      const top = row(src.length, 6, 26, 64, i => src[i].l, (S, i) => src[i].st(S));
      const acBus = box(8, 64, W - 16, 18, 'AC BUS', S => (S.elec.ac ? 'on' : 'flt'));
      top.forEach((b, i) => line([[b.cx, b.y + b.h], [b.cx, acBus.y]], S => (src[i].st(S) === 'on' ? 'on' : 'off')));
      const dcBus = box(8, 112, W - 16, 18, 'DC BUS', S => (S.elec.dc ? 'on' : 'off'));
      line([[W - 40, acBus.y + acBus.h], [W - 40, dcBus.y]], S => (S.elec.ac ? 'on' : 'off'));
      s('text', { x: W - 34, y: 101, class: 'st', 'font-size': 10 }, svg, 'TR');
      const bats = row(el.bat.length, 154, 26, 72, i => (Sim.C[el.bat[i]] ? Sim.C[el.bat[i]].label : 'BAT ' + (i + 1)), (S, i) => (Sim.on(el.bat[i]) && S.elec.batV > 19 ? 'on' : 'off'));
      bats.forEach((b, i) => line([[b.cx, b.y], [b.cx, dcBus.y + dcBus.h]], S => (Sim.on(el.bat[i]) && S.elec.batV > 19 ? 'on' : 'off')));
      H = 186;
    } else if (page === 'HYD') {
      const n = sys.hyd.length, cw = (W - 8) / n;
      sys.hyd.forEach((hs, k) => {
        const x0 = 4 + k * cw, np = hs.pumps.length, gap = 4, pw = Math.min(46, (cw - 12 - gap * (np - 1)) / np), px0 = x0 + (cw - (pw * np + gap * (np - 1))) / 2;
        const sb = box(x0 + 6, 96, cw - 12, 38, hs.name, S => (S.hyd[k].psi >= hs.psi * 0.6 ? 'on' : S.hyd[k].cmd ? 'flt' : 'off'), { sub: S => f0(S.hyd[k].psi) + ' PSI' });
        hs.pumps.forEach((p, j) => {
          const lab = p.kind === 'edp' ? (pw >= 40 ? 'ENG ' : 'E') + ac.sys.eng.names[p.eng] : p.kind === 'elec' ? (pw >= 36 ? 'ELEC' : 'EL') : 'AIR';
          const st = S => ({ ON: 'on', LO: 'flt', OFF: 'off' }[pumpState(S, p)]);
          const b = box(px0 + j * (pw + gap), 8, pw, 24, lab, st);
          line([[b.cx, b.y + b.h], [b.cx, 64], [sb.cx, 64], [sb.cx, sb.y]], S => (st(S) === 'on' && S.hyd[k].psi > 1 ? 'on' : st(S) === 'flt' ? 'flt' : 'off'));
        });
      });
      H = 142;
    } else if (page === 'FUEL') {
      const F = sys.fuel, T = F.tanks, n = sys.eng.n;
      const tanks = row(T.length, 8, 40, 64, i => T[i].k, null);
      tanks.forEach((b, i) => {
        const t = T[i], fill = s('rect', { x: b.x + 1, y: b.y + 1, width: b.w - 2, height: 0, class: 'sf' });
        b.g.insertBefore(fill, b.r.nextSibling);   // fill level sits above the frame, under the label
        upd.push(S => { const f = clamp(S.tank[t.k] / t.cap), hh = (b.h - 2) * f; att(fill, 'y', (b.y + b.h - 1 - hh).toFixed(1)); att(fill, 'height', hh.toFixed(1)); });
        (t.pumps || []).forEach((id, j) => { const c = s('circle', { cx: b.x + 6 + j * 7, cy: b.y + 6, r: 2.5, class: 'sp' }, svg); live(c, 'sp', S => (!Sim.on(id) ? 'off' : S.fl[id] ? 'flt' : 'on')); });
      });
      const engs = row(n, 128, 24, 64, i => (n > 1 ? 'ENG ' + sys.eng.names[i] : 'ENGINE'), (S, i) => (S.eng[i].lit ? 'on' : 'off'));
      const yx = 92;
      if ((F.xfeed || []).length) {
        line([[engs[0].cx, yx], [engs[n - 1].cx, yx]], S => (F.xfeed.some(id => Sim.on(id)) ? 'on' : 'off'));
        F.xfeed.forEach((id, j) => valve(engs[0].cx + (engs[n - 1].cx - engs[0].cx) * (j + 0.5) / F.xfeed.length, yx, () => Sim.on(id)));
      }
      engs.forEach((b, i) => {
        const tb = tanks[T.findIndex(t => t.k === F.feed[i])];
        const st = S => { const e = S.eng[i]; return e.lit && !e.fuelP ? 'flt' : e.ff > 0 ? 'on' : 'off'; };
        line([[tb.cx, tb.y + tb.h], [tb.cx, 70], [b.cx, 70], [b.cx, b.y]], st);
      });
      H = 160;
    } else if (page === 'AIR') {
      const bl = sys.bleed, n = sys.eng.n, yd = 70, side = i => (i < n / 2 ? 0 : 1);
      line([[16, yd], [W / 2 - 10, yd]], S => (S.bleed.L > 15 ? 'on' : 'off'));
      line([[W / 2 + 10, yd], [W - 16, yd]], S => (S.bleed.R > 15 ? 'on' : 'off'));
      valve(W / 2, yd, S => S.bleed.linked);
      s('text', { x: W / 2, y: yd - 10, 'text-anchor': 'middle', class: 'st', 'font-size': 10 }, svg, 'X BLEED');
      const srcs = bl.eng.map((id, i) => ({ l: 'ENG ' + sys.eng.names[i], side: side(i), st: S => (S.eng[i].lit && !S.eng[i].starting && Sim.on(id) ? 'on' : 'off'), v: () => Sim.on(id) }));
      if (sys.apu && sys.apu.bleed) srcs.unshift({ l: sys.apu.name || 'APU', side: 0, st: S => (Sim.on(sys.apu.bleed) && S.apu.n >= 95 ? 'on' : 'off'), v: () => Sim.on(sys.apu.bleed) });
      srcs.unshift({ l: 'GND AIR', side: 0, st: S => (S.gnd.air ? 'on' : 'off'), v: S => S.gnd.air });
      for (const sd_ of [0, 1]) {
        const list = srcs.filter(x => x.side === sd_), x0 = sd_ ? W / 2 + 14 : 8, span = W / 2 - 22, gap = 5, w = Math.min(60, (span - gap * (list.length - 1)) / list.length);
        list.forEach((x, j) => { const b = box(x0 + j * (w + gap), 8, w, 24, x.l, x.st); line([[b.cx, b.y + b.h], [b.cx, yd]], x.st); valve(b.cx, 48, x.v); });
      }
      (sys.packs || []).forEach((p, i) => {
        const same = sys.packs.filter(q => q.side === p.side), j = same.indexOf(p), x0 = p.side ? W / 2 + 14 : 8, span = W / 2 - 22, w = Math.min(70, span / same.length - 6);
        const b = box(x0 + j * (w + 6) + (span - same.length * (w + 6)) / 2, 104, w, 24, p.name || 'PACK ' + (i + 1), S => (S.packs[i] ? 'on' : Sim.on(p.id) && S.elec.dc ? 'flt' : 'off'));
        line([[b.cx, yd], [b.cx, b.y]], S => (S.packs[i] ? 'on' : 'off'));
      });
      H = 136;
    }
    att(svg, 'viewBox', `0 0 ${W} ${H}`);
    h('p', 'syn-cap', host, "Schematic of the simulator's model, not the aircraft's synoptic layout.");
    return upd;
  }
  function drawSd(S) {
    for (const p in sd.btn) { const b = sd.btn[p], a = p === S.page; if (b._p !== a) { b._p = a; b.classList.toggle('on', a); b.setAttribute('aria-pressed', a); } }
    const on = S.elec.dc;
    sd.root.classList.toggle('is-off', !on);
    if (!on) return;
    if (sd.page !== S.page) { sd.page = S.page; sd.syn.replaceChildren(); sd.synUpd = buildSynoptic(sd.syn, S.page); }
    for (const u of sd.synUpd) u(S);
    rows = [];
    (PAGES[S.page] || PAGES.STS)(S, ac);
    const els = sd.rowEls;
    while (els.length < rows.length) {
      const r = h('div', 'sd-row', sd.list), l = h('span', 'l', r), v = h('span', 'v', r), u = h('span', 'u', r), bar = h('span', 'bar', r), fill = h('i', null, bar);
      els.push({ r, l, v, u, bar, fill });
    }
    els.forEach((e, i) => {
      const x = rows[i];
      if (!x) { if (!e.r.hidden) e.r.hidden = true; return; }
      if (e.r.hidden) e.r.hidden = false;
      txt(e.l, x.l); txt(e.v, x.v); txt(e.u, x.u); cls(e.v, 'v' + (x.c ? ' c-' + x.c : ''));
      const hasBar = x.bar != null;
      cls(e.bar, hasBar ? 'bar' : 'bar is-empty');
      if (hasBar) { const w = (clamp(x.bar) * 100).toFixed(0) + '%'; if (e.fill._w !== w) { e.fill._w = w; e.fill.style.width = w; } }
    });
    rows = null;
  }
  function setPage(p) {
    if (!ensure() || !ac.pages.includes(p)) return;
    Sim.S.page = p; draw(true);
  }

  /* ================================================================
     DATA PANE: per-engine table, totals, chart
     ================================================================ */
  function buildData() {
    const pane = $id('pane-data'); if (!pane) return null;
    const S = Sim.S, sp = ac.sys.eng.spec, nm = ac.sys.eng.names, u = ac.units;
    const root = mount(pane, 'dsp-data');
    const def = [], R = (l, f) => def.push({ l, f });
    if (sp.fighter) R('RPM %', e => e.nc.toFixed(1));
    else { R('N1 % (fan)', e => e.n1.toFixed(1)); R(sp.spools === 3 ? 'N2 % (IP)' : 'N2 % (core)', e => e.n2.toFixed(1)); if (sp.spools === 3) R('N3 % (HP core)', e => e.n3.toFixed(1)); }
    R((ac.egtName || 'EGT') + ' °C', e => e.egt.toFixed(0));
    R('Thrust lbf', e => f0(e.thr)); R('Thrust kN', e => (e.thr * 0.0044482).toFixed(1));
    R('% of max rated', e => (e.thr / (sp.abThrust || sp.thrust) * 100).toFixed(1));
    R(`Fuel flow ${u.ff.toLowerCase()}`, e => f0(e.ff));
    if (sp.fighter) R('Nozzle %', e => (e.noz * 100).toFixed(0));
    R('Oil press psi', e => e.oilP.toFixed(0)); R('Oil temp °C', e => e.oilT.toFixed(0)); R('Vibration', e => e.vib.toFixed(2));
    const tbl = h('table', 'dt', root), hr = h('tr', null, h('thead', null, tbl));
    h('th', null, hr, '');
    for (const x of nm) h('th', null, hr, sp.fighter && nm.length === 1 ? sp.name : 'ENG ' + x).scope = 'col';
    const tb = h('tbody', null, tbl);
    const cells = def.map(dd => { const tr = h('tr', null, tb); h('th', null, tr, dd.l).scope = 'row'; return S.eng.map(() => h('td', null, tr, '')); });
    const tot = h('div', 'sd-rows dt-tot', root);
    const totRow = l => { const r = h('div', 'sd-row', tot); h('span', 'l', r, l); const v = h('span', 'v c-c', r), un = h('span', 'u', r); h('span', 'bar is-empty', r); return { v, un }; };
    const T = { thr: totRow('TOTAL THRUST'), kn: totRow('TOTAL THRUST'), ff: totRow('TOTAL FUEL FLOW'), end: totRow('ENDURANCE AT THIS FLOW'), max: totRow('MAX THRUST TODAY') };
    if (ac.sys.apu) T.apu = totRow(ac.sys.apu.name || 'APU');
    const keys = h('div', 'sk-row dt-keys', root);
    keys.setAttribute('role', 'group'); keys.setAttribute('aria-label', 'Chart quantity');
    const kb = [sp.fighter ? 'RPM' : 'N1', ac.egtName || 'EGT', 'THRUST', 'FUEL FLOW'].map((t, i) => { const b = h('button', 'sk', keys, t); b.type = 'button'; b.dataset.ck = i; return b; });
    const legend = h('div', 'dt-legend', root);
    nm.forEach((x, i) => { const it = h('span', 'lg lg' + i, legend); h('i', null, it); it.appendChild(document.createTextNode(nm.length === 1 ? 'ENGINE' : 'ENG ' + x)); });
    h('span', 'lg-note', legend, 'last 3 min');
    const cv = h('canvas', 'dt-chart', root);
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Chart of the selected engine quantity over the last three minutes');
    const D = { root, def, cells, T, kb, cv, size: [0, 0], col: null };
    if (window.ResizeObserver) { D.ro = new ResizeObserver(() => { lastChart = 0; }); D.ro.observe(cv); }
    return D;
  }
  function drawData(S) {
    const sp = ac.sys.eng.spec, u = ac.units, T = data.T;
    data.def.forEach((dd, r) => S.eng.forEach((e, i) => txt(data.cells[r][i], dd.f(e))));
    const tot = S.eng.reduce((a, e) => a + e.thr, 0), ff = S.eng.reduce((a, e) => a + e.ff, 0) + S.apu.ff, end = ff > 1 ? (S.fob / ff) : 0;
    txt(T.thr.v, f0(tot)); txt(T.thr.un, 'lbf');
    txt(T.kn.v, (tot * 0.0044482).toFixed(0)); txt(T.kn.un, 'kN');
    txt(T.ff.v, f0(ff)); txt(T.ff.un, u.ff);
    txt(T.end.v, ff > 1 ? `${Math.floor(end)}h ${String(Math.floor(end % 1 * 60)).padStart(2, '0')}m` : '--');
    txt(T.max.v, f0((S.env?.tmax || 0) + (sp.abThrust ? (sp.abThrust - sp.thrust) * S.env.delta : 0))); txt(T.max.un, 'lbf / eng');
    if (T.apu) txt(T.apu.v, `${S.apu.n.toFixed(0)}% · ${S.apu.egt.toFixed(0)}°C`);
    data.kb.forEach((b, i) => { const a = i === chartK; if (b._p !== a) { b._p = a; b.classList.toggle('on', a); b.setAttribute('aria-pressed', a); } });
  }
  function drawChart(S) {
    const cv = data.cv, dpr = window.devicePixelRatio || 1, cw = cv.clientWidth, ch = cv.clientHeight;
    if (!cw || !ch) return;
    const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    if (!data.col) {
      const cs = getComputedStyle(document.documentElement), v = (k, d) => cs.getPropertyValue(k).trim() || d;
      data.col = { line: v('--g-line', '#1E2A36'), dim: v('--g-dim', '#8794A1'), a: v('--g-cyan', '#35D6FF'), b: v('--g-white', '#F2F5F7'), mono: v('--mono', 'monospace') };
    }
    const g = cv.getContext('2d'), C = data.col, H = S.hist, k = chartK, pad = 8 * dpr, top = 14 * dpr;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, pw, ph);
    let mx = 1; for (const smp of H) for (const e of smp) mx = Math.max(mx, Math.abs(e[k]));
    mx *= 1.1;
    const Y = v => ph - pad - (ph - pad - top) * v / mx;
    g.font = `${11 * dpr}px ${C.mono}`; g.lineWidth = dpr; g.strokeStyle = C.line; g.fillStyle = C.dim; g.textBaseline = 'bottom';
    for (let i = 0; i <= 4; i++) { const y = Math.round(Y(mx * i / 4)) + 0.5; g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke(); g.fillText(f0(mx * i / 4), 4 * dpr, y - 2 * dpr); }
    const step = pw / 360;
    for (let e = 0; e < S.eng.length; e++) {
      g.strokeStyle = e % 2 ? C.b : C.a; g.lineWidth = 2 * dpr; g.setLineDash(e >= 2 ? [6 * dpr, 4 * dpr] : []);
      g.beginPath();
      H.forEach((smp, i) => { const x = pw - (H.length - 1 - i) * step, y = Y(Math.max(0, smp[e][k])); i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke();
    }
    g.setLineDash([]);
  }

  /* ================================================================
     LIFECYCLE
     ================================================================ */
  /** make sure the displays are built for the loaded model (true when ready) */
  function ensure() {
    if (!Sim.S || !Sim.ac) return false;
    if (Sim.ac !== ac) init(Sim.ac);
    return true;
  }
  function init(a) {
    ac = a || Sim.ac; if (!ac || !Sim.S) return;
    const upHost = $id('du-upper'), msgHost = $id('du-msgs');
    up = msg = null;
    if (upHost) { const root = mount(upHost, 'dsp-ewd'); root.dataset.style = ac.style; root.dataset.ac = ac.id; up = buildUpper(root); }
    if (msgHost) { const root = mount(msgHost, 'dsp-msgs'); root.dataset.style = ac.style; root.dataset.ac = ac.id; root.setAttribute('aria-label', 'Alert messages'); msg = buildMsgs(root); }
    sd = buildSd();
    if (data && data.ro) data.ro.disconnect();
    data = buildData();
    start(); draw(true);
  }

  function render(now, dt) {
    if (!Sim.S || !Sim.ac) return;
    const simEl = $id('sim'); if (simEl && simEl.hidden) return;
    if (Sim.ac !== ac) { init(Sim.ac); return; }    // aircraft reloaded or reset: rebuild for the new model instance
    const S = Sim.S, k = 1 - Math.exp(-dt / 0.09);
    if (up) drawUpper(S, k);
    if (msg) drawMsgs(S);
    drawLamps(S); drawAlertbar(S);
    if (sd && now - lastSd >= SD_MS && shown(sd.root)) { lastSd = now; drawSd(S); }
    if (data && shown(data.root)) {
      if (now - lastData >= DATA_MS) { lastData = now; drawData(S); }
      if (now - lastChart >= CHART_MS) { lastChart = now; drawChart(S); }
    }
  }
  /** render now: called by the shell's frame loop and after user actions; a no-op if a frame was just drawn */
  function draw(force) {
    const now = performance.now();
    if (!force && now - last < 15) return;
    const dt = last ? Math.min(0.25, (now - last) / 1000) : 1;
    last = now;
    if (force) lastSd = lastData = lastChart = 0;
    render(now, force ? 1 : dt);
  }
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (ts - last < FRAME_MS - 2) return;
    const dt = last ? Math.min(0.25, (ts - last) / 1000) : 0.033;
    last = ts; render(ts, dt);
  }
  const simEl = $id('sim');
  const onScreen = () => !document.hidden && !(simEl && simEl.hidden);
  function start() { if (!raf && onScreen()) raf = requestAnimationFrame(loop); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  const wake = () => (onScreen() ? start() : stop());
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', wake);
  if (simEl && window.MutationObserver) new MutationObserver(wake).observe(simEl, { attributes: true, attributeFilter: ['hidden'] });

  /* input: page softkeys, chart keys and the master lamps (delegated, so the shell may re-render its markup) */
  document.addEventListener('click', e => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    const pg = t.closest('.dsp-sdkeys [data-page]'); if (pg) { setPage(pg.dataset.page); return; }
    const ck = t.closest('.dt-keys [data-ck]'); if (ck) { chartK = +ck.dataset.ck; draw(true); return; }
    if (t.closest('#annun-mw')) ack('w');
    else if (t.closest('#annun-mc')) ack('c');
  });

  return { init, draw: () => draw(false), setPage, ack };
})();
