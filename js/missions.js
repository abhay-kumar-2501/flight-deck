'use strict';
/* ============================================================
   FLIGHT DECK — missions, instructor station and switch hunt
   A second way to use a powered-up aircraft: timed checkrides,
   failures injected by an instructor, and a find-the-switch game.
   Stars are saved in the browser (localStorage).
   ============================================================ */
const Mission = (() => {
  let M = null;
  const RANKS = [[0, 'Ramp rookie'], [5, 'Line mechanic'], [12, 'Second officer'], [22, 'First officer'], [34, 'Captain'], [48, 'Training captain'], [64, 'Test pilot']];
  const store = { get() { try { return JSON.parse(localStorage.getItem('fd_scores') || '{}'); } catch (e) { return {}; } }, set(o) { try { localStorage.setItem('fd_scores', JSON.stringify(o)); } catch (e) { } } };
  const engOn = (S, i) => S.eng[i].lit && !S.eng[i].starting;
  const allOn = S => S.eng.every((e, i) => engOn(S, i));
  const rnd = n => Math.floor(Math.random() * n);
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  /** run the aircraft's own procedures at high speed to reach a starting state */
  function ff(upto) {
    const ac = Sim.ac, ix = ac.procs.findIndex(p => /^Engine start/.test(p.name)), n = upto === 'pre' ? ix : upto === 'run' ? ix + 1 : upto === 'after' ? ix + 2 : 0;
    for (const p of ac.procs.slice(0, n)) for (const s of p.steps) { if (!Sim.C[s.c]) continue; if (!ECL.stepDone(s)) ECL.doStep(s); let t = 0; while (!ECL.stepDone(s) && t < 9000) { Sim.step(0.1); t++; } }
    const S = Sim.S; for (let i = 0; i < 50; i++) Sim.step(0.1);
    // fast-forward leaves running engines with ambient-cold oil: bring it to its running target (same formula as core.js)
    S.eng.forEach(e => { if (e.lit && !e.starting) e.oilT = 78 + 42 * e.p + (S.amb.oat - 15) * 0.4; });
    S.toasts.length = 0; S.mw = S.mc = false; S.chime = 0; S.hist.length = 0; $('#toasts').innerHTML = '';
  }

  /* ---------------- mission definitions ---------------- */
  const o = (t, f, latch) => ({ t, f, latch });
  const inject = (st, S, key, delay = 6) => { if (!st.fired && S.t - st.t0 > st.delay) { st.fired = true; st.t1 = S.t; S.fail[key] = { t0: S.t }; } return st.fired; };
  const wrongEng = (st, S, i) => { if (st.fired && S.eng.some((e, j) => j !== i && st.was[j] && !e.lit)) st.wrong = true; };
  const DEFS = [
    { id: 'start', code: 'CHK', name: 'Cold start checkride', setup: 'cold', noAssist: true, quietObjs: true,
      brief: 'Cold and dark to every engine running on its own generators. You may read the checklists, but the DO and RUN keys cost you a star.',
      par: ac => ac.style === 'fighter' ? 150 : ac.sys.eng.n === 4 ? 480 : 330,
      objs: ac => [o('Aircraft powered', S => S.elec.dc), ...(ac.sys.apu ? [o((ac.sys.apu.name || 'APU') + ' started', S => S.apu.avail, true)] : []),
        ...ac.sys.eng.names.map((nm, i) => o(`Engine ${nm || ''} stable at idle`.replace('  ', ' '), S => engOn(S, i))), o('A generator is on line', S => S.elec.src.includes('GEN')),
        o('All hydraulic systems pressurised', S => S.hyd.every((h, k) => h.psi > ac.sys.hyd[k].psi * 0.8))] },
    { id: 'hot', code: 'HOT', name: 'Hot start', setup: 'pre',
      brief: 'One engine has a faulty fuel metering unit and the automatic abort is inoperative. Start the engines, watch the EGT like a hawk and cut the fuel the moment it runs away. Then start it again.',
      par: ac => ac.sys.eng.n === 4 ? 420 : ac.style === 'fighter' ? 150 : 300,
      init(st, S, ac) { st.i = rnd(ac.sys.eng.n); S.fail['hot' + st.i] = { t0: S.t }; },
      objs: (ac, st) => [o('Begin starting the engines', S => S.eng.some(e => e.starting || e.lit), true),
        o('Abort the hot start before the EGT limit', S => { const e = S.eng[st.i]; if (S.fail['hot' + st.i]) { if (e.lit) st.lit = true; else if (st.lit) { delete S.fail['hot' + st.i]; st.ab = true; Sim.note(`Good abort on engine ${ac.sys.eng.names[st.i]}. Fault cleared — let it run down, then start it again.`); } } return !!st.ab; }),
        o('Restart: all engines stable at idle', S => !!st.ab && allOn(S))],
      fail: (S, st, ac) => S.fail['hot' + st.i] && S.eng[st.i].egt > ac.sys.eng.spec.startLim + 60 ? `EGT went ${Math.round(S.eng[st.i].egt - ac.sys.eng.spec.startLim)} °C through the start limit on engine ${ac.sys.eng.names[st.i]}. That engine is coming off the wing for inspection.` : S.fail['hot' + st.i] && allOn(S) ? 'The engine reached idle after an over-temperature start. You should have cut the fuel.' : null },
    { id: 'fire', code: 'FIRE', name: 'Engine fire on the ramp', setup: 'run', avail: ac => !!ac.sys.eng.fire, onset: true,
      brief: 'Engines are running at idle. Somewhere in the next few seconds one of them will catch fire. Fuel off, fire switch, extinguisher — on the correct engine. The clock starts with the bell.', par: () => 25,
      init(st, S, ac) { st.i = rnd(ac.sys.eng.n); st.delay = 5 + Math.random() * 9; st.was = S.eng.map(e => e.lit); },
      objs: (ac, st) => [o('Fire warning', S => inject(st, S, 'fire' + st.i), true), o('Fuel off on the burning engine', S => { wrongEng(st, S, st.i); return st.fired && !S.eng[st.i].lit; }),
        o('Fire switch operated', S => st.fired && Sim.on(ac.sys.eng.fire[st.i])), o('Extinguisher discharged — fire out', S => st.fired && !S.fail['fire' + st.i])],
      fail: (S, st) => st.fired && S.t - st.t1 > 90 ? 'Ninety seconds of uncontained fire. The airport fire service has taken over.' : null },
    { id: 'apufire', code: 'APU', name: 'APU fire', setup: 'pre', avail: ac => !!ac.sys.apu && ac.id !== 'f16', onset: true,
      brief: 'You are powered from the APU, getting ready to start. The APU is about to catch fire. Fire switch, extinguisher, and make sure it has stopped.', par: () => 20,
      init(st) { st.delay = 5 + Math.random() * 8; },
      objs: (ac, st) => [o('Fire warning', S => inject(st, S, 'apufire'), true), o('APU fire switch operated', S => st.fired && Sim.V.fireapu === true), o('Extinguisher discharged — fire out', S => st.fired && !S.fail.apufire), o('APU shut down', S => st.fired && !S.apu.avail)],
      fail: (S, st) => st.fired && S.t - st.t1 > 90 ? 'The APU bay burned for ninety seconds.' : null },
    { id: 'hyd', code: 'HYD', name: 'Hydraulic leak', setup: 'run', avail: ac => ac.style !== 'fighter', onset: true,
      brief: 'Engines running. One hydraulic system is about to lose its fluid. Find which one and switch off every pump feeding it before they run dry — leave the healthy systems alone.', par: () => 30,
      init(st, S, ac) { st.k = rnd(ac.sys.hyd.length); st.delay = 5 + Math.random() * 8; },
      objs: (ac, st) => [o('Leak caution', S => inject(st, S, 'hyd' + st.k), true), o('All pumps of the leaking system off', S => { if (st.fired && S.hyd.some((h, k) => k !== st.k && !h.cmd)) st.wrong = true; return st.fired && !S.hyd[st.k].cmd; })],
      fail: (S, st) => st.fired && S.t - st.t1 > 120 ? 'The pumps ran dry for two minutes and have seized.' : null },
    { id: 'gen', code: 'GEN', name: 'Generator failure', setup: 'after', avail: ac => ac.style !== 'fighter', onset: true,
      brief: 'After start, APU shut down. A generator is about to fail. Switch the faulty generator off, then start the APU and bring its generator on line as a backup.', par: () => 110,
      init(st, S, ac) { st.g = rnd(ac.sys.elec.gen.length); st.delay = 5 + Math.random() * 8; },
      objs: (ac, st) => [o('Generator fault', S => inject(st, S, 'gen' + st.g), true), o('Faulty generator switched off', S => st.fired && !Sim.on(ac.sys.elec.gen[st.g].id)), o('APU generator on line', S => st.fired && S.elec.src.includes('APU'))] },
    { id: 'oil', code: 'OIL', name: 'Oil pressure loss', setup: 'run', onset: true,
      brief: 'Engines running. One engine is about to lose oil pressure. Spot it on the gauges and shut that engine — and only that engine — down before the bearings go.', par: () => 20,
      init(st, S, ac) { st.i = rnd(ac.sys.eng.n); st.delay = 5 + Math.random() * 9; st.was = S.eng.map(e => e.lit); },
      objs: (ac, st) => [o('Oil pressure warning', S => inject(st, S, 'oil' + st.i), true), o('Affected engine shut down', S => { wrongEng(st, S, st.i); return st.fired && !S.eng[st.i].lit; })],
      fail: (S, st) => st.fired && S.t - st.t1 > 60 ? 'A minute with no oil pressure: the engine has seized.' : null },
    { id: 'secure', code: 'SEC', name: 'Shutdown and secure', setup: 'run', noAssist: true,
      brief: 'End of the day. Engines are running — shut them down properly and leave the aircraft completely dark: brake set, pumps off, lights off, power off.', par: ac => ac.style === 'fighter' ? 60 : 150,
      objs: ac => [o('All engines shut down', S => S.eng.every(e => !e.lit)), o('Parking brake set', () => !ac.sys.fc.pbrk || Sim.on(ac.sys.fc.pbrk)), o('Beacon and strobes off', S => !S.lt.beacon && !S.lt.strobe),
        ...(ac.style !== 'fighter' ? [o('Fuel pumps off', S => S.pumpsOn === 0 && !ac.sys.fuel.tanks.some(t => t.pumps.some(id => Sim.on(id))))] : []), o('Aircraft dark — all power off', S => !S.elec.dc && S.eng.every(e => e.nc < 25))] },
    { id: 'hunt', code: 'HUNT', name: 'Switch hunt', setup: 'cold', hunt: true, par: () => 100,
      brief: 'Ten controls, called out one at a time. Find each one and click it. Clicks don\'t operate anything in this mode. Wrong clicks cost five seconds; a hint costs ten.' },
  ];
  /* ---------------- helpers ---------------- */
  const list = ac => DEFS.filter(d => !d.avail || d.avail(ac));
  const stars = id => Object.values(store.get()[id] || {}).reduce((a, x) => a + x.stars, 0);
  const total = () => Object.keys(store.get()).reduce((a, id) => a + stars(id), 0);
  const rank = () => { const t = total(); let r = RANKS[0], next = null; for (const x of RANKS) { if (t >= x[0]) r = x; else { next = x; break; } } return { t, name: r[1], next }; };
  const maxCache = {};
  const maxStars = id => maxCache[id] ?? (maxCache[id] = list(AC[id]()).length * 3);
  const pips = n => '●'.repeat(n) + '○'.repeat(3 - n);
  const pipsEl = n => `<span class="msn-pips" role="img" aria-label="${n} of 3">${pips(n)}</span>`;
  const rankLine = r => `${esc(r.name.toUpperCase())} · ${r.t} STARS${r.next ? ` · ${r.next[0] - r.t} MORE FOR ${esc(r.next[1].toUpperCase())}` : ' · TOP RANK'}`;
  const sign = t => (t < 0 ? '-' : '+') + mmss(Math.abs(t));

  /** all modals go through UI.modal (focus trap, Esc, focus return); a bare fallback keeps this file usable on its own */
  function modal(html, label) {
    if (typeof UI !== 'undefined' && UI && UI.modal) return UI.modal(html, { label });
    const ov = $('#overlay'); if (!ov) return null;
    ov.innerHTML = `<div class="msn-fallback" role="dialog" aria-modal="true" aria-label="${esc(label)}">${html}</div>`; ov.hidden = false;
    return ov.firstChild;
  }
  function closeModal() { if (typeof UI !== 'undefined' && UI && UI.closeModal) UI.closeModal(); else { const ov = $('#overlay'); if (ov) { ov.hidden = true; ov.innerHTML = ''; } } }

  /** failure keys offered at the instructor station, with plain text codes */
  function failList(ac) {
    const f = [];
    ac.sys.eng.names.forEach((nm, i) => { if (ac.sys.eng.fire) f.push(['fire' + i, `FIRE ENG ${nm}`]); f.push(['hot' + i, `HOT START ENG ${nm}`], ['hung' + i, `HUNG START ENG ${nm}`], ['oil' + i, `OIL LOSS ENG ${nm}`]); });
    if (Sim.C.fireapu) f.push(['apufire', 'APU FIRE']);
    ac.sys.hyd.forEach((h, k) => f.push(['hyd' + k, `HYD ${h.name} LEAK`]));
    ac.sys.elec.gen.forEach((g, k) => f.push(['gen' + k, `${g.name || 'GEN ' + (k + 1)} FAIL`]));
    return f;
  }
  const failName = (ac, key) => (failList(ac).find(x => x[0] === key) || [key, key.toUpperCase()])[1];

  /* ---------------- mission list and brief ---------------- */
  function row(ac, d, sc) {
    const b = sc[d.id];
    return `<div class="msn-row" role="listitem"><span class="code">${d.code}</span><div class="nm"><b>${esc(d.name)}</b><p>${esc(d.brief)}</p></div>
      <span class="par">PAR ${mmss(d.par(ac))}</span><span class="best">${b ? 'BEST ' + mmss(b.time) : 'NOT FLOWN'}</span>${pipsEl(b ? b.stars : 0)}
      <button type="button" class="msn-key pri" data-m="start:${d.id}" aria-label="Start ${esc(d.name)}">START</button></div>`;
  }
  function open() {
    const ac = Sim.ac, sc = store.get()[ac.id] || {}, S = Sim.S;
    modal(`<div class="msn"><h2>MISSIONS <small>${esc(ac.name)}</small></h2>
      <div class="msn-rank">${rankLine(rank())}</div>
      <div class="msn-list" role="list">${list(ac).map(d => row(ac, d, sc)).join('')}</div>
      <h2 class="msn-h2">INSTRUCTOR STATION <small>free play: break something and deal with it</small></h2>
      <div class="msn-fail">${failList(ac).map(([k, l]) => `<button type="button" class="msn-tog${S.fail[k] ? ' on' : ''}" aria-pressed="${!!S.fail[k]}" data-m="fail:${k}">${esc(l)}</button>`).join('')}<button type="button" class="msn-key" data-m="clear">CLEAR ALL</button></div>
      <p class="msn-note">Hot and hung starts take effect on the next start of that engine. Fires go out when you operate the fire switch and discharge an extinguisher. Missions reset the aircraft; free play does not.</p></div>`, 'Missions');
  }
  /** one mission's brief, from a share link; never starts the clock */
  function brief(id) {
    const ac = Sim.ac, d = list(ac).find(x => x.id === id); if (!d) return false;
    const b = (store.get()[ac.id] || {})[id];
    modal(`<div class="msn"><h2>${esc(d.name)} <small>${esc(ac.name)}</small></h2>
      <div class="msn-list" role="list">${row(ac, d, store.get()[ac.id] || {})}</div>
      <div class="msn-keys"><button type="button" class="msn-key" data-m="list">ALL MISSIONS</button><button type="button" class="msn-key" data-m="close">CLOSE</button></div></div>`, d.name);
    return true;
  }
  function syncFails(root) {
    const S = Sim.S;
    root.querySelectorAll('.msn-tog').forEach(b => { const on = !!S.fail[b.dataset.m.slice(5)]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }

  /* ---------------- mission run: start, HUD, tracking ---------------- */
  function start(id) {
    const d = DEFS.find(x => x.id === id), acId = Sim.ac.id;
    M = null; closeModal();
    openAircraft(acId); ff(d.setup);
    const ac = Sim.ac, S = Sim.S, st = { t0: S.t, delay: 0 };
    M = { d, st, par: d.par(ac), assist: 0, done: false, hud: null };
    if (d.hunt) { const pool = Object.values(Sim.C).filter(c => c.t !== 'ind' && c.t !== 'thr'); st.list = []; while (st.list.length < 10) { const c = pool[rnd(pool.length)]; if (!st.list.some(x => x.label === c.label)) st.list.push(c); } st.n = 0; st.pen = 0; st.miss = 0; M.objs = []; }
    else { d.init && d.init(st, S, ac); M.objs = d.objs(ac, st).map(x => ({ ...x, done: false })); }
    M.log = newLog(S, ac);
    buildHud();
    if (d.setup !== 'cold') showArea(ac.areas[0].name);
    // a restart must not leave the displays scrolled away from the outside view and engine page
    if (typeof UI !== 'undefined' && UI && UI.showPane) UI.showPane('ext');
    for (const el of [$('#displays'), $('#du-lower')]) if (el) el.scrollTop = 0;
    toast(`${d.name} — go!`);
    if (typeof CDU !== 'undefined' && CDU) CDU.syncUrl();
    tick();
  }

  const hud = () => $('#mhud');
  function buildHud() {
    const h = hud(); if (!h) return; const d = M.d;
    h.hidden = false; h._c = {};
    h.innerHTML = `<span class="mh-code">${d.code}</span><b class="mh-name">${esc(d.name)}</b><span class="mh-t"></span>`
      + (d.hunt ? '<span class="mh-find"></span>' : `<span class="mh-objs">${M.objs.map(x => `<span class="o"><i class="mk" aria-hidden="true"></i>${esc(x.t)}</span>`).join('')}</span>`)
      + `<span class="mh-keys">${d.hunt ? '<button type="button" class="msn-key" data-m="hint">HINT +10 S</button>' : ''}<button type="button" class="msn-key" data-m="abort">ABORT</button></span>`;
  }
  function hset(el, k, v, fn) { const h = hud(); if (h._c[k] === v) return; h._c[k] = v; fn(el, v); }
  function drawHud(t, late) {
    const h = hud(); if (!h || !M) return; const d = M.d;
    hset(h.querySelector('.mh-t'), 't', mmss(t) + '|' + late, (el) => { el.innerHTML = `${mmss(t)} <small>/ PAR ${mmss(M.par)}</small>`; el.classList.toggle('late', late); });
    if (d.hunt) {
      const st = M.st, c = st.list[st.n]; if (!c) return;
      hset(h.querySelector('.mh-find'), 'f', `${st.n}|${st.hint}`, el => { el.innerHTML = `<span class="n">${st.n + 1}/10</span> FIND <em>${esc(c.label)}</em>${st.hint ? ` <i>${esc(Sim.loc[c.id].area)} &gt; ${esc(Sim.loc[c.id].group)}</i>` : ''}`; });
    } else h.querySelectorAll('.o').forEach((el, i) => { const on = M.objs[i].done; if (el._on !== on) { el._on = on; el.classList.toggle('ok', on); } });
  }

  /** debrief data: sampled every tick from the model state, times relative to mission start */
  const hydOk = (S, ac) => S.hyd.length > 0 && S.hyd.every((h, k) => h.psi > ac.sys.hyd[k].psi * 0.8);
  const fuelOn = (S, ac, i) => { try { return !!ac.sys.eng.ctl(i, Sim.V, S).fuel; } catch (x) { return false; } };
  function newLog(S, ac) {
    const sp = ac.sys.eng.spec;
    return { ev: [], lim: sp.startLim, hinted: 0,
      prev: { dc: S.elec.dc, apu: S.apu.avail, gen: S.elec.src.includes('GEN'), hyd: hydOk(S, ac), wrong: false, fail: new Set(), eng: S.eng.map((e, i) => ({ fuel: fuelOn(S, ac, i), lit: e.lit && !e.starting, idle: e.lit && !e.starting, lit0: e.lit })) },
      peak: S.eng.map(() => ({ egt: 0, seen: false, hot: false })), logged: new Set() };
  }
  function track(S, ac) {
    const L = M.log, p = L.prev, T = S.t - M.st.t0, add = (txt, k = 'n') => L.ev.push({ t: T, txt, k });
    const edge = (now, key, up, down) => { if (now !== p[key]) { p[key] = now; if (now && up) add(up, 'n'); else if (!now && down) add(down, 'n'); } };
    edge(S.elec.dc, 'dc', 'DC power on', 'DC power lost');
    if (ac.sys.apu) edge(S.apu.avail, 'apu', `${ac.sys.apu.name || 'APU'} available`, `${ac.sys.apu.name || 'APU'} no longer available`);
    edge(S.elec.src.includes('GEN'), 'gen', 'Generator on line', 'No generator on line');
    edge(hydOk(S, ac), 'hyd', 'Hydraulics pressurised', 'Hydraulic pressure lost');
    S.eng.forEach((e, i) => {
      const nm = ac.sys.eng.names[i], q = p.eng[i], pk = L.peak[i];
      const fuel = fuelOn(S, ac, i);
      if (fuel !== q.fuel) { q.fuel = fuel; add(`Engine ${nm} fuel ${fuel ? 'on' : 'off'}`); }
      const idle = e.lit && !e.starting;
      if (e.lit && e.starting && !q.lit0) { q.lit0 = true; add(`Engine ${nm} light-off`); }
      if (!e.lit && q.lit0) { q.lit0 = false; add(`Engine ${nm} shut down`); }
      if (idle !== q.idle) { q.idle = idle; if (idle) add(`Engine ${nm} stable at idle`, 'ok'); }
      if (e.starting) { pk.seen = true; if (e.egt > pk.egt) pk.egt = e.egt; }
      if (e.hot && !pk.hot) { pk.hot = true; add(`Engine ${nm} EGT limit exceeded`, 'r'); }
      if (!e.hot) pk.hot = false;
    });
    const keys = new Set(Object.keys(S.fail));
    for (const k of keys) if (!p.fail.has(k)) add(`Fault: ${failName(ac, k)}`, /fire/.test(k) ? 'r' : 'a');
    for (const k of p.fail) if (!keys.has(k)) add(`Fault cleared: ${failName(ac, k)}`, 'ok');
    p.fail = keys;
    if (M.st.wrong && !p.wrong) { p.wrong = true; add('Wrong action: something healthy was shut down or switched off', 'a'); }
    if (!M.d.quietObjs) M.objs.forEach((x, k) => { if (x.done && !L.logged.has(x.t)) { L.logged.add(x.t); if (!(M.d.onset && k === 0)) add(x.t, 'ok'); } });
  }

  function tick() {
    if (!M) return;
    const d = M.d, st = M.st, S = Sim.S, ac = Sim.ac;
    if (d.hunt) {
      if (st.n >= st.list.length) return end(true);
      drawHud(S.t - st.t0 + st.pen, false);
      track(S, ac);
      return;
    }
    let all = true; for (const x of M.objs) { const v = !!x.f(S, st); if (x.latch) x.done = x.done || v; else x.done = v; if (!x.done) all = false; }
    const t = d.onset ? (st.t1 ? S.t - st.t1 : 0) : S.t - st.t0;
    track(S, ac);
    drawHud(t, t > M.par);
    const why = d.fail && d.fail(S, st, ac);
    if (why) return end(false, why);
    if (all) end(true);
  }

  /* ---------------- result and checkride debrief ---------------- */
  function end(ok, why) {
    const d = M.d, st = M.st, S = Sim.S, ac = Sim.ac, L = M.log;
    const t = (d.onset && st.t1 ? S.t - st.t1 : S.t - st.t0) + (st.pen || 0);
    let n = 0, notes = [];
    if (ok) { n = t <= M.par ? 3 : t <= M.par * 2 ? 2 : 1; if (d.noAssist && M.assist) { n = Math.min(n, 2); notes.push(`You used the checklist's DO or RUN keys ${M.assist} time${M.assist > 1 ? 's' : ''}: maximum two stars.`); } if (st.wrong) { n = 1; notes.push('You also shut down or switched off something healthy: one star.'); } if (st.miss) notes.push(`${st.miss} wrong click${st.miss > 1 ? 's' : ''}.`);
      const all = store.get(), a = all[ac.id] || (all[ac.id] = {}), b = a[d.id]; if (!b || n > b.stars || (n === b.stars && t < b.time)) a[d.id] = { stars: n, time: Math.round(t) }; store.set(all); }
    const r = rank(), T = S.t - st.t0;
    L.ev.push({ t: T, txt: ok ? 'Mission complete' : 'Mission failed', k: ok ? 'ok' : 'r' });
    const missed = M.objs.filter(x => !x.done).map(x => x.t);
    // engine starts: peak EGT while starting against the model's start limit
    const eng = L.peak.map((p, i) => ({ nm: ac.sys.eng.names[i], p })).filter(x => x.p.seen);
    const engTable = eng.length ? `<h3 class="dbf-h">ENGINE STARTS</h3><table class="dbf-tab"><thead><tr><th>ENG</th><th>PEAK EGT</th><th>LIMIT</th><th>MARGIN</th></tr></thead><tbody>${eng.map(x => { const m = L.lim - x.p.egt; return `<tr><td>${esc(x.nm)}</td><td>${Math.round(x.p.egt)} °C</td><td>${L.lim} °C</td><td class="${m < 0 ? 'r' : ''}">${m < 0 ? 'OVER BY ' + Math.round(-m) : Math.round(m)} °C</td></tr>`; }).join('')}</tbody></table>` : '';
    const rows = L.ev.slice().sort((a, b) => a.t - b.t).map(e => `<tr class="k-${e.k}"><td class="tm">${mmss(e.t)}</td><td>${esc(e.txt)}</td></tr>`).join('');
    const finds = [];
    if (M.assist) finds.push(['c', `Checklist DO / RUN used ${M.assist} time${M.assist > 1 ? 's' : ''}${d.noAssist ? ' (costs a star)' : ''}`]);
    if (st.wrong) finds.push(['a', 'Healthy equipment shut down or switched off']);
    if (st.miss) finds.push(['a', `${st.miss} wrong click${st.miss > 1 ? 's' : ''}, ${st.miss * 5} s penalty`]);
    if (L.hinted) finds.push(['c', `${L.hinted} hint${L.hinted > 1 ? 's' : ''}, ${L.hinted * 10} s penalty`]);
    if (!ok && missed.length) finds.push(['a', 'Not completed: ' + missed.join('; ')]);
    if (!ok && why) finds.push(['r', why]);
    const link = typeof CDU !== 'undefined' && CDU ? CDU.shareUrl({ mission: d.id }) : '';
    modal(`<div class="msn dbf"><div class="dbf-grade ${ok ? 'pass' : 'fail'}"><span class="code">${d.code}</span><div><h2>${ok ? 'MISSION COMPLETE' : 'MISSION FAILED'} <small>${esc(d.name)} · ${esc(ac.name)}</small></h2>
        <div class="dbf-sum">${ok ? `${pipsEl(n)} TIME <b>${mmss(t)}</b> PAR ${mmss(M.par)} (${sign(t - M.par)})${d.onset ? ' FROM FIRST WARNING' : ''}` : 'NO GRADE'}</div></div></div>
      ${notes.map(x => `<p class="msn-note">${esc(x)}</p>`).join('')}
      ${engTable}
      <h3 class="dbf-h">TIMELINE</h3><div class="dbf-scroll"><table class="dbf-tab tl"><tbody>${rows}</tbody></table></div>
      <h3 class="dbf-h">FINDINGS</h3>${finds.length ? `<ul class="dbf-find">${finds.map(([k, x]) => `<li class="k-${k}">${esc(x)}</li>`).join('')}</ul>` : '<p class="dbf-clean">NO FAULTS, NO ASSISTS, NOTHING MISSED</p>'}
      <div class="msn-rank">${rankLine(r)}</div>
      <div class="dbf-link" hidden><label>Copy this link <input type="text" readonly value="${esc(link)}"></label></div>
      <div class="msn-keys"><button type="button" class="msn-key pri" data-m="start:${d.id}" data-autofocus>TRY AGAIN</button><button type="button" class="msn-key" data-m="list">ALL MISSIONS</button>${link ? `<button type="button" class="msn-key" data-m="copy:${d.id}">COPY LINK</button>` : ''}<button type="button" class="msn-key" data-m="close">KEEP FLYING</button></div></div>`, (ok ? 'Mission complete: ' : 'Mission failed: ') + d.name);
    $('#mhud').hidden = true; M = null;
    if (typeof CDU !== 'undefined' && CDU) CDU.syncUrl();
    if (ok && UI.sound) { Warn.tone(784, 0, 0.18); Warn.tone(988, 0.18, 0.18); Warn.tone(1175, 0.36, 0.4, { decay: 1 }); }
  }

  /** called for every cockpit click; returns true when the click was consumed by the switch hunt */
  function click(id) {
    if (!M || !M.d.hunt) return false;
    const st = M.st, c = st.list[st.n], S = Sim.S, T = S.t - st.t0;
    if (Sim.C[id].label === c.label) { M.log.ev.push({ t: T, txt: `Found: ${c.label}`, k: 'ok' }); st.n++; st.hint = false; if (UI.sound) Warn.tone(1175, 0, 0.12); const el = UI.els[id]; el.classList.add('pulse'); setTimeout(() => el.classList.remove('pulse'), 900); }
    else { M.log.ev.push({ t: T, txt: `Wrong click: ${Sim.C[id].label} (looking for ${c.label})`, k: 'a' }); st.pen += 5; st.miss++; toast(`That is “${Sim.C[id].label}”: five-second penalty.`); }
    tick(); return true;
  }

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-m]'); if (!b) return;
    const [a, arg] = b.dataset.m.split(':');
    if (a === 'close') closeModal();
    else if (a === 'list') open();
    else if (a === 'start') start(arg);
    else if (a === 'abort') { M = null; $('#mhud').hidden = true; toast('Mission aborted. The aircraft is yours.'); if (typeof CDU !== 'undefined' && CDU) CDU.syncUrl(); }
    else if (a === 'hint' && M) { M.st.hint = true; M.st.pen += 10; M.log.hinted++; M.log.ev.push({ t: Sim.S.t - M.st.t0, txt: 'Hint used', k: 'c' }); tick(); }
    else if (a === 'clear') { Sim.S.fail = {}; const r = b.closest('.msn'); if (r) syncFails(r); toast('All failures cleared.'); }
    else if (a === 'fail') { const S = Sim.S; if (S.fail[arg]) delete S.fail[arg]; else S.fail[arg] = { t0: S.t }; const r = b.closest('.msn'); if (r) syncFails(r); }
    else if (a === 'copy') {
      const box = b.closest('.msn').querySelector('.dbf-link'), i = box.querySelector('input');
      CDU.copyText(i.value).then(ok => { if (ok) toast('Link copied.'); else { box.hidden = false; i.focus(); i.select(); } });
    }
  });

  return { open, brief, tick, click, stars, maxStars, rank,
    startById: start, has: id => !!Sim.ac && list(Sim.ac).some(d => d.id === id), activeId: () => (M ? M.d.id : null),
    assist() { if (M) { M.assist++; M.log.ev.push({ t: Sim.S.t - M.st.t0, txt: 'Checklist help used (DO / RUN)', k: 'c' }); } },
    reset() { M = null; const h = $('#mhud'); if (h) h.hidden = true; }, active: () => !!M };
})();
