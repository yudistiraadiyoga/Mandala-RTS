// Language: English by default, Indonesian as an option.
// Source strings in the code are Indonesian; T() returns the English translation
// when English is active. Placeholders {0}, {1}, … are filled from the arguments.
const KEY = 'mandala.lang';
let lang = 'en';
try { const v = globalThis.localStorage?.getItem(KEY); if (v === 'en' || v === 'id') lang = v; } catch { /* no storage (tests) */ }
export const LANG = lang;
export function setLang(l) { try { globalThis.localStorage?.setItem(KEY, l); } catch { /* ignore */ } }

const DICT = {};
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
