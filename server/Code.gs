/* Order inbox for the Badge Designer and the Keychain Designer. Runs in the shop owner's Google account.
   The two products stay apart: each has its own Drive folder and its own order numbers (B-1001, K-1001).
   Each order becomes a folder with a ready-to-open 3MF, and an email with the file attached.
   The 3MF is written here from checked numbers; no file made by a customer is ever passed along as a 3MF. */
var SHOPS = { badge: { folder: 'Badge Orders', letter: 'B' }, keychain: { folder: 'Keychain Orders', letter: 'K' } }, PRIVATE_FILE = 'badge-private.json', MAX_PER_DAY = 40;

function doGet() { return ContentService.createTextOutput('Order inbox is running.'); }

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents || '';
    if (raw.length > 30e6) throw new Error('That design is too large to send.');
    var o = check(JSON.parse(raw));
    if (o.bot) return reply({ ok: true, id: '0000' });
    return reply({ ok: true, id: take(o) });
  } catch (err) {
    console.error(err && err.stack || err);
    return reply({ ok: false, error: err && err.friendly ? err.message : 'Something went wrong on our side.' });
  }
}
function reply(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function bad(m) { var e = new Error(m); e.friendly = true; return e; }

// ---------- checking what came in ----------
function text(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n); }
function check(d) {
  if (d.website) return { bot: true };
  var c = d.customer || {}, o = { key: String(d.key || ''), kind: d.kind };
  if (!/^[0-9a-f]{24}$/.test(o.key)) throw bad('Please reload the page and try again.');
  if (o.kind !== 'badge' && o.kind !== 'keychain') throw bad('Unknown product.');
  o.name = text(c.name, 60); o.email = text(c.email, 120); o.ref = text(c.ref, 40); o.note = text(c.note, 600); o.qty = Math.round(Number(c.qty));
  if (!o.name) throw bad('Please enter your name.');
  if (!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(o.email)) throw bad('Please check your email address.');
  if (!(o.qty >= 1 && o.qty <= 50)) throw bad('Please check how many you want.');
  if (!Array.isArray(d.colors) || d.colors.length < 1 || d.colors.length > 4) throw bad('The colors are missing.');
  o.colors = d.colors.map(function (k) { var s = Number(k.slot); if (!/^#[0-9a-f]{6}$/i.test(k.hex) || [1, 2, 3, 4].indexOf(s) < 0) throw bad('The colors are missing.'); return { hex: k.hex.toUpperCase(), slot: s }; });
  if (o.kind === 'badge' && ['slider', 'yubikey'].indexOf(d.holder) < 0) throw bad('Please pick a badge.');
  o.holder = o.kind === 'badge' ? d.holder : ''; o.words = text(d.words, 200); o.font = text(d.font, 40);
  if (!Array.isArray(d.objects) || !d.objects.length || d.objects.length > (o.kind === 'badge' ? 1 : 12)) throw bad('The design is empty.');
  var total = 0;
  o.objects = d.objects.map(function (b, i) {
    if (!Array.isArray(b.parts) || !b.parts.length || b.parts.length > 40) throw bad('The design is empty.');
    return { name: text(b.name, 40) || 'Item ' + (i + 1), x: num(b.x, 0, 256), y: num(b.y, 0, 256), parts: b.parts.map(function (p) {
      if (!Array.isArray(p.v) || !Array.isArray(p.t) || p.v.length % 3 || p.t.length % 3 || !p.t.length) throw bad('The design did not arrive whole.');
      total += p.v.length + p.t.length; if (total > 3e6) throw bad('That design is too detailed. Try a higher Simplify setting.');
      var n = p.v.length / 3, col = Number(p.color); if (!(col in o.colors)) throw bad('The colors are missing.');
      return { name: text(p.name, 40), color: col, v: p.v.map(function (q) { return num(q, -130, 130); }), t: p.t.map(function (q) { if (typeof q !== 'number' || q % 1 || q < 0 || q >= n) throw bad('The design did not arrive whole.'); return q; }) };
    }) };
  });
  o.preview = image(d.preview, 4e6); o.sticker = image(d.sticker, 12e6); o.photo = image(d.photo, 8e6);
  return o;
}
function num(v, lo, hi) { if (typeof v !== 'number' || !isFinite(v) || v < lo || v > hi) throw bad('The design did not arrive whole.'); return v; }
function image(s, max) { // only real PNG or JPEG data
  if (!s) return null; var m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+\/]+=*)$/.exec(s); if (!m || m[2].length > max) throw bad('The photo is too large to send.');
  if (m[1] === 'png' ? m[2].slice(0, 11) !== 'iVBORw0KGgo' : m[2].slice(0, 4) !== '/9j/') throw bad('The photo could not be read.'); return { type: m[1], b64: m[2] };
}

// ---------- 3MF ----------
function xml(s) { return String(s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }
/* objects: [{name,x,y,parts:[{name,color,v,t}]}], colors: [{hex,slot}], settings: project settings or null. Returns {path: text}. */
function files3mf(title, objects, colors, settings) {
  var r = function (n) { return String(Math.round(n * 1e4) / 1e4); }, H = '<?xml version="1.0" encoding="UTF-8"?>\n', objs = [], items = '', cfg = '', inst = '', id = 1;
  objects.forEach(function (o) {
    var ids = []; o.parts.forEach(function (p) { var s = ['<object id="' + id + '" type="model"><mesh><vertices>'], i;
      for (i = 0; i < p.v.length; i += 3) s.push('<vertex x="' + r(p.v[i]) + '" y="' + r(p.v[i + 1]) + '" z="' + r(p.v[i + 2]) + '"/>'); s.push('</vertices><triangles>');
      for (i = 0; i < p.t.length; i += 3) s.push('<triangle v1="' + p.t[i] + '" v2="' + p.t[i + 1] + '" v3="' + p.t[i + 2] + '"/>'); s.push('</triangles></mesh></object>'); objs.push(s.join('')); ids.push(id++); });
    var w = id++, base = colors[o.parts[0].color].slot;
    objs.push('<object id="' + w + '" type="model"><components>' + ids.map(function (i) { return '<component objectid="' + i + '" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>'; }).join('') + '</components></object>');
    items += '<item objectid="' + w + '" transform="1 0 0 0 1 0 0 0 1 ' + r(o.x) + ' ' + r(o.y) + ' 0" printable="1"/>';
    cfg += '  <object id="' + w + '">\n    <metadata key="name" value="' + xml(o.name) + '"/>\n    <metadata key="extruder" value="' + base + '"/>\n' + o.parts.map(function (p, i) { return '    <part id="' + ids[i] + '" subtype="normal_part">\n      <metadata key="name" value="' + xml(p.name) + '"/>\n      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>\n      <metadata key="extruder" value="' + colors[p.color].slot + '"/>\n    </part>\n'; }).join('') + '  </object>\n';
    inst += '    <model_instance>\n      <metadata key="object_id" value="' + w + '"/>\n      <metadata key="instance_id" value="0"/>\n      <metadata key="identify_id" value="' + w + '"/>\n    </model_instance>\n';
  });
  var f = {};
  f['[Content_Types].xml'] = H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>';
  f['_rels/.rels'] = H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
  f['3D/3dmodel.model'] = H + '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">' + (settings ? 'BambuStudio-02.06.00.51' : 'Keychain Designer') + '</metadata>' + (settings ? '<metadata name="BambuStudio:3mfVersion">1</metadata>' : '') + '<metadata name="Title">' + xml(title) + '</metadata><resources>' + objs.join('') + '</resources><build>' + items + '</build></model>';
  f['Metadata/model_settings.config'] = H + '<config>\n' + cfg + (settings ? '  <plate>\n    <metadata key="plater_id" value="1"/>\n    <metadata key="plater_name" value=""/>\n    <metadata key="locked" value="false"/>\n' + inst + '  </plate>\n' : '') + '</config>\n';
  if (settings) { var st = JSON.parse(JSON.stringify(settings)); colors.forEach(function (c) { st.filament_colour[c.slot - 1] = c.hex; }); f['Metadata/project_settings.config'] = JSON.stringify(st, null, 1); }
  return f;
}
function addHolder(o, priv) { // the private half of the badge
  var h = priv[o.holder], b = o.objects[0]; b.x = h.place[0]; b.y = h.place[1];
  b.parts.push({ name: 'Holder', color: 0, v: h.top.v, t: h.top.t }); h.parts.forEach(function (p) { b.parts.push({ name: p.name, color: 0, v: p.v, t: p.t }); }); return h.settings;
}

// ---------- saving and telling the owner ----------
function rootFolder(kind) { var p = PropertiesService.getScriptProperties(), id = p.getProperty('folder_' + kind); if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} } var n = DriveApp.createFolder(SHOPS[kind].folder); p.setProperty('folder_' + kind, n.getId()); return n; }
function privateShapes() { var it = DriveApp.searchFiles("title = '" + PRIVATE_FILE + "' and trashed = false and 'me' in owners"); if (!it.hasNext()) throw new Error(PRIVATE_FILE + ' is missing from Drive'); return JSON.parse(it.next().getBlob().getDataAsString()); }
function take(o) {
  var props = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache(), lock = LockService.getScriptLock(), id;
  lock.waitLock(25000);
  try {
    var had = cache.get(o.key); if (had === 'busy') throw bad('Your design is still being saved. Give it a minute.'); if (had) return had;
    var day = 'n' + Utilities.formatDate(new Date(), 'America/Denver', 'yyyyMMdd'), last = JSON.parse(props.getProperty('count_' + o.kind) || '{}'), n = last.day === day ? last.n : 0;
    if (n >= MAX_PER_DAY) throw bad('We are full for today. Please try again tomorrow.');
    props.setProperty('count_' + o.kind, JSON.stringify({ day: day, n: n + 1 }));
    var k = Number(props.getProperty('last_' + o.kind) || 1000) + 1; props.setProperty('last_' + o.kind, String(k)); id = SHOPS[o.kind].letter + '-' + k; cache.put(o.key, 'busy', 360);
  } finally { lock.releaseLock(); }
  try {
    var settings = o.kind === 'badge' ? addHolder(o, privateShapes()) : null;
    var what = o.kind === 'badge' ? (o.holder === 'slider' ? 'Slider_Holder' : 'YubiKey_Badge') : 'keytag';
    var stem = id + '_' + (o.words || o.name).replace(/[^A-Za-z0-9 _-]+/g, '').trim().replace(/\s+/g, '_').slice(0, 40) + '_' + what + '_v1';
    var f = files3mf(stem.replace(/_/g, ' '), o.objects, o.colors, settings);
    var zip = Utilities.zip(Object.keys(f).map(function (p) { return Utilities.newBlob(f[p], 'application/octet-stream', p); }), stem + '.3mf').setContentType('model/3mf').setName(stem + '.3mf');
    var pic = function (i, n) { return i && Utilities.newBlob(Utilities.base64Decode(i.b64), 'image/' + i.type, stem + '_' + n + (i.type === 'png' ? '.png' : '.jpg')); };
    var preview = pic(o.preview, 'preview'), sticker = pic(o.sticker, 'sticker'), photo = pic(o.photo, 'photo');
    var dir = rootFolder(o.kind).createFolder(id + ' ' + o.name); [zip, preview, sticker, photo].forEach(function (b) { if (b) dir.createFile(b); });
    var info = { id: id, status: 'new', received: new Date().toISOString(), product: what, words: o.words, font: o.font, quantity: o.qty, colors: o.colors, customer: { name: o.name, email: o.email, etsy: o.ref, note: o.note }, file: stem + '.3mf' };
    dir.createFile(id + '_order.json', JSON.stringify(info, null, 1), 'application/json');
    cache.put(o.key, id, 21600);
    var body = ['New ' + o.kind + ' order ' + id, '', 'Product: ' + what.replace(/_/g, ' '), 'Quantity: ' + o.qty, 'Words: ' + (o.words || '(none)'), 'Colors: ' + o.colors.map(function (c) { return 'head ' + c.slot + ' ' + c.hex; }).join(', '), '', 'Customer: ' + o.name, 'Email: ' + o.email, 'Etsy order: ' + (o.ref || '(none)'), 'Note: ' + (o.note || '(none)'), '', 'Files: ' + dir.getUrl()].join('\n');
    try { MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), replyTo: o.email, subject: 'New ' + o.kind + ' order ' + id + ': ' + what.replace(/_/g, ' '), body: body, attachments: [zip, preview].filter(function (b) { return b && b.getBytes().length < 1e7; }) }); } catch (err) { console.error('Order saved, email failed: ' + err); }
    return id;
  } catch (err) { cache.remove(o.key); throw err; }
}

/* Run this once from the editor. It asks for permission, makes the two folders and emails you. */
function setup() { var p = privateShapes(); if (!p.slider || !p.yubikey) throw new Error('The badge file is not right'); MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Order inbox is ready', 'Badge orders: ' + rootFolder('badge').getUrl() + '\nKeychain orders: ' + rootFolder('keychain').getUrl()); }
if (typeof module !== 'undefined') module.exports = { check: check, files3mf: files3mf, addHolder: addHolder };
