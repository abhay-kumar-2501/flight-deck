'use strict';
/* ============================================================
   FLIGHT DECK — warning sounds and voice call-outs
   Tones are synthesised with WebAudio; spoken call-outs use the
   browser's speech synthesiser. Each entry says when the real
   aircraft would produce it. fam: A = Airbus, B = Boeing,
   F = fighters, '' = every type.
   ============================================================ */
const Warn = (() => {
  /* Audio is created lazily, only from play() (a click) or auto() while Sound
     is on, so nothing exists or plays before a user gesture. Every alert goes
     through one master gain that follows UI.sound and UI.volume (0-1). */
  let own = null, master = null, wasOn = false;
  const vol = () => { const v = window.UI && typeof UI.volume === 'number' ? UI.volume : 1; return clamp(v, 0, 1); };
  const ctx = () => {
    let C;
    if (typeof Snd !== 'undefined') { if (!Snd.ctx) Snd.init(); C = Snd.ctx; }
    else C = own || (own = new (window.AudioContext || window.webkitAudioContext)());
    if (C.state === 'suspended') C.resume();
    return C;
  };
  /** master output node; other synthesised sound (engine noise) can connect here to share the volume */
  function out() {
    const C = ctx();
    if (!master || master.context !== C) { master = C.createGain(); master.gain.value = UI.sound ? vol() : 0; master.connect(C.destination); }
    return master;
  }
  function level() {
    if (!master) return;
    master.gain.setTargetAtTime(UI.sound ? vol() : 0, master.context.currentTime, 0.03);
  }
  function tone(f, t, d, o = {}) {
    const C = ctx(), osc = C.createOscillator(), g = C.createGain(), t0 = C.currentTime + t;
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t0); if (o.to) osc.frequency.linearRampToValueAtTime(o.to, t0 + d);
    const v = o.g ?? 0.16; g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.012);
    if (o.decay) g.gain.exponentialRampToValueAtTime(0.0008, t0 + d); else { g.gain.setValueAtTime(v, t0 + d - 0.02); g.gain.linearRampToValueAtTime(0.0001, t0 + d); }
    osc.connect(g).connect(out()); osc.start(t0); osc.stop(t0 + d + 0.02);
  }
  function noise(t, d, gain = 0.1, freq = 2000, q = 1) {
    const C = ctx(), n = Math.floor(C.sampleRate * d), buf = C.createBuffer(1, n, C.sampleRate), a = buf.getChannelData(0); for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1;
    const s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(); s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain; s.connect(f).connect(g).connect(out()); s.start(C.currentTime + t);
  }
  let voices = [];
  const loadV = () => { try { voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en')); } catch (e) { } };
  if (window.speechSynthesis) { loadV(); speechSynthesis.onvoiceschanged = loadV; }
  function say(text, o = {}) {
    if (!window.speechSynthesis || !UI.sound) return;
    setTimeout(() => { if (!UI.sound) return; const u = new SpeechSynthesisUtterance(text); u.rate = o.rate ?? 1.05; u.pitch = o.pitch ?? 0.7; u.volume = vol();
      const want = o.female ? /samantha|zira|female|victoria|karen|google us english/i : /daniel|alex|david|male|google uk english male|fred/i; const v = voices.find(v => want.test(v.name)) || voices[0]; if (v) u.voice = v;
      if (o.cut !== false) speechSynthesis.cancel(); speechSynthesis.speak(u); }, (o.delay || 0) * 1000);
  }
  const betty = (t, o = {}) => say(t, { female: true, pitch: 1.05, rate: 1.1, ...o });
  const rep = (n, gap, fn) => { for (let i = 0; i < n; i++) fn(i * gap); };
  const whoop = t => rep(2, 0.42, k => tone(400, t + k, 0.34, { to: 1300, type: 'sawtooth', g: 0.1 }));
  const crc = () => rep(3, 0.5, t => { tone(1318, t, 0.14, { type: 'triangle' }); tone(1047, t + 0.15, 0.14, { type: 'triangle' }); tone(1568, t + 0.3, 0.14, { type: 'triangle' }); });
  const chime = () => { tone(784, 0, 0.9, { decay: 1, g: 0.2 }); tone(1568, 0, 0.5, { decay: 1, g: 0.05 }); };
  const bell = () => rep(16, 0.11, t => { for (const [m, g] of [[1, 0.1], [2.76, 0.06], [5.4, 0.04], [8.9, 0.02]]) tone(620 * m, t, 0.22, { decay: 1, g }); });
  const siren = () => rep(3, 0.5, t => tone(600, t, 0.45, { to: 1100, type: 'square', g: 0.07 }));
  const beeper = () => rep(4, 0.22, t => tone(1000, t, 0.12, { type: 'square', g: 0.07 }));
  const clack = (n = 20) => rep(n, 0.1, t => noise(t, 0.035, 0.35, 2600, 3));
  const horn = (n, f = 480) => rep(n, 0.5, t => { tone(f, t, 0.28, { type: 'sawtooth', g: 0.09 }); tone(f * 1.5, t, 0.28, { type: 'sawtooth', g: 0.05 }); });
  const radio = (text) => { noise(0, 0.12, 0.2, 1800, 0.7); noise(0.12, 9, 0.012, 2200, 0.5); say(text, { pitch: 0.95, rate: 1.0, delay: 0.25 }); };
  const cs = () => { const a = Sim.ac; return a ? ({ a380: 'Flight Deck three eight zero super', a350: 'Flight Deck three five zero heavy', b744: 'Flight Deck seven four seven heavy', b789: 'Flight Deck seven eight seven heavy', f16: 'Viper one one', f18: 'Hornet two one' }[a.id]) : 'Flight Deck one'; };

  const L = [
    // ---------------- master alerts
    ['mw_a', 'Master alerts', 'Continuous repetitive chime (CRC)', 'A', 'Red master warning: engine fire, take-off configuration, overspeed, cabin altitude… repeats until you push MASTER WARN.', crc],
    ['mc_a', 'Master alerts', 'Single chime', 'A', 'Amber master caution — one chime, then read the ECAM.', chime],
    ['mw_b', 'Master alerts', 'Warning siren', 'B', 'Red master warning (cabin altitude, configuration, autopilot disconnect).', siren],
    ['mc_b', 'Master alerts', 'Caution beeper', 'B', 'Amber master caution — four quick beeps.', beeper],
    ['bell', 'Master alerts', 'Fire bell', '', 'Engine, APU, cargo or wheel-well fire. Also sounds during the fire test.', bell],
    ['config', 'Master alerts', 'Take-off configuration warning', 'AB', 'Thrust advanced for take-off with flaps, speedbrake, trim or parking brake in the wrong position.', () => Sim.ac && Sim.ac.style === 'airbus' ? crc() : horn(6)],
    ['cabalt', 'Master alerts', 'Cabin altitude horn', 'B', 'Cabin altitude above 10,000 ft — intermittent horn (the same horn as the configuration warning).', () => horn(6)],
    ['apdisc_a', 'Master alerts', 'Autopilot disconnect — cavalry charge', 'A', 'Autopilot disengaged. Three bursts if intentional; continuous if it dropped out by itself.', () => rep(3, 0.55, t => { tone(880, t, 0.1, { type: 'square', g: 0.07 }); tone(1100, t + 0.11, 0.1, { type: 'square', g: 0.07 }); tone(1320, t + 0.22, 0.2, { type: 'square', g: 0.07 }); })],
    ['apdisc_b', 'Master alerts', 'Autopilot disconnect wailer', 'B', 'Autopilot disengaged — push the disconnect switch a second time to silence.', () => rep(4, 0.4, t => tone(900, t, 0.36, { to: 500, type: 'sawtooth', g: 0.08 }))],
    ['cchord', 'Master alerts', 'Altitude alert (C-chord)', 'AB', 'Approaching or deviating from the selected altitude.', () => { for (const f of [523, 659, 784]) tone(f, 0, 1.4, { decay: 1, g: 0.09 }); }],
    ['ovspd', 'Master alerts', 'Overspeed clacker', 'B', 'Above VMO/MMO. (Airbus uses the continuous repetitive chime instead.)', () => clack(28)],
    ['stall', 'Master alerts', 'Stall warning', 'AB', 'Angle of attack at the stall threshold. Airbus: “STALL, STALL” with a cricket; Boeing: stick shaker rattle.', () => { if (Sim.ac && Sim.ac.style === 'boeing') clack(30); else { rep(10, 0.16, t => tone(2400, t, 0.06, { type: 'square', g: 0.06 })); say('Stall. Stall.', { delay: 0.2 }); } }],
    ['click3', 'Master alerts', 'Triple click', 'A', 'Landing capability downgrade or a flight-mode reversion.', () => rep(3, 0.16, t => noise(t, 0.03, 0.4, 3000, 4))],
    // ---------------- GPWS / terrain
    ['pullup', 'Terrain (GPWS / TAWS)', '“WHOOP WHOOP, PULL UP”', 'AB', 'Mode 1/2: excessive descent rate or terrain closure. The most serious ground-proximity warning.', () => { whoop(0); say('Pull up.', { delay: 0.9 }); }],
    ['terrain', 'Terrain (GPWS / TAWS)', '“TERRAIN, TERRAIN”', 'AB', 'Mode 2: closing on rising terrain. Followed by PULL UP if it continues.', () => say('Terrain. Terrain.')],
    ['terrahead', 'Terrain (GPWS / TAWS)', '“TERRAIN AHEAD, PULL UP”', 'AB', 'Predictive (look-ahead) terrain warning from the terrain database, about 30 seconds before impact.', () => say('Terrain ahead. Pull up.')],
    ['cautterr', 'Terrain (GPWS / TAWS)', '“CAUTION, TERRAIN”', 'B', 'Predictive terrain caution, about 60 seconds ahead.', () => say('Caution, terrain.')],
    ['obst', 'Terrain (GPWS / TAWS)', '“OBSTACLE AHEAD”', 'AB', 'Predictive warning for a charted obstacle such as a mast.', () => say('Obstacle ahead. Pull up.')],
    ['sink', 'Terrain (GPWS / TAWS)', '“SINK RATE”', 'AB', 'Mode 1: descent rate too high for the height above ground.', () => say('Sink rate. Sink rate.')],
    ['dontsink', 'Terrain (GPWS / TAWS)', '“DON\'T SINK”', 'AB', 'Mode 3: losing altitude after take-off or go-around.', () => say("Don't sink. Don't sink.")],
    ['tlt', 'Terrain (GPWS / TAWS)', '“TOO LOW, TERRAIN”', 'AB', 'Mode 4: too close to the ground at speed without being in landing configuration.', () => say('Too low. Terrain.')],
    ['tlg', 'Terrain (GPWS / TAWS)', '“TOO LOW, GEAR”', 'AB', 'Mode 4A: below 500 ft with the gear up.', () => say('Too low. Gear.')],
    ['tlf', 'Terrain (GPWS / TAWS)', '“TOO LOW, FLAPS”', 'AB', 'Mode 4B: below 245 ft with flaps not in landing position. The FLAP MODE / FLAP OVRD switches inhibit it.', () => say('Too low. Flaps.')],
    ['gs', 'Terrain (GPWS / TAWS)', '“GLIDESLOPE”', 'AB', 'Mode 5: more than 1.3 dots below the ILS glideslope. G/S MODE / G/S INHIBIT cancels it.', () => say('Glide slope. Glide slope.')],
    ['bank', 'Terrain (GPWS / TAWS)', '“BANK ANGLE”', 'AB', 'Mode 6: excessive bank angle close to the ground.', () => say('Bank angle. Bank angle.')],
    // ---------------- windshear
    ['ws', 'Windshear', '“WINDSHEAR” (reactive)', 'AB', 'The aircraft has detected it is in a windshear. Siren on Boeing, then the voice three times.', () => { if (Sim.ac && Sim.ac.style === 'boeing') siren(); say('Wind shear. Wind shear. Wind shear.', { delay: Sim.ac && Sim.ac.style === 'boeing' ? 1.5 : 0 }); }],
    ['wsa', 'Windshear', '“WINDSHEAR AHEAD”', 'AB', 'Predictive windshear from the weather radar, before take-off or on approach.', () => say('Wind shear ahead. Wind shear ahead.')],
    ['gaws', 'Windshear', '“GO AROUND, WINDSHEAR AHEAD”', 'AB', 'Predictive windshear warning on final approach.', () => say('Go around. Wind shear ahead.')],
    ['mrd', 'Windshear', '“MONITOR RADAR DISPLAY”', 'AB', 'Predictive windshear caution.', () => say('Monitor radar display.')],
    // ---------------- TCAS
    ['traffic', 'Traffic (TCAS)', '“TRAFFIC, TRAFFIC”', 'AB', 'Traffic advisory: an intruder about 40 seconds from closest approach. Look for it; do not manoeuvre yet.', () => say('Traffic. Traffic.')],
    ['climb', 'Traffic (TCAS)', '“CLIMB, CLIMB”', 'AB', 'Resolution advisory: climb at 1,500–2,000 ft/min now.', () => say('Climb. Climb.')],
    ['descend', 'Traffic (TCAS)', '“DESCEND, DESCEND”', 'AB', 'Resolution advisory: descend now.', () => say('Descend. Descend.')],
    ['incclimb', 'Traffic (TCAS)', '“INCREASE CLIMB”', 'AB', 'Strengthened resolution advisory.', () => say('Increase climb. Increase climb.')],
    ['mvs', 'Traffic (TCAS)', '“MONITOR VERTICAL SPEED”', 'AB', 'Preventive advisory: keep the vertical speed out of the red band.', () => say('Monitor vertical speed.')],
    ['lvloff', 'Traffic (TCAS)', '“LEVEL OFF, LEVEL OFF”', 'AB', 'Reduce vertical speed to zero.', () => say('Level off. Level off.')],
    ['coc', 'Traffic (TCAS)', '“CLEAR OF CONFLICT”', 'AB', 'The encounter is over; return to your clearance.', () => say('Clear of conflict.')],
    // ---------------- approach / landing call-outs
    ['ra', 'Approach & landing call-outs', 'Radio altitude count-down', 'AB', 'Automatic call-outs from the radio altimeter during the flare.', () => say('One hundred. Fifty. Forty. Thirty. Twenty. Ten.', { rate: 0.95 })],
    ['mins', 'Approach & landing call-outs', '“MINIMUMS”', 'AB', 'Reaching decision altitude: land or go around. Airbus says “MINIMUM”, preceded by “HUNDRED ABOVE”.', () => say(Sim.ac && Sim.ac.style === 'airbus' ? 'Hundred above. Minimum.' : 'Approaching minimums. Minimums.')],
    ['retard', 'Approach & landing call-outs', '“RETARD, RETARD”', 'A', 'At 20 ft: pull the thrust levers to idle. Famous Airbus call-out.', () => say('Retard. Retard. Retard.')],
    ['speed', 'Approach & landing call-outs', '“SPEED, SPEED, SPEED”', 'A', 'Low-energy warning: add thrust.', () => say('Speed. Speed. Speed.')],
    ['dual', 'Approach & landing call-outs', '“DUAL INPUT” / “PRIORITY LEFT”', 'A', 'Both pilots are moving their side-sticks / one has taken priority.', () => say('Dual input. Priority left.')],
    ['rops', 'Approach & landing call-outs', '“BRAKE, MAX BRAKING”', 'A', 'Runway overrun protection (A380 / A350): the remaining runway is too short at the current deceleration.', () => say('Brake. Max braking. Max braking. Keep max reverse.')],
    ['v1', 'Approach & landing call-outs', '“V1”', 'AB', 'Automatic call at the take-off decision speed: after this you fly.', () => say('V one.')],
    // ---------------- cabin
    ['selcal', 'Cabin & communication', 'SELCAL chime', 'AB', 'A ground station is calling this aircraft on HF/VHF.', () => { tone(1245, 0, 0.5, { g: 0.1 }); tone(988, 0.5, 0.7, { decay: 1, g: 0.12 }); }],
    ['cabcall', 'Cabin & communication', 'Cabin call (hi-lo chime)', 'AB', 'Flight attendant calling the flight deck.', () => { tone(660, 0, 0.5, { decay: 1, g: 0.18 }); tone(523, 0.45, 0.9, { decay: 1, g: 0.18 }); }],
    ['belts', 'Cabin & communication', 'Seat-belt sign chime', 'AB', 'Sounds in the cabin when the seat-belt or no-smoking signs change.', () => tone(587, 0, 1.1, { decay: 1, g: 0.2 })],
    ['evac', 'Cabin & communication', 'Evacuation signal', 'AB', 'EVAC COMMAND pressed: horn in the cockpit and at every door.', () => rep(8, 0.3, t => tone(1500, t, 0.15, { type: 'square', g: 0.07 }))],
    // ---------------- fighters
    ['f_pull', 'Voice warnings', '“PULL UP, PULL UP”', 'F', 'Ground-collision avoidance: predicted flight path hits the ground.', () => betty('Pull up. Pull up. Pull up.')],
    ['f_alt', 'Voice warnings', '“ALTITUDE, ALTITUDE”', 'F', 'Below the altitude-low floor set by the pilot.', () => betty('Altitude. Altitude.')],
    ['f_warn', 'Voice warnings', '“WARNING, WARNING”', 'F', 'F-16: a red warning light is on (ENGINE, HYD/OIL PRESS, FLCS, CANOPY…).', () => betty('Warning. Warning.')],
    ['f_caut', 'Voice warnings', '“CAUTION, CAUTION”', 'F', 'F-16: master caution has come on.', () => betty('Caution. Caution.')],
    ['f_bingo', 'Voice warnings', '“BINGO, BINGO”', 'F', 'Fuel has reached the BINGO value you set — time to go home.', () => betty('Bingo. Bingo.')],
    ['f_fire', 'Voice warnings', '“ENGINE FIRE LEFT / RIGHT”', 'F', 'F/A-18: fire detected in an engine bay.', () => betty('Engine fire left. Engine fire left.')],
    ['f_apuf', 'Voice warnings', '“APU FIRE”', 'F', 'F/A-18: fire in the APU bay.', () => betty('A P U fire. A P U fire.')],
    ['f_fcs', 'Voice warnings', '“FLIGHT CONTROLS”', 'F', 'F/A-18: flight control system failure.', () => betty('Flight controls. Flight controls.')],
    ['f_bleed', 'Voice warnings', '“BLEED AIR LEFT / RIGHT”', 'F', 'F/A-18: hot bleed-air leak detected.', () => betty('Bleed air left. Bleed air left.')],
    ['f_fuel', 'Voice warnings', '“FUEL LOW”', 'F', 'F/A-18: a feed tank is below about 800 lb.', () => betty('Fuel low. Fuel low.')],
    ['f_lock', 'Voice warnings', '“LOCK” / “CHAFF, FLARE”', 'F', 'F-16: radar lock achieved / countermeasures dispensed.', () => betty('Lock. Chaff. Flare.')],
    ['f_gear', 'Tones', 'Landing gear warning horn', 'F', 'Low, slow and descending with the gear handle up.', () => rep(8, 0.25, t => tone(250, t, 0.12, { type: 'square', g: 0.08 }))],
    ['f_lowspd', 'Tones', 'Low-speed / stall warning tone', 'F', 'F-16: steady tone at high angle of attack with gear down or very low airspeed.', () => tone(250, 0, 2.2, { type: 'square', g: 0.06 })],
    ['f_rwr', 'Tones', 'RWR new-threat and missile-launch tones', 'F', 'Radar warning receiver: a new radar has appeared, then a missile launch.', () => { rep(3, 0.18, t => tone(1500, t, 0.09, { type: 'square', g: 0.06 })); rep(14, 0.09, t => tone(3000, 0.8 + t, 0.05, { type: 'square', g: 0.06 })); }],
    ['f_aim9', 'Tones', 'Sidewinder seeker growl', 'F', 'AIM-9 seeker head: a low growl that rises to a howl when it sees a heat source.', () => { noise(0, 3.2, 0.05, 420, 2); tone(160, 0, 1.6, { type: 'sawtooth', g: 0.05 }); tone(160, 1.6, 1.6, { to: 520, type: 'sawtooth', g: 0.07 }); }],
    // ---------------- radio calls (made by the pilot, not the aircraft)
    ['mayday', 'Radio distress calls (spoken by the crew)', 'MAYDAY', '', 'Distress: grave and imminent danger, immediate assistance required. Not an aircraft warning — it is the call the pilot transmits, usually on the frequency in use or 121.5.', () => radio(`Mayday, mayday, mayday. ${cs()}. Engine fire on the ramp. Shutting down and evacuating. Request fire services.`)],
    ['panpan', 'Radio distress calls (spoken by the crew)', 'PAN-PAN', '', 'Urgency: a serious situation that does not yet need immediate assistance (for example a hydraulic or generator failure).', () => radio(`Pan pan, pan pan, pan pan. ${cs()}. Hydraulic system failure. Holding position on stand. Request engineering assistance.`)],
    ['squawk', 'Radio distress calls (spoken by the crew)', 'Emergency squawk reminder', '', 'Transponder codes: 7700 general emergency, 7600 radio failure, 7500 unlawful interference.', () => radio('Squawk seven seven zero zero.')],
  ];
  const map = {}; for (const x of L) map[x[0]] = x;
  /** preview from the Warnings list: a deliberate click, so it turns Sound on (visibly) rather than playing behind a muted key */
  function soundOn() {
    if (UI.sound) return;
    if (typeof UI.setSound === 'function') UI.setSound(true);
    else { const b = document.getElementById('snd'); if (b) b.click(); } // shell without UI.setSound yet
  }
  const play = k => { if (!map[k]) return; soundOn(); if (!UI.sound) return; try { level(); map[k][5](); } catch (e) { console.warn(e); } };
  const forAc = () => { const s = Sim.ac.style === 'airbus' ? 'A' : Sim.ac.style === 'boeing' ? 'B' : 'F'; return L.filter(x => x[3] === '' || x[3].includes(s)); };

  // automatic alerts driven by the simulation
  let tBell = 0, tMw = 0, prevMw = false;
  function auto(S) {
    const st = Sim.ac.style, now = performance.now();
    if (wasOn && !UI.sound && window.speechSynthesis) speechSynthesis.cancel(); // muting silences a call-out mid-sentence
    wasOn = UI.sound; level();
    if (UI.sound) {
      if (S.bell && now > tBell) { bell(); tBell = now + 1900; if (st === 'fighter' && Sim.ac.id === 'f18' && !prevMw) betty('Engine fire. Engine fire.'); }
      else if (S.mw && !S.bell && now > tMw) { if (st === 'airbus') crc(); else if (st === 'boeing') siren(); else if (!prevMw) betty('Warning. Warning.'); tMw = now + 1700; }
      if (S.chime === 1) { st === 'airbus' ? chime() : st === 'boeing' ? beeper() : betty('Caution. Caution.'); }
    }
    prevMw = S.mw || S.bell; S.chime = 0;
  }
  function html() {
    const o = ['<p class="warn-intro">Every alert this type of aircraft can give you, with when you would hear it. Most only happen in flight, so play them here; playing one turns <b>Sound</b> on. Alerts the parked aircraft can really trigger (fire bell, master warning and caution, configuration) also sound by themselves while Sound is on.</p>'];
    let cat = ''; for (const x of forAc()) { if (x[1] !== cat) { cat = x[1]; o.push(`<div class="gh">${cat.toUpperCase()}</div>`); } o.push(`<div class="gi snd"><button class="gbtn play" type="button" data-warn="${x[0]}" aria-label="Play: ${x[2].replace(/"/g, '&quot;')}">▶</button><div><b>${x[2]}</b><p>${x[4]}</p></div></div>`); }
    return o.join('');
  }
  return { play, auto, html, say, betty, bell, chime, tone, out };
})();
