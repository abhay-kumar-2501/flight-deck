'use strict';
/* ============================================================
   FLIGHT DECK — simulation core
   Generic aircraft-systems model. Each aircraft file registers a
   factory in AC{} describing its controls and how they are wired
   into the systems below (electrical, APU, pneumatic, hydraulic,
   fuel, engines, flight controls).
   ============================================================ */
const AC = {};          // id -> factory()
const ACLIST = [];      // home-page cards
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * clamp(t);
const rng = n => [...Array(n)].map((_, i) => i + 1);

/* ---- control builders (d = description shown in the guide) ---- */
const K = {
  pb:  (id, label, d, o = {}) => ({ t: 'pb', id, label, d, def: o.def ?? !!o.norm, ...o }),
  sw:  (id, label, pos, def, d, o = {}) => ({ t: 'sw', id, label, pos, def: def ?? pos[0], d, ...o }),
  rot: (id, label, pos, def, d, o = {}) => ({ t: 'rot', id, label, pos, def: def ?? pos[0], d, ...o }),
  num: (id, label, r, def, d, o = {}) => ({ t: 'num', id, label, min: r[0], max: r[1], step: r[2] || 1, def, d, ...o }),
  mom: (id, label, d, o = {}) => ({ t: 'mom', id, label, d, ...o }),
  ind: (id, label, d, o = {}) => ({ t: 'ind', id, label, d, ...o }),
  thr: (id, label, n, d, o = {}) => ({ t: 'thr', id, label, n, d, min: 0, max: 1, def: 0, ...o }),
};
const OFFS = new Set(['OFF', 'CLOSE', 'CLOSED', 'SHUT', 'CUTOFF', 'STOP']);

