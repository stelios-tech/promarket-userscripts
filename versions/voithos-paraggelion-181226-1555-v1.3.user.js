// ==UserScript==
// @name         Βοηθός Παραγγελιών Shopranos
// @version      1.3
// @description  Σημερινές παραγγελίες, σύνολο ημέρας, έλεγχος ERP (με «Πέρασε» για όσες ελέγξατε) και ειδοποιήσεις νέων παραγγελιών
// @match        https://shopadmin.shopranos.eu/*
// @grant        GM_notification
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @updateURL    https://raw.githubusercontent.com/stelios-tech/promarket-userscripts/main/voithos-paraggelion.user.js
// @downloadURL  https://raw.githubusercontent.com/stelios-tech/promarket-userscripts/main/voithos-paraggelion.user.js
// ==/UserScript==

(function () {
  'use strict';

  // ===== Ρυθμίσεις (άλλαξε τα νούμερα αν θέλεις) =====
  const RELOAD_MINUTES = 2;     // κάθε πόσα λεπτά ανανεώνεται η λίστα (μόνο όταν δεν τη χρησιμοποιείς)
  const ERP_GRACE_MINUTES = 10; // μετά από πόσα λεπτά χωρίς ERP θεωρείται πρόβλημα
  const NEW_MINUTES = 15;       // πόσο ώρα μένει η τελεία «Νέα»
  const BIG_AMOUNT = 500;       // ποσά πάνω από αυτό εμφανίζονται έντονα
  // ====================================================

  // Χρώματα κατάλληλα για δυσχρωματοψία: μπλε = εντάξει/σήμερα, πορτοκαλί = πρόβλημα, γκρι = αναμονή
  GM_addStyle(`
    .pm-glass{background:rgba(255,255,255,.78);-webkit-backdrop-filter:blur(12px) saturate(1.4);backdrop-filter:blur(12px) saturate(1.4);border:1px solid rgba(255,255,255,.7);box-shadow:0 6px 24px rgba(16,40,60,.14),inset 0 0 0 1px rgba(0,90,140,.06)}
    .pm-bar{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:99999;display:flex;align-items:center;gap:4px;padding:4px;border-radius:999px;font:600 13px Inter,system-ui,sans-serif;color:#1f2a37}
    .pm-seg{display:flex;align-items:center;gap:7px;padding:6px 12px;border-radius:999px;border:none;background:transparent;font:inherit;color:inherit;white-space:nowrap}
    .pm-seg b{color:#005a8c}
    .pm-dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}
    button.pm-seg{cursor:pointer}
    button.pm-seg:hover{background:rgba(0,114,178,.08)}
    .pm-seg.pm-bad{background:#fce9dc;color:#a63d00}
    .pm-seg.pm-bad:hover{background:#f9d9c2}
    .pm-sep{width:1px;height:18px;background:rgba(31,42,55,.12)}
    .pm-pop{position:fixed;top:56px;left:50%;transform:translateX(-50%);z-index:99999;width:360px;max-height:70vh;overflow:auto;border-radius:16px;padding:14px;font:13px/1.45 Inter,system-ui,sans-serif;color:#1f2a37;display:none}
    .pm-pop h3{margin:2px 2px 4px;font-size:14px;font-weight:700}
    .pm-pop p{margin:0 2px 10px;color:#4b5563;font-size:12px}
    .pm-item{background:rgba(255,255,255,.85);border:1px solid rgba(0,0,0,.06);border-radius:12px;padding:10px 12px;margin-bottom:8px}
    .pm-item .pm-top{display:flex;justify-content:space-between;gap:8px;font-weight:600}
    .pm-item .pm-name{color:#4b5563;font-size:12px;margin:2px 0 8px}
    .pm-row{display:flex;gap:6px}
    .pm-btn{border:none;border-radius:8px;padding:7px 12px;font:600 12px Inter,system-ui,sans-serif;cursor:pointer;min-height:32px}
    .pm-btn.pm-pri{background:#0072b2;color:#fff}.pm-btn.pm-pri:hover{background:#005a8c}
    .pm-btn.pm-sec{background:#e6f1f8;color:#005a8c}.pm-btn.pm-sec:hover{background:#d3e7f3}
    .pm-btn.pm-link{background:none;color:#005a8c;padding:4px 6px;min-height:0}
    .pm-sub{font-size:11px;font-weight:700;letter-spacing:.04em;color:#4b5563;margin:12px 2px 6px;text-transform:uppercase}
    .pm-mini{display:flex;justify-content:space-between;align-items:center;padding:4px 2px;font-size:12px}
    .pm-toast{position:fixed;top:56px;left:50%;transform:translateX(-50%);z-index:100000;border-radius:12px;padding:8px 8px 8px 14px;display:none;align-items:center;gap:10px;font:600 13px Inter,system-ui,sans-serif;color:#1f2a37}

    /* Σημερινές: απαλό μπλε φόντο. Οι παλαιότερες μένουν όπως τις δείχνει το Shopranos */
    tr[data-pm="today"] td{background:#f1f7fc !important}
    tr[data-pm="today"] td[data-pm-code]{font-weight:600}
    tr[data-pm-first-old] td{border-top:2px solid #0072b2 !important}
    td[data-pm-code]{position:relative}
    td[data-pm-new]::before{content:"";position:absolute;left:4px;top:50%;width:8px;height:8px;margin-top:-4px;border-radius:50%;background:#0072b2}
    td[data-pm-new]{color:#005a8c !important}
    /* ERP */
    td[data-pm-erp="ok"], td[data-pm-erp="ok"] *, td[data-pm-erp="checked"], td[data-pm-erp="checked"] *{color:#0072b2 !important}
    td[data-pm-erp="bad"]{background:#fce9dc !important;box-shadow:inset 3px 0 0 #d55e00}
    td[data-pm-erp="bad"] *{color:#a63d00 !important}
    td[data-pm-erp="wait"]{background:#f3f4f6 !important}
    td[data-pm-big]{font-weight:700 !important}
    tr[data-pm-flash] td{animation:pmflash 1s ease 3}
    @keyframes pmflash{50%{background:#f9d9c2}}
    @media (prefers-reduced-motion: reduce){tr[data-pm-flash] td{animation:none;outline:2px solid #d55e00}}
  `);

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // ----- Μπάρα κατάστασης (μία γυάλινη κάψουλα) -----
  const bar = el('div', 'pm-bar pm-glass');
  bar.style.display = 'none';
  const segToday = el('span', 'pm-seg');
  const sep = el('span', 'pm-sep');
  const segErp = el('button', 'pm-seg');
  segErp.type = 'button';
  bar.append(segToday, sep, segErp);

  const pop = el('div', 'pm-pop pm-glass');
  pop.style.display = 'none';
  const toast = el('div', 'pm-toast pm-glass');
  document.body.append(bar, pop, toast);

  // ----- Ελεγμένες χειροκίνητα («Πέρασε στο ERP») -----
  const getIgnored = () => GM_getValue('erpIgnored', []);
  const setIgnored = list => GM_setValue('erpIgnored', list.slice(-500));

  function markChecked(code) {
    const list = getIgnored();
    if (!list.includes(code)) list.push(code);
    setIgnored(list);
    check();
    showToast(code + ' σημειώθηκε ότι πέρασε στο ERP', () => unmark(code));
    if (problems.length) renderPop(); else closePop();
  }
  function unmark(code) {
    setIgnored(getIgnored().filter(c => c !== code));
    check();
    if (pop.style.display !== 'none') renderPop();
  }

  function showToast(msg, undo) {
    toast.textContent = '';
    toast.append(el('span', '', '✓ ' + msg));
    if (undo) {
      const u = el('button', 'pm-btn pm-sec', 'Αναίρεση');
      u.type = 'button';
      u.onclick = () => { undo(); toast.style.display = 'none'; };
      toast.append(u);
    }
    toast.style.display = 'flex';
    clearTimeout(showToast.t);
    showToast.t = setTimeout(() => { toast.style.display = 'none'; }, 5000);
  }

  function flashRow(tr) {
    if (!tr) return;
    tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
    tr.setAttribute('data-pm-flash', '');
    setTimeout(() => tr.removeAttribute('data-pm-flash'), 3500);
  }

  // ----- Παράθυρο ERP -----
  let problems = [], checkedOnPage = [];
  function renderPop() {
    pop.textContent = '';
    if (problems.length) {
      pop.append(el('h3', '', problems.length === 1 ? '1 παραγγελία δεν φαίνεται στο ERP' : problems.length + ' παραγγελίες δεν φαίνονται στο ERP'));
      pop.append(el('p', '', 'Ελέγξτε την στο Entersoft. Αν έχει περάσει, πατήστε «Πέρασε στο ERP» και δεν θα σας ξαναειδοποιήσει γι’ αυτήν.'));
      problems.forEach(p => {
        const item = el('div', 'pm-item');
        const top = el('div', 'pm-top');
        top.append(el('span', '', p.code), el('span', '', money(p.amount)));
        item.append(top, el('div', 'pm-name', p.name));
        const row = el('div', 'pm-row');
        const show = el('button', 'pm-btn pm-sec', 'Εμφάνιση στη λίστα'); show.type = 'button';
        show.onclick = () => flashRow(p.row);
        const ok = el('button', 'pm-btn pm-pri', 'Πέρασε στο ERP ✓'); ok.type = 'button';
        ok.title = 'Το ελέγξατε στο Entersoft και υπάρχει';
        ok.onclick = () => markChecked(p.code);
        row.append(show, ok);
        item.append(row);
        pop.append(item);
      });
    } else {
      pop.append(el('h3', '', 'Όλες οι παραγγελίες πέρασαν στο ERP'));
    }
    if (checkedOnPage.length) {
      pop.append(el('div', 'pm-sub', 'Ελέγξατε χειροκίνητα'));
      checkedOnPage.forEach(code => {
        const r = el('div', 'pm-mini');
        r.append(el('span', '', code));
        const u = el('button', 'pm-btn pm-link', 'Αναίρεση'); u.type = 'button';
        u.title = 'Να ξαναελέγχεται αυτή η παραγγελία';
        u.onclick = () => unmark(code);
        r.append(u);
        pop.append(r);
      });
    }
  }
  function openPop() { renderPop(); pop.style.display = 'block'; }
  function closePop() { pop.style.display = 'none'; }
  segErp.addEventListener('click', () => { pop.style.display === 'none' ? openPop() : closePop(); });
  document.addEventListener('mousedown', e => {
    if (pop.style.display !== 'none' && !pop.contains(e.target) && !bar.contains(e.target) && !toast.contains(e.target)) closePop();
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePop(); });

  // ----- Βοηθητικά -----
  const onOrdersPage = () => /^\/orders\/?$/.test(location.pathname);

  function parseDate(t) {
    const m = (t || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (!m) return null;
    let h = +m[4];
    if (m[6]) {
      const pm = m[6].toUpperCase() === 'PM';
      if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12;
    }
    return new Date(+m[3], +m[1] - 1, +m[2], h, +m[5]);
  }

  function parseAmount(t) {
    let s = (t || '').replace(/[^\d.,]/g, '');
    if (/,\d{2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }

  const money = n => n.toLocaleString('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  function setAttr(e, name, value) {
    if (!e) return;
    if (value === null || value === false) { if (e.hasAttribute(name)) e.removeAttribute(name); }
    else if (e.getAttribute(name) !== String(value)) e.setAttribute(name, value);
  }

  // ----- Κύριος έλεγχος -----
  function check() {
    if (!onOrdersPage()) { bar.style.display = 'none'; closePop(); return; }

    const headers = [...document.querySelectorAll('thead th')].map(th => th.innerText.trim());
    const col = name => headers.findIndex(h => h.toLowerCase().startsWith(name.toLowerCase()));
    const iCode = col('Order Code'), iErp = col('ERP'), iName = col('Customer Name'),
          iPlaced = col('Placed'), iTotal = col('Total');
    if (iCode < 0) return;

    const rows = [...document.querySelectorAll('tbody tr')].filter(r => /ORD\d+/.test(r.innerText));
    if (!rows.length) return;

    // Το εικονίδιο ERP που έχουν οι περισσότερες γραμμές = «πέρασε»
    const sig = r => {
      const c = r.children[iErp];
      return c ? c.innerHTML.replace(/\s(id|_ng\w*|data-v-\w+|data-pm[\w-]*|title)(="[^"]*")?/g, '').replace(/\s+/g, '') : '';
    };
    const counts = {};
    if (iErp >= 0) rows.forEach(r => { const s = sig(r); counts[s] = (counts[s] || 0) + 1; });
    const okSig = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];

    const now = new Date();
    let todayCount = 0, todayTotal = 0, wait = 0, firstOldMarked = false;
    const orders = [];
    const notified = GM_getValue('erpNotified', []);
    const ignored = getIgnored();
    problems = []; checkedOnPage = [];

    rows.forEach(r => {
      const cells = r.children;
      const code = (cells[iCode]?.innerText.match(/ORD\d+/) || [''])[0];
      const placed = iPlaced >= 0 ? parseDate(cells[iPlaced]?.innerText) : null;
      const amount = iTotal >= 0 ? parseAmount(cells[iTotal]?.innerText) : 0;
      const name = iName >= 0 ? cells[iName]?.innerText.trim() : '';
      const ageMin = placed ? (now - placed) / 60000 : Infinity;
      const isToday = placed ? sameDay(placed, now) : false;

      orders.push({ code, number: parseInt(code.replace(/\D/g, ''), 10), name, amount });

      // Σήμερα / παλαιότερες
      setAttr(r, 'data-pm', placed ? (isToday ? 'today' : 'old') : null);
      setAttr(cells[iCode], 'data-pm-code', '');
      if (isToday) { todayCount++; todayTotal += amount; }
      if (placed && !isToday && !firstOldMarked) { setAttr(r, 'data-pm-first-old', ''); firstOldMarked = true; }
      else setAttr(r, 'data-pm-first-old', null);

      // Νέα & πριν από λίγο
      setAttr(cells[iCode], 'data-pm-new', ageMin < NEW_MINUTES ? '' : null);
      if (iPlaced >= 0) setAttr(cells[iPlaced], 'title', ageMin < 60 ? 'πριν ' + Math.max(1, Math.round(ageMin)) + ' λεπτά' : null);

      // Μεγάλα ποσά
      if (iTotal >= 0) setAttr(cells[iTotal], 'data-pm-big', amount > BIG_AMOUNT ? '' : null);

      // ERP
      if (iErp >= 0) {
        const synced = sig(r) === okSig;
        let state = 'ok';
        if (!synced) {
          if (ignored.includes(code)) { state = 'checked'; checkedOnPage.push(code); }
          else state = ageMin < ERP_GRACE_MINUTES ? 'wait' : 'bad';
        }
        setAttr(cells[iErp], 'data-pm-erp', state);
        setAttr(cells[iErp], 'title',
          state === 'bad' ? 'Δεν φαίνεται στο ERP' :
          state === 'wait' ? 'Σε αναμονή συγχρονισμού' :
          state === 'checked' ? 'Ελέγχθηκε χειροκίνητα: πέρασε στο ERP' : null);
        if (state === 'wait') wait++;
        if (state === 'bad') {
          problems.push({ code, name, amount, row: r });
          if (code && !notified.includes(code)) {
            GM_notification({ title: '! ' + code + ' δεν φαίνεται στο ERP', text: name + ' · ' + money(amount), onclick: () => window.focus() });
            notified.push(code);
          }
        }
      }
    });
    GM_setValue('erpNotified', notified.slice(-200));

    // ----- Μπάρα -----
    const maybeMore = todayCount === rows.length; // όλη η σελίδα είναι σημερινή → ίσως υπάρχουν κι άλλες
    segToday.textContent = '';
    segToday.append(el('span', '', 'Σήμερα'), el('b', '', todayCount + (maybeMore ? '+' : '') + ' παραγγελίες · ' + money(todayTotal) + (maybeMore ? '+' : '')));
    segToday.title = maybeMore ? 'Όλη η σελίδα έχει σημερινές παραγγελίες. Μπορεί να υπάρχουν κι άλλες στην επόμενη σελίδα.' : '';

    segErp.textContent = '';
    const dot = el('span', 'pm-dot');
    if (problems.length) {
      segErp.className = 'pm-seg pm-bad';
      dot.style.background = '#d55e00';
      segErp.append(dot, el('span', '', problems.length + (problems.length === 1 ? ' δεν φαίνεται' : ' δεν φαίνονται') + ' στο ERP · Έλεγχος'));
      segErp.title = 'Δείτε ποιες είναι και σημειώστε όσες πέρασαν';
    } else if (wait) {
      segErp.className = 'pm-seg';
      dot.style.background = '#9ca3af';
      segErp.append(dot, el('span', '', wait + ' σε αναμονή ERP'));
      segErp.title = 'Πρόσφατες παραγγελίες που δεν έχουν συγχρονιστεί ακόμα';
    } else {
      segErp.className = 'pm-seg';
      dot.style.background = '#0072b2';
      segErp.append(dot, el('span', '', 'Όλες στο ERP'));
      segErp.title = checkedOnPage.length ? 'Μαζί με ' + checkedOnPage.length + ' που ελέγξατε χειροκίνητα' : '';
    }
    segErp.style.display = sep.style.display = iErp >= 0 ? '' : 'none';
    bar.style.display = 'flex';
    const popKey = problems.map(p => p.code).join() + '|' + checkedOnPage.join();
    if (pop.style.display !== 'none' && popKey !== check.popKey) renderPop();
    check.popKey = popKey;

    // ----- Ειδοποίηση νέων παραγγελιών -----
    const max = Math.max(...orders.map(o => o.number).filter(n => !isNaN(n)));
    const last = GM_getValue('lastOrderNumber', 0);
    if (!last) { GM_setValue('lastOrderNumber', max); return; }
    const fresh = orders.filter(o => o.number > last).sort((a, b) => a.number - b.number);
    fresh.forEach(o => GM_notification({
      title: 'Νέα παραγγελία ' + o.code,
      text: o.name + '\nΣύνολο: ' + money(o.amount),
      onclick: () => window.focus()
    }));
    if (fresh.length) {
      GM_setValue('lastOrderNumber', max);
      if (document.hidden && !document.title.startsWith('(')) document.title = '(' + fresh.length + ') Νέα παραγγελία – ' + document.title;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) document.title = document.title.replace(/^\(\d+\) Νέα παραγγελία – /, '');
  });

  // ----- Αυτόματη ανανέωση μόνο όταν δεν δουλεύεις στη σελίδα -----
  let lastActivity = Date.now();
  ['mousemove', 'keydown', 'scroll', 'click'].forEach(ev =>
    window.addEventListener(ev, () => { lastActivity = Date.now(); }, { passive: true, capture: true }));

  function maybeReload() {
    if (!onOrdersPage()) return;
    if (pop.style.display !== 'none') return; // όχι όσο είναι ανοιχτό το παράθυρο ERP
    const a = document.activeElement;
    if (a && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName)) return;
    const idle = Date.now() - lastActivity > 60000;
    if (document.hidden || idle) location.reload();
  }

  setInterval(check, 3000);
  setInterval(maybeReload, RELOAD_MINUTES * 60000);
  check();
})();
