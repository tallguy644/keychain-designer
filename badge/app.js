{
const FONT_GROUPS = [["Bold & rounded", [["Poppins Bold", "poppins-latin-700-normal.woff"], ["Fredoka Bold", "fredoka-latin-700-normal.woff"], ["Montserrat Extra Bold", "montserrat-latin-800-normal.woff"], ["Rubik Extra Bold", "rubik-latin-800-normal.woff"], ["Baloo Extra Bold", "baloo-2-latin-800-normal.woff"], ["Titan One", "titan-one-latin-400-normal.woff"], ["Lilita One", "lilita-one-latin-400-normal.woff"], ["Luckiest Guy", "luckiest-guy-latin-400-normal.woff"], ["Chewy", "chewy-latin-400-normal.woff"], ["Archivo Black", "archivo-black-latin-400-normal.woff"]]], ["Tall & condensed", [["Bebas Neue", "bebas-neue-latin-400-normal.woff"], ["Anton", "anton-latin-400-normal.woff"], ["Oswald Bold", "oswald-latin-700-normal.woff"], ["Bangers (comic)", "bangers-latin-400-normal.woff"]]], ["Script & handwritten", [["Pacifico", "pacifico-latin-400-normal.woff"], ["Lobster", "lobster-latin-400-normal.woff"], ["Dancing Script", "dancing-script-latin-700-normal.woff"], ["Kaushan Script", "kaushan-script-latin-400-normal.woff"], ["Satisfy", "satisfy-latin-400-normal.woff"], ["Caveat", "caveat-latin-700-normal.woff"], ["Permanent Marker", "permanent-marker-latin-400-normal.woff"]]], ["Sporty & techy", [["Graduate (varsity)", "graduate-latin-400-normal.woff"], ["Alfa Slab One", "alfa-slab-one-latin-400-normal.woff"], ["Racing Sans One", "racing-sans-one-latin-400-normal.woff"], ["Russo One", "russo-one-latin-400-normal.woff"], ["Audiowide", "audiowide-latin-400-normal.woff"], ["Orbitron Black", "orbitron-latin-900-normal.woff"], ["Righteous", "righteous-latin-400-normal.woff"], ["Bungee", "bungee-latin-400-normal.woff"]]], ["Fun & special", [["Black Ops One (stencil)", "black-ops-one-latin-400-normal.woff"], ["Stardos Stencil", "stardos-stencil-latin-700-normal.woff"], ["Press Start 2P (pixel)", "press-start-2p-latin-400-normal.woff"], ["Creepster (spooky)", "creepster-latin-400-normal.woff"]]]];
const B = window.BadgeCore, $ = id => document.getElementById(id);
const FONTS = {}; FONT_GROUPS.forEach(([, l]) => l.forEach(([n, f]) => FONTS[n] = f));
const FS = document.querySelector('script[src*="opentype"]').getAttribute('src').replace(/lib\/.*/, 'fonts/');
const FR = [-29.5, -48.67, 29.5, 48.67], PPM = 10; // whole badge back, mm; pixels per mm for the color work
const DEF = { holder: 'slider', tab: 'place', tool: 'move', scale: 56, rot: 0, px: 0, py: 0, tol: 12, brush: 5,
  t1: '', t2: '', font: 'Poppins Bold', s1: 7, s2: 4.5, tcol: 1, t1x: 0, t1y: 33, t2x: 0, t2y: 26,
  bright: 0, contrast: 0.8, detail: 1,
  colors: [{ hex: '#161819', slot: 1 }, { hex: '#F5F5F2', slot: 2 }, { hex: '#878A8E', slot: 3 }, { hex: '#965830', slot: 4 }] };
const SWATCH = ['#161819','#F5F5F2','#878A8E','#965830','#D8B98A','#7B2FBE','#FF69B4','#2E6BFF','#39FF14','#FF3B30','#FFD60A','#FF8A00','#00C2D1','#59642C'];
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } } };
const copy = o => JSON.parse(JSON.stringify(o));
let S = Object.assign(copy(DEF), store.get('bd_state') || {}); S.tab = 'place'; S.tool = 'move';
let H = null, holders = null;           // holder data
let photo = null, orig = null;          // canvases: photo (with erased parts see-through) and the untouched original
const undo = [], fonts = {};
let regs = null, dirty = true, texts = [];
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ---------- controls ----------
FONT_GROUPS.forEach(([g, l]) => { const og = document.createElement('optgroup'); og.label = g; l.forEach(([n]) => og.appendChild(new Option(n, n))); $('font').appendChild(og); });
['Holder color', 'Color 2', 'Color 3', 'Color 4'].forEach((n, i) => { if (i) $('tcol').appendChild(new Option(n, i)); });
const mm = v => (+v).toFixed(1) + ' mm', fmt = { scale: v => Math.round(v) + ' mm', rot: v => v + '°', tol: v => v, brush: mm, s1: mm, s2: mm, bright: v => v, contrast: v => (+v).toFixed(1), detail: v => (+v).toFixed(1) };
const ART = new Set(['scale', 'rot', 's1', 's2', 'bright', 'contrast', 'detail']);
function show(k) { const el = $(k); el.value = S[k]; el.nextElementSibling.textContent = fmt[k](S[k]); }
const TOOL = { move: 'Move mode. Tap erase and Brush cut out anything you don’t want.', tap: 'Tap a part of the background and matching colors next to it disappear. Reach sets how much goes.', brush: 'Paint over anything you want gone.', restore: 'Paint to bring parts of the photo back.' };
function syncUI() {
  Object.keys(fmt).forEach(show); $('t1').value = S.t1; $('t2').value = S.t2; $('font').value = S.font; $('tcol').value = S.tcol;
  document.querySelectorAll('.seg').forEach(sg => sg.querySelectorAll('button').forEach(b => { const on = S[sg.dataset.key] === b.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }));
  $('photoTools').hidden = $('bgTools').hidden = !photo; $('empty').hidden = !!photo || S.tab !== 'place'; $('upload').textContent = photo ? 'Change photo' : 'Upload a photo';
  $('toolNote').textContent = TOOL[S.tool]; $('undo').disabled = !undo.length; $('sticker').disabled = !photo; $('pickCols').disabled = !photo;
  $('holderNote').textContent = H ? H.note.replace('The file includes', Order.on ? 'Comes with' : 'The file includes') : ''; $('view').hidden = S.tab !== '3d'; $('flat').hidden = S.tab === '3d';
  const slots = S.colors.map(c => c.slot); $('warn').textContent = new Set(slots).size < 4 ? 'Two colors are on the same print head.' : '';
  drawColors();
}
for (const k in fmt) $(k).addEventListener('input', e => { S[k] = +e.target.value; show(k); if (ART.has(k)) changed(); else save(); });
for (const k of ['t1', 't2']) $(k).addEventListener('input', e => { S[k] = e.target.value; changed(); });
$('font').onchange = e => { S.font = e.target.value; changed(); };
$('tcol').onchange = e => { S.tcol = +e.target.value; changed(); };
document.querySelectorAll('.seg').forEach(sg => sg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = sg.dataset.key; if (S[k] === b.dataset.v) return;
  S[k] = b.dataset.v; if (k === 'holder') setHolder(true); if (k === 'tool' && S.tool !== 'move') S.tab = 'place'; syncUI(); if (k === 'holder') changed(); else { save(); draw(); } }));
