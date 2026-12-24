/* Shared order form. With no orderUrl the pages stay in owner mode (Save buttons).
   Add ?preview to the address to see the customer version before orders are switched on. */
window.Order = (() => {
  const shop = window.SHOP || {}, q = new URLSearchParams(location.search), preview = q.has('preview'), on = !q.has('owner') && (!!shop.orderUrl || preview);
  let getOrder = null, dlg = null, sent = false, key = '';
  const css = `body.ordering .owner{display:none!important} body:not(.ordering) .customer{display:none!important}
  #order{width:min(440px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;background:#1e2125;color:#e8e6e3;border:1px solid #2e3237;border-radius:14px;padding:20px;font:16px/1.45 system-ui,sans-serif}
  #order::backdrop{background:#000a} #order h2{margin:0 0 12px;font-size:20px} #order img{display:block;height:150px;margin:0 auto 14px;border-radius:8px}
  #order label{display:block;margin:0 0 12px;color:#c5c9ce;font-size:14px} #order input:not([type=checkbox]),#order textarea{display:block;width:100%;margin-top:4px;background:#121417;color:#fff;border:1px solid #454b52;border-radius:8px;padding:10px;font:16px system-ui,sans-serif;height:auto}
  #order textarea{min-height:70px} #order .ck{display:flex;gap:10px;align-items:flex-start;justify-content:flex-start} #order .ck input{width:20px;height:20px;flex:none;accent-color:#ff8a3d}
  #order .two{display:grid;grid-template-columns:2fr 1fr;gap:10px} #order .hp{position:absolute;left:-9999px} #order .row{display:flex;gap:8px;margin-top:6px} #order .row button{flex:1}
  #order [hidden]{display:none!important} #order .msg{min-height:22px;color:#ffb454;font-size:14px;margin:0} #order p.fine{font-size:13px;color:#9aa0a6;margin:0 0 8px} .switch{color:#ff8a3d}`;
  const html = `<form method="dialog"><h2>Send your design</h2><img alt="Your design" id="oPic">
    <label>Your name<input id="oName" autocomplete="name" maxlength="60" required></label>
    <label>Email<input id="oMail" type="email" autocomplete="email" maxlength="120" required></label>
    <div class="two"><label>Etsy order number, if you have one<input id="oRef" maxlength="40"></label><label>How many<input id="oQty" type="number" inputmode="numeric" min="1" max="50" value="1" required></label></div>
    <label>Anything we should know?<textarea id="oNote" maxlength="600"></textarea></label>
    <label class="hp" aria-hidden="true">Website<input id="oWeb" tabindex="-1" autocomplete="off"></label>
    <label class="ck" id="oOkRow"><input type="checkbox" id="oOk"><span>This is my photo, or I have permission to use it.</span></label>
    <p class="fine">Your design, photo and contact details go to <span class="shop"></span> to make your order. Nothing is charged here.</p>
    <p class="msg" id="oMsg" role="status"></p><div class="row"><button type="button" class="btn ghost" id="oNo">Back</button><button type="submit" class="btn" id="oGo">Send</button></div></form>
    <div id="oDone" hidden><h2>Got it!</h2><p>Your design is with <span class="shop"></span>. Your order number is <b id="oId"></b>. Please take a screenshot of it.</p><button type="button" class="btn" id="oClose">Done</button></div>`;
  const $ = id => document.getElementById(id);
  function build() {
    dlg = document.createElement('dialog'); dlg.id = 'order'; dlg.innerHTML = html; document.body.appendChild(dlg); dlg.querySelectorAll('.shop').forEach(e => { e.textContent = shop.name || 'the shop'; });
    $('oNo').onclick = $('oClose').onclick = () => dlg.close();
    dlg.addEventListener('cancel', e => { if ($('oGo').disabled) e.preventDefault(); });
    dlg.querySelector('form').onsubmit = async e => { e.preventDefault(); if ($('oGo').disabled) return;
      if (!$('oOkRow').hidden && !$('oOk').checked) { $('oMsg').textContent = 'Please tick the photo box first.'; return; }
      if (preview && !shop.orderUrl) { $('oMsg').textContent = 'Preview only. Orders are not switched on yet.'; return; }
      $('oGo').disabled = $('oNo').disabled = true; $('oMsg').textContent = 'Sending your design…';
      try {
        const d = await getOrder(); d.key = key; // the same key on a retry, so one order never arrives twice
        d.customer = { name: $('oName').value, email: $('oMail').value, ref: $('oRef').value, qty: +$('oQty').value, note: $('oNote').value }; d.website = $('oWeb').value;
        const r = await fetch(shop.orderUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(d) }), a = await r.json();
        if (!a.ok) throw new Error(a.error || 'The order was not accepted.');
        sent = true; $('oId').textContent = a.id; dlg.querySelector('form').hidden = true; $('oDone').hidden = false;
      } catch (err) { $('oMsg').textContent = (err instanceof TypeError ? 'No connection. ' : err.message + ' ') + 'Your design is still here, so you can try again.'; }
      $('oGo').disabled = $('oNo').disabled = false; };
  }
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  document.body.classList.toggle('ordering', on);
  return { on, open(pic, hasPhoto, make) { if (!dlg) build(); getOrder = make; if (sent) { sent = false; $('oNote').value = ''; }
    const b = new Uint8Array(12); crypto.getRandomValues(b); key = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    dlg.querySelector('form').hidden = false; $('oDone').hidden = true; $('oMsg').textContent = ''; $('oPic').src = pic; $('oOkRow').hidden = !hasPhoto; $('oOk').checked = false; dlg.showModal(); } };
})();
