'use strict';
/* ============================================================
   FLIGHT DECK — electronic checklist (ECL)
   Re-skin of the aircraft's own procedures (ac.procs) with ECL
   behaviour: items sense the systems model and tick themselves,
   the first open item carries the cursor, ITEM OVRD checks it by
   hand, CHKL RESET starts the list again.

   A step is "closed loop" when it names a control or a condition.
   Once such a step has been satisfied while its checklist is the
   open one it stays satisfied (latched): spring-loaded switches
   such as the APU START rotary or the TO CONFIG push return to
   rest, and a completed checklist must not un-tick itself.
   Content is ac.procs only; no new procedure data lives here.
   Depends on globals: Sim, $, esc, toast (ui.js), and, guarded,
   UI.locate / UI.showPane / Mission.assist / spring.
   ============================================================ */
const ECL = (() => {
  let ac = null, cur = 0, root = null, run = null;
  let latch = [], ovrd = [], stale = [];   // stale: satisfied when the list was reset, so it must be re-confirmed

  const procs = () => (ac && ac.procs) || [];

  /** is a step satisfied by the aircraft right now? (moved from Guide, behaviour unchanged) */
  function stepDone(s) {
    const { S, V, C } = Sim; const c = C[s.c];
    if (!c) return s.w ? s.w(S, V) : false;
    if (s.l) return !!s.w(S, V);
    let ok;
    if (c.t === 'mom') ok = s.w ? true : S.pressed[s.c] != null;
    else if (c.t === 'thr') ok = V[s.c].every(x => Math.abs(x - s.v) < 0.03);
    else ok = V[s.c] === s.v;
    return ok && (!s.w || s.w(S, V));
  }

  /** operate the control a step names (what DO and RUN press) */
  function doStep(s) {
    const c = Sim.C[s.c]; if (!c) return;
    const el = typeof UI !== 'undefined' && UI && UI.els && UI.els[s.c];
    if (c.guard && el) el.classList.add('open');
    let r = null;
    if (c.t === 'mom') Sim.press(s.c);
    else if (c.t === 'thr') r = Sim.set(s.c, Sim.V[s.c].map(() => s.v));
    else { r = Sim.set(s.c, s.v); if (typeof spring === 'function') spring(c); }
    if (r && typeof toast === 'function') toast(r);
  }

  /** sensed state of a step; a step that was already true at CHKL RESET only counts again once it has changed or been confirmed */
  function sensed(pi, si) {
    const v = stepDone(procs()[pi].steps[si]);
    if (!v) stale[pi][si] = false;
    return v && !stale[pi][si];
  }
  /** state of one item as the checklist shows it: overridden, latched or live */
  function itemState(pi, si, live) {
    if (ovrd[pi][si]) return 'ovrd';
    if (latch[pi][si]) return 'done';
    if (live === undefined) live = sensed(pi, si);
    return live ? 'done' : 'open';
  }

  /** counts a checklist; the open checklist latches whatever is satisfied */
  function progress(pi) {
    const steps = procs()[pi].steps; let done = 0, first = -1;
    steps.forEach((s, si) => {
      const live = sensed(pi, si);
      if (live && pi === cur) latch[pi][si] = true;
      if (itemState(pi, si, live) !== 'open') done++; else if (first < 0) first = si;
    });
    return { done, total: steps.length, first };
  }

  const locate = id => { if (typeof UI !== 'undefined' && UI && UI.locate) UI.locate(id); else if (typeof Guide !== 'undefined' && Guide && Guide.locate) Guide.locate(id); };
  const assist = () => { if (typeof Mission !== 'undefined' && Mission) Mission.assist(); };
  const shortName = n => n.replace(/\s*\(.*$/, '').toUpperCase();

  /* ---------------- DOM ---------------- */
  function build() {
    root = $('#pane-chk'); if (!root) return;
    root.innerHTML = `<div class="ecl" role="region" aria-label="Electronic checklist">
      <div class="ecl-head"><span class="ecl-title">CHECKLISTS</span><span class="ecl-note">simplified flows written for this simulator</span></div>
      <div class="ecl-tabs">${procs().map((p, i) => `<button type="button" class="ecl-tab" data-ecl-tab="${i}" title="${esc(p.name)}"><span class="n">${i + 1}</span><span class="nm">${esc(shortName(p.name))}</span><span class="ct"></span></button>`).join('')}</div>
      <h4 class="ecl-name"></h4>
      <ol class="ecl-items"></ol>
      <div class="ecl-banner" role="status" hidden>CHECKLIST COMPLETE</div>
      <div class="ecl-keys">
        <button type="button" class="ecl-key" data-ecl-key="ovrd" title="Check the current item by hand">ITEM OVRD</button>
        <button type="button" class="ecl-key" data-ecl-key="reset" title="Clear this checklist and start again">CHKL RESET</button>
        <button type="button" class="ecl-key" data-ecl-key="run" title="The simulator operates each control in turn">RUN</button>
        <button type="button" class="ecl-key" data-ecl-key="next" title="Open the next checklist" hidden>NEXT CHKL</button>
      </div></div>`;
    renderItems();
  }

  function renderItems() {
    if (!root || !root.firstChild) return;
    const p = procs()[cur], list = root.querySelector('.ecl-items');
    root.querySelector('.ecl-name').textContent = `${cur + 1}. ${p.name}`;
    list.innerHTML = p.steps.map((s, si) => {
      const has = s.c && Sim.C[s.c];
      return `<li data-s="${si}"><span class="mk" aria-hidden="true"></span><span class="tx">${esc(s.t)}${has ? ` <i>[${esc(Sim.loc[s.c].area)}]</i>` : ''}</span><span class="tag"></span>`
        + (has ? `<span class="ib"><button type="button" data-ecl-loc="${s.c}" title="Show me where this control is" aria-label="Show me: ${esc(s.t)}">SHOW</button><button type="button" data-ecl-do="${si}" title="Do it for me" aria-label="Do it: ${esc(s.t)}">DO</button></span>` : '') + '</li>';
    }).join('');
    root.querySelectorAll('.ecl-tab').forEach(b => b._k = null);
    refresh();
  }

  function refresh() {
    if (!ac || !root || !root.firstChild) return;
    const P = procs(), prog = P.map((_, i) => progress(i));
    root.querySelectorAll('.ecl-tab').forEach((b, i) => {
      const pr = prog[i], key = `${pr.done}:${cur === i}`;
      if (b._k === key) return; b._k = key;
      b.classList.toggle('on', cur === i); b.classList.toggle('full', pr.done === pr.total);
      b.setAttribute('aria-current', cur === i ? 'true' : 'false'); b.querySelector('.ct').textContent = `${pr.done}/${pr.total}`;
    });
    const pr = prog[cur];
    root.querySelectorAll('.ecl-items li').forEach((li, si) => {
      const st = itemState(cur, si), isCur = pr.first === si, key = st + (isCur ? '*' : '');
      if (li._k === key) return; li._k = key;
      li.classList.toggle('done', st === 'done'); li.classList.toggle('ovrd', st === 'ovrd'); li.classList.toggle('cur', isCur);
      if (isCur) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
      li.querySelector('.tag').textContent = st === 'ovrd' ? 'OVRD' : st === 'done' ? 'OK' : '';
      if (isCur) { const l = li.parentNode, t = li.offsetTop - l.offsetTop; if (t < l.scrollTop || t + li.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = Math.max(0, t - 40); }
    });
    const complete = pr.done === pr.total;
    const ban = root.querySelector('.ecl-banner'); if (ban.hidden === complete) ban.hidden = !complete;
    const nx = root.querySelector('[data-ecl-key=next]'), wantNext = complete && cur < P.length - 1; if (nx.hidden === wantNext) nx.hidden = !wantNext;
    const rk = root.querySelector('[data-ecl-key=run]'), txt = run && run.p === cur ? 'STOP' : 'RUN'; if (rk.textContent !== txt) rk.textContent = txt;
    const ov = root.querySelector('[data-ecl-key=ovrd]'); if (ov.disabled !== complete) ov.disabled = complete;
  }

  /* ---------------- auto-runner ("run for me") ---------------- */
  function runner() {
    const R = run; if (!R || !ac) return;
    const p = procs()[R.p], now = performance.now();
    if (R.i >= p.steps.length) { if (typeof toast === 'function') toast(`“${p.name}” complete.`); run = null; refresh(); return; }
    const s = p.steps[R.i];
    if (stepDone(s) && (R.applied || !Sim.C[s.c] || Sim.C[s.c].t !== 'mom')) { if (now - R.t > 350) { stale[R.p][R.i] = false; R.i++; R.applied = false; R.t = now; } return; }
    if (!R.applied && now - R.t > 350) { if (s.c && Sim.C[s.c]) { locate(s.c); doStep(s); } R.applied = true; R.t = now; }
  }

  function toggleRun(i) {
    if (!ac) return;
    if (run && run.p === i) { run = null; refresh(); return; }
    assist(); open(i, true);
    run = { p: i, i: 0, t: 0, applied: false };
    refresh();
  }

  /* ---------------- API ---------------- */
  function init(aircraft) {
    ac = aircraft; cur = 0; run = null;
    latch = procs().map(p => p.steps.map(() => false));
    ovrd = procs().map(p => p.steps.map(() => false));
    stale = procs().map(p => p.steps.map(() => false));
    build();
  }
  function open(i, quiet) {
    if (!ac || !procs()[i]) return;
    cur = i; renderItems();
    if (!quiet && typeof UI !== 'undefined' && UI && UI.showPane) UI.showPane('chk');
  }
  function reset() {
    if (!ac) return;
    latch[cur] = procs()[cur].steps.map(() => false); ovrd[cur] = procs()[cur].steps.map(() => false);
    stale[cur] = procs()[cur].steps.map(s => stepDone(s));
    if (run && run.p === cur) run = null;
    if (root) root.querySelectorAll('.ecl-items li').forEach(li => li._k = null);
    refresh();
  }

  document.addEventListener('click', e => {
    const b = ac && e.target.closest && e.target.closest('#pane-chk button'); if (!b) return;
    if (b.dataset.eclTab != null) { open(+b.dataset.eclTab, true); return; }
    if (b.dataset.eclLoc) { locate(b.dataset.eclLoc); return; }
    if (b.dataset.eclDo != null) { const si = +b.dataset.eclDo, st = procs()[cur].steps[si]; assist(); locate(st.c); stale[cur][si] = false; doStep(st); refresh(); return; }
    const k = b.dataset.eclKey;
    if (k === 'ovrd') { const pr = progress(cur); if (pr.first >= 0) { ovrd[cur][pr.first] = true; refresh(); } }
    else if (k === 'reset') reset();
    else if (k === 'run') toggleRun(cur);
    else if (k === 'next') open(Math.min(cur + 1, procs().length - 1), true);
  });

  return {
    init, open, reset, progress, stepDone, doStep,
    /** called every frame by ui.js: ticks items, latches, advances the runner */
    refresh() { refresh(); runner(); },
    run: toggleRun,
    stop() { run = null; refresh(); },
    get running() { return run; },
    get current() { return cur; },
  };
})();