$('reset').onclick = () => { S = copy(DEF); photo = orig = null; undo.length = 0; keepPhoto(); setHolder(false); syncUI(); changed(); };
function setHolder(move) { if (!holders) return; H = holders[S.holder]; outlines(); if (move && photo) fitPhoto(false);
  if (S.holder === 'yubikey') { S.t1y = 21; S.t2y = 15; } else { S.t1y = 33; S.t2y = 26; } S.t1x = S.t2x = 0; }
let openColor = null;
function drawColors() {
  const box = $('colors'), coarse = matchMedia('(pointer:coarse)').matches; box.textContent = '';
  S.colors.forEach((c, k) => { const row = document.createElement('div'); row.className = 'color';
    row.innerHTML = `<span>${k ? 'Color ' + (k + 1) : 'Holder'}</span><input type="color" id="c${k}" aria-label="Color ${k + 1}"><select id="h${k}" aria-label="Print head for color ${k + 1}">${[1, 2, 3, 4].map(n => `<option value="${n}">Head ${n}</option>`).join('')}</select>`;
    const [, pick, sel] = row.children; pick.value = c.hex; sel.value = c.slot;
    pick.oninput = e => { c.hex = e.target.value; changed(); };
    pick.onclick = e => { if (coarse) { e.preventDefault(); openColor = openColor === k ? null : k; drawColors(); } };
    if (Order.on) sel.hidden = true; sel.onchange = e => { const o = S.colors.find(q => q !== c && q.slot === +e.target.value); if (o) o.slot = c.slot; c.slot = +e.target.value; save(); syncUI(); }; // swap so heads never clash
    box.appendChild(row);
    if (openColor === k) { const sw = document.createElement('div'); sw.className = 'swatches'; SWATCH.forEach(h => { const i = document.createElement('i'); i.style.cssText = `background:${h};width:32px;height:32px`; i.onclick = () => { c.hex = h; openColor = null; drawColors(); changed(); }; sw.appendChild(i); }); box.appendChild(sw); }
  });
}
let sv = 0; function save() { clearTimeout(sv); sv = setTimeout(() => store.set('bd_state', S), 250); }
let tm = 0; function changed() { dirty = true; save(); draw(); }

