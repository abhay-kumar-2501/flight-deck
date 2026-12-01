'use strict';
/* ============================================================
   FLIGHT DECK — loader for FlightGear aircraft models
   Reads the community-made exterior models in models/<id>/
   (AC3D geometry (*.ac.gz) + FlightGear model XML, GPL-2.0, see
   models/CREDITS.md) and runs their rotate / spin / translate /
   select animations from a property function supplied by the
   3D view, so the real model's fans, flaps, spoilers, reversers
   and nozzles follow the cockpit.
   ============================================================ */
const FGModel = (() => {
  const T = window.THREE;
  const CFG = { a380: 'XML/A380.xml', a350: 'Models/A350XWB-900.xml', b744: 'Models/747-400.xml', b789: 'Models/787-9.xml', f16: 'Models/F-16.xml', f18: 'Models/f18.xml' };
  const SKIP = /flightdeck|cockpit|pushback|goldhofert|services|effects|contrail|lights\/|light-cone|strobe|beacon|armament|stores|weapons|pilot|cabin|smoke|fog|eicas|chute|chock|\/hud|tanker/i;
  /* Files the models refer to that we deliberately do not ship (3DS-only parts, shared engine/ground
     data, cockpit and effect textures). They are skipped before any request is made, so nothing 404s. */
  const NOT_SHIPPED = /\.3ds$|\/engines\/|\/ground\/|cockpit|\/effects\//i;
  const texCache = {};
  const f2a = (x, y, z) => new T.Vector3(x, z, -y);          // FlightGear model axes (x aft, y right, z up) -> AC3D axes
  const kids = (el, n) => el ? [...el.children].filter(c => c.nodeName === n) : [];
  const one = (el, n) => kids(el, n)[0];

  function texture(url) {
    if (/\.rgba?$/i.test(url)) url += '.png';
    if (NOT_SHIPPED.test(url)) return null;
    if (texCache[url]) return texCache[url];
    const t = new T.TextureLoader().load(url, undefined, undefined, () => { t.userData.failed = true; (t.userData.mats || []).forEach(m => { m.map = null; m.needsUpdate = true; }); });
    t.encoding = T.sRGBEncoding; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping; t.userData = { mats: [] };
    return texCache[url] = t;
  }

  /* ---------------- AC3D ---------------- */
  function parseAC(text, base) {
    const L = text.split(/\r?\n/), mats = [], cache = {}; let i = 1;
    for (const ln of L) { if (!ln.startsWith('MATERIAL')) continue; const m = ln.match(/rgb\s+(\S+)\s+(\S+)\s+(\S+)\s+amb\s+\S+\s+\S+\s+\S+\s+emis\s+(\S+)\s+(\S+)\s+(\S+)\s+spec\s+(\S+)\s+\S+\s+\S+\s+shi\s+(\S+)\s+trans\s+(\S+)/);
      mats.push(m ? { rgb: [+m[1], +m[2], +m[3]], emis: [+m[4], +m[5], +m[6]], spec: +m[7], shi: +m[8], trans: +m[9] } : { rgb: [1, 1, 1], emis: [0, 0, 0], spec: 0, shi: 0, trans: 0 }); }
    const material = (mi, tex, name) => {
      const key = mi + '|' + tex; if (cache[key]) return cache[key];
      const m = mats[mi] || mats[0] || { rgb: [1, 1, 1], emis: [0, 0, 0], spec: 0.2, shi: 10, trans: 0 }, glass = m.trans > 0.02;
      const mat = new T.MeshPhysicalMaterial({ color: new T.Color(m.rgb[0], m.rgb[1], m.rgb[2]).convertSRGBToLinear(), roughness: glass ? 0.05 : clamp(0.62 - m.shi / 128 * 0.4 - m.spec * 0.1, 0.22, 0.8), metalness: glass ? 0.6 : 0.12,
        clearcoat: glass ? 1 : tex ? 0.55 : 0.2, clearcoatRoughness: 0.12, envMapIntensity: 0.65, side: T.DoubleSide, transparent: glass, opacity: glass ? Math.max(0.25, 1 - m.trans) : 1, alphaTest: glass ? 0 : 0.08 });
      if (tex) { const t = texture(new URL(tex, base).href); if (t && !t.userData.failed) { mat.map = t; t.userData.mats.push(mat); } }
      return cache[key] = mat;
    };
    function obj() {
      while (i < L.length && !L[i].startsWith('OBJECT')) i++;
      if (i >= L.length) return null;
      i++; const g = new T.Group(), surfs = []; let tex = '', rep = [1, 1], off = [0, 0], crease = 45, verts = null;
      for (;;) {
        const ln = L[i++]; if (ln === undefined) return g;
        const t = ln.trim().split(/\s+/);
        switch (t[0]) {
          case 'name': g.name = ln.trim().slice(5).replace(/"/g, ''); break;
          case 'data': { let n = +t[1]; while (n > 0 && i < L.length) { n -= L[i].length + 1; i++; } break; }
          case 'texture': tex = ln.trim().slice(8).replace(/"/g, ''); break;
          case 'texrep': rep = [+t[1], +t[2]]; break;
          case 'texoff': off = [+t[1], +t[2]]; break;
          case 'loc': g.position.set(+t[1], +t[2], +t[3]); break;
          case 'crease': crease = +t[1]; break;
          case 'numvert': { const n = +t[1]; verts = new Float32Array(n * 3); for (let k = 0; k < n; k++) { const p = L[i++].trim().split(/\s+/); verts[k * 3] = +p[0]; verts[k * 3 + 1] = +p[1]; verts[k * 3 + 2] = +p[2]; } break; }
          case 'numsurf': { const n = +t[1];
            for (let k = 0; k < n; k++) { const flags = parseInt(L[i++].trim().split(/\s+/)[1]); let p = L[i++].trim().split(/\s+/), mat = 0; if (p[0] === 'mat') { mat = +p[1]; p = L[i++].trim().split(/\s+/); }
              const nr = +p[1], refs = []; for (let q = 0; q < nr; q++) { const r = L[i++].trim().split(/\s+/); refs.push(+r[0], +r[1] || 0, +r[2] || 0); }
              if ((flags & 0xF) === 0 && nr >= 3) surfs.push({ mat, refs, n: nr }); }
            break; }
          case 'kids': { if (verts && surfs.length) build(g, verts, surfs, tex, rep, off, crease); const n = +t[1]; for (let k = 0; k < n; k++) { const c = obj(); if (c) g.add(c); } return g; }
        }
      }
    }
    function build(g, verts, surfs, tex, rep, off, crease) {
      const cosC = Math.cos(Math.min(crease, 89) * Math.PI / 180), nv = verts.length / 3, share = Array.from({ length: nv }, () => []);
      const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
      surfs.forEach((s, si) => {            // Newell normal, robust for non-planar polygons
        let nx = 0, ny = 0, nz = 0; for (let k = 0; k < s.n; k++) { const p = s.refs[k * 3] * 3, q = s.refs[((k + 1) % s.n) * 3] * 3; nx += (verts[p + 1] - verts[q + 1]) * (verts[p + 2] + verts[q + 2]); ny += (verts[p + 2] - verts[q + 2]) * (verts[p] + verts[q]); nz += (verts[p] - verts[q]) * (verts[p + 1] + verts[q + 1]); }
        const l = Math.hypot(nx, ny, nz) || 1; s.nx = nx / l; s.ny = ny / l; s.nz = nz / l; for (let k = 0; k < s.n; k++) share[s.refs[k * 3]].push(si);
      });
      const byMat = {};
      for (const s of surfs) {
        const o = byMat[s.mat] || (byMat[s.mat] = { p: [], u: [], n: [] }), nrm = [];
        for (let k = 0; k < s.n; k++) { let x = 0, y = 0, z = 0; for (const j of share[s.refs[k * 3]]) { const f = surfs[j]; if (f.nx * s.nx + f.ny * s.ny + f.nz * s.nz >= cosC) { x += f.nx; y += f.ny; z += f.nz; } } const l = Math.hypot(x, y, z) || 1; nrm.push(x / l, y / l, z / l); }
        for (let k = 1; k < s.n - 1; k++) for (const q of [0, k, k + 1]) { const vi = s.refs[q * 3] * 3; o.p.push(verts[vi], verts[vi + 1], verts[vi + 2]); o.u.push(s.refs[q * 3 + 1] * rep[0] + off[0], s.refs[q * 3 + 2] * rep[1] + off[1]); o.n.push(nrm[q * 3], nrm[q * 3 + 1], nrm[q * 3 + 2]); }
      }
      for (const mi in byMat) { const o = byMat[mi], geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(o.u, 2)); geo.setAttribute('normal', new T.Float32BufferAttribute(o.n, 3));
        const mat = material(+mi, tex, g.name), m = new T.Mesh(geo, mat); m.castShadow = !mat.transparent; m.receiveShadow = true; g.add(m); }
    }
    return obj() || new T.Group();
  }

  /* ---------------- FlightGear model XML ---------------- */
  function resolve(path, dir, home) {
    path = path.trim();
    const m = path.match(/^\/?Aircraft\/[^/]+\/(.+)$/);
    let url = null;
    if (m) url = home + m[1];
    else if (!/^\/?(Models|Aircraft)\//.test(path)) url = new URL(path, dir).href;   // else: shared FlightGear data we do not ship
    return url && !NOT_SHIPPED.test('/' + url.slice(home.length)) ? url : null;
  }
  /** AC3D geometry ships gzip-compressed (*.ac.gz) because GitHub Pages does not compress the .ac type.
      Decompress in the browser; if the server already decoded it (magic bytes absent) just read the text. */
  async function gunzipText(res) {
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf[0] !== 0x1f || buf[1] !== 0x8b) return new TextDecoder().decode(buf);
    if (typeof DecompressionStream === 'undefined') throw new Error('DecompressionStream not supported');
    return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  async function loadAny(url, ctx, overlay) {
    try {
      const isAC = /\.ac$/i.test(url), res = await fetch(isAC ? url + '.gz' : url); if (!res.ok) return null;
      const text = isAC ? await gunzipText(res) : await res.text(), dir = url.slice(0, url.lastIndexOf('/') + 1);
      return /\.xml$/i.test(url) ? await loadXML(text, dir, ctx, overlay) : parseAC(text, dir);
    } catch (e) { console.warn('model part skipped', url, e); return null; }
  }
  async function loadXML(text, dir, ctx, overlay) {
    const root = new DOMParser().parseFromString(text, 'text/xml').documentElement;
    if (!root || root.nodeName !== 'PropertyList') return null;
    const txt = el => {
      if (!el) return '';
      const al = el.getAttribute('alias'), m = al && al.match(/params\/(.+)$/);
      if (m) { for (const src of [overlay, one(root, 'params')]) { let e = src; for (const sg of m[1].split('/')) e = e && one(e, sg); if (e) return e.textContent.trim(); } return ''; }
      return el.textContent.trim();
    };
    const num = (el, n, d = 0) => { const v = parseFloat(txt(one(el, n))); return isNaN(v) ? d : v; };
    const offsets = (g, o) => { if (!o) return; g.position.copy(f2a(num(o, 'x-m'), num(o, 'y-m'), num(o, 'z-m')));
      const q = (ax, deg) => new T.Quaternion().setFromAxisAngle(ax, deg * Math.PI / 180);
      g.quaternion.copy(q(new T.Vector3(0, 1, 0), -num(o, 'heading-deg')).multiply(q(new T.Vector3(0, 0, -1), num(o, 'pitch-deg'))).multiply(q(new T.Vector3(1, 0, 0), -num(o, 'roll-deg')))); };
    const g = new T.Group(), p = txt(one(root, 'path'));
    if (p) { const u = resolve(p, dir, ctx.home), a = u && await loadAny(u, ctx); if (a) g.add(a); }
    for (const m of kids(root, 'model')) {
      const mp = txt(one(m, 'path')); if (!mp || SKIP.test(mp)) continue;
      const u = resolve(mp, dir, ctx.home), sub = u && await loadAny(u, ctx, one(one(m, 'overlay'), 'params')); if (!sub) continue;
      const holder = new T.Group(); offsets(holder, one(m, 'offsets')); holder.add(sub); holder.name = txt(one(m, 'name')); g.add(holder);
    }
    for (const a of kids(root, 'animation')) {
      const type = txt(one(a, 'type')); if (!['rotate', 'spin', 'translate', 'select'].includes(type)) continue;
      const want = new Set(kids(a, 'object-name').map(txt)), targets = []; if (!want.size) continue;
      g.traverse(o => { if (o.name && want.has(o.name)) targets.push(o); });
      if (!targets.length) continue;
      const nm = txt(one(a, 'name'));
      const wr = targets.map(o => { const w = new T.Group(); w.matrixAutoUpdate = false; if (nm) w.name = nm; o.parent.add(w); w.add(o); return w; });
      if (type === 'select') { ctx.anims.push({ type, wr, cond: one(a, 'condition') }); continue; }
      const ax = one(a, 'axis'); let A = new T.Vector3(0, 1, 0), C = new T.Vector3();
      if (ax) { if (one(ax, 'x1-m')) { C = f2a(num(ax, 'x1-m'), num(ax, 'y1-m'), num(ax, 'z1-m')); A = f2a(num(ax, 'x2-m'), num(ax, 'y2-m'), num(ax, 'z2-m')).sub(C); } else A = f2a(num(ax, 'x'), num(ax, 'y'), num(ax, 'z')); }
      if (A.lengthSq() < 1e-9) continue; A.normalize();
      const ce = one(a, 'center'); if (ce) C = f2a(num(ce, 'x-m'), num(ce, 'y-m'), num(ce, 'z-m'));
      const table = kids(one(a, 'interpolation'), 'entry').map(e => [num(e, 'ind'), num(e, 'dep')]).sort((x, y) => x[0] - y[0]);
      ctx.anims.push({ type, wr, prop: txt(one(a, 'property')), f: num(a, 'factor', 1), off: num(a, type === 'translate' ? 'offset-m' : 'offset-deg'), table: table.length > 1 ? table : null,
        min: one(a, 'min-deg') || one(a, 'min-m') ? num(a, type === 'translate' ? 'min-m' : 'min-deg') : -Infinity, max: one(a, 'max-deg') || one(a, 'max-m') ? num(a, type === 'translate' ? 'max-m' : 'max-deg') : Infinity, A, C, ang: 0, last: NaN });
    }
    const outer = new T.Group(); offsets(outer, one(root, 'offsets')); outer.add(g); return outer;
  }

  const lit = s => s === 'true' ? 1 : s === 'false' ? 0 : isNaN(+s) ? s : +s;
  function test(c, P) {
    const n = c.nodeName;
    if (n === 'and') return cond(c, P);
    if (n === 'or') return [...c.children].some(x => test(x, P));
    if (n === 'not') return !cond(c, P);
    if (n === 'property') return !!P(c.textContent.trim());
    if (/equals|than/.test(n)) { const v = [...c.children].map(x => x.nodeName === 'property' ? P(x.textContent.trim()) : lit(x.textContent.trim())), a = v[0], b = v[1];
      return n === 'equals' ? a == b : n === 'not-equals' ? a != b : n === 'greater-than' ? a > b : n === 'less-than' ? a < b : n === 'greater-than-equals' ? a >= b : n === 'less-than-equals' ? a <= b : true; }
    return true;
  }
  function cond(el, P) { for (const c of el.children) if (!test(c, P)) return false; return true; }
  const M1 = T ? new T.Matrix4() : null, M2 = T ? new T.Matrix4() : null;
  function update(ctx, P, dt) {
    for (const a of ctx.anims) {
      if (a.type === 'select') { const v = a.cond ? cond(a.cond, P) : true; for (const w of a.wr) w.visible = v; continue; }
      let x = a.prop ? +P(a.prop) || 0 : 0;
      if (a.type === 'spin') { const fan = /n1|n2|rpm/.test(a.prop); a.ang += (fan ? Math.sign(a.f || 1) * x * 0.32 : clamp(x * a.f * 0.105, -30, 30)) * dt; x = a.ang; }
      else { if (a.table) { const t = a.table; if (x <= t[0][0]) x = t[0][1]; else if (x >= t[t.length - 1][0]) x = t[t.length - 1][1]; else for (let k = 1; k < t.length; k++) if (x <= t[k][0]) { x = t[k - 1][1] + (t[k][1] - t[k - 1][1]) * (x - t[k - 1][0]) / ((t[k][0] - t[k - 1][0]) || 1); break; } } else x = x * a.f + a.off; x = clamp(x, a.min, a.max); }
      if (x === a.last) continue; a.last = x;
      if (a.type === 'translate') M1.makeTranslation(a.A.x * x, a.A.y * x, a.A.z * x);
      else { M1.makeTranslation(a.C.x, a.C.y, a.C.z); M2.makeRotationAxis(a.A, a.type === 'spin' ? x : x * Math.PI / 180); M1.multiply(M2); M2.makeTranslation(-a.C.x, -a.C.y, -a.C.z); M1.multiply(M2); }
      for (const w of a.wr) w.matrix.copy(M1);
    }
  }
  /** visible vertices in world space, sampled */
  function scan(group, fn) {
    const v = new T.Vector3();
    (function walk(o) { if (!o.visible) return; if (o.isMesh) { const p = o.geometry.attributes.position; for (let k = 0; k < p.count; k += 2) { v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld); fn(v); } } for (const c of o.children) walk(c); })(group);
  }
  /** load, run the animations once, then scale/shift so the nose is at +L/2, wheels on the ground, centred */
  async function attach(id, L, P) {
    if (!T || !CFG[id]) return null;
    const home = new URL(`models/${id}/`, location.href).href, ctx = { anims: [], home };
    const model = await loadAny(home + CFG[id], ctx); if (!model) return null;
    const group = new T.Group(); group.rotation.y = Math.PI / 2; group.add(model);
    update(ctx, P, 0);
    const box = () => { group.updateMatrixWorld(true); const b = new T.Box3(); scan(group, v => b.expandByPoint(v)); return b; };
    let b = box(); if (b.isEmpty()) return null;
    const len = b.max.z - b.min.z; if (Math.abs(len - L) / L > 0.05) { group.scale.setScalar(L / len); b = box(); }
    group.position.set(-(b.max.x + b.min.x) / 2, -b.min.y, L / 2 - b.max.z); group.updateMatrixWorld(true);
    const pts = { left: new T.Vector3(-1e9, 0, 0), right: new T.Vector3(1e9, 0, 0), tail: new T.Vector3(0, 0, 1e9), top: new T.Vector3(0, -1e9, 0) };
    scan(group, v => { if (v.x > pts.left.x) pts.left.copy(v); if (v.x < pts.right.x) pts.right.copy(v); if (v.z < pts.tail.z) pts.tail.copy(v); if (v.y > pts.top.y) pts.top.copy(v); });
    const rc = new T.Raycaster();
    const ray = (o, d) => { rc.set(new T.Vector3(...o), new T.Vector3(...d).normalize()); const h = rc.intersectObject(group, true).find(x => { for (let q = x.object; q; q = q.parent) if (!q.visible) return false; return true; }); return h ? h.point : null; };
    return { group, ctx, pts, ray, size: b.getSize(new T.Vector3()), update: (dt) => update(ctx, P, dt) };
  }
  return { attach, has: id => !!CFG[id] };
})();
