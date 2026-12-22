// Language checks: every text has an English translation, and nothing in a saved campaign depends on the language.
// Usage: node tests/sim/test_i18n.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const JS = path.join(ROOT, 'game', 'src');

if (process.argv[2] === 'child') await child(process.argv[3]);
else main();

// Runs one campaign in one language; prints a language-free state and every text a player would read.
async function child(lang) {
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => lang, setItem() {} }, configurable: true });
  const load = p => import('../../game/src/' + p);
  const { LANG, msgText, L } = await load('i18n/index.js');
  assert.equal(LANG, lang);
  const { newGame, serialize, deserialize } = await load('core/state.js');
  const { endTurn } = await load('core/turn.js');
  const { aiTurn } = await load('core/ai.js');
  const { autoResolve } = await load('core/military.js');
  const { runEvents } = await load('core/events.js');
  const { updateFigures } = await load('core/figures.js');
  const D = await load('core/diplomacy.js');
  const R = await load('core/rules.js');
  const { FACTIONS, CULTURES, RELIGIONS } = await load('data/factions.js');
  const { UNITS } = await load('data/units.js');
  const { BUILDINGS, TECHS, RESOURCES, TERRAIN } = await load('data/buildings.js');
  const { GEN_TRAITS, FX, fxLines } = await load('data/traits.js');
  const { REGIONS } = await load('data/regions.js');
  const { FIGURES } = await load('data/figures.js');
  const texts = new Set(), popups = [];
  const s = newGame('majapahit', { seed: 4242 });
  updateFigures(s, true); runEvents(s);
  const hooks = { battle: async b => autoResolve(s, b) };
  const read = () => {
    for (const p of s.popups) { popups.push(p); texts.add(msgText(p.title)); texts.add(msgText(p.text)); }
    s.popups = []; s.offers = [];
  };
  for (let t = 0; t < 50 && !s.defeated; t++) { read(); await aiTurn(s, 'majapahit', hooks); await endTurn(s, hooks); }
  read();
  const saved = serialize(s);
  const back = deserialize(saved); // what the player sees after loading
  for (const l of back.log) texts.add(msgText(l.msg));
  for (const f in back.factions) if (back.factions[f].alive && f !== 'rebels') for (const g in back.factions) if (g !== 'rebels') for (const [t] of D.relationParts(back, f, g)) texts.add(t);
  for (const pid in back.provinces) {
    for (const [t] of R.provinceOrder(back, pid).parts) texts.add(t);
    const inc = R.provinceIncome(back, pid); for (const [t] of [...inc.parts, ...inc.mods]) texts.add(t);
  }
  // bargaining, court and agents: every reason a player can read
  const { ITEMS } = await load('data/diplomacy.js'), { POP } = await load('data/population.js'), { AGENTS, ACTIONS } = await load('data/agents.js'), PO = await load('core/politics.js'), A = await load('core/agents.js');
  const live = Object.keys(back.factions).filter(f => back.factions[f].alive && f !== 'rebels');
  for (const f of live) {
    for (const p of PO.people(back, f)) { for (const [t] of PO.loyaltyParts(back, p)) texts.add(t); for (const x of ['gift', 'title', 'sack']) texts.add(PO.actInfo(back, p, x).reason); }
    for (const g of live) if (g !== f) for (const k of Object.keys(ITEMS)) for (const by of [f, g]) for (const [t] of D.dealValue(back, { from: f, to: g, items: [k === 'prov' ? { k, by, p: R.ownedProvinces(back, by)[0] } : k === 'res' ? { k, by, r: 'besi' } : { k, by, n: 100 }] }).reasons) texts.add(t);
    for (const k in AGENTS) texts.add(A.hireInfo(back, f, k).reason);
  }
  for (const a of Object.values(back.agents)) for (const k in ACTIONS) if (ACTIONS[k].kind === a.kind) { texts.add(A.actBlock(back, a, k)); for (const [t] of A.chance(back, a, k).parts) texts.add(t); }
  for (const pid in back.provinces) for (const o of R.recruitOptions(back, pid)) texts.add(o.reason);
  texts.delete(''); for (const x of [ITEMS, POP, AGENTS, ACTIONS].flatMap(Object.values)) { texts.add(L(x.name)); texts.add(L(x.desc)); }
  for (const F of Object.values(FACTIONS)) for (const t of [F.style, F.trait, F.intro, F.goal?.text, F.difficulty, L(F.traits?.name)]) if (t) texts.add(t);
  for (const table of [CULTURES, RELIGIONS, UNITS, BUILDINGS, TECHS, RESOURCES, TERRAIN, REGIONS]) for (const x of Object.values(table)) for (const t of [L(x.name), L(x.desc)]) if (t) texts.add(t);
  for (const t of Object.values(GEN_TRAITS)) { texts.add(L(t.name)); if (L(t.desc)) texts.add(L(t.desc)); for (const l of fxLines(t.fx)) texts.add(l); }
  for (const k in FX) for (const l of fxLines({ [k]: 1 })) texts.add(l);
  for (const list of Object.values(FIGURES)) for (const x of list) if (x.bio) texts.add(L(x.bio));
  process.stdout.write(JSON.stringify({ saved, popups: JSON.stringify(popups), texts: [...texts] }));
}