// ---------- photo ----------
function keepPhoto() { try { if (photo) { localStorage.setItem('bd_photo', photo.toDataURL('image/webp', 0.86)); localStorage.setItem('bd_orig', orig.toDataURL('image/jpeg', 0.8)); } else { localStorage.removeItem('bd_photo'); localStorage.removeItem('bd_orig'); } } catch (e) { try { localStorage.removeItem('bd_photo'); localStorage.removeItem('bd_orig'); } catch (e2) {} } }
async function loadPhoto(file) {
  if (!file) return; say('Opening photo…');
  try {
    const url = URL.createObjectURL(file), im = new Image(); im.src = url; await im.decode(); URL.revokeObjectURL(url);
    const k = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k);
    photo = mk(w, h); photo.getContext('2d').drawImage(im, 0, 0, w, h); orig = mk(w, h); orig.getContext('2d').drawImage(photo, 0, 0);
    undo.length = 0; S.tab = 'place'; S.tool = 'move'; S.rot = 0; fitPhoto(false); keepPhoto(); say(''); syncUI(); changed();
  } catch (e) { say('That file did not open as a photo. Try a JPG or PNG.', 4000); }
  $('file').value = '';
}
$('file').onchange = e => loadPhoto(e.target.files[0]); $('upload').onclick = $('upload2').onclick = () => $('file').click();
const M = $('main'); addEventListener('dragover', e => { e.preventDefault(); M.classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) M.classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); M.classList.remove('drop'); loadPhoto([...e.dataTransfer.files].find(f => f.type.startsWith('image/'))); });
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(q => q.type.startsWith('image/')); if (f) loadPhoto(f); });
function content() { // box around what is left of the photo after erasing
  const s = 200 / Math.max(photo.width, photo.height), c = mk(Math.ceil(photo.width * s), Math.ceil(photo.height * s)), x = c.getContext('2d'); x.drawImage(photo, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data; let a = 1e9, b = 1e9, e = -1, f = -1; for (let i = 0; i < d.length / 4; i++) if (d[i * 4 + 3] > 128) { const X = i % c.width, Y = (i - X) / c.width; a = Math.min(a, X); e = Math.max(e, X); b = Math.min(b, Y); f = Math.max(f, Y); }
  return e < 0 ? [0, 0, photo.width, photo.height] : [a / s, b / s, (e + 1) / s, (f + 1) / s];
}
function fitPhoto(fill) { const f = fill ? FR : H.frame, q = content(), w = q[2] - q[0], h = q[3] - q[1], fw = f[2] - f[0], fh = f[3] - f[1], k = (fill ? Math.max : Math.min)(fw / w, fh / h);
  S.rot = 0; S.scale = Math.max(10, Math.min(250, photo.width * k)); const m = S.scale / photo.width; S.px = (f[0] + f[2]) / 2 - ((q[0] + q[2]) / 2 - photo.width / 2) * m; S.py = (f[1] + f[3]) / 2 + ((q[1] + q[3]) / 2 - photo.height / 2) * m; show('scale'); show('rot'); }
$('fitP').onclick = () => { fitPhoto(false); changed(); }; $('fillP').onclick = () => { fitPhoto(true); changed(); };
$('removeP').onclick = () => { photo = orig = null; undo.length = 0; keepPhoto(); syncUI(); changed(); };
function placePhoto(x, k) { // draws the photo on a context whose origin is the badge center, k pixels per mm
  if (!photo) return; const m = S.scale / photo.width * k; x.save(); x.translate(S.px * k, -S.py * k); x.rotate(S.rot * Math.PI / 180); x.scale(m, m); x.drawImage(photo, -photo.width / 2, -photo.height / 2); x.restore(); }
function toPhoto(p) { const a = -S.rot * Math.PI / 180, dx = p[0] - S.px, dy = -(p[1] - S.py), k = photo.width / S.scale; return [(dx * Math.cos(a) - dy * Math.sin(a)) * k + photo.width / 2, (dx * Math.sin(a) + dy * Math.cos(a)) * k + photo.height / 2]; }

// ---------- background ----------
function snap() { const c = mk(photo.width, photo.height); c.getContext('2d').drawImage(photo, 0, 0); undo.push(c); if (undo.length > 8) undo.shift(); $('undo').disabled = false; }
$('undo').onclick = () => { const c = undo.pop(); if (c) { photo = c; keepPhoto(); syncUI(); changed(); } };
$('whole').onclick = () => { snap(); photo = mk(orig.width, orig.height); photo.getContext('2d').drawImage(orig, 0, 0); keepPhoto(); syncUI(); changed(); };
function erase(seeds, tol, step) { // flood outward from the seeds through similar colors
  const g = 640 / Math.max(photo.width, photo.height), w = Math.round(photo.width * Math.min(1, g)), h = Math.round(photo.height * Math.min(1, g)), c = mk(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.filter = 'blur(1px)'; x.drawImage(orig, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, n = w * h, L = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const q = B.lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); L[i * 3] = q[0] * 0.7; L[i * 3 + 1] = q[1]; L[i * 3 + 2] = q[2]; }
  const pts = [Math.min(h - 1, Math.max(0, Math.round(seeds[1] * h / photo.height))) * w + Math.min(w - 1, Math.max(0, Math.round(seeds[0] * w / photo.width)))];
  const own = new Int32Array(n).fill(-1), st = []; pts.forEach(i => { own[i] = i; st.push(i); });
  const dist = (a, b) => Math.hypot(L[a * 3] - L[b * 3], L[a * 3 + 1] - L[b * 3 + 1], L[a * 3 + 2] - L[b * 3 + 2]);
  while (st.length) { const i = st.pop(), X = i % w; for (const j of [X ? i - 1 : -1, X < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && own[j] < 0 && dist(j, own[i]) < tol && dist(i, j) < step) { own[j] = own[i]; st.push(j); } }
  const o = x.createImageData(w, h); for (let i = 0; i < n; i++) if (own[i] >= 0) o.data[i * 4 + 3] = 255;
  x.clearRect(0, 0, w, h); x.filter = 'none'; x.putImageData(o, 0, 0);
  snap(); const p = photo.getContext('2d'); p.save(); p.globalCompositeOperation = 'destination-out'; const s2 = 1; p.filter = `blur(${s2}px)`; for (const [a, b] of [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) p.drawImage(c, a, b, photo.width, photo.height); p.restore();
  keepPhoto(); changed();
}
// finds the subject with a small neural network (U2-Net-P) that runs on this device; the photo is not sent anywhere
let net = null; function getNet() { return net || (net = (async () => {
  await new Promise((ok, no) => { const e = document.createElement('script'); e.src = 'cutout/ort.wasm.min.js'; e.onload = ok; e.onerror = () => no(new Error('remover did not load')); document.head.appendChild(e); });
  const base = new URL('cutout/', document.baseURI).href; ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = { mjs: base + 'ort-wasm-simd-threaded.mjs', wasm: base + 'ort-wasm-simd-threaded.wasm' };
  const r = await fetch('cutout/u2netp.json'); if (!r.ok) throw new Error('model did not load'); return ort.InferenceSession.create(Uint8Array.from(atob((await r.json()).onnx), c => c.charCodeAt(0)), { executionProviders: ['wasm'] }); })().catch(e => { net = null; throw e; })); }
$('autoBg').onclick = async () => { if (!photo) return; const b = $('autoBg'), src = orig; b.disabled = true; say(net ? 'Finding the subject…' : 'Loading the background remover. The first time takes a moment…');
  try { const N = 320, q = await getNet(); say('Finding the subject…'); await new Promise(r => setTimeout(r, 40));
    const c = mk(N, N), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, N, N); const d = x.getImageData(0, 0, N, N).data, t = new Float32Array(3 * N * N); let mx = 1; for (let i = 0; i < N * N; i++) mx = Math.max(mx, d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) t[k * N * N + i] = (d[i * 4 + k] / mx - [0.485, 0.456, 0.406][k]) / [0.229, 0.224, 0.225][k];
    const out = (await q.run({ [q.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, N, N]) }))[q.outputNames[0]].data; if (orig !== src) return;
    let lo = 1e9, hi = -1e9; for (let i = 0; i < N * N; i++) { lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]); }
    // scale the soft mask up first, then sharpen it, so the edge stays smooth
    const m = x.createImageData(N, N); for (let i = 0; i < N * N; i++) { m.data[i * 4 + 3] = 255 * (out[i] - lo) / (hi - lo); } x.clearRect(0, 0, N, N); x.putImageData(m, 0, 0);
    const f = mk(src.width, src.height), y = f.getContext('2d', { willReadFrequently: true }); y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, f.width, f.height); const e = y.getImageData(0, 0, f.width, f.height); for (let i = 3; i < e.data.length; i += 4) e.data[i] = Math.max(0, Math.min(255, (e.data[i] - 95) * 3.4)); y.putImageData(e, 0, 0);
    y.globalCompositeOperation = 'source-in'; y.drawImage(src, 0, 0); snap(); photo = f; keepPhoto(); fitPhoto(false); syncUI(); changed(); say('Done. Use Brush to clean up anything left over.', 3500);
  } catch (e) { console.error(e); say('Auto-remove is not available here. Use Tap erase or Brush.', 4500); } b.disabled = false; };
