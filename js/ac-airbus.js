'use strict';
/* ============================================================
   AIRBUS A380-800 and A350-900
   Lights-out philosophy: a dark pushbutton means "normal".
   ============================================================ */
(function () {
  const { pb, sw, rot, num, mom, thr } = K;
  const st = (t, c, v, w, l) => ({ t, c, v, w, l });
  const running = i => S => S.eng[i].lit && !S.eng[i].starting;

  function airbus(o) {
    const n = o.n, EN = rng(n), OH = [], GS = [], MP = [], PD = [];
    const g = (arr, t, c) => arr.push({ t, c });
    const gearLock = (S, V, v) => v === 'UP' ? 'Gear lever is locked DOWN — weight on wheels (safety interlock).' : null;
    const apLock = (S, V, v) => v && S.eng.some(e => e.lit) ? 'Autopilot cannot be engaged on the ground with engines running.' : null;

    /* ================= OVERHEAD ================= */
    g(OH, 'ADIRS', [
      ...[1, 2, 3].map(i => rot('ir' + i, 'IR ' + i, ['OFF', 'NAV', 'ATT'], 'OFF', `Inertial reference unit ${i}. NAV starts a full alignment (about 7 minutes — the aircraft must not move). ATT is a quick attitude/heading-only backup mode.`)),
      ...[1, 2, 3].map(i => pb('adr' + i, 'ADR ' + i, `Air data reference ${i}: computes airspeed, altitude and air temperature from the probes. Dark = on.`, { norm: 1 })),
    ]);
    g(OH, 'ENG / APU FIRE', [
      ...EN.map(i => pb('fire' + i, `ENG ${i} FIRE`, `Engine ${i} fire pushbutton. Lifting the guard and pushing it shuts the fuel, hydraulic and bleed valves for that engine, trips its generators and arms the extinguisher squibs. The engine will stop.`, { guard: 1, onT: 'PUSHED', col: 'r', nf: 1 })),
      ...EN.flatMap(i => [1, 2].map(a => mom(`ag${i}${a}`, `ENG ${i} AGENT ${a}`, `Discharges fire extinguisher bottle ${a} into engine ${i}. Only armed after the ENG ${i} FIRE pushbutton has been pushed.`, { cap: 'DISCH', need: 'fire' + i, needMsg: `Agent is not armed — push the ENG ${i} FIRE pushbutton first.`, needOk: `Engine ${i} agent ${a} discharged.` }))),
      pb('fireapu', 'APU FIRE', 'APU fire pushbutton: shuts down the APU, closes its fuel and bleed valves and arms the APU extinguisher.', { guard: 1, onT: 'PUSHED', col: 'r', nf: 1 }),
      mom('agapu', 'APU AGENT', 'Discharges the APU fire bottle (armed after APU FIRE is pushed).', { cap: 'DISCH', need: 'fireapu', needMsg: 'Not armed — push APU FIRE first.', needOk: 'APU agent discharged.' }),
      mom('firetest', 'FIRE TEST', 'Tests the fire detection loops and warnings: all FIRE lights, the master warning and the bell. Part of the cockpit preparation.', { cap: 'TEST', ev: 'fireTest' }),
    ]);
    g(OH, 'FLT CTL', [
      ...[1, 2, 3].map(i => pb('prim' + i, 'PRIM ' + i, `Primary flight control computer ${i}. Provides normal fly-by-wire law, autopilot and protections. Dark = on.`, { norm: 1 })),
      ...[1, 2, 3].map(i => pb('sec' + i, 'SEC ' + i, `Secondary flight control computer ${i}. Backs up the PRIMs in direct law. Dark = on.`, { norm: 1 })),
    ]);
    g(OH, 'ELEC', [...o.elecCtl]);
    g(OH, 'HYD', [...o.hydCtl]);
    g(OH, 'FUEL', [...o.fuelCtl]);
    g(OH, 'AIR', [
      pb('pack1', 'PACK 1', 'Air-conditioning pack 1. Uses bleed air to cool/heat cabin air. Closes automatically during engine start. Dark = on.', { norm: 1 }),
      pb('pack2', 'PACK 2', 'Air-conditioning pack 2. Dark = on.', { norm: 1 }),
      pb('apubleed', 'APU BLEED', 'Opens the APU bleed valve so the APU feeds the pneumatic duct: needed for air conditioning on the ground and for starting engines.', {}),
      ...EN.map(i => pb('bleed' + i, `ENG ${i} BLEED`, `Engine ${i} bleed valve. Takes compressor air from the engine for packs, anti-ice and starting other engines. Dark = on (auto).`, { norm: 1 })),
      rot('xbleed', 'X BLEED', ['SHUT', 'AUTO', 'OPEN'], 'AUTO', 'Crossbleed valve joining the left and right pneumatic ducts. AUTO opens it whenever APU bleed is in use.'),
      pb('hotair1', 'HOT AIR 1', 'Hot-air trim valve 1: mixes hot bleed air into zone supply for temperature trim.', { norm: 1 }),
      pb('hotair2', 'HOT AIR 2', 'Hot-air trim valve 2.', { norm: 1 }),
      pb('ramair', 'RAM AIR', 'Emergency ram air inlet for ventilation if both packs fail (smoke removal / depressurised flight).', { guard: 1 }),
      rot('airflow', 'AIR FLOW', ['LO', 'NORM', 'HI'], 'NORM', 'Pack flow demand. LO saves fuel with few passengers; HI for hot conditions.'),
      num('ckpttemp', 'COCKPIT', [18, 30, 1], 22, 'Selected cockpit temperature, °C.', { mech: 1 }),
      num('cabtemp', 'CABIN', [18, 30, 1], 22, 'Selected cabin temperature, °C. With a pack running, cabin temperature drifts toward this value — watch it on the AIR page.', { mech: 1 }),
    ]);
    g(OH, 'CABIN PRESS', [
      pb('cpmode', 'MODE SEL', 'Cabin pressure control mode. Dark = automatic; MAN lets you drive the outflow valve by hand.', { onT: 'MAN' }),
      sw('cpvs', 'MAN V/S CTL', ['UP', 'HOLD', 'DN'], 'HOLD', 'Manual cabin vertical speed (only active with MODE SEL in MAN): opens or closes the outflow valve.'),
      pb('ditch', 'DITCHING', 'Closes every valve below the waterline (outflow, pack inlets, avionics vents) before a water landing.', { guard: 1 }),
      pb('cabfans', 'CAB FANS', 'Cabin recirculation fans. Dark = on.', { norm: 1 }),
    ]);
    g(OH, 'CARGO / VENT', [
      pb('cargofwd', 'FWD ISOL VALVE', 'Forward cargo compartment ventilation isolation valve. Dark = open.', { norm: 1 }),
      pb('cargoaft', 'AFT ISOL VALVE', 'Aft cargo compartment ventilation isolation valve. Dark = open.', { norm: 1 }),
      pb('bulkheat', 'BULK HEATER', 'Bulk cargo compartment heater (live animals).', { norm: 1 }),
      pb('extract', 'EXTRACT', 'Avionics ventilation extract fan. OVRD forces the closed-circuit configuration.', { onT: 'OVRD' }),
      mom('cargosmoke', 'CARGO SMOKE TEST', 'Tests the cargo smoke detectors.', { cap: 'TEST', ev: 'note:Cargo smoke detection test: OK.' }),
    ]);
    g(OH, 'ANTI ICE', [
      pb('wai', 'WING', 'Wing anti-ice: hot bleed air to the outer slats. On the ground it only runs a 30-second test.', {}),
      ...EN.map(i => pb('eai' + i, `ENG ${i}`, `Engine ${i} nacelle anti-ice: hot air to the intake lip. Use on the ground in icing conditions (visible moisture and 10 °C or colder).`, {})),
      pb('probeheat', 'PROBE/WINDOW HEAT', 'Probe and window heat. Dark = automatic (on with an engine running); ON forces it on the ground.', {}),
    ]);
    g(OH, 'OXYGEN / CALLS', [
      pb('crewoxy', 'CREW SUPPLY', 'Opens the flight-crew oxygen supply valve to the quick-donning masks. Switched on during cockpit preparation.', { norm: 1, def: false }),
      pb('paxoxy', 'MASK MAN ON', 'Manually drops the passenger oxygen masks (they deploy automatically above 14,000 ft cabin altitude).', { guard: 1 }),
      mom('callmech', 'MECH', 'Sounds the external horn to call the ground mechanic at the nose gear.', { cap: 'CALL', ev: 'note:Ground mechanic horn sounding at the nose gear.' }),
      mom('callall', 'ALL', 'Calls all cabin crew stations.', { cap: 'CALL', ev: 'note:Cabin: “ding-dong” — all stations called.' }),
      pb('emercall', 'EMER', 'Emergency call to the whole cabin crew — flashing lights and triple chime at every station.', { guard: 1, col: 'a' }),
    ]);
    g(OH, 'EVAC / RCDR / GPWS', [
      pb('evac', 'EVAC COMMAND', 'Triggers the evacuation signal in the cabin and cockpit.', { guard: 1, col: 'r' }),
      mom('evachorn', 'HORN SHUT OFF', 'Silences the cockpit evacuation horn.', { cap: 'OFF' }),
      sw('evacsel', 'EVAC', ['CAPT', 'CAPT & PURS'], 'CAPT & PURS', 'Who may trigger an evacuation: captain only, or captain and purser.'),
      pb('rcdr', 'RCDR GND CTL', 'Powers the cockpit voice and flight data recorders on the ground before engine start.', {}),
      mom('cvrtest', 'CVR TEST', 'Tests the cockpit voice recorder.', { cap: 'TEST', ev: 'note:CVR test tone heard — recorder OK.' }),
      mom('cvrerase', 'CVR ERASE', 'Erases the voice recorder (only works on the ground with the parking brake set).', { cap: 'ERASE' }),
      pb('gpwsterr', 'TERR', 'Terrain awareness display and predictive terrain alerts. Dark = on.', { norm: 1 }),
      pb('gpwssys', 'SYS', 'Basic ground proximity warning modes. Dark = on.', { norm: 1 }),
      pb('gpwsgs', 'G/S MODE', 'Glideslope deviation alert. Dark = on.', { norm: 1 }),
      pb('gpwsflap', 'FLAP MODE', '“Too low flaps” alert. Dark = on.', { norm: 1 }),
      pb('emerelec', 'RAT MAN ON', 'Manually deploys the ram air turbine and couples the emergency generator.', { guard: 1, latch: 1, latchMsg: 'The RAT can only be stowed by maintenance on the ground.' }),
    ]);
    g(OH, 'SIGNS', [
      sw('seatbelts', 'SEAT BELTS', ['ON', 'AUTO', 'OFF'], 'OFF', 'Fasten-seat-belt signs. AUTO lights them with gear or flaps extended.'),
      sw('nosmoke', 'NO SMOKING', ['ON', 'AUTO', 'OFF'], 'OFF', 'No-smoking / no-portable-devices signs.'),
      sw('emerexit', 'EMER EXIT LT', ['ON', 'ARM', 'OFF'], 'OFF', 'Emergency exit lighting. ARM lets it come on by itself if normal power is lost — the normal setting for flight.'),
    ]);
    g(OH, 'EXT LT', [
      sw('lt_strobe', 'STROBE', ['ON', 'AUTO', 'OFF'], 'OFF', 'White flashing wingtip and tail strobes. AUTO flashes only when airborne; ON when entering the runway.'),
      sw('lt_beacon', 'BEACON', ['ON', 'OFF'], 'OFF', 'Red flashing anti-collision beacons. Switched on before engine start to warn ground staff that engines are about to run.'),
      sw('lt_wing', 'WING', ['ON', 'OFF'], 'OFF', 'Lights the wing leading edges and engine intakes for ice inspection.'),
      sw('lt_nav', 'NAV', ['ON', 'OFF'], 'OFF', 'Navigation lights: red left wingtip, green right, white tail. On whenever the aircraft is powered.'),
      sw('lt_logo', 'LOGO', ['ON', 'OFF'], 'OFF', 'Lights the airline logo on the fin.'),
      sw('lt_rwy', 'RWY TURN OFF', ['ON', 'OFF'], 'OFF', 'Side-facing lights for seeing runway exits and taxiway edges.'),
      sw('lt_land', 'LAND', ['ON', 'OFF'], 'OFF', 'Landing lights.'),
      sw('lt_nose', 'NOSE', ['T.O.', 'TAXI', 'OFF'], 'OFF', 'Nose gear lights: TAXI (dim) or T.O. (bright take-off light).'),
    ]);
    g(OH, 'INT LT / WIPER', [
      num('lt_ovhd', 'OVHD INTEG LT', [0, 10, 1], 5, 'Overhead panel integral lighting brightness.', { mech: 1 }),
      sw('lt_dome', 'DOME', ['BRT', 'DIM', 'OFF'], 'OFF', 'Cockpit dome lights.'),
      sw('lt_ann', 'ANN LT', ['TEST', 'BRT', 'DIM'], 'BRT', 'Annunciator lights: TEST lights every legend in the cockpit so you can spot a failed bulb.', { spring: ['TEST', 'BRT', 4000] }),
      sw('lt_stby', 'STBY COMPASS', ['ON', 'OFF'], 'OFF', 'Standby compass light.'),
      rot('wiperL', 'WIPER CAPT', ['OFF', 'SLOW', 'FAST'], 'OFF', "Captain's windshield wiper."),
      rot('wiperR', 'WIPER F/O', ['OFF', 'SLOW', 'FAST'], 'OFF', "First officer's windshield wiper."),
      mom('rain', 'RAIN RPLNT', 'Sprays rain repellent on the windshield (inhibited on the ground with engines stopped).', { cap: 'PUSH', ev: 'note:Rain repellent is inhibited on the ground with engines stopped.' }),
    ]);
    g(OH, 'APU', [
      pb('apumaster', 'MASTER SW', 'Powers the APU controller, opens the air intake flap and the APU fuel valve. Switching it off shuts the APU down (after a cool-down if bleed was used).', {}),
      pb('apustart', 'START', 'Starts the APU once MASTER SW is on. ON (blue) while starting; AVAIL (green) when the APU can supply electricity and bleed air.', { av: 'AVAIL' }),
    ]);
    if (o.startOH) g(OH, 'ENG START', [o.startSel]);

    /* ================= GLARESHIELD ================= */
    g(GS, 'WARNINGS', [
      mom('mw', 'MASTER WARN', 'Flashes red with a continuous chime for warnings that need immediate action. Push to silence.', { cap: 'WARN', ev: 'mw', testCol: 'r' }),
      mom('mc', 'MASTER CAUT', 'Lights amber with a single chime for cautions. Push to acknowledge.', { cap: 'CAUT', ev: 'mc' }),
      mom('chrono', 'CHRONO', 'Starts / stops / resets the chronometer shown on the navigation display.', { cap: 'CHR' }),
      pb('sidestick', 'SIDE STICK PRIORITY', 'Takes control priority for this side stick (normally a button on the stick itself).', { nf: 1, onT: 'CAPT', col: 'g' }),
    ]);
    g(GS, 'EFIS CONTROL', [
      num('baro', 'BARO', [745, 1050, 1], 1013, 'Altimeter pressure setting in hPa.'),
      sw('barounit', 'UNIT', ['inHg', 'hPa'], 'hPa', 'Altimeter setting unit.'),
      pb('barostd', 'STD', 'Standard pressure setting (1013 hPa / 29.92 inHg) used above transition altitude.', { nf: 1, onT: 'STD', col: 'g' }),
      pb('fd', 'FD', 'Flight director bars on the primary flight display.', { nf: 1, col: 'g', def: true }),
      pb('ls', 'LS', 'Shows ILS localizer and glideslope scales on the primary flight display.', { nf: 1, col: 'g' }),
      rot('ndmode', 'ND MODE', ['LS', 'VOR', 'NAV', 'ARC', 'PLAN'], 'ARC', 'Navigation display format.'),
      rot('ndrange', 'ND RANGE', ['10', '20', '40', '80', '160', '320', '640'], '20', 'Navigation display range in nautical miles.'),
      ...[['cstr', 'CSTR', 'altitude/speed constraints'], ['wpt', 'WPT', 'waypoints'], ['vord', 'VOR.D', 'VOR/DME stations'], ['ndb', 'NDB', 'NDB beacons'], ['arpt', 'ARPT', 'airports'], ['wx', 'WX', 'weather radar returns'], ['terr', 'TERR', 'terrain'], ['traf', 'TRAF', 'TCAS traffic']]
        .map(([id, l, d]) => pb('nd_' + id, l, `Navigation display overlay: ${d}.`, { nf: 1, col: 'g' })),
    ]);
    g(GS, 'AFS CONTROL PANEL (FCU)', [
      num('spd', 'SPD', [100, 399, 1], 250, 'Selected speed target in knots (or Mach).', { pad: 3 }),
      mom('spdmach', 'SPD/MACH', 'Switches the speed window between knots and Mach.', { cap: 'SPD MACH' }),
      num('hdg', 'HDG', [0, 359, 1], 0, 'Selected heading in degrees.', { pad: 3, wrap: 1 }),
      mom('hdgtrk', 'HDG-V/S / TRK-FPA', 'Switches references between heading/vertical speed and track/flight-path angle.', { cap: 'HDG TRK' }),
      num('alt', 'ALT', [100, 43000, 100], 5000, 'Selected altitude in feet.', { pad: 5 }),
      sw('altstep', 'ALT STEP', ['100', '1000'], '100', 'Altitude knob increment.'),
      num('vs', 'V/S', [-6000, 6000, 100], 0, 'Selected vertical speed in feet per minute.'),
      pb('ap1', 'AP 1', 'Autopilot 1. On the ground it can only be engaged with the engines stopped (for testing).', { nf: 1, col: 'g', lock: apLock }),
      pb('ap2', 'AP 2', 'Autopilot 2.', { nf: 1, col: 'g', lock: apLock }),
      pb('athr', 'A/THR', 'Arms / engages autothrust.', { nf: 1, col: 'g' }),
      pb('loc', 'LOC', 'Arms localizer capture.', { nf: 1, col: 'g' }),
      pb('appr', 'APPR', 'Arms the approach modes (localizer + glideslope, or the non-precision equivalent).', { nf: 1, col: 'g' }),
      pb('altpb', 'ALT', 'Levels off immediately at the present altitude.', { nf: 1, col: 'g' }),
    ]);

    /* ================= MAIN PANEL ================= */
    g(MP, 'LANDING GEAR', [
      sw('gear', 'L/G LEVER', ['UP', 'DOWN'], 'DOWN', 'Landing gear lever. Mechanically blocked in DOWN while the aircraft weight is on the wheels.', { lock: gearLock }),
      rot('autobrk', 'AUTO BRK', ['DISARM', 'BTV', 'LO', '2', '3', 'HI'], 'DISARM', 'Autobrake landing mode. BTV (brake-to-vacate) slows the aircraft to make a chosen runway exit.'),
      pb('rto', 'RTO', 'Arms maximum automatic braking for a rejected take-off.', { nf: 1, col: 'b', onT: 'ARM' }),
      sw('askid', 'A-SKID', ['ON', 'OFF'], 'ON', 'Anti-skid.'),
      pb('terrnd', 'TERR ON ND', 'Shows the terrain picture on the navigation display.', { nf: 1, col: 'g' }),
      pb('gravgear', 'L/G GRVTY', 'Gravity (free-fall) gear extension if normal hydraulic extension fails.', { guard: 1, nf: 1, onT: 'DOWN', lock: () => 'Gear is already down and locked.' }),
    ]);
    g(MP, 'ECAM CONTROL PANEL', [
      ...[['ENG', 'ENGINE'], ['ELEC', 'EL/AC'], ['HYD', 'HYD'], ['FUEL', 'FUEL'], ['AIR', 'BLEED / COND'], ['APU', 'APU'], ['FCTL', 'F/CTL / WHEEL'], ['STS', 'STS']]
        .map(([p, l]) => mom('ecp_' + p, l, `Calls the ${l} page on the system display (the SYSTEM DISPLAY on the right).`, { cap: p, ev: 'page:' + p })),
      mom('toconfig', 'T.O CONFIG', 'Simulates take-off power to check the aircraft is correctly configured: flaps, speed brakes, parking brake. Watch the engine display for the result.', { cap: 'T.O', ev: 'toConfig' }),
      mom('emercanc', 'EMER CANC', 'Cancels the current aural warning and suppresses a nuisance caution for the rest of the flight.', { cap: 'CANC', ev: 'mw' }),
      mom('ecamclr', 'CLR', 'Clears the displayed caution once its actions are complete.', { cap: 'CLR', ev: 'mc' }),
      mom('ecamrcl', 'RCL', 'Recalls cautions that were cleared.', { cap: 'RCL' }),
    ]);
    g(MP, 'CLOCK', [
      mom('clkchr', 'CHR', 'Clock chronograph start/stop.', { cap: 'CHR' }),
      sw('clket', 'ET', ['RUN', 'STP', 'RST'], 'STP', 'Elapsed-time counter.'),
      sw('clkgps', 'UTC', ['GPS', 'INT', 'SET'], 'GPS', 'Clock time source.'),
    ]);

    /* ================= PEDESTAL ================= */
    g(PD, 'THRUST LEVERS', [thr('thr', 'THRUST LEVERS', n, 'Thrust levers. Detents: IDLE, CL (climb), FLX/MCT, TOGA. Below idle is reverse — ' + o.revNote + ' Push them up on the ramp with flaps retracted or the parking brake on and you will get a take-off CONFIG warning.',
      { rev: o.rev, min: -1, det: [['MAX REV', -1], ['REV IDLE', -0.05], ['IDLE', 0], ['CL', 0.62], ['FLX/MCT', 0.82], ['TOGA', 1]], lab: v => v < -0.02 ? 'REV' : v >= 0.995 ? 'TOGA' : Math.round(v * 100) + '%' })]);
    g(PD, 'ENGINE MASTERS', [
      ...EN.map(i => sw('master' + i, `ENG ${i} MASTER`, ['ON', 'OFF'], 'OFF', `Engine ${i} master lever. ON with ENG START at IGN START begins the automatic start: start valve opens, then ignition and fuel come in around 20 % N3. OFF closes the fuel valves and stops the engine.`)),
      ...(o.startOH ? [] : [o.startSel]),
    ]);
    g(PD, 'FLAPS / SPEED BRAKE', [
      rot('flaps', 'FLAPS', ['0', '1', '2', '3', 'FULL'], '0', 'Flap/slat lever. Needs hydraulic pressure to move the surfaces. Take-off uses 1, 2 or 3.', { on: ['1', '2', '3', 'FULL'] }),
      rot('spdbrk', 'SPEED BRAKE', ['RET', 'ARMED', '1/2', 'FULL'], 'RET', 'Speed brake lever. ARMED (lever pulled up) arms the ground spoilers for automatic deployment on landing or rejected take-off.', { on: ['ARMED', '1/2', 'FULL'] }),
      sw('pbrk', 'PARK BRK', ['ON', 'OFF'], 'ON', 'Parking brake. Uses accumulator pressure, so it holds with all hydraulic pumps off.'),
      num('rudtrim', 'RUD TRIM', [-20, 20, 0.5], 0, 'Rudder trim in degrees (L negative, R positive).', { dec: 1 }),
      mom('rudreset', 'RUD TRIM RESET', 'Returns rudder trim to zero.', { cap: 'RESET' }),
    ]);
    g(PD, 'RADIO MANAGEMENT / ATC', [
      num('vhfa', 'VHF 1 ACTIVE', [118, 136.975, 0.025], 121.5, 'Active frequency of VHF radio 1, MHz.', { dec: 3 }),
      mom('vhfswap', 'TRANSFER', 'Swaps the active and standby VHF frequencies.', { cap: '⇄', ev: 'swap:vhfa:vhfs' }),
      num('vhfs', 'VHF 1 STBY', [118, 136.975, 0.025], 118.7, 'Standby frequency, MHz. Tune here then press TRANSFER. Shift-click steps ×10.', { dec: 3 }),
      num('xpdr', 'ATC CODE', [0, 7777, 1], 2000, 'Transponder (squawk) code — four octal digits, 0000 to 7777. Shift-click changes the higher digits.', { oct: 1, pad: 4 }),
      rot('xpdrmode', 'ATC', ['STBY', 'AUTO', 'ON'], 'STBY', 'Transponder mode. AUTO replies only when airborne.'),
      rot('tcas', 'TCAS', ['STBY', 'TA', 'TA/RA'], 'STBY', 'Traffic collision avoidance: traffic advisories only, or traffic and resolution advisories.'),
      mom('ident', 'IDENT', 'Sends an identification pulse so the controller sees your target flash.', { cap: 'IDENT', ev: 'note:Transponder IDENT sent.' }),
    ]);
    g(PD, 'MISC', [
      sw('ckptdoor', 'COCKPIT DOOR', ['UNLOCK', 'NORM', 'LOCK'], 'NORM', 'Reinforced cockpit door lock control.'),
      rot('wxr', 'WXR', ['OFF', 'STBY', 'ON'], 'OFF', 'Weather radar. Never radiate on the ramp with people in front of the nose.'),
      pb('pws', 'PWS', 'Predictive windshear system.', { nf: 1, onT: 'AUTO', col: 'g' }),
      rot('switching', 'ATT HDG / AIR DATA', ['CAPT 3', 'NORM', 'F/O 3'], 'NORM', 'Source switching: lets a pilot use ADIRU 3 if their own unit fails.'),
    ]);

    /* ================= SYSTEM WIRING ================= */
    const sys = {
      elec: o.elec,
      apu: { master: 'apumaster', start: 'apustart', startKind: 'pb', bleed: 'apubleed', ...o.apu },
      bleed: { eng: EN.map(i => 'bleed' + i), link: V => V.xbleed === 'OPEN' || (V.xbleed === 'AUTO' && V.apubleed) },
      packs: [{ id: 'pack1', side: 0 }, { id: 'pack2', side: 1 }], packsAutoOff: true, temp: 'cabtemp',
      hyd: o.hyd, fuel: o.fuel,
      eng: {
        n, names: EN.map(String), spec: o.spec, thr: 'thr', rev: o.rev, fire: EN.map(i => 'fire' + i),
        ctl: (i, V) => ({ starter: V.engstart === 'IGN START' && V['master' + (i + 1)] === 'ON', fuel: V['master' + (i + 1)] === 'ON', ign: V.engstart === 'IGN START', auto: true }),
      },
      fc: { flaps: 'flaps', map: { 0: 0, 1: 0.3, 2: 0.55, 3: 0.75, FULL: 1 }, to: ['1', '2', '3'], spd: 'spdbrk', spdArm: 1, pbrk: 'pbrk' },
      irs: ['ir1', 'ir2', 'ir3'], irsT: 420, irsName: 'IR', fireLamps: ['fireapu'],
      lt: { beacon: 'lt_beacon', nav: 'lt_nav', strobe: { id: 'lt_strobe', on: ['ON'] }, land: 'lt_land', taxi: 'lt_nose', logo: 'lt_logo', wing: 'lt_wing', turnoff: 'lt_rwy' },
      memo: [[{ id: 'seatbelts', on: ['ON', 'AUTO'] }, 'SEAT BELTS'], [{ id: 'nosmoke', on: ['ON', 'AUTO'] }, 'NO SMOKING'], ['apubleed', 'APU BLEED'], ['wai', 'WING A-ICE'],
        ...EN.map(i => ['eai' + i, `ENG ${i} A-ICE`]), ['lt_land', 'LDG LT'], [{ id: 'spdbrk', on: ['ARMED'] }, 'GND SPLRS ARMED'], [{ id: 'autobrk', on: ['BTV', 'LO', '2', '3', 'HI'] }, 'AUTO BRK'], ['rto', 'AUTO BRK RTO'],
        ['evac', 'EVAC COMMAND', 'w'], ['ditch', 'DITCHING', 'c'], ['paxoxy', 'PAX OXY ON', 'c'], ['ramair', 'RAM AIR ON', 'i'], ['emerelec', 'RAT OUT', 'c']],
    };

    const procs = [
      { name: 'Power up (batteries + ground power)', steps: [
        ...o.batIds.map(([id, l]) => st(`${l} — ON`, id, true)),
        st('EXT power — ON (if ground power is plugged in, the button shows AVAIL)', o.extId, true),
        st('NAV lights — ON', 'lt_nav', 'ON'),
      ] },
      { name: 'APU start', steps: [
        st('APU MASTER SW — ON', 'apumaster', true),
        st('APU START — push, then wait for AVAIL (about a minute)', 'apustart', true, S => S.apu.avail, true),
        st('APU BLEED — ON (feeds the packs and engine starters)', 'apubleed', true, S => S.bleed.L > 30),
        st('EXT power — OFF, the APU generator now carries the aircraft', o.extId, false),
      ] },
      { name: 'Cockpit preparation', steps: [
        st('RCDR GND CTL — ON', 'rcdr', true),
        ...[1, 2, 3].map(i => st(`IR ${i} — NAV (alignment takes ~7 min; use the Time ×10 control to hurry it)`, 'ir' + i, 'NAV')),
        st('CREW OXYGEN SUPPLY — ON', 'crewoxy', true),
        st('Fire test — push and watch the FIRE lights and master warning', 'firetest'),
        ...o.pumpIds.map(id => st(`${Sim_label(id, o)} — ON`, id, true)),
        st('SEAT BELTS — ON', 'seatbelts', 'ON'),
        st('NO SMOKING — ON', 'nosmoke', 'ON'),
        st('EMER EXIT LT — ARM', 'emerexit', 'ARM'),
        st('Parking brake — ON', 'pbrk', 'ON'),
      ] },
      { name: 'Engine start', steps: [
        st('BEACON — ON (warns the ground crew)', 'lt_beacon', 'ON'),
        st('Thrust levers — IDLE', 'thr', 0),
        st('ENG START selector — IGN START (packs close automatically)', 'engstart', 'IGN START'),
        ...o.startOrder.flatMap(grp => grp.map((i, k) => st(`ENG ${i} MASTER — ON${k === grp.length - 1 ? '; watch N3 rise, EGT peak, then idle' : ''}`, 'master' + i, 'ON', k === grp.length - 1 ? S => grp.every(j => running(j - 1)(S)) : null))),
        st('ENG START selector — NORM', 'engstart', 'NORM'),
      ] },
      { name: 'After start', steps: [
        st('APU BLEED — OFF (engine bleeds take over)', 'apubleed', false),
        st('APU MASTER SW — OFF', 'apumaster', false),
        st('Ground spoilers — ARMED', 'spdbrk', 'ARMED'),
        st('FLAPS — take-off setting (1)', 'flaps', '1', S => Math.abs(S.flap - 0.3) < 0.02),
        st('T.O CONFIG — push; expect PARK BRK flagged until you release it', 'toconfig'),
      ] },
      { name: 'Shutdown and secure', steps: [
        st('Thrust levers — IDLE', 'thr', 0),
        st('Parking brake — ON', 'pbrk', 'ON'),
        st('FLAPS — 0', 'flaps', '0'),
        st('Speed brake — RET', 'spdbrk', 'RET'),
        st('EXT power — ON (so the aircraft stays powered)', o.extId, true),
        ...EN.map(i => st(`ENG ${i} MASTER — OFF`, 'master' + i, 'OFF')),
        st('BEACON — OFF once the engines have run down', 'lt_beacon', 'OFF', S => S.eng.every(e => e.nc < 12)),
        st('SEAT BELTS — OFF', 'seatbelts', 'OFF'),
        ...o.pumpIds.map(id => st(`${Sim_label(id, o)} — OFF`, id, false)),
        ...[1, 2, 3].map(i => st(`IR ${i} — OFF`, 'ir' + i, 'OFF')),
      ] },
    ];

    return {
      id: o.id, name: o.name, sub: o.sub, style: 'airbus', fam: 'fam-airbus', shape: { n },
      areas: [{ name: 'OVERHEAD', groups: OH }, { name: 'GLARESHIELD', groups: GS }, { name: 'MAIN PANEL', groups: MP }, { name: 'PEDESTAL', groups: PD }],
      pages: ['ENG', 'ELEC', 'HYD', 'FUEL', 'AIR', 'APU', 'FCTL', 'STS'], pageNames: { AIR: 'BLEED/COND', FCTL: 'F/CTL', ELEC: 'EL/AC' },
      engTitle: 'ENGINE / WARNING DISPLAY (E/WD)', units: { fuel: 'KG', ff: 'KG/H' },
      disp: { g: [{ k: 'thrPct', l: 'THR', u: '%', max: 100, dec: 1 }, { k: 'egt', l: 'EGT', u: '°C', max: 1000, red: o.spec.egtRed, amb: o.spec.egtRed - 50 }],
        rows: [{ k: 'n1', l: 'N1', u: '%', dec: 1 }, { k: 'n2', l: 'N2', u: '%', dec: 1 }, { k: 'n3', l: 'N3', u: '%', dec: 1 }, { k: 'ff', l: 'FF', u: 'KG/H' }] },
      sys, procs, facts: o.facts,
      tick(S, V) {
        if (S.mw) S.lamp.mw = 'r'; if (S.mc) S.lamp.mc = 'a';
        if (V.lt_ann === 'TEST') S.lampTest = Math.max(S.lampTest, 0.3);
        if (S.apu.st === 'start') S.lamp.apustart = 'b';
        if (V.fireapu && S.apu.st !== 'off' && S.apu.st !== 'stop') { V.apumaster = false; S.apu.st = 'stop'; }
      },
    };
  }
  // label lookup used while building procedures (controls are plain objects at this point)
  function Sim_label(id, o) { const c = [...o.fuelCtl, ...o.hydCtl, ...o.elecCtl].find(c => c.id === id); return c ? c.label : id; }

  /* ---------------------------------------------------------------- A380-800 */
  AC.a380 = () => {
    const E4 = [1, 2, 3, 4];
    const startSel = rot('engstart', 'ENG START', ['CRANK', 'NORM', 'IGN START'], 'NORM', 'Engine start selector. IGN START arms ignition and the start sequence for any engine whose MASTER is then set ON. CRANK is for dry-motoring. Return to NORM after start.', { on: ['IGN START'] });
    const elecCtl = [
      pb('bat1', 'BAT 1', 'Battery 1. First switches on in a cold aircraft: they power the DC essential network so the APU can be started.', { norm: 1, def: false }),
      pb('bat2', 'BAT 2', 'Battery 2.', { norm: 1, def: false }),
      pb('batess', 'ESS BAT', 'Essential battery: feeds the emergency network.', { norm: 1, def: false }),
      pb('batapu', 'APU BAT', 'Dedicated APU start battery.', { norm: 1, def: false }),
      ...E4.map(i => pb('ext' + i, 'EXT ' + i, `External power receptacle ${i}. AVAIL (green) when a ground power unit is plugged in; push to put it on the network (blue ON).`, { av: 'AVAIL', nf: 1 })),
      ...E4.map(i => pb('gen' + i, 'GEN ' + i, `Engine ${i} generator (150 kVA variable-frequency). FAULT shows whenever the engine is not turning it — normal before start.`, { norm: 1 })),
      ...E4.map(i => pb('drive' + i, 'DRIVE ' + i, `Disconnects generator ${i}'s drive from the engine gearbox after a drive failure. Irreversible in flight — only maintenance can reconnect it.`, { guard: 1, latch: 1, onT: 'DISC', col: 'a', nf: 1, latchMsg: 'A disconnected drive can only be reconnected by maintenance on the ground.' })),
      pb('apugena', 'APU GEN A', 'APU generator A (120 kVA). Dark = on, ready to feed the network when the APU is available.', { norm: 1 }),
      pb('apugenb', 'APU GEN B', 'APU generator B.', { norm: 1 }),
      pb('bustie', 'BUS TIE', 'AC bus tie contactors. Dark = AUTO: any source can feed any bus.', { norm: 1 }),
      pb('galley', 'GALLEY', 'Galley power. Sheds automatically when generation is short.', { norm: 1 }),
      pb('commercial', 'COMMERCIAL', 'All commercial loads: galleys, in-flight entertainment, cabin lighting.', { norm: 1 }),
      pb('paxsys', 'PAX SYS', 'Passenger systems: in-flight entertainment and seat power.', { norm: 1 }),
    ];
    const hydCtl = [
      ...E4.flatMap(i => ['A', 'B'].map(a => pb(`hyp${i}${a}`, `ENG ${i} PMP ${a}`, `Engine ${i} hydraulic pump ${a}, feeding the ${i <= 2 ? 'GREEN' : 'YELLOW'} system at 5,000 psi. Dark = on.`, { norm: 1 }))),
      ...['G', 'Y'].flatMap(s => ['A', 'B'].map(a => pb(`hye${s}${a}`, `${s === 'G' ? 'GREEN' : 'YELLOW'} ELEC PMP ${a}`, `Electric pump ${a} of the ${s === 'G' ? 'GREEN' : 'YELLOW'} system. Used on the ground with engines stopped (cargo doors, steering while towing, maintenance). Needs AC power.`, {}))),
    ];
    const fuelCtl = [
      ...E4.flatMap(i => [['m', 'MAIN'], ['s', 'STBY']].map(([k, l]) => pb(`fp${i}${k}`, `FEED TK ${i} ${l}`, `${l === 'MAIN' ? 'Main' : 'Standby'} pump of feed tank ${i}, which supplies engine ${i}. Switch on during cockpit preparation.`, { norm: 1, def: false }))),
      ...[['xol', 'OUTR TK L'], ['xor', 'OUTR TK R'], ['xmlf', 'MID TK L FWD'], ['xmla', 'MID TK L AFT'], ['xmrf', 'MID TK R FWD'], ['xmra', 'MID TK R AFT'], ['xilf', 'INR TK L FWD'], ['xila', 'INR TK L AFT'], ['xirf', 'INR TK R FWD'], ['xira', 'INR TK R AFT'], ['xtl', 'TRIM TK L'], ['xtr', 'TRIM TK R']]
        .map(([id, l]) => pb(id, l, `${l} transfer pump. Moves fuel toward the feed tanks; the fuel computers sequence transfers automatically to manage wing bending and centre of gravity.`, { norm: 1, def: false })),
      ...E4.map(i => pb('xfeed' + i, 'CROSSFEED ' + i, `Crossfeed valve ${i}: lets engine ${i} draw from, or its tank feed, the common crossfeed line.`, { onT: 'OPEN', nf: 1 })),
    ];
    const T = (k, name, cap, pumps, q, auto) => ({ k, name, cap, pumps, q, auto });
    return airbus({
      id: 'a380', name: 'Airbus A380-800', sub: '4 × Rolls-Royce Trent 970', n: 4, startOH: true, startSel, elecCtl, hydCtl, fuelCtl,
      rev: [false, true, true, false], revNote: 'on the A380 only the two inboard engines (2 and 3) have thrust reversers.',
      batIds: [['bat1', 'BAT 1'], ['bat2', 'BAT 2'], ['batess', 'ESS BAT'], ['batapu', 'APU BAT']], extId: 'ext1',
      pumpIds: E4.flatMap(i => [`fp${i}m`, `fp${i}s`]), startOrder: [[1, 2], [3, 4]],
      elec: { bat: ['bat1', 'bat2', 'batess', 'batapu'], ext: ['ext1', 'ext2', 'ext3', 'ext4'], apuGen: ['apugena', 'apugenb'], gen: E4.map(i => ({ id: 'gen' + i, eng: i - 1, drive: 'drive' + i })), vf: true, volts: '115 V' },
      apu: { t: 62, egtPk: 760, egtRun: 410, ff: 290, cool: 60, name: 'APU' },
      hyd: [
        { k: 'G', name: 'GREEN', psi: 5000, pumps: [...['1A', '1B', '2A', '2B'].map(x => ({ id: 'hyp' + x, kind: 'edp', eng: +x[0] - 1 })), { id: 'hyeGA', kind: 'elec' }, { id: 'hyeGB', kind: 'elec' }] },
        { k: 'Y', name: 'YELLOW', psi: 5000, pumps: [...['3A', '3B', '4A', '4B'].map(x => ({ id: 'hyp' + x, kind: 'edp', eng: +x[0] - 1 })), { id: 'hyeYA', kind: 'elec' }, { id: 'hyeYB', kind: 'elec' }] },
      ],
      fuel: { low: 9000, xfeed: E4.map(i => 'xfeed' + i), feed: ['F1', 'F2', 'F3', 'F4'], tanks: [
        T('OL', 'OUTER L', 8260, ['xol'], 0.9, 1), T('F1', 'FEED 1', 21950, ['fp1m', 'fp1s'], 0.85), T('ML', 'MID L', 28620, ['xmlf', 'xmla'], 0.4, 1), T('IL', 'INNER L', 36220, ['xilf', 'xila'], 0.35, 1), T('F2', 'FEED 2', 23030, ['fp2m', 'fp2s'], 0.85),
        T('F3', 'FEED 3', 23030, ['fp3m', 'fp3s'], 0.85), T('IR', 'INNER R', 36220, ['xirf', 'xira'], 0.35, 1), T('MR', 'MID R', 28620, ['xmrf', 'xmra'], 0.4, 1), T('F4', 'FEED 4', 21950, ['fp4m', 'fp4s'], 0.85), T('OR', 'OUTER R', 8260, ['xor'], 0.9, 1), T('TR', 'TRIM', 18600, ['xtl', 'xtr'], 0.2, 1)] },
      spec: { name: 'Trent 970', spools: 3, thrust: 70000, flatT: 30, startType: 'bleed', idle: { n1: 19.5, ni: 55, nc: 62, egt: 390, ff: 560 }, max: { n1: 93, ni: 96, nc: 95.5, egt: 815, ff: 8300 },
        egtRed: 900, startLim: 700, startEgt: 560, motor: 27, tauCrank: 9, fuelOnNc: 21, cutout: 50, accel: 1.5, oil: [25, 95] },
      facts: [
        ['AIRCRAFT', [['Type', 'Airbus A380-800 (A380-841)'], ['First flight', '27 April 2005'], ['Max take-off weight', '575,000 kg'], ['Wingspan / length', '79.75 m / 72.72 m'], ['Fuel capacity', '≈ 254,000 kg in 11 tanks'], ['Typical seating', '≈ 525 on two full decks']]],
        ['ENGINES', [['Model', '4 × Rolls-Royce Trent 970-84'], ['Layout', 'Three-shaft turbofan: N1 fan, N2 intermediate, N3 high-pressure core'], ['Rated take-off thrust', '70,000 lbf (311 kN) each, flat-rated to 30 °C'], ['Fan diameter', '2.95 m'], ['Reversers', 'Inboard engines 2 and 3 only'], ['Primary thrust gauge', 'THR % — 0 % at idle, 100 % at TOGA']]],
        ['LIMITS USED BY THE MODEL', [['EGT redline', '900 °C'], ['EGT start limit', '700 °C'], ['Idle (ISA, sea level)', 'N1 ≈ 20 %, N3 ≈ 62 %, EGT ≈ 390 °C, ≈ 560 kg/h'], ['Take-off (ISA)', 'N1 ≈ 93 %, EGT ≈ 815 °C, ≈ 8,300 kg/h'], ['Hydraulics', 'Two systems, GREEN and YELLOW, 5,000 psi'], ['Electrics', '4 × 150 kVA variable-frequency generators, 2 APU generators']]],
        ['THINGS TO TRY', 'Start with ground power off and only batteries: watch the voltage sag. Try an engine start without APU BLEED — the starter has no air. Set OAT to 45 °C and compare take-off EGT and thrust. Select reverse: only engines 2 and 3 respond.'],
      ],
    });
  };
  ACLIST.push({ id: 'a380', name: 'Airbus A380-800', sub: 'The double-deck superjumbo', cat: 'Airliner', maker: 'Airbus', shape: { n: 4 },
    specs: [['Engines', '4 × RR Trent 970'], ['Thrust', '4 × 70,000 lbf'], ['MTOW', '575 t'], ['Cockpit', 'Fly-by-wire, 5,000 psi hydraulics']] });

  /* ---------------------------------------------------------------- A350-900 */
  AC.a350 = () => {
    const E2 = [1, 2];
    const startSel = rot('engstart', 'ENG START', ['CRANK', 'NORM', 'IGN START'], 'NORM', 'Engine start selector. IGN START arms ignition and the automatic start for any engine whose MASTER is then set ON. Return to NORM after start.', { on: ['IGN START'] });
    const elecCtl = [
      pb('bat1', 'BAT 1', 'Battery 1 (lithium-ion). Switch on first in a cold aircraft.', { norm: 1, def: false }),
      pb('bat2', 'BAT 2', 'Battery 2.', { norm: 1, def: false }),
      pb('batem1', 'EMER BAT 1', 'Emergency battery 1: feeds the emergency network.', { norm: 1, def: false }),
      pb('batem2', 'EMER BAT 2', 'Emergency battery 2.', { norm: 1, def: false }),
      pb('ext1', 'EXT 1', 'External power 1. AVAIL when ground power is connected; push to use it.', { av: 'AVAIL', nf: 1 }),
      pb('ext2', 'EXT 2', 'External power 2.', { av: 'AVAIL', nf: 1 }),
      ...['1A', '1B', '2A', '2B'].map(x => pb('gen' + x, 'GEN ' + x, `Generator ${x}: one of two 100 kVA, 230 V variable-frequency generators on engine ${x[0]}. FAULT until that engine runs.`, { norm: 1 })),
      ...['1A', '1B', '2A', '2B'].map(x => pb('drive' + x, 'DRIVE ' + x, `Disconnects generator ${x} from the engine gearbox. Irreversible in flight.`, { guard: 1, latch: 1, onT: 'DISC', col: 'a', nf: 1, latchMsg: 'A disconnected drive can only be reconnected by maintenance on the ground.' })),
      pb('apugena', 'APU GEN', 'APU generator (150 kVA). Dark = on.', { norm: 1 }),
      pb('bustie', 'BUS TIE', 'AC bus tie. Dark = AUTO.', { norm: 1 }),
      pb('galley', 'GALLEY', 'Galley power.', { norm: 1 }),
      pb('commercial', 'COMMERCIAL', 'All commercial (cabin) electrical loads.', { norm: 1 }),
    ];
    const hydCtl = [
      pb('hyp1G', 'ENG 1 PMP GREEN', 'Engine 1 pump feeding the GREEN hydraulic system (5,000 psi). Dark = on.', { norm: 1 }),
      pb('hyp2G', 'ENG 2 PMP GREEN', 'Engine 2 pump feeding the GREEN system. Dark = on.', { norm: 1 }),
      pb('hyp1Y', 'ENG 1 PMP YELLOW', 'Engine 1 pump feeding the YELLOW system. Dark = on.', { norm: 1 }),
      pb('hyp2Y', 'ENG 2 PMP YELLOW', 'Engine 2 pump feeding the YELLOW system. Dark = on.', { norm: 1 }),
      pb('hyeG', 'GREEN ELEC PMP', 'Electric pump of the GREEN system for ground operations with engines stopped. Needs AC power.', {}),
      pb('hyeY', 'YELLOW ELEC PMP', 'Electric pump of the YELLOW system (cargo doors, ground maintenance).', {}),
    ];
    const fuelCtl = [
      pb('fpLm', 'L WING MAIN', 'Left wing tank main pump — feeds engine 1.', { norm: 1, def: false }),
      pb('fpLs', 'L WING STBY', 'Left wing tank standby pump.', { norm: 1, def: false }),
      pb('fpCl', 'CTR L', 'Centre tank left pump. Centre fuel is used first.', { norm: 1, def: false }),
      pb('fpCr', 'CTR R', 'Centre tank right pump.', { norm: 1, def: false }),
      pb('fpRm', 'R WING MAIN', 'Right wing tank main pump — feeds engine 2.', { norm: 1, def: false }),
      pb('fpRs', 'R WING STBY', 'Right wing tank standby pump.', { norm: 1, def: false }),
      pb('xfeed1', 'CROSSFEED', 'Crossfeed valve: lets either engine be fed from either wing, e.g. to correct a fuel imbalance.', { onT: 'OPEN', nf: 1 }),
      pb('jett', 'FUEL JETTISON ARM', 'Arms the fuel jettison system (dumps fuel to get below maximum landing weight). Not active on the ground.', { guard: 1, nf: 1, onT: 'ARMED', col: 'a' }),
    ];
    return airbus({
      id: 'a350', name: 'Airbus A350-900', sub: '2 × Rolls-Royce Trent XWB-84', n: 2, startOH: false, startSel, elecCtl, hydCtl, fuelCtl,
      rev: [true, true], revNote: 'both engines have reversers.',
      batIds: [['bat1', 'BAT 1'], ['bat2', 'BAT 2'], ['batem1', 'EMER BAT 1'], ['batem2', 'EMER BAT 2']], extId: 'ext1',
      pumpIds: ['fpLm', 'fpLs', 'fpCl', 'fpCr', 'fpRm', 'fpRs'], startOrder: [[1], [2]],
      elec: { bat: ['bat1', 'bat2', 'batem1', 'batem2'], ext: ['ext1', 'ext2'], apuGen: ['apugena'], gen: ['1A', '1B', '2A', '2B'].map(x => ({ id: 'gen' + x, name: 'GEN ' + x, eng: +x[0] - 1, drive: 'drive' + x })), vf: true, volts: '230 V' },
      apu: { t: 58, egtPk: 740, egtRun: 400, ff: 230, cool: 60, name: 'APU' },
      hyd: [
        { k: 'G', name: 'GREEN', psi: 5000, pumps: [{ id: 'hyp1G', kind: 'edp', eng: 0 }, { id: 'hyp2G', kind: 'edp', eng: 1 }, { id: 'hyeG', kind: 'elec' }] },
        { k: 'Y', name: 'YELLOW', psi: 5000, pumps: [{ id: 'hyp1Y', kind: 'edp', eng: 0 }, { id: 'hyp2Y', kind: 'edp', eng: 1 }, { id: 'hyeY', kind: 'elec' }] },
      ],
      fuel: { low: 4000, xfeed: ['xfeed1'], feed: ['L', 'R'], tanks: [
        { k: 'L', name: 'LEFT WING', cap: 23000, pumps: ['fpLm', 'fpLs'], q: 0.9 }, { k: 'C', name: 'CENTRE', cap: 64700, pumps: ['fpCl', 'fpCr'], q: 0.3, auto: 1 }, { k: 'R', name: 'RIGHT WING', cap: 23000, pumps: ['fpRm', 'fpRs'], q: 0.9 }] },
      spec: { name: 'Trent XWB-84', spools: 3, thrust: 84200, flatT: 30, startType: 'bleed', idle: { n1: 19, ni: 56, nc: 63, egt: 400, ff: 520 }, max: { n1: 93.5, ni: 97, nc: 96, egt: 825, ff: 9500 },
        egtRed: 900, startLim: 700, startEgt: 570, motor: 27, tauCrank: 9, fuelOnNc: 21, cutout: 50, accel: 1.5, oil: [25, 95] },
      facts: [
        ['AIRCRAFT', [['Type', 'Airbus A350-900 (A350-941)'], ['First flight', '14 June 2013'], ['Max take-off weight', 'up to 283,000 kg'], ['Wingspan / length', '64.75 m / 66.8 m'], ['Fuel capacity', '≈ 110,500 kg (141,000 L)'], ['Structure', '53 % carbon-fibre composite']]],
        ['ENGINES', [['Model', '2 × Rolls-Royce Trent XWB-84'], ['Layout', 'Three-shaft turbofan, 3.0 m fan'], ['Rated take-off thrust', '84,200 lbf (374.5 kN) each'], ['Bypass ratio', '≈ 9.6 : 1'], ['Primary thrust gauge', 'THR %']]],
        ['LIMITS USED BY THE MODEL', [['EGT redline', '900 °C'], ['EGT start limit', '700 °C'], ['Idle (ISA, sea level)', 'N1 ≈ 19 %, N3 ≈ 63 %, EGT ≈ 400 °C, ≈ 520 kg/h'], ['Take-off (ISA)', 'EGT ≈ 825 °C, ≈ 9,500 kg/h'], ['Hydraulics', 'GREEN and YELLOW, 5,000 psi, two engine pumps each'], ['Electrics', '4 × 100 kVA 230 V variable-frequency generators']]],
        ['THINGS TO TRY', 'Each engine drives one pump in each hydraulic system, so one running engine pressurises both. Start only engine 1 and check the HYD page. Raise field elevation to 8,000 ft and see how much thrust is left.'],
      ],
    });
  };
  ACLIST.push({ id: 'a350', name: 'Airbus A350-900', sub: 'Carbon-fibre long-hauler', cat: 'Airliner', maker: 'Airbus', shape: { n: 2 },
    specs: [['Engines', '2 × RR Trent XWB-84'], ['Thrust', '2 × 84,200 lbf'], ['MTOW', '283 t'], ['Cockpit', 'Six large displays, 230 V electrics']] });
})();
