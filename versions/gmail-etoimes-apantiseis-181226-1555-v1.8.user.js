// ==UserScript==
// @name         Gmail – Έτοιμες απαντήσεις (Promarket)
// @namespace    promarket-medicals
// @version      1.8
// @description  Απλό πάνελ με έτοιμες απαντήσεις: επεξηγήσεις στο hover, συμπλήρωση μόνο όσων χρειάζονται, εισαγωγή με ένα κλικ.
// @match        https://mail.google.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/stelios-tech/promarket-userscripts/main/gmail-etoimes-apantiseis.user.js
// @downloadURL  https://raw.githubusercontent.com/stelios-tech/promarket-userscripts/main/gmail-etoimes-apantiseis.user.js
// ==/UserScript==

(function () {
  'use strict';

  // =====================================================================
  //  ΤΡΑΠΕΖΙΚΟΙ ΛΟΓΑΡΙΑΣΜΟΙ (μπαίνουν όπου γράφει {λογαριασμοί})
  // =====================================================================
  const ACCOUNTS =
    'Μπορείτε να το καταθέσετε σε έναν από τους λογαριασμούς μας:\n\n' +
    'Eurobank\nΑρ. λογαριασμού: 0026.0009.84.0201347727\nIBAN: GR75 0260 0090 0008 4020 1347 727\n\n' +
    'Πειραιώς\nΑρ. λογαριασμού: 6725141773816\nIBAN: GR06 0171 7250 0067 2514 1773 816\n\n' +
    'Εθνική Τράπεζα\nΑρ. λογαριασμού: 164/004995-68\nIBAN: GR28 0110 1640 0000 1640 0499 568\n\n' +
    'Alpha Bank\nIBAN: GR38 0140 3470 3470 0233 0001 904';

  // Θέμα που μπαίνει σε νέο μήνυμα, μόνο αν το θέμα είναι κενό
  const DEFAULT_SUBJECT = 'Promarket Medicals';

  // =====================================================================
  //  ΠΕΔΙΑ ΠΟΥ ΣΥΜΠΛΗΡΩΝΕΙ Ο ΧΡΗΣΤΗΣ
  //  Γράφεις στο κείμενο π.χ. {ποσό} και το πάνελ το ζητάει μόνο του.
  // =====================================================================
  const FIELD_DEFS = {
    'ποσό':                 { label: 'Ποσό', type: 'money', help: 'Το ποσό που πρέπει να καταθέσει ο πελάτης, π.χ. 302,77' },
    'ελλείψεις':            { label: 'Προϊόντα που λείπουν', type: 'lines', help: 'Ένα προϊόν σε κάθε γραμμή. Μπορείτε να τα επικολλήσετε από την παραγγελία.' },
    'αριθμός αποστολής':    { label: 'Αριθμός αποστολής', type: 'text', help: 'Ο αριθμός της κούριερ (ACS, ΕΛΤΑ, Γενική Ταχυδρομική κ.λπ.).' },
    'ημερομηνία αποστολής': { label: 'Ημερομηνία αποστολής', type: 'date', def: 'tomorrow', help: 'Είναι ήδη συμπληρωμένη η αυριανή. Αλλάξτε την αν χρειάζεται.' },
    'νέα ημερομηνία':       { label: 'Νέα ημερομηνία παράδοσης', type: 'date', help: 'Η ημερομηνία που υπολογίζουμε ότι θα παραδοθεί.' },
    'ημερομηνία':           { label: 'Ημερομηνία', type: 'date', help: 'Η ημερομηνία που αναμένεται το προϊόν.' },
    'προϊόν':               { label: 'Προϊόν', type: 'text', help: 'Το όνομα του προϊόντος, όπως φαίνεται στο eshop.' },
    'αριθμός τιμολογίου':   { label: 'Αριθμός τιμολογίου', type: 'text', help: 'Όπως φαίνεται στο τιμολόγιο.' },
    'σύνδεσμος εγγραφής':   { label: 'Σύνδεσμος εγγραφής', type: 'text', def: 'https://promarketmedicals.gr', help: 'Η σελίδα εγγραφής στο B2B eshop.' }
  };
  // Αυτά συμπληρώνονται αυτόματα, δεν τα ρωτάμε
  const BOLD_ON = '\u0001', BOLD_OFF = '\u0002'; // ό,τι είναι ανάμεσα γίνεται έντονο
  const AUTO = ['χαιρετισμός', 'λογαριασμοί', 'σήμερα', 'αύριο', 'όνομα', 'email'];

  // =====================================================================
  //  ΠΡΟΤΥΠΑ (χωρίς υπογραφή: μπαίνει αυτόματα από το Gmail)
  // =====================================================================
  const DEFAULT_TEMPLATES = [
    { cat: 'Πληρωμές', title: 'Ελλείψεις και πληρωμή', help: 'Λείπουν προϊόντα από την παραγγελία και ο πελάτης πρέπει να καταθέσει το νέο ποσό.',
      text: '{χαιρετισμός},\n\nσας ενημερώνουμε ότι από την παραγγελία σας λείπουν τα παρακάτω προϊόντα:\n{ελλείψεις}\n\nΤο τελικό ποσό της παραγγελίας σας είναι {ποσό}.\n\n{λογαριασμοί}' },
    { cat: 'Πληρωμές', title: 'Πληρωμή', help: 'Στέλνει στον πελάτη το ποσό της παραγγελίας και τους λογαριασμούς μας.',
      text: '{χαιρετισμός},\n\nτο ποσό της παραγγελίας σας είναι {ποσό}.\n\n{λογαριασμοί}' },
    { cat: 'Πληρωμές', title: 'Επιβεβαίωση πληρωμής', help: 'Ευχαριστεί τον πελάτη ότι λάβαμε την πληρωμή.',
      text: '{χαιρετισμός},\n\nλάβαμε την πληρωμή σας. Σας ευχαριστούμε!' },
    { cat: 'Πληρωμές', title: 'Υπενθύμιση πληρωμής', help: 'Ευγενική υπενθύμιση για ανεξόφλητο τιμολόγιο, με τους λογαριασμούς μας.',
      text: '{χαιρετισμός},\n\nσας υπενθυμίζουμε ότι το τιμολόγιο {αριθμός τιμολογίου} παραμένει ανεξόφλητο. Αν έχετε ήδη εξοφλήσει, μπορείτε να αγνοήσετε αυτό το μήνυμα.\n\n{λογαριασμοί}' },
    { cat: 'Πληρωμές', title: 'Αποστολή τιμολογίου', help: 'Συνοδευτικό κείμενο για το τιμολόγιο. Θυμηθείτε να το επισυνάψετε.',
      text: '{χαιρετισμός},\n\nσας στέλνουμε συνημμένο το τιμολόγιο της παραγγελίας σας.' },

    { cat: 'Παραγγελίες', title: 'Ελλείψεις', help: 'Ενημερώνει ποια προϊόντα λείπουν από την παραγγελία, χωρίς ποσό και λογαριασμούς.',
      text: '{χαιρετισμός},\n\nσας ενημερώνουμε ότι από την παραγγελία σας λείπουν τα παρακάτω προϊόντα:\n{ελλείψεις}' },
    { cat: 'Παραγγελίες', title: 'Λάβαμε την παραγγελία', help: 'Επιβεβαίωση ότι λάβαμε την παραγγελία και πότε θα σταλεί.',
      text: '{χαιρετισμός},\n\nλάβαμε την παραγγελία σας και θα αποσταλεί έως {ημερομηνία αποστολής}. Θα σας ενημερώσουμε μόλις φύγει από την αποθήκη.' },
    { cat: 'Παραγγελίες', title: 'Η παραγγελία απεστάλη', help: 'Ενημέρωση ότι η παραγγελία έφυγε, με τον αριθμό αποστολής.',
      text: '{χαιρετισμός},\n\nη παραγγελία σας απεστάλη σήμερα, {σήμερα}. Ο αριθμός αποστολής είναι: {αριθμός αποστολής}.' },
    { cat: 'Παραγγελίες', title: 'Μερική αποστολή', help: 'Η παραγγελία έφυγε, αλλά κάποια προϊόντα θα ακολουθήσουν αργότερα.',
      text: '{χαιρετισμός},\n\nη παραγγελία σας απεστάλη, εκτός από τα παρακάτω προϊόντα, που θα ακολουθήσουν μόλις είναι διαθέσιμα:\n{ελλείψεις}' },
    { cat: 'Παραγγελίες', title: 'Καθυστέρηση παράδοσης', help: 'Ενημέρωση για καθυστέρηση, με τη νέα ημερομηνία.',
      text: '{χαιρετισμός},\n\nσας ενημερώνουμε ότι η παραγγελία σας θα καθυστερήσει. Η νέα εκτιμώμενη ημερομηνία παράδοσης είναι {νέα ημερομηνία}. Ζητούμε συγγνώμη για την αναστάτωση.' },
    { cat: 'Παραγγελίες', title: 'Ακύρωση παραγγελίας', help: 'Επιβεβαίωση ότι η παραγγελία ακυρώθηκε.',
      text: '{χαιρετισμός},\n\nσας επιβεβαιώνουμε ότι η παραγγελία σας ακυρώθηκε.' },

    { cat: 'Απόθεμα', title: 'Εκτός αποθέματος', help: 'Ένα προϊόν δεν είναι διαθέσιμο αυτή τη στιγμή.',
      text: '{χαιρετισμός},\n\nτο προϊόν {προϊόν} είναι προσωρινά εκτός αποθέματος. Θα σας ενημερώσουμε μόλις είναι ξανά διαθέσιμο.' },
    { cat: 'Απόθεμα', title: 'Πότε θα ξαναέρθει', help: 'Πότε περιμένουμε ξανά ένα προϊόν στην αποθήκη.',
      text: '{χαιρετισμός},\n\nτο προϊόν {προϊόν} αναμένεται ξανά στην αποθήκη μας περίπου στις {ημερομηνία}.' },
    { cat: 'Απόθεμα', title: 'Εναλλακτικό προϊόν', help: 'Προτείνει άλλο προϊόν στη θέση αυτού που δεν υπάρχει.',
      text: '{χαιρετισμός},\n\nτο προϊόν που ζητήσατε δεν είναι διαθέσιμο. Σας προτείνουμε ως εναλλακτική το {προϊόν}. Θέλετε να το προσθέσουμε στην παραγγελία σας;' },
    { cat: 'Απόθεμα', title: 'Ήρθε ξανά', help: 'Ενημερώνει ότι ένα προϊόν είναι πάλι διαθέσιμο.',
      text: '{χαιρετισμός},\n\nσας ενημερώνουμε ότι το {προϊόν} είναι πλέον διαθέσιμο και μπορείτε να το παραγγείλετε.' },

    { cat: 'Επιστροφές', title: 'Αποδοχή επιστροφής', help: 'Το αίτημα επιστροφής εγκρίθηκε.',
      text: '{χαιρετισμός},\n\nτο αίτημα επιστροφής σας έγινε δεκτό. Θα σας στείλουμε σύντομα τις οδηγίες.' },
    { cat: 'Επιστροφές', title: 'Οδηγίες επιστροφής', help: 'Πώς να συσκευάσει και να επιστρέψει τα προϊόντα ο πελάτης.',
      text: '{χαιρετισμός},\n\nγια την επιστροφή, συσκευάστε τα προϊόντα στην αρχική τους συσκευασία και επικοινωνήστε μαζί μας για να κανονίσουμε την παραλαβή.' },
    { cat: 'Επιστροφές', title: 'Έκδοση πιστωτικού', help: 'Ενημέρωση ότι εκδόθηκε πιστωτικό για την επιστροφή.',
      text: '{χαιρετισμός},\n\nεκδόθηκε πιστωτικό για την επιστροφή σας και θα συμψηφιστεί στην επόμενη παραγγελία σας.' },

    { cat: 'Eshop', title: 'Εγγραφή στο B2B eshop', help: 'Στέλνει τον σύνδεσμο για εγγραφή στο eshop.',
      text: '{χαιρετισμός},\n\nμπορείτε να κάνετε εγγραφή στο B2B eshop μας εδώ: {σύνδεσμος εγγραφής}\n\nΜόλις εγκριθεί ο λογαριασμός σας, θα βλέπετε τις τιμές, τις εκπτώσεις και τη διαθεσιμότητα των προϊόντων και θα μπορείτε να παραγγέλνετε online.' },
    { cat: 'Eshop', title: 'Νέος κωδικός', help: 'Πώς ορίζει ο πελάτης νέο κωδικό στο eshop.',
      text: '{χαιρετισμός},\n\nγια να ορίσετε νέο κωδικό, πατήστε «Ξέχασα τον κωδικό» στη σελίδα σύνδεσης του eshop και ακολουθήστε τις οδηγίες του email που θα λάβετε.' },
    { cat: 'Eshop', title: 'Τιμοκατάλογος και προσφορές', help: 'Συνοδευτικό κείμενο για τον τιμοκατάλογο. Θυμηθείτε να τον επισυνάψετε.',
      text: '{χαιρετισμός},\n\nσας στέλνουμε συνημμένο τον τρέχοντα τιμοκατάλογο και τις προσφορές του μήνα.' },
    { cat: 'Eshop', title: 'Καλωσόρισμα νέου πελάτη', help: 'Πρώτο μήνυμα σε νέο πελάτη.',
      text: '{χαιρετισμός},\n\nσας ευχαριστούμε για τη συνεργασία! Για οποιαδήποτε απορία είμαστε στη διάθεσή σας.' }
  ];

  const STORE_KEY = 'promarket_templates_v2';
  const load = () => { try { const t = GM_getValue(STORE_KEY, null); return Array.isArray(t) && t.length ? t : DEFAULT_TEMPLATES.map(x => ({ ...x })); } catch (e) { return DEFAULT_TEMPLATES.map(x => ({ ...x })); } };
  const save = () => GM_setValue(STORE_KEY, templates);
  let templates = load();

  // =====================================================================
  //  ΒΟΗΘΗΤΙΚΑ
  // =====================================================================
  const C = { teal: '#0f766e', tealDark: '#115e59', tint: '#e6f4f1', line: '#d5e7e3', field: '#b9d9d2', text: '#17302c', soft: '#45605b' };
  const FONT = "'Google Sans',Roboto,Arial,sans-serif";
  function el(tag, style, text) { const e = document.createElement(tag); if (style) e.style.cssText = style; if (text != null) e.textContent = text; return e; }
  const fmtDate = d => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  const isoDate = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const tomorrow = () => new Date(Date.now() + 86400000);
  const greeting = () => new Date().getHours() < 12 ? 'Καλημέρα σας' : 'Καλησπέρα σας';
  const fieldsOf = t => [...new Set([...t.text.matchAll(/\{([^}]+)\}/g)].map(m => m[1]))].filter(k => !AUTO.includes(k));
  const defOf = k => FIELD_DEFS[k] || { label: k.charAt(0).toUpperCase() + k.slice(1), type: 'text', help: '' };

  function formatMoney(v) {
    let s = String(v).trim().replace(/[€\s]/g, '');
    if (!s) return '';
    if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
    const n = parseFloat(s);
    if (isNaN(n)) return null;
    return n.toLocaleString('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  }

  function sender() {
    const n = document.querySelectorAll('span.gD[email]');
    const last = n[n.length - 1];
    return last ? { name: last.getAttribute('name') || last.textContent.trim(), email: last.getAttribute('email') || '' } : { name: '', email: '' };
  }

  function build(t, values) {
    const s = sender();
    return t.text.replace(/\{([^}]+)\}/g, (m, k) => {
      if (k === 'χαιρετισμός') return greeting();
      if (k === 'λογαριασμοί') return ACCOUNTS;
      if (k === 'σήμερα') return fmtDate(new Date());
      if (k === 'αύριο') return fmtDate(tomorrow());
      if (k === 'όνομα') return s.name;
      if (k === 'email') return s.email;
      return values && values[k] != null ? values[k] : '[' + defOf(k).label + ']';
    });
  }

  // =====================================================================
  //  ΕΝΤΟΠΙΣΜΟΣ ΤΟΥ ΚΕΙΜΕΝΟΥ ΤΟΥ EMAIL
  // =====================================================================
  let lastEditor = null, lastRange = null;
  const editorOf = e => e && e.closest && e.closest('div[contenteditable="true"][role="textbox"], div[contenteditable="true"][g_editable="true"]');
  document.addEventListener('focusin', e => { const ed = editorOf(e.target); if (ed) lastEditor = ed; }, true);
  document.addEventListener('selectionchange', () => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
    const ed = editorOf(node);
    if (ed) { lastEditor = ed; lastRange = sel.getRangeAt(0).cloneRange(); }
  });
  const editorReady = () => lastEditor && document.body.contains(lastEditor);

  // Βάζει το κείμενο στο email: κάθε γραμμή με αλλαγή γραμμής, τα σημαδεμένα κομμάτια έντονα
  function insertText(text) {
    if (!editorReady()) return false;
    lastEditor.focus();
    const sel = window.getSelection();
    let range;
    if (lastRange && lastEditor.contains(lastRange.startContainer)) range = lastRange.cloneRange();
    else { range = document.createRange(); range.selectNodeContents(lastEditor); range.collapse(false); }
    range.deleteContents();

    const frag = document.createDocumentFragment();
    let last = null;
    text.split('\n').forEach((line, i) => {
      if (i > 0) frag.append(last = document.createElement('br'));
      line.split(/(\u0001[^\u0002]*\u0002)/).forEach(part => {
        if (!part) return;
        if (part.startsWith(BOLD_ON)) { const b = document.createElement('b'); b.textContent = part.slice(1, -1); frag.append(last = b); }
        else frag.append(last = document.createTextNode(part));
      });
    });
    range.insertNode(frag);
    if (last) {
      const after = document.createRange();
      after.setStartAfter(last); after.collapse(true);
      sel.removeAllRanges(); sel.addRange(after);
      lastRange = after.cloneRange();
    }
    lastEditor.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    return true;
  }

  // =====================================================================
  //  ΠΑΝΕΛ
  // =====================================================================
  // ---------- Εμφάνιση: ελαφρύ «γυάλινο» στυλ ----------
  const css = document.createElement('style');
  css.textContent = `
    .pm-glass{background:rgba(255,255,255,.95);-webkit-backdrop-filter:blur(14px) saturate(1.4);backdrop-filter:blur(14px) saturate(1.4);border:1px solid rgba(255,255,255,.7);box-shadow:0 8px 28px rgba(15,50,45,.16),inset 0 0 0 1px rgba(15,118,110,.08)}
    .pm-fab{position:fixed;right:8px;z-index:999999;height:40px;min-width:40px;padding:0;border-radius:20px;display:flex;align-items:center;gap:0;cursor:pointer;color:${C.teal};font:600 13px ${FONT};overflow:hidden;opacity:.75;transition:opacity .15s,padding .18s,gap .18s,box-shadow .15s;touch-action:none;user-select:none}
    .pm-fab:hover,.pm-fab:focus-visible,.pm-fab.pm-open{opacity:1}
    .pm-fab:not(.pm-open):hover,.pm-fab:not(.pm-open):focus-visible{padding:0 14px 0 0;gap:6px}
    .pm-fab .pm-ico{width:40px;height:40px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
    .pm-fab .pm-lbl{max-width:0;white-space:nowrap;overflow:hidden;transition:max-width .18s}
    .pm-fab:not(.pm-open):hover .pm-lbl,.pm-fab:not(.pm-open):focus-visible .pm-lbl{max-width:140px}
    .pm-fab .pm-x{display:none}.pm-fab.pm-open .pm-x{display:block}.pm-fab.pm-open .pm-chat{display:none}
    .pm-fab.pm-open{background:${C.teal};color:#fff}
    @media (prefers-reduced-motion: reduce){.pm-fab,.pm-fab .pm-lbl{transition:none}}
  `;
  document.head.append(css);

  const panel = el('div', `position:fixed;top:72px;right:64px;width:340px;max-height:calc(100vh - 150px);border-radius:16px;z-index:999999;display:none;flex-direction:column;font:14px/1.45 ${FONT};color:${C.text};overflow:hidden`);
  panel.className = 'pm-glass';
  const body = el('div', 'display:flex;flex-direction:column;flex:1;min-height:0');
  panel.append(body);

  const tip = el('div', `position:fixed;z-index:1000000;width:270px;border-radius:14px;padding:14px;font:13px/1.5 ${FONT};color:${C.text};display:none;pointer-events:none`);
  tip.className = 'pm-glass';

  // Μικρό στρογγυλό κουμπί στη δεξιά άκρη. Μεγαλώνει μόνο στο hover. Σέρνεται πάνω-κάτω.
  const toggle = el('button');
  toggle.type = 'button';
  toggle.className = 'pm-fab pm-glass';
  toggle.title = 'Έτοιμες απαντήσεις (Alt+T)';
  toggle.setAttribute('aria-label', 'Έτοιμες απαντήσεις');
  const ico = el('span'); ico.className = 'pm-ico';
  const NS = 'http://www.w3.org/2000/svg';
  const icon = (cls, paths) => {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('width', '18'); svg.setAttribute('height', '18'); svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
    paths.forEach(d => { const path = document.createElementNS(NS, 'path'); path.setAttribute('d', d); svg.append(path); });
    return svg;
  };
  ico.append(icon('pm-chat', ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z', 'M8 9h8', 'M8 13h5']),
             icon('pm-x', ['M6 6l12 12', 'M18 6L6 18']));
  const lbl = el('span', '', 'Απαντήσεις'); lbl.className = 'pm-lbl';
  toggle.append(ico, lbl);

  // Θέση: κάτω δεξιά, στη στενή στήλη του Gmail (έξω από τη σύνταξη). Σέρνεται πάνω-κάτω και τη θυμάται.
  const placeFab = bottom => {
    const v = Math.min(window.innerHeight - 104, Math.max(52, bottom));
    toggle.style.top = 'auto';
    toggle.style.bottom = v + 'px';
    return v;
  };
  // Το πάνελ ανοίγει ακριβώς πάνω από το κουμπί
  const placePanel = () => {
    const b = parseInt(toggle.style.bottom, 10) + 50;
    panel.style.top = 'auto';
    panel.style.right = '8px';
    panel.style.bottom = b + 'px';
    panel.style.maxHeight = (window.innerHeight - b - 72) + 'px';
  };
  placeFab(GM_getValue('pm_fab_bottom', 64));
  window.addEventListener('resize', () => { placeFab(parseInt(toggle.style.bottom, 10)); placePanel(); });
  let drag = null;
  toggle.addEventListener('pointerdown', e => { drag = { y: e.clientY, bottom: parseInt(toggle.style.bottom, 10), moved: false }; toggle.setPointerCapture(e.pointerId); });
  toggle.addEventListener('pointermove', e => {
    if (!drag) return;
    if (Math.abs(e.clientY - drag.y) > 4) drag.moved = true;
    if (drag.moved) placeFab(drag.bottom - (e.clientY - drag.y));
  });
  toggle.addEventListener('pointerup', () => {
    if (drag && drag.moved) { GM_setValue('pm_fab_bottom', parseInt(toggle.style.bottom, 10)); toggle._skipClick = true; placePanel(); }
    drag = null;
  });

  const toast = el('div', `position:fixed;right:64px;top:16px;z-index:1000000;color:${C.teal};border-radius:12px;padding:10px 16px;font:600 14px ${FONT};display:none`);
  toast.className = 'pm-glass';

  // Να μην πιάνει το Gmail τα πλήκτρα όσο γράφουμε στο πάνελ
  panel.addEventListener('keydown', e => e.stopPropagation());
  // Τα κουμπιά να μην παίρνουν την εστίαση από το email
  [panel, toggle].forEach(n => n.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); }));

  function showToast(msg) {
    toast.textContent = msg; toast.style.display = 'block';
    clearTimeout(showToast.t); showToast.t = setTimeout(() => { toast.style.display = 'none'; }, 2500);
  }

  const btn = (label, kind, title) => {
    const styles = {
      primary: `background:${C.teal};color:#fff;border:0;`,
      outline: `background:#fff;color:${C.teal};border:1.5px solid ${C.field};`,
      link: `background:none;color:${C.teal};border:0;padding-left:0;padding-right:0;`,
      danger: 'background:none;color:#a63d00;border:0;'
    };
    const b = el('button', `border-radius:10px;padding:10px 14px;font:600 14px ${FONT};cursor:pointer;min-height:40px;` + styles[kind], label);
    b.type = 'button';
    if (title) b.title = title;
    return b;
  };

  function header(title, onBack) {
    const h = el('div', `display:flex;align-items:center;gap:6px;padding:14px 14px 10px 18px;border-bottom:1px solid ${C.line}`);
    if (onBack) {
      const back = el('button', `width:36px;height:36px;border:0;background:none;color:${C.teal};font:700 20px ${FONT};cursor:pointer;margin-left:-8px`, '‹');
      back.type = 'button'; back.title = 'Πίσω'; back.setAttribute('aria-label', 'Πίσω'); back.onclick = onBack;
      h.append(back);
    }
    const t = el('div', `flex:1;font-weight:700;font-size:16px;color:${C.teal}`, title);
    const x = el('button', `width:36px;height:36px;border:0;background:none;color:${C.soft};font:20px ${FONT};cursor:pointer`, '×');
    x.type = 'button'; x.title = 'Κλείσιμο (Esc)'; x.setAttribute('aria-label', 'Κλείσιμο'); x.onclick = () => setOpen(false);
    h.append(t, x);
    return h;
  }

  function notice(text) {
    return el('div', `margin:12px 18px 0;background:#fdf1e7;color:#7a3300;border-radius:10px;padding:10px 12px;font-size:13px`, text);
  }

  // ---------- Οθόνη 1: λίστα ----------
  let query = '';
  let mode = 'list'; // list, form, manage, edit
  function showList(msg) {
    mode = 'list';
    tip.style.display = 'none';
    body.textContent = '';
    body.append(header('Έτοιμες απαντήσεις'));
    if (msg) body.append(notice(msg));

    const search = el('input', `flex-shrink:0;margin:12px 18px 8px;height:42px;background:rgba(255,255,255,.9);box-sizing:border-box;border:1.5px solid ${C.field};border-radius:10px;padding:0 12px;font:14px ${FONT};outline:none;color:${C.text}`);
    search.placeholder = 'Αναζήτηση… π.χ. πληρωμή';
    search.value = query;
    search.title = 'Γράψτε μια λέξη. Με Enter μπαίνει η πρώτη απάντηση της λίστας.';
    const list = el('div', 'overflow-y:auto;padding:0 10px 10px;flex:1');
    body.append(search, list);

    const foot = el('div', `display:flex;justify-content:space-between;align-items:center;padding:6px 18px;border-top:1px solid ${C.line}`);
    const manage = btn('Διαχείριση απαντήσεων', 'link', 'Προσθήκη, αλλαγή ή διαγραφή απαντήσεων');
    manage.onclick = showManage;
    foot.append(manage, el('span', `font-size:12px;color:${C.soft}`, 'Alt+T'));
    body.append(foot);

    const draw = () => {
      list.textContent = '';
      const q = query.trim().toLowerCase();
      const shown = templates.filter(t => !q || (t.title + ' ' + t.cat + ' ' + (t.help || '') + ' ' + t.text).toLowerCase().includes(q));
      if (!shown.length) { list.append(el('div', `color:${C.soft};padding:14px 8px`, 'Δεν βρέθηκε απάντηση με αυτή τη λέξη.')); return shown; }
      let cat = null;
      shown.forEach(t => {
        if (!q && t.cat !== cat) {
          cat = t.cat;
          list.append(el('div', `font-size:11px;font-weight:700;color:${C.soft};letter-spacing:.05em;text-transform:uppercase;padding:12px 10px 4px`, cat));
        }
        const row = el('button', `display:flex;justify-content:space-between;align-items:center;width:100%;min-height:44px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:${C.text};font:500 14px ${FONT};text-align:left;cursor:pointer`);
        row.type = 'button';
        const name = el('span', '', t.title);
        const go = el('span', `font-size:13px;font-weight:600;color:${C.teal};visibility:hidden;white-space:nowrap`, fieldsOf(t).length ? 'Συμπλήρωση →' : 'Εισαγωγή →');
        row.append(name, go);
        const on = () => { row.style.background = C.tint; row.style.color = C.teal; go.style.visibility = 'visible'; showTip(t, row); };
        const off = () => { row.style.background = 'transparent'; row.style.color = C.text; go.style.visibility = 'hidden'; tip.style.display = 'none'; };
        row.addEventListener('mouseenter', on); row.addEventListener('focus', on);
        row.addEventListener('mouseleave', off); row.addEventListener('blur', off);
        row.onclick = () => choose(t);
        list.append(row);
      });
      return shown;
    };
    let shown = draw();
    search.addEventListener('input', () => { query = search.value; shown = draw(); });
    search.addEventListener('keydown', e => {
      if (e.key === 'Enter' && shown.length) choose(shown[0]);
      if (e.key === 'Escape') setOpen(false);
      if (e.key === 'ArrowDown') { const f = list.querySelector('button'); if (f) { e.preventDefault(); f.focus(); } }
    });
    setTimeout(() => search.focus(), 0);
  }

  // Επεξήγηση στο hover, αριστερά από το πάνελ
  function showTip(t, row) {
    tip.textContent = '';
    tip.append(el('div', 'font-weight:700;font-size:14px;margin-bottom:4px', t.title));
    if (t.help) tip.append(el('div', `color:${C.soft};margin-bottom:10px`, t.help));
    const f = fieldsOf(t);
    tip.append(el('div', `font-size:12px;font-weight:600;color:${C.teal};margin-bottom:8px`,
      f.length ? 'Θα σας ζητηθεί: ' + f.map(k => defOf(k).label.toLowerCase()).join(', ') : 'Μπαίνει με ένα κλικ, χωρίς τίποτα άλλο.'));
    const preview = build(t, null).split('\n').filter(Boolean).slice(0, 5).join('\n');
    tip.append(el('div', `background:${C.tint};border-radius:8px;padding:8px 10px;font-size:12px;white-space:pre-line;color:${C.text};max-height:150px;overflow:hidden`, preview + (build(t, null).split('\n').filter(Boolean).length > 5 ? '\n…' : '')));
    tip.style.display = 'block';
    const r = row.getBoundingClientRect(), p = panel.getBoundingClientRect();
    tip.style.left = Math.max(8, p.left - 282) + 'px';
    tip.style.top = Math.min(window.innerHeight - tip.offsetHeight - 8, Math.max(8, r.top - 10)) + 'px';
  }

  function choose(t) {
    if (!editorReady()) { showList('Πρώτα πατήστε «Απάντηση» ή «Σύνταξη» στο Gmail και κάντε κλικ μέσα στο κείμενο. Μετά διαλέξτε ξανά την απάντηση.'); return; }
    if (fieldsOf(t).length) showForm(t); else finish(build(t, {}));
  }

  // Σε νέο μήνυμα: αν το θέμα είναι κενό, γράφει «Promarket Medicals»
  function fillSubject() {
    let box = lastEditor, subject = null;
    for (let i = 0; i < 25 && box && !subject; i++) { box = box.parentElement; subject = box && box.querySelector('input[name="subjectbox"]'); }
    if (!subject || subject.offsetParent === null || subject.value.trim() || subject.dataset.pmSubject) return false;
    subject.dataset.pmSubject = '1';
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(subject, DEFAULT_SUBJECT);
    subject.dispatchEvent(new Event('input', { bubbles: true }));
    subject.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  // Με το πρώτο κλικ στο θέμα ενός νέου μηνύματος, γράφει «Promarket Medicals»
  // (μόνο αν είναι κενό και μόνο την πρώτη φορά, ώστε αν το σβήσετε να μην ξαναμπεί)
  document.addEventListener('focusin', e => {
    const subject = e.target;
    if (!subject.matches || !subject.matches('input[name="subjectbox"]')) return;
    if (subject.dataset.pmSubject || subject.value.trim()) return;
    subject.dataset.pmSubject = '1';
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(subject, DEFAULT_SUBJECT);
    subject.dispatchEvent(new Event('input', { bubbles: true }));
    subject.dispatchEvent(new Event('change', { bubbles: true }));
    setTimeout(() => subject.select(), 0); // επιλεγμένο: αν γράψετε κάτι άλλο, αντικαθίσταται
  }, true);

  function finish(text) {
    if (!insertText(text)) { showList('Δεν βρέθηκε ανοιχτό email. Κάντε κλικ μέσα στο κείμενο του email και δοκιμάστε ξανά.'); return; }
    const subj = fillSubject();
    setOpen(false);
    showToast(subj ? '✓ Η απάντηση και το θέμα μπήκαν στο email' : '✓ Η απάντηση μπήκε στο email');
  }

  // ---------- Οθόνη 2: συμπλήρωση ----------
  function showForm(t) {
    mode = 'form';
    tip.style.display = 'none';
    body.textContent = '';
    body.append(header(t.title, () => showList()));
    const wrap = el('div', 'overflow-y:auto;padding:14px 18px;display:flex;flex-direction:column;gap:18px;flex:1');
    const inputs = {};
    fieldsOf(t).forEach((k, i) => {
      const d = defOf(k);
      const lab = el('label', 'display:flex;flex-direction:column;gap:6px');
      lab.append(el('span', 'font-size:15px;font-weight:600', d.label));
      let inp;
      if (d.type === 'lines') {
        inp = el('textarea', `border:1.5px solid ${C.field};border-radius:10px;padding:10px 12px;font:14px/1.6 ${FONT};color:${C.text};min-height:96px;resize:vertical;outline:none`);
      } else {
        inp = el('input', `height:46px;box-sizing:border-box;border:1.5px solid ${C.field};border-radius:10px;padding:0 12px;font:${d.type === 'money' ? '600 16px' : '15px'} ${FONT};color:${C.text};outline:none`);
        inp.type = d.type === 'date' ? 'date' : 'text';
        if (d.type === 'money') { inp.inputMode = 'decimal'; inp.placeholder = 'π.χ. 302,77'; }
        if (d.def === 'tomorrow') inp.value = isoDate(tomorrow());
        else if (d.def) inp.value = d.def;
      }
      inp.addEventListener('focus', () => { inp.style.borderColor = C.teal; });
      inp.addEventListener('blur', () => { inp.style.borderColor = C.field; });
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter' && d.type !== 'lines') { e.preventDefault(); const all = Object.values(inputs); const n = all[all.indexOf(inp) + 1]; n ? n.focus() : ok.click(); }
        if (e.key === 'Escape') showList();
      });
      lab.append(inp);
      if (d.help) lab.append(el('span', `font-size:12px;color:${C.soft}`, d.help));
      const err = el('span', 'font-size:12px;color:#a63d00;font-weight:600;display:none');
      lab.append(err);
      inp._err = err;
      inputs[k] = inp;
      wrap.append(lab);
      if (i === 0) setTimeout(() => inp.focus(), 0);
    });
    wrap.append(el('div', `background:${C.tint};border-radius:10px;padding:10px 12px;font-size:12px;color:${C.text}`,
      'Αυτόματα: ο χαιρετισμός («' + greeting() + '»)' + (t.text.includes('{λογαριασμοί}') ? ', οι τραπεζικοί λογαριασμοί' : '') + ' και η υπογραφή σας από το Gmail.'));
    body.append(wrap);

    const foot = el('div', `display:flex;gap:10px;padding:12px 18px 16px;border-top:1px solid ${C.line}`);
    const back = btn('Πίσω', 'outline'); back.onclick = () => showList();
    const ok = btn('Εισαγωγή στο email', 'primary', 'Βάζει το κείμενο στο email (Enter)'); ok.style.flex = '1';
    ok.onclick = () => {
      const values = {}; let bad = null;
      Object.entries(inputs).forEach(([k, inp]) => {
        const d = defOf(k); let v = inp.value.trim(); inp._err.style.display = 'none';
        if (!v) { inp._err.textContent = 'Συμπληρώστε αυτό το πεδίο.'; inp._err.style.display = 'block'; bad = bad || inp; return; }
        if (d.type === 'money') { const m = formatMoney(v); if (m === null) { inp._err.textContent = 'Γράψτε μόνο αριθμό, π.χ. 302,77'; inp._err.style.display = 'block'; bad = bad || inp; return; } v = BOLD_ON + m + BOLD_OFF; }
        if (d.type === 'date') { const [y, mo, da] = v.split('-'); if (da) v = da + '/' + mo + '/' + y; }
        if (d.type === 'lines') v = v.split('\n').map(x => x.trim()).filter(Boolean).map(x => '• ' + x.replace(/^[-•*]\s*/, '')).join('\n');
        values[k] = v;
      });
      if (bad) { bad.focus(); return; }
      finish(build(t, values));
    };
    foot.append(back, ok);
    body.append(foot);
  }

  // ---------- Διαχείριση ----------
  function showManage() {
    mode = 'manage';
    tip.style.display = 'none';
    body.textContent = '';
    body.append(header('Διαχείριση απαντήσεων', () => showList()));
    const top = el('div', 'padding:12px 18px 4px');
    const add = btn('+ Νέα απάντηση', 'primary'); add.style.width = '100%';
    add.onclick = () => showEdit(null);
    top.append(add);
    const list = el('div', 'overflow-y:auto;padding:6px 18px 10px;flex:1');
    templates.forEach((t, i) => {
      const row = el('div', `display:flex;align-items:center;gap:6px;padding:6px 0;border-bottom:1px solid ${C.line}`);
      row.append(el('span', 'flex:1;font-size:14px', t.title));
      const ed = btn('Αλλαγή', 'outline', 'Αλλαγή του κειμένου'); ed.style.padding = '6px 10px'; ed.style.minHeight = '36px'; ed.onclick = () => showEdit(i);
      const del = btn('Διαγραφή', 'danger', 'Διαγραφή της απάντησης'); del.style.padding = '6px 8px'; del.style.minHeight = '36px';
      del.onclick = () => { if (confirm('Να διαγραφεί η απάντηση «' + t.title + '»;')) { templates.splice(i, 1); save(); showManage(); } };
      row.append(ed, del);
      list.append(row);
    });
    const foot = el('div', `padding:6px 18px;border-top:1px solid ${C.line}`);
    const reset = btn('Επαναφορά αρχικών απαντήσεων', 'link', 'Σβήνει τις αλλαγές σας και φέρνει πίσω τις αρχικές');
    reset.style.color = C.soft;
    reset.onclick = () => { if (confirm('Να γυρίσουν οι αρχικές απαντήσεις; Όσες προσθέσατε ή αλλάξατε θα χαθούν.')) { templates = DEFAULT_TEMPLATES.map(x => ({ ...x })); save(); showManage(); } };
    foot.append(reset);
    body.append(top, list, foot);
  }

  function showEdit(index) {
    mode = 'edit';
    const t = index != null ? templates[index] : { cat: '', title: '', help: '', text: '{χαιρετισμός},\n\n' };
    body.textContent = '';
    body.append(header(index != null ? 'Αλλαγή απάντησης' : 'Νέα απάντηση', showManage));
    const wrap = el('div', 'overflow-y:auto;padding:14px 18px;display:flex;flex-direction:column;gap:14px;flex:1');
    const field = (label, value, help, multi) => {
      const lab = el('label', 'display:flex;flex-direction:column;gap:6px');
      lab.append(el('span', 'font-size:14px;font-weight:600', label));
      const f = el(multi ? 'textarea' : 'input', `box-sizing:border-box;border:1.5px solid ${C.field};border-radius:10px;padding:${multi ? '10px 12px' : '0 12px'};${multi ? 'min-height:170px;resize:vertical;' : 'height:42px;'}font:14px/1.5 ${FONT};color:${C.text};outline:none`);
      f.value = value;
      lab.append(f);
      if (help) lab.append(el('span', `font-size:12px;color:${C.soft}`, help));
      wrap.append(lab);
      return f;
    };
    const fTitle = field('Όνομα', t.title, 'Έτσι θα φαίνεται στη λίστα.');
    const fHelp = field('Επεξήγηση', t.help || '', 'Φαίνεται όταν περνάτε το ποντίκι από πάνω. Πότε χρησιμοποιείται;');
    const fCat = field('Κατηγορία', t.cat, 'π.χ. Πληρωμές, Παραγγελίες, Απόθεμα');
    const fText = field('Κείμενο', t.text, null, true);

    wrap.append(el('div', 'font-size:13px;font-weight:600', 'Προσθήκη κουτιού στο κείμενο:'));
    const chips = el('div', 'display:flex;flex-wrap:wrap;gap:6px;margin-top:-6px');
    [['χαιρετισμός', 'Χαιρετισμός'], ['λογαριασμοί', 'Λογαριασμοί'], ['σήμερα', 'Σημερινή ημ/νία'], ...Object.entries(FIELD_DEFS).map(([k, d]) => [k, d.label])].forEach(([k, label]) => {
      const c = el('button', `border:1px solid ${C.field};background:#fff;color:${C.teal};border-radius:14px;padding:5px 10px;font:600 12px ${FONT};cursor:pointer`, label);
      c.type = 'button';
      c.title = AUTO.includes(k) ? 'Συμπληρώνεται αυτόματα' : 'Θα ζητείται όταν χρησιμοποιείτε την απάντηση';
      c.onclick = () => {
        const s = fText.selectionStart ?? fText.value.length, e = fText.selectionEnd ?? s;
        fText.value = fText.value.slice(0, s) + '{' + k + '}' + fText.value.slice(e);
        fText.focus(); fText.selectionStart = fText.selectionEnd = s + k.length + 2;
      };
      chips.append(c);
    });
    wrap.append(chips);
    wrap.append(el('div', `font-size:12px;color:${C.soft}`, 'Δεν χρειάζεται υπογραφή: μπαίνει αυτόματα από το Gmail.'));
    body.append(wrap);

    const foot = el('div', `display:flex;gap:10px;padding:12px 18px 16px;border-top:1px solid ${C.line}`);
    const cancel = btn('Άκυρο', 'outline'); cancel.onclick = showManage;
    const ok = btn('Αποθήκευση', 'primary'); ok.style.flex = '1';
    ok.onclick = () => {
      if (!fTitle.value.trim() || !fText.value.trim()) { alert('Συμπληρώστε όνομα και κείμενο.'); return; }
      const nt = { cat: fCat.value.trim() || 'Γενικά', title: fTitle.value.trim(), help: fHelp.value.trim(), text: fText.value };
      if (index != null) templates[index] = nt; else templates.push(nt);
      save(); showManage();
    };
    foot.append(cancel, ok);
    body.append(foot);
    setTimeout(() => fTitle.focus(), 0);
  }

  // =====================================================================
  //  ΑΝΟΙΓΜΑ / ΚΛΕΙΣΙΜΟ
  // =====================================================================
  function setOpen(open) {
    if (open) placePanel();
    panel.style.display = open ? 'flex' : 'none';
    toggle.classList.toggle('pm-open', open);
    toggle.title = open ? 'Κλείσιμο (Esc)' : 'Έτοιμες απαντήσεις (Alt+T)';
    tip.style.display = 'none';
    if (open) { query = ''; showList(); }
  }
  toggle.onclick = () => { if (toggle._skipClick) { toggle._skipClick = false; return; } setOpen(panel.style.display === 'none'); };
  document.addEventListener('keydown', e => {
    if (e.altKey && (e.code === 'KeyT' || /^[tTτΤ]$/.test(e.key))) { e.preventDefault(); setOpen(panel.style.display === 'none'); }
  }, true);

  // Κλικ έξω από το πάνελ: κλείνει. Όχι όσο συμπληρώνετε στοιχεία, για να μη χαθούν.
  const isOpen = () => panel.style.display !== 'none';
  document.addEventListener('mousedown', e => {
    if (!isOpen() || panel.contains(e.target) || toggle.contains(e.target)) return;
    if (mode === 'form' || mode === 'edit') return;
    setOpen(false);
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && isOpen() && (mode === 'list' || mode === 'manage')) { e.stopPropagation(); setOpen(false); }
  }, true);

  document.body.append(panel, tip, toast, toggle);
})();