function dab(p) { const [x, y] = toPhoto(p), r = S.brush / 2 * photo.width / S.scale, c = photo.getContext('2d'); c.save(); c.beginPath(); c.arc(x, y, r, 0, 7);
  if (S.tool === 'brush') { c.globalCompositeOperation = 'destination-out'; c.fill(); } else { c.clip(); c.drawImage(orig, 0, 0); } c.restore(); }

// ---------- flat view: the badge back, with direct dragging ----------
const flat = $('flat'), fx = flat.getContext('2d'); let V = { k: 5, cx: 0, cy: 0 }, raf = 0;
function resize() { const r = M.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); flat.width = r.width * d; flat.height = r.height * d; V.d = d; V.k = Math.min((r.width - 24) / 61, (r.height - 126) / 99) * d; V.cx = flat.width / 2; V.cy = (60 + (r.height - 122) / 2) * d; if (r.height < 500) V.cy = (56 + (r.height - 112) / 2) * d;
  renderer.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); draw(); }
function trail(x, paths, k) { x.beginPath(); for (const p of paths) { p.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](q.X / 1000 * k, -q.Y / 1000 * k)); x.closePath(); } }
let outline = [], zone = []; function outlines() { outline = B.view(H.layers[0].paths); zone = window.KeyCore.offset(outline, -0.9); }
function draw() { if (!raf && paint) raf = requestAnimationFrame(() => { raf = 0; paint(); }); }
function layout() { texts = []; const f = fonts[S.font]; if (!f) return; [['t1', 's1', 't1x', 't1y'], ['t2', 's2', 't2x', 't2y']].forEach(([t, s, x, y]) => { if (S[t].trim()) { const p = B.textPaths(f, { text: S[t].trim(), size: S[s], x: S[x], y: S[y], maxW: 54 }); if (p.length) texts.push({ paths: p, color: S.tcol, id: t }); } }); }
function scene2D(x, k, mode) {
  x.save(); trail(x, outline, k); x.fillStyle = S.colors[0].hex; x.fill('nonzero');
  if (mode === 'print') regs && regs.forEach((r, c) => { if (r.length) { trail(x, r, k); x.fillStyle = S.colors[c].hex; x.fill('nonzero'); } });
  else { x.save(); trail(x, zone, k); x.clip('nonzero'); placePhoto(x, k); x.restore(); texts.forEach(t => { trail(x, t.paths, k); x.lineJoin = 'round'; x.lineWidth = 1.4 * k; x.strokeStyle = S.colors[0].hex; if (photo) x.stroke(); x.fillStyle = S.colors[t.color].hex; x.fill('nonzero'); }); }
  x.restore();
}
let paint;
function paint0() {
  if (S.tab === '3d') return;
  fx.setTransform(1, 0, 0, 1, 0, 0); fx.fillStyle = '#23272c'; fx.fillRect(0, 0, flat.width, flat.height); fx.translate(V.cx, V.cy);
  if (S.tab === 'place' && photo) { fx.globalAlpha = 0.22; placePhoto(fx, V.k); fx.globalAlpha = 1; } // shows what hangs over the edge
  scene2D(fx, V.k, S.tab);
  trail(fx, outline, V.k); fx.strokeStyle = '#ffffff40'; fx.lineWidth = V.d; fx.stroke();
  if (S.tab === 'place' && cursor && S.tool !== 'move' && S.tool !== 'tap') { fx.beginPath(); fx.arc(cursor[0] * V.k, -cursor[1] * V.k, S.brush / 2 * V.k, 0, 7); fx.strokeStyle = '#ff8a3d'; fx.lineWidth = 2 * V.d; fx.stroke(); }
}
const pts = new Map(); let grab = null, cursor = null;
const at = e => { const r = flat.getBoundingClientRect(); return [((e.clientX - r.left) * V.d - V.cx) / V.k, -((e.clientY - r.top) * V.d - V.cy) / V.k]; };
flat.addEventListener('pointerdown', e => { if (S.tab !== 'place') return; flat.setPointerCapture(e.pointerId); const p = at(e); pts.set(e.pointerId, p);
  if (pts.size === 2 && photo) { const [a, b] = [...pts.values()]; grab = { kind: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s: S.scale, r: S.rot, x: S.px, y: S.py }; return; }
  if (S.tool !== 'move' && photo) { if (S.tool === 'tap') { grab = { kind: 'tap', p }; } else { snap(); dab(p); grab = { kind: 'paint', last: p }; draw(); } return; }
  const t = texts.find(t => { const b = window.KeyCore.bounds(t.paths); return p[0] > b.minX - 1.5 && p[0] < b.maxX + 1.5 && p[1] > b.minY - 1.5 && p[1] < b.maxY + 1.5; });
  if (t) grab = { kind: 'text', id: t.id, p, x: S[t.id + 'x'], y: S[t.id + 'y'] }; else if (photo) grab = { kind: 'photo', p, x: S.px, y: S.py }; });