function main() {
  staticChecks().then(() => {
    const run = lang => JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), 'child', lang], { maxBuffer: 1 << 28 }));
    const en = run('en'), id = run('id');
    assert.equal(en.saved, id.saved, 'the saved campaign must not depend on the language');
    assert.equal(en.popups, id.popups, 'popups must be stored without a language');
    // words that never occur in the other language's texts
    const ID_WORDS = /(?<![\p{L}-])(dan|yang|dengan|untuk|dari|tidak|pasukan|kerajaan|kepada|menjadi|giliran|kami|kita|akan|ketertiban|pajak|rendah|tinggi|selesai|dibangun)(?![\p{L}-])/iu;
    const EN_WORDS = /(?<![\p{L}-])(the|and|with|from|their|has|been|level|turns?|order|tax|low|high|army|armies|upkeep|realm|completed)(?![\p{L}-])/iu;
    const mixedEn = en.texts.filter(t => ID_WORDS.test(t.replace(/Yang \p{Lu}/gu, ''))), // Yang is also a Chinese surname
      mixedId = id.texts.filter(t => EN_WORDS.test(t));
    assert.deepEqual(mixedEn, [], 'Indonesian words in English texts');
    assert.deepEqual(mixedId, [], 'English words in Indonesian texts');
    console.log(`i18n ok: ${en.texts.length} English and ${id.texts.length} Indonesian texts checked, saved state identical in both languages`);
  }).catch(e => { console.error(e); process.exit(1); });
}

// Source strings that are the same in both languages, or hold only markup, names and placeholders.
const SAME = new Set(['Normal (1)', 'Ctrl+A', 'Mandala', 'Menu', 'Status', 'Normal', 'Nusantara', 'Maharaja', 'Volume', ' dim']);
async function staticChecks() {
  const { EN_DICT } = await import('../../game/src/i18n/en.js');
  const files = fs.readdirSync(JS, { recursive: true }).map(String).filter(f => f.endsWith('.js') && !/^i18n[\\/]en/.test(f));
  const missing = [], frozen = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(JS, f), 'utf8');
    const line = i => src.slice(0, i).split('\n').length;
    // add('...') translates its label in rules.js and diplomacy.js only
    const fn = /(rules|diplomacy)\.js$/.test(f) ? 'T|M|Msg|add' : 'T|M|Msg';
    for (const m of src.matchAll(new RegExp(`(?<![\\w.])(?:${fn})\\(\\s*("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*')`, 'g'))) {
      const str = new Function('return ' + m[1])();
      const plain = str.replace(/<[^>]*>/g, '').replace(/\{\d\}/g, '').replace(/[\s·:.()−-]/g, '');
      if (plain && !(str in EN_DICT) && !SAME.has(str)) missing.push(`${f}:${line(m.index)} ${str.slice(0, 80)}`);
    }
    // texts kept in the campaign state must be source strings, not translated ones
    if (f.startsWith('core')) for (const m of src.matchAll(/(addMem\([^;]*?|(?:text|title): )(?<![\w.])T\(/g)) {
      if (!/return \{ title/.test(src.slice(src.lastIndexOf('\n', m.index), m.index + 20))) frozen.push(`${f}:${line(m.index)}`);
    }
  }
  assert.deepEqual(missing, [], 'texts without an English translation');
  assert.deepEqual(frozen, [], 'translated text stored in the campaign state');
}
