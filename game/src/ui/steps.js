// Langkah pertama: daftar tugas kecil yang menuntun giliran pertama pemain baru. Tercatat di komputer pemain, bukan di simpanan kampanye.
import { el } from '../core/util.js';
import { T } from '../i18n/index.js';
import { uiIcon } from './icons.js';
import { prefs, savePrefs } from './prefs.js';
import { audio } from '../audio.js';

const KEY = 'mandala.langkah';
let done = new Set(); try { done = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { /* tanpa penyimpanan */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify([...done])); } catch { /* tanpa penyimpanan */ } };
export const resetSteps = () => { done.clear(); store(); };

const capital = ui => ui.s.factions[ui.me].capital, openTab = tab => ui => { ui.provTab = tab; ui.goProvince(capital(ui)); };
const STEPS = [
  ['kota', () => T('Buka ibu kota'), () => T('Klik wilayah ibu kota di peta. Panelnya muncul di kanan.'), openTab('ringkasan')],
  ['bangun', () => T('Mulai satu bangunan'), () => T('Di tab Bangun, pilih satu bangunan. Sawah dan pasar menambah emas.'), openTab('bangun')],
  ['rekrut', () => T('Rekrut satu unit'), () => T('Di tab Rekrut, klik unit yang menyala. Unit langsung bergabung dengan pasukan di kota.'), openTab('rekrut')],
  ['riset', () => T('Pilih satu teknologi'), () => T('Riset berjalan sendiri tiap giliran sampai selesai.'), ui => ui.openTech()],
  ['gerak', () => T('Gerakkan pasukan'), () => T('Klik bendera pasukan, lalu klik kanan tempat tujuannya.'), ui => ui.cycleArmy()],
  ['akhiri', () => T('Akhiri giliran'), () => T('Tekan segel merah di kanan bawah. Kerajaan lain bergerak, lalu musim berganti.'), ui => ui.pulseEnd()],
];
export function markStep(ui, key) {
  if (!prefs.steps || done.has(key)) return; done.add(key); store();
  if (STEPS.every(([k]) => done.has(k))) { audio.play('notify'); ui.stepsJustDone = true; }
  ui.renderLeft();
}
export function stepsBox(ui) {
  if (!prefs.steps) return null; const all = STEPS.every(([k]) => done.has(k)); if (all && !ui.stepsJustDone) return null;
  const off = () => { savePrefs({ steps: false }); ui.stepsJustDone = false; ui.renderLeft(); }, next = STEPS.find(([k]) => !done.has(k)), n = STEPS.filter(([k]) => done.has(k)).length;
  const box = el('div', { class: 'lc-box panel lc-steps' }, el('div', { class: 'lc-head' }, el('b', {}, T('Langkah pertama')), el('span', { class: 'lc-n' }, `${n}/${STEPS.length}`), el('button', { class: 'lc-x', title: T('Sembunyikan panduan ini. Bisa dinyalakan lagi di Pengaturan.'), 'aria-label': T('Sembunyikan'), html: uiIcon('close', 14), onclick: off })));
  if (all) { box.append(el('div', { class: 'lc-done' }, el('span', { html: uiIcon('check', 16) }), T('Dasar-dasarnya sudah dikuasai. Tekan F1 kapan saja untuk panduan lengkap.'))); return box; }
  for (const [k, name, hint, go] of STEPS) {
    const ok = done.has(k), now = next[0] === k;
    box.append(el('div', { class: 'lc-step' + (ok ? ' ok' : now ? ' now' : '') }, el('i', { html: ok ? uiIcon('check', 12) : '' }), el('span', { class: 'grow' }, el('b', {}, name()), now ? el('small', {}, hint()) : null), now ? el('button', { class: 'small', onclick: () => go(ui) }, T('Tunjukkan')) : null));
  }
  return box;
}