flat.addEventListener('pointermove', e => { const p = at(e); cursor = p; if (!pts.has(e.pointerId)) { if (S.tool !== 'move') draw(); return; } pts.set(e.pointerId, p); if (!grab) return; const g = grab, clampX = v => Math.max(-45, Math.min(45, v)), clampY = v => Math.max(-65, Math.min(65, v));
  if (g.kind === 'photo') { S.px = clampX(g.x + p[0] - g.p[0]); S.py = clampY(g.y + p[1] - g.p[1]); }
  else if (g.kind === 'text') { let x = g.x + p[0] - g.p[0]; if (Math.abs(x) < 1) x = 0; S[g.id + 'x'] = Math.max(-26, Math.min(26, x)); S[g.id + 'y'] = Math.max(-46, Math.min(46, g.y + p[1] - g.p[1])); }
  else if (g.kind === 'paint') { const n = Math.ceil(Math.hypot(p[0] - g.last[0], p[1] - g.last[1]) / (S.brush / 5)); for (let i = 1; i <= n; i++) dab([g.last[0] + (p[0] - g.last[0]) * i / n, g.last[1] + (p[1] - g.last[1]) * i / n]); g.last = p; }
  else if (g.kind === 'pinch' && pts.size > 1) { const [a, b] = [...pts.values()], s = Math.hypot(a[0] - b[0], a[1] - b[1]) / g.d, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; zoomTo(g.s * s, g.m, g); S.px += m[0] - g.m[0]; S.py += m[1] - g.m[1]; }
  else return; changed(); });
