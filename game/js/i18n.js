// Language: English by default, Indonesian as an option.
// Source strings in the code are Indonesian; T() returns the English translation
// when English is active. Placeholders {0}, {1}, … are filled from the arguments.
const KEY = 'mandala.lang';
let lang = 'en';
try { const v = globalThis.localStorage?.getItem(KEY); if (v === 'en' || v === 'id') lang = v; } catch { /* no storage (tests) */ }
export const LANG = lang;
export function setLang(l) { try { globalThis.localStorage?.setItem(KEY, l); } catch { /* ignore */ } }

import { EN_DICT } from './lang/en.js';
// The English dictionary is part of this module, so headless code (tests, simulations) translates too.
const DICT = { ...EN_DICT };
export function addDict(d) { Object.assign(DICT, d); }
export function T(s, ...a) {
  let r = LANG === 'id' ? s : (DICT[s] ?? s);
  if (a.length) r = r.replace(/\{(\d)\}/g, (_, i) => a[+i] ?? '');
  return r;
}
// Pick the text for the active language from a { id, en } pair (or a plain string).
export function L(v) { if (v == null) return ''; if (typeof v === 'string') return v; return (LANG === 'id' ? v.id : v.en) ?? v.id ?? v.en ?? ''; }
// Overwrite fields of data objects with English versions when English is active.
export function localize(table, en) {
  if (LANG !== 'en' || !en) return;
  for (const k in en) if (table[k]) {
    const src = en[k];
    if (typeof src === 'string') table[k].name = src;
    else for (const f in src) {
      if (src[f] && typeof src[f] === 'object' && !Array.isArray(src[f]) && table[k][f] && typeof table[k][f] === 'object') Object.assign(table[k][f], src[f]);
      else table[k][f] = src[f];
    }
  }
}
export const NUM_LOCALE = LANG === 'id' ? 'id-ID' : 'en-US';

// ---------- language-independent messages ----------
// Log entries are stored as a message (source string + arguments) and turned into text when shown,
// so they follow the active language, also after the player switches language.
// Arguments can be plain values, references to game data ({ fac }, { prov }, { bld, pid }, { tech }, { fig }, { unit })
// or nested messages ({ k, a }). Data modules register how to name each kind of reference.
export const REFS = {};
export function M(k, ...a) { return { k, a }; }
function arg(v) {
  if (v == null || typeof v !== 'object') return v;
  if ('k' in v) return msgText(v);
  for (const kind in REFS) if (kind in v) return REFS[kind](v);
  return '';
}
// Source (Indonesian) string for a text that an older save stored already translated.
let REV = null;
export function toSource(t) {
  if (typeof t !== 'string' || t in DICT) return t;
  if (!REV) { REV = {}; for (const k in DICT) REV[DICT[k]] ??= k; }
  return REV[t] ?? t;
}
export function msgText(m) { if (m == null) return ''; if (typeof m === 'string') return m; return T(m.k, ...(m.a || []).map(arg)); }
