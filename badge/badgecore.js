/* Badge Designer core: photo -> four print colors -> flat color inlays in the badge back -> 3MF.
   2D work is in "viewer" coordinates (x to the right, y up, looking at the back).
   The back prints face down, so x is flipped when solids are made. */
(function (root) {
  const K = root.KeyCore, SC = 1000;
  const EMPTY = 255;

  // ---------- color ----------
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
  const lf = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  function lab(r, g, b) {
    r = LIN[r]; g = LIN[g]; b = LIN[b];
    const x = lf((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = lf(0.2126 * r + 0.7152 * g + 0.0722 * b), z = lf((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }

  // three box blurs stand in for a gaussian
  function blur(src, W, H, r) {
    r = Math.max(1, Math.round(r)); let a = src, b = new Float32Array(W * H);
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < H; y++) { let s = 0; const o = y * W;
        for (let x = -r; x <= r; x++) s += a[o + Math.min(W - 1, Math.max(0, x))];
        for (let x = 0; x < W; x++) { b[o + x] = s / (2 * r + 1); s += a[o + Math.min(W - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
      const c = new Float32Array(W * H);
      for (let x = 0; x < W; x++) { let s = 0;
        for (let y = -r; y <= r; y++) s += b[Math.min(H - 1, Math.max(0, y)) * W + x];
        for (let y = 0; y < H; y++) { c[y * W + x] = s / (2 * r + 1); s += b[Math.min(H - 1, y + r + 1) * W + x] - b[Math.max(0, y - r) * W + x]; } }
      a = c;
    }
    return a;
  }

  /* rgba: photo already drawn in its place on the art frame. Returns a label per pixel:
     0-3 = color number, 255 = nothing there. */
  function posterize(rgba, W, H, ppm, palette, o) {
    const n = W * H, inside = new Uint8Array(n), soft = new Float32Array(n);
    let L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (rgba[i * 4 + 3] < 128) continue;
      inside[i] = 1; soft[i] = 1;
      const q = lab(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]); L[i] = q[0]; A[i] = q[1]; B[i] = q[2];
    }
    const wt = r => { const w = blur(soft, W, H, r); return f => { const b = blur(f, W, H, r); for (let i = 0; i < n; i++) b[i] = w[i] > 1e-3 ? b[i] / w[i] : 0; return b; }; };
    const s1 = wt(o.smooth * ppm); L = s1(L); A = s1(A); B = s1(B);
    // stretch so the darkest and brightest parts of this photo use the whole range
    const hist = new Uint32Array(101); let cnt = 0;
    for (let i = 0; i < n; i++) if (inside[i]) { hist[Math.max(0, Math.min(100, Math.round(L[i])))]++; cnt++; }
    if (!cnt) return new Uint8Array(n).fill(EMPTY);
    let lo = 0, hi = 100, c = 0; for (; lo < 100 && (c += hist[lo]) < cnt * 0.02; lo++); c = 0; for (; hi > 0 && (c += hist[hi]) < cnt * 0.04; hi--);
    const span = Math.max(25, hi - lo), base = wt(1.6 * ppm)(L);
    const pal = palette.map(h => lab(...hex(h))), score = pal.map(() => new Float32Array(n));
    const lab8 = new Uint8Array(n).fill(EMPTY);
    for (let i = 0; i < n; i++) { if (!inside[i]) continue;
      let l = (L[i] + o.contrast * (L[i] - base[i]) - lo) / span * 92 + 4 + o.bright;
      l = Math.max(0, Math.min(100, l)); let best = 0, bd = 1e9;
      for (let k = 0; k < pal.length; k++) { const p = pal[k], d = (l - p[0]) ** 2 + 0.8 * ((A[i] * 1.15 - p[1]) ** 2 + (B[i] * 1.15 - p[2]) ** 2); if (d < bd) { bd = d; best = k; } }
      lab8[i] = best;
    }
    return clean(lab8, W, H, ppm, pal.length, o.detail);
  }

  // majority vote, then absorb islands too small for a 0.4 mm nozzle
  function clean(lb, W, H, ppm, nc, detail) {
    const n = W * H;
    const vote = r => { const best = new Float32Array(n).fill(-1), out = new Uint8Array(n).fill(EMPTY);
      for (let k = 0; k < nc; k++) { const m = new Float32Array(n); let any = false; for (let i = 0; i < n; i++) if (lb[i] === k) { m[i] = 1; any = true; } if (!any) continue;
        const b = blur(m, W, H, r); for (let i = 0; i < n; i++) if (lb[i] !== EMPTY && b[i] > best[i]) { best[i] = b[i]; out[i] = k; } }
      lb = out; };
    vote(detail * 0.3 * ppm);
    for (let pass = 0; pass < 2; pass++) {
      const seen = new Uint8Array(n), st = new Int32Array(n), min = 0.7 * detail * ppm * ppm;
      for (let s = 0; s < n; s++) { if (seen[s] || lb[s] === EMPTY) continue;
        const k = lb[s], near = [0, 0, 0, 0]; let e = 0, h = 0; st[e++] = s; seen[s] = 1;
        while (h < e) { const i = st[h++], x = i % W;
          for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) { if (j < 0 || j >= n) continue;
            if (lb[j] === k) { if (!seen[j]) { seen[j] = 1; st[e++] = j; } } else if (lb[j] !== EMPTY) near[lb[j]]++; } }
        if (e < min) { let m = near.indexOf(Math.max(...near)); if (near[m] === 0) m = k; for (let q = 0; q < e; q++) lb[st[q]] = m; }
      }
      vote(0.12 * ppm);
    }
    return lb;
  }

  // ---------- raster -> smooth polygons (marching squares) ----------
  function trace(mask, W, H, ppm, frame) {
    const w = W + 4, h = H + 4; let f = new Float32Array(w * h);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) f[(y + 2) * w + x + 2] = 1;
    f = blur(f, w, h, 1);
    for (let x = 0; x < w; x++) f[x] = f[(h - 1) * w + x] = 0; for (let y = 0; y < h; y++) f[y * w] = f[y * w + w - 1] = 0;
    const next = new Map(), T = 0.5;
    const P = (id) => { const hz = id % 2 === 0, i = id >> 1, x = i % w, y = (i - x) / w, a = f[i], b = f[hz ? i + 1 : i + w], t = (T - a) / (b - a);
      return [frame[0] + ((hz ? x + t : x) - 1.5) / ppm, frame[3] - ((hz ? y : y + t) - 1.5) / ppm]; };
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
      const i = y * w + x, a = f[i] > T, b = f[i + 1] > T, c = f[i + w + 1] > T, d = f[i + w] > T, k = a * 8 + b * 4 + c * 2 + d * 1;
      if (k === 0 || k === 15) continue;
      const t = i * 2, l = i * 2 + 1, r = (i + 1) * 2 + 1, m = (i + w) * 2; // edges: top, left, right, bottom
      const go = (p, q) => next.set(p, q); // inside kept on one side
      switch (k) { case 1: go(m, l); break; case 2: go(r, m); break; case 3: go(r, l); break; case 4: go(t, r); break; case 6: go(t, m); break; case 7: go(t, l); break;
        case 8: go(l, t); break; case 9: go(m, t); break; case 11: go(r, t); break; case 12: go(l, r); break; case 13: go(m, r); break; case 14: go(l, m); break;
        case 5: go(t, r); go(m, l); break; case 10: go(l, t); go(r, m); break; }
    }
    const out = [];
    for (const s of next.keys()) { if (!next.has(s)) continue; const p = []; let e = s;
      while (next.has(e)) { const q = next.get(e); next.delete(e); p.push(P(e)); e = q; }
      if (p.length > 5) out.push(simplify(p, 0.018)); }
    const c = K.toC(out.filter(p => p.length > 2));
    // outer rings must run counter-clockwise for the non-zero fill rule
    return K.area(c) < 0 ? c.map(p => p.reverse()) : c;
  }
  function simplify(p, tol) { // Douglas-Peucker on a closed ring
    let far = 0, fd = 0; p.forEach((q, i) => { const d = Math.hypot(q[0] - p[0][0], q[1] - p[0][1]); if (d > fd) { fd = d; far = i; } });
    const run = pts => { const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
      while (st.length) { const [a, b] = st.pop(); const [x0, y0] = pts[a], [x1, y1] = pts[b], L = Math.hypot(x1 - x0, y1 - y0) || 1e-9; let m = 0, mi = -1;
        for (let i = a + 1; i < b; i++) { const d = Math.abs((x1 - x0) * (y0 - pts[i][1]) - (x0 - pts[i][0]) * (y1 - y0)) / L; if (d > m) { m = d; mi = i; } }
        if (m > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
      return pts.filter((_, i) => keep[i]); };
    const a = run(p.slice(0, far + 1)), b = run(p.slice(far).concat([p[0]])); return a.slice(0, -1).concat(b.slice(0, -1));
  }

  // ---------- text ----------
  function textPaths(font, t) {
    const raw = K.union(K.toC(K.glyphContours(font, t.text, 100, 0.02))); if (!raw.length) return [];
    const b = K.bounds(raw); let k = t.size / (b.maxY - b.minY); const w = (b.maxX - b.minX) * k; if (w > t.maxW) k *= t.maxW / w;
    const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
    return K.union(raw.map(p => p.map(q => ({ X: Math.round((q.X - cx * SC) * k + t.x * SC), Y: Math.round((q.Y - cy * SC) * k + t.y * SC) }))));
  }

  const flip = ps => ps.map(p => p.map(q => ({ X: -q.X, Y: q.Y })).reverse());
  const view = ps => flip(K.toC(ps));

  /* art: {labels,W,H,ppm} or null, texts: [{paths,color}], base: color number of the holder.
     Returns regions[color] = clipper paths, viewer coordinates. */
  function regions(holder, art, texts, base, frame) {
    let zone = view(holder.layers[0].paths); for (const l of holder.layers) zone = K.inter(zone, view(l.paths));
    zone = K.offset(zone, -0.9);
    const reg = [[], [], [], []]; let used = [];
    for (const t of texts) { const p = K.inter(t.paths, zone); if (t.color !== base) reg[t.color] = K.union(reg[t.color], K.diff(p, used)); used = K.union(used, K.offset(t.paths, 0.7)); }
    if (art) {
      const m = new Uint8Array(art.labels.length), count = [0, 0, 0, 0]; let any = false;
      for (let i = 0; i < m.length; i++) if (art.labels[i] !== EMPTY) { m[i] = 1; any = true; count[art.labels[i]]++; }
      if (any) {
        const all = K.diff(K.inter(trace(m, art.W, art.H, art.ppm, frame), zone), used);
        // the most common color takes whatever the others leave, so no hairline gaps open up between them
        const order = [0, 1, 2, 3].filter(c => count[c]).sort((a, b) => count[a] - count[b]); let done = [];
        order.forEach((c, i) => {
          let p = i === order.length - 1 ? all : K.inter(trace(m.map((_, j) => art.labels[j] === c ? 1 : 0), art.W, art.H, art.ppm, frame), all);
          p = K.diff(p, done); const r = i < order.length - 1 ? 0.1 : 0.05; p = K.inter(K.offset(K.offset(p, -r), r), p); // drops threads too thin to print
          done = K.union(done, p); if (c !== base) reg[c] = K.union(reg[c], p);
        });
      }
    }
    return reg;
  }

  // ---------- solids ----------
  function solids(holder, reg, base) {
    const out = []; let all = []; reg.forEach(r => { all = K.union(all, r); }); const allF = flip(all);
    const add = (color, name, mesh) => { if (mesh.t.length) out.push({ color, name, mesh }); };
    const arr = m => ({ v: Array.from({ length: m.v.length / 3 }, (_, i) => m.v.slice(i * 3, i * 3 + 3)), t: Array.from({ length: m.t.length / 3 }, (_, i) => m.t.slice(i * 3, i * 3 + 3)) });
    holder.layers.forEach((l, i) => add(base, 'Back layer ' + (i + 1), K.extrude(K.diff(K.toC(l.paths), allF), l.z0, l.z1)));
    if (holder.top) add(base, 'Holder', arr(holder.top)); // left out of the customer page
    const z1 = holder.layers[holder.layers.length - 1].z1;
    reg.forEach((r, c) => { if (r.length) add(c, 'Picture color ' + (c + 1), K.extrude(flip(r), 0, z1)); });
    (holder.parts || []).forEach(p => { add(base, p.name, arr(p)); out[out.length - 1].extra = true; });
    return out;
  }

  // ---------- 3MF project, same structure as the files Flash Studio saves ----------
  const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  function make3MF(holder, parts, colors, title, thumb) {
    const f = n => (Math.round(n * 1e4) / 1e4).toString();
    let objs = '', comps = '', cfg = ''; const wrap = parts.length + 1, file = '/3D/Objects/badge_1.model';
    const ns = 'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p"';
    const uu = (a, i) => `${a}${String(i).padStart(4, '0')}-81cb-4c03-9d28-80fed5dfa1dc`;
    parts.forEach((p, i) => { const id = i + 1, s = [];
      for (const v of p.mesh.v) s.push(`<vertex x="${f(v[0])}" y="${f(v[1])}" z="${f(v[2])}"/>`);
      s.push('</vertices><triangles>'); for (const t of p.mesh.t) s.push(`<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`);
      objs += `<object id="${id}" p:UUID="${uu('0001', id)}" type="model"><mesh><vertices>${s.join('')}</triangles></mesh></object>`;
      comps += `<component p:path="${file}" objectid="${id}" p:UUID="${uu('0002', id)}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`;
      cfg += `    <part id="${id}" subtype="normal_part">\n      <metadata key="name" value="${esc(p.name)}"/>\n      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>\n      <metadata key="extruder" value="${colors[p.color].slot}"/>\n    </part>\n`; });
    const head = '<?xml version="1.0" encoding="UTF-8"?>\n', T = esc(title), base = parts[0].color;
    const st = JSON.parse(JSON.stringify(holder.settings)); colors.forEach(c => { st.filament_colour[c.slot - 1] = c.hex.toUpperCase(); });
    const rel = (t, i) => `<Relationship Target="${t}" Id="rel-${i}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>`;
    const rels = b => `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${b}</Relationships>`;
    const S = root.fflate.strToU8;
    const z = {
      '[Content_Types].xml': S(`${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="png" ContentType="image/png"/></Types>`),
      '_rels/.rels': S(rels(rel('/3D/3dmodel.model', 1) + (thumb ? '<Relationship Target="/Metadata/plate_1.png" Id="rel-2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail"/>' : ''))),
      '3D/_rels/3dmodel.model.rels': S(rels(rel(file, 1))),
      '3D/3dmodel.model': S(`${head}<model unit="millimeter" xml:lang="en-US" ${ns}><metadata name="Application">BambuStudio-02.06.00.51</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Title">${T}</metadata><resources><object id="${wrap}" p:UUID="${uu('0003', 1)}" type="model"><components>${comps}</components></object></resources><build p:UUID="${uu('0004', 1)}"><item objectid="${wrap}" p:UUID="${uu('0005', 1)}" transform="1 0 0 0 1 0 0 0 1 ${f(holder.place[0])} ${f(holder.place[1])} 0" printable="1"/></build></model>`),
      '3D/Objects/badge_1.model': S(`${head}<model unit="millimeter" xml:lang="en-US" ${ns}><metadata name="BambuStudio:3mfVersion">1</metadata><resources>${objs}</resources><build/></model>`),
      'Metadata/project_settings.config': S(JSON.stringify(st, null, 1)),
      'Metadata/model_settings.config': S(`${head}<config>\n  <object id="${wrap}">\n    <metadata key="name" value="${T}"/>\n    <metadata key="extruder" value="${colors[base].slot}"/>\n${cfg}  </object>\n  <plate>\n    <metadata key="plater_id" value="1"/>\n    <metadata key="plater_name" value=""/>\n    <metadata key="locked" value="false"/>\n${thumb ? '    <metadata key="thumbnail_file" value="Metadata/plate_1.png"/>\n' : ''}    <model_instance>\n      <metadata key="object_id" value="${wrap}"/>\n      <metadata key="instance_id" value="0"/>\n      <metadata key="identify_id" value="1"/>\n    </model_instance>\n  </plate>\n</config>\n`),
    };
    if (thumb) z['Metadata/plate_1.png'] = thumb;
    return root.fflate.zipSync(z, { level: 6 });
  }

  root.BadgeCore = { posterize, regions, solids, make3MF, textPaths, view, lab, hex, EMPTY };
})(window);