const drop = e => { if (!pts.delete(e.pointerId)) return; if (grab?.kind === 'tap' && e.type === 'pointerup') { const q = toPhoto(grab.p); if (q[0] >= 0 && q[1] >= 0 && q[0] < photo.width && q[1] < photo.height) erase(q, S.tol, 8); } if (grab?.kind === 'paint') keepPhoto(); grab = null; };
flat.addEventListener('pointerup', drop); flat.addEventListener('pointercancel', drop); flat.addEventListener('pointerleave', () => { cursor = null; draw(); });
function zoomTo(v, p, g) { const o = g ? g.s : S.scale, x = g ? g.x : S.px, y = g ? g.y : S.py; v = Math.max(10, Math.min(250, v)); const k = v / o; S.px = p[0] + (x - p[0]) * k; S.py = p[1] + (y - p[1]) * k; S.scale = v; show('scale'); }
flat.addEventListener('wheel', e => { if (!photo || S.tab !== 'place') return; e.preventDefault(); zoomTo(S.scale * Math.exp(-e.deltaY * 0.0012), at(e)); changed(); }, { passive: false });

// ---------- print colors ----------
function artPixels() { const W = Math.round((FR[2] - FR[0]) * PPM), Hh = Math.round((FR[3] - FR[1]) * PPM), c = mk(W, Hh), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.translate(W / 2, Hh / 2); trail(x, zone, PPM); x.clip('nonzero'); placePhoto(x, PPM); return { d: x.getImageData(0, 0, W, Hh).data, W, H: Hh }; }
let solid = [];
function compute() {
  let art = null; if (photo) { const a = artPixels(); art = { labels: B.posterize(a.d, a.W, a.H, PPM, S.colors.map(c => c.hex), { smooth: 0.09 + 0.05 * S.detail, contrast: S.contrast, bright: S.bright, detail: S.detail }), W: a.W, H: a.H, ppm: PPM }; }
  regs = B.regions(H, art, texts, 0, FR); solid = B.solids(H, regs, 0); dirty = false; build3D();
}
$('pickCols').onclick = () => { // k-means on the placed photo, holder color stays put
  const a = artPixels(), px = []; for (let i = 0; i < a.W * a.H; i += 13) if (a.d[i * 4 + 3] > 200) { const r = [a.d[i * 4], a.d[i * 4 + 1], a.d[i * 4 + 2]]; px.push([...B.lab(...r), ...r]); } if (px.length < 30) return;
  px.sort((p, q) => p[0] - q[0]); const h = B.lab(...B.hex(S.colors[0].hex)); let cs = [0.97, 0.6, 0.3].map(f => px[Math.floor(f * (px.length - 1))]); let far = px[0], fd = 0; px.forEach(p => { const d = Math.hypot(p[1], p[2]); if (d > fd) { fd = d; far = p; } }); cs[2] = far; const all = () => [h, ...cs];
  for (let it = 0; it < 12; it++) { const sum = [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0, 0, 0]); px.forEach(p => { let b = 0, bd = 1e9; all().forEach((c, i) => { const d = (p[0] - c[0]) ** 2 + 1.6 * ((p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2); if (d < bd) { bd = d; b = i; } }); const s = sum[b]; for (let i = 0; i < 6; i++) s[i] += p[i]; s[6]++; }); cs = cs.map((c, i) => sum[i + 1][6] ? sum[i + 1].slice(0, 6).map(v => v / sum[i + 1][6]) : c); }
  cs.sort((p, q) => q[0] - p[0]); cs.forEach((c, i) => { S.colors[i + 1].hex = '#' + c.slice(3).map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }); S.tab = 'print'; syncUI(); changed(); };

