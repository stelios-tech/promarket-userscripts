// ==UserScript==
// @name         Μαζική μετάφραση EN Shopranos
// @version      1.9
// @description  Μαζική μετάφραση προϊόντων στα αγγλικά με το κουμπί Translate του Shopranos
// @match        https://shopadmin.shopranos.eu/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @updateURL    https://raw.githubusercontent.com/stelios-tech/promarket-userscripts/main/metafrasi-en.user.js
// @downloadURL  https://raw.githubusercontent.com/stelios-tech/promarket-userscripts/main/metafrasi-en.user.js
// ==/UserScript==

(function () {
  'use strict';

  // ===== Ρυθμίσεις =====
  const OVERWRITE_EXISTING = false; // false = δεν πειράζει προϊόντα που έχουν ήδη αγγλικό κείμενο
  const WAIT_AFTER_SAVE_MS = 3000;  // αναμονή μετά το Save πριν πάει στο επόμενο
  // Τα πεδία τα διαλέγεις από το πλαίσιο (Τίτλος / Περιγραφή)
  const getChosen = () => GM_getValue('trFields', ['Description']);
  // =====================

  GM_addStyle(`
    .tr-panel{position:fixed;right:20px;bottom:20px;z-index:99999;background:#fff;border:1px solid #d7dde4;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.15);padding:12px 14px;font:13px Inter,system-ui,sans-serif;color:#1f2430;display:flex;flex-direction:column;gap:8px;width:270px}
    .tr-panel b{font-weight:600}
    .tr-row{display:flex;gap:6px;flex-wrap:wrap}
    .tr-btn{border:none;border-radius:6px;padding:7px 12px;font:600 13px Inter,system-ui,sans-serif;cursor:pointer;background:#0072b2;color:#fff}
    .tr-btn:hover{background:#005a8c}
    .tr-btn.sec{background:#e6f1f8;color:#005a8c}
    .tr-btn.stop{background:#fce9dc;color:#a63d00}
    .tr-btn:disabled{opacity:.5;cursor:default}
    .tr-msg{font-size:12px;color:#4b5563}
    .tr-msg.warn{color:#a63d00;font-weight:600}
    .tr-bar{height:6px;background:#e6f1f8;border-radius:3px;overflow:hidden}
    .tr-bar > div{height:100%;background:#0072b2}
  `);

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const visible = el => el && el.offsetParent !== null;
  function findText(root, text) {
    return [...root.querySelectorAll('*')].filter(el =>
      visible(el) && el.textContent.trim() === text &&
      ![...el.children].some(c => c.textContent.trim() === text));
  }
  const clickable = el => el.closest('button, a, [role="button"], [role="option"], li') || el;

  // Κατάσταση σειράς (μένει αποθηκευμένη ανάμεσα στις σελίδες)
  const S = {
    get: () => GM_getValue('trState', { queue: [], i: 0, auto: false, done: 0, skipped: 0, failed: [] }),
    set: s => GM_setValue('trState', s),
    clear: () => GM_setValue('trState', { queue: [], i: 0, auto: false, done: 0, skipped: 0, failed: [] })
  };

  const panel = document.createElement('div');
  panel.className = 'tr-panel';
  panel.style.display = 'none';
  document.body.appendChild(panel);

  const isProductList = () => /^\/products\/?$/.test(location.pathname);
  const isProductPage = () => /\/products\/[^/]+/.test(location.pathname);

  // ----- Μετάφραση πεδίων -----
  const tCount = el => findText(el, 'Translate').length;
  const LANGS = ['Default', 'Greek', 'English'];

  // Για κάθε κουμπί Translate βρίσκουμε: τη δική του επιλογή γλώσσας, το πεδίο κειμένου και την ετικέτα του
  function getFields() {
    return findText(document, 'Translate').map(t => {
      const btn = clickable(t);
      let row = btn.parentElement;
      while (row && !row.querySelector('[class*="singleValue"]')) row = row.parentElement;
      let box = row;
      while (box && box.parentElement && tCount(box.parentElement) === 1) box = box.parentElement;
      if (!row || !box) return null;
      const editor = box.querySelector('textarea, [contenteditable="true"], input[type="text"]:not([role="combobox"]), input:not([type]):not([role="combobox"])');
      const text = box.innerText.trim();
      const label = ['Description', 'Subtitle', 'Title'].find(l => text.startsWith(l)) || (editor && editor.tagName === 'TEXTAREA' ? 'Description' : '?');
      return { btn, row, editor, label };
    }).filter(f => f && f.editor);
  }

  const readVal = ed => (ed.value ?? ed.innerText ?? '').trim();
  // Η επιλογή γλώσσας είναι react-select: η τιμή είναι στο στοιχείο «singleValue»
  const langOf = row => {
    const v = row.querySelector('[class*="singleValue"]');
    return v ? v.textContent.trim() : null;
  };

  const openOptions = () => [...document.querySelectorAll('[role="option"], [id*="-option-"], [class*="-option"]')].filter(visible);

  // Με έως 3 προσπάθειες, γιατί το μενού καμιά φορά αργεί να ανοίξει ή να κλείσει
  async function setLang(row, lang) {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (await setLangOnce(row, lang)) return true;
      await sleep(1000);
      if (langOf(row) === lang) return true;
    }
    return false;
  }

  async function setLangOnce(row, lang) {
    if (langOf(row) === lang) return true;
    // περιμένουμε να κλείσει τυχόν μενού που είναι ακόμα ανοιχτό
    for (let i = 0; i < 10 && openOptions().length; i++) await sleep(200);
    const value = row.querySelector('[class*="singleValue"]');
    const control = value && (value.closest('[class*="control"]') || value.parentElement);
    if (!control) return false;
    // Το react-select ανοίγει με mousedown, όχι με click
    control.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
    let opt = null;
    for (let i = 0; i < 15 && !opt; i++) {
      await sleep(200);
      opt = openOptions().find(el => el.textContent.trim() === lang);
    }
    if (!opt) {
      const inp = row.querySelector('input[role="combobox"]');
      if (inp) inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return false;
    }
    opt.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
    opt.click();
    for (let i = 0; i < 20; i++) {
      await sleep(200);
      if (langOf(row) === lang) return true;
    }
    return false;
  }

  // Αλλαγή τιμής σε πεδίο React (ώστε η σελίδα να «δει» την αλλαγή)
  function setValue(ed, v) {
    if (ed.isContentEditable) { ed.innerText = v; }
    else {
      const proto = ed.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(ed, v);
    }
    ed.dispatchEvent(new Event('input', { bubbles: true }));
    ed.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // Επιστρέφει { done, skipped, errors[] }
  async function translateAll(msg, auto) {
    const res = { done: 0, skipped: 0, errors: [] };
    const name = l => l === 'Title' ? 'Τίτλος' : l === 'Description' ? 'Περιγραφή' : l;
    const chosen = getChosen();
    const fields = getFields().filter(f => chosen.includes(f.label));
    if (!fields.length) { res.errors.push('δεν βρέθηκαν πεδία για μετάφραση'); return res; }

    for (const f of fields) {
      const overwrite = f.label === 'Title' || OVERWRITE_EXISTING; // ο τίτλος ξαναπερνιέται πάντα

      // 1. Ελληνικό κείμενο (Default)
      if (!(await setLang(f.row, 'Default'))) { res.errors.push(name(f.label) + ': δεν άλλαξε σε Default'); continue; }
      const source = readVal(f.editor);
      if (!source) { res.errors.push(name(f.label) + ': δεν υπάρχει ελληνικό κείμενο'); continue; }

      // 2. Αγγλικά
      if (!(await setLang(f.row, 'English'))) { res.errors.push(name(f.label) + ': δεν άλλαξε σε English'); continue; }
      await sleep(300);
      const before = readVal(f.editor);
      if (before && before !== source && !overwrite) {
        if (auto) { res.skipped++; continue; }
        if (!confirm('Το πεδίο ' + name(f.label) + ' έχει ήδη αγγλικό κείμενο. Να αντικατασταθεί;')) { res.skipped++; continue; }
      }
      // αδειάζουμε το αγγλικό πεδίο, ώστε να φαίνεται καθαρά το νέο αποτέλεσμα
      if (before) { setValue(f.editor, ''); await sleep(300); }

      // 3. Translate
      msg.textContent = 'Μεταφράζω: ' + name(f.label) + '…';
      const t = findText(f.row, 'Translate')[0] || f.btn;
      const target = t.closest('button') || t;
      if (target.disabled) { if (before) setValue(f.editor, before); res.errors.push(name(f.label) + ': το Translate είναι ανενεργό'); continue; }
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(type =>
        target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 })));
      target.click();
      let changed = false, dialog = false;
      for (let i = 0; i < 80; i++) {
        await sleep(500);
        if (readVal(f.editor)) { changed = true; break; }
        if ([...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].some(visible)) { dialog = true; break; }
      }
      if (!changed) {
        if (before) setValue(f.editor, before); // επαναφορά του παλιού κειμένου, να μη μείνει κενό
        res.errors.push(name(f.label) + (dialog ? ': άνοιξε παράθυρο μετά το Translate' : ': το Translate δεν έδωσε κείμενο'));
        continue;
      }
      await sleep(500);
      f.editor.dispatchEvent(new Event('input', { bubbles: true }));
      res.done++;
    }
    return res;
  }

  async function clickSave() {
    const save = findText(document, 'Save').map(clickable)[0];
    if (!save) return 'δεν βρέθηκε το Save';
    for (let i = 0; i < 10 && save.disabled; i++) await sleep(300);
    if (save.disabled) return 'το Save είναι ανενεργό';
    save.click();
    await sleep(WAIT_AFTER_SAVE_MS);
    return '';
  }

  function goNext(s) {
    s.i++;
    S.set(s);
    if (s.i < s.queue.length) location.href = s.queue[s.i];
    else { s.auto = false; S.set(s); lastKey = ''; render(); }
  }

  // ----- Αυτόματη λειτουργία σε κάθε προϊόν -----
  let running = false;
  async function autoRun(msg) {
    if (running) return;
    running = true;
    const s = S.get();
    // περιμένουμε να φορτώσει η σελίδα (μέχρι 20")
    for (let i = 0; i < 40 && !findText(document, 'Translate').length; i++) await sleep(500);
    if (!S.get().auto) { running = false; return; }
    const tf = getFields().find(f => f.label === 'Title');
    const pname = (tf && readVal(tf.editor)) || location.pathname.split('/').pop();
    const fail = why => s.failed.push({ path: s.queue[s.i], name: pname, why });
    try {
      if (!findText(document, 'Translate').length) fail('η σελίδα δεν φόρτωσε');
      else {
        const r = await translateAll(msg, true);
        if (r.done > 0) {
          const err = await clickSave();
          if (err) fail(err); else s.done++;
        } else if (!r.errors.length) s.skipped++;
        r.errors.forEach(fail);
      }
    } catch (e) { fail('σφάλμα: ' + e.message); }
    running = false;
    if (S.get().auto) goNext(s);
  }

  // ----- Report -----
  const esc = t => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function openReport(failed, s) {
    const rows = failed.map((f, i) => '<tr><td>' + (i + 1) + '</td><td><a href="' + location.origin + f.path + '" target="_blank">' + esc(f.name || f.path.split('/').pop()) + '</a></td><td>' + esc(f.why) + '</td></tr>').join('');
    const html = '<!doctype html><html lang="el"><head><meta charset="utf-8"><title>Report μετάφρασης</title><style>' +
      'body{font:14px Inter,system-ui,sans-serif;color:#1f2430;margin:32px;background:#f4f5f7}h1{font-size:20px}' +
      'table{border-collapse:collapse;width:100%;background:#fff;border-radius:8px;overflow:hidden}th,td{text-align:left;padding:10px 14px;border-bottom:1px solid #eef0f3}' +
      'th{background:#e6f1f8;color:#005a8c}a{color:#005a8c;font-weight:600}td:last-child{color:#a63d00}</style></head><body>' +
      '<h1>Report μαζικής μετάφρασης · ' + new Date().toLocaleString('el-GR') + '</h1>' +
      '<p>Μεταφράστηκαν: <b>' + s.done + '</b> · Παραλείφθηκαν: <b>' + s.skipped + '</b> · Προβλήματα: <b>' + failed.length + '</b></p>' +
      '<table><thead><tr><th>#</th><th>Προϊόν (άνοιγμα για διόρθωση)</th><th>Τι έγινε</th></tr></thead><tbody>' + rows + '</tbody></table></body></html>';
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    window.open(url, '_blank');
  }

  function downloadCsv(failed) {
    const q = v => '"' + String(v || '').replace(/"/g, '""') + '"';
    const lines = ['Προϊόν;Πρόβλημα;Link'].concat(failed.map(f => [q(f.name), q(f.why), q(location.origin + f.path)].join(';')));
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'report-metafrasis-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
  }

  // ----- Πάνελ -----
  let lastKey = '';
  function render() {
    const s = S.get();
    const inQueue = s.queue.length && s.queue[s.i] === location.pathname;
    const key = location.pathname + '|' + s.auto + '|' + s.i + '|' + s.queue.length;
    if (key === lastKey) return;
    lastKey = key;
    panel.innerHTML = '';

    const addChoices = () => {
      const wrap = document.createElement('div'); wrap.className = 'tr-row';
      [['Title', 'Τίτλος'], ['Description', 'Περιγραφή']].forEach(([key, name]) => {
        const lab = document.createElement('label');
        lab.style.cssText = 'display:flex;align-items:center;gap:5px;cursor:pointer;margin-right:10px';
        const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = getChosen().includes(key);
        cb.onchange = () => {
          const c = new Set(getChosen()); cb.checked ? c.add(key) : c.delete(key);
          GM_setValue('trFields', [...c]);
        };
        lab.append(cb, document.createTextNode(name));
        wrap.appendChild(lab);
      });
      panel.appendChild(wrap);
    };
    const add = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; panel.appendChild(e); return e; };

    // Τέλος σειράς: αναφορά
    if (s.queue.length && s.i >= s.queue.length) {
      add('div', '', '<b>Η μαζική μετάφραση τελείωσε</b>');
      const failed = s.failed.map(f => typeof f === 'string' ? { path: f, name: '', why: 'παλιά εκτέλεση' } : f);
      const products = new Set(failed.map(f => f.path)).size;
      add('div', 'tr-msg', 'Μεταφράστηκαν: <b>' + s.done + '</b> · Παραλείφθηκαν: <b>' + s.skipped + '</b> · Με πρόβλημα: <b>' + products + '</b> προϊόντα');
      if (failed.length) {
        const list = add('div', 'tr-msg warn');
        list.style.cssText = 'max-height:220px;overflow:auto;font-weight:400';
        list.innerHTML = failed.map(f => '<div style="margin-bottom:6px"><a href="' + f.path + '" target="_blank" style="color:#005a8c;font-weight:600">' + esc(f.name || f.path.split('/').pop()) + '</a><br>' + esc(f.why) + '</div>').join('');
        const row = add('div', 'tr-row');
        const rep = document.createElement('button'); rep.className = 'tr-btn'; rep.type = 'button'; rep.textContent = 'Αναλυτικό report';
        rep.onclick = () => openReport(failed, s);
        const csv = document.createElement('button'); csv.className = 'tr-btn sec'; csv.type = 'button'; csv.textContent = 'Λήψη Excel (CSV)';
        csv.onclick = () => downloadCsv(failed);
        row.append(rep, csv);
      }
      const ok = add('button', 'tr-btn sec'); ok.type = 'button'; ok.textContent = 'Κλείσιμο';
      ok.onclick = () => { S.clear(); lastKey = ''; render(); };
      panel.style.display = 'flex';
      return;
    }

    // Σε εξέλιξη
    if (inQueue) {
      add('div', '', '<b>Μαζική μετάφραση</b> · ' + (s.i + 1) + ' από ' + s.queue.length);
      const bar = add('div', 'tr-bar', '<div style="width:' + Math.round(100 * s.i / s.queue.length) + '%"></div>');
      const msg = add('div', 'tr-msg', s.auto ? 'Μην κλείσεις την καρτέλα. Μπορείς να τη σταματήσεις όποτε θέλεις.' : 'Σε παύση.');
      const row = add('div', 'tr-row');
      if (s.auto) {
        const stop = document.createElement('button'); stop.className = 'tr-btn stop'; stop.type = 'button'; stop.textContent = 'Παύση';
        stop.onclick = () => { const t = S.get(); t.auto = false; S.set(t); lastKey = ''; render(); };
        row.appendChild(stop);
        autoRun(msg);
      } else {
        const go = document.createElement('button'); go.className = 'tr-btn'; go.type = 'button'; go.textContent = 'Συνέχεια';
        go.onclick = () => { const t = S.get(); t.auto = true; S.set(t); lastKey = ''; render(); };
        const end = document.createElement('button'); end.className = 'tr-btn sec'; end.type = 'button'; end.textContent = 'Ακύρωση';
        end.onclick = () => { S.clear(); lastKey = ''; render(); };
        row.append(go, end);
      }
      panel.style.display = 'flex';
      return;
    }

    // Λίστα προϊόντων: έναρξη
    if (isProductList()) {
      add('div', '', '<b>Μαζική μετάφραση EN</b>');
      addChoices();
      const msg = add('div', 'tr-msg', 'Τσέκαρε τα προϊόντα που θέλεις (ή κανένα για όλα της σελίδας) και πάτα Έναρξη.');
      const go = add('button', 'tr-btn'); go.type = 'button'; go.textContent = 'Έναρξη';
      go.onclick = () => {
        const rows = [...document.querySelectorAll('tbody tr')];
        const checked = rows.filter(r => r.querySelector('input[type="checkbox"]:checked'));
        const use = checked.length ? checked : rows;
        const links = [...new Set(use.map(r => {
          const a = r.querySelector('a[href*="/products/"]');
          return a ? new URL(a.href, location.origin).pathname : null;
        }).filter(p => p && /\/products\/[^/]+/.test(p)))];
        if (!links.length) { msg.className = 'tr-msg warn'; msg.textContent = 'Δεν βρήκα συνδέσμους προϊόντων στη λίστα. Στείλε μου screenshot για να το προσαρμόσω.'; return; }
        const ch = getChosen();
        if (!ch.length) { msg.className = 'tr-msg warn'; msg.textContent = 'Διάλεξε τουλάχιστον Τίτλο ή Περιγραφή.'; return; }
        if (!confirm('Θα μεταφραστούν (' + ch.map(c => c === 'Title' ? 'Τίτλος' : 'Περιγραφή').join(' + ') + ') ' + links.length + ' προϊόντα και θα γίνει Save σε καθένα.\nΟι τίτλοι ξαναμεταφράζονται πάντα. Οι περιγραφές που έχουν ήδη αγγλικά παραλείπονται.\n\nΣυνέχεια;')) return;
        S.set({ queue: links, i: 0, auto: true, done: 0, skipped: 0, failed: [] });
        location.href = links[0];
      };
      panel.style.display = 'flex';
      return;
    }

    // Μεμονωμένο προϊόν: κουμπί για ένα
    if (isProductPage() && findText(document, 'Translate').length) {
      add('div', '', '<b>Μετάφραση EN</b>');
      addChoices();
      const msg = add('div', 'tr-msg', 'Μεταφράζει τα πεδία της καρτέλας που βλέπεις.');
      const b = add('button', 'tr-btn'); b.type = 'button'; b.textContent = 'Μετάφραση';
      b.onclick = async () => { b.disabled = true; const r = await translateAll(msg, false); msg.className = 'tr-msg warn'; msg.textContent = (r.done ? 'Έτοιμο. Έλεγξε και πάτα Save.' : 'Δεν έγινε μετάφραση.') + (r.errors.length ? ' Προβλήματα: ' + r.errors.join(' · ') : ''); b.disabled = false; };
      panel.style.display = 'flex';
      return;
    }

    panel.style.display = 'none';
  }

  setInterval(render, 1000);
})();
