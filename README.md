# promarket-userscripts

Tampermonkey userscripts for everyday work.

## Scripts

| Script | Τι κάνει | Έκδοση | Εγκατάσταση |
|---|---|---|---|
| Βοηθός Παραγγελιών | Shopranos admin → Orders: σημερινές παραγγελίες, σύνολο ημέρας, έλεγχος ERP με «Πέρασε στο ERP ✓», ειδοποιήσεις νέων παραγγελιών | 1.3 | [Εγκατάσταση](https://raw.githubusercontent.com/stelios-tech/promarket-userscripts/main/voithos-paraggelion.user.js) |
| Gmail – Έτοιμες απαντήσεις | Gmail: έτοιμες απαντήσεις με επεξήγηση στο hover, συμπλήρωση ποσού/ελλείψεων, θέμα σε νέο μήνυμα | 1.8 | [Εγκατάσταση](https://raw.githubusercontent.com/stelios-tech/promarket-userscripts/main/gmail-etoimes-apantiseis.user.js) |
| Μαζική μετάφραση EN | Shopranos admin → Products: μαζική μετάφραση τίτλων/περιγραφών με report. Να το τρέχει **ένα** άτομο. | 1.9 | [Εγκατάσταση](https://raw.githubusercontent.com/stelios-tech/promarket-userscripts/main/metafrasi-en.user.js) |

## Εγκατάσταση (μία φορά σε κάθε υπολογιστή)

1. Chrome Web Store → **Tampermonkey** → Προσθήκη στο Chrome.
2. `chrome://extensions` → Tampermonkey → **Λεπτομέρειες** → ενεργοποίηση **«Να επιτρέπονται τα σενάρια χρήστη»**. Κλείσιμο και άνοιγμα του Chrome.
3. Πατήστε **Εγκατάσταση** δίπλα σε κάθε script στον πίνακα → στη σελίδα του Tampermonkey πατήστε **Install**.
4. Προαιρετικά: Tampermonkey → Ρυθμίσεις → «Λειτουργία διαμόρφωσης»: **Για προχωρημένους** → «Ενημερώσεις κώδικα χρήστη» → «Έλεγχος διαστήματος»: **6 ώρες**.

Από εκεί και πέρα οι νέες εκδόσεις έρχονται αυτόματα.

## Εκδόσεις

- Το τρέχον αρχείο κρατά πάντα το ίδιο όνομα. Η έκδοση είναι στη γραμμή `// @version`: **κάθε αλλαγή την ανεβάζει**, αλλιώς οι υπολογιστές δεν την παίρνουν.
- Αντίγραφο κάθε έκδοσης: `versions/<script>-<ΗΗΜΜΕΕ>-<ΩΩΛΛ>-v<έκδοση>.user.js`. Επαναφορά: άνοιγμα της παλιάς έκδοσης → Raw → αντιγραφή → επικόλληση στο Tampermonkey.
- Αλλαγές ανά έκδοση: [CHANGELOG.md](CHANGELOG.md).
