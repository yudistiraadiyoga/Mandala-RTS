// Interface pieces for faction traits and commander traits.
import { FACTIONS } from '../data/factions.js';
import { GEN_TRAITS, fxLines, fxIsBad } from '../data/traits.js';
import { generalTraits } from '../core/generals.js';
import { el } from '../core/util.js';
import { T, L } from '../i18n/index.js';

// One line per effect, bonuses and malus coloured apart.
function fxList(fx, cls = 'fx-list') {
  const ul = el('ul', { class: cls });
  for (const k in fx || {}) {
    const line = fxLines({ [k]: fx[k] })[0]; if (!line) continue;
    ul.append(el('li', { class: fxIsBad(k, fx[k]) ? 'bad' : 'good' }, line));
  }
  return ul;
}

// The realm's trait: its name, the flavour text, then every effect.
export function factionTraitBlock(f, flavour = true) {
  const F = FACTIONS[f]; const tr = F?.traits;
  if (!tr) return el('p', { class: 'dim' }, F?.trait || '');
  return el('div', { class: 'ftrait' },
    el('div', { class: 'ftrait-name' }, L(tr.name)),
    flavour && F.trait ? el('p', { class: 'ftrait-flav' }, F.trait) : null,
    fxList({ ...tr.bonuses, ...tr.malus }));
}

const KIND_LABEL = { basic: ['Bakat', 'Talent'], sig: ['Ciri khas', 'Signature'], born: ['Bawaan', 'Born'], earned: ['Diperoleh', 'Earned'], gov: ['Gubernur', 'Governor'], govEarned: ['Diperoleh', 'Earned'] };
// A commander's traits as chips; the tooltip lists the effects.
export function traitTip(id) {
  const t = GEN_TRAITS[id]; if (!t) return '';
  const desc = L(t.desc);
  return `${L(t.name)} (${L({ id: KIND_LABEL[t.kind][0], en: KIND_LABEL[t.kind][1] })})${desc ? '\n' + desc : ''}\n• ${fxLines(t.fx).join('\n• ')}`;
}
export function generalTraitChips(g) {
  const ids = generalTraits(g);
  if (!ids.length) return null;
  return el('div', { class: 'gtraits' }, ...ids.map(id => {
    const t = GEN_TRAITS[id];
    return el('span', { class: `gtrait k-${t.kind}${t.bad ? ' bad' : ''}`, title: traitTip(id) },
      el('b', {}, L(t.name)), el('small', {}, fxLines(t.fx).join(' · ')));
  }));
}
export function generalTraitLines(g) { return generalTraits(g).map(id => `${L(GEN_TRAITS[id].name)}: ${fxLines(GEN_TRAITS[id].fx).join(', ')}`); }
export const TRAITS_HEADING = () => T('Sifat panglima');
