'use strict';
/* ============================================================
   BOEING 747-400 and 787-9
   Boeing switch lights: upper bar = switch position (ON),
   lower amber legend = system status (OFF / PRESS / VALVE ...).
   ============================================================ */
(function () {
  const { pb, sw, rot, num, mom, thr } = K;
  const st = (t, c, v, w, l) => ({ t, c, v, w, l });
  const running = i => S => S.eng[i].lit && !S.eng[i].starting;
  const g = (arr, t, c) => arr.push({ t, c });
  const gearLock = (S, V, v) => v === 'UP' ? 'Gear lever lock is engaged — the aircraft is on the ground. (The override button exists, but retracting the gear here would be a very bad day.)' : null;
  const apLock = (S, V, v) => v ? 'The autopilot will not engage on the ground.' : null;

  /* ---- glareshield + parts of the aisle stand shared by both types ---- */
  function common(o) {
    const GS = [], PD = [];
    g(GS, 'WARNINGS', [
      mom('mw', 'MASTER WARNING', 'Red WARNING light and siren/bell for conditions needing immediate action. Push to silence and reset.', { cap: 'WARNING', ev: 'mw', testCol: 'r' }),
      mom('mc', 'MASTER CAUTION', 'Amber CAUTION light and beeper. Push to reset.', { cap: 'CAUTION', ev: 'mc' }),
    ]);
    g(GS, 'EFIS CONTROL PANEL', [
      num('mins', 'MINS', [0, 2000, 10], 200, 'Decision height / minimum descent altitude bug.'),
      sw('minsref', 'MINS REF', ['RADIO', 'BARO'], 'BARO', 'Reference for the minimums bug: radio altitude or barometric altitude.'),
      num('baro', 'BARO', [28, 31, 0.01], 29.92, 'Altimeter setting.', { dec: 2 }),
      sw('barounit', 'BARO UNIT', ['IN', 'HPA'], 'IN', 'Altimeter setting unit: inches of mercury or hectopascals.'),
      pb('barostd', 'STD', 'Standard altimeter setting, 29.92 in / 1013 hPa.', { onT: 'STD' }),
      pb('fpv', 'FPV', 'Flight path vector symbol on the primary flight display.', {}),
      pb('mtrs', 'MTRS', 'Adds altitude in metres to the display.', {}),
      rot('ndmode', 'ND MODE', ['APP', 'VOR', 'MAP', 'PLN'], 'MAP', 'Navigation display mode.'),
      rot('ndrange', 'ND RANGE', ['10', '20', '40', '80', '160', '320', '640'], '20', 'Navigation display range, nautical miles.'),
      ...[['wxr', 'WXR', 'weather radar'], ['sta', 'STA', 'navaids'], ['wpt', 'WPT', 'waypoints'], ['arpt', 'ARPT', 'airports'], ['data', 'DATA', 'route altitude/time data'], ['pos', 'POS', 'position sources'], ['terr', 'TERR', 'terrain']]
        .map(([id, l, d]) => pb('nd_' + id, l, `Navigation display overlay: ${d}.`, {})),
    ]);
    g(GS, 'MODE CONTROL PANEL', [
      ...o.atArm,
      sw('fdL', 'F/D L', ['ON', 'OFF'], 'OFF', "Captain's flight director."),
      sw('fdR', 'F/D R', ['ON', 'OFF'], 'OFF', "First officer's flight director."),
      pb('mcpthr', o.b787 ? 'CLB CON' : 'THR', o.b787 ? 'Selects climb / continuous thrust limit.' : 'Engages the autothrottle in thrust-reference mode.', {}),
      pb('mcpspd', o.b787 ? 'A/T' : 'SPD', o.b787 ? 'Engages the autothrottle.' : 'Autothrottle holds the speed in the IAS/MACH window.', {}),
      num('ias', 'IAS / MACH', [100, 399, 1], 200, 'Selected airspeed, knots.', { pad: 3 }),
      mom('iassel', 'SEL', 'Switches the window between IAS and Mach.', { cap: 'IAS MACH' }),
      pb('lnav', 'LNAV', 'Arms lateral navigation: follow the FMC route.', {}),
      pb('vnav', 'VNAV', 'Arms vertical navigation: follow the FMC vertical profile.', {}),
      pb('flch', 'FLCH', 'Flight level change: climb or descend at the selected speed to the selected altitude.', {}),
      num('hdg', o.b787 ? 'HDG / TRK' : 'HDG', [0, 359, 1], 0, 'Selected heading, degrees.', { pad: 3, wrap: 1 }),
      rot('bank', 'BANK LIMIT', ['AUTO', '5', '10', '15', '20', '25'], 'AUTO', 'Maximum bank angle in heading-select mode.'),
      pb('hdghold', 'HDG HOLD', 'Holds the present heading.', {}),
      num('vs', o.b787 ? 'V/S / FPA' : 'VERT SPD', [-8000, 6000, 100], 0, 'Selected vertical speed, feet per minute.'),
      pb('vspb', 'V/S', 'Engages vertical-speed mode.', {}),
      num('alt', 'ALTITUDE', [0, 50000, 100], 10000, 'Selected altitude, feet.', { pad: 5 }),
      pb('althold', 'ALT HOLD', 'Holds the present altitude.', {}),
      pb('loc', o.b787 ? 'LOC / FAC' : 'LOC', 'Arms localizer capture.', {}),
      pb('app', 'APP', 'Arms localizer and glideslope capture for an ILS approach.', {}),
      ...o.apCmd,
      sw('apdis', 'A/P DISENGAGE', ['NORM', 'DISENGAGE'], 'NORM', 'Autopilot disengage bar: pulling it down disconnects all autopilots and prevents engagement.'),
    ]);

    g(PD, 'THRUST LEVERS', [thr('thr', 'THRUST LEVERS', o.n, 'Thrust levers with reverse levers. Forward to the stop is full rated thrust. Reverse is available on the ground on every engine. Advancing them with the flaps up or the parking brake set triggers the take-off CONFIG warning.',
      { rev: Array(o.n).fill(true), min: -1, names: o.names, det: [['MAX REV', -1], ['REV IDLE', -0.05], ['IDLE', 0], ['50%', 0.5], ['TO/GA', 1]], lab: v => v < -0.02 ? 'REV' : Math.round(v * 100) + '%' })]);
    g(PD, 'FUEL CONTROL', o.names.map((nm, i) => sw('fuelctl' + (i + 1), 'FUEL CONTROL ' + nm, ['RUN', 'CUTOFF'], 'CUTOFF', `Engine ${nm} fuel control switch. RUN opens the fuel valves and arms ignition; CUTOFF shuts the engine down. ${o.b787 ? 'With the START selector at START the electronic engine control runs the whole start.' : 'With autostart on, set RUN straight after pulling the start switch. Flying it manually? Wait for maximum motoring N2 (at least 15 %, ideally 25 %) or you will get a hot start.'}`)));
    g(PD, 'FLAPS / SPEEDBRAKE', [
      rot('flaps', 'FLAPS', o.flapPos, 'UP', 'Flap lever. Needs hydraulic pressure to move. ' + o.flapNote, { on: o.flapPos.slice(1) }),
      rot('spdbrk', 'SPEEDBRAKE', ['DN', 'ARMED', 'FLIGHT DETENT', 'UP'], 'DN', 'Speedbrake lever. ARMED lets the ground spoilers deploy automatically on touchdown.', { on: ['ARMED', 'FLIGHT DETENT', 'UP'] }),
      sw('pbrk', 'PARK BRAKE', ['SET', 'OFF'], 'SET', 'Parking brake lever. Holds on brake accumulator pressure with all pumps off.'),
      ...o.stabCut,
      num('ailtrim', 'AILERON TRIM', [-6, 6, 0.5], 0, 'Aileron trim, units.', { dec: 1, mech: 1 }),
      num('rudtrim', 'RUDDER TRIM', [-15, 15, 0.5], 0, 'Rudder trim, units.', { dec: 1, mech: 1 }),
    ]);
    g(PD, 'RADIO / TRANSPONDER', [
      num('vhfa', 'VHF L ACTIVE', [118, 136.975, 0.025], 121.5, 'Active frequency of the left VHF radio, MHz.', { dec: 3 }),
      mom('vhfswap', 'TRANSFER', 'Swaps active and standby frequencies.', { cap: '⇄', ev: 'swap:vhfa:vhfs' }),
      num('vhfs', 'VHF L STANDBY', [118, 136.975, 0.025], 118.7, 'Standby frequency, MHz. Shift-click steps ×10.', { dec: 3 }),
      num('xpdr', 'ATC CODE', [0, 7777, 1], 1200, 'Transponder (squawk) code — four octal digits.', { oct: 1, pad: 4 }),
      rot('xpdrmode', 'TRANSPONDER', ['STBY', 'ALT RPTG OFF', 'XPDR', 'TA ONLY', 'TA/RA'], 'STBY', 'Transponder / TCAS mode.'),
      mom('ident', 'IDENT', 'Sends the identification pulse.', { cap: 'IDENT', ev: 'note:Transponder IDENT sent.' }),
      rot('wxrmode', 'WX RADAR', ['TEST', 'WX', 'WX+T', 'MAP'], 'WX', 'Weather radar mode.'),
    ]);
    g(PD, 'MISC', [
      sw('fltdoor', 'FLT DECK DOOR', ['UNLKD', 'AUTO', 'DENY'], 'AUTO', 'Flight deck door lock.'),
      pb('evac', 'EVAC COMMAND', 'Sounds the evacuation signal throughout the aircraft.', { guard: 1, col: 'r', offFlt: false }),
      mom('gndcall', 'GND CALL', 'Sounds the horn in the nose wheel well to call ground crew.', { cap: 'CALL', ev: 'note:Ground call horn sounding in the nose wheel well.' }),
    ]);
    return { GS, PD };
  }

  /* ---------------------------------------------------------------- 747-400 */
  AC.b744 = () => {
    const E4 = [1, 2, 3, 4], OH = [], MP = [];
    const { GS, PD } = common({ n: 4, names: ['1', '2', '3', '4'], flapPos: ['UP', '1', '5', '10', '20', '25', '30'], flapNote: 'Take-off uses flaps 10 or 20; landing 25 or 30.',
      atArm: [sw('atarm', 'A/T ARM', ['ARM', 'OFF'], 'OFF', 'Arms the autothrottle.')],
      apCmd: ['L', 'C', 'R'].map(x => pb('ap' + x, 'A/P CMD ' + x, `Engages the ${x === 'L' ? 'left' : x === 'C' ? 'centre' : 'right'} autopilot. All three engage together for an autoland.`, { onT: 'CMD', lock: apLock })),
      stabCut: [2, 3].map(i => sw('stab' + i, `STAB TRIM ${i}`, ['AUTO', 'CUTOUT'], 'AUTO', `Stabilizer trim hydraulic cutout for system ${i}. CUTOUT stops a runaway trim.`, { guard: 1 })) });

    g(OH, 'ELECTRICAL', [
      rot('stbypwr', 'STANDBY POWER', ['OFF', 'AUTO', 'BAT'], 'OFF', 'Standby power selector. AUTO feeds the standby buses from the best available source; BAT forces them onto the battery.'),
      pb('battery', 'BATTERY', 'Main and APU battery switch. The first switch on in a cold aircraft.', { flt: 'OFF' }),
      pb('ext1', 'EXT PWR 1', 'External power 1. AVAIL when ground power is plugged in; push to connect it to the buses.', { av: 'AVAIL' }),
      pb('ext2', 'EXT PWR 2', 'External power 2.', { av: 'AVAIL' }),
      pb('apugen1', 'APU GEN 1', 'APU generator 1 (90 kVA). AVAIL when the APU is up to speed; push to connect.', { av: 'AVAIL' }),
      pb('apugen2', 'APU GEN 2', 'APU generator 2.', { av: 'AVAIL' }),
      ...E4.map(i => pb('bustie' + i, 'BUS TIE ' + i, `AC bus tie breaker ${i}. AUTO lets the buses share sources; ISLN isolates bus ${i}.`, { def: true, onT: 'AUTO', flt: 'ISLN' })),
      ...E4.map(i => pb('gen' + i, 'GEN CONT ' + i, `Generator control ${i}: connects engine ${i}'s 90 kVA generator. OFF light shows whenever the generator is not on its bus.`, { def: true, flt: 'OFF' })),
      ...E4.map(i => pb('drive' + i, 'DRIVE DISC ' + i, `Disconnects the integrated drive generator of engine ${i} after a DRIVE failure. Cannot be reconnected in flight.`, { guard: 1, latch: 1, onT: 'DISC', offFlt: false, latchMsg: 'The drive can only be reconnected by maintenance on the ground.' })),
      pb('utilL', 'UTILITY L', 'Left utility and galley buses.', { def: true, flt: 'OFF' }),
      pb('utilR', 'UTILITY R', 'Right utility and galley buses.', { def: true, flt: 'OFF' }),
    ]);
    g(OH, 'APU', [rot('apu', 'APU', ['OFF', 'ON', 'START'], 'OFF', 'APU selector. Turn to START (it springs back to ON): the inlet door opens and the APU runs up in under a minute. OFF starts the shutdown.', { on: ['ON', 'START'] })]);
    g(OH, 'HYDRAULICS', [
      ...E4.map(i => pb('hyp' + i, 'ENG PUMP ' + i, `Engine-driven pump of hydraulic system ${i} (3,000 psi). PRESS shows while its output is low — normal before the engine runs.`, { def: true, flt: 'PRESS' })),
      ...E4.map(i => rot('hyd' + i, 'DEMAND PUMP ' + i, i === 4 ? ['OFF', 'AUTO', 'ON', 'AUX'] : ['OFF', 'AUTO', 'ON'], 'OFF', `Demand pump of system ${i} (${i === 1 || i === 4 ? 'air-driven, needs bleed air' : 'electric'}). AUTO runs it when the engine pump cannot keep up.${i === 4 ? ' AUX runs a small electric pump that pressurises the brakes before engine start and for towing.' : ''}`)),
    ]);
    g(OH, 'FIRE', [
      ...E4.map(i => pb('fire' + i, `ENG ${i} FIRE`, `Engine ${i} fire switch. Pulling it shuts off fuel and hydraulic fluid, closes the bleed valve, trips the generator and arms both extinguisher bottles.`, { guard: 1, onT: 'PULLED', col: 'r', offFlt: false })),
      ...E4.flatMap(i => ['A', 'B'].map(a => mom(`btl${i}${a}`, `ENG ${i} BTL ${a}`, `Discharges bottle ${a} into engine ${i} (rotate the pulled fire switch).`, { cap: 'DISCH', need: 'fire' + i, needMsg: `Pull the ENG ${i} fire switch first.`, needOk: `Bottle ${a} discharged into engine ${i}.` }))),
      pb('fireapu', 'APU FIRE', 'APU fire switch: shuts down the APU and arms its bottle.', { guard: 1, onT: 'PULLED', col: 'r', offFlt: false }),
      mom('btlapu', 'APU BTL', 'Discharges the APU bottle.', { cap: 'DISCH', need: 'fireapu', needMsg: 'Pull the APU fire switch first.', needOk: 'APU bottle discharged.' }),
      pb('cargofwd', 'CARGO FIRE FWD', 'Arms the forward cargo fire extinguishing.', { onT: 'ARMED', offFlt: false }),
      pb('cargoaft', 'CARGO FIRE AFT', 'Arms the aft cargo fire extinguishing.', { onT: 'ARMED', offFlt: false }),
      mom('firetest', 'FIRE / OVHT TEST', 'Tests every fire and overheat detector loop: fire bell, master warning, all fire switch lights.', { cap: 'TEST', ev: 'fireTest' }),
    ]);
    g(OH, 'ENGINE START', [
      ...E4.map(i => pb('start' + i, 'START ' + i, `Engine ${i} start switch (pulled out to start). Opens the start valve so duct air spins the starter; it pops back in at about 50 % N2.`, { onT: 'START', offFlt: false })),
      pb('autostart', 'AUTOSTART', 'Lets the engine controller sequence fuel and ignition and abort a bad start by itself. Switch it off to fly the start manually.', { def: true, flt: 'OFF' }),
      rot('stbyign', 'STANDBY IGNITION', ['1', 'NORM', '2'], 'NORM', 'Standby ignition source selector.'),
      pb('conign', 'CON IGNITION', 'Continuous ignition for heavy rain, turbulence or icing.', { offFlt: false }),
      rot('autoign', 'AUTO IGNITION', ['1', 'BOTH', '2'], 'BOTH', 'Which igniters fire during an automatic start.'),
      ...E4.map(i => pb('eec' + i, 'EEC ' + i, `Electronic engine control ${i}. NORM gives full thrust-limit protection; ALTN is a simpler backup schedule.`, { def: true, onT: 'NORM', flt: 'ALTN' })),
    ]);
    g(OH, 'FUEL', [
      ...E4.map(i => pb('xfeed' + i, 'X FEED ' + i, `Crossfeed valve ${i}. Normally open; lets any pump feed any engine through the manifold.`, { def: true, onT: 'OPEN', flt: 'VALVE', offFlt: false })),
      ...E4.flatMap(i => ['FWD', 'AFT'].map(a => pb(`fp${i}${a[0]}`, `MAIN ${i} ${a}`, `${a === 'FWD' ? 'Forward' : 'Aft'} boost pump of main tank ${i}. PRESS = low output pressure (pump off, no power or empty tank).`, { flt: 'PRESS' }))),
      ...[2, 3].flatMap(i => ['FWD', 'AFT'].map(a => pb(`ov${i}${a[0]}`, `OVRD ${i} ${a}`, `Override/jettison pump in main tank ${i}: high-output pump that feeds all engines from the inboard tanks and supplies fuel jettison.`, { flt: 'PRESS' }))),
      pb('fpCL', 'CTR WING L', 'Centre wing tank left pump. Centre fuel is burned first.', { flt: 'PRESS' }),
      pb('fpCR', 'CTR WING R', 'Centre wing tank right pump.', { flt: 'PRESS' }),
      pb('fpSL', 'STAB L', 'Stabilizer tank transfer pump, left.', { flt: 'PRESS' }),
      pb('fpSR', 'STAB R', 'Stabilizer tank transfer pump, right.', { flt: 'PRESS' }),
    ]);
    g(OH, 'FUEL JETTISON', [
      rot('jett', 'JETTISON', ['OFF', 'A', 'B'], 'OFF', 'Selects jettison control channel A or B. There is no ground inhibit — with a nozzle valve open, fuel really does leave the aircraft.'),
      pb('jettL', 'NOZZLE L', 'Left wingtip jettison nozzle valve.', { guard: 1, flt: 'VALVE', offFlt: false }),
      pb('jettR', 'NOZZLE R', 'Right wingtip jettison nozzle valve.', { guard: 1, flt: 'VALVE', offFlt: false }),
      num('jettRemain', 'FUEL TO REMAIN ×1000', [20, 170, 1], 60, 'Fuel quantity (tonnes) at which jettison stops automatically.'),
    ]);
    g(OH, 'BLEED AIR', [
      ...E4.map(i => pb('bleed' + i, 'ENG BLEED ' + i, `Engine ${i} bleed air valve. OFF light = valve closed (always the case with the engine stopped).`, { def: true, flt: 'OFF' })),
      pb('apubleed', 'APU BLEED', 'APU bleed air valve: feeds the duct for packs and engine starting.', { flt: 'VALVE', offFlt: false }),
      pb('islnL', 'L ISLN', 'Left wing duct isolation valve. Open joins the left wing duct to the centre section.', { def: true, onT: 'OPEN', flt: 'VALVE', offFlt: false }),
      pb('islnR', 'R ISLN', 'Right wing duct isolation valve.', { def: true, onT: 'OPEN', flt: 'VALVE', offFlt: false }),
      ...[1, 2, 3].map(i => rot('pack' + i, 'PACK ' + i, ['OFF', 'NORM', 'A', 'B'], 'OFF', `Air-conditioning pack ${i}. NORM lets either controller run it; A and B force one controller. Turn packs off for engine start to keep duct pressure up.`)),
      pb('trimair', 'TRIM AIR', 'Hot trim air for zone temperature control.', { def: true, flt: 'OFF' }),
      pb('recircU', 'UPR RECIRC', 'Upper recirculation fans.', { def: true, flt: 'OFF' }),
      pb('recircL', 'LWR RECIRC', 'Lower recirculation fans.', { def: true, flt: 'OFF' }),
      rot('equip', 'EQUIP COOLING', ['STBY', 'NORM', 'OVRD'], 'NORM', 'Avionics equipment cooling mode.'),
      pb('hiflow', 'HI FLOW', 'High pack flow.', { offFlt: false }),
      pb('gasper', 'GASPER', 'Overhead passenger air outlets.', { def: true, offFlt: false }),
      pb('aftcargo', 'AFT CARGO HT', 'Aft cargo compartment heat.', { offFlt: false }),
      num('fdtemp', 'FLT DECK TEMP', [18, 30, 1], 22, 'Selected flight deck temperature, °C.', { mech: 1 }),
      num('cabtemp', 'PASS TEMP', [18, 30, 1], 22, 'Selected master cabin temperature, °C. With packs running the cabin drifts toward this.', { mech: 1 }),
    ]);
    g(OH, 'CABIN ALTITUDE', [
      num('ldgalt', 'LDG ALT', [-1000, 14000, 100], 0, 'Landing field altitude for the pressurisation schedule.'),
      pb('ldgaltman', 'LDG ALT', 'AUTO takes landing altitude from the FMC; MAN uses the knob.', { onT: 'MAN', offFlt: false }),
      pb('ofvL', 'OUTFLOW VALVE L', 'Left outflow valve manual control.', { onT: 'MAN', offFlt: false }),
      pb('ofvR', 'OUTFLOW VALVE R', 'Right outflow valve manual control.', { onT: 'MAN', offFlt: false }),
      sw('ofvman', 'MANUAL', ['OPEN', 'OFF', 'CLOSE'], 'OFF', 'Drives outflow valves that are in MAN.', { on: ['OPEN', 'CLOSE'] }),
      rot('cabsel', 'CABIN ALT AUTO SEL', ['NORM', 'A', 'B'], 'NORM', 'Selects the cabin pressure controller.'),
    ]);
    g(OH, 'ANTI-ICE / WINDOWS', [
      ...E4.map(i => pb('nai' + i, 'NACELLE ' + i, `Engine ${i} nacelle anti-ice. Use on the ground in icing conditions.`, { flt: 'VALVE', offFlt: false })),
      pb('wai', 'WING', 'Wing anti-ice: bleed air to the leading edges. Inhibited on the ground.', { flt: 'VALVE', offFlt: false }),
      ...['L SIDE', 'L FWD', 'R FWD', 'R SIDE'].map((l, i) => pb('wh' + i, 'WINDOW HEAT ' + l, 'Window heat: anti-fog and bird-strike strength for this pane.', { def: true, flt: 'INOP', offFlt: false })),
      rot('wiperL', 'WIPER L', ['OFF', 'LO', 'HI'], 'OFF', 'Left windshield wiper.'),
      rot('wiperR', 'WIPER R', ['OFF', 'LO', 'HI'], 'OFF', 'Right windshield wiper.'),
      mom('washer', 'WASHER', 'Windshield washer.', { cap: 'WASH' }),
    ]);
    g(OH, 'IRS / YAW DAMPER', [
      ...['L', 'C', 'R'].map(x => rot('irs' + x, 'IRS ' + x, ['OFF', 'ALIGN', 'NAV', 'ATT'], 'OFF', `Inertial reference system ${x}. Set NAV: it aligns for about 10 minutes (do not move the aircraft), then provides position, attitude and heading.`)),
      pb('ydU', 'YAW DAMPER UPR', 'Upper rudder yaw damper.', { def: true, flt: 'INOP', offFlt: false }),
      pb('ydL', 'YAW DAMPER LWR', 'Lower rudder yaw damper.', { def: true, flt: 'INOP', offFlt: false }),
    ]);
    g(OH, 'EXTERIOR LIGHTS', [
      ...[['OL', 'OUTBD L'], ['OR', 'OUTBD R'], ['IL', 'INBD L'], ['IR', 'INBD R']].map(([k, l]) => sw('lt_land' + k, 'LANDING ' + l, ['ON', 'OFF'], 'OFF', `${l} landing light.`)),
      sw('lt_rwyL', 'RWY TURNOFF L', ['ON', 'OFF'], 'OFF', 'Left runway turnoff light.'),
      sw('lt_rwyR', 'RWY TURNOFF R', ['ON', 'OFF'], 'OFF', 'Right runway turnoff light.'),
      sw('lt_taxi', 'TAXI', ['ON', 'OFF'], 'OFF', 'Nose gear taxi lights.'),
      rot('lt_beacon', 'BEACON', ['OFF', 'LOWER', 'BOTH'], 'OFF', 'Red anti-collision beacons. BOTH before engine start; LOWER only to avoid glare in cloud.'),
      sw('lt_nav', 'NAV', ['ON', 'OFF'], 'OFF', 'Navigation (position) lights.'),
      sw('lt_strobe', 'STROBE', ['ON', 'OFF'], 'OFF', 'White strobe lights — on when entering the runway.'),
      sw('lt_wing', 'WING', ['ON', 'OFF'], 'OFF', 'Wing leading-edge illumination.'),
      sw('lt_logo', 'LOGO', ['ON', 'OFF'], 'OFF', 'Tail logo lights.'),
    ]);
    g(OH, 'CABIN / LIGHTING', [
      rot('nosmoke', 'NO SMOKING', ['OFF', 'AUTO', 'ON'], 'OFF', 'No-smoking signs.'),
      rot('seatbelts', 'SEATBELTS', ['OFF', 'AUTO', 'ON'], 'OFF', 'Seat-belt signs. AUTO follows gear and flap position.'),
      sw('emerlt', 'EMER LIGHTS', ['ON', 'ARMED', 'OFF'], 'OFF', 'Emergency lighting. ARMED for flight so it comes on if power is lost.', { guard: 1 }),
      pb('paxoxy', 'PASS OXYGEN', 'Manually drops the passenger oxygen masks.', { guard: 1, offFlt: false }),
      pb('servint', 'SERV INTPH', 'Service interphone: lets ground crew jacks talk to the flight deck.', { offFlt: false }),
      mom('indtest', 'IND LTS TEST', 'Lights every annunciator in the cockpit to find failed bulbs.', { cap: 'TEST', ev: 'lampTest' }),
      num('lt_panel', 'PANEL LIGHTS', [0, 10, 1], 5, 'Overhead panel lighting brightness.', { mech: 1 }),
      sw('lt_dome', 'DOME', ['ON', 'OFF'], 'OFF', 'Flight deck dome light.'),
      sw('lt_storm', 'STORM', ['ON', 'OFF'], 'OFF', 'Storm lights: floods the panels at full brightness so lightning does not blind you.'),
      pb('elt', 'ELT', 'Emergency locator transmitter manual activation.', { guard: 1, offFlt: false }),
    ]);

    g(MP, 'LANDING GEAR / BRAKES', [
      sw('gear', 'GEAR LEVER', ['UP', 'OFF', 'DN'], 'DN', 'Landing gear lever. UP retracts, OFF depressurises the gear system in cruise, DN extends. Locked in DN on the ground.', { lock: gearLock }),
      rot('autobrk', 'AUTOBRAKES', ['RTO', 'OFF', 'DISARM', '1', '2', '3', '4', 'MAX AUTO'], 'OFF', 'Autobrake selector. RTO for take-off (maximum braking if the thrust levers are closed above 85 knots); 1–MAX AUTO for landing.', { on: ['RTO', '1', '2', '3', '4', 'MAX AUTO'] }),
      pb('altgear', 'ALTN GEAR EXTEND', 'Releases the gear uplocks electrically so the gear free-falls.', { guard: 1, onT: 'DOWN', offFlt: false, lock: () => 'Gear is already down and locked.' }),
      pb('altflaparm', 'ALTN FLAPS ARM', 'Arms the electric alternate flap drive.', { guard: 1, onT: 'ALTN', offFlt: false }),
      sw('altflap', 'ALTN FLAPS', ['RET', 'OFF', 'EXT'], 'OFF', 'Drives the flaps electrically (slowly) when ALTN is armed.', { on: ['RET', 'EXT'] }),
      pb('gpwsflap', 'GND PROX FLAP OVRD', 'Inhibits the “too low flaps” alert for a non-normal landing flap.', { guard: 1, onT: 'OVRD', offFlt: false }),
      pb('gpwsgear', 'GND PROX GEAR OVRD', 'Inhibits the “too low gear” alert.', { guard: 1, onT: 'OVRD', offFlt: false }),
      mom('gsinhib', 'G/S INHIBIT', 'Cancels the glideslope alert below 1,000 ft.', { cap: 'INHB' }),
      sw('hdgref', 'HEADING REF', ['NORM', 'TRUE'], 'NORM', 'Magnetic or true heading reference.'),
    ]);
    g(MP, 'EICAS DISPLAY SELECT', [
      ...[['ENG', 'ENG'], ['STS', 'STAT'], ['ELEC', 'ELEC'], ['FUEL', 'FUEL'], ['AIR', 'ECS'], ['HYD', 'HYD'], ['APU', 'APU'], ['FCTL', 'GEAR']].map(([p, l]) => mom('eic_' + p, l, `Shows the ${l} synoptic on the lower EICAS (SYSTEM DISPLAY on the right).`, { cap: l, ev: 'page:' + p })),
      mom('eiccanc', 'CANC', 'Cancels displayed caution and advisory messages.', { cap: 'CANC', ev: 'mc' }),
      mom('eicrcl', 'RCL', 'Recalls cancelled messages.', { cap: 'RCL' }),
      mom('toconfig', 'T/O CONFIG CHECK', 'Checks take-off configuration (flaps, speedbrake, parking brake, stabilizer) without advancing thrust.', { cap: 'T/O', ev: 'toConfig' }),
    ]);

    const sys = {
      elec: { bat: ['battery'], ext: ['ext1', 'ext2'], apuGen: ['apugen1', 'apugen2'], gen: E4.map(i => ({ id: 'gen' + i, eng: i - 1, drive: 'drive' + i })) },
      apu: { master: 'apu', start: 'apu', startKind: 'rot', bleed: 'apubleed', t: 55, egtPk: 710, egtRun: 395, ff: 320, cool: 0, name: 'APU', availTxt: ' RUNNING' },
      bleed: { eng: E4.map(i => 'bleed' + i), link: V => V.islnL && V.islnR },
      packs: [{ id: 'pack1', side: 0 }, { id: 'pack2', side: 0 }, { id: 'pack3', side: 1 }], temp: 'cabtemp',
      hyd: E4.map(i => ({ k: 'S' + i, name: 'SYS ' + i, psi: 3000, pumps: [{ id: 'hyp' + i, kind: 'edp', eng: i - 1 },
        { id: { id: 'hyd' + i, on: ['AUTO', 'ON'] }, kind: i === 1 || i === 4 ? 'air' : 'elec' }, ...(i === 4 ? [{ id: { id: 'hyd4', on: ['AUX'] }, kind: 'elec' }] : [])] })),
      fuel: { low: 7000, xfeed: E4.map(i => 'xfeed' + i), feed: ['M1', 'M2', 'M3', 'M4'], tanks: [
        { k: 'M1', name: 'MAIN 1', cap: 13600, pumps: ['fp1F', 'fp1A'], q: 0.9 }, { k: 'M2', name: 'MAIN 2', cap: 38100, pumps: ['fp2F', 'fp2A', 'ov2F', 'ov2A'], q: 0.7 }, { k: 'C', name: 'CENTER', cap: 52200, pumps: ['fpCL', 'fpCR'], q: 0.15, auto: 1 },
        { k: 'M3', name: 'MAIN 3', cap: 38100, pumps: ['fp3F', 'fp3A', 'ov3F', 'ov3A'], q: 0.7 }, { k: 'M4', name: 'MAIN 4', cap: 13600, pumps: ['fp4F', 'fp4A'], q: 0.9 },
        { k: 'R2', name: 'RESERVE 2', cap: 4000, pumps: [], q: 1, auto: 1 }, { k: 'R3', name: 'RESERVE 3', cap: 4000, pumps: [], q: 1, auto: 1 }, { k: 'ST', name: 'STAB', cap: 10000, pumps: ['fpSL', 'fpSR'], q: 0, auto: 1 }] },
      eng: { n: 4, names: ['1', '2', '3', '4'], thr: 'thr', rev: [true, true, true, true], fire: E4.map(i => 'fire' + i),
        spec: { name: 'CF6-80C2B1F', spools: 2, thrust: 57900, flatT: 30, startType: 'bleed', idle: { n1: 25.5, nc: 63, egt: 410, ff: 740 }, max: { n1: 104, nc: 103, egt: 870, ff: 8400 },
          egtRed: 960, startLim: 870, startEgt: 590, hotK: 26, motor: 29, tauCrank: 8, fuelOnNc: 20, cutout: 50, accel: 1.8, oil: [10, 70] },
        ctl: (i, V) => ({ starter: V['start' + (i + 1)] === true, fuel: V['fuelctl' + (i + 1)] === 'RUN', ign: true, auto: V.autostart }),
        cut: (i, V) => { V['start' + (i + 1)] = false; } },
      fc: { flaps: 'flaps', map: { UP: 0, 1: 0.1, 5: 0.25, 10: 0.4, 20: 0.6, 25: 0.85, 30: 1 }, to: ['10', '20'], spd: 'spdbrk', spdArm: 1, pbrk: 'pbrk' },
      irs: ['irsL', 'irsC', 'irsR'], irsT: 600, mw: 'mw', mc: 'mc', fireLamps: ['fireapu'],
      lt: { beacon: 'lt_beacon', nav: 'lt_nav', strobe: 'lt_strobe', land: ['lt_landOL', 'lt_landOR', 'lt_landIL', 'lt_landIR'], taxi: 'lt_taxi', logo: 'lt_logo', wing: 'lt_wing', turnoff: ['lt_rwyL', 'lt_rwyR'] },
      memo: [[{ id: 'seatbelts', on: ['ON', 'AUTO'] }, 'SEATBELTS ON'], [{ id: 'nosmoke', on: ['ON', 'AUTO'] }, 'NO SMOKING ON'], ['apubleed', 'APU BLEED'], ...E4.map(i => ['nai' + i, `NAI VALVE ${i} OPEN`]),
        [{ id: 'autobrk', on: ['RTO', '1', '2', '3', '4', 'MAX AUTO'] }, 'AUTOBRAKES ARMED'], [{ id: 'spdbrk', on: ['ARMED'] }, 'SPEEDBRAKE ARMED'], ['conign', 'CON IGNITION ON'], ['paxoxy', 'PASS OXYGEN ON', 'c'], ['evac', 'EVAC COMMAND', 'w'],
        [{ id: 'hyd4', on: ['AUX'] }, 'HYD AUX PUMP 4 ON', 'i'], [{ id: 'jett', on: ['A', 'B'] }, 'FUEL JETT SYS ARMED', 'c']],
    };
    const pumps = ['fp1F', 'fp1A', 'fp2F', 'fp2A', 'fp3F', 'fp3A', 'fp4F', 'fp4A', 'ov2F', 'ov2A', 'ov3F', 'ov3A'];
    const pl = id => OH.find(x => x.t === 'FUEL').c.find(c => c.id === id).label;
    const procs = [
      { name: 'Power up', steps: [
        st('BATTERY switch — ON', 'battery', true),
        st('STANDBY POWER — AUTO', 'stbypwr', 'AUTO'),
        st('EXT PWR 1 — push when AVAIL', 'ext1', true),
        st('Indicator lights test (optional)', 'indtest'),
        st('NAV lights — ON', 'lt_nav', 'ON'),
      ] },
      { name: 'APU start', steps: [
        st('APU selector — START (springs back to ON); wait for APU RUNNING', 'apu', 'START', S => S.apu.avail, true),
        st('APU GEN 1 — push when AVAIL', 'apugen1', true),
        st('APU GEN 2 — push when AVAIL', 'apugen2', true),
        st('EXT PWR 1 — OFF', 'ext1', false),
        st('APU BLEED — ON; duct pressure rises to about 40 psi', 'apubleed', true, S => S.bleed.L > 30),
        st('PACK 1 — NORM for cabin air', 'pack1', 'NORM'),
      ] },
      { name: 'Flight deck preparation', steps: [
        ...['L', 'C', 'R'].map(x => st(`IRS ${x} — NAV (10 min alignment; Time ×10 helps)`, 'irs' + x, 'NAV')),
        st('Fire / overheat test', 'firetest'),
        st('HYD DEMAND PUMP 4 — AUX (brake pressure for pushback)', 'hyd4', 'AUX'),
        ...pumps.map(id => st(`Fuel pump ${pl(id)} — ON`, id, true)),
        st('EMER LIGHTS — ARMED', 'emerlt', 'ARMED'),
        st('SEATBELTS — ON', 'seatbelts', 'ON'),
        st('NO SMOKING — ON', 'nosmoke', 'ON'),
        st('Parking brake — SET', 'pbrk', 'SET'),
        st('AUTOBRAKES — RTO', 'autobrk', 'RTO'),
      ] },
      { name: 'Engine start (4-3-2-1)', steps: [
        st('BEACON — BOTH', 'lt_beacon', 'BOTH'),
        st('PACK 1 — OFF (all duct air to the starters)', 'pack1', 'OFF'),
        ...[1, 2, 3].map(i => st(`HYD DEMAND PUMP ${i} — AUTO`, 'hyd' + i, 'AUTO')),
        st('HYD DEMAND PUMP 4 — AUTO', 'hyd4', 'AUTO'),
        ...[4, 3, 2, 1].flatMap(i => [st(`START ${i} — pull; N2 begins to rise`, 'start' + i, true, S => S.eng[i - 1].nc > 4 || S.eng[i - 1].lit, true), st(`FUEL CONTROL ${i} — RUN; autostart adds fuel at 20 % N2. Wait for stable idle.`, 'fuelctl' + i, 'RUN', running(i - 1))]),
      ] },
      { name: 'After start', steps: [
        st('APU BLEED — OFF', 'apubleed', false),
        st('APU selector — OFF', 'apu', 'OFF'),
        ...[1, 2, 3].map(i => st(`PACK ${i} — NORM`, 'pack' + i, 'NORM')),
        st('FLAPS — 10 for take-off', 'flaps', '10', S => Math.abs(S.flap - 0.4) < 0.02),
        st('T/O CONFIG CHECK — expect PARK BRK until released', 'toconfig'),
      ] },
      { name: 'Shutdown', steps: [
        st('Thrust levers — IDLE', 'thr', 0),
        st('Parking brake — SET', 'pbrk', 'SET'),
        st('FLAPS — UP', 'flaps', 'UP'),
        st('EXT PWR 1 — ON', 'ext1', true),
        ...E4.map(i => st(`FUEL CONTROL ${i} — CUTOFF`, 'fuelctl' + i, 'CUTOFF')),
        st('BEACON — OFF after run-down', 'lt_beacon', 'OFF', S => S.eng.every(e => e.nc < 12)),
        ...[1, 2, 3, 4].map(i => st(`HYD DEMAND PUMP ${i} — OFF`, 'hyd' + i, 'OFF')),
        ...pumps.map(id => st(`Fuel pump ${pl(id)} — OFF`, id, false)),
        ...['L', 'C', 'R'].map(x => st(`IRS ${x} — OFF`, 'irs' + x, 'OFF')),
        st('SEATBELTS — OFF', 'seatbelts', 'OFF'),
      ] },
    ];
    return {
      id: 'b744', name: 'Boeing 747-400', sub: '4 × General Electric CF6-80C2B1F', style: 'boeing', fam: 'fam-boeing', shape: { n: 4 },
      areas: [{ name: 'OVERHEAD', groups: OH }, { name: 'GLARESHIELD', groups: GS }, { name: 'MAIN PANEL', groups: MP }, { name: 'AISLE STAND', groups: PD }],
      pages: ['ENG', 'STS', 'ELEC', 'FUEL', 'AIR', 'HYD', 'APU', 'FCTL'], pageNames: { STS: 'STAT', AIR: 'ECS', FCTL: 'GEAR' }, engTitle: 'EICAS — PRIMARY ENGINE DISPLAY', units: { fuel: 'KG', ff: 'KG/H' },
      disp: { g: [{ k: 'n1', l: 'N1', u: '%', max: 120, red: 117.5, dec: 1 }, { k: 'egt', l: 'EGT', u: '°C', max: 1050, red: 960, amb: 925 }], rows: [{ k: 'n2', l: 'N2', u: '%', dec: 1 }, { k: 'ff', l: 'FF', u: 'KG/H' }] },
      sys, procs,
      tick(S, V, dt) {
        if (V.fireapu && S.apu.st !== 'off' && S.apu.st !== 'stop') { V.apu = 'OFF'; S.apu.st = 'stop'; }
        if (V.jett !== 'OFF' && (V.jettL || V.jettR) && S.elec.ac && S.fob > V.jettRemain * 1000) {
          let amt = 2400 / 60 * dt * ((V.jettL ? 1 : 0) + (V.jettR ? 1 : 0)) / 2 * 2;
          for (const k of ['C', 'M2', 'M3', 'M1', 'M4']) { const d = Math.min(amt, Math.max(0, S.tank[k] - 3000)); S.tank[k] -= d; amt -= d; }
          S.jett = true;
        } else S.jett = false;
      },
      msgs(S, V, P) { if (S.jett) P('c', 'FUEL JETTISON IN PROGRESS — ON THE GROUND!'); },
      facts: [
        ['AIRCRAFT', [['Type', 'Boeing 747-400'], ['First flight', '29 April 1988'], ['Max take-off weight', '396,890 kg'], ['Wingspan / length', '64.4 m / 70.7 m'], ['Fuel capacity', '≈ 173,600 kg incl. stabilizer tank'], ['Crew', 'Two — the first 747 without a flight engineer']]],
        ['ENGINES', [['Model (this aircraft)', '4 × GE CF6-80C2B1F (PW4056 and RB211-524 were also offered)'], ['Layout', 'Two-shaft high-bypass turbofan, FADEC'], ['Rated take-off thrust', '57,900 lbf (258 kN) each'], ['Starter', 'Air turbine, fed from the APU, ground cart or another engine'], ['Primary thrust gauge', 'N1 %']]],
        ['LIMITS USED BY THE MODEL', [['N1 / N2 redline', '117.5 % / 112.5 %'], ['EGT redline', '960 °C'], ['EGT start limit', '870 °C'], ['Idle (ISA, sea level)', 'N1 ≈ 25 %, N2 ≈ 63 %, EGT ≈ 410 °C, ≈ 740 kg/h'], ['Hydraulics', 'Four independent 3,000 psi systems'], ['Electrics', '4 × 90 kVA constant-frequency (400 Hz) generators']]],
        ['THINGS TO TRY', 'Switch AUTOSTART off and put FUEL CONTROL to RUN at 10 % N2 — watch the EGT. Release a START switch early for a hung start. Close an ISLN valve and try starting an engine on the far wing. Or open the jettison nozzles and watch 2.4 tonnes a minute go on the ramp.'],
      ],
    };
  };
  ACLIST.push({ id: 'b744', name: 'Boeing 747-400', sub: 'Queen of the Skies', cat: 'Airliner', maker: 'Boeing', shape: { n: 4 },
    specs: [['Engines', '4 × GE CF6-80C2B1F'], ['Thrust', '4 × 57,900 lbf'], ['MTOW', '397 t'], ['Cockpit', 'Classic Boeing overhead, 4 hydraulic systems']] });

  /* ---------------------------------------------------------------- 787-9 */
  AC.b789 = () => {
    const OH = [], MP = [], LR = ['L', 'R'], G4 = ['L1', 'L2', 'R1', 'R2'];
    const { GS, PD } = common({ n: 2, names: ['L', 'R'], b787: true, flapPos: ['UP', '1', '5', '15', '20', '25', '30'], flapNote: 'Take-off uses 5, 15 or 20. The 787 can also drive its flaps electrically.',
      atArm: LR.map(x => sw('atarm' + x, 'A/T ARM ' + x, ['ARM', 'OFF'], 'OFF', `Arms the ${x === 'L' ? 'left' : 'right'} autothrottle.`)),
      apCmd: LR.map(x => pb('ap' + x, 'A/P ' + x, 'Engages the autopilot (either button engages the whole triple-redundant system).', { onT: 'A/P', lock: apLock })),
      stabCut: [sw('stabC', 'STAB C', ['NORM', 'CUTOUT'], 'NORM', 'Centre stabilizer trim cutout.', { guard: 1 }), sw('stabR', 'STAB R', ['NORM', 'CUTOUT'], 'NORM', 'Right stabilizer trim cutout.', { guard: 1 })] });
    PD.splice(2, 0, { t: 'ENGINE FIRE', c: [
      ...LR.map((x, i) => pb('fire' + (i + 1), `${x} ENG FIRE`, `${x === 'L' ? 'Left' : 'Right'} engine fire switch. Pulling it cuts fuel and hydraulics, trips both generators and arms the extinguishers.`, { guard: 1, onT: 'PULLED', col: 'r', offFlt: false })),
      ...LR.flatMap((x, i) => [1, 2].map(b => mom(`btl${i + 1}${b}`, `${x} BTL ${b}`, `Discharges bottle ${b} into the ${x === 'L' ? 'left' : 'right'} engine.`, { cap: 'DISCH', need: 'fire' + (i + 1), needMsg: 'Pull the engine fire switch first.', needOk: `Bottle ${b} discharged.` }))),
    ] });

    g(OH, 'ELECTRICAL', [
      pb('battery', 'BATTERY', 'Main battery switch (lithium-ion). The first switch on in a cold aircraft.', { flt: 'OFF' }),
      pb('apugenL', 'APU GEN L', 'Left APU starter-generator (225 kVA). Normally left on.', { def: true, flt: 'OFF' }),
      pb('apugenR', 'APU GEN R', 'Right APU starter-generator.', { def: true, flt: 'OFF' }),
      pb('extL', 'FWD EXT PWR L', 'Forward external power, left receptacle. AVAIL when plugged in.', { av: 'AVAIL' }),
      pb('extR', 'FWD EXT PWR R', 'Forward external power, right receptacle. Two forward sources are needed to start an engine from ground power.', { av: 'AVAIL' }),
      pb('extA', 'AFT EXT PWR', 'Aft external power: used with the forward receptacles for engine start without the APU.', { av: 'AVAIL' }),
      ...G4.map(x => pb('gen' + x, 'GEN CTRL ' + x, `Variable-frequency starter-generator ${x} (250 kVA, 235 V AC). Each engine has two, and they double as the engine's starter motors.`, { def: true, flt: 'OFF' })),
      ...G4.map(x => pb('drive' + x, 'DRIVE DISC ' + x, `Mechanically disconnects generator ${x} from the engine gearbox.`, { guard: 1, latch: 1, onT: 'DISC', offFlt: false, latchMsg: 'The drive can only be reconnected by maintenance on the ground.' })),
      pb('ife', 'IFE / PASS SEATS', 'In-flight entertainment and passenger seat power.', { def: true, flt: 'OFF' }),
      pb('cabutil', 'CABIN / UTILITY', 'Cabin utility power: galleys, cabin lights.', { def: true, flt: 'OFF' }),
      sw('towing', 'TOWING PWR', ['BAT', 'OFF'], 'OFF', 'Powers nav lights and brakes from the battery for towing without the APU.', { on: [] }),
    ]);
    g(OH, 'APU', [rot('apu', 'APU', ['OFF', 'ON', 'START'], 'OFF', 'APU selector. Turn to START (springs back to ON). The 787 APU supplies only electricity — there is no bleed air anywhere on this aircraft.', { on: ['ON', 'START'] })]);
    g(OH, 'ENGINE', [
      ...LR.map(x => rot('start' + x, 'START ' + x, ['START', 'NORM'], 'NORM', `${x === 'L' ? 'Left' : 'Right'} engine start selector. START makes both of that engine's generators act as electric starter motors; it springs back to NORM at starter cutout.`, { on: ['START'] })),
      ...LR.map(x => pb('eec' + x, 'EEC MODE ' + x, 'Electronic engine control mode. NORM = full protection; ALTN = backup schedule.', { def: true, onT: 'NORM', flt: 'ALTN' })),
    ]);
    g(OH, 'HYDRAULICS', [
      pb('hypL', 'L ENG PRIMARY', 'Left engine-driven pump — primary pump of the LEFT system (5,000 psi).', { def: true, flt: 'FAULT' }),
      pb('hypR', 'R ENG PRIMARY', 'Right engine-driven pump — primary pump of the RIGHT system.', { def: true, flt: 'FAULT' }),
      rot('hydL', 'L ELEC DEMAND', ['OFF', 'AUTO', 'ON'], 'OFF', 'Left system electric demand pump. AUTO helps the engine pump during high demand.'),
      rot('hydC1', 'C1 ELEC', ['OFF', 'AUTO', 'ON'], 'OFF', 'Centre system electric pump 1. The centre system has no engine pump — two electric pumps and the ram air turbine. It moves the gear, flaps and nose-wheel steering.'),
      rot('hydC2', 'C2 ELEC', ['OFF', 'AUTO', 'ON'], 'OFF', 'Centre system electric pump 2.'),
      rot('hydR', 'R ELEC DEMAND', ['OFF', 'AUTO', 'ON'], 'OFF', 'Right system electric demand pump.'),
      pb('rat', 'RAM AIR TURBINE', 'Manually deploys the ram air turbine (emergency hydraulic and electrical power).', { guard: 1, latch: 1, onT: 'UNLKD', offFlt: false, latchMsg: 'The RAT can only be stowed by maintenance.' }),
    ]);
    g(OH, 'FUEL', [
      pb('fpLF', 'L PUMPS FWD', 'Left main tank forward boost pump.', { flt: 'PRESS' }),
      pb('fpLA', 'L PUMPS AFT', 'Left main tank aft boost pump.', { flt: 'PRESS' }),
      pb('fpCL', 'CENTER PUMPS L', 'Centre tank left pump. Centre fuel is burned first.', { flt: 'PRESS' }),
      pb('fpCR', 'CENTER PUMPS R', 'Centre tank right pump.', { flt: 'PRESS' }),
      pb('fpRF', 'R PUMPS FWD', 'Right main tank forward boost pump.', { flt: 'PRESS' }),
      pb('fpRA', 'R PUMPS AFT', 'Right main tank aft boost pump.', { flt: 'PRESS' }),
      pb('xfeed1', 'CROSSFEED', 'Crossfeed valve: feed both engines from one side.', { onT: 'OPEN', flt: 'VALVE', offFlt: false }),
      pb('balance', 'BALANCE', 'Automatic fuel balancing between the main tanks.', { offFlt: false }),
      pb('jettarm', 'FUEL JETTISON ARM', 'Arms fuel jettison.', { guard: 1, onT: 'ARMED', offFlt: false }),
      pb('jettL', 'NOZZLE L', 'Left jettison nozzle valve (inhibited on the ground).', { guard: 1, offFlt: false, lock: (S, V, v) => v ? 'Jettison nozzles are inhibited on the ground.' : null }),
      pb('jettR', 'NOZZLE R', 'Right jettison nozzle valve (inhibited on the ground).', { guard: 1, offFlt: false, lock: (S, V, v) => v ? 'Jettison nozzles are inhibited on the ground.' : null }),
    ]);
    g(OH, 'AIR CONDITIONING', [
      pb('packL', 'PACK L', 'Left air-conditioning pack. On the 787 packs are fed by electric cabin-air compressors, not engine bleed — so they need AC power.', { def: true, onT: 'AUTO', flt: 'OFF' }),
      pb('packR', 'PACK R', 'Right air-conditioning pack.', { def: true, onT: 'AUTO', flt: 'OFF' }),
      pb('trimL', 'TRIM AIR L', 'Left trim air.', { def: true, flt: 'FAULT', offFlt: false }),
      pb('trimR', 'TRIM AIR R', 'Right trim air.', { def: true, flt: 'FAULT', offFlt: false }),
      pb('recircU', 'RECIRC FANS UPPER', 'Upper recirculation fans.', { def: true, flt: 'OFF' }),
      pb('recircL', 'RECIRC FANS LOWER', 'Lower recirculation fans.', { def: true, flt: 'OFF' }),
      pb('equipF', 'EQUIP COOLING FWD', 'Forward equipment cooling. OVRD uses cabin differential pressure to draw air.', { onT: 'OVRD', offFlt: false }),
      pb('equipA', 'EQUIP COOLING AFT', 'Aft equipment cooling.', { onT: 'OVRD', offFlt: false }),
      sw('vent', 'VENTILATION', ['NORM', 'ALTN'], 'NORM', 'Alternate ventilation: opens a valve to ventilate the cabin if both packs fail.', { guard: 1, on: ['ALTN'] }),
      mom('acreset', 'AIR COND RESET', 'Resets tripped air-conditioning components.', { cap: 'RESET', ev: 'note:Air conditioning controllers reset.' }),
      num('fdtemp', 'FLT DECK TEMP', [18, 29, 1], 22, 'Selected flight deck temperature, °C.', { mech: 1 }),
      num('cabtemp', 'CABIN TEMP', [18, 29, 1], 22, 'Selected master cabin temperature, °C.', { mech: 1 }),
    ]);
    g(OH, 'PRESSURIZATION', [
      pb('ofvF', 'OUTFLOW VALVE FWD', 'Forward outflow valve: AUTO or manual.', { onT: 'MAN', offFlt: false }),
      pb('ofvA', 'OUTFLOW VALVE AFT', 'Aft outflow valve: AUTO or manual.', { onT: 'MAN', offFlt: false }),
      sw('ofvman', 'MANUAL', ['OPEN', 'OFF', 'CLOSE'], 'OFF', 'Drives an outflow valve selected to MAN.', { on: ['OPEN', 'CLOSE'] }),
      num('ldgalt', 'LDG ALT', [-2000, 14000, 100], 0, 'Manual landing altitude (pull the knob to use it).'),
    ]);
    g(OH, 'ANTI-ICE / WIPERS', [
      rot('wai', 'WING ANTI-ICE', ['OFF', 'AUTO', 'ON'], 'AUTO', 'Wing anti-ice — electro-thermal heater mats on the slats rather than hot air.', { on: ['ON'] }),
      rot('eaiL', 'ENGINE ANTI-ICE L', ['OFF', 'AUTO', 'ON'], 'AUTO', 'Left engine inlet anti-ice (the only bleed-air user on the aircraft).', { on: ['ON'] }),
      rot('eaiR', 'ENGINE ANTI-ICE R', ['OFF', 'AUTO', 'ON'], 'AUTO', 'Right engine inlet anti-ice.', { on: ['ON'] }),
      ...['L SIDE', 'L FWD', 'R FWD', 'R SIDE'].map((l, i) => pb('wh' + i, 'WINDOW HEAT ' + l, 'Window heat for this pane.', { def: true, flt: 'INOP', offFlt: false })),
      rot('wiperL', 'WIPER L', ['OFF', 'INT', 'LOW', 'HIGH'], 'OFF', 'Left windshield wiper.'),
      rot('wiperR', 'WIPER R', ['OFF', 'INT', 'LOW', 'HIGH'], 'OFF', 'Right windshield wiper.'),
    ]);
    g(OH, 'IRS / FLIGHT CONTROLS', [
      pb('irsL', 'IRS L', 'Left inertial reference system. Push ON: alignment takes about 7 minutes.', { flt: 'OFF' }),
      pb('irsR', 'IRS R', 'Right inertial reference system.', { flt: 'OFF' }),
      sw('pfc', 'PRIMARY FLIGHT COMPUTERS', ['AUTO', 'DISC'], 'AUTO', 'Disconnects the primary flight computers, forcing direct mode fly-by-wire.', { guard: 1, on: ['DISC'] }),
    ]);
    g(OH, 'FIRE (APU / CARGO)', [
      pb('fireapu', 'APU FIRE', 'APU fire switch.', { guard: 1, onT: 'PULLED', col: 'r', offFlt: false }),
      mom('btlapu', 'APU BTL', 'Discharges the APU bottle.', { cap: 'DISCH', need: 'fireapu', needMsg: 'Pull the APU fire switch first.', needOk: 'APU bottle discharged.' }),
      pb('cargofwd', 'CARGO FIRE ARM FWD', 'Arms forward cargo fire suppression.', { onT: 'ARMED', offFlt: false }),
      pb('cargoaft', 'CARGO FIRE ARM AFT', 'Arms aft cargo fire suppression.', { onT: 'ARMED', offFlt: false }),
      mom('firetest', 'FIRE / OVERHEAT TEST', 'Tests all fire and overheat detection.', { cap: 'TEST', ev: 'fireTest' }),
    ]);
    g(OH, 'EXTERIOR LIGHTS', [
      sw('lt_landL', 'LANDING L', ['ON', 'OFF'], 'OFF', 'Left landing light (LED).'),
      sw('lt_landN', 'LANDING NOSE', ['ON', 'OFF'], 'OFF', 'Nose gear landing light.'),
      sw('lt_landR', 'LANDING R', ['ON', 'OFF'], 'OFF', 'Right landing light.'),
      sw('lt_rwyL', 'RUNWAY TURNOFF L', ['ON', 'OFF'], 'OFF', 'Left runway turnoff light.'),
      sw('lt_rwyR', 'RUNWAY TURNOFF R', ['ON', 'OFF'], 'OFF', 'Right runway turnoff light.'),
      sw('lt_taxi', 'TAXI', ['ON', 'OFF'], 'OFF', 'Taxi light.'),
      sw('lt_beacon', 'BEACON', ['ON', 'OFF'], 'OFF', 'Red anti-collision beacons — on before engine start.'),
      sw('lt_nav', 'NAV', ['ON', 'OFF'], 'OFF', 'Navigation lights.'),
      sw('lt_logo', 'LOGO', ['ON', 'OFF'], 'OFF', 'Tail logo light.'),
      sw('lt_wing', 'WING', ['ON', 'OFF'], 'OFF', 'Wing inspection lights.'),
      sw('lt_strobe', 'STROBE', ['ON', 'OFF'], 'OFF', 'White strobes.'),
    ]);
    g(OH, 'CABIN / LIGHTING', [
      rot('seatbelts', 'SEAT BELTS', ['OFF', 'AUTO', 'ON'], 'OFF', 'Seat-belt signs.'),
      sw('emerlt', 'EMER LIGHTS', ['ON', 'ARMED', 'OFF'], 'OFF', 'Emergency lighting. ARMED for flight.', { guard: 1 }),
      pb('paxoxy', 'PASS OXYGEN', 'Manually drops passenger oxygen masks.', { guard: 1, offFlt: false }),
      pb('servint', 'SERVICE INTERPHONE', 'Connects the ground crew interphone jacks.', { offFlt: false }),
      mom('indtest', 'IND LTS TEST', 'Lights every annunciator.', { cap: 'TEST', ev: 'lampTest' }),
      num('lt_panel', 'OVHD PANEL', [0, 10, 1], 5, 'Overhead panel lighting brightness.', { mech: 1 }),
      sw('lt_dome', 'DOME', ['ON', 'OFF'], 'OFF', 'Dome light.'),
      sw('lt_storm', 'STORM', ['ON', 'OFF'], 'OFF', 'Storm lights.'),
      mom('cvrtest', 'CVR TEST', 'Cockpit voice recorder test.', { cap: 'TEST', ev: 'note:CVR test passed.' }),
    ]);

    g(MP, 'LANDING GEAR / BRAKES', [
      sw('gear', 'GEAR LEVER', ['UP', 'DN'], 'DN', 'Landing gear lever. Locked in DN on the ground.', { lock: gearLock }),
      rot('autobrk', 'AUTOBRAKE', ['RTO', 'OFF', 'DISARM', '1', '2', '3', '4', 'MAX AUTO'], 'OFF', 'Autobrake selector. RTO for take-off. The 787 brakes are electric — no hydraulic brake lines.', { on: ['RTO', '1', '2', '3', '4', 'MAX AUTO'] }),
      pb('altgear', 'ALTN GEAR', 'Alternate gear extension using a dedicated electric pump.', { guard: 1, onT: 'DOWN', offFlt: false, lock: () => 'Gear is already down and locked.' }),
      pb('altflaparm', 'ALTN FLAPS ARM', 'Arms alternate (secondary) flap control.', { guard: 1, onT: 'ALTN', offFlt: false }),
      sw('altflap', 'ALTN FLAPS', ['RET', 'OFF', 'EXT'], 'OFF', 'Alternate flap control.', { on: ['RET', 'EXT'] }),
      pb('gpwsterr', 'TERR OVRD', 'Inhibits terrain look-ahead alerts.', { guard: 1, onT: 'OVRD', offFlt: false }),
      pb('gpwsflap', 'FLAP OVRD', 'Inhibits the “too low flaps” alert.', { guard: 1, onT: 'OVRD', offFlt: false }),
      pb('gpwsgear', 'GEAR OVRD', 'Inhibits the “too low gear” alert.', { guard: 1, onT: 'OVRD', offFlt: false }),
    ]);
    g(MP, 'DISPLAY SELECT (SYS)', [
      ...[['ENG', 'ENG'], ['STS', 'STAT'], ['ELEC', 'ELEC'], ['HYD', 'HYD'], ['FUEL', 'FUEL'], ['AIR', 'AIR'], ['APU', 'APU'], ['FCTL', 'FCTL / GEAR']].map(([p, l]) => mom('dsp_' + p, l, `Shows the ${l} synoptic on the multifunction display (SYSTEM DISPLAY on the right).`, { cap: p, ev: 'page:' + p })),
      mom('eiccanc', 'CANC/RCL', 'Cancels or recalls EICAS messages.', { cap: 'CANC', ev: 'mc' }),
      mom('toconfig', 'T/O CONFIG', 'Take-off configuration check.', { cap: 'T/O', ev: 'toConfig' }),
    ]);

    const sys = {
      elec: { bat: ['battery'], ext: ['extL', 'extR', 'extA'], apuGen: ['apugenL', 'apugenR'], gen: G4.map(x => ({ id: 'gen' + x, name: 'GEN ' + x, eng: x[0] === 'L' ? 0 : 1, drive: 'drive' + x })), vf: true, volts: '235 V' },
      apu: { master: 'apu', start: 'apu', startKind: 'rot', bleed: null, t: 50, egtPk: 690, egtRun: 380, ff: 180, name: 'APU', availTxt: ' RUNNING' },
      bleed: null, packs: [{ id: 'packL', side: 0, name: 'PACK L' }, { id: 'packR', side: 1, name: 'PACK R' }], temp: 'cabtemp',
      hyd: [
        { k: 'L', name: 'LEFT', psi: 5000, pumps: [{ id: 'hypL', kind: 'edp', eng: 0 }, { id: 'hydL', kind: 'elec' }] },
        { k: 'C', name: 'CENTER', psi: 5000, pumps: [{ id: 'hydC1', kind: 'elec' }, { id: 'hydC2', kind: 'elec' }] },
        { k: 'R', name: 'RIGHT', psi: 5000, pumps: [{ id: 'hypR', kind: 'edp', eng: 1 }, { id: 'hydR', kind: 'elec' }] },
      ],
      fuel: { low: 3500, xfeed: ['xfeed1'], feed: ['L', 'R'], tanks: [{ k: 'L', name: 'LEFT MAIN', cap: 16900, pumps: ['fpLF', 'fpLA'], q: 0.9 }, { k: 'C', name: 'CENTER', cap: 67700, pumps: ['fpCL', 'fpCR'], q: 0.3, auto: 1 }, { k: 'R', name: 'RIGHT MAIN', cap: 16900, pumps: ['fpRF', 'fpRA'], q: 0.9 }] },
      eng: { n: 2, names: ['L', 'R'], thr: 'thr', rev: [true, true], fire: ['fire1', 'fire2'],
        spec: { name: 'GEnx-1B74/75', spools: 2, thrust: 74100, flatT: 30, startType: 'electric', idle: { n1: 21, nc: 61, egt: 400, ff: 440 }, max: { n1: 98, nc: 108, egt: 930, ff: 8700 },
          egtRed: 1060, startLim: 750, startEgt: 600, motor: 30, tauCrank: 7, fuelOnNc: 20, cutout: 55, accel: 2.0, oil: [10, 75] },
        ctl: (i, V) => ({ starter: V['start' + LR[i]] === 'START', fuel: V['fuelctl' + (i + 1)] === 'RUN', ign: true, auto: true }),
        cut: (i, V) => { V['start' + LR[i]] = 'NORM'; } },
      fc: { flaps: 'flaps', map: { UP: 0, 1: 0.1, 5: 0.25, 15: 0.45, 20: 0.6, 25: 0.85, 30: 1 }, to: ['5', '15', '20'], spd: 'spdbrk', spdArm: 1, pbrk: 'pbrk', elec: true },
      irs: ['irsL', 'irsR'], irsT: 420, mw: 'mw', mc: 'mc', fireLamps: ['fireapu'],
      lt: { beacon: 'lt_beacon', nav: 'lt_nav', strobe: 'lt_strobe', land: ['lt_landL', 'lt_landR', 'lt_landN'], taxi: 'lt_taxi', logo: 'lt_logo', wing: 'lt_wing', turnoff: ['lt_rwyL', 'lt_rwyR'] },
      memo: [[{ id: 'seatbelts', on: ['ON', 'AUTO'] }, 'SEATBELTS ON'], ['eaiL', 'ENG ANTI-ICE L ON'], ['eaiR', 'ENG ANTI-ICE R ON'], [{ id: 'autobrk', on: ['RTO', '1', '2', '3', '4', 'MAX AUTO'] }, 'AUTOBRAKE ARMED'],
        [{ id: 'spdbrk', on: ['ARMED'] }, 'SPEEDBRAKE ARMED'], ['paxoxy', 'PASS OXYGEN ON', 'c'], ['evac', 'EVAC COMMAND', 'w'], ['rat', 'RAT UNLOCKED', 'c'], ['pfc', 'FLIGHT CONTROL MODE: DIRECT', 'c']],
    };
    const pumps = [['fpLF', 'L FWD'], ['fpLA', 'L AFT'], ['fpCL', 'CENTER L'], ['fpCR', 'CENTER R'], ['fpRF', 'R FWD'], ['fpRA', 'R AFT']];
    const procs = [
      { name: 'Power up', steps: [
        st('BATTERY — ON', 'battery', true),
        st('FWD EXT PWR L — push when AVAIL', 'extL', true),
        st('FWD EXT PWR R — push when AVAIL', 'extR', true),
        st('NAV lights — ON', 'lt_nav', 'ON'),
      ] },
      { name: 'APU start', steps: [
        st('APU selector — START (springs back to ON); wait for APU RUNNING', 'apu', 'START', S => S.apu.avail, true),
        st('FWD EXT PWR L — OFF (APU generators take the load)', 'extL', false),
        st('FWD EXT PWR R — OFF', 'extR', false),
      ] },
      { name: 'Flight deck preparation', steps: [
        st('IRS L — ON (7 min alignment)', 'irsL', true),
        st('IRS R — ON', 'irsR', true),
        st('Fire / overheat test', 'firetest'),
        ...pumps.map(([id, l]) => st(`Fuel pumps ${l} — ON`, id, true)),
        st('L ELEC DEMAND pump — AUTO', 'hydL', 'AUTO'),
        st('C1 ELEC pump — AUTO', 'hydC1', 'AUTO'),
        st('C2 ELEC pump — AUTO', 'hydC2', 'AUTO'),
        st('R ELEC DEMAND pump — AUTO', 'hydR', 'AUTO'),
        st('EMER LIGHTS — ARMED', 'emerlt', 'ARMED'),
        st('SEAT BELTS — ON', 'seatbelts', 'ON'),
        st('Parking brake — SET', 'pbrk', 'SET'),
        st('AUTOBRAKE — RTO', 'autobrk', 'RTO'),
      ] },
      { name: 'Engine start', steps: [
        st('BEACON — ON', 'lt_beacon', 'ON'),
        st('START L — START (generators become starter motors)', 'startL', 'START', S => S.eng[0].nc > 4 || S.eng[0].lit, true),
        st('FUEL CONTROL L — RUN; the EEC adds fuel and ignition itself', 'fuelctl1', 'RUN', running(0)),
        st('START R — START', 'startR', 'START', S => S.eng[1].nc > 4 || S.eng[1].lit, true),
        st('FUEL CONTROL R — RUN', 'fuelctl2', 'RUN', running(1)),
      ] },
      { name: 'After start', steps: [
        st('APU selector — OFF', 'apu', 'OFF'),
        st('FLAPS — 5 for take-off', 'flaps', '5', S => Math.abs(S.flap - 0.25) < 0.02),
        st('T/O CONFIG — expect PARK BRK until released', 'toconfig'),
      ] },
      { name: 'Shutdown', steps: [
        st('Thrust levers — IDLE', 'thr', 0),
        st('Parking brake — SET', 'pbrk', 'SET'),
        st('FLAPS — UP', 'flaps', 'UP'),
        st('FWD EXT PWR L — ON', 'extL', true),
        st('FUEL CONTROL L — CUTOFF', 'fuelctl1', 'CUTOFF'),
        st('FUEL CONTROL R — CUTOFF', 'fuelctl2', 'CUTOFF'),
        st('BEACON — OFF after run-down', 'lt_beacon', 'OFF', S => S.eng.every(e => e.nc < 12)),
        ...['hydL', 'hydC1', 'hydC2', 'hydR'].map(id => st(`Hydraulic pump ${id.slice(3)} — OFF`, id, 'OFF')),
        ...pumps.map(([id, l]) => st(`Fuel pumps ${l} — OFF`, id, false)),
        st('IRS L — OFF', 'irsL', false), st('IRS R — OFF', 'irsR', false),
        st('SEAT BELTS — OFF', 'seatbelts', 'OFF'),
      ] },
    ];
    return {
      id: 'b789', name: 'Boeing 787-9 Dreamliner', sub: '2 × General Electric GEnx-1B74/75', style: 'boeing', fam: 'fam-b787', shape: { n: 2 },
      areas: [{ name: 'OVERHEAD', groups: OH }, { name: 'GLARESHIELD', groups: GS }, { name: 'MAIN PANEL', groups: MP }, { name: 'AISLE STAND', groups: PD }],
      pages: ['ENG', 'STS', 'ELEC', 'HYD', 'FUEL', 'AIR', 'APU', 'FCTL'], pageNames: { STS: 'STAT', FCTL: 'FCTL/GEAR' }, engTitle: 'EICAS — ENGINE DISPLAY', units: { fuel: 'KG', ff: 'KG/H' },
      disp: { g: [{ k: 'n1', l: 'N1', u: '%', max: 110, red: 104.5, dec: 1 }, { k: 'egt', l: 'EGT', u: '°C', max: 1150, red: 1060, amb: 1020 }], rows: [{ k: 'n2', l: 'N2', u: '%', dec: 1 }, { k: 'ff', l: 'FF', u: 'KG/H' }] },
      sys, procs,
      tick(S, V) { if (V.fireapu && S.apu.st !== 'off' && S.apu.st !== 'stop') { V.apu = 'OFF'; S.apu.st = 'stop'; } },
      facts: [
        ['AIRCRAFT', [['Type', 'Boeing 787-9 Dreamliner'], ['First flight', '17 September 2013 (787-8: 15 December 2009)'], ['Max take-off weight', '254,000 kg'], ['Wingspan / length', '60.1 m / 62.8 m'], ['Fuel capacity', '≈ 101,500 kg (126,400 L)'], ['Architecture', '“More-electric”: no engine bleed air for cabin, starting or wing anti-ice']]],
        ['ENGINES', [['Model (this aircraft)', '2 × GE GEnx-1B74/75 (Rolls-Royce Trent 1000 also offered)'], ['Layout', 'Two-shaft turbofan, composite fan blades and case'], ['Rated take-off thrust', '≈ 74,100 lbf (330 kN) each'], ['Starter', 'Electric — the two 250 kVA generators on each engine act as starter motors'], ['Primary thrust gauge', 'N1 % (shown as TPR on Rolls-Royce aircraft)']]],
        ['LIMITS USED BY THE MODEL', [['EGT redline', '1,060 °C'], ['EGT start limit', '750 °C'], ['Idle (ISA, sea level)', 'N1 ≈ 21 %, N2 ≈ 61 %, EGT ≈ 400 °C, ≈ 440 kg/h'], ['Hydraulics', 'LEFT, CENTER, RIGHT at 5,000 psi; centre is all-electric'], ['Electrics', '4 × 250 kVA + 2 × 225 kVA APU starter-generators, 235 V AC variable frequency']]],
        ['THINGS TO TRY', 'There is no APU BLEED switch to forget — but try starting an engine on battery power alone. Check the AIR page: the packs run on electricity. Watch the generator frequency on the ELEC page follow N2 as you move the thrust levers.'],
      ],
    };
  };
  ACLIST.push({ id: 'b789', name: 'Boeing 787-9', sub: 'The more-electric Dreamliner', cat: 'Airliner', maker: 'Boeing', shape: { n: 2 },
    specs: [['Engines', '2 × GE GEnx-1B'], ['Thrust', '2 × 74,100 lbf'], ['MTOW', '254 t'], ['Cockpit', 'Bleedless, electric engine start']] });
})();
