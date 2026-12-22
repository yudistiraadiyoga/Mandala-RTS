// Historical figures in the campaign: succession, commanders joining armies, court talents.
import { FIGURES, FIG, REALM_TRAITS } from '../data/figures.js';
import { GEN_TRAITS, FIG_SIGNATURE, fxLines } from '../data/traits.js';
import { FACTIONS } from '../data/factions.js';
import { generalName } from './state.js';
import { newGeneral, newHeart } from './generals.js';
import { L, M, REFS } from '../i18n/index.js';

const yearOfTurn = turn => 1405 + Math.floor(turn / 2);
export function figState(s, id) { s.figures ||= {}; return (s.figures[id] ||= { st: 'wait' }); }
export const figTitle = x => x ? (x.title ? `${L(x.title)} ${x.name}` : x.name) : '';
export function rulerOf(s, f) { const id = s.rulers?.[f]; return id ? FIG[id] : null; }
export function courtOf(s, f) { return (FIGURES[f] || []).filter(x => s.figures?.[x.id]?.st === 'adv'); }
export function commandersOf(s, f) { return (FIGURES[f] || []).filter(x => x.gen && ['court', 'army'].includes(s.figures?.[x.id]?.st)); }

// Count of an active realm talent (ruler + court advisors).
export function realmCount(s, f, key) {
  if (!s.factions?.[f]) return 0;
  let n = 0;
  const r = rulerOf(s, f); if (r && r.rt === key) n++;
  for (const x of courtOf(s, f)) if (x.rt === key) n++;
  return n;
}
export function realmTraitText(key) { return L(REALM_TRAITS[key] || REALM_TRAITS.none); }
// A commander's basic talent and, for great figures, his signature trait, with their effects.
export function genTraitText(key, figId = null) {
  return [key, FIG_SIGNATURE[figId]].filter(k => k && GEN_TRAITS[k]).map(k => `${L(GEN_TRAITS[k].name)}: ${fxLines(GEN_TRAITS[k].fx).join(', ')}`).join(' · ');
}
export function figOfArmy(a) { return a?.general?.fig ? FIG[a.general.fig] : null; }

function note(s, msg, f, type = 'figure') { s.log.push({ turn: s.turn, msg, fac: [f], type }); }
function popup(s, f, title, text, prov) { if (f === s.player) s.popups.push({ title, text, kind: 'news', prov }); }

function releaseFromArmy(s, x) {
  for (const a of Object.values(s.armies)) if (a.general?.fig === x.id) {
    const st = figState(s, x.id); st.traits = a.general.traits || []; st.rec = a.general.rec || {}; const { loyal, amb, titles, fav } = a.general; st.heart = { loyal, amb, titles, fav };
    a.general = { ...newGeneral(s, a.faction), stars: Math.min(1, a.general.stars) };
  }
}
function assign(s, x) {
  const f = x.faction;
  const armies = Object.values(s.armies).filter(a => a.faction === f && !a.general?.fig);
  if (!armies.length) return false;
  const power = a => a.units.reduce((t, u) => t + u.men, 0);
  armies.sort((a, b) => power(b) - power(a));
  const a = armies[0];
  const st = figState(s, x.id);
  a.general = { name: x.name, stars: Math.max(a.general?.stars || 0, x.stars || 2), fig: x.id, traits: [...(st.traits || [])], rec: { ...(st.rec || {}) }, ...(st.heart || newHeart(null, x.id)) }; st.st = 'army'; st.army = a.id;
  return a;
}

