// Panel laga 3D: tingkat gore, taktik, laju waktu, dan mulai ulang. Tingkat gore disimpan bersama pengaturan permainan.
import { T, L } from '../i18n/index.js';
import { el } from '../core/util.js';
import { audio } from '../audio.js';
import { DOCTRINES, GORE_LEVELS } from '../data/combat.js';
import { ARMIES3D } from '../battle/setup3d.js';

const row = (label, control) => el('label', {}, el('span', {}, label), control);
function choice(options, value, onChange) {
  const s = el('select', {}, ...Object.entries(options).map(([k, name]) => el('option', { value: k }, name))); s.value = value; s.addEventListener('change', () => onChange(s.value)); return s;
}

// sides: [{ model, doctrine }]. onGore(level), onSpeed(laju), onRestart(sides).
export function battlePanel({ gore, speed, sides, onGore, onSpeed, onRestart }) {
  const names = { majapahit: 'Majapahit', ashikaga: 'Ashikaga' }, next = sides.map(s => ({ ...s }));
  const tactic = k => row(names[sides[k].model], choice(Object.fromEntries(ARMIES3D[sides[k].model].doctrines.map(d => [d, L(DOCTRINES[d].name)])), sides[k].doctrine, v => { next[k].doctrine = v; }));
  const score = el('p', { class: 'skor' });
  const box = el('div', { id: 'panel' }, score,
    row(T('Darah dan luka'), choice(Object.fromEntries(Object.entries(GORE_LEVELS).map(([k, n]) => [k, L(n)])), gore, v => { audio.settings.gore = v; audio.save(); onGore(v); })),
    row(T('Laju waktu'), choice({ 0: T('Jeda'), 0.25: '¼×', 1: '1×', 2: '2×' }, speed, v => onSpeed(+v))),
    tactic(0), tactic(1), el('button', { onclick: () => onRestart(next) }, T('Mulai ulang')));
  document.body.append(box);
  let old = '';
  return { update([a, b], winner) { const text = `${names[sides[0].model]} ${a} : ${b} ${names[sides[1].model]}${winner < 0 ? '' : ' · ' + T('{0} menang', names[sides[winner].model])}`; if (text !== old) score.textContent = old = text; } };
}