// ---------- 3D ----------
let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true }); } catch (e) { renderer = { setPixelRatio() {}, setSize() {}, render() {} }; document.querySelector('[data-v="3d"]').hidden = true; } // everything but the 3D tab works without WebGL
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color('#23272c'); const cam = new THREE.PerspectiveCamera(32, 1, 1, 2000), ctl = new THREE.OrbitControls(cam, $('view')); ctl.enableDamping = true;
scene.add(new THREE.HemisphereLight(0xffffff, 0x404048, 0.8)); const sun = new THREE.DirectionalLight(0xffffff, 0.5); sun.position.set(-50, 60, 140); scene.add(sun); const sun2 = new THREE.DirectionalLight(0xffffff, 0.35); sun2.position.set(40, -40, -120); scene.add(sun2);
const group = new THREE.Group(); group.rotation.y = Math.PI; scene.add(group); // back faces you
function build3D() { group.children.slice().forEach(m => { m.geometry.dispose(); m.material.dispose(); group.remove(m); });
  for (const p of solid) { if (p.extra) continue; const a = new Float32Array(p.mesh.t.length * 9); let i = 0; for (const t of p.mesh.t) for (const v of t) { const q = p.mesh.v[v]; a[i++] = q[0]; a[i++] = q[1]; a[i++] = q[2]; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.computeVertexNormals(); group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: S.colors[p.color].hex, roughness: 0.6 }))); } }
cam.position.set(45, -35, 235); ctl.target.set(0, 0, -4);
(function loop() { requestAnimationFrame(loop); if (S.tab === '3d') { ctl.update(); renderer.render(scene, cam); } })();

// ---------- saving ----------
let dl = null; try { window.claude?.use?.('downloads').then(d => { dl = d; }).catch(() => {}); } catch (e) {}
let sayT = 0; function say(t, ms) { const s = $('status'); clearTimeout(sayT); s.textContent = t; s.hidden = !t; if (ms) sayT = setTimeout(() => { s.hidden = true; }, ms); }
async function saveFile(name, data, type) { const blob = new Blob([data], { type });
  if (dl) return dl.save({ filename: name, data: blob }); const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
function nextName(kind, ext) { const stem = ((S.t1.trim() || 'Photo').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, '_') || 'Photo') + '_' + (S.holder === 'slider' ? 'Slider_Holder' : 'YubiKey_Badge') + kind, all = store.get('bd_versions') || {}, v = (all[stem] || 0) + 1; return { name: `${stem}_v${v}.${ext}`, title: stem.replace(/_/g, ' '), done() { all[stem] = v; store.set('bd_versions', all); } }; }
const png = c => new Promise(r => c.toBlob(b => b.arrayBuffer().then(a => r(new Uint8Array(a))), 'image/png'));
$('export').onclick = async () => { if (!H) return; if (!photo && !texts.length) return say('Add a photo or a name first.', 2500); say('Building the 3MF…'); await new Promise(r => setTimeout(r, 40));
  try { if (dirty) compute(); const c = mk(512, 512), x = c.getContext('2d'); x.fillStyle = '#ebebeb'; x.fillRect(0, 0, 512, 512); x.translate(256, 256); scene2D(x, 5, 'print');
    const n = nextName('', '3mf'); await saveFile(n.name, B.make3MF(H, solid, S.colors, n.title, await png(c)), 'model/3mf'); n.done(); say('Saved ' + n.name, 3500); } catch (e) { console.error(e); say('The file was not saved. ' + (e && e.message || ''), 4000); } };
