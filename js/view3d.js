'use strict';
/* ============================================================
   FLIGHT DECK — 3D outside view (three.js)
   Procedural models built to real overall dimensions. Moving
   parts are driven directly by the simulation state: fans by N1,
   reverser sleeves, flaps/slats/spoilers, nozzle petals,
   afterburner, canopy, wing fold, hook, lights, APU door, carts.
   ============================================================ */
const View3D = (() => {
  const T = window.THREE;
  let pmrem, SKY = {}, fg = null;
  const fgs = { rev: [], canopy: 1, hook: 0 };
  /** FlightGear property names used by the downloaded models -> our simulation state */
  function fgProp(name) {
    const S = Sim.S, V = Sim.V, sp = Sim.ac.sys.eng.spec, lt = S.lt;
    const n = name.replace(/^\//, '').replace(/engine\//g, 'engine[0]/').replace(/gear\/gear\//, 'gear/gear[0]/');
    const m = n.match(/engines?\/engine\[(\d+)\]\/([\w-]+)/);
    if (m) { const i = +m[1], e = S.eng[i], k = m[2]; if (!e) return 0;
      if (k === 'n1') return sp.fighter ? e.nc : e.n1; if (k === 'n2' || k === 'rpm') return e.nc; if (/revers/.test(k)) return fgs.rev[i] || 0;
      if (/augment|afterburn/.test(k)) return e.ab > 0.03 ? e.ab : 0; if (/nozzle/.test(k)) return e.noz; if (k === 'running') return e.lit ? 1 : 0; if (k === 'throttle') return clamp(V.thr[i]); return 0; }
    if (/gear\[\d+\]\/position-norm/.test(n)) return 1; if (/compression/.test(n)) return 0.25; if (/wow$/.test(n)) return 1;
    if (/slat/.test(n)) return clamp(S.flap * 3.2); if (/flap-pos|flaps/.test(n)) return S.flap; if (/speedbrake|spoiler/.test(n)) return S.spd;
    if (/canopy/.test(n)) return fgs.canopy; if (/hook/.test(n)) return fgs.hook; if (/wing-?fold/.test(n)) return S.wing || 0;
    if (/lighting|lights/.test(n)) { if (/landing/.test(n)) return lt.land ? 1 : 0; if (/taxi/.test(n)) return lt.taxi ? 1 : 0; if (/turnoff/.test(n)) return lt.turnoff ? 1 : 0; if (/beacon/.test(n)) return lt.beacon ? 1 : 0; if (/strobe/.test(n)) return lt.strobe ? 1 : 0; if (/nav|wing-tail|master/.test(n)) return lt.nav ? 1 : 0; if (/wing|logo/.test(n)) return lt.wing || lt.logo ? 1 : 0; }
    return 0;
  }
  function fanDisc(D) {
    const blade = M(0x3a4048, { metalness: 0.95, roughness: 0.26 }), spin = M(0x1d2126, { metalness: 0.6, roughness: 0.35 }), dark = M(0x050607, { roughness: 1, metalness: 0 }), white = new T.MeshBasicMaterial({ color: 0xffffff });
    const holder = new T.Group(), fan = new T.Group(), nb = 24;
    holder.add(mesh(new T.CircleGeometry(0.5 * D, 48), dark, [0, 0, -0.1 * D]));
    for (let k = 0; k < nb; k++) { const bg = new T.BoxGeometry(0.105 * D, 0.335 * D, 0.012 * D); bg.translate(0, 0.125 * D + 0.1675 * D, 0); const b = mesh(bg, blade); b.rotation.y = 0.75; const h = new T.Group(); h.add(b); h.rotation.z = k * 2 * Math.PI / nb; fan.add(h); }
    fan.add(mesh(new T.ConeGeometry(0.135 * D, 0.26 * D, 28).rotateX(Math.PI / 2), spin, [0, 0, 0.13 * D]));
    for (let k = 0; k < 7; k++) { const an = k * 0.55, rr = 0.02 * D + k * 0.016 * D; fan.add(mesh(new T.SphereGeometry(0.012 * D, 6, 6), white, [Math.cos(an) * rr, Math.sin(an) * rr, 0.25 * D - k * 0.032 * D])); }
    const blur = mesh(new T.RingGeometry(0.13 * D, 0.46 * D, 40), new T.MeshBasicMaterial({ color: 0x9aa3ad, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false }), [0, 0, 0.03 * D]);
    holder.add(fan, blur); return { holder, fan, blur };
  }
  /** swap the code-built airframe for the downloaded model once it has loaded */
  function useModel(r) {
    fg = r; root.add(r.group);
    (function hide(o) { if (o === r.group || o.userData.keep) return; if (o.isMesh && o.material.blending !== T.AdditiveBlending) o.layers.set(1); for (const c of o.children) hide(c); })(root);
    const put = (o, v) => { if (!o || !v) return; o.parent.updateMatrixWorld(true); o.position.copy(o.parent.worldToLocal(v.clone())); };
    put(parts.nav[0], r.pts.left); put(parts.nav[1], r.pts.right);
    if (Sim.ac.style !== 'fighter') {
      put(parts.strobe[0], r.pts.left); put(parts.strobe[1], r.pts.right);
      const ty = parts.nav[2].position.y, tail = r.ray([0, ty, -300], [0, 0, 1]); put(parts.nav[2], tail); put(parts.strobe[2], tail); put(parts.apuGlow, tail);
      put(parts.beacon[0], r.ray([0, 90, dim.L * 0.05], [0, -1, 0])); put(parts.beacon[1], r.ray([0, 0.05, 0], [0, 1, 0]));
      put(parts.logo[0], r.pts.top.clone().add(new T.Vector3(0, -dim.fin * 0.45, 3)));
    }
    if (views.Engine && dim.fan) { let best = null; for (const an of r.ctx.anims) if (an.type === 'spin' && /n1/.test(an.prop)) { const w = an.wr[0]; w.parent.updateMatrixWorld(true); const p = w.parent.localToWorld(an.C.clone()); if (!best || p.x > best.x) best = p; }
      if (best) { views.Engine = { t: [best.x, best.y, best.z + dim.fan * 0.2], r: dim.fan * 3.6, th: 0.4, ph: 1.5 }; if (cur === 'Engine') setView('Engine'); } }
    // the model has no fan of its own (A380): fit a spinning fan into each real intake duct
    if (dim.fan && !r.ctx.anims.some(an => an.type === 'spin' && /n1/.test(an.prop))) {
      const ducts = []; r.group.updateMatrixWorld(true); r.group.traverse(o => { if (o.name === 'intake') ducts.push(new T.Box3().setFromObject(o)); });
      ducts.filter(b => !b.isEmpty()).sort((p, q) => (q.max.x + q.min.x) - (p.max.x + p.min.x)).forEach((b, i) => {
        if (i >= Sim.S.eng.length) return;
        const c = b.getCenter(new T.Vector3()), D = Math.min(b.max.x - b.min.x, b.max.y - b.min.y) / 0.93, f = fanDisc(D);
        f.holder.position.set(c.x, c.y, b.min.z + 0.16 * D); root.add(f.holder); parts.fans.push({ g: f.fan, i, w: 0, blur: f.blur, k: 0.32 });
        if (i === 0) { views.Engine = { t: [c.x, c.y, b.max.z], r: D * 3.4, th: 0.4, ph: 1.5 }; if (cur === 'Engine') setView('Engine'); }
      });
    }
    if (Sim.ac.style === 'fighter' && parts.gpu) parts.gpu.traverse(o => o.layers.set(1));
    const bar = $('#v3dbar'); if (bar && !bar.querySelector('.cred')) bar.insertAdjacentHTML('beforeend', '<span class="cred" title="See models/CREDITS.md">model: FlightGear community · GPL-2.0</span>');
  }
  let R, scene, cam, root, parts, box, raf = 0, last = 0, tod = 0, glowTex, sun, hemi, spot, beaconL, views = {}, cur = '', dim;
  const orbit = { r: 100, th: 0.8, ph: 1.2, t: null }, goal = { r: 100, th: 0.8, ph: 1.2, t: null };
  const D2R = Math.PI / 180;
  const TOD = [{ n: 'DAY', bg: 0xb4d0ec, hemi: 0.14, sun: 2.0, sc: 0xfff1dc, top: '#1f58ab', hor: '#b4d0ec', gnd: '#5d6165', ex: 0.74 },
    { n: 'DUSK', bg: 0xd99a68, hemi: 0.1, sun: 1.5, sc: 0xff9a4a, top: '#1c2148', hor: '#f0a060', gnd: '#3c3836', ex: 0.85 },
    { n: 'NIGHT', bg: 0x070b14, hemi: 0.05, sun: 0.12, sc: 0x8fa6d8, top: '#02040a', hor: '#0c1422', gnd: '#05070a', ex: 1.1 }];
  /** procedural sky: used as the background and, through PMREM, as the reflection environment for the paint */
  function sky(i) {
    if (SKY[i]) return SKY[i];
    const t = TOD[i], c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, t.top); gr.addColorStop(0.47, t.hor); gr.addColorStop(0.5, t.hor); gr.addColorStop(0.53, t.gnd); gr.addColorStop(1, t.gnd); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
    if (i < 2) { const sx = 700, sy = i ? 235 : 120, sg = g.createRadialGradient(sx, sy, 0, sx, sy, i ? 260 : 150); sg.addColorStop(0, 'rgba(255,250,235,1)'); sg.addColorStop(0.06, 'rgba(255,240,210,0.9)'); sg.addColorStop(1, 'rgba(255,220,170,0)'); g.fillStyle = sg; g.fillRect(0, 0, 1024, 256);
      g.fillStyle = 'rgba(255,255,255,0.5)'; for (let k = 0; k < 26; k++) { const x = (k * 197) % 1024, y = 150 + (k * 53) % 85; g.beginPath(); g.ellipse(x, y, 40 + (k * 31) % 70, 5 + (k * 7) % 8, 0, 0, 7); g.fill(); } }
    else { g.fillStyle = '#fff'; for (let k = 0; k < 300; k++) g.fillRect((k * 7919) % 1024, (k * 104729) % 240, 1, 1); }
    const tex = new T.CanvasTexture(c); tex.mapping = T.EquirectangularReflectionMapping; tex.encoding = T.sRGBEncoding;
    return SKY[i] = { bg: tex, env: pmrem.fromEquirectangular(tex).texture };
  }
  const DIM = {
    a380: { L: 72.7, r: 3.57, ys: 1.18, span: 79.75, n: 4, fan: 2.95, sweep: 33.5, accent: 0x1f6fb5, cr: 17.5, ct: 3.6, fin: 14.5, tip: 'fence', bog: 4, decks: 2 },
    a350: { L: 66.8, r: 2.98, ys: 1.03, span: 64.75, n: 2, fan: 3.0, sweep: 32, accent: 0x243a5e, cr: 12.5, ct: 2.4, fin: 11.5, tip: 'sharklet', bog: 2 },
    b744: { L: 70.7, r: 3.25, ys: 1.0, span: 64.4, n: 4, fan: 2.36, sweep: 37.5, accent: 0x8a1f2a, cr: 14.5, ct: 3.9, fin: 12.5, hump: 1, tip: 'winglet', bog: 4 },
    b789: { L: 62.8, r: 2.88, ys: 1.03, span: 60.1, n: 2, fan: 2.82, sweep: 32, accent: 0x116a6a, cr: 11.5, ct: 1.5, fin: 10.5, tip: 'raked', bog: 2 },
  };

  /* ---------- geometry helpers ---------- */
  let BP = false; try { BP = localStorage.getItem('fd_style2') === 'bp'; } catch (e) { }
  const CY = 0x7fd8ff, AMB = 0xffb020, FILLC = 0x14293d, INK = {};
  const inkMat = c => INK[c] || (INK[c] = new T.LineBasicMaterial({ color: c, transparent: true, opacity: 0.92 }));
  /** material factory: shaded paint in solid mode; dark hidden-line fill + ink colour in blueprint mode */
  const M = (color, o = {}) => {
    const { ink, bp, cc, ...rest } = o;
    if (!BP) return new T.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0.1, clearcoat: cc || 0, clearcoatRoughness: 0.1, envMapIntensity: 0.6, side: T.DoubleSide, ...rest });
    const m = new T.MeshStandardMaterial({ ...rest, color: bp ?? FILLC, roughness: 0.8, metalness: 0.1, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 1.5 });
    m.userData.ink = ink === undefined ? CY : ink; return m;
  };
  const tag = (g, nU, nV, o = {}) => { g.userData.grid = { nU, nV, ...o }; return g; };
  /** structure lines for parametric surfaces: frames/rings and stringers/spars */
  function gridInk(g) {
    const { nU, nV, closeV, stepU, stepV } = g.userData.grid, p = g.attributes.position, out = [];
    const put = (u, v) => { const i = u * nV + v; out.push(p.getX(i), p.getY(i), p.getZ(i)); };
    const sU = stepU || Math.max(1, Math.round(nU / 14)), sV = stepV || Math.max(1, Math.round(nV / 24));
    for (let v = 0; v < nV; v++) if (v % sV === 0 || v === nV - 1) for (let u = 0; u < nU - 1; u++) { put(u, v); put(u + 1, v); }
    for (let u = 0; u < nU; u++) if (u % sU === 0 || u === nU - 1) for (let v = 0; v < (closeV ? nV : nV - 1); v++) { put(u, v); put(u, (v + 1) % nV); }
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(out, 3)); return lg;
  }
  /** lofted lifting surface from spanwise sections {x, z (leading edge), c (chord), t (thickness ratio), y} with a NACA-style aerofoil */
  function loft(secs, Np = 26) {
    const pos = [], idx = [], half = Np / 2, prof = [];
    for (let k = 0; k < Np; k++) { const up = k <= half, u = up ? 1 - k / half : (k - half) / half; prof.push([0.5 * (1 - Math.cos(Math.PI * u)), up ? 1 : -1]); }
    for (const q of secs) for (const [xc, sg] of prof) { const yt = 5 * q.t * (0.2969 * Math.sqrt(xc) - 0.126 * xc - 0.3516 * xc * xc + 0.2843 * xc ** 3 - 0.1036 * xc ** 4), yc = 0.018 * Math.sin(Math.PI * xc); pos.push(q.x, (q.y || 0) + (yc + sg * yt) * q.c, q.z - xc * q.c); }
    for (let i = 0; i < secs.length - 1; i++) for (let k = 0; k < Np; k++) { const a = i * Np + k, b = i * Np + (k + 1) % Np, c = a + Np, d = b + Np; idx.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return tag(g, secs.length, Np, { closeV: true, stepU: 1, stepV: 3 });
  }
  const mesh = (g, m, p) => {
    const x = new T.Mesh(g, m); if (p) x.position.set(p[0], p[1], p[2]);
    if (!BP && m.isMeshStandardMaterial && !m.transparent) { x.castShadow = true; x.receiveShadow = true; }
    if (BP && m.userData && m.userData.ink != null) x.add(new T.LineSegments(g.userData.grid ? gridInk(g) : new T.EdgesGeometry(g, 30), inkMat(m.userData.ink)));
    return x;
  };
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const grp = (p, ...kids) => { const g = new T.Group(); if (p) g.position.set(p[0], p[1], p[2]); kids.forEach(k => g.add(k)); return g; };
  function flat(pts, th, bev = 0.1) {          // planform [[x,z]...] lying in the XZ plane, thickness along Y
    const s = new T.Shape(); pts.forEach(([x, z], i) => i ? s.lineTo(x, -z) : s.moveTo(x, -z));
    const g = new T.ExtrudeGeometry(s, { depth: th, bevelEnabled: !BP, bevelThickness: bev, bevelSize: bev, bevelSegments: 2 });
    g.translate(0, 0, -th / 2); g.rotateX(-Math.PI / 2); return g;
  }
  function vert(pts, th) {                     // side profile [[z,y]...], thickness along X
    const s = new T.Shape(); pts.forEach(([z, y], i) => i ? s.lineTo(z, y) : s.moveTo(z, y));
    const g = new T.ExtrudeGeometry(s, { depth: th, bevelEnabled: !BP, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2 });
    g.translate(0, 0, -th / 2); g.rotateY(-Math.PI / 2); return g;
  }
  function lathe(pts, seg = 40) { if (!BP && seg >= 40) seg = 72;              // [[radius, z]...] revolved around the Z axis
    const g = new T.LatheGeometry(pts.map(([r, z]) => new T.Vector2(Math.max(r, 0.002), z)), seg); g.rotateX(Math.PI / 2); return tag(g, seg + 1, pts.length);
  }
  const cyl = (r, len, seg = 18) => { const g = new T.CylinderGeometry(r, r, len, seg); g.rotateX(Math.PI / 2); return g; };   // axis along Z
  function lamp(col, size) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: col, blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
    s.scale.set(size, size, 1); s.visible = false; return s;
  }
  function beam(len, rad, col = 0xffffff) {     // translucent light cone pointing +Z from its apex
    const g = new T.ConeGeometry(rad, len, 20, 1, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, len / 2);
    const m = mesh(g, new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.1, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); m.visible = false; return m;
  }
  function wheel(r, w) { const g = new T.CylinderGeometry(r, r, w, 20); g.rotateZ(Math.PI / 2); const m = mesh(g, M(0x15171a, { roughness: 0.9, metalness: 0 })); const h = mesh(new T.CylinderGeometry(r * 0.5, r * 0.5, w * 1.05, 12).rotateZ(Math.PI / 2), M(0xb9bfc6, { metalness: 0.7 })); m.add(h); return m; }
  function gearLeg(x, z, top, wr, axles, track, P) {
    const g = grp([x, 0, z]);
    g.add(mesh(new T.CylinderGeometry(wr * 0.22, wr * 0.26, top - wr, 10), P.metal, [0, (top + wr) / 2, 0]));
    g.add(mesh(new T.CylinderGeometry(wr * 0.12, wr * 0.12, top * 0.6, 8).rotateX(0.5), P.metal, [0, top * 0.55, -top * 0.17]));
    for (let a = 0; a < axles; a++) { const az = (a - (axles - 1) / 2) * wr * 2.3; for (const s of [-1, 1]) g.add(at(wheel(wr, wr * 0.7), s * track, wr, az)); if (axles > 1) g.add(mesh(cyl(wr * 0.15, wr * 2.3 * (axles - 1) + 0.2, 8), P.metal, [0, wr, 0])); }
    return g;
  }

  /* ---------- turbofan with a real, spinning fan ---------- */
  function turbofan(D, i, P, canRev) {
    const Ln = D * 1.85, g = new T.Group();
    g.add(mesh(lathe([[0.46 * D, 0.18 * Ln], [0.45 * D, 0.46 * Ln], [0.5 * D, 0.5 * Ln], [0.57 * D, 0.4 * Ln], [0.6 * D, 0.15 * Ln], [0.595 * D, 0]]), P.cowl));
    g.add(mesh(lathe([[0.5 * D, 0.5 * Ln], [0.455 * D, 0.47 * Ln]]), P.lip));
    const sleeve = mesh(lathe([[0.595 * D, 0], [0.56 * D, -0.25 * Ln], [0.47 * D, -0.5 * Ln], [0.44 * D, -0.5 * Ln], [0.5 * D, -0.2 * Ln], [0.5 * D, 0]]), P.sleeve); g.add(sleeve);
    g.add(mesh(cyl(0.53 * D, 0.24 * Ln, 28), P.cascade, [0, 0, -0.1 * Ln]));
    g.add(mesh(lathe([[0.4 * D, -0.02 * Ln], [0.3 * D, -0.45 * Ln], [0.24 * D, -0.7 * Ln], [0.2 * D, -0.78 * Ln]]), P.hot));
    g.add(mesh(lathe([[0.13 * D, -0.72 * Ln], [0.09 * D, -0.86 * Ln], [0, -1.0 * Ln]], 20), P.hot));
    g.add(mesh(new T.CircleGeometry(0.47 * D, 32), P.dark, [0, 0, 0.2 * Ln]));
    for (let k = 0; k < 12; k++) { const v = mesh(new T.BoxGeometry(0.012 * D, 0.33 * D, 0.1 * D), P.metal, [0, 0, 0.22 * Ln]); const h = grp(null, v); v.position.y = 0.3 * D; h.rotation.z = k * Math.PI / 6; g.add(h); }  // outlet guide vanes
    const fan = grp([0, 0, 0.31 * Ln]), nb = 22;
    for (let k = 0; k < nb; k++) {
      const bg = new T.BoxGeometry(0.11 * D, 0.335 * D, 0.012 * D); bg.translate(0, 0.125 * D + 0.1675 * D, 0);
      const b = mesh(bg, P.blade); b.rotation.y = 0.75; const h = grp(null, b); h.rotation.z = k * 2 * Math.PI / nb; fan.add(h);
    }
    const sp = mesh(new T.ConeGeometry(0.135 * D, 0.26 * D, 24).rotateX(Math.PI / 2), P.spinner, [0, 0, 0.13 * D]); fan.add(sp);
    for (let k = 0; k < 7; k++) { const a = k * 0.55, rr = 0.02 * D + k * 0.016 * D; fan.add(mesh(new T.SphereGeometry(0.012 * D, 6, 6), P.white, [Math.cos(a) * rr, Math.sin(a) * rr, 0.25 * D - k * 0.032 * D])); }   // spinner spiral
    g.add(fan);
    const blur = mesh(new T.RingGeometry(0.13 * D, 0.46 * D, 40), new T.MeshBasicMaterial({ color: 0x9aa3ad, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false }), [0, 0, 0.33 * Ln]); g.add(blur);
    const pg = new T.ConeGeometry(0.34 * D, 1, 18, 1, true); pg.rotateX(Math.PI / 2); pg.translate(0, 0, -0.5);
    const plume = mesh(pg, new T.MeshBasicMaterial({ color: 0xffd9a8, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), [0, 0, -0.8 * Ln]); g.add(plume);
    g.add(mesh(new T.BoxGeometry(0.16 * D, 0.5 * D, Ln * 0.95), P.body, [0, 0.72 * D, -0.12 * Ln]));   // pylon
    parts.fans.push({ g: fan, i, w: 0, blur, k: 0.32 });
    parts.plumes.push({ m: plume, i, len: D * 6 });
    if (canRev) parts.rev.push({ m: sleeve, i, d: 0.22 * Ln, f: 0 });
    return g;
  }

  /* ---------- airliner ---------- */
  function buildAirliner(id, ac) {
    const d = dim = DIM[id], L = d.L, r = d.r, hs = d.span / 2, cy = r * d.ys + (d.hump ? 2.6 : 2.3);
    const P = palette(d.accent);
    // fuselage
    const pts = []; const N = 48;
    for (let i = 0; i <= N; i++) { const t = i / N; let rr = r; if (t > 0.87) rr = r * Math.pow(Math.max(0, 1 - Math.pow((t - 0.87) / 0.13, 2)), 0.62); else if (t < 0.3) rr = r * (0.1 + 0.9 * Math.pow(Math.sin(t / 0.3 * Math.PI / 2), 0.85)); pts.push([rr, (t - 0.5) * L]); }
    const fg = lathe(pts, 56), pos = fg.attributes.position;
    for (let i = 0; i < pos.count; i++) { let y = pos.getY(i) * d.ys; const z = pos.getZ(i); if (z < -0.2 * L) y += 0.8 * r * Math.pow((-0.2 * L - z) / (0.3 * L), 2); if (z > 0.37 * L) y -= 0.3 * r * Math.pow((z - 0.37 * L) / (0.13 * L), 2); pos.setY(i, y); }
    fg.computeVertexNormals();
    const tex = fuseTex(d, false), em = fuseTex(d, true);
    P.fuse = BP ? M(0, { emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 0 }) : new T.MeshPhysicalMaterial({ map: tex, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.6 });
    const body = grp([0, cy, 0], mesh(fg, P.fuse));
    if (d.hump) { const h = mesh(tag(new T.SphereGeometry(1, 32, 20), 21, 33), P.body, [0, r * 0.55, L * 0.27]); h.scale.set(r * 0.8, r * 0.72, L * 0.19); body.add(h); }
    { const bf = mesh(tag(new T.SphereGeometry(1, 24, 14), 15, 25), P.body, [0, -r * d.ys * 0.74, 0.085 * L - d.cr * 0.5]); bf.scale.set(r * 0.97, r * 0.48, d.cr * 0.82); body.add(bf); }
    root.add(body);
    // wings (built once per side, mirrored with scale.x)
    const z0 = 0.085 * L, tanS = Math.tan(d.sweep * D2R), xk = 0.31 * hs, LEz = x => z0 - tanS * x;
    const zTip = LEz(hs) - d.ct, zK = LEz(xk) - (d.cr + (d.ct - d.cr) * 0.31) * 0.83;
    const TEz = x => x < xk ? (z0 - d.cr) + (zK - (z0 - d.cr)) * x / xk : zK + (zTip - zK) * (x - xk) / (hs - xk);
    const chord = x => LEz(x) - TEz(x), dih = (d.n === 4 ? 5.5 : 6.5) * D2R;
    const wingG = loft([0, 0.08, 0.16, 0.24, 0.31, 0.42, 0.54, 0.66, 0.78, 0.9, 1].map(f => ({ x: f * hs, z: LEz(f * hs), c: chord(f * hs), t: 0.135 - 0.045 * f })));
    const ex = d.n === 4 ? [0.62, 0.34] : [0.33];
    for (const side of [1, -1]) {
      const w = grp([0, cy - r * 0.52, 0]); w.scale.x = side; w.rotation.z = dih * side;
      w.add(mesh(wingG, P.wing));
      const seg = (x0, x1, fn) => { const xm = (x0 + x1) / 2, dz = TEz(x1) - TEz(x0), dx = x1 - x0; return fn(xm, Math.atan2(-dz, dx), Math.hypot(dx, dz), chord(xm)); };
      const segLE = (x0, x1, fn) => fn((x0 + x1) / 2, Math.atan2(tanS * (x1 - x0), x1 - x0), (x1 - x0) / Math.cos(d.sweep * D2R), chord((x0 + x1) / 2));
      for (const [x0, x1] of [[r + 0.4, xk - 0.3], [xk + 0.3, 0.7 * hs]]) seg(x0, x1, (xm, ang, len, c) => {      // flaps
        const cf = 0.2 * c, m = mesh(new T.BoxGeometry(len, 0.16, cf), P.flap, [0, 0, -cf / 2]), h = grp(null, m), pv = grp([xm, -0.16, TEz(xm)], h); pv.rotation.y = ang; w.add(pv); parts.flaps.push({ h, cf });
      });
      seg(0.72 * hs, 0.93 * hs, (xm, ang, len, c) => { const m = mesh(new T.BoxGeometry(len, 0.14, 0.2 * c), P.flap, [xm, -0.02, TEz(xm) + 0.1 * c]); m.rotation.y = ang; w.add(m); });   // aileron
      for (const [x0, x1] of [[r + 1.2, ex[ex.length - 1] * hs - d.fan * 0.5], [ex[ex.length - 1] * hs + d.fan * 0.5, 0.96 * hs]]) segLE(x0, x1, (xm, ang, len, c) => {   // slats
        const cs = 0.075 * c, m = mesh(new T.BoxGeometry(len, 0.2, cs), P.flap), h = grp(null, m), pv = grp([xm, -0.02, LEz(xm) - cs * 0.3], h); pv.rotation.y = ang; w.add(pv); parts.slats.push({ h, cs });
      });
      for (const [x0, x1] of [[r + 0.8, xk - 0.4], [xk + 0.4, 0.5 * hs], [0.51 * hs, 0.68 * hs]]) seg(x0, x1, (xm, ang, len, c) => {   // spoilers
        const cs = 0.11 * c, m = mesh(new T.BoxGeometry(len, 0.07, cs), P.spoil, [0, 0, -cs / 2]), h = grp(null, m), pv = grp([xm, 0.37, TEz(xm) + 0.21 * c + cs], h); pv.rotation.y = ang; w.add(pv); parts.spoil.push(h);
      });
      if (d.tip === 'fence') w.add(mesh(vert([[1.6, -1.2], [-2.2, -1.2], [-3.2, 1.4], [-1.2, 1.4]], 0.12), P.accent, [hs, 0, LEz(hs) - 0.5]));
      else if (d.tip !== 'raked') { const wl = mesh(vert([[0, 0], [-d.ct, 0], [-d.ct - 1.6, d.tip === 'sharklet' ? 3.2 : 2.6], [-d.ct - 0.4, d.tip === 'sharklet' ? 3.2 : 2.6]], 0.12), P.accent, [hs, 0.1, LEz(hs)]); wl.rotation.z = -(d.tip === 'sharklet' ? 0.5 : 0.3); w.add(wl); }
      ex.forEach((f, k) => {
        const x = f * hs, idx = side === 1 ? k : d.n - 1 - k, Ln = d.fan * 1.85;
        const e = turbofan(d.fan, idx, P, ac.sys.eng.rev && ac.sys.eng.rev[idx]); e.position.set(x, -(d.fan * 0.66 + 0.25), LEz(x) + 0.36 * Ln); e.rotation.z = -dih; w.add(e);
        if (side === 1 && k === 0) parts.eng1 = e;
      });
      const tipP = [hs, 0.1, LEz(hs) - d.ct * 0.5];
      const nav = lamp(side === 1 ? 0xff2a1f : 0x2aff5a, 3.2); nav.position.set(...tipP); w.add(nav); parts.nav.push(nav);
      const stb = lamp(0xffffff, 9); stb.position.set(...tipP); w.add(stb); parts.strobe.push(stb);
      const ll = lamp(0xffffff, 6); ll.position.set(r + 1.2, -0.1, z0 - 0.6); w.add(ll); parts.land.push(ll);
      const lb = beam(70, 9); lb.position.copy(ll.position); lb.rotation.x = 0.07; w.add(lb); parts.land.push(lb);
      const to = lamp(0xfff2cc, 3.5); to.position.set(r + 0.4, -0.2, z0 + 1.5); w.add(to); parts.turnoff.push(to);
      const tb = beam(40, 9, 0xfff2cc); tb.position.copy(to.position); tb.rotation.y = 0.75; tb.rotation.x = 0.08; w.add(tb); parts.turnoff.push(tb);
      root.add(w);
      // horizontal stabiliser
      const st = grp([0, cy + r * 0.35 + 0.8 * r * Math.pow(0.22 / 0.3, 2) * 0.9, 0]); st.scale.x = side; st.rotation.z = 7 * D2R * side;
      const sc = d.cr * 0.5, ss = hs * 0.4, sz = -0.39 * L;
      st.add(mesh(loft([0, 0.2, 0.4, 0.6, 0.8, 1].map(f => ({ x: f * ss, z: sz - Math.tan((d.sweep + 3) * D2R) * f * ss, c: sc * (1 - 0.68 * f), t: 0.1 })), 18), P.wing)); root.add(st);
    }
    // fin
    const fz = -0.335 * L, fy = cy + r * d.ys * 0.75 + 0.8 * r * 0.25, fc = d.cr * 0.62, fh = d.fin, sl = Math.tan(40 * D2R) * fh;
    const fin = mesh(loft([0, 0.2, 0.4, 0.6, 0.8, 1].map(f => ({ x: f * fh, z: fz - sl * f, c: (fc + 2.5) * (1 - f) + fc * 0.36 * f, t: 0.1 })), 18).rotateZ(Math.PI / 2), P.fin, [0, fy, 0]); root.add(fin);
    const logo = lamp(0xffffff, 5); logo.position.set(0, fy + fh * 0.55, fz - sl * 0.6 - fc * 0.3); root.add(logo); parts.logo.push(logo);
    // landing gear + chocks
    const gtop = cy - r * d.ys * 0.95, ng = gearLeg(0, 0.385 * L, gtop, 0.62, 1, 0.42, P); root.add(ng);
    const mz = z0 - d.cr * 0.72;
    if (d.bog === 4) { root.add(gearLeg(5.6, mz + 1.5, gtop + 0.3, 0.7, 2, 0.62, P), gearLeg(-5.6, mz + 1.5, gtop + 0.3, 0.7, 2, 0.62, P), gearLeg(2.3, mz - 2.2, gtop, 0.7, id === 'a380' ? 3 : 2, 0.62, P), gearLeg(-2.3, mz - 2.2, gtop, 0.7, id === 'a380' ? 3 : 2, 0.62, P)); }
    else root.add(gearLeg(5.3, mz, gtop + 0.3, 0.7, id === 'a350' ? 2 : 2, 0.65, P), gearLeg(-5.3, mz, gtop + 0.3, 0.7, 2, 0.65, P));
    for (const s of [-1, 1]) for (const f of [-1, 1]) { const c = mesh(new T.BoxGeometry(1.5, 0.3, 0.35), P.chock, [0, 0.15, 0.385 * L + f * 0.85]); c.rotation.x = f * 0.5; root.add(c); }
    // taxi / take-off light on the nose gear
    const tx = lamp(0xffffff, 4); tx.position.set(0, gtop * 0.6, 0.385 * L + 0.4); root.add(tx); parts.taxi.push(tx);
    const txb = beam(55, 8); txb.position.copy(tx.position); txb.rotation.x = 0.05; root.add(txb); parts.taxi.push(txb);
    // beacons, tail nav + strobe
    const b1 = lamp(0xff2a1f, 11); b1.position.set(0, cy + r * d.ys + (d.hump ? 0.2 : 0.3), 0.05 * L); root.add(b1); const b2 = lamp(0xff2a1f, 11); b2.position.set(0, cy - r * d.ys - 0.3, 0); root.add(b2); parts.beacon.push(b1, b2);
    const tn = lamp(0xffffff, 2.6); tn.position.set(0, cy + 0.8 * r, -0.5 * L - 0.2); root.add(tn); parts.nav.push(tn);
    const ts = lamp(0xffffff, 8); ts.position.copy(tn.position); root.add(ts); parts.strobe.push(ts);
    // APU: exhaust glow + inlet door that opens with the master switch
    const apuY = cy + 0.8 * r * 1.0;
    const ag = lamp(0xff9a40, 3); ag.position.set(0, apuY, -0.5 * L - 0.3); root.add(ag); parts.apuGlow = ag;
    const door = mesh(new T.BoxGeometry(0.9, 0.06, 1.3), P.body, [0, 0, -0.65]), dh = grp([0, cy + 0.8 * r * Math.pow(0.2 / 0.3, 2) + r * 0.42, -0.4 * L], door); root.add(dh); parts.apuDoor = dh;
    // ram air turbine (drops from the belly fairing)
    const prop = grp([0, -1.5, 0], mesh(new T.BoxGeometry(1.6, 0.12, 0.05), P.metal), mesh(new T.BoxGeometry(0.12, 1.6, 0.05), P.metal));
    const rat = grp([side0(r), cy - r * d.ys * 0.9, z0 - d.cr - 2], mesh(new T.CylinderGeometry(0.07, 0.07, 1.5, 8), P.metal, [0, -0.75, 0]), prop); rat.rotation.x = Math.PI / 2 * 0.98; rat.visible = false; root.add(rat); parts.rat = { g: rat, prop, f: 0 };
    carts(r, L, cy, !!(ac.sys.elec.ext || []).length, !!ac.sys.bleed);
    const e1 = new T.Vector3(); root.updateMatrixWorld(true); parts.eng1.getWorldPosition(e1);
    views = {
      Overview: { t: [0, cy + 2, 0], r: L * 1.3, th: 0.7, ph: 1.45 },
      Engine: { t: [e1.x, e1.y, e1.z + d.fan * 0.6], r: d.fan * 3.4, th: 0.42, ph: 1.5 },
      Wing: { t: [hs * 0.45, cy, z0 - d.cr * 0.9], r: hs * 0.9, th: 2.5, ph: 1.05 },
      Nose: { t: [0, cy, L * 0.42], r: L * 0.3, th: 0.5, ph: 1.4 },
      Tail: { t: [0, cy + 4, -L * 0.42], r: L * 0.42, th: 2.6, ph: 1.3 },
      Top: { t: [0, cy, 0], r: L * 1.3, th: 0.001, ph: 0.12 },
    };
  }
  const side0 = r => -r * 0.5;
  const keepG = (p, ...k) => { const g = grp(p, ...k); g.userData.keep = true; return g; };

  function carts(r, L, cy, ext, air) {
    const mk = (col, x, z) => keepG([x, 0, z], mesh(new T.BoxGeometry(2.2, 1.3, 3.4), M(col), [0, 1.0, 0]), at(wheel(0.35, 0.3), 1.0, 0.35, 1.1), at(wheel(0.35, 0.3), -1.0, 0.35, 1.1), at(wheel(0.35, 0.3), 1.0, 0.35, -1.1), at(wheel(0.35, 0.3), -1.0, 0.35, -1.1));
    const hose = (a, b, col, rad) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(...a), new T.Vector3((a[0] + b[0]) / 2, 0.15, (a[2] + b[2]) / 2 + 1), new T.Vector3(...b)]), 20, rad, 6), new T.MeshBasicMaterial({ color: col }));
    if (ext) { const g = grp(null, mk(0xe0a81c, -r - 7, L * 0.36), hose([-r - 6, 0.9, L * 0.36], [-r * 0.4, cy - r, L * 0.4], 0x111111, 0.07)); root.add(g); parts.gpu = g; }
    if (air) { const g = grp(null, mk(0x2e7fc2, r + 8, L * 0.02), hose([r + 7, 0.9, L * 0.02], [r * 0.3, cy - r, L * 0.03], 0xd8c21a, 0.16)); root.add(g); parts.air = g; }
  }

  function palette(accent) {
    const hot = { ink: 0xff8a40, bp: 0x2a1a10 }, mov = { ink: AMB, bp: 0x2b2814 };
    return { body: M(0xf4f5f6, { roughness: 0.3, cc: 1 }), wing: M(0xb9bfc6, { roughness: 0.38, metalness: 0.25, cc: 0.7 }), flap: M(0xaab1b9, { metalness: 0.5, ...mov }), spoil: M(0x9ba3ac, { metalness: 0.5, ...mov }),
      cowl: M(0xf0f2f4, { roughness: 0.28, cc: 1 }), sleeve: M(0xf0f2f4, { roughness: 0.28, cc: 1, ...mov }), lip: M(0xe6e9ec, { metalness: 1, roughness: 0.1, ink: 0xffffff, bp: 0x2c4a66 }),
      blade: M(0x3a4048, { metalness: 0.95, roughness: 0.26, ink: 0xd6f1ff, bp: 0x1f4466 }), spinner: M(0x1d2126, { metalness: 0.6, roughness: 0.35, bp: 0x1b3a56 }),
      white: new T.MeshBasicMaterial({ color: 0xffffff }), hot: M(0x54504a, { metalness: 0.8, roughness: 0.45, ...hot }), dark: M(0x08090a, { roughness: 1, metalness: 0, ink: null, bp: 0x03070c }), cascade: M(0x1a1c1f, { roughness: 0.9, ink: AMB, bp: 0x0a0f14 }),
      metal: M(0xa7adb4, { metalness: 0.8, roughness: 0.3, ink: 0x5fb4d8 }), chock: M(0xe6a019, { roughness: 0.8, ink: AMB }), accent: M(accent, { roughness: 0.3, cc: 1 }), fin: M(accent, { roughness: 0.3, cc: 1, emissive: accent, emissiveIntensity: 0 }),
      grey: M(0x7f868d, { roughness: 0.62, metalness: 0.2, cc: 0.15 }), grey2: M(0x8c9399, { roughness: 0.62, metalness: 0.2, cc: 0.15 }),
      glass: BP ? Object.assign(new T.MeshBasicMaterial({ color: CY, transparent: true, opacity: 0.1, side: T.DoubleSide, depthWrite: false }), { userData: { ink: CY } }) : new T.MeshPhysicalMaterial({ color: 0xb58f4a, transparent: true, opacity: 0.38, roughness: 0.02, metalness: 0.9, clearcoat: 1, side: T.DoubleSide }) };
  }
  function fuseTex(d, emissive) {     // fuselage skin: u = around (0 belly, .25 left, .5 top), v = tail→nose
    const c = document.createElement('canvas'); c.width = 1024; c.height = 2048; const g = c.getContext('2d'), W = c.width, H = c.height, Y = v => (1 - v) * H;
    g.fillStyle = emissive ? '#000' : '#f2f4f6'; g.fillRect(0, 0, W, H);
    if (!emissive) { g.fillStyle = '#b9c0c8'; g.fillRect(0, 0, W * 0.11, H); g.fillRect(W * 0.89, 0, W * 0.11, H); g.fillStyle = '#' + d.accent.toString(16).padStart(6, '0'); g.fillRect(0, Y(0.2), W, Y(0) - Y(0.2)); for (const u of [0.2, 0.8]) g.fillRect(W * u - 3, Y(0.9), 6, Y(0.2) - Y(0.9)); }
    const rows = d.decks === 2 ? [0.262, 0.315] : d.hump ? [0.272] : [0.275];
    for (const u0 of rows) for (const u of [u0, 1 - u0]) for (let v = 0.25; v < 0.86; v += 0.0065) { g.fillStyle = emissive ? (Math.sin(v * 977 + u * 31) > -0.75 ? '#ffe9b0' : '#000') : '#232a33'; g.fillRect(W * u - 5, Y(v), 10, 7); }
    if (d.hump) for (const u of [0.335, 0.665]) for (let v = 0.72; v < 0.88; v += 0.0065) { g.fillStyle = emissive ? '#ffe9b0' : '#232a33'; g.fillRect(W * u - 5, Y(v), 10, 7); }
    if (!emissive) { g.strokeStyle = '#8a929b'; g.lineWidth = 2; for (const v of [0.3, 0.52, 0.7, 0.84]) for (const u of [0.265, 0.735]) g.strokeRect(W * u - 14, Y(v) - 34, 28, 38); }
    if (!emissive) {   // panel joints, frames, door surrounds, radome line, static-port and service-panel marks
      g.strokeStyle = 'rgba(70,80,92,0.16)'; g.lineWidth = 1; for (let v = 0.03; v < 0.97; v += 0.0125) { g.beginPath(); g.moveTo(0, Y(v)); g.lineTo(W, Y(v)); g.stroke(); }
      for (const u of [0.06, 0.14, 0.2, 0.34, 0.42, 0.5, 0.58, 0.66, 0.8, 0.86, 0.94]) { g.beginPath(); g.moveTo(W * u, Y(0.94)); g.lineTo(W * u, Y(0.04)); g.stroke(); }
      g.strokeStyle = 'rgba(60,70,82,0.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, Y(0.972)); g.lineTo(W, Y(0.972)); g.stroke();
      for (const u of [0.265, 0.735]) for (const v of [0.3, 0.52, 0.7, 0.84]) { g.fillStyle = 'rgba(120,130,140,0.35)'; g.fillRect(W * u - 3, Y(v) - 16, 6, 3); }
      g.fillStyle = 'rgba(40,46,54,0.55)'; for (const [u, v] of [[0.08, 0.6], [0.92, 0.55], [0.1, 0.36], [0.9, 0.4], [0.05, 0.78]]) g.fillRect(W * u - 9, Y(v), 18, 12);
      const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(60,66,72,0.28)'); gr.addColorStop(0.1, 'rgba(60,66,72,0)'); gr.addColorStop(0.9, 'rgba(60,66,72,0)'); gr.addColorStop(1, 'rgba(60,66,72,0.28)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    const cv = d.hump ? 0.905 : 0.935, cu = d.hump ? 0.15 : 0.16;       // cockpit windows
    g.fillStyle = emissive ? '#3a4a5a' : '#0d1117';
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const u = 0.5 + s * (0.03 + k * cu / 3); g.beginPath(); g.moveTo(W * u, Y(cv + 0.014 - k * 0.003)); g.lineTo(W * (u + s * (cu / 3 - 0.012)), Y(cv + 0.012 - k * 0.004)); g.lineTo(W * (u + s * (cu / 3 - 0.012)), Y(cv - 0.004 - k * 0.002)); g.lineTo(W * u, Y(cv - 0.002)); g.fill(); }
    const t = new T.CanvasTexture(c); t.anisotropy = 16; t.encoding = T.sRGBEncoding; return t;
  }

  /* ---------- fighter parts ---------- */
  function nozzle(Rn, i, P) {
    const g = new T.Group(), n = 14, Lp = Rn * 2.0, petals = [];
    g.add(mesh(cyl(Rn * 1.04, Rn * 0.9, 24), P.hot, [0, 0, Rn * 0.45]));
    for (let k = 0; k < n; k++) { const a = k * 2 * Math.PI / n, m = mesh(new T.BoxGeometry(0.03, 2 * Math.PI * Rn / n * 1.12, Lp), P.hot, [0, 0, -Lp / 2]), h = grp(null, m), pv = grp([Math.cos(a) * Rn, Math.sin(a) * Rn, 0], h); pv.rotation.z = a; g.add(pv); petals.push(h); }
    const disc = grp([0, 0, Rn * 0.6], mesh(new T.CircleGeometry(Rn, 24), P.dark)); for (let k = 0; k < 16; k++) { const b = mesh(new T.BoxGeometry(0.03, Rn * 0.8, 0.02), P.metal, [0, Rn * 0.55, -0.02]); const h = grp(null, b); h.rotation.z = k * Math.PI / 8; disc.add(h); } g.add(disc);
    const fl = (col, rad, op) => { const fg = new T.ConeGeometry(rad, 1, 20, 1, true); fg.rotateX(Math.PI / 2); fg.translate(0, 0, -0.5); return mesh(fg, new T.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); };
    const f1 = fl(0xff7a1a, Rn * 0.95, 0.5), f2 = fl(0xbfd8ff, Rn * 0.55, 0.8), glow = lamp(0xff8a30, 1); g.add(f1, f2, glow);
    parts.noz.push({ petals, i, f1, f2, glow, Rn }); parts.fans.push({ g: disc, i, w: 0, k: 0.3, blur: null });
    return g;
  }
  function fighterBody(L, r, sx, sy, P, noseLen) {
    const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40; let rr = r; if (t > 1 - noseLen) rr = r * Math.pow(Math.max(0, 1 - Math.pow((t - (1 - noseLen)) / noseLen, 1.7)), 0.9); else if (t < 0.12) rr = r * (0.72 + 0.28 * t / 0.12); pts.push([rr, (t - 0.5) * L]); }
    const m = mesh(lathe(pts, 32), P.grey); m.scale.set(sx, sy, 1); return m;
  }
  function canopy(P, sx, sy, sz, pos, hingeBack) {
    const c = mesh(tag(new T.SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.55), 19, 29), P.glass); c.scale.set(sx, sy, sz); c.position.set(0, 0, hingeBack);
    const pv = grp([pos[0], pos[1], pos[2] - hingeBack], c); parts.canopy = { pv, f: 1 }; return pv;
  }
  function buildF16(ac) {
    const P = palette(0x6f7780), L = 15.06, cy = 1.95; dim = { L, r: 0.75, span: 9.96 };
    const b = grp([0, cy, 0]); root.add(b);
    b.add(fighterBody(L, 0.74, 1.12, 0.86, P, 0.42));
    const intake = mesh(cyl(0.56, 5.2, 20), P.grey2, [0, -0.72, 0.4]); intake.scale.set(1.25, 0.6, 1); b.add(intake);
    const mouth = mesh(new T.CircleGeometry(0.54, 20), P.dark, [0, -0.72, 3.02]); mouth.scale.set(1.25, 0.6, 1); b.add(mouth);
    const ff = grp([0, -0.72, 2.95]); for (let k = 0; k < 14; k++) { const bl = mesh(new T.BoxGeometry(0.09, 0.26, 0.02), P.blade, [0, 0.16, 0]); bl.rotation.y = 0.7; const h = grp(null, bl); h.rotation.z = k * Math.PI / 7; ff.add(h); } ff.add(mesh(new T.ConeGeometry(0.07, 0.2, 12).rotateX(Math.PI / 2), P.spinner)); ff.scale.set(1.1, 0.95, 1); b.add(ff); parts.fans.push({ g: ff, i: 0, w: 0, k: 0.3, blur: null });
    b.add(canopy(P, 0.42, 0.62, 1.75, [0, 0.42, 3.3], -1.7));
    for (const s of [1, -1]) { const w = grp(); w.scale.x = s;
      w.add(mesh(flat([[0.5, 1.6], [4.75, -2.15], [4.75, -3.25], [0.5, -3.6]], 0.13, 0.04), P.grey2, [0, -0.02, 0]));
      w.add(mesh(flat([[0.35, 5.2], [0.95, 1.6], [0.35, 1.6]], 0.1, 0.03), P.grey));
      w.add(mesh(cyl(0.07, 2.9, 8), P.grey, [4.8, 0, -2.5]));
      const st = mesh(flat([[0.55, -4.7], [2.75, -6.3], [2.75, -7.0], [0.55, -6.9]], 0.1, 0.03), P.grey); st.rotation.z = -0.17; w.add(st);
      const vf = mesh(vert([[-5.2, 0], [-6.4, -0.75], [-6.9, -0.75], [-6.6, 0]], 0.06), P.grey, [0.45, -0.55, 0]); vf.rotation.z = 0.25; w.add(vf);
      for (const u of [1, -1]) { const m = mesh(new T.BoxGeometry(0.7, 0.04, 1.3), P.grey, [0, 0, -0.65]), h = grp([0.95, u * 0.08, -6.25], m); w.add(h); parts.spoilF.push({ h, s: -u * 0.9 }); }
      const nav = lamp(s === 1 ? 0xff2a1f : 0x2aff5a, 0.9); nav.position.set(4.8, 0.05, -2.2); w.add(nav); parts.nav.push(nav);
      b.add(w); }
    b.add(mesh(vert([[-3.0, 0.45], [-6.2, 3.35], [-7.15, 3.35], [-6.75, 0.45]], 0.1), P.grey));
    const ts = lamp(0xffffff, 3); ts.position.set(0, 3.45, -6.7); b.add(ts); parts.strobe.push(ts);
    const nz = nozzle(0.55, 0, P); nz.position.set(0, 0, -L / 2 + 0.25); b.add(nz);
    const hk = grp([0, -0.62, -4.6], mesh(cyl(0.035, 1.9, 6), P.metal, [0, 0, -0.95])); b.add(hk); parts.hook = { h: hk, f: 0, max: 0.5 };
    root.add(gearLeg(0, 2.35, cy - 0.95, 0.24, 1, 0.001, P), gearLeg(1.2, -1.25, cy - 0.6, 0.33, 1, 0.001, P), gearLeg(-1.2, -1.25, cy - 0.6, 0.33, 1, 0.001, P));
    const ll = lamp(0xffffff, 1.6); ll.position.set(0, 1.0, 2.5); root.add(ll); const lb = beam(35, 5); lb.position.copy(ll.position); lb.rotation.x = 0.03; root.add(lb); parts.land.push(ll, lb); parts.taxi.push(ll, lb);
    views = { Overview: { t: [0, cy, 0], r: 26, th: 0.7, ph: 1.44 }, Nozzle: { t: [0, cy, -L / 2 - 0.5], r: 5.5, th: 2.75, ph: 1.42 }, Intake: { t: [0, cy - 0.6, 3.2], r: 4.5, th: 0.3, ph: 1.55 }, Cockpit: { t: [0, cy + 0.6, 3.3], r: 7, th: 0.9, ph: 1.15 }, Top: { t: [0, cy, 0], r: 26, th: 0.001, ph: 0.12 } };
  }
  function buildF18(ac) {
    const P = palette(0x6f7780), L = 17.1, cy = 2.2; dim = { L, r: 0.9, span: 12.3 };
    const b = grp([0, cy, 0]); root.add(b);
    const fb = fighterBody(L * 0.78, 0.8, 1.0, 0.95, P, 0.5); fb.position.z = L * 0.11; b.add(fb);
    b.add(canopy(P, 0.45, 0.66, 2.0, [0, 0.5, 4.4], -1.9));
    const sb = mesh(new T.BoxGeometry(1.0, 0.05, 2.3), P.grey2, [0, 0, -1.15]), sbh = grp([0, 0.72, -3.4], sb); b.add(sbh); parts.spoilF.push({ h: sbh, s: 1.0 });
    b.add(mesh(new T.BoxGeometry(2.3, 0.9, 9.5), P.grey, [0, 0.05, -3.2]));
    for (const s of [1, -1]) { const w = grp(); w.scale.x = s;
      w.add(mesh(cyl(0.55, 9.2, 18), P.grey, [0.62, -0.15, -3.6]));
      w.add(mesh(new T.BoxGeometry(0.75, 0.85, 0.05), P.dark, [1.05, -0.2, 1.05]));
      w.add(mesh(new T.BoxGeometry(0.8, 0.9, 3.2), P.grey, [1.05, -0.2, -0.55]));
      w.add(mesh(flat([[0.45, 5.6], [1.75, 1.3], [0.45, 1.3]], 0.1, 0.03), P.grey, [0, 0.25, 0]));
      w.add(mesh(flat([[1.1, 1.4], [3.6, 0.55], [3.6, -2.0], [1.1, -2.4]], 0.14, 0.04), P.grey2, [0, 0.25, 0]));
      const op = mesh(flat([[0, 0.55], [2.1, -0.15], [2.1, -1.5], [0, -2.0]], 0.12, 0.04), P.grey2), rail = mesh(cyl(0.07, 2.8, 8), P.grey, [2.15, 0, -0.8]), oh = grp([3.6, 0.25, 0], op, rail); w.add(oh); parts.fold.push(oh);
      const nav = lamp(s === 1 ? 0xff2a1f : 0x2aff5a, 0.9); nav.position.set(2.15, 0.05, -0.4); oh.add(nav); parts.nav.push(nav);
      const fm = mesh(new T.BoxGeometry(2.3, 0.07, 0.75), P.grey, [0, 0, -0.375]), fh = grp(null, fm), fp = grp([2.35, 0.22, -2.2], fh); fp.rotation.y = -0.16; w.add(fp); parts.flapsF.push(fh);
      const st = mesh(flat([[0.95, -5.7], [3.2, -7.3], [3.2, -8.2], [0.95, -8.0]], 0.1, 0.03), P.grey, [0, -0.1, 0]); st.rotation.z = -0.03; w.add(st);
      const fin = mesh(vert([[-3.7, 0], [-5.3, 3.3], [-6.5, 3.3], [-6.6, 0]], 0.1), P.grey), fg = grp([1.05, 0.45, 0], fin); fg.rotation.z = -0.35; w.add(fg);
      const stb = lamp(0xffffff, 3); stb.position.set(0, 3.35, -5.9); fg.add(stb); parts.strobe.push(stb);
      const nz = nozzle(0.47, s === 1 ? 0 : 1, P); nz.position.set(0.62 * s, -0.15, -L / 2 + 0.35); b.add(nz);
      b.add(w); }
    const hk = grp([0, -0.6, -5.6], mesh(cyl(0.04, 2.3, 6), P.metal, [0, 0, -1.15])); b.add(hk); parts.hook = { h: hk, f: 0, max: 0.6 };
    const pr = grp([-0.62, 0.35, 5.6], mesh(cyl(0.05, 1.5, 6), P.metal, [0, 0, 0.75]), mesh(new T.SphereGeometry(0.09, 8, 8), P.metal, [0, 0, 1.5])); pr.visible = false; b.add(pr); parts.probe = { h: pr, f: 0 };
    const lbar = grp([0, cy - 1.25, 4.7], mesh(cyl(0.035, 0.9, 6), P.metal, [0, 0, 0.45])); lbar.rotation.x = -1.2; root.add(lbar); parts.lbar = { h: lbar, f: 0 };
    root.add(gearLeg(0, 4.55, cy - 0.9, 0.28, 1, 0.16, P), gearLeg(1.55, -1.6, cy - 0.7, 0.38, 1, 0.001, P), gearLeg(-1.55, -1.6, cy - 0.7, 0.38, 1, 0.001, P));
    const ll = lamp(0xffffff, 1.6); ll.position.set(0, 1.1, 4.7); root.add(ll); const lb = beam(35, 5); lb.position.copy(ll.position); lb.rotation.x = 0.03; root.add(lb); parts.land.push(ll, lb);
    carts(1.2, L * 0.6, cy, true, false);
    views = { Overview: { t: [0, cy, 0], r: 29, th: 0.7, ph: 1.44 }, Nozzles: { t: [0, cy, -L / 2 - 0.5], r: 6.5, th: 2.8, ph: 1.4 }, 'Wing fold': { t: [3, cy + 0.6, -0.5], r: 11, th: 0.5, ph: 1.3 }, Cockpit: { t: [0, cy + 0.7, 4.4], r: 7.5, th: 0.9, ph: 1.15 }, Top: { t: [0, cy, 0], r: 29, th: 0.001, ph: 0.12 } };
  }

  /* ---------- scene ---------- */
  function initScene() {
    R = new T.WebGLRenderer({ antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; pmrem = new T.PMREMGenerator(R);
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.75)'); gr.addColorStop(0.5, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    glowTex = new T.CanvasTexture(c);
    cam = new T.PerspectiveCamera(30, 2, 0.3, 2500);
    const el = R.domElement; let drag = null, armed = false;
    el.addEventListener('pointerdown', e => { armed = true; drag = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); cur = ''; markView(); });
    el.addEventListener('pointermove', e => { if (!drag) return; goal.th -= (e.clientX - drag[0]) * 0.008; goal.ph = clamp(goal.ph - (e.clientY - drag[1]) * 0.006, 0.08, 1.56); drag = [e.clientX, e.clientY]; });
    el.addEventListener('pointerup', () => drag = null); el.addEventListener('pointercancel', () => drag = null);
    el.addEventListener('pointerleave', () => { armed = false; });
    // The wheel only zooms once the user has clicked or dragged in the view; until then it scrolls the page/pane as usual.
    el.addEventListener('wheel', e => { if (!armed) return; e.preventDefault(); goal.r = clamp(goal.r * (e.deltaY > 0 ? 1.12 : 0.89), 1.5, 400); }, { passive: false });
    new ResizeObserver(resize).observe(box);
  }
  function resize() { if (!R || !box.clientWidth) return; R.setSize(box.clientWidth, box.clientHeight, false); cam.aspect = box.clientWidth / box.clientHeight; cam.updateProjectionMatrix(); }
  function groundTex() {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
    if (BP) { g.fillStyle = '#07111c'; g.fillRect(0, 0, 1024, 1024); g.strokeStyle = '#0a1a28'; g.lineWidth = 1; for (let i = 0; i <= 1024; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1024); g.moveTo(0, i); g.lineTo(1024, i); g.stroke(); }
      g.strokeStyle = '#102a3f'; g.lineWidth = 2; for (let i = 0; i <= 1024; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1024); g.moveTo(0, i); g.lineTo(1024, i); g.stroke(); }
      g.strokeStyle = '#4a3a10'; g.lineWidth = 3; g.beginPath(); g.moveTo(512, 0); g.lineTo(512, 1024); g.stroke(); g.strokeStyle = '#1b4460'; g.lineWidth = 2; g.strokeRect(300, 200, 424, 640); return new T.CanvasTexture(c); }
    g.fillStyle = '#6c6e6d'; g.fillRect(0, 0, 1024, 1024);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = 96 + ((x * 37 + y * 91) % 5) * 5; g.fillStyle = `rgb(${v + 6},${v + 7},${v + 5})`; g.fillRect(x * 256 + 2, y * 256 + 2, 252, 252); }
    for (let i = 0; i < 26000; i++) { const v = Math.random() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},0.045)`; g.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2); }
    for (let i = 0; i < 60; i++) { const x = Math.random() * 1024, y = Math.random() * 1024, r = 10 + Math.random() * 46, sg = g.createRadialGradient(x, y, 0, x, y, r); sg.addColorStop(0, 'rgba(30,28,26,0.22)'); sg.addColorStop(1, 'rgba(30,28,26,0)'); g.fillStyle = sg; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    g.strokeStyle = '#4a4c4c'; g.lineWidth = 3; for (let i = 0; i <= 1024; i += 256) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1024); g.moveTo(0, i); g.lineTo(1024, i); g.stroke(); }
    g.strokeStyle = 'rgba(20,20,20,0.35)'; g.lineWidth = 9; for (const x of [470, 554]) { g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, 300, x - 6, 700, x, 1024); g.stroke(); }
    g.strokeStyle = '#1c1c1c'; g.lineWidth = 12; g.beginPath(); g.moveTo(512, 0); g.lineTo(512, 1024); g.stroke(); g.strokeStyle = '#e3b21c'; g.lineWidth = 6; g.beginPath(); g.moveTo(512, 0); g.lineTo(512, 1024); g.stroke();
    return new T.CanvasTexture(c);
  }
  function setTod(i) { tod = clamp(i | 0, 0, TOD.length - 1); i = tod; if (!scene || !hemi) return; const t = BP ? { n: '', bg: 0x050d18, hemi: 1.15, sun: 0.9, sc: 0xcfe8ff } : TOD[i]; if (BP) { scene.background = new T.Color(t.bg); scene.environment = null; R.toneMappingExposure = 1; } else { const k = sky(i); scene.background = k.bg; scene.environment = k.env; R.toneMappingExposure = t.ex; }
    scene.fog = new T.Fog(t.bg, BP ? 250 : 500, BP ? 900 : 2200); hemi.intensity = t.hemi; sun.intensity = t.sun; sun.color.set(t.sc); const b = $('#v3dtod'); if (b) { b.textContent = t.n; b.hidden = BP; } }
  function markView() { $$('#v3dbar [data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === cur)); }
  function setView(n, snap) { const v = views[n]; if (!v) return; cur = n; goal.r = v.r; goal.th = v.th; goal.ph = v.ph; goal.t = new T.Vector3(...v.t); if (snap) { orbit.r = v.r; orbit.th = v.th; orbit.ph = v.ph; orbit.t = goal.t.clone(); } markView(); }

  function load(ac, keep) {
    box = $('#v3d'); if (!T || !box) return false;
    try {
      if (!R) initScene();
      if (R.domElement.parentNode !== box) box.append(R.domElement);
      scene = new T.Scene(); root = new T.Group(); scene.add(root);
      parts = { fans: [], plumes: [], rev: [], flaps: [], slats: [], spoil: [], spoilF: [], flapsF: [], fold: [], noz: [], nav: [], strobe: [], beacon: [], land: [], taxi: [], logo: [], turnoff: [] };
      hemi = new T.HemisphereLight(0xdfeaff, 0x3a3d40, 0.9); sun = new T.DirectionalLight(0xffffff, 1.1); sun.position.set(70, 95, 55); scene.add(hemi, sun);
      if (!BP) { sun.castShadow = true; const sc = sun.shadow.camera, e = ac.style === 'fighter' ? 16 : 62; sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 10; sc.far = 320; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; }
      spot = new T.SpotLight(0xffffff, 0, 220, 0.5, 0.6, 1.2); spot.position.set(0, 4, 20); spot.target.position.set(0, 0, 90); scene.add(spot, spot.target);
      beaconL = new T.PointLight(0xff2a1f, 0, 90, 1.6); beaconL.position.set(0, 12, 0); scene.add(beaconL);
      const gt = groundTex(); gt.wrapS = gt.wrapT = T.RepeatWrapping;
      gt.encoding = T.sRGBEncoding; gt.anisotropy = 16;
      const gnd = new T.Mesh(new T.PlaneGeometry(2400, 2400), BP ? new T.MeshBasicMaterial({ map: gt }) : new T.MeshStandardMaterial({ map: gt, roughness: 0.93, metalness: 0, envMapIntensity: 0.35 })); gnd.receiveShadow = !BP; gt.repeat.set(BP ? 8 : 10, BP ? 8 : 10); gnd.rotation.x = -Math.PI / 2; scene.add(gnd);
      if (ac.id === 'f16') buildF16(ac); else if (ac.id === 'f18') buildF18(ac); else buildAirliner(ac.id, ac);
      $('#v3dbar').innerHTML = Object.keys(views).map(n => `<button data-view="${n}">${n}</button>`).join('') + `<span style="flex:1"></span><button id="v3dstyle" title="Switch between the technical blueprint and the painted model">${BP ? 'REALISTIC' : 'BLUEPRINT'}</button><button id="v3dtod"></button><button id="v3dbig" title="Enlarge the 3D view">EXPAND</button>`;
      setTod(tod); if (keep && orbit.t) markView(); else setView('Overview', true); resize();
      fg = null; const mine = root;
      if (!BP && typeof FGModel !== 'undefined' && FGModel.has(ac.id)) FGModel.attach(ac.id, dim.L, fgProp).then(r => { if (r && root === mine) useModel(r); }).catch(e => console.warn('FlightGear model not used', e));
      stopped = false; run();
      return true;
    } catch (e) { console.error('3D view failed', e); return false; }
  }
  /* Render-loop lifecycle. `stopped` = no aircraft view is shown (hangar); `paused` = tab hidden. */
  let stopped = false, paused = document.hidden;
  const run = () => { cancelAnimationFrame(raf); raf = 0; if (stopped || paused || !R) return; last = performance.now(); raf = requestAnimationFrame(loop); };
  function stop() { stopped = true; cancelAnimationFrame(raf); raf = 0; }
  function pause() { paused = true; cancelAnimationFrame(raf); raf = 0; }
  function resume() { paused = false; run(); }                 // `last` is reset, so there is no time jump
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
  addEventListener('pagehide', pause); addEventListener('pageshow', () => { if (!document.hidden) resume(); });
  const ease = (o, k, to, dt, rate = 2) => { o[k] += clamp(to - o[k], -dt * rate, dt * rate); return o[k]; };

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if ($('#sim').hidden || !Sim.S || !box.clientWidth) return;
    const S = Sim.S, V = Sim.V, sp = Sim.ac.sys.eng.spec, lt = S.lt, t = now / 1000, night = BP || tod > 0 ? 1 : 0.55;
    S.eng.forEach((e, i) => { fgs.rev[i] = (fgs.rev[i] || 0) + clamp((e.rev ? 1 : 0) - (fgs.rev[i] || 0), -dt * 0.6, dt * 0.6); });
    fgs.canopy += clamp((V.canopy === 'CLOSE' ? 0 : 1) - fgs.canopy, -dt * 0.35, dt * 0.35); fgs.hook += clamp((V.hook === 'DN' || V.hook === 'DOWN' ? 1 : 0) - fgs.hook, -dt, dt);
    if (fg) fg.update(dt);
    // rotating machinery
    for (const f of parts.fans) { const e = S.eng[f.i], n = sp.fighter ? e.nc : e.n1; f.w += (n * f.k - f.w) * Math.min(1, dt * 5); f.g.rotation.z -= f.w * dt; if (f.blur) f.blur.material.opacity = clamp((f.w - 9) / 16) * 0.42; }
    for (const p of parts.plumes) { const e = S.eng[p.i], k = e.lit ? clamp(Math.abs(e.thrPct) / 100) : 0; p.m.scale.z = p.len * (0.25 + 0.75 * k); p.m.material.opacity = e.lit ? 0.03 + 0.1 * k : 0; p.m.visible = !e.rev; }
    for (const r of parts.rev) { ease(r, 'f', S.eng[r.i].rev ? 1 : 0, dt, 0.6); r.m.position.z = -r.d * r.f; }
    // high-lift devices and spoilers
    const fl = S.flap, sl = clamp(fl * 3.2);
    for (const f of parts.flaps) { f.h.position.z = f.cf * (1 - 0.9 * fl); f.h.rotation.x = -0.62 * fl; f.h.position.y = -0.25 * fl; }
    for (const s of parts.slats) { s.h.position.z = s.cs * 0.9 * sl; s.h.position.y = -s.cs * 0.4 * sl; s.h.rotation.x = 0.35 * sl; }
    for (const h of parts.spoil) h.rotation.x = 0.85 * S.spd;
    for (const s of parts.spoilF) s.h.rotation.x = s.s * S.spd;
    for (const h of parts.flapsF) h.rotation.x = -0.75 * fl;
    for (const h of parts.fold) h.rotation.z = (S.wing || 0) * 1.72;
    // fighter nozzles and afterburner
    for (const n of parts.noz) { const e = S.eng[n.i], a = lerp(0.42, -0.05, e.noz); for (const p of n.petals) p.rotation.y = a;
      const ab = e.ab || 0, fk = 1 + 0.06 * Math.sin(t * 47) + 0.04 * Math.sin(t * 91); n.f1.visible = n.f2.visible = ab > 0.01; n.f1.scale.set(1 - 0.5 * a, 1 - 0.5 * a, n.Rn * 9 * ab * fk + 0.01); n.f2.scale.set(1, 1, n.Rn * 6 * ab * fk + 0.01);
      n.glow.visible = e.lit; n.glow.scale.setScalar(n.Rn * (1.2 + 7 * ab + 1.2 * e.p)); n.glow.material.opacity = e.lit ? 0.25 + 0.75 * Math.max(ab, e.p * 0.4) : 0; }
    if (parts.canopy) { const c = parts.canopy; ease(c, 'f', V.canopy === 'CLOSE' ? 0 : 1, dt, 0.35); c.pv.rotation.x = -0.75 * c.f; }
    if (parts.hook) { ease(parts.hook, 'f', V.hook === 'DN' || V.hook === 'DOWN' ? 1 : 0, dt, 0.8); parts.hook.h.rotation.x = -parts.hook.max * parts.hook.f; }
    if (parts.probe) { const p = parts.probe; ease(p, 'f', V.probe && V.probe !== 'RETRACT' ? 1 : 0, dt, 0.5); p.h.visible = p.f > 0.01; p.h.rotation.y = -0.5 * p.f; p.h.rotation.x = -0.25 * p.f; p.h.scale.z = 0.2 + 0.8 * p.f; }
    if (parts.lbar) { ease(parts.lbar, 'f', V.launchbar === 'EXTEND' ? 1 : 0, dt, 1); parts.lbar.h.rotation.x = -1.2 + 1.5 * parts.lbar.f; }
    if (parts.rat) { const r = parts.rat, out = V.emerelec === true || V.rat === true; ease(r, 'f', out ? 1 : 0, dt, 0.7); r.g.visible = r.f > 0.01; r.g.rotation.x = Math.PI / 2 * (1 - r.f) * 0.98; if (r.f > 0.9) r.prop.rotation.z += dt * 6; }
    if (parts.apuDoor) { const o = S.apu.st !== 'off' ? 1 : 0; parts.apuDoor.rotation.x += clamp(-0.6 * o - parts.apuDoor.rotation.x, -dt, dt); parts.apuGlow.visible = S.apu.n > 5; parts.apuGlow.material.opacity = S.apu.n / 100 * 0.8; }
    if (parts.gpu) parts.gpu.visible = S.gnd.ext; if (parts.air) parts.air.visible = S.gnd.air;
    // lights
    const set = (arr, on) => arr.forEach(o => o.visible = !!on);
    set(parts.nav, lt.nav); set(parts.strobe, lt.strobe && (t % 1.25) < 0.07); const bc = lt.beacon && ((t + 0.4) % 1.1) < 0.13; set(parts.beacon, bc); beaconL.intensity = bc ? 2.5 * night : 0;
    set(parts.land, lt.land); set(parts.taxi, lt.taxi || (parts.taxi[0] === parts.land[0] && lt.land)); set(parts.logo, lt.logo); set(parts.turnoff, lt.turnoff);
    spot.intensity = (lt.land ? 2.2 : lt.taxi ? 1.1 : 0) * night;
    if (Sim.ac.style !== 'fighter') { const m = root.children[0].children[0].material; m.emissiveIntensity = S.elec.ac ? (BP || tod ? 0.95 : 0.25) : S.elec.dc ? 0.08 : 0; }
    // camera
    orbit.r += (goal.r - orbit.r) * Math.min(1, dt * 5); orbit.th += (goal.th - orbit.th) * Math.min(1, dt * 5); orbit.ph += (goal.ph - orbit.ph) * Math.min(1, dt * 5); orbit.t.lerp(goal.t, Math.min(1, dt * 5));
    cam.position.set(orbit.t.x + orbit.r * Math.sin(orbit.ph) * Math.sin(orbit.th), Math.max(0.4, orbit.t.y + orbit.r * Math.cos(orbit.ph)), orbit.t.z + orbit.r * Math.sin(orbit.ph) * Math.cos(orbit.th));
    cam.lookAt(orbit.t); R.render(scene, cam);
  }

  document.addEventListener('click', e => {
    const v = e.target.closest('#v3dbar [data-view]'); if (v) return setView(v.dataset.view);
    if (e.target.id === 'v3dtod') return setTod((tod + 1) % 3);
    if (e.target.id === 'v3dstyle') { BP = !BP; try { localStorage.setItem('fd_style2', BP ? 'bp' : 'real'); } catch (x) { } const c = cur; load(Sim.ac, true); cur = c; markView(); return; }
    if (e.target.id === 'v3dbig') { $('#extcard').classList.toggle('big'); setTimeout(resize, 30); }
  });
  return { load, stop, pause, resume, setView, setTod, ok: () => !!raf };
})();
