'use strict';
/* ============================================================
   F-16C Block 52 (F100-PW-229) and F/A-18C Hornet (F404-GE-402)
   Built from publicly available flight-manual style information.
   Weapons, sensors and classified systems are switch-only.
   ============================================================ */
(function () {
  const { pb, sw, rot, num, mom, ind, thr } = K;
  const st = (t, c, v, w, l) => ({ t, c, v, w, l });
  const g = (arr, t, c) => arr.push({ t, c });
  const gearLock = (S, V, v) => v === 'UP' ? 'The gear handle is locked down by the weight-on-wheels switch (you would need the DN LOCK REL button — and a very good reason).' : null;
  const fthr = (n, names, d) => thr('thr', n > 1 ? 'THROTTLES' : 'THROTTLE', n, d, { max: 2, names, det: [['IDLE', 0], ['80%', 0.5], ['MIL', 1], ['MAX AB', 2]], lab: v => v > 1.02 ? 'AB ' + Math.round((v - 1) * 100) + '%' : v >= 0.99 ? 'MIL' : Math.round(v * 100) + '%' });
  const onoff = (id, l, d, def = 'OFF') => sw(id, l, ['ON', 'OFF'], def, d);

  /* ---------------------------------------------------------------- F-16C */
  AC.f16 = () => {
    const LC = [], LA = [], IP = [], RC = [];
    g(LC, 'ELEC', [
      sw('mainpwr', 'MAIN PWR', ['MAIN PWR', 'BATT', 'OFF'], 'OFF', 'Main power switch. BATT connects the aircraft battery; MAIN PWR also lets the main and standby generators come online once the engine is turning.', { on: ['MAIN PWR', 'BATT'] }),
      ind('l_flcsrly', 'FLCS RLY', 'Flight control system relay light: the FLCS is not yet being powered by the battery buses. On in BATT before start.'),
      ind('l_maingen', 'MAIN GEN', 'Main generator (60 kVA) is not online. Goes out at about 60 % RPM during start.'),
      ind('l_stbygen', 'STBY GEN', 'Standby generator (10 kVA) is not online. Goes out a little before the main generator.'),
      ind('l_epugen', 'EPU GEN', 'EPU generator commanded but not producing power.'),
      mom('cautreset', 'CAUTION RESET', 'Resets the electrical system caution and tries to bring tripped generators back.', { cap: 'RESET', ev: 'mc' }),
    ]);
    g(LC, 'EPU', [
      sw('epu', 'EPU', ['ON', 'NORM', 'OFF'], 'NORM', 'Emergency power unit. NORM lets it start automatically if both generators or both hydraulic systems fail in flight. ON runs it immediately — on bleed air if available, otherwise on toxic hydrazine.', { guard: 1, on: ['ON'] }),
      ind('l_epurun', 'EPU RUN', 'EPU is running and within speed limits.'),
      ind('l_hydrazn', 'HYDRAZN', 'EPU is consuming hydrazine.'),
    ]);
    g(LC, 'FUEL', [
      sw('fuelmaster', 'FUEL MASTER', ['MASTER', 'OFF'], 'MASTER', 'Main fuel shutoff valve. Guarded and wired in MASTER; OFF starves the engine.', { guard: 1 }),
      sw('tankinert', 'TANK INERTING', ['TANK INERTING', 'OFF'], 'OFF', 'Reduces internal tank pressure and fills the tanks with Halon before combat.', { on: ['TANK INERTING'] }),
      rot('engfeed', 'ENG FEED', ['OFF', 'NORM', 'AFT', 'FWD'], 'NORM', 'Selects which reservoir feeds the engine and runs the boost pumps. NORM keeps the centre of gravity balanced automatically.'),
      sw('airrefuel', 'AIR REFUEL', ['OPEN', 'CLOSE'], 'CLOSE', 'Opens the air-refuelling receptacle door on the spine (and softens the flight-control gains).'),
    ]);
    g(LC, 'ENG & JET START', [
      sw('jfs', 'JFS', ['START 1', 'OFF', 'START 2'], 'OFF', 'Jet fuel starter — a small gas turbine that spins the engine. START 2 uses both hydraulic accumulators (normal); START 1 uses one. It shuts itself off at about 55 % RPM.', { on: ['START 1', 'START 2'] }),
      ind('l_jfsrun', 'JFS RUN', 'JFS is up to speed and driving the engine through the accessory gearbox.'),
      sw('engcont', 'ENG CONT', ['PRI', 'SEC'], 'PRI', 'Engine control. PRI is the digital electronic control; SEC is the hydromechanical backup (no afterburner).', { guard: 1, on: ['SEC'] }),
      sw('abreset', 'AB RESET', ['AB RESET', 'NORM', 'ENG DATA'], 'NORM', 'Resets afterburner faults / records engine data.', { spring: ['AB RESET', 'NORM'], on: [] }),
      sw('maxpower', 'MAX POWER', ['MAX POWER', 'OFF'], 'OFF', 'Not functional on this engine.', { on: [] }),
    ]);
    g(LC, 'FLT CONTROL', [
      sw('flcsbit', 'FLCS BIT', ['BIT', 'OFF'], 'OFF', 'Runs the flight control system built-in test: about 45 seconds of the computer wiggling every control surface. Needs the engine running (hydraulics) and weight on wheels.', { on: ['BIT'] }),
      ind('l_bitrun', 'RUN', 'FLCS BIT in progress.'), ind('l_bitfail', 'FAIL', 'FLCS BIT failed.'),
      sw('digbackup', 'DIGITAL BACKUP', ['BACKUP', 'OFF'], 'OFF', 'Forces the digital backup flight-control software.', { on: ['BACKUP'] }),
      sw('altflaps', 'ALT FLAPS', ['EXTEND', 'NORM'], 'NORM', 'Lowers the trailing-edge flaperons regardless of gear position.', { on: ['EXTEND'] }),
      sw('leflaps', 'LE FLAPS', ['AUTO', 'LOCK'], 'AUTO', 'Leading-edge flaps: scheduled automatically, or locked in position.', { on: ['LOCK'] }),
      sw('mantf', 'MANUAL TF FLYUP', ['ENABLE', 'DISABLE'], 'DISABLE', 'Enables an automatic fly-up in manual terrain following.', { on: ['ENABLE'] }),
      mom('flcsreset', 'FLCS RESET', 'Resets flight control system failures and the FLCS warning light.', { cap: 'RESET' }),
    ]);
    g(LC, 'TEST', [
      mom('firetest', 'FIRE & OHEAT DETECT', 'Tests the engine fire and overheat detection loops: ENG FIRE and OVERHEAT lights come on.', { cap: 'TEST', ev: 'fireTest' }),
      mom('oxyqty', 'OXY QTY', 'Tests the oxygen quantity indication and low-quantity caution.', { cap: 'TEST' }),
      mom('mallts', 'MAL & IND LTS', 'Lights every warning, caution and indicator light and plays the voice messages.', { cap: 'TEST', ev: 'lampTest' }),
      sw('probeheat', 'PROBE HEAT', ['PROBE HEAT', 'OFF', 'TEST'], 'OFF', 'Heats the pitot, AOA and total temperature probes on the ground (automatic in flight).', { on: ['PROBE HEAT'] }),
      mom('epugentest', 'EPU/GEN', 'Tests the EPU generator and its permanent-magnet generator (done at 80 % RPM).', { cap: 'TEST' }),
      mom('flcspwr', 'FLCS PWR TEST', 'Checks that every FLCS power source (battery, PMG, EPU) can feed the flight-control computers.', { cap: 'TEST' }),
    ]);
    g(LC, 'MANUAL TRIM', [
      num('trimroll', 'ROLL TRIM', [-10, 10, 1], 0, 'Manual roll trim wheel.', { mech: 1 }), num('trimpitch', 'PITCH TRIM', [-10, 10, 1], 0, 'Manual pitch trim wheel.', { mech: 1 }), num('trimyaw', 'YAW TRIM', [-10, 10, 1], 0, 'Yaw trim knob.', { mech: 1 }),
      sw('trimdisc', 'TRIM/AP DISC', ['NORM', 'DISC'], 'NORM', 'Disconnects stick trim and the autopilot (runaway trim).', { on: ['DISC'] }),
    ]);
    g(LC, 'UHF BACKUP / AUDIO / IFF', [
      rot('uhffunc', 'UHF FUNCTION', ['OFF', 'MAIN', 'BOTH', 'ADF'], 'OFF', 'Backup UHF radio function. BOTH also monitors guard (243.0 MHz).'),
      rot('uhfmode', 'UHF MODE', ['MNL', 'PRESET', 'GRD'], 'PRESET', 'Backup UHF tuning mode: manual frequency, preset channel or guard.'),
      num('uhffreq', 'UHF FREQ', [225, 399.975, 0.025], 305.0, 'Backup UHF manual frequency, MHz.', { dec: 3 }),
      num('comm1vol', 'COMM 1 VOL', [0, 10, 1], 5, 'UHF radio volume.', { mech: 1 }), num('comm2vol', 'COMM 2 VOL', [0, 10, 1], 5, 'VHF radio volume.', { mech: 1 }),
      rot('iffmaster', 'IFF MASTER', ['OFF', 'STBY', 'LOW', 'NORM', 'EMER'], 'OFF', 'IFF transponder master. EMER squawks the emergency code.'),
      sw('cni', 'C & I', ['BACKUP', 'UFC'], 'BACKUP', 'Whether radios/IFF/TACAN are controlled from the up-front controls (UFC) or these backup panels.', { on: ['UFC'] }),
    ]);
    g(LC, 'THROTTLE', [
      sw('thrcut', 'THROTTLE CUTOFF RELEASE', ['IDLE', 'OFF'], 'OFF', 'Represents lifting the throttle around the cutoff detent. OFF = fuel shut off; IDLE = fuel and ignition on. During a start, move to IDLE at 20 % RPM minimum — earlier risks a hot start.', { on: ['IDLE'] }),
      fthr(1, ['PW-229'], 'Throttle: IDLE to MIL (full dry power), then through the detent into afterburner up to MAX AB. Watch the nozzle open, fuel flow leap and FTIT rise.'),
      rot('spdbrk', 'SPEED BRAKE', ['CLOSE', 'OPEN'], 'CLOSE', 'Clamshell speed brakes either side of the nozzle (thumb switch on the throttle). Needs hydraulic system A.', { on: ['OPEN'] }),
    ]);

    g(LA, 'LANDING GEAR', [
      sw('gear', 'LG HANDLE', ['UP', 'DN'], 'DN', 'Landing gear handle. Locked down on the ground.', { lock: gearLock }),
      ind('l_gear', '▼ ▼ ▼', 'Three green lights: nose and both main gear down and locked.'),
      sw('hook', 'HOOK', ['UP', 'DN'], 'UP', 'Arresting hook for cable engagements on a runway.', { on: ['DN'] }),
      sw('antiskid', 'ANTI-SKID', ['PARKING BRAKE', 'ANTI-SKID', 'OFF'], 'PARKING BRAKE', 'Parking brake / anti-skid switch. PARKING BRAKE holds until the throttle goes about an inch past idle, then releases to ANTI-SKID.', { on: ['PARKING BRAKE'] }),
      sw('lt_land', 'LANDING / TAXI', ['LANDING', 'OFF', 'TAXI'], 'OFF', 'Landing or taxi light on the nose gear door.'),
      sw('storescfg', 'STORES CONFIG', ['CAT III', 'CAT I'], 'CAT I', 'Flight-control limiter category. CAT III limits AOA and roll rate for heavy air-to-ground loads.', { on: ['CAT III'] }),
      sw('gndjett', 'GND JETT ENABLE', ['ENABLE', 'OFF'], 'OFF', 'Allows stores jettison on the ground.', { on: ['ENABLE'] }),
      sw('brakes', 'BRAKES', ['CHAN 1', 'CHAN 2'], 'CHAN 1', 'Selects the brake electrical channel.', { on: [] }),
      mom('emerjett', 'EMER STORES JETTISON', 'Jettisons all jettisonable stores at once.', { cap: 'JETT', guard: 1, ev: 'note:Emergency jettison is inhibited on the ground unless GND JETT ENABLE is on — and this jet carries no stores.' }),
      mom('hornsil', 'HORN SILENCER', 'Silences the gear warning horn.', { cap: 'SIL' }),
      pb('altgear', 'ALT GEAR', 'Alternate gear extension using a pneumatic bottle.', { guard: 1, nf: 1, onT: 'PULL', lock: () => 'Gear is already down and locked.' }),
    ]);
    g(LA, 'CMDS / THREAT WARNING', [
      rot('cmdsmode', 'CMDS MODE', ['OFF', 'STBY', 'MAN', 'SEMI', 'AUTO', 'BYP'], 'OFF', 'Countermeasures dispenser mode: manual, semi-automatic or automatic chaff/flare programs.'),
      onoff('cmdsrwr', 'RWR', 'Lets the radar warning receiver trigger countermeasures.'), onoff('cmdsjmr', 'JMR', 'Jammer source for countermeasures.'), onoff('cmdsmws', 'MWS', 'Missile warning source.'),
      onoff('cmdsch', 'CH', 'Enables chaff dispensing.'), onoff('cmdsfl', 'FL', 'Enables flare dispensing.'),
      sw('cmdsjett', 'JETT', ['JETT', 'OFF'], 'OFF', 'Jettisons all flares.', { guard: 1, on: ['JETT'] }),
      pb('rwrpwr', 'RWR POWER', 'Radar warning receiver power.', { nf: 1, col: 'g' }),
    ]);

    g(IP, 'WARNING LIGHTS', [
      mom('mc', 'MASTER CAUTION', 'Master caution light. Push to reset it; the individual caution stays lit until the fault clears.', { cap: 'CAUTION', ev: 'mc' }),
      ind('l_engfire', 'ENG FIRE', 'Engine fire detected.'), ind('l_engine', 'ENGINE', 'Engine warning: RPM below 55 % or FTIT over-temperature.'),
      ind('l_hydoil', 'HYD/OIL PRESS', 'Hydraulic pressure low (below 1,000 psi) or oil pressure below 10 psi. Normal until about 25–70 % RPM during start.'),
      ind('l_canopy', 'CANOPY', 'Canopy not closed and locked.'), ind('l_sec', 'SEC', 'Engine is in secondary control (also on briefly below 20 % RPM during start).'),
      ind('l_elec', 'ELEC SYS', 'Electrical system caution.'), ind('l_seat', 'SEAT NOT ARMED', 'Ejection seat safety lever is up.'),
      mom('fack', 'F-ACK', 'Fault acknowledge: steps through pilot fault list messages.', { cap: 'F-ACK' }),
    ]);
    g(IP, 'MISC / ARMAMENT', [
      sw('masterarm', 'MASTER ARM', ['MASTER ARM', 'OFF', 'SIMULATE'], 'OFF', 'Arms weapon release circuits. SIMULATE lets you practise switchology with nothing live.', { on: ['MASTER ARM'] }),
      sw('laser', 'LASER', ['LASER ARM', 'OFF'], 'OFF', 'Arms the targeting pod laser.', { on: ['LASER ARM'] }),
      mom('altrel', 'ALT REL', 'Alternate weapon release button.', { cap: 'REL' }),
      sw('rf', 'RF', ['NORM', 'QUIET', 'SILENT'], 'NORM', 'Emission control: QUIET reduces, SILENT stops all radio-frequency transmissions.', { on: ['QUIET', 'SILENT'] }),
      pb('advmode', 'ADV MODE', 'Terrain-following advanced mode.', { nf: 1, onT: 'ACTIVE', col: 'g' }),
    ]);
    g(IP, 'AUTOPILOT', [
      sw('appitch', 'PITCH', ['ALT HOLD', 'A/P OFF', 'ATT HOLD'], 'A/P OFF', 'Autopilot pitch mode.', { on: ['ALT HOLD', 'ATT HOLD'], lock: (S, V, v) => v !== 'A/P OFF' ? 'The autopilot will not engage with weight on wheels — the switch drops back to OFF.' : null }),
      sw('aproll', 'ROLL', ['HDG SEL', 'ATT HOLD', 'STRG SEL'], 'ATT HOLD', 'Autopilot roll mode: heading select, attitude hold or steering select.', { on: [] }),
    ]);
    g(IP, 'FUEL QTY / INSTRUMENTS', [
      rot('fuelsel', 'FUEL QTY SEL', ['TEST', 'NORM', 'RSVR', 'INT WING', 'EXT WING', 'EXT CTR'], 'NORM', 'Selects which tanks the two fuel-gauge pointers show. NORM = aft/left and forward/right fuselage systems.', { on: [] }),
      sw('extfuel', 'EXT FUEL TRANS', ['NORM', 'WING FIRST'], 'NORM', 'External tank transfer order.', { on: [] }),
      rot('instrmode', 'INSTR MODE', ['TCN', 'ILS/TCN', 'NAV', 'ILS/NAV'], 'NAV', 'What the HSI and ADI steering needles follow.', { on: [] }),
      num('hsihdg', 'HSI HDG', [0, 359, 1], 0, 'HSI heading bug.', { pad: 3, wrap: 1, mech: 1 }), num('hsicrs', 'HSI CRS', [0, 359, 1], 0, 'HSI course.', { pad: 3, wrap: 1, mech: 1 }),
      num('baro', 'ALTIMETER', [28, 31, 0.01], 29.92, 'Altimeter setting, inches of mercury.', { dec: 2, mech: 1 }),
    ]);
    g(IP, 'ICP (UP-FRONT CONTROLS)', [
      ...[['COM1', 'UHF radio page'], ['COM2', 'VHF radio page'], ['IFF', 'IFF page'], ['LIST', 'list of data-entry pages'], ['A-A', 'air-to-air master mode'], ['A-G', 'air-to-ground master mode']].map(([l, d]) => mom('icp_' + l, l, `Integrated control panel: ${d}.`, { cap: l })),
      sw('drift', 'DRIFT C/O', ['DRIFT C/O', 'NORM', 'WARN RESET'], 'NORM', 'Drift cut-out centres the HUD flight-path marker; WARN RESET clears HUD warnings.', { on: [] }),
      num('hudsym', 'SYM', [0, 10, 1], 7, 'HUD symbology brightness.', { mech: 1 }),
    ]);

    g(RC, 'SNSR PWR', [
      onoff('lhdpt', 'LEFT HDPT', 'Powers the left chin hardpoint (navigation pod).'), onoff('rhdpt', 'RIGHT HDPT', 'Powers the right chin hardpoint (targeting pod).'),
      sw('fcr', 'FCR', ['FCR', 'OFF'], 'OFF', 'Fire control radar power. It runs a self-test of a couple of minutes after power-up.', { on: ['FCR'] }),
      rot('rdralt', 'RDR ALT', ['RDR ALT', 'STBY', 'OFF'], 'OFF', 'Radar altimeter. STBY warms it up on the ground.'),
    ]);
    g(RC, 'HUD', [
      sw('hudscale', 'SCALES', ['VV/VAH', 'VAH', 'OFF'], 'VAH', 'HUD velocity, altitude and heading scales.', { on: [] }), sw('hudfpm', 'FPM', ['ATT/FPM', 'FPM', 'OFF'], 'ATT/FPM', 'Flight-path marker and attitude ladder.', { on: [] }),
      sw('hudded', 'DED DATA', ['DED DATA', 'PFL', 'OFF'], 'OFF', 'Repeats the data-entry display or fault list in the HUD.', { on: [] }), sw('hudvel', 'VELOCITY', ['CAS', 'TAS', 'GND SPD'], 'CAS', 'HUD speed type.', { on: [] }),
      sw('hudalt', 'ALTITUDE', ['RADAR', 'BARO', 'AUTO'], 'BARO', 'HUD altitude source.', { on: [] }), sw('hudbrt', 'BRIGHTNESS', ['DAY', 'AUTO BRT', 'NIGHT'], 'DAY', 'HUD brightness range.', { on: [] }),
    ]);
    g(RC, 'AVIONICS POWER', [
      ...[['mmc', 'MMC', 'Modular mission computer — the brain of the avionics.'], ['ststa', 'ST STA', 'Stores stations: powers weapon interfaces.'], ['mfd', 'MFD', 'Both multifunction displays.'], ['ufc', 'UFC', 'Up-front controls and data-entry display.'], ['mapsw', 'MAP', 'Digital map (not fitted on most).'], ['gps', 'GPS', 'GPS receiver.'], ['dl', 'DL', 'Data link.']].map(([id, l, d]) => sw(id, l, [l, 'OFF'], 'OFF', d, { on: [l] })),
      rot('ins', 'INS', ['OFF', 'STOR HDG', 'NORM', 'NAV', 'CAL', 'INFLT ALIGN', 'ATT'], 'OFF', 'Inertial navigation system. NORM starts a full gyrocompass alignment (about 8 minutes, do not move). Then select NAV.', { on: ['STOR HDG', 'NORM', 'NAV'] }),
      rot('mids', 'MIDS LVT', ['ZERO', 'OFF', 'ON'], 'OFF', 'Link 16 terminal. ZERO erases the crypto keys.', { on: ['ON'] }),
    ]);
    g(RC, 'AIR COND / ANTI ICE', [
      num('cabtemp', 'TEMP', [15, 30, 1], 22, 'Cockpit temperature, °C.', { mech: 1 }),
      rot('airsource', 'AIR SOURCE', ['OFF', 'NORM', 'DUMP', 'RAM'], 'NORM', 'Environmental control air source. NORM pressurises and cools; DUMP dumps cabin pressure; RAM ventilates with outside air.'),
      sw('engai', 'ENGINE ANTI ICE', ['ON', 'AUTO', 'OFF'], 'AUTO', 'Engine inlet strut anti-ice. AUTO uses the ice detector.', { on: ['ON'] }),
      sw('antiff', 'IFF ANT SEL', ['UPPER', 'NORM', 'LOWER'], 'NORM', 'IFF antenna selection.', { on: [] }), sw('antuhf', 'UHF ANT SEL', ['UPPER', 'NORM', 'LOWER'], 'NORM', 'UHF antenna selection.', { on: [] }),
    ]);
    g(RC, 'OXYGEN', [
      sw('oxy', 'SUPPLY', ['PBG', 'ON', 'OFF'], 'OFF', 'Oxygen regulator supply. PBG adds pressure breathing for high G.', { on: ['PBG', 'ON'] }),
      sw('diluter', 'DILUTER', ['100%', 'NORM'], 'NORM', 'Pure oxygen or cabin-air mix.', { on: ['100%'] }),
      sw('emeroxy', 'EMERGENCY', ['EMERGENCY', 'NORMAL', 'TEST MASK'], 'NORMAL', 'Emergency positive pressure / mask leak test.', { on: ['EMERGENCY'] }),
    ]);
    g(RC, 'EXT LIGHTING', [
      rot('lt_master', 'MASTER', ['OFF', 'ALL', 'A-C', 'FORM', 'NORM'], 'OFF', 'Exterior lights master. NORM lets each switch below work; other positions are covert / night-vision combinations.'),
      rot('lt_anticoll', 'ANTI-COLLISION', ['OFF', '1', '2', '3', '4', 'A', 'B', 'C'], 'OFF', 'Strobe on the fin tip; positions select flash patterns.'),
      sw('lt_flash', 'POSITION', ['FLASH', 'STEADY'], 'STEADY', 'Position lights flashing or steady.', { on: [] }),
      sw('lt_wing', 'WING/TAIL', ['BRT', 'OFF', 'DIM'], 'OFF', 'Wingtip and tail position lights.'), sw('lt_fus', 'FUSELAGE', ['BRT', 'OFF', 'DIM'], 'OFF', 'Fuselage position lights.'),
      num('lt_form', 'FORM', [0, 10, 1], 0, 'Formation strip-light brightness.', { mech: 1 }), num('lt_aar', 'AERIAL REFUELING', [0, 10, 1], 0, 'Refuelling slipway light brightness.', { mech: 1 }),
    ]);
    g(RC, 'INTERIOR LIGHTING', [
      num('lt_cons', 'PRIMARY CONSOLES', [0, 10, 1], 0, 'Console panel lighting.', { mech: 1 }), num('lt_inst', 'PRIMARY INST PNL', [0, 10, 1], 0, 'Instrument panel lighting.', { mech: 1 }),
      num('lt_ded', 'DATA ENTRY DISPLAY', [0, 10, 1], 5, 'DED brightness.', { mech: 1 }), num('lt_flood', 'FLOOD CONSOLES', [0, 10, 1], 0, 'Console floodlights.', { mech: 1 }),
      sw('lt_mal', 'MAL & IND LTS', ['BRT', 'DIM'], 'BRT', 'Warning/indicator light brightness.', { on: [] }),
    ]);
    g(RC, 'CANOPY / SEAT / MISC', [
      sw('canopy', 'CANOPY', ['OPEN', 'CLOSE'], 'OPEN', 'Canopy switch (electrically driven, works on battery).', { on: ['OPEN'] }),
      sw('seat', 'EJECTION SAFETY LEVER', ['ARMED', 'SAFE'], 'SAFE', 'Arms the ACES II ejection seat. Armed just before taxi.', { on: ['ARMED'] }),
      sw('zeroize', 'ZEROIZE', ['OFP', 'OFF', 'DATA'], 'OFF', 'Erases classified data and crypto.', { guard: 1, on: [] }),
      sw('vms', 'VOICE MESSAGE', ['INHIBIT', 'NORM'], 'NORM', 'Silences “Bitching Betty” voice warnings.', { on: ['INHIBIT'] }),
    ]);

    const running = S => S.eng[0].lit && !S.eng[0].starting;
    const sys = {
      elec: { bat: ['mainpwr'], ext: [], apuGen: [], gen: [{ id: { id: 'mainpwr', on: ['MAIN PWR'] }, eng: 0, name: 'MAIN GEN' }] },
      apu: { master: 'jfs', startKind: 'auto', bleed: null, t: 9, egtPk: 620, egtRun: 540, ff: 180, name: 'JFS', availTxt: ' RUN' },
      bleed: null, packs: [], temp: 'cabtemp',
      hyd: ['A', 'B'].map(k => ({ k, name: 'SYS ' + k, psi: 3000, pumps: [{ id: { id: 'mainpwr', on: ['OFF', 'BATT', 'MAIN PWR'] }, kind: 'edp', eng: 0 }] })),
      fuel: { low: 800, xfeed: [], feed: ['INT'], tanks: [{ k: 'INT', name: 'INTERNAL', cap: 7162, pumps: [], q: 1 }] },
      eng: { n: 1, names: [''], thr: 'thr',
        spec: { name: 'F100-PW-229', fighter: true, spools: 2, thrust: 17800, abThrust: 29160, flatT: 25, startType: 'jfs', startWhy: 'JFS NOT RUNNING',
          idle: { n1: 30, nc: 70, egt: 520, ff: 1000 }, max: { n1: 100, nc: 93, egt: 900, ff: 13500 }, abFF: 56000, nozIdle: 0.95, nozMil: 0.08, nozAb: 0.9,
          egtRed: 1070, startLim: 800, startEgt: 660, hotK: 30, lightDelay: 2, motor: 24, tauCrank: 5, fuelOnNc: 20, cutout: 55, accel: 2.6, oil: [15, 62] },
        ctl: (i, V) => ({ starter: V.jfs !== 'OFF', fuel: V.thrcut === 'IDLE' && V.fuelmaster === 'MASTER' && V.engfeed !== 'OFF', ign: true, auto: false }),
        cut: (i, V) => { V.jfs = 'OFF'; } },
      fc: { spd: 'spdbrk', spdArm: 0, pbrk: 'antiskid' },
      irs: ['ins'], irsT: 480, irsName: 'INS', mc: 'mc', fireLamps: ['l_engfire'], lt: {},
      memo: [['masterarm', 'MASTER ARM ON', 'c'], ['laser', 'LASER ARMED', 'c'], ['epu', 'EPU RUN — HYDRAZINE', 'c'], ['hook', 'HOOK DOWN', 'c'], ['storescfg', 'STORES CONFIG CAT III', 'i'], ['airrefuel', 'AR DOOR OPEN', 'i'],
        ['probeheat', 'PROBE HEAT ON'], ['engcont', 'ENGINE IN SEC', 'c'], ['digbackup', 'DBU ON', 'c'], ['seat', 'SEAT ARMED']],
    };
    const av = [['mmc', 'MMC'], ['ststa', 'ST STA'], ['mfd', 'MFD'], ['ufc', 'UFC'], ['gps', 'GPS'], ['dl', 'DL']];
    const procs = [
      { name: 'Before start', steps: [
        st('MAIN PWR — BATT; check FLCS RLY light on', 'mainpwr', 'BATT', null),
        st('MAL & IND LTS — test', 'mallts'),
        st('MAIN PWR — MAIN PWR (MAIN GEN and STBY GEN lights come on)', 'mainpwr', 'MAIN PWR'),
        st('CANOPY — CLOSE', 'canopy', 'CLOSE'),
        st('Parking brake — check PARKING BRAKE', 'antiskid', 'PARKING BRAKE'),
        st('FIRE & OHEAT DETECT — test', 'firetest'),
      ] },
      { name: 'Engine start', steps: [
        st('JFS — START 2; JFS RUN light within 30 s, then RPM climbs', 'jfs', 'START 2', S => S.eng[0].nc >= 20 || running(S), true),
        st('At 20 % RPM: throttle — IDLE (lift over the cutoff). FTIT must stay under 800 °C', 'thrcut', 'IDLE', running),
        st('JFS switch — confirm OFF at 55 % (automatic)', 'jfs', 'OFF'),
      ] },
      { name: 'After start', steps: [
        st('PROBE HEAT — on', 'probeheat', 'PROBE HEAT'),
        st('FLCS BIT — run (45 s); watch the RUN light', 'flcsbit', 'BIT', S => S.bitDone, true),
        ...av.map(([id, l]) => st(`Avionics ${l} — on`, id, l)),
        st('INS — NORM (8 min alignment; Time ×10 helps)', 'ins', 'NORM', S => S.irs[0].st === 'nav'),
        st('INS — NAV', 'ins', 'NAV'),
        st('FCR — on', 'fcr', 'FCR'),
        st('RDR ALT — STBY', 'rdralt', 'STBY'),
        st('C & I — UFC', 'cni', 'UFC'),
        st('Oxygen SUPPLY — ON', 'oxy', 'ON'),
        st('Exterior lights MASTER — NORM', 'lt_master', 'NORM'),
        st('WING/TAIL lights — BRT', 'lt_wing', 'BRT'),
        st('ANTI-COLLISION — 1', 'lt_anticoll', '1'),
        st('Ejection seat — ARMED', 'seat', 'ARMED'),
      ] },
      { name: 'Engine run-up (the fun part)', steps: [
        st('Throttle — MIL: full dry thrust, nozzle closes right down', 'thr', 1, S => S.eng[0].p > 0.97),
        st('Throttle — MAX AB: nozzle opens, fuel flow passes 50,000 pph', 'thr', 2, S => S.eng[0].ab > 0.95),
        st('Throttle — IDLE', 'thr', 0, S => S.eng[0].p < 0.05),
      ] },
      { name: 'Shutdown', steps: [
        st('Throttle — IDLE', 'thr', 0),
        st('Ejection seat — SAFE', 'seat', 'SAFE'),
        st('INS — OFF', 'ins', 'OFF'),
        ...av.map(([id, l]) => st(`Avionics ${l} — OFF`, id, 'OFF')),
        st('FCR — OFF', 'fcr', 'OFF'),
        st('Throttle — OFF (cutoff)', 'thrcut', 'OFF', S => S.eng[0].nc < 15),
        st('CANOPY — OPEN', 'canopy', 'OPEN'),
        st('MAIN PWR — OFF', 'mainpwr', 'OFF'),
      ] },
    ];
    return {
      id: 'f16', name: 'F-16C Fighting Falcon', sub: 'Block 52 · Pratt & Whitney F100-PW-229', style: 'fighter', fam: 'fam-fighter', shape: { n: 1, fighter: true },
      areas: [{ name: 'LEFT CONSOLE', groups: LC }, { name: 'LEFT AUX CONSOLE', groups: LA }, { name: 'INSTRUMENT PANEL', groups: IP }, { name: 'RIGHT CONSOLE', groups: RC }],
      pages: ['ENG', 'ELEC', 'HYD', 'FUEL', 'APU', 'STS'], pageNames: { APU: 'JFS' }, engTitle: 'ENGINE INSTRUMENTS', egtName: 'FTIT', units: { fuel: 'LB', ff: 'PPH' },
      disp: { g: [{ k: 'nc', l: 'RPM', u: '%', max: 110, red: 100, dec: 0 }, { k: 'egt', l: 'FTIT', u: '°C', max: 1200, red: 1070, amb: 1000 }, { k: 'noz', mul: 100, l: 'NOZ POS', u: '%', max: 100 }, { k: 'oilP', l: 'OIL', u: 'PSI', max: 100 }],
        rows: [{ k: 'ff', l: 'FUEL FLOW', u: 'PPH' }, { k: 'hydA', l: 'HYD PRESS A', u: 'PSI' }, { k: 'hydB', l: 'HYD PRESS B', u: 'PSI' }, { k: 'thr', l: 'THRUST', u: 'LBF' }] },
      sys, procs, canopy: V => V.canopy === 'CLOSE',
      onSet(id, v, S) { if (id === 'flcsbit' && v === 'BIT') { if (S.hyd[0].psi > 2000) { S.bit = 45; S.bitFail = false; S.bitDone = false; } else { S.bitFail = true; S.bit = 0; Sim.note('FLCS BIT FAIL — it needs hydraulic pressure, so the engine must be running.'); } } if (id === 'flcsbit' && v === 'OFF') S.bit = 0; },
      tick(S, V, dt) {
        const e = S.eng[0], dc = S.elec.dc, main = V.mainpwr === 'MAIN PWR', run = e.lit && !e.starting;
        e.hydA = S.hyd[0].psi; e.hydB = S.hyd[1].psi;
        if (S.bit > 0) { S.bit -= dt; S.lamp.l_bitrun = 'g'; if (S.bit <= 0) { V.flcsbit = 'OFF'; S.bitDone = true; Sim.note('FLCS BIT complete — passed.'); } }
        if (S.bitFail && V.flcsbit === 'BIT') S.lamp.l_bitfail = 'r';
        if (dc && !run) S.lamp.l_flcsrly = 'a';
        if (main && !S.elec.ac) S.lamp.l_maingen = 'a';
        if (main && e.nc < 45) S.lamp.l_stbygen = 'a';
        if (S.apu.avail) S.lamp.l_jfsrun = 'g';
        if (V.epu === 'ON' && dc) { S.lamp.l_epurun = 'g'; if (!run) { S.lamp.l_hydrazn = 'a'; S.epuFuel = Math.max(0, (S.epuFuel ?? 100) - dt * 100 / 600); } }
        S.lamp.l_gear = 'g';
        if (main && e.nc < 55) S.lamp.l_engine = 'r';
        if (main && (e.oilP < 15 || S.hyd[0].psi < 1000)) S.lamp.l_hydoil = 'r';
        if (V.canopy === 'OPEN') S.lamp.l_canopy = 'r';
        if (main && (e.nc < 20 || V.engcont === 'SEC')) S.lamp.l_sec = 'a';
        if (main && !S.elec.ac) S.lamp.l_elec = 'a';
        if (V.seat === 'SAFE') S.lamp.l_seat = 'a';
        if (V.antiskid === 'PARKING BRAKE' && run && V.thr[0] > 0.12) { V.antiskid = 'ANTI-SKID'; Sim.note('Parking brake released automatically as the throttle advanced (wheel brakes are holding you).'); }
        const m = dc && V.lt_master !== 'OFF';
        S.lt.nav = m && V.lt_wing !== 'OFF'; S.lt.strobe = m && V.lt_anticoll !== 'OFF'; S.lt.land = dc && V.lt_land === 'LANDING'; S.lt.taxi = dc && V.lt_land === 'TAXI'; S.lt.wing = m && V.lt_fus !== 'OFF';
      },
      msgs(S, V, P) { const e = S.eng[0]; if (V.mainpwr === 'MAIN PWR') { if (e.nc < 55) P('i', 'ENGINE (RPM < 55 %)'); if (e.oilP < 15 || S.hyd[0].psi < 1000) P('i', 'HYD/OIL PRESS'); } if (V.canopy === 'OPEN') P('i', 'CANOPY OPEN'); if (e.ab > 0.05) P('g', `AFTERBURNER ${Math.round(e.ab * 100)} %`); },
      sts(S, V, tile) { return tile('EPU FUEL', (S.epuFuel ?? 100).toFixed(0), '% hydrazine', (S.epuFuel ?? 100) < 95 ? 'a' : '') + tile('CANOPY', V.canopy === 'CLOSE' ? 'CLOSED' : 'OPEN', '', 'w') + tile('FLCS BIT', S.bit > 0 ? `RUN ${Math.ceil(S.bit)} s` : S.bitDone ? 'PASSED' : 'NOT RUN', '', S.bitDone ? '' : 'w'); },
      facts: [
        ['AIRCRAFT', [['Type', 'General Dynamics / Lockheed Martin F-16C Block 52'], ['First flight', '2 February 1974 (YF-16)'], ['Max take-off weight', '≈ 19,200 kg (42,300 lb)'], ['Wingspan / length', '9.96 m / 15.06 m'], ['Internal fuel', '≈ 7,160 lb JP-8'], ['Flight controls', 'Quadruplex digital fly-by-wire, side-stick']]],
        ['ENGINE', [['Model', 'Pratt & Whitney F100-PW-229 afterburning turbofan'], ['Military (dry) thrust', '17,800 lbf (79 kN)'], ['Maximum afterburner', '29,160 lbf (129.7 kN)'], ['Starter', 'Jet fuel starter (JFS) — small turbine on the gearbox'], ['Nozzle', 'Variable convergent-divergent; open at idle, closed at MIL, open again in AB']]],
        ['FLIGHT-MANUAL NUMBERS THE MODEL FOLLOWS', [['Throttle to IDLE', 'at 20 % RPM minimum'], ['FTIT during start', '800 °C maximum'], ['JFS cutout', '≈ 55 % RPM'], ['Idle RPM', '62–80 %'], ['Idle FTIT', '650 °C or less'], ['Idle nozzle', '94 % or more open (gear down)'], ['Idle oil pressure', '15 psi minimum'], ['Hydraulic A and B', '2,850–3,250 psi'], ['Idle fuel flow', '700–1,700 pph']]],
        ['THINGS TO TRY', 'Move the throttle to IDLE at 10 % RPM instead of 20 % and watch FTIT overshoot 800 °C. Select MAX AB and note fuel flow: at that rate the internal fuel lasts under eight minutes. Run FLCS BIT with the engine off — it fails for lack of hydraulics.'],
      ],
    };
  };
  ACLIST.push({ id: 'f16', name: 'F-16C Fighting Falcon', sub: 'Block 52 “Viper”', cat: 'Fighter', maker: 'Lockheed Martin', shape: { n: 1, fighter: true },
    specs: [['Engine', '1 × P&W F100-PW-229'], ['Thrust', '17,800 lbf dry / 29,160 lbf AB'], ['MTOW', '19.2 t'], ['Cockpit', 'JFS start, EPU, FLCS BIT']] });

  /* ---------------------------------------------------------------- F/A-18C */
  AC.f18 = () => {
    const LC = [], IP = [], RC = [], LR = ['L', 'R'];
    g(LC, 'APU / ENGINE CRANK', [
      sw('apu', 'APU', ['ON', 'OFF'], 'OFF', 'Auxiliary power unit: a small turbine that supplies air to the engine starters. The green READY light comes on in about 15 seconds. It shuts itself down one minute after the second generator comes online.'),
      ind('l_apurdy', 'READY', 'APU is up to speed and can crank an engine.'),
      sw('crank', 'ENG CRANK', ['L', 'OFF', 'R'], 'OFF', 'Opens the air turbine starter valve for the left or right engine. Held magnetically, it releases to OFF by itself at about 60 % RPM. Start the right engine first — it powers the normal brakes.', { on: ['L', 'R'] }),
    ]);
    g(LC, 'FCS', [
      mom('fcsreset', 'FCS RESET', 'Resets the flight control computers after start; the FCS page should show no Xs.', { cap: 'RESET', ev: 'note:FCS reset — flight control computers report no failures.' }),
      sw('gain', 'GAIN', ['NORM', 'ORIDE'], 'NORM', 'Gain override: fixed flight-control gains if air data is unreliable.', { guard: 1, on: ['ORIDE'] }),
      mom('totrim', 'T/O TRIM', 'Drives the stabilators to 12° nose-up (field take-off trim) and centres roll and yaw trim.', { cap: 'T/O', ev: 'note:Take-off trim set: stabilators 12° nose up.' }),
      num('rudtrim', 'RUD TRIM', [-10, 10, 1], 0, 'Rudder trim knob.', { mech: 1 }),
    ]);
    g(LC, 'FUEL', [
      sw('probe', 'PROBE', ['EXTEND', 'RETRACT', 'EMERG EXTD'], 'RETRACT', 'In-flight refuelling probe. Extends from the right side of the nose (needs hydraulics).', { on: ['EXTEND', 'EMERG EXTD'] }),
      sw('extwing', 'EXT TANKS WING', ['ORIDE', 'NORM', 'STOP'], 'NORM', 'External wing tank transfer control.', { on: [] }), sw('extctr', 'EXT TANKS CTR', ['ORIDE', 'NORM', 'STOP'], 'NORM', 'External centreline tank transfer control.', { on: [] }),
      sw('dump', 'DUMP', ['ON', 'OFF'], 'OFF', 'Dumps fuel overboard through vents in the fins (about 600 lb per minute) down to the BINGO setting.', { lock: (S, V, v) => v === 'ON' ? 'Fuel dump is held OFF in this simulator while parked.' : null }),
      sw('intrwing', 'INTR WING', ['NORM', 'INHIBIT'], 'NORM', 'Inhibits fuel transfer into the internal wing tanks (battle damage).', { on: ['INHIBIT'] }),
    ]);
    g(LC, 'EXT LT', [
      sw('lt_extmaster', 'EXT LT MASTER (throttle)', ['ON', 'OFF'], 'ON', 'Exterior lights master switch on the outboard throttle — one flick to go dark.'),
      num('lt_pos', 'POSITION', [0, 10, 1], 0, 'Position (navigation) light brightness; 0 is off.', { mech: 1 }), num('lt_form', 'FORMATION', [0, 10, 1], 0, 'Formation strip-light brightness.', { mech: 1 }),
      sw('lt_strobe', 'STROBE', ['BRT', 'OFF', 'DIM'], 'OFF', 'Anti-collision strobes on the fins.'),
    ]);
    g(LC, 'COMM / OBOGS / GND PWR', [
      num('comm1vol', 'COMM 1 VOL', [0, 10, 1], 5, 'Radio 1 volume.', { mech: 1 }), num('comm2vol', 'COMM 2 VOL', [0, 10, 1], 5, 'Radio 2 volume.', { mech: 1 }),
      rot('iff', 'IFF MASTER', ['NORM', 'EMER'], 'NORM', 'IFF emergency squawk.', { on: ['EMER'] }), sw('crypto', 'CRYPTO', ['HOLD', 'NORM', 'ZERO'], 'NORM', 'Holds or erases crypto keys.', { on: [] }),
      sw('obogs', 'OBOGS', ['ON', 'OFF'], 'OFF', 'On-board oxygen generating system: makes breathing oxygen from engine bleed air.'), num('oxyflow', 'OXY FLOW', [0, 10, 1], 5, 'Oxygen flow knob.', { mech: 1 }),
      sw('gentie', 'GEN TIE', ['NORM', 'RESET'], 'NORM', 'Resets the generator bus tie after a fault.', { guard: 1, on: [] }),
      sw('extpwr', 'EXT PWR', ['RESET', 'NORM', 'OFF'], 'OFF', 'Connects ground power to the aircraft buses when a ground cart is plugged in.', { on: ['NORM'] }),
    ]);
    g(LC, 'THROTTLES', [
      ...LR.map(x => sw('thrcut' + x, `${x} THROTTLE OFF/IDLE`, ['IDLE', 'OFF'], 'OFF', `Represents lifting the ${x === 'L' ? 'left' : 'right'} throttle finger-lift from OFF to IDLE. During start, go to IDLE at 15 % RPM minimum.`, { on: ['IDLE'] })),
      fthr(2, LR, 'Twin throttles: IDLE to MIL, then into afterburner to MAX. Use “move levers together” or split them.'),
      rot('spdbrk', 'SPEED BRAKE', ['RETRACT', 'EXTEND'], 'RETRACT', 'Dorsal speed brake between the fins (switch on the throttle).', { on: ['EXTEND'] }),
    ]);

    g(IP, 'LEFT VERTICAL PANEL', [
      sw('gear', 'LDG GEAR', ['UP', 'DN'], 'DN', 'Landing gear handle. Locked down with weight on wheels.', { lock: gearLock }),
      sw('flap', 'FLAP', ['AUTO', 'HALF', 'FULL'], 'FULL', 'Flap switch. AUTO for flight; HALF for field take-off; FULL for landing and carrier launch. Needs hydraulics to move.', { on: ['HALF', 'FULL'] }),
      rot('seljett', 'SELECT JETT', ['L FUS MSL', 'SAFE', 'R FUS MSL', 'RACK/LCHR', 'STORES'], 'SAFE', 'Selective jettison of chosen stations.', { on: [] }),
      sw('launchbar', 'LAUNCH BAR', ['EXTEND', 'RETRACT'], 'RETRACT', 'Lowers the nose-gear launch bar to hook into a catapult shuttle.', { on: ['EXTEND'] }),
      sw('hook', 'HOOK', ['UP', 'DOWN'], 'UP', 'Arresting hook handle.', { on: ['DOWN'] }),
      sw('antiskid', 'ANTI SKID', ['ON', 'OFF'], 'ON', 'Anti-skid — off for carrier operations.'),
      sw('pbrk', 'EMERG / PARK BRAKE', ['SET', 'RELEASE'], 'SET', 'Parking brake handle (rotate and pull). Uses the brake accumulator.', { on: ['SET'] }),
      sw('lt_ldg', 'LDG / TAXI LIGHT', ['ON', 'OFF'], 'OFF', 'Landing/taxi light on the nose gear.'),
      mom('emerjett', 'EMERG JETT', 'Jettisons all stores from the wing and centreline pylons.', { cap: 'JETT', guard: 1, ev: 'note:Emergency jettison is inhibited with weight on wheels — and nothing is loaded.' }),
    ]);
    g(IP, 'MASTER ARM / FIRE', [
      sw('masterarm', 'MASTER ARM', ['ARM', 'SAFE'], 'SAFE', 'Arms weapons release.', { on: ['ARM'] }),
      mom('aa', 'A/A', 'Air-to-air master mode.', { cap: 'A/A' }), mom('ag', 'A/G', 'Air-to-ground master mode.', { cap: 'A/G' }),
      mom('mc', 'MASTER CAUTION', 'Master caution light — push to reset; pushing again restacks the cautions on the DDI.', { cap: 'CAUTION', ev: 'mc' }),
      pb('fire1', 'FIRE L', 'Left engine fire light / pushbutton. Pushing it shuts off fuel to that engine and arms the extinguisher.', { guard: 1, onT: 'PUSHED', col: 'r', nf: 1 }),
      pb('fire2', 'FIRE R', 'Right engine fire light / pushbutton.', { guard: 1, onT: 'PUSHED', col: 'r', nf: 1 }),
      pb('fireapu', 'APU FIRE', 'APU fire light / pushbutton: shuts down the APU.', { guard: 1, onT: 'PUSHED', col: 'r', nf: 1 }),
      mom('fireext', 'FIRE EXTGH', 'Discharges the single extinguisher bottle into whichever bay has its FIRE button pushed.', { cap: 'DISCH', need: ['fire1', 'fire2', 'fireapu'], needMsg: 'Push a FIRE light first — the bottle only goes where it is told.', needOk: 'Extinguisher discharged.' }),
      mom('firetest', 'FIRE TEST', 'Tests fire detection loops A and B: all three FIRE lights and the voice alert.', { cap: 'TEST', ev: 'fireTest' }),
    ]);
    g(IP, 'IFEI', [
      ...[['MODE', 'cycles the engine/fuel display formats'], ['QTY', 'steps through individual tank quantities'], ['ZONE', 'time-zone setting'], ['ET', 'elapsed-time stopwatch']].map(([l, d]) => mom('ifei_' + l, l, `Integrated fuel/engine indicator button: ${d}.`, { cap: l })),
      num('ifeibrt', 'IFEI BRT', [0, 10, 1], 7, 'IFEI brightness.', { mech: 1 }),
      num('bingo', 'BINGO', [0, 10000, 100], 3000, 'BINGO fuel bug, pounds: the “go home now” quantity.'),
    ]);
    g(IP, 'DISPLAYS / HUD', [
      rot('ddiL', 'LEFT DDI', ['OFF', 'NIGHT', 'DAY'], 'OFF', 'Left digital display indicator power and brightness range.'), rot('ddiR', 'RIGHT DDI', ['OFF', 'NIGHT', 'DAY'], 'OFF', 'Right digital display indicator.'),
      num('mpcd', 'MPCD BRT', [0, 10, 1], 0, 'Centre multipurpose colour display (moving map) brightness; 0 is off.', { mech: 1 }), num('hudbrt', 'HUD SYM BRT', [0, 10, 1], 0, 'Head-up display symbology brightness; 0 is off.', { mech: 1 }),
      rot('hudrej', 'HUD SYM REJ', ['NORM', 'REJ 1', 'REJ 2'], 'NORM', 'Declutters HUD symbology.', { on: [] }),
      sw('altsw', 'ALT', ['BARO', 'RDR'], 'BARO', 'HUD altitude source.', { on: [] }), sw('attsw', 'ATT', ['INS', 'AUTO', 'STBY'], 'AUTO', 'Attitude source for the displays.', { on: [] }),
      num('comm1ch', 'COMM 1 CH', [1, 20, 1], 1, 'Radio 1 preset channel.'), num('comm2ch', 'COMM 2 CH', [1, 20, 1], 1, 'Radio 2 preset channel.'),
      num('baro', 'STBY ALTIMETER', [28, 31, 0.01], 29.92, 'Standby altimeter setting, inHg.', { dec: 2, mech: 1 }),
    ]);
    g(IP, 'MISC', [
      sw('spin', 'SPIN RECOVERY', ['RCVY', 'NORM'], 'NORM', 'Forces spin-recovery flight control mode (full control authority).', { guard: 1, on: ['RCVY'] }),
      sw('ircool', 'IR COOL', ['ORIDE', 'NORM', 'OFF'], 'OFF', 'Coolant for Sidewinder seeker heads.', { on: ['ORIDE', 'NORM'] }),
      num('hmd', 'HMD BRT', [0, 10, 1], 0, 'Helmet-mounted display brightness.', { mech: 1 }),
      sw('dispenser', 'DISPENSER', ['BYPASS', 'ON', 'OFF'], 'OFF', 'Chaff/flare dispenser power.'), pb('rwr', 'RWR', 'Radar warning receiver power.', { nf: 1, col: 'g' }),
      sw('ecmjett', 'ECM JETT', ['JETT', 'NORM'], 'NORM', 'Jettisons countermeasures.', { guard: 1, on: ['JETT'] }),
    ]);

    g(RC, 'ELEC', [
      sw('batt', 'BATTERY', ['ON', 'OFF', 'ORIDE'], 'OFF', 'Battery switch. ON connects the utility and emergency batteries; ORIDE forces the emergency battery on.', { on: ['ON', 'ORIDE'] }),
      sw('genL', 'L GEN', ['NORM', 'OFF'], 'NORM', 'Left generator (40 kVA). Comes online at about 60 % RPM.', { on: ['NORM'] }),
      sw('genR', 'R GEN', ['NORM', 'OFF'], 'NORM', 'Right generator.', { on: ['NORM'] }),
    ]);
    g(RC, 'ECS', [
      rot('bleed', 'BLEED AIR', ['R OFF', 'NORM', 'L OFF', 'OFF'], 'NORM', 'Selects which engines supply bleed air to the environmental system. Cycled through 360° after start to test the leak detectors.'),
      sw('ecsmode', 'MODE', ['AUTO', 'MAN', 'OFF/RAM'], 'AUTO', 'Environmental control mode.'),
      num('cabtemp', 'CABIN TEMP', [15, 30, 1], 22, 'Cockpit temperature, °C.', { mech: 1 }), num('suittemp', 'SUIT TEMP', [0, 10, 1], 5, 'Vent-suit air temperature.', { mech: 1 }),
      sw('cabpress', 'CABIN PRESS', ['NORM', 'DUMP', 'RAM/DUMP'], 'NORM', 'Cabin pressurisation / dump.', { on: ['DUMP', 'RAM/DUMP'] }),
      sw('pitot', 'PITOT HEAT', ['ON', 'AUTO'], 'AUTO', 'Pitot and AOA probe heat. AUTO heats when airborne; ON forces it on deck.', { on: ['ON'] }),
      sw('engai', 'ENG ANTI ICE', ['ON', 'OFF', 'TEST'], 'OFF', 'Engine inlet anti-ice.', { on: ['ON'] }),
      sw('windshield', 'WINDSHIELD', ['ANTI ICE', 'OFF', 'RAIN'], 'OFF', 'Windshield anti-ice or rain removal air blast.'),
      num('defog', 'DEFOG', [0, 10, 1], 5, 'Canopy defog lever.', { mech: 1 }),
    ]);
    g(RC, 'INTR LT', [
      num('lt_cons', 'CONSOLES', [0, 10, 1], 0, 'Console lighting.', { mech: 1 }), num('lt_inst', 'INST PNL', [0, 10, 1], 0, 'Instrument panel lighting.', { mech: 1 }), num('lt_flood', 'FLOOD', [0, 10, 1], 0, 'Floodlights.', { mech: 1 }),
      num('lt_chart', 'CHART', [0, 10, 1], 0, 'Chart light.', { mech: 1 }), num('lt_warn', 'WARN/CAUTION', [0, 10, 1], 8, 'Warning/caution light brightness.', { mech: 1 }),
      mom('lttest', 'LT TEST', 'Lights every warning, caution and advisory light.', { cap: 'TEST', ev: 'lampTest' }),
      sw('ltmode', 'MODE', ['NVG', 'NITE', 'DAY'], 'DAY', 'Cockpit lighting mode.', { on: [] }),
    ]);
    g(RC, 'SNSR', [
      sw('flir', 'FLIR', ['ON', 'STBY', 'OFF'], 'OFF', 'Targeting FLIR pod power.'), sw('ltdr', 'LTD/R', ['ARM', 'SAFE'], 'SAFE', 'Laser target designator/ranger arming.', { on: ['ARM'] }), sw('lst', 'LST/NFLR', ['ON', 'OFF'], 'OFF', 'Laser spot tracker / nav FLIR.'),
      rot('radar', 'RADAR', ['OFF', 'STBY', 'OPR', 'EMERG'], 'OFF', 'APG-65/73 radar. It will not transmit with weight on wheels.'),
      rot('ins', 'INS', ['OFF', 'CV', 'GND', 'NAV', 'IFA', 'GYRO', 'GB', 'TEST'], 'OFF', 'Inertial navigation. GND = ground alignment (about 5 minutes); CV = carrier alignment via the ship\'s data link; then NAV or IFA (GPS-aided).', { on: ['CV', 'GND', 'NAV', 'IFA'] }),
    ]);
    g(RC, 'CANOPY / WING FOLD / MISC', [
      sw('canopy', 'CANOPY', ['OPEN', 'HOLD', 'CLOSE'], 'OPEN', 'Canopy switch.', { on: ['OPEN'] }),
      rot('wingfold', 'WING FOLD', ['FOLD', 'HOLD', 'SPREAD'], 'SPREAD', 'Folds the outer wing panels for carrier deck parking. Electrically driven: needs AC power. A WING UNLK caution shows until spread and locked.', { on: ['FOLD'] }),
      sw('hookbypass', 'HOOK BYPASS', ['FIELD', 'CARRIER'], 'FIELD', 'CARRIER flashes the approach lights if the hook is up in the landing pattern.', { on: [] }),
      sw('avcool', 'AV COOL', ['NORM', 'EMERG'], 'NORM', 'Emergency ram-air scoop for avionics cooling.', { on: ['EMERG'] }),
      sw('seat', 'SEAT SAFE/ARMED', ['ARMED', 'SAFE'], 'SAFE', 'Arms the SJU-17 ejection seat.', { on: ['ARMED'] }),
      mom('fcsbit', 'FCS BIT', 'Flight controls built-in test (with the FCS BIT consent switch held).', { cap: 'BIT', ev: 'note:FCS initiated BIT needs both engines running and takes about a minute — surfaces will cycle.' }),
    ]);

    const running = i => S => S.eng[i].lit && !S.eng[i].starting;
    const sys = {
      elec: { bat: ['batt'], ext: ['extpwr'], apuGen: [], gen: [{ id: 'genL', eng: 0, name: 'L GEN' }, { id: 'genR', eng: 1, name: 'R GEN' }] },
      apu: { master: 'apu', startKind: 'auto', bleed: null, t: 14, egtPk: 640, egtRun: 520, ff: 150, name: 'APU', availTxt: ' READY' },
      bleed: null, packs: [], temp: 'cabtemp',
      hyd: [0, 1].map(i => ({ k: 'H' + (i + 1), name: 'HYD ' + (i + 1), psi: 3000, pumps: [{ id: { id: 'batt', on: ['ON', 'OFF', 'ORIDE'] }, kind: 'edp', eng: i }] })),
      fuel: { low: 1500, xfeed: [], feed: ['INT', 'INT'], tanks: [{ k: 'INT', name: 'INTERNAL', cap: 10860, pumps: [], q: 1 }] },
      eng: { n: 2, names: LR, thr: 'thr', fire: ['fire1', 'fire2'],
        spec: { name: 'F404-GE-402', fighter: true, spools: 2, thrust: 11000, abThrust: 17750, flatT: 25, startType: 'apu', xStart: true, startWhy: 'APU NOT READY',
          idle: { n1: 30, nc: 66, egt: 360, ff: 620 }, max: { n1: 100, nc: 100, egt: 850, ff: 8900 }, abFF: 30500, nozIdle: 0.78, nozMil: 0.06, nozAb: 0.8,
          egtRed: 880, startLim: 815, startEgt: 600, hotK: 40, lightDelay: 2, motor: 27, tauCrank: 5, fuelOnNc: 15, cutout: 60, accel: 2.8, oil: [45, 135] },
        ctl: (i, V) => ({ starter: V.crank === LR[i], fuel: V['thrcut' + LR[i]] === 'IDLE', ign: true, auto: false }),
        cut: (i, V) => { V.crank = 'OFF'; } },
      fc: { flaps: 'flap', map: { AUTO: 0, HALF: 0.6, FULL: 1 }, to: [], spd: 'spdbrk', spdArm: 0, pbrk: 'pbrk' },
      irs: ['ins'], irsT: 300, irsName: 'INS', mc: 'mc', fireLamps: ['fireapu'], lt: {},
      memo: [['masterarm', 'MASTER ARM', 'c'], ['hook', 'HOOK DOWN', 'i'], ['launchbar', 'LAUNCH BAR EXTENDED', 'i'], ['probe', 'PROBE UNLK', 'i'], ['spin', 'SPIN MODE', 'c'], ['gain', 'FCS GAIN ORIDE', 'c'], ['ltdr', 'LASER ARMED', 'c'],
        ['seat', 'SEAT ARMED'], ['obogs', 'OBOGS ON'], ['pitot', 'PITOT HEAT ON'], ['engai', 'ENG ANTI-ICE ON']],
    };
    const procs = [
      { name: 'Pre-start', steps: [
        st('BATTERY — ON', 'batt', 'ON'),
        st('FIRE TEST — all three FIRE lights', 'firetest'),
        st('LT TEST', 'lttest'),
        st('Parking brake — SET', 'pbrk', 'SET'),
        st('APU — ON; wait for the green READY light (≈ 15 s)', 'apu', 'ON', S => S.apu.avail),
      ] },
      { name: 'Engine start (right first)', steps: [
        st('ENG CRANK — R; RPM rises', 'crank', 'R', S => S.eng[1].nc >= 16 || S.eng[1].lit, true),
        st('Right throttle — IDLE at 15 % RPM or more; EGT must stay below 815 °C', 'thrcutR', 'IDLE', running(1)),
        st('ENG CRANK — L (the switch released to OFF by itself at 60 %)', 'crank', 'L', S => S.eng[0].nc >= 16 || S.eng[0].lit, true),
        st('Left throttle — IDLE', 'thrcutL', 'IDLE', running(0)),
        st('BLEED AIR knob — cycle and return to NORM', 'bleed', 'NORM'),
      ] },
      { name: 'After start', steps: [
        st('CANOPY — CLOSE', 'canopy', 'CLOSE'),
        st('Left DDI — DAY', 'ddiL', 'DAY'), st('Right DDI — DAY', 'ddiR', 'DAY'),
        st('FCS RESET', 'fcsreset'),
        st('FLAP — HALF for a field take-off', 'flap', 'HALF', S => Math.abs(S.flap - 0.6) < 0.03),
        st('T/O TRIM — push', 'totrim'),
        st('INS — GND (≈ 5 min alignment; Time ×10 helps)', 'ins', 'GND', S => S.irs[0].st === 'nav'),
        st('INS — NAV', 'ins', 'NAV'),
        st('RADAR — OPR', 'radar', 'OPR'),
        st('OBOGS — ON', 'obogs', 'ON'),
        st('STROBE — BRT', 'lt_strobe', 'BRT'),
        st('Ejection seat — ARMED', 'seat', 'ARMED'),
      ] },
      { name: 'Engine run-up', steps: [
        st('Throttles — MIL', 'thr', 1, S => S.eng.every(e => e.p > 0.97)),
        st('Throttles — MAX afterburner', 'thr', 2, S => S.eng.every(e => e.ab > 0.95)),
        st('Throttles — IDLE', 'thr', 0, S => S.eng.every(e => e.p < 0.05)),
      ] },
      { name: 'Shutdown', steps: [
        st('Throttles — IDLE', 'thr', 0),
        st('Ejection seat — SAFE', 'seat', 'SAFE'),
        st('INS — OFF', 'ins', 'OFF'), st('RADAR — OFF', 'radar', 'OFF'),
        st('FLAP — FULL', 'flap', 'FULL'),
        st('CANOPY — OPEN', 'canopy', 'OPEN'),
        st('Left throttle — OFF', 'thrcutL', 'OFF'),
        st('Right throttle — OFF', 'thrcutR', 'OFF', S => S.eng.every(e => e.nc < 15)),
        st('BATTERY — OFF', 'batt', 'OFF'),
      ] },
    ];
    return {
      id: 'f18', name: 'F/A-18C Hornet', sub: 'Lot 20 · 2 × General Electric F404-GE-402', style: 'fighter', fam: 'fam-fighter', shape: { n: 2, fighter: true },
      areas: [{ name: 'LEFT CONSOLE', groups: LC }, { name: 'INSTRUMENT PANEL', groups: IP }, { name: 'RIGHT CONSOLE', groups: RC }],
      pages: ['ENG', 'ELEC', 'HYD', 'FUEL', 'APU', 'FCTL', 'STS'], engTitle: 'IFEI — INTEGRATED FUEL / ENGINE INDICATOR', units: { fuel: 'LB', ff: 'PPH' },
      disp: { g: [{ k: 'nc', l: 'RPM', u: '%', max: 110, red: 102, dec: 0 }, { k: 'egt', l: 'TEMP', u: '°C', max: 1000, red: 880, amb: 860 }],
        rows: [{ k: 'ff', l: 'FF', u: 'PPH' }, { k: 'noz', mul: 100, l: 'NOZ', u: '%' }, { k: 'oilP', l: 'OIL', u: 'PSI' }] },
      sys, procs, canopy: V => V.canopy === 'CLOSE',
      init(S) { S.flap = 1; S.wing = 0; },
      tick(S, V, dt) {
        const dc = S.elec.dc, both = S.eng.every(e => e.lit && !e.starting) && S.elec.src.filter(x => x === 'GEN').length === 2;
        if (S.apu.avail) S.lamp.l_apurdy = 'g';
        if (both && S.apu.st === 'run') { S.apuT = (S.apuT || 0) + dt; if (S.apuT > 60) { V.apu = 'OFF'; S.apuT = 0; Sim.note('APU shut down automatically — one minute after the second generator came online.'); } } else S.apuT = 0;
        if (V.fireapu && S.apu.st !== 'off' && S.apu.st !== 'stop') { V.apu = 'OFF'; }
        const wt = V.wingfold === 'FOLD' ? 1 : V.wingfold === 'SPREAD' ? 0 : S.wing;
        if (S.elec.ac) S.wing += clamp(wt - S.wing, -dt / 12, dt / 12);
        const m = dc && V.lt_extmaster === 'ON';
        S.lt.nav = m && V.lt_pos > 0; S.lt.strobe = m && V.lt_strobe !== 'OFF'; S.lt.land = dc && V.lt_ldg === 'ON'; S.lt.wing = m && V.lt_form > 0;
      },
      msgs(S, V, P) { if (S.wing > 0.01) P('c', 'WING UNLK'); if (V.canopy !== 'CLOSE') P('i', 'CANOPY'); S.eng.forEach((e, i) => { if (e.ab > 0.05) P('g', `${LR[i]} AFTERBURNER ${Math.round(e.ab * 100)} %`); }); if (S.fob < V.bingo) P('c', 'BINGO'); },
      sts(S, V, tile) { return tile('WINGS', S.wing < 0.01 ? 'SPREAD & LOCKED' : S.wing > 0.99 ? 'FOLDED' : 'MOVING', '', S.wing < 0.01 ? '' : 'a', 1 - S.wing) + tile('CANOPY', V.canopy === 'CLOSE' ? 'CLOSED' : 'OPEN', '', 'w') + tile('BINGO', V.bingo, 'LB', 'c'); },
      facts: [
        ['AIRCRAFT', [['Type', 'McDonnell Douglas (Boeing) F/A-18C Hornet, Lot 20'], ['First flight', '18 November 1978 (F/A-18A); C model 1987'], ['Max take-off weight', '≈ 23,500 kg (51,900 lb)'], ['Wingspan / length', '12.3 m (8.4 m folded) / 17.1 m'], ['Internal fuel', '≈ 10,860 lb JP-5'], ['Role', 'Carrier-based strike fighter']]],
        ['ENGINES', [['Model', '2 × General Electric F404-GE-402 afterburning turbofan'], ['Military (dry) thrust', '≈ 11,000 lbf (49 kN) each'], ['Maximum afterburner', '17,750 lbf (79 kN) each'], ['Starter', 'Air turbine starters fed by the APU (or by the other engine)'], ['Engine display', 'IFEI: RPM (N2), TEMP (EGT), FF, NOZ, OIL']]],
        ['NATOPS-STYLE NUMBERS THE MODEL FOLLOWS', [['Throttle to IDLE', '15 % RPM minimum'], ['EGT during start', '815 °C maximum'], ['Ground idle RPM', '61–72 %'], ['Ground idle EGT', '190–590 °C'], ['Ground idle fuel flow', '420–900 pph'], ['Ground idle nozzle', '73–84 % open'], ['Ground idle oil pressure', '45–110 psi'], ['Hydraulics', 'HYD 1 (left engine) and HYD 2 (right engine), 3,000 psi']]],
        ['THINGS TO TRY', 'Leave the APU on after both generators are online and time its automatic shutdown. Fold the wings and look for WING UNLK. Split the throttles — one at MIL, one in afterburner — and compare nozzle positions.'],
      ],
    };
  };
  ACLIST.push({ id: 'f18', name: 'F/A-18C Hornet', sub: 'Carrier strike fighter', cat: 'Fighter', maker: 'McDonnell Douglas', shape: { n: 2, fighter: true },
    specs: [['Engines', '2 × GE F404-GE-402'], ['Thrust', '2 × 11,000 lbf dry / 17,750 lbf AB'], ['MTOW', '23.5 t'], ['Cockpit', 'APU start, IFEI, wing fold']] });
})();