function withDpi(p, dpi) { // PNG that prints at true size
  const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; }), q = new Uint8Array(21), v = new DataView(q.buffer), m = Math.round(dpi / 0.0254); v.setUint32(0, 9); q.set([112, 72, 89, 115], 4); v.setUint32(8, m); v.setUint32(12, m); q[16] = 1;
  let c = -1; for (let i = 4; i < 17; i++) c = T[(c ^ q[i]) & 255] ^ (c >>> 8); v.setUint32(17, ~c >>> 0); const o = new Uint8Array(p.length + 21); o.set(p.subarray(0, 33)); o.set(q, 33); o.set(p.subarray(33), 54); return o; }
function stickerCanvas(dpi) { const k = dpi / 25.4, c = mk(Math.round(59 * k), Math.round(97.34 * k)), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.translate(c.width / 2, c.height / 2); x.save(); trail(x, zone, k); x.clip('nonzero'); placePhoto(x, k); x.restore();
  texts.forEach(t => { trail(x, t.paths, k); x.lineJoin = 'round'; x.lineWidth = 1.4 * k; x.strokeStyle = S.colors[0].hex; x.stroke(); x.fillStyle = S.colors[t.color].hex; x.fill('nonzero'); }); return c; }
$('sticker').onclick = async () => { if (!photo) return; say('Making the sticker…'); try { const n = nextName('_Sticker', 'png'); await saveFile(n.name, withDpi(await png(stickerCanvas(600)), 600), 'image/png'); n.done(); say('Saved ' + n.name + '. Print at actual size.', 4500); } catch (e) { say('The sticker was not saved.', 3500); } };
function picture() { const c = mk(330, 520), x = c.getContext('2d'); x.fillStyle = '#ebebeb'; x.fillRect(0, 0, 330, 520); x.translate(165, 260); scene2D(x, 5.1, 'print'); return c.toDataURL('image/png'); }
$('send').onclick = async () => { if (!H) return; if (!photo && !texts.length) return say('Add a photo or a name first.', 2500); say('Getting your design ready…'); await new Promise(r => setTimeout(r, 40));
  try { layout(); if (dirty) compute(); } catch (e) { console.error(e); return say('That design could not be prepared. Try a higher Simplify setting.', 5000); } say(''); const pic = picture();
  Order.open(pic, !!photo, async () => { const r = n => Math.round(n * 1e4) / 1e4, flatJpg = c => { const q = mk(c.width, c.height), x = q.getContext('2d'); x.drawImage(c, 0, 0); return q.toDataURL('image/jpeg', 0.88); };
    return { kind: 'badge', holder: S.holder, words: [S.t1, S.t2].map(t => t.trim()).filter(Boolean).join(' '), font: S.font, colors: S.colors, preview: pic, sticker: photo && stickerCanvas(300).toDataURL('image/png'), photo: photo && flatJpg(orig),
      objects: [{ name: 'Badge', x: 128, y: 128, parts: solid.map(p => ({ name: p.name, color: p.color, v: p.mesh.v.flat().map(r), t: p.mesh.t.flat() })) }] }; }); };

// ---------- start ----------
paint = function () { if (!H) return; layout(); if (!fonts[S.font]) getFont(); if (S.tab !== 'place' && dirty) { clearTimeout(tm); say('Working out the colors…'); tm = setTimeout(() => { try { compute(); say(''); } catch (e) { console.error(e); dirty = false; say('Could not work out the colors: ' + e.message, 5000); } paint0(); }, 160); if (S.tab === 'print') return; } paint0(); };
const waiting = {}; async function getFont() { const n = S.font; if (waiting[n]) return; waiting[n] = 1; try { const r = await fetch(FS + FONTS[n]); if (!r.ok) throw 0; fonts[n] = opentype.parse(await r.arrayBuffer()); dirty = true; draw(); } catch (e) { waiting[n] = 0; say('That font did not load.', 3000); } }
(async () => { syncUI(); try { let r = Order.on ? null : await fetch('holders.json').catch(() => null); if (!r || !r.ok) { r = await fetch('holders-public.json'); if (!Order.on) { $('export').disabled = true; say('Saving a 3MF needs the private holder file.', 5000); } } holders = await r.json(); } catch (e) { return say('The badge shapes did not load. Reload the page.'); }
  H = holders[S.holder] || holders.slider;
  try { const a = localStorage.getItem('bd_photo'), b = localStorage.getItem('bd_orig'); if (a && b) { const load = async u => { const i = new Image(); i.src = u; await i.decode(); const c = mk(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); return c; }; photo = await load(a); orig = await load(b); } } catch (e) {}
  outlines(); new ResizeObserver(resize).observe(M); syncUI(); resize(); })();
}
