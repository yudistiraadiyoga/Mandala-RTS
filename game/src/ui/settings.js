// Sound and voice settings.
import { T, L, LANG, setLang } from '../i18n/index.js';
import { el } from '../core/util.js';
import { modal } from './modal.js';
import { audio } from '../audio.js';
import { GORE_LEVELS } from '../data/combat.js';
import { battleChoice, setBattleChoice } from './map3d-ui.js';

export function openSettings({ inBattle = false } = {}) {
  const st = audio.settings;
  const slider = (key, label) => {
    const out = el('output', {}, Math.round(st[key] * 100) + '%');
    const input = el('input', { type: 'range', min: 0, max: 100, value: Math.round(st[key] * 100) });
    input.addEventListener('input', () => { st[key] = input.value / 100; out.textContent = input.value + '%'; audio.save(); });
    input.addEventListener('change', () => { if (key === 'sfx') audio.play('coin'); if (key === 'voice') audio.say(T("Suara narator."), { interrupt: true }); });
    return el('label', { class: 'set-row' }, el('span', {}, label), input, out);
  };
  const toggle = (key, label, hint) => {
    const input = el('input', { type: 'checkbox', checked: !!st[key] });
    input.addEventListener('change', () => { st[key] = input.checked; audio.save(); });
    return el('label', { class: 'set-check' }, input, el('span', {}, label, hint ? el('small', {}, hint) : null));
  };
  const voices = el('select', {});
  const voices2 = el('select', {});
  const fill = () => {
    voices.innerHTML = ''; voices2.innerHTML = '';
    const all = audio.langVoices().slice().sort((a, b) => a.name.localeCompare(b.name));
    for (const sel of [voices, voices2]) {
      sel.append(el('option', { value: '' }, T("Otomatis (bahasa Indonesia)")));
      for (const v of all) sel.append(el('option', { value: v.name }, `${v.name} (${v.lang})`));
    }
    voices.value = st.voiceName || ''; voices2.value = st.advisorName || '';
    note.textContent = audio.langVoices().length ? T("{0} suara bahasa Indonesia tersedia.", audio.langVoices().length)
      : T("Suara bahasa Indonesia belum tersedia di komputer ini. Sambungkan internet (Microsoft Edge memakai suara daring) atau pasang paket bahasa Indonesia di Pengaturan Windows → Waktu & bahasa → Ucapan.");
  };
  const note = el('p', { class: 'dim' });
  voices.addEventListener('change', () => { st.voiceName = voices.value; audio.save(); audio.say(T("Pasukan siap menerima perintah."), { interrupt: true }); });
  voices2.addEventListener('change', () => { st.advisorName = voices2.value; audio.save(); audio.say(T("Paduka, kas kerajaan dalam keadaan baik."), { role: 'advisor', interrupt: true }); });
  fill();
  if ('speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', fill);
  const langSel = el('select', { class: 'lang-sel', disabled: inBattle }, el('option', { value: 'en' }, 'English'), el('option', { value: 'id' }, 'Bahasa Indonesia'));
  langSel.value = LANG;
  langSel.addEventListener('change', () => { setLang(langSel.value); window.dispatchEvent(new CustomEvent('mandala-lang')); });
  const gore = el('select', {}, ...Object.entries(GORE_LEVELS).map(([k, n]) => el('option', { value: k }, L(n))));
  gore.value = st.gore; gore.addEventListener('change', () => { st.gore = gore.value; audio.save(); });
  const look = el('select', { disabled: inBattle }, el('option', { value: '3d' }, '3D'), el('option', { value: '2.5d' }, '2.5D')); look.value = battleChoice(); look.addEventListener('change', () => setBattleChoice(look.value));
  const body = el('div', { class: 'settings' },
    el('div', { class: 'set-group' }, el('h4', {}, T('Bahasa')), el('label', { class: 'set-row' }, el('span', {}, 'Language'), langSel),
      inBattle ? el('p', { class: 'dim' }, T('Bahasa bisa diganti setelah pertempuran selesai.')) : el('p', { class: 'dim' }, T('Permainan dimuat ulang dengan bahasa baru; kampanye tersimpan otomatis.'))),
    el('div', { class: 'set-group' }, el('h4', {}, T("Volume")),
      slider('master', T("Utama")), slider('music', T("Musik")), slider('sfx', T("Efek suara")), slider('voice', T("Narator"))),
    el('div', { class: 'set-group' }, el('h4', {}, T('Tampilan')),
      toggle('shake', T('Guncangan layar'), T('Layar bergetar saat meriam meletus dan serbuan menghantam.')),
      el('label', { class: 'set-row' }, el('span', {}, T('Pertempuran')), look),
      el('label', { class: 'set-row' }, el('span', {}, T('Darah dan luka')), gore),
      el('p', { class: 'dim' }, T('Hanya mengubah tampilan pertempuran, bukan hasilnya. Penuh menampilkan anggota tubuh yang terputus di medan 3D.'))),
    el('div', { class: 'set-group' }, el('h4', {}, T("Suara narator")),
      toggle('narrator', T('Narasi peristiwa'), T('Membacakan pengantar kerajaan, peristiwa, dan hasil pertempuran.')),
      toggle('unitVoice', T('Jawaban pasukan'), T('Pasukan menjawab saat dipilih dan diberi perintah.')),
      toggle('announceTurn', T('Umumkan musim baru'), T('Penasihat menyebut musim dan tahun di awal giliran.')),
      el('label', { class: 'set-row' }, el('span', {}, T("Narator")), voices),
      el('label', { class: 'set-row' }, el('span', {}, T("Penasihat")), voices2),
      note,
      el('button', { onclick: () => audio.say(T("Selamat datang di Mandala. Pimpin kerajaanmu menuju kejayaan."), { interrupt: true }) }, T("Coba suara"))),
  );
  return modal({ title: T("Pengaturan"), body, buttons: [{ text: T("Selesai"), primary: true }] });
}
