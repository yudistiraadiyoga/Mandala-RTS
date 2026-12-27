// Bagian layar pertempuran yang dipakai bersama oleh laga darat dan laut.
import { el } from '../core/util.js';
import { T } from '../i18n/index.js';
import { uiIcon } from '../ui/icons.js';
import { prefs, savePrefs, uiScale } from '../ui/prefs.js';

// Panel kontrol. Terbuka sendiri sampai pemain mencentang bahwa ia sudah hafal.
export function helpPanel(html) {
  const box = el('div', { class: 'bhud-help' + (prefs.battleHelp ? '' : ' hidden') }), known = el('input', { type: 'checkbox', checked: !prefs.battleHelp });
  known.addEventListener('change', () => { savePrefs({ battleHelp: !known.checked }); if (known.checked) box.classList.add('hidden'); });
  box.append(el('div', { class: 'help-h' }, el('b', {}, T('Kontrol')), el('button', { class: 'lc-x', title: T('Tutup'), 'aria-label': T('Tutup'), html: uiIcon('close', 14), onclick: () => box.classList.add('hidden') })), el('div', { html }), el('label', { class: 'set-check' }, known, el('span', {}, T('Sudah hafal, jangan tampilkan lagi'))));
  return box;
}
// Menaruh keterangan di dekat kursor tanpa keluar layar. x, y, W, H dalam piksel layar.
export function placeTip(tip, x, y, W, H) {
  const k = uiScale(), r = tip.getBoundingClientRect();
  tip.style.left = Math.max(4, Math.min(x + 16, W - r.width - 6)) / k + 'px'; tip.style.top = Math.max(6, Math.min(y + 12, H - r.height - 6)) / k + 'px';
}
