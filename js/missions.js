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
    for (const p of ac.procs.slice(0, n)) for (const s of p.steps) { if (!Sim.C[s.c]) continue; if (!Guide.stepDone(s)) Guide.doStep(s); let t = 0; while (!Guide.stepDone(s) && t < 9000) { Sim.step(0.1); t++; } }
    const S = Sim.S; for (let i = 0; i < 50; i++) Sim.step(0.1);
    S.toasts.length = 0; S.mw = S.mc = false; S.chime = 0; S.hist.length = 0; $('#toasts').innerHTML = '';
  }

  /* ---------------- mission definitions ---------------- */
  const o = (t, f, latch) => ({ t, f, latch });
  const inject = (st, S, key, delay = 6) => { if (!st.fired && S.t - st.t0 > st.delay) { st.fired = true; st.t1 = S.t; S.fail[key] = { t0: S.t }; } return st.fired; };
  const wrongEng = (st, S, i) => { if (st.fired && S.eng.some((e, j) => j !== i && st.was[j] && !e.lit)) st.wrong = true; };
  const DEFS = [
    { id: 'start', icon: '🔑', name: 'Cold start checkride', setup: 'cold', noAssist: true,
      brief: 'Cold and dark to every engine running on its own generators. You may read the procedures, but “Do it” and “Run for me” cost you a star.',
      par: ac => ac.style === 'fighter' ? 150 : ac.sys.eng.n === 4 ? 480 : 330,
      objs: ac => [o('Aircraft powered', S => S.elec.dc), ...(ac.sys.apu ? [o((ac.sys.apu.name || 'APU') + ' started', S => S.apu.avail, true)] : []),
        ...ac.sys.eng.names.map((nm, i) => o(`Engine ${nm || ''} stable at idle`.replace('  ', ' '), S => engOn(S, i))), o('A generator is on line', S => S.elec.src.includes('GEN')),
        o('All hydraulic systems pressurised', S => S.hyd.every((h, k) => h.psi > ac.sys.hyd[k].psi * 0.8))] },
    { id: 'hot', icon: '🌡️', name: 'Hot start', setup: 'pre',
      brief: 'One engine has a faulty fuel metering unit and the automatic abort is inoperative. Start the engines, watch the EGT like a hawk and cut the fuel the moment it runs away. Then start it again.',
      par: ac => ac.sys.eng.n === 4 ? 420 : ac.style === 'fighter' ? 150 : 300,
      init(st, S, ac) { st.i = rnd(ac.sys.eng.n); S.fail['hot' + st.i] = { t0: S.t }; },
      objs: (ac, st) => [o('Begin starting the engines', S => S.eng.some(e => e.starting || e.lit), true),
        o('Abort the hot start before the EGT limit', S => { const e = S.eng[st.i]; if (S.fail['hot' + st.i]) { if (e.lit) st.lit = true; else if (st.lit) { delete S.fail['hot' + st.i]; st.ab = true; Sim.note(`Good abort on engine ${ac.sys.eng.names[st.i]}. Fault cleared — let it run down, then start it again.`); } } return !!st.ab; }),
        o('Restart: all engines stable at idle', S => !!st.ab && allOn(S))],
      fail: (S, st, ac) => S.fail['hot' + st.i] && S.eng[st.i].egt > ac.sys.eng.spec.startLim + 60 ? `EGT went ${Math.round(S.eng[st.i].egt - ac.sys.eng.spec.startLim)} °C through the start limit on engine ${ac.sys.eng.names[st.i]}. That engine is coming off the wing for inspection.` : S.fail['hot' + st.i] && allOn(S) ? 'The engine reached idle after an over-temperature start. You should have cut the fuel.' : null },
    { id: 'fire', icon: '🔥', name: 'Engine fire on the ramp', setup: 'run', avail: ac => !!ac.sys.eng.fire, onset: true,
      brief: 'Engines are running at idle. Somewhere in the next few seconds one of them will catch fire. Fuel off, fire switch, extinguisher — on the correct engine. The clock starts with the bell.', par: () => 25,
      init(st, S, ac) { st.i = rnd(ac.sys.eng.n); st.delay = 5 + Math.random() * 9; st.was = S.eng.map(e => e.lit); },
      objs: (ac, st) => [o('Fire warning', S => inject(st, S, 'fire' + st.i), true), o('Fuel off on the burning engine', S => { wrongEng(st, S, st.i); return st.fired && !S.eng[st.i].lit; }),
        o('Fire switch operated', S => st.fired && Sim.on(ac.sys.eng.fire[st.i])), o('Extinguisher discharged — fire out', S => st.fired && !S.fail['fire' + st.i])],
      fail: (S, st) => st.fired && S.t - st.t1 > 90 ? 'Ninety seconds of uncontained fire. The airport fire service has taken over.' : null },
    { id: 'apufire', icon: '🧯', name: 'APU fire', setup: 'pre', avail: ac => !!ac.sys.apu && ac.id !== 'f16', onset: true,
      brief: 'You are powered from the APU, getting ready to start. The APU is about to catch fire. Fire switch, extinguisher, and make sure it has stopped.', par: () => 20,
      init(st) { st.delay = 5 + Math.random() * 8; },
      objs: (ac, st) => [o('Fire warning', S => inject(st, S, 'apufire'), true), o('APU fire switch operated', S => st.fired && Sim.V.fireapu === true), o('Extinguisher discharged — fire out', S => st.fired && !S.fail.apufire), o('APU shut down', S => st.fired && !S.apu.avail)],
      fail: (S, st) => st.fired && S.t - st.t1 > 90 ? 'The APU bay burned for ninety seconds.' : null },
    { id: 'hyd', icon: '💧', name: 'Hydraulic leak', setup: 'run', avail: ac => ac.style !== 'fighter', onset: true,
      brief: 'Engines running. One hydraulic system is about to lose its fluid. Find which one and switch off every pump feeding it before they run dry — leave the healthy systems alone.', par: () => 30,
      init(st, S, ac) { st.k = rnd(ac.sys.hyd.length); st.delay = 5 + Math.random() * 8; },
      objs: (ac, st) => [o('Leak caution', S => inject(st, S, 'hyd' + st.k), true), o('All pumps of the leaking system off', S => { if (st.fired && S.hyd.some((h, k) => k !== st.k && !h.cmd)) st.wrong = true; return st.fired && !S.hyd[st.k].cmd; })],
      fail: (S, st) => st.fired && S.t - st.t1 > 120 ? 'The pumps ran dry for two minutes and have seized.' : null },
    { id: 'gen', icon: '⚡', name: 'Generator failure', setup: 'after', avail: ac => ac.style !== 'fighter', onset: true,
      brief: 'After start, APU shut down. A generator is about to fail. Switch the faulty generator off, then start the APU and bring its generator on line as a backup.', par: () => 110,
      init(st, S, ac) { st.g = rnd(ac.sys.elec.gen.length); st.delay = 5 + Math.random() * 8; },
      objs: (ac, st) => [o('Generator fault', S => inject(st, S, 'gen' + st.g), true), o('Faulty generator switched off', S => st.fired && !Sim.on(ac.sys.elec.gen[st.g].id)), o('APU generator on line', S => st.fired && S.elec.src.includes('APU'))] },
    { id: 'oil', icon: '🛢️', name: 'Oil pressure loss', setup: 'run', onset: true,
      brief: 'Engines running. One engine is about to lose oil pressure. Spot it on the gauges and shut that engine — and only that engine — down before the bearings go.', par: () => 20,
      init(st, S, ac) { st.i = rnd(ac.sys.eng.n); st.delay = 5 + Math.random() * 9; st.was = S.eng.map(e => e.lit); },
      objs: (ac, st) => [o('Oil pressure warning', S => inject(st, S, 'oil' + st.i), true), o('Affected engine shut down', S => { wrongEng(st, S, st.i); return st.fired && !S.eng[st.i].lit; })],
      fail: (S, st) => st.fired && S.t - st.t1 > 60 ? 'A minute with no oil pressure: the engine has seized.' : null },
    { id: 'secure', icon: '🌙', name: 'Shutdown and secure', setup: 'run', noAssist: true,
      brief: 'End of the day. Engines are running — shut them down properly and leave the aircraft completely dark: brake set, pumps off, lights off, power off.', par: ac => ac.style === 'fighter' ? 60 : 150,
      objs: ac => [o('All engines shut down', S => S.eng.every(e => !e.lit)), o('Parking brake set', () => !ac.sys.fc.pbrk || Sim.on(ac.sys.fc.pbrk)), o('Beacon and strobes off', S => !S.lt.beacon && !S.lt.strobe),
        ...(ac.style !== 'fighter' ? [o('Fuel pumps off', S => S.pumpsOn === 0 && !ac.sys.fuel.tanks.some(t => t.pumps.some(id => Sim.on(id))))] : []), o('Aircraft dark — all power off', S => !S.elec.dc && S.eng.every(e => e.nc < 25))] },
    { id: 'hunt', icon: '🎯', name: 'Switch hunt', setup: 'cold', hunt: true, par: () => 100,
      brief: 'Ten controls, called out one at a time. Find each one and click it. Clicks don\'t operate anything in this mode. Wrong clicks cost five seconds; a hint costs ten.' },
  ];
  const list = ac => DEFS.filter(d => !d.avail || d.avail(ac));
  const stars = id => Object.values(store.get()[id] || {}).reduce((a, x) => a + x.stars, 0);
  const total = () => Object.keys(store.get()).reduce((a, id) => a + stars(id), 0);
  const rank = () => { const t = total(); let r = RANKS[0], next = null; for (const x of RANKS) { if (t >= x[0]) r = x; else { next = x; break; } } return { t, name: r[1], next }; };
  const maxCache = {};
  const maxStars = id => maxCache[id] ?? (maxCache[id] = list(AC[id]()).length * 3);
  const starStr = n => '★'.repeat(n) + '☆'.repeat(3 - n);

  /* ---------------- UI ---------------- */
  function open() {
    const ac = Sim.ac, sc = store.get()[ac.id] || {}, r = rank(), S = Sim.S;
    const fails = [];
    ac.sys.eng.names.forEach((nm, i) => { if (ac.sys.eng.fire) fails.push(['fire' + i, `🔥 Engine ${nm} fire`]); fails.push(['hot' + i, `🌡️ Hot start, engine ${nm}`], ['hung' + i, `🐌 Hung start, engine ${nm}`], ['oil' + i, `🛢️ Oil loss, engine ${nm}`]); });
    if (Sim.C.fireapu) fails.push(['apufire', '🧯 APU fire']);
    ac.sys.hyd.forEach((h, k) => fails.push(['hyd' + k, `💧 ${h.name} hydraulic leak`]));
    ac.sys.elec.gen.forEach((g, k) => fails.push(['gen' + k, `⚡ ${g.name || 'GEN ' + (k + 1)} failure`]));
    $('#mmodal').innerHTML = `<div class="mbox"><button class="mx" data-m="close">✕</button>
      <h2>Missions <small>${ac.name}</small></h2>
      <div class="rank"><b>${r.name}</b> · ${r.t} ★ across all aircraft${r.next ? ` · ${r.next[0] - r.t} more for <i>${r.next[1]}</i>` : ' · top rank'}</div>
      <div class="mgrid">${list(ac).map(d => { const b = sc[d.id]; return `<div class="mcard"><div class="mi">${d.icon}</div><h3>${d.name}</h3><p>${d.brief}</p><div class="mfoot"><span class="st3">${starStr(b ? b.stars : 0)}</span><span>${b ? 'best ' + mmss(b.time) : 'par ' + mmss(d.par(ac))}</span><button class="go" data-m="start:${d.id}">Start</button></div></div>`; }).join('')}</div>
      <h2 style="margin-top:22px">Instructor station <small>free play — break something and deal with it</small></h2>
      <div class="ifail">${fails.map(([k, l]) => `<button class="${S.fail[k] ? 'on' : ''}" data-m="fail:${k}">${l}</button>`).join('')}<button data-m="clear">✓ Clear all failures</button></div>
      <p class="mnote">Hot and hung starts take effect on the next start of that engine. Fires go out when you operate the fire switch and discharge an extinguisher. Missions reset the aircraft; free play does not.</p></div>`;
    $('#mmodal').hidden = false;
  }
  function start(id) {
    const d = DEFS.find(x => x.id === id), acId = Sim.ac.id;
    M = null; $('#mmodal').hidden = true;
    openAircraft(acId); ff(d.setup);
    const ac = Sim.ac, S = Sim.S, st = { t0: S.t, delay: 0 };
    M = { d, st, par: d.par(ac), assist: 0, done: false };
    if (d.hunt) { const pool = Object.values(Sim.C).filter(c => c.t !== 'ind' && c.t !== 'thr'); st.list = []; while (st.list.length < 10) { const c = pool[rnd(pool.length)]; if (!st.list.some(x => x.label === c.label)) st.list.push(c); } st.n = 0; st.pen = 0; st.miss = 0; M.objs = []; }
    else { d.init && d.init(st, S, ac); M.objs = d.objs(ac, st).map(x => ({ ...x, done: false })); }
    $('#mhud').hidden = false; toast(`${d.icon} ${d.name} — go!`);
    if (d.setup !== 'cold') showArea(ac.areas[0].name);
    tick();
  }
  function end(ok, why) {
    const d = M.d, st = M.st, S = Sim.S, ac = Sim.ac;
    const t = (d.onset && st.t1 ? S.t - st.t1 : S.t - st.t0) + (st.pen || 0);
    let n = 0, notes = [];
    if (ok) { n = t <= M.par ? 3 : t <= M.par * 2 ? 2 : 1; if (d.noAssist && M.assist) { n = Math.min(n, 2); notes.push(`You used the guide's help ${M.assist} time${M.assist > 1 ? 's' : ''} — maximum two stars.`); } if (st.wrong) { n = 1; notes.push('You also shut down or switched off something healthy — one star.'); } if (st.miss) notes.push(`${st.miss} wrong click${st.miss > 1 ? 's' : ''}.`);
      const all = store.get(), a = all[ac.id] || (all[ac.id] = {}), b = a[d.id]; if (!b || n > b.stars || (n === b.stars && t < b.time)) a[d.id] = { stars: n, time: Math.round(t) }; store.set(all); }
    const r = rank(); M.done = true; $('#mhud').hidden = true;
    $('#mmodal').innerHTML = `<div class="mbox res"><div class="mi big">${ok ? d.icon : '💥'}</div><h2>${ok ? 'Mission complete' : 'Mission failed'}</h2><h3>${d.name}</h3>
      ${ok ? `<div class="st3 big">${starStr(n)}</div><p>Time <b>${mmss(t)}</b> · par ${mmss(M.par)}${d.onset ? ' (from the first warning)' : ''}</p>` : `<p>${why}</p>`}${notes.map(x => `<p class="mnote">${x}</p>`).join('')}
      <div class="rank"><b>${r.name}</b> · ${r.t} ★</div>
      <div class="mfoot" style="justify-content:center;gap:10px"><button class="go" data-m="start:${d.id}">Try again</button><button class="go alt" data-m="list">All missions</button><button class="go alt" data-m="close">Keep playing</button></div></div>`;
    $('#mmodal').hidden = false; M = null;
    if (ok && UI.sound) { Warn.tone(784, 0, 0.18); Warn.tone(988, 0.18, 0.18); Warn.tone(1175, 0.36, 0.4, { decay: 1 }); }
  }
  function tick() {
    if (!M) return;
    const d = M.d, st = M.st, S = Sim.S, ac = Sim.ac;
    if (d.hunt) {
      if (st.n >= st.list.length) return end(true);
      const c = st.list[st.n], t = S.t - st.t0 + st.pen;
      $('#mhud').innerHTML = `<b>${d.icon} Switch hunt ${st.n + 1}/10</b><span class="mt">${mmss(t)}</span><span class="find">Find: <em>${esc(c.label)}</em>${st.hint ? ` <i>→ ${esc(Sim.loc[c.id].area)} › ${esc(Sim.loc[c.id].group)}</i>` : ''}</span><span style="flex:1"></span><button data-m="hint">Hint (+10 s)</button><button data-m="abort">Abort</button>`;
      return;
    }
    let all = true; for (const x of M.objs) { const v = !!x.f(S, st); if (x.latch) x.done = x.done || v; else x.done = v; if (!x.done) all = false; }
    const t = d.onset ? (st.t1 ? S.t - st.t1 : 0) : S.t - st.t0;
    $('#mhud').innerHTML = `<b>${d.icon} ${d.name}</b><span class="mt${t > M.par ? ' late' : ''}">${mmss(t)} <small>/ par ${mmss(M.par)}</small></span><span class="objs">${M.objs.map(x => `<span class="${x.done ? 'ok' : ''}">${x.done ? '✓' : '○'} ${x.t}</span>`).join('')}</span><span style="flex:1"></span><button data-m="abort">Abort</button>`;
    const why = d.fail && d.fail(S, st, ac);
    if (why) return end(false, why);
    if (all) end(true);
  }
  /** called for every cockpit click; returns true when the click was consumed by the switch hunt */
  function click(id) {
    if (!M || !M.d.hunt) return false;
    const st = M.st, c = st.list[st.n];
    if (Sim.C[id].label === c.label) { st.n++; st.hint = false; if (UI.sound) Warn.tone(1175, 0, 0.12); const el = UI.els[id]; el.classList.add('pulse'); setTimeout(() => el.classList.remove('pulse'), 900); }
    else { st.pen += 5; st.miss++; toast(`That is “${Sim.C[id].label}” — five-second penalty.`); }
    tick(); return true;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) { if (e.target.id === 'mmodal') $('#mmodal').hidden = true; return; }
    const [a, arg] = b.dataset.m.split(':');
    if (a === 'close') $('#mmodal').hidden = true;
    else if (a === 'list') open();
    else if (a === 'start') start(arg);
    else if (a === 'abort') { M = null; $('#mhud').hidden = true; toast('Mission aborted. The aircraft is yours.'); }
    else if (a === 'hint' && M) { M.st.hint = true; M.st.pen += 10; tick(); }
    else if (a === 'clear') { Sim.S.fail = {}; open(); toast('All failures cleared.'); }
    else if (a === 'fail') { const S = Sim.S; if (S.fail[arg]) delete S.fail[arg]; else S.fail[arg] = { t0: S.t }; open(); }
  });
  return { open, tick, click, stars, maxStars, rank, assist() { if (M) M.assist++; }, reset() { M = null; const h = $('#mhud'); if (h) h.hidden = true; }, active: () => !!M };
})();
