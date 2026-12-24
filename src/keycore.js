/* Keychain Designer core: font -> polygons -> watertight prisms -> multi-color 3MF.
   Works in the browser (globals) and in Node (require) so the same code is tested. */
(function (root) {
  const NODE = typeof module !== 'undefined' && module.exports;
  const ClipperLib = NODE ? require('clipper-lib') : root.ClipperLib;
  const earcut = NODE ? require('earcut') : root.earcut;
  const fflate = NODE ? require('fflate') : root.fflate;
  const SC = 1000; // clipper integer scale (1 unit = 1 micron)

  // ---------- font outlines ----------
  function glyphContours(font, text, sizeMm, spacingEm) {
    const path = font.getPath(text, 0, 0, sizeMm, { kerning: true, letterSpacing: spacingEm || 0 });
    const contours = []; let cur = null, px = 0, py = 0;
    const seg = (len) => Math.max(3, Math.min(24, Math.ceil(len / 0.25)));
    for (const c of path.commands) {
      if (c.type === 'M') { if (cur && cur.length > 2) contours.push(cur); cur = [[c.x, -c.y]]; px = c.x; py = c.y; }
      else if (c.type === 'L') { cur.push([c.x, -c.y]); px = c.x; py = c.y; }
      else if (c.type === 'Q') {
        const n = seg(Math.hypot(c.x - px, c.y - py) + Math.hypot(c.x1 - px, c.y1 - py));
        for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t;
          cur.push([u * u * px + 2 * u * t * c.x1 + t * t * c.x, -(u * u * py + 2 * u * t * c.y1 + t * t * c.y)]); }
        px = c.x; py = c.y;
      } else if (c.type === 'C') {
        const n = seg(Math.hypot(c.x1 - px, c.y1 - py) + Math.hypot(c.x2 - c.x1, c.y2 - c.y1) + Math.hypot(c.x - c.x2, c.y - c.y2));
        for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t;
          cur.push([u*u*u*px + 3*u*u*t*c.x1 + 3*u*t*t*c.x2 + t*t*t*c.x, -(u*u*u*py + 3*u*u*t*c.y1 + 3*u*t*t*c.y2 + t*t*t*c.y)]); }
        px = c.x; py = c.y;
      } else if (c.type === 'Z') { if (cur && cur.length > 2) contours.push(cur); cur = null; }
    }
    if (cur && cur.length > 2) contours.push(cur);
    return contours;
  }

  // ---------- clipper helpers ----------
  const toC = (cs) => cs.map(c => c.map(([x, y]) => ({ X: Math.round(x * SC), Y: Math.round(y * SC) })));
  function bool(type, a, b, fill) {
    const c = new ClipperLib.Clipper(); const out = new ClipperLib.Paths();
    const ft = fill === 'nz' ? ClipperLib.PolyFillType.pftNonZero : ClipperLib.PolyFillType.pftNonZero;
    c.AddPaths(a, ClipperLib.PolyType.ptSubject, true);
    if (b && b.length) c.AddPaths(b, ClipperLib.PolyType.ptClip, true);
    c.Execute(type, out, ft, ft); return out;
  }
  const union = (a, b) => bool(ClipperLib.ClipType.ctUnion, a, b || [], 'nz');
  const diff = (a, b) => bool(ClipperLib.ClipType.ctDifference, a, b, 'nz');
  function offset(paths, mm) {
    const co = new ClipperLib.ClipperOffset(2, 0.02 * SC); const out = new ClipperLib.Paths();
    co.AddPaths(paths, ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
    co.Execute(out, mm * SC); return out;
  }
  function circle(cx, cy, r, n) { n = n || 64; const p = [];
    for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return p; }
  function hull(pts) {
    pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function bounds(paths) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const p of paths) for (const q of p) { a = Math.min(a, q.X); b = Math.min(b, q.Y); c = Math.max(c, q.X); d = Math.max(d, q.Y); }
    return { minX: a / SC, minY: b / SC, maxX: c / SC, maxY: d / SC }; }
  const area = (paths) => paths.reduce((s, p) => s + ClipperLib.Clipper.Area(p), 0) / SC / SC;

  // polygons with holes from clipper paths (via PolyTree)
  function polys(paths) {
    const c = new ClipperLib.Clipper(); const tree = new ClipperLib.PolyTree(); c.StrictlySimple = true;
    // shrink 5 microns so pinch points that merely touch come apart (keeps every solid manifold)
    paths = offset(paths, -0.005);
    c.AddPaths(ClipperLib.Clipper.CleanPolygons(paths, 2), ClipperLib.PolyType.ptSubject, true);
    c.Execute(ClipperLib.ClipType.ctUnion, tree, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
    const res = [];
    const fix = (p, wantPos) => { const q = p.map(v => [v.X / SC, v.Y / SC]); return (ClipperLib.Clipper.Area(p) > 0) === wantPos ? q : q.reverse(); };
    const walk = (node) => {
      for (const o of node.Childs()) {
        const op = o.Contour(); if (op.length < 3 || Math.abs(ClipperLib.Clipper.Area(op)) < 0.01 * SC * SC) continue;
        const holes = o.Childs().map(h => h.Contour()).filter(h => h.length >= 3 && Math.abs(ClipperLib.Clipper.Area(h)) > 0.0005 * SC * SC);
        res.push({ outer: fix(op, true), holes: holes.map(h => fix(h, false)) });
        for (const h of o.Childs()) walk(h);
      }
    };
    walk(tree); return res;
  }

  // ---------- extrusion: closed, consistently wound prisms ----------
  function extrude(paths, z0, z1, mesh) {
    mesh = mesh || { v: [], t: [] };
    for (const pg of polys(paths)) {
      const rings = [pg.outer].concat(pg.holes); const flat = [], holeIdx = []; const vb = [], vt = [];
      for (const r of rings) {
        if (r !== pg.outer) holeIdx.push(flat.length / 2);
        const s = vb.length;
        for (const [x, y] of r) { flat.push(x, y); vb.push(mesh.v.length); mesh.v.push([x, y, z0]); vt.push(mesh.v.length); mesh.v.push([x, y, z1]); }
        const n = r.length;
        for (let i = 0; i < n; i++) { const a = s + i, b = s + (i + 1) % n;
          mesh.t.push([vb[a], vb[b], vt[b]], [vb[a], vt[b], vt[a]]); }
      }
      const tri = earcut(flat, holeIdx.length ? holeIdx : null, 2);
      for (let i = 0; i < tri.length; i += 3) {
        let [a, b, c] = [tri[i], tri[i + 1], tri[i + 2]];
        const sa = (flat[2*b] - flat[2*a]) * (flat[2*c+1] - flat[2*a+1]) - (flat[2*b+1] - flat[2*a+1]) * (flat[2*c] - flat[2*a]);
        if (sa < 0) [b, c] = [c, b];
        mesh.t.push([vt[a], vt[b], vt[c]], [vb[a], vb[c], vb[b]]);
      }
    }
    return mesh;
  }

  // ---------- one key tag ----------
  const DEFAULTS = {
    text: 'Tilley', textHeight: 12, spacing: 0.02,
    shape: 'hug',          // hug | rect
    pad: 2.5, corner: 4,
    baseT: 3.0,
    letters: 'raised',     // raised | flush
    letterH: 0.6,
    outline: 'flush',      // flush | raised | none
    outlineW: 1.0, inlay: 0.6,
    ring: 'left',          // left | right | top | none
    holeD: 5, ringWall: 2.5,
  };

  function buildTag(font, o) {
    o = Object.assign({}, DEFAULTS, o);
    const L0 = union(toC(glyphContours(font, o.text || ' ', 100, o.spacing)));
    if (!L0.length) throw new Error('No letters to build');
    // scale so total letter height = textHeight
    const b0 = bounds(L0); const k = o.textHeight / (b0.maxY - b0.minY);
    let L = union(L0.map(p => p.map(q => ({ X: Math.round(q.X * k), Y: Math.round(q.Y * k) }))));
    const lb = bounds(L);
    const w = o.outline === 'none' ? 0 : o.outlineW;
    const pad = Math.max(o.pad, w + 0.8);
    let S;
    if (o.shape === 'rect') {
      const r = Math.min(o.corner, (lb.maxY - lb.minY) / 2 + pad - 0.1);
      const x0 = lb.minX - pad + r, x1 = lb.maxX + pad - r, y0 = lb.minY - pad + r, y1 = lb.maxY + pad - r;
      S = offset(toC([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]), Math.max(r, 0.01));
    } else S = offset(L, pad);
    let hole = null; const rh = o.holeD / 2, R = rh + o.ringWall;
    if (o.ring !== 'none') {
      const clr = Math.max(o.ringWall, w + 0.8);
      const sb = bounds(S); let cx, cy, keep;
      const midY = (lb.minY + lb.maxY) / 2;
      if (o.ring === 'left') { cx = lb.minX - clr - rh; cy = midY; keep = q => q[0] < lb.minX + 2.2 * R; }
      else if (o.ring === 'right') { cx = lb.maxX + clr + rh; cy = midY; keep = q => q[0] > lb.maxX - 2.2 * R; }
      else { cx = (lb.minX + lb.maxX) / 2; cy = lb.maxY + clr + rh; keep = q => q[1] > lb.maxY - 2.2 * R && Math.abs(q[0] - cx) < 3 * R; }
      if (o.shape === 'rect') { // tab sits just outside the rectangle edge
        if (o.ring === 'left') cx = Math.min(cx, sb.minX + rh * 0.2); else if (o.ring === 'right') cx = Math.max(cx, sb.maxX - rh * 0.2); else cy = Math.max(cy, sb.maxY - rh * 0.2);
      }
      const pts = S.flatMap(p => p.map(q => [q.X / SC, q.Y / SC])).filter(keep).concat(circle(cx, cy, R, 72));
      S = union(S, offset(toC([hull(pts)]), 0.0));
      hole = toC([circle(cx, cy, rh, 64)]);
      S = diff(S, hole);
    }
    const T = o.baseT, d = Math.min(o.inlay, T - 0.4), h = o.letterH;
    // each piece is its own closed solid; pieces of one color share an extruder
    const pieces = []; const add = (color, name, paths, z0, z1) => { const m = extrude(paths, z0, z1); if (m.t.length) pieces.push({ color, name, mesh: m }); };
    let inner = S, band = [];
    if (w > 0) { inner = offset(S, -w); band = diff(S, inner); }
    const flushL = o.letters === 'flush';
    const fo = o.outline === 'flush' && w > 0;
    const top = fo ? T - d : (flushL ? T - Math.min(o.letterH, T - 0.4) : T); // z where the top layer starts
    add('base', 'base', S, 0, top);
    if (top < T) {
      let topRegion = fo ? inner : S;
      if (flushL) topRegion = diff(topRegion, L);
      add('base', 'base_top', topRegion, top, T);
      if (fo) add('outline', 'outline', band, top, T);
    }
    if (o.outline === 'raised' && w > 0) add('outline', 'outline', band, T, T + h);
    if (flushL) add('letters', 'letters', L, top, T); else add('letters', 'letters', L, T, T + h);
    const sb = bounds(S);
    const warnings = [];
    if (o.ring !== 'none' && o.ringWall < 2) warnings.push('Ring wall under 2 mm may snap.');
    if (T < 2) warnings.push('Base under 2 mm is flimsy.');
    if (o.textHeight < 6) warnings.push('Letters under 6 mm lose detail.');
    return { pieces, size: [sb.maxX - sb.minX, sb.maxY - sb.minY, (o.letters === 'raised' || o.outline === 'raised') ? T + h : T], bounds: sb, warnings };
  }

  // ---------- 3MF (Orca / Flash Studio style with per-part extruders) ----------
  const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  function meshXml(m, dx, dy) {
    const f = n => (Math.round(n * 1e4) / 1e4).toString();
    let s = '<mesh><vertices>';
    for (const [x, y, z] of m.v) s += `<vertex x="${f(x + dx)}" y="${f(y + dy)}" z="${f(z)}"/>`;
    s += '</vertices><triangles>';
    for (const [a, b, c] of m.t) s += `<triangle v1="${a}" v2="${b}" v3="${c}"/>`;
    return s + '</triangles></mesh>';
  }
  // tags: [{name, result}], colors: {base:{hex,slot},letters:{..},outline:{..}}
  function make3MF(tags, colors, bed) {
    bed = bed || { x: 110, y: 110 };
    const order = ['base', 'letters', 'outline'];
    const mats = order.map(k => `<base name="${k}" displaycolor="${colors[k].hex.toUpperCase()}FF"/>`).join('');
    let objs = '', items = '', cfg = '', id = 1;
    const gap = 4; const totalH = tags.reduce((s, t) => s + t.result.size[1], 0) + gap * (tags.length - 1);
    let y = bed.y + totalH / 2;
    tags.forEach((tg, ti) => {
      const r = tg.result, b = r.bounds; const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
      const ty = y - r.size[1] / 2; y -= r.size[1] + gap;
      const used = r.pieces;
      const ids = [];
      used.forEach(p => { objs += `<object id="${id}" type="model" name="${esc(p.name)}" pid="1" pindex="${order.indexOf(p.color)}">${meshXml(p.mesh, -cx, -cy)}</object>`; ids.push(id++); });
      const pidd = id++;
      const nm = esc(tg.name.replace(/[^A-Za-z0-9_-]+/g, '_') + '_keytag');
      objs += `<object id="${pidd}" type="model" name="${nm}"><components>${ids.map(i => `<component objectid="${i}"/>`).join('')}</components></object>`;
      items += `<item objectid="${pidd}" transform="1 0 0 0 1 0 0 0 1 ${bed.x} ${ty.toFixed(3)} 0"/>`;
      cfg += `  <object id="${pidd}">\n    <metadata key="name" value="${nm}"/>\n    <metadata key="extruder" value="${colors.base.slot}"/>\n`;
      used.forEach((p, i) => { cfg += `    <part id="${ids[i]}" subtype="normal_part">\n      <metadata key="name" value="${p.name}"/>\n      <metadata key="extruder" value="${colors[p.color].slot}"/>\n    </part>\n`; });
      cfg += '  </object>\n';
    });
    const model = '<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">' +
      `<metadata name="Title">Key tags</metadata><metadata name="Application">Keychain Designer</metadata><resources><basematerials id="1">${mats}</basematerials>${objs}</resources><build>${items}</build></model>`;
    const files = {
      '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>',
      '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
      '3D/3dmodel.model': model,
      'Metadata/model_settings.config': '<?xml version="1.0" encoding="UTF-8"?>\n<config>\n' + cfg + '</config>\n',
    };
    const z = {}; for (const k in files) z[k] = fflate.strToU8(files[k]);
    return fflate.zipSync(z, { level: 6 });
  }

  const inter = (a, b) => bool(ClipperLib.ClipType.ctIntersection, a, b, 'nz');
  // geometry helpers are shared with the Badge Designer (badge/)
  const api = { buildTag, make3MF, DEFAULTS, glyphContours, union, diff, inter, offset, extrude, bounds, area, toC, circle };
  if (NODE) module.exports = api; else root.KeyCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