const Sim = {
  ac: null, S: null, V: {}, C: {}, loc: {},

  load(id) {
    const ac = this.ac = AC[id]();
    this.C = {}; this.V = {}; this.loc = {};
    for (const a of ac.areas) for (const g of a.groups) for (const c of g.c) {
      if (this.C[c.id]) console.warn('duplicate control id', c.id);
      this.C[c.id] = c; this.loc[c.id] = { area: a.name, group: g.t };
      this.V[c.id] = c.t === 'thr' ? Array(c.n).fill(c.def) : c.def;
    }
    const sys = ac.sys, sp = sys.eng.spec;
    const S = this.S = {
      t: 0, rate: 1, amb: { oat: 15, elev: 0 }, gnd: { ext: true, air: false },
      elec: { batV: 25.4, ac: false, dc: false, src: [] },
      apu: { st: 'off', n: 0, egt: 15, avail: false, ff: 0, cool: 0, usedBleed: false },
      bleed: { L: 0, R: 0, load: [0, 0] },
      hyd: sys.hyd.map(() => ({ psi: 0 })),
      tank: {}, packs: [], cab: { temp: 15 },
      eng: rng(sys.eng.n).map(() => ({ nc: 0, n1: 0, n2: 0, n3: 0, lit: false, starting: false, p: 0, egt: 15, ff: 0,
        oilP: 0, oilT: 15, vib: 0, thr: 0, thrPct: 0, ab: 0, noz: sp.nozIdle || 0, lightT: 0, hot: false, hung: false,
        noStart: '', fuelP: false, rev: false, stActive: false, ran: false })),
      flap: 0, spd: 0, brk: 3000, irs: (sys.irs || []).map(() => ({ st: 'off', t: 0 })),
      lt: {}, fl: {}, av: {}, lamp: {}, latched: {}, pressed: {}, msgs: [], mw: false, mc: false, seen: new Set(), newAlerts: new Set(), msgT0: new Map(),
      fail: {}, agentFor: {}, bell: false, pumpsOn: 0, lampTest: 0, fireTest: 0, toTest: 0, page: ac.pages[0], toasts: [], hist: [], histT: 0, chime: 0,
    };
    for (const tk of sys.fuel.tanks) S.tank[tk.k] = tk.cap * (tk.q ?? 0.45);
    S.packs = (sys.packs || []).map(() => false);
    ac.init && ac.init(S, this.V);
    this.step(0.01);
    return ac;
  },

  note(t) { this.S.toasts.push(t); },

  /** is a control (or {id,on:[...]} reference) in an "on" position? */
  on(r) {
    if (!r) return false;
    if (typeof r === 'object') return r.on.includes(this.V[r.id]);
    const v = this.V[r], c = this.C[r];
    if (!c) { console.warn('unknown control', r); return false; }
    if (c.on) return c.on.includes(v);
    return v === true || (typeof v === 'string' && !OFFS.has(v));
  },

  set(id, v) {
    const c = this.C[id]; if (!c) return 'unknown control';
    if (c.latch && this.V[id] === true) return c.latchMsg || 'This cannot be undone from the flight deck.';
    const why = c.lock && c.lock(this.S, this.V, v, this);
    if (why) return why;
    this.V[id] = v;
    this.ac.onSet && this.ac.onSet(id, v, this.S, this.V, this);
    return null;
  },

  press(id) {
    const c = this.C[id], S = this.S, V = this.V; if (!c) return;
    const ev = c.ev || '';
    S.pressed[id] = S.t;
    if (c.need) {
      if ([].concat(c.need).some(r => this.on(r))) { for (const r of [].concat(c.need)) if (this.on(r)) S.agentFor[r] = S.t; S.latched[id] = c.lampCol || 'a'; this.note(c.needOk || 'Discharged.'); }
      else this.note(c.needMsg || 'Not armed.');
    }
    if (ev === 'mw') this.ack('w');
    else if (ev === 'mc') { this.ack('c'); if (!this.ac.sys.mw && !this.C.mw) this.ack('w'); } // no MASTER WARN fitted: CAUTION resets both
    else if (ev === 'lampTest') S.lampTest = 4;
    else if (ev === 'fireTest') { S.fireTest = 5; S.chime = 2; }
    else if (ev === 'toConfig') S.toTest = 8;
    else if (ev.startsWith('swap:')) { const [, a, b] = ev.split(':'); [V[a], V[b]] = [V[b], V[a]]; }
    else if (ev.startsWith('page:')) S.page = ev.slice(5);
    else if (ev.startsWith('note:')) this.note(ev.slice(5));
    this.ac.ev && this.ac.ev[id] && this.ac.ev[id](S, V, this);
  },

  /** acknowledge alerts of one level ('w' or 'c'): turns the master lamp off and
      un-boxes that level's lines. Alert metadata only: no system state changes. */
  ack(level) {
    const S = this.S; if (!S) return;
    if (level === 'w') S.mw = false; else if (level === 'c') S.mc = false;
    for (const x of S.msgs) if (x.l === level) S.newAlerts.delete(x.t);
  },

  tick(dtReal) {
    let dt = dtReal * this.S.rate;
    while (dt > 1e-6) { const h = Math.min(dt, 0.1); this.step(h); dt -= h; }
  },

  step(dt) {
    const { S, V, ac } = this, sys = ac.sys, sp = sys.eng.spec, on = r => this.on(r);
    S.t += dt; S.fl = {}; S.av = {}; S.lamp = { ...S.latched };
    if (S.lampTest > 0) S.lampTest -= dt;
    if (S.fireTest > 0) S.fireTest -= dt;
    if (S.toTest > 0) S.toTest -= dt;
    const engOn = i => S.eng[i].lit && !S.eng[i].starting;
    const anyEng = S.eng.some(e => e.lit || e.stActive);
    const fire = i => sys.eng.fire && on(sys.eng.fire[i]);

    /* ---------------- ELECTRICAL ---------------- */
    const E = S.elec, el = sys.elec, src = [];
    for (const id of el.ext || []) {
      if (S.gnd.ext) { if (on(id)) src.push('EXT'); else S.av[id] = 1; }
      else if (V[id] === true) V[id] = false;
    }
    for (const id of el.apuGen || []) {
      if (S.apu.avail) { if (on(id)) src.push('APU'); else S.av[id] = 1; }
      else if (V[id] === true && this.C[id].av) V[id] = false;
    }
    for (const [gi, g] of (el.gen || []).entries()) {
      const ok = !S.fail['gen' + gi] && engOn(g.eng) && on(g.id) && !(g.drive && V[g.drive] === true) && !fire(g.eng);
      if (ok) src.push('GEN'); else if (typeof g.id === 'string' && on(g.id)) S.fl[g.id] = 1;
    }
    const batOn = el.bat.some(on);
    E.ac = src.length > 0; E.src = src;
    E.dc = E.ac || (batOn && E.batV > 19);
    if (E.ac && batOn) E.batV += (28.0 - E.batV) * dt / 40;
    else if (batOn) E.batV += E.batV > 25.2 ? (25.2 - E.batV) * dt / 4 : -0.004 * dt;
    else E.batV += (25.4 - E.batV) * dt / 600;

    /* ---------------- APU / JFS ---------------- */
    const A = S.apu, ap = sys.apu;
    let bleedLoadAPU = false;
    if (ap) {
      const want = on(ap.master) && (E.dc || A.st === 'run' || A.st === 'start');
      if (ap.startKind === 'auto' && want && A.st === 'off') A.st = 'start';
      if (ap.startKind === 'rot' && V[ap.start] === 'START') {
        if (want && A.st === 'off') A.st = 'start';
        A.spring = (A.spring || 0) + dt; if (A.spring > 0.7) { V[ap.start] = 'ON'; A.spring = 0; }
      }
      if (ap.startKind === 'pb' && V[ap.start] === true) {
        if (want && A.st === 'off') A.st = 'start';
        if (A.avail || !want) V[ap.start] = false;
      }
      if (!want && (A.st === 'start' || A.st === 'run')) { A.st = (A.usedBleed && ap.cool) ? 'cool' : 'stop'; A.cool = ap.cool || 0; A.usedBleed = false; }
      if (want && A.st === 'cool') A.st = 'run';
      const apuB = ap.bleed && on(ap.bleed) && A.n >= 95;
      bleedLoadAPU = apuB; if (apuB) A.usedBleed = true;
      let egtT = S.amb.oat;
      switch (A.st) {
        case 'start': A.n += 100 / ap.t * dt * (A.n < 8 ? 0.5 : 1);
          egtT = A.n < 5 ? S.amb.oat : A.n < 55 ? ap.egtPk : lerp(ap.egtPk, ap.egtRun, (A.n - 55) / 45);
          if (A.n >= 100) { A.n = 100; A.st = 'run'; } break;
        case 'cool': A.cool -= dt; if (A.cool <= 0) A.st = 'stop'; /* falls through */
        case 'run': egtT = ap.egtRun + (apuB ? 110 : 0) + (src.includes('APU') ? 35 : 0) + (S.amb.oat - 15) * 0.9; break;
        case 'stop': A.n -= dt * (A.n > 30 ? 7 : 3); if (A.n <= 0) { A.n = 0; A.st = 'off'; } break;
      }
      A.egt += (egtT - A.egt) * dt / (A.st === 'stop' || A.st === 'off' ? 45 : 3.5);
      A.avail = A.n >= 95 && (A.st === 'start' || A.st === 'run' || A.st === 'cool');
      A.ff = A.avail ? ap.ff * (1 + (apuB ? 0.35 : 0)) : A.st === 'start' && A.n > 8 ? ap.ff * 0.5 : 0;
      if (ap.startKind === 'pb' && A.avail) S.av[ap.start] = 1;
    }

    /* ---------------- PNEUMATIC ---------------- */
    const B = S.bleed, bl = sys.bleed, n = sys.eng.n;
    if (bl) {
      const sup = [0, 0];
      if (bleedLoadAPU) sup[0] = Math.max(sup[0], 41 - S.amb.elev / 1000);
      if (S.gnd.air) sup[0] = Math.max(sup[0], 38);
      bl.eng.forEach((id, i) => {
        if (engOn(i) && on(id) && !fire(i)) { const s = i < n / 2 ? 0 : 1; sup[s] = Math.max(sup[s], 24 + 24 * Math.sqrt(S.eng[i].p)); }
        else if (on(id) && E.dc && ac.style === 'boeing') S.fl[id] = 1;
      });
      B.linked = bl.link(V, S);
      if (B.linked) sup[0] = sup[1] = Math.max(sup[0], sup[1]);
      B.L += (Math.max(0, sup[0] - (sup[0] > 0 ? B.load[0] : 0)) - B.L) * dt / 1.5;
      B.R += (Math.max(0, sup[1] - (sup[1] > 0 ? B.load[1] : 0)) - B.R) * dt / 1.5;
    }
    const psiSide = s => bl ? (s ? B.R : B.L) : 0;
    const load = [0, 0];

    /* ---------------- AIR CONDITIONING ---------------- */
    const starting = S.eng.some(e => e.stActive);
    (sys.packs || []).forEach((p, i) => {
      const cmd = on(p.id) && !(sys.packsAutoOff && starting);
      const run = cmd && (bl ? psiSide(p.side) > 12 : E.ac);
      S.packs[i] = run;
      if (run && bl) load[p.side] += 2.5;
      if (on(p.id) && !run && E.dc && typeof p.id === 'string' && !(sys.packsAutoOff && starting)) S.fl[p.id] = 1;
    });
    const nPk = S.packs.filter(Boolean).length;
    const tSel = sys.temp ? V[sys.temp] : 22;
    S.cab.temp += ((nPk ? tSel : S.amb.oat + (E.dc ? 3 : 0)) - S.cab.temp) * dt / (nPk ? 240 / nPk : 1500);

    /* ---------------- HYDRAULICS ---------------- */
    sys.hyd.forEach((h, k) => {
      let out = 0;
      for (const p of h.pumps) {
        let cmd = on(p.id); const pid = typeof p.id === 'object' ? p.id.id : p.id, v = V[pid];
        if (v === 'AUTO' && cmd) cmd = anyEng;
        let o = 0;
        if (cmd) {
          if (p.kind === 'edp') o = fire(p.eng) ? 0 : clamp((S.eng[p.eng].nc - 10) / (sp.idle.nc * 0.45));
          else if (p.kind === 'elec') o = E.ac ? 1 : 0;
          else if (p.kind === 'air') o = (B.L > 15 || B.R > 15) ? 1 : 0;
          if (o < 0.5 && E.dc && !(p.kind === 'edp' && ac.style === 'airbus' && !S.eng[p.eng].lit)) S.fl[p.id] = 1;
        } else if (ac.style === 'boeing' && E.dc && this.C[pid].t === 'pb') S.fl[pid] = 1;
        out = Math.max(out, o);
      }
      const H = S.hyd[k], leak = S.fail['hyd' + k], tgt = leak ? 0 : out * h.psi;
      H.cmd = h.pumps.some(p => { const pid = typeof p.id === 'object' ? p.id.id : p.id; return on(p.id) && (V[pid] !== 'AUTO' || anyEng); });
      H.psi += (tgt - H.psi) * dt / (tgt > H.psi ? 1.6 : leak ? 4 : 14);
      if (H.psi < 1) H.psi = 0;
    });
    const hydOK = S.hyd.some((H, k) => H.psi > sys.hyd[k].psi * 0.5);
    S.brk += ((hydOK ? sys.hyd[0].psi : 2600) - S.brk) * dt / (hydOK ? 3 : 2400);

    /* ---------------- FUEL ---------------- */
    const F = sys.fuel, pumpRun = {};
    let anyPump = false;
    for (const tk of F.tanks) for (const id of tk.pumps || []) {
      const run = on(id) && E.ac && S.tank[tk.k] > 1;
      pumpRun[id] = run; if (run) { anyPump = true; tk._p = true; }
      if ((on(id) || ac.style === 'boeing') && !run && E.dc) S.fl[id] = 1;
    }
    S.pumpsOn = Object.values(pumpRun).filter(Boolean).length;
    const xOpen = (F.xfeed || []).some(on);
    const draw = (k, amt) => {
      if (S.tank[k] > amt) { S.tank[k] -= amt; return true; }
      for (const tk of F.tanks) if (S.tank[tk.k] > amt && (xOpen || tk.auto)) { S.tank[tk.k] -= amt; return true; }
      return false;
    };
    if (A.ff > 0) draw(F.feed[0], A.ff / 3600 * dt);

    /* ---------------- ENGINES ---------------- */
    const theta = (S.amb.oat + 273.15) / 288.15;
    const delta = Math.pow(1 - 6.8756e-6 * S.amb.elev, 5.2559);
    const hotDay = Math.max(0, S.amb.oat - sp.flatT);
    const rated = 1 - 0.007 * hotDay;                         // thrust lapse above the flat-rating temperature
    const n1max = sp.max.n1 * Math.sqrt(Math.min(theta, (sp.flatT + 273.15) / 288.15)) * (1 - 0.0012 * hotDay);
    const idleN1 = sp.idle.n1 * Math.sqrt(theta);
    const egtIdle = sp.idle.egt + 1.3 * (S.amb.oat - 15) + (1 - delta) * 40;
    const egtMax = Math.min(sp.max.egt + 3.0 * (Math.min(S.amb.oat, sp.flatT) - 15), sp.egtRed - 8);
    const idleNc = sp.idle.nc, levers = V[sys.eng.thr];
    S.env = { theta, delta, rated, n1max, tmax: sp.thrust * delta * rated };

    S.eng.forEach((e, i) => {
      const c = sys.eng.ctl(i, V, S);
      const tla = levers[i];
      // starter availability
      let stOK = false, why = '';
      if (sp.startType === 'bleed') { stOK = psiSide(i < n / 2 ? 0 : 1) + (e.stActive ? 9 : 0) >= 20 && E.dc; why = !E.dc ? 'NO ELECTRICAL POWER' : 'NO BLEED AIR FOR STARTER'; }
      else if (sp.startType === 'electric') { stOK = E.ac; why = 'NO AC POWER FOR STARTER'; }
      else { stOK = A.avail || S.eng.some((o, j) => j !== i && o.lit && !o.starting && sp.xStart); why = sp.startWhy || 'STARTER NOT AVAILABLE'; }
      const wantSt = c.starter && e.nc < sp.cutout && !(e.lit && !e.starting);
      e.stActive = wantSt && stOK;
      e.noStart = wantSt && !stOK ? why : '';
      if (e.stActive && bl) load[i < n / 2 ? 0 : 1] += 9;
      if (c.starter && e.nc >= sp.cutout) sys.eng.cut && sys.eng.cut(i, V, S);

      // fuel
      const feedK = F.feed[i];
      const fuelCmd = c.fuel && !fire(i);
      const fuelFlow = fuelCmd && (c.auto ? (e.lit || (e.stActive && e.nc >= sp.fuelOnNc)) : true);
      e.fuelP = F.tanks.find(t => t.k === feedK).pumps.some(id => pumpRun[id]) || (xOpen && anyPump) || !!sp.fighter;
      if (e.lit && !fuelFlow) { e.lit = false; e.starting = false; e.p = 0; }

      if (!e.lit) {
        if (e.stActive) e.nc += (sp.motor - e.nc) * dt / sp.tauCrank;
        else e.nc -= e.nc * dt / (e.nc > 30 ? 11 : 17);
        if (e.nc < 0.05) e.nc = 0;
        if (fuelFlow && c.ign && e.nc >= 8 && E.dc) {
          e.lightT += dt; e.ff = sp.idle.ff * 0.45;
          if (e.lightT > (sp.lightDelay || 3)) {
            e.lit = true; e.starting = true; e.ncFuel = e.nc; e.hot = false; e.hung = false;
            e.startPeak = sp.startEgt + (S.amb.oat - 15) * 1.2 + Math.max(0, sp.fuelOnNc - e.nc) * (sp.hotK || 22) + Math.max(0, e.egt - 150) * 0.25;
          }
        } else { e.lightT = 0; e.ff = 0; }
        e.egt += (S.amb.oat - e.egt) * dt / 110;
        e.p = 0; e.ab = 0;
      } else if (e.starting) {
        const assist = (e.stActive || e.nc >= sp.cutout) && !(S.fail['hung' + i] && e.nc > 34);
        const prog = clamp((e.nc - e.ncFuel) / (idleNc - e.ncFuel));
        e.nc += (assist ? sp.accel * (0.55 + 0.9 * prog) : -0.35) * dt;
        e.hung = !assist;
        const egtT = S.fail['hot' + i] ? sp.startLim + 200 : !assist ? e.startPeak + 260 : prog < 0.5 ? e.startPeak : lerp(e.startPeak, egtIdle, (prog - 0.5) / 0.5);
        e.egt += (egtT - e.egt) * dt / (egtT > e.egt ? (S.fail['hot' + i] ? 8 : assist ? 3.2 : 9) : 5);
        e.ff = draw(feedK, e.ff / 3600 * dt) ? lerp(sp.idle.ff * 0.45, sp.idle.ff, prog) : 0;
        if (e.nc >= idleNc) { e.nc = idleNc; e.starting = false; e.ran = true; e.hung = false; }
        if (e.nc < 6) { e.lit = false; e.starting = false; }
        if (e.egt > sp.startLim) e.hot = true;
      } else {
        // running
        const canRev = sys.eng.rev && sys.eng.rev[i];
        e.rev = canRev && tla < -0.02;
        const fighterMil = sp.fighter ? clamp(tla) : 0;
        const ptgt = sp.fighter ? fighterMil : e.rev ? clamp(-tla) * 0.72 : clamp(tla);
        e.p += clamp(ptgt - e.p, -0.2 * dt, (0.07 + 0.3 * e.p) * dt);
        e.nc = idleNc + (sp.max.nc * Math.sqrt(Math.min(theta, 1.06)) - idleNc) * Math.pow(e.p, 0.55);
        const egtT = egtIdle + (egtMax - egtIdle) * Math.pow(e.p, 1.15) + (sp.fighter ? 0 : 0);
        e.egt += (egtT - e.egt) * dt / 2.2;
        if (sp.fighter) { const abT = e.p > 0.96 ? clamp(tla - 1) : 0; e.ab += clamp(abT - e.ab, -1.2 * dt, 0.8 * dt); }
        if (e.egt > sp.egtRed) e.hot = true;
      }
      // N1 / intermediate spool follow the core
      const n1T = e.lit && !e.starting ? idleN1 + (n1max - idleN1) * e.p : idleN1 * Math.pow(clamp((e.nc - 14) / (idleNc - 14)), 1.5);
      e.n1 += (n1T - e.n1) * dt / (n1T > e.n1 ? 0.6 : (e.lit ? 0.6 : 22));
      const niT = e.lit && !e.starting ? sp.idle.ni + (sp.max.ni - sp.idle.ni) * Math.pow(e.p, 0.7) : (sp.idle.ni || 0) * clamp((e.nc - 10) / (idleNc - 10));
      if (sp.spools === 3) { e.n3 = e.nc; e.n2 = (e.n2 || 0) + (niT - (e.n2 || 0)) * dt / 1.2; } else e.n2 = e.nc;

      // thrust and fuel flow
      const run = e.lit && !e.starting;
      let frac, ff;
      if (sp.fighter) {
        frac = run ? 0.055 + 0.945 * Math.pow(e.p, 1.6) : 0;
        e.thr = sp.thrust * delta * rated * frac + (sp.abThrust - sp.thrust) * delta * e.ab;
        ff = sp.idle.ff + (sp.max.ff - sp.idle.ff) * Math.pow(e.p, 1.5) * delta + (sp.abFF - sp.max.ff) * e.ab * delta;
        const nozT = !run ? sp.nozIdle : e.ab > 0.02 ? lerp(sp.nozMil + 0.2, sp.nozAb, e.ab) : lerp(sp.nozIdle, sp.nozMil, Math.pow(e.p, 0.7) * 1.25);
        e.noz += (nozT - e.noz) * dt / 0.8;
        e.thrPct = e.thr / (sp.abThrust * delta * rated) * 100;
      } else {
        frac = Math.pow(e.n1 / n1max, 2.2);
        const fIdle = Math.pow(idleN1 / n1max, 2.2);
        e.thr = sp.thrust * delta * rated * frac * (e.rev ? -0.42 : 1);
        ff = sp.idle.ff * Math.pow(delta, 0.6) + (sp.max.ff - sp.idle.ff) * delta * rated * Math.pow(clamp((frac - fIdle) / (1 - fIdle)), 0.92);
        e.thrPct = run ? clamp((frac - fIdle) / (1 - fIdle)) * 100 : 0;
      }
      if (run) { e.ff = ff; if (!draw(feedK, ff / 3600 * dt)) { e.lit = false; this.note(`ENG ${sys.eng.names[i]} flamed out — fuel starvation.`); } }
      // oil
      const oilPT = (S.fail['oil' + i] ? 0.08 : 1) * sp.oil[1] * Math.pow(e.nc / sp.max.nc, 1.25) * (1 + Math.max(0, 55 - e.oilT) * 0.006);
      e.oilP += (oilPT - e.oilP) * dt / 0.8;
      const oilTT = run ? 78 + 42 * e.p + (S.amb.oat - 15) * 0.4 : e.starting ? 45 : S.amb.oat;
      e.oilT += (oilTT - e.oilT) * dt / (oilTT > e.oilT ? 150 : 900);
      e.vib = e.n1 > 1 || e.nc > 5 ? 0.15 + 0.7 * (e.nc / 100) * (0.6 + 0.4 * Math.abs(Math.sin(S.t * 0.7 + i * 2))) : 0;
    });
    B.load = load;

    /* ---------------- FLIGHT CONTROLS / MISC ---------------- */
    const fc = sys.fc;
    if (fc) {
      if (fc.flaps) { const tgt = fc.map[V[fc.flaps]] ?? 0; if (hydOK || (fc.elec && E.ac)) S.flap += clamp(tgt - S.flap, -dt / 32, dt / 32); S.flapTgt = tgt; }
      if (fc.spd) { const c = this.C[fc.spd], ix = c.pos.indexOf(V[fc.spd]); const tgt = ix <= (fc.spdArm ?? 0) ? 0 : (ix - (fc.spdArm ?? 0)) / (c.pos.length - 1 - (fc.spdArm ?? 0)); if (hydOK) S.spd += clamp(tgt - S.spd, -dt / 1.5, dt / 1.5); }
    }
    (sys.irs || []).forEach((r, i) => {
      const I = S.irs[i], o = on(r) && E.dc;
      if (!o) { I.st = 'off'; I.t = 0; }
      else if (I.st === 'off') { I.st = 'align'; I.t = sys.irsT || 420; }
      else if (I.st === 'align') { I.t -= dt; if (I.t <= 0) I.st = 'nav'; }
    });
    for (const k in sys.lt || {}) { const r = sys.lt[k]; S.lt[k] = E.dc && (Array.isArray(r) ? r.some(on) : on(r)); }
    if (S.fireTest > 0) { for (const id of sys.eng.fire || []) S.lamp[id] = 'r'; for (const id of sys.fireLamps || []) S.lamp[id] = 'r'; }

    S.bell = S.fireTest > 0;
    const fireChk = (key, id, name) => { const f = S.fail[key]; if (!f || !this.C[id]) return; S.lamp[id] = 'r'; S.bell = true;
      if (on(id) && S.agentFor[id] > f.t0) { f.out = (f.out || 0) + dt; if (f.out > 3) { delete S.fail[key]; this.note(name + ' fire extinguished.'); } } };
    (sys.eng.fire || []).forEach((id, i) => fireChk('fire' + i, id, 'Engine ' + sys.eng.names[i]));
    fireChk('apufire', 'fireapu', 'APU');
    if (sys.mw && S.mw) S.lamp[sys.mw] = 'r';
    if (sys.mc && S.mc) S.lamp[sys.mc] = 'a';
    ac.tick && ac.tick(S, V, dt, this);
    this.messages();

    S.histT += dt;
    if (S.histT >= 0.5) { S.histT = 0; S.hist.push(S.eng.map(e => [sp.fighter ? e.nc : e.n1, e.egt, e.thr, e.ff])); if (S.hist.length > 360) S.hist.shift(); }
  },

  messages() {
    const { S, V, ac } = this, sys = ac.sys, sp = sys.eng.spec, E = S.elec, m = [];
    const P = (l, t) => m.push({ l, t }), nm = i => sys.eng.names[i], EN = sys.eng.n > 1 ? 'ENG ' : 'ENGINE';
    if (!E.dc) { S.msgs = []; S.seen.clear(); S.newAlerts.clear(); S.msgT0.clear(); return; }
    const anyRun = S.eng.some(e => e.lit && !e.starting);
    if (S.fireTest > 0) P('w', 'FIRE WARNING TEST');
    S.eng.forEach((e, i) => {
      const N = (EN + nm(i)).trim();
      if (S.fail['fire' + i]) P('w', `${N} FIRE`);
      if (e.hot) P('w', `${N} ${sp.fighter ? 'OVERTEMP' : 'EGT OVER LIMIT'}`);
      if (e.hung) P('c', `${N} START FAULT — HUNG START`);
      if (e.noStart) P('c', `${N} START: ${e.noStart}`);
      if (e.lit && !e.starting && e.oilP < sp.oil[0]) P('w', `${N} OIL LO PR`);
      if (e.lit && !e.fuelP) P('c', `${N} FUEL LO PR`);
      if (sys.eng.fire && this.on(sys.eng.fire[i])) P('c', `${N} FIRE SWITCH PULLED`);
      else if (e.ran && !e.lit && anyRun) P('c', `${N} SHUT DOWN`);
      if (e.starting) P('i', `${N} STARTING`);
      if (e.rev) P('g', `${N} REV`);
    });
    if (S.fail.apufire) P('w', 'APU FIRE');
    (sys.elec.gen || []).forEach((g, gi) => { if (S.fail['gen' + gi] && this.on(g.id)) P('c', `${g.name || 'GEN ' + (gi + 1)} FAULT — SWITCH IT OFF`); });
    sys.hyd.forEach((h, k) => { if (S.fail['hyd' + k] && S.hyd[k].cmd) P('c', `HYD ${h.name} FLUID LEAK — PUMPS OFF`); });
    if (anyRun) {
      sys.hyd.forEach((h, k) => { if (S.hyd[k].psi < h.psi * 0.6) P('c', `HYD ${h.name} SYS LO PR`); });
      if (!E.ac) P('c', 'ELEC AC BUS OFF — NO GENERATOR ONLINE');
      // take-off configuration
      const fc = sys.fc, lv = V[sys.eng.thr];
      if (fc && !sp.fighter && lv.some(x => x > 0.55)) {
        if (fc.flaps && !fc.to.includes(V[fc.flaps])) P('w', 'CONFIG FLAPS NOT IN T.O. RANGE');
        if (fc.spd && S.spd > 0.02) P('w', 'CONFIG SPEED BRAKES NOT RETRACTED');
        if (fc.pbrk && this.on(fc.pbrk)) P('w', 'CONFIG PARK BRAKE ON');
      }
    }
    if (!E.ac) P(E.batV < 22 ? 'c' : 'i', E.batV < 22 ? 'BATTERY LOW' : 'ON BATTERY POWER ONLY');
    let tot = 0; for (const k in S.tank) tot += S.tank[k];
    S.fob = tot;
    if (tot < sys.fuel.low) P('c', 'FUEL QTY LOW');
    if (S.toTest > 0) {
      const fc = sys.fc, bad = [];
      if (fc.flaps && !fc.to.includes(V[fc.flaps])) bad.push('FLAPS');
      if (S.spd > 0.02) bad.push('SPD BRK');
      if (fc.pbrk && this.on(fc.pbrk)) bad.push('PARK BRK');
      P(bad.length ? 'c' : 'g', bad.length ? 'T.O. CONFIG TEST: ' + bad.join(', ') : 'T.O. CONFIG NORMAL');
    }
    if (sys.apu && sys.apu.memo !== false) { if (S.apu.avail) P('g', (sys.apu.name || 'APU') + (sys.apu.availTxt || ' AVAIL')); else if (S.apu.st === 'start') P('i', (sys.apu.name || 'APU') + ' STARTING'); }
    if (sys.fc && sys.fc.pbrk && this.on(sys.fc.pbrk)) P('g', 'PARK BRK');
    const al = S.irs.filter(I => I.st === 'align');
    if (al.length) P('i', `${sys.irsName || 'IRS'} IN ALIGN ${Math.ceil(Math.max(...al.map(I => I.t)) / 60)} MN`);
    for (const [r, t, l] of sys.memo || []) if (this.on(r)) P(l || 'g', t);
    ac.msgs && ac.msgs(S, V, P, this);
    // master warning / caution
    const now = new Set();
    for (const x of m) if (x.l === 'w' || x.l === 'c') { now.add(x.t); if (!S.seen.has(x.t)) { if (x.l === 'w') S.mw = true; else S.mc = true; S.chime = x.l === 'w' ? 2 : 1; S.newAlerts.add(x.t); } }
    S.seen = now;
    for (const t of S.newAlerts) if (!now.has(t)) S.newAlerts.delete(t);
    // first-seen sim time per line, so displays can order and box new alerts
    const t0 = new Map();
    for (const x of m) { x.t0 = S.msgT0.get(x.t) ?? S.t; t0.set(x.t, x.t0); }
    S.msgT0 = t0;
    if (![...now].length) { S.mw = false; S.mc = false; }
    const ord = { w: 0, c: 1, i: 2, g: 3 };
    S.msgs = m.sort((a, b) => ord[a.l] - ord[b.l]);
  },
};
