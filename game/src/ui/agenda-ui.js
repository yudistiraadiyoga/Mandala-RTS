// Kolom kiri peta kampanye: langkah pertama, urusan giliran ini, dan kabar terbaru.
import { agenda } from '../core/agenda.js';
import { el } from '../core/util.js';
import { T } from '../i18n/index.js';
import { uiIcon } from './icons.js';
import { audio } from '../audio.js';
import { prefs, savePrefs } from './prefs.js';

const ICON = { kepung: 'siege', kas: 'gold', resah: 'order', makar: 'dagger', riset: 'research', pasukan: 'army', bangun: 'build', agen: 'telik' };
export function matterText(m) {
  const n = m.items.length;
  return { kepung: () => T('{0} kota kita dikepung', n), kas: () => m.turns > 0 ? T('Kas habis dalam {0} giliran', m.turns) : T('Kas kosong dan terus berkurang'), resah: () => T('{0} provinsi resah', n), makar: () => T('{0} bawahan bersekongkol', n), riset: () => T('Riset belum dipilih'),
    pasukan: () => T('{0} pasukan belum diberi perintah', n), bangun: () => T('{0} provinsi bisa membangun', n), agen: () => T('{0} agen bisa bertindak', n) }[m.kind]();
}
const HELP = {
  kepung: () => T('Kirim pasukan bantuan, atau keluar menyerang sebelum pangan kota habis.'), kas: () => T('Turunkan biaya: bubarkan unit, naikkan pajak, atau cari mitra dagang.'), resah: () => T('Ketertiban rendah selama 3 giliran memicu pemberontakan. Turunkan pajak atau tempatkan pasukan.'),
  makar: () => T('Beri hadiah, anugerahi gelar, atau copot dia di layar Kerajaan.'), riset: () => T('Pilih teknologi supaya para cendekiawan bekerja.'), pasukan: () => T('Pasukan yang belum bergerak giliran ini.'),
  bangun: () => T('Provinsi tanpa pembangunan, padahal emasnya cukup.'), agen: () => T('Agen yang belum bergerak atau bertindak giliran ini.'),
};
// Membuka tempat urusan itu diselesaikan. Klik berulang berpindah ke butir berikutnya.
export function goMatter(ui, m) {
  const at = ui.matterAt ||= {}, n = m.items.length, i = n ? (at[m.kind] = ((at[m.kind] ?? -1) + 1) % n) : 0, it = m.items[i] || {};
  if (m.kind === 'riset') return ui.openTech(); if (m.kind === 'kas') return ui.openKingdom('uang'); if (m.kind === 'makar' && !it.army) return ui.openKingdom('istana');
  audio.play('page');
  if (it.army) ui.goArmy(it.army); else if (it.agent) ui.goAgent(it.agent);
  else if (it.prov) { ui.provTab = m.kind === 'bangun' ? 'bangun' : 'ringkasan'; ui.goProvince(it.prov); }
}
// Tombol N: urusan berikutnya, lewat semua butir dari yang paling mendesak.
export function nextMatter(ui) {
  const all = ui.matters.flatMap(m => (m.items.length ? m.items : [null]).map((_, i) => [m, i])); if (!all.length) return false;
  const i = ui.nextAt = ((ui.nextAt ?? -1) + 1) % all.length, [m, k] = all[i]; (ui.matterAt ||= {})[m.kind] = k - 1; goMatter(ui, m); return true;
}
const fold = (key, title, count, body, extra = '') => {
  const open = prefs[key], box = el('div', { class: `lc-box panel ${extra}` });
  box.append(el('button', { class: 'lc-head', 'aria-expanded': String(open), onclick: () => { savePrefs({ [key]: !prefs[key] }); window.dispatchEvent(new CustomEvent('mandala-ui')); } }, el('span', { html: uiIcon(open ? 'down' : 'right', 14) }), el('b', {}, title), count ? el('span', { class: 'lc-n' }, String(count)) : null));
  if (open) box.append(...body); return box;
};
export function agendaBox(ui) {
  const s = ui.s; ui.matters = agenda(s, ui.me); const list = ui.matters;
  const rows = list.map(m => el('button', { class: 'lc-row' + (m.urgent ? ' urgent' : ''), title: HELP[m.kind](), onclick: () => goMatter(ui, m) }, el('span', { html: uiIcon(ICON[m.kind], 18) }), el('span', { class: 'grow' }, matterText(m)), el('span', { class: 'go', html: uiIcon('right', 14) })));
  return fold('agendaOpen', T('Urusan giliran ini'), list.length, rows.length ? [...rows, el('div', { class: 'lc-foot' }, el('kbd', {}, 'N'), ' ', T('urusan berikutnya'))] : [el('div', { class: 'lc-done' }, el('span', { html: uiIcon('check', 16) }), T('Semua beres. Giliran bisa diakhiri.'))], list.some(m => m.urgent) ? 'has-urgent' : '');
}
export const newsBox = (rows, n) => fold('logOpen', T('Kabar terbaru'), n, rows.length ? rows : [el('div', { class: 'lc-done dim' }, T('Belum ada kabar.'))], 'lc-news');