// Called at the start of the game and of every turn.
export function updateFigures(s, quiet = false) {
  s.figures ||= {}; s.rulers ||= {};
  const year = yearOfTurn(s.turn);
  for (const f in FIGURES) {
    if (!s.factions[f]?.alive) continue;
    const list = FIGURES[f];
    // rulers
    const cur = s.rulers[f] || null;
    const next = list.find(x => x.reign && year >= x.reign[0] && year < x.reign[1] && figState(s, x.id).st !== 'dead') || null;
    if ((next?.id || null) !== cur) {
      const old = cur ? FIG[cur] : null;
      if (old && figState(s, old.id).st === 'ruler') figState(s, old.id).st = 'gone';
      s.rulers[f] = next?.id || null;
      if (next) {
        const st = figState(s, next.id);
        if (st.st === 'army') releaseFromArmy(s, next);
        st.st = 'ruler';
        if (!quiet && old) s.factions[f].crown = s.turn; // see core/politics.js
        if (!quiet) {
          const msg = old ? M('{0} mangkat. {1} naik takhta {2}.', { fig: old.id }, { fig: next.id }, { fac: f }) : M('{0} naik takhta {1}.', { fig: next.id }, { fac: f });
          if (FACTIONS[f].playable) note(s, msg, f, 'event');
          popup(s, f, M('Takhta berganti'), M('{0} {1}<br><br><b>{2}</b>', msg, { bio: next.id }, { realmTrait: next.rt || 'none' }));
        }
      }
    }
    for (const x of list) {
      const st = figState(s, x.id);
      if (st.st === 'dead' || st.st === 'ruler') continue;
      // commanders
      if (x.gen) {
        const active = year >= x.gen[0] && year < x.gen[1];
        if (st.st === 'wait' && active) {
          st.st = 'court';
          const a = assign(s, x);
          if (!quiet) popup(s, f, M('Tokoh baru: {0}', x.name), M('{0}{1}<br><b>{2}</b>', { bio: x.id, br: true }, a ? M('{0} kini memimpin pasukan di {1}.', x.name, { prov: a.prov }) : M('{0} menunggu di istana sampai ada pasukan untuk dipimpin.', x.name), { genTrait: x.gt, id: x.id }));
          continue;
        }
        if ((st.st === 'court' || st.st === 'army') && !active) {
          releaseFromArmy(s, x); st.st = 'gone';
          if (!quiet && f === s.player) note(s, M('{0} meninggalkan dinas: wafat atau pensiun karena usia.', x.name), f);
          continue;
        }
        if (st.st === 'court') assign(s, x);
        if (st.st === 'army' && !Object.values(s.armies).some(a => a.general?.fig === x.id)) { st.st = 'court'; assign(s, x); }
      }
      // court advisors
      if (x.adv && !x.gen) {
        const active = year >= x.adv[0] && year < x.adv[1];
        if (st.st === 'wait' && active) {
          st.st = 'adv';
          if (!quiet) popup(s, f, M('Tokoh baru: {0}', x.name), M('{0}{1}<br><b>{2}</b>', { bio: x.id, br: true }, M('{0} bergabung dengan istana.', x.name), { realmTrait: x.rt || 'none' }));
        } else if (st.st === 'adv' && !active) {
          st.st = 'gone';
          if (!quiet && f === s.player) note(s, M('{0} meninggalkan istana.', x.name), f);
        }
      }
    }
  }
}

// A commander fell in battle.
export function figureFalls(s, figId) {
  const x = FIG[figId]; if (!x) return;
  const st = figState(s, figId); st.st = 'dead';
  const msg = M('{0} gugur di medan perang.', x.name);
  note(s, msg, x.faction, x.faction === s.player ? 'bad' : 'figure');
  if (x.faction === s.player) s.popups.push({ title: M('Panglima gugur'), text: msg, kind: 'bad' });
}

// Upcoming figures for the court screen (not yet arrived).
export function upcomingOf(s, f) {
  const year = yearOfTurn(s.turn);
  return (FIGURES[f] || []).filter(x => figState(s, x.id).st === 'wait').map(x => ({ x, year: Math.min(...[x.reign?.[0], x.gen?.[0], x.adv?.[0]].filter(v => v !== undefined)) }))
    .filter(o => o.year > year).sort((a, b) => a.year - b.year);
}

REFS.bio = v => { const b = L(FIG[v.bio]?.bio); return b && v.br ? b + '<br><br>' : b; };
REFS.realmTrait = v => realmTraitText(v.realmTrait);
REFS.genTrait = v => genTraitText(v.genTrait, v.id);
REFS.fig = v => FIG[v.fig] ? figTitle(FIG[v.fig]) : '';
