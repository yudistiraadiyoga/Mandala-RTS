// Hitungan Rust harus sama persis dengan JavaScript: angka acak untuk tiap rumus, lalu satu kampanye utuh dengan keduanya.
// Pakai: node tests/sim/test_rules.mjs   (butuh `npm run build:wasm`)
import fs from 'node:fs';
import { makeRng } from '../../game/src/core/util.js';
import { jsRules as J, N, useRules, weights, CTX, LOYAL_CTX } from '../../game/src/core/formulas.js';
import { newGame, serialize } from '../../game/src/core/state.js';
import { endTurn } from '../../game/src/core/turn.js';
import { autoResolve } from '../../game/src/core/military.js';
import init, { RuleBook } from '../../game/wasm/mandala_sim.js';

await init({ module_or_path: fs.readFileSync(new URL('../../game/wasm/mandala_sim_bg.wasm', import.meta.url)) });
const book = new RuleBook(weights()), rng = makeRng(20), int = (a, b) => a + Math.floor(rng() * (b - a + 1)), real = (a, b) => a + rng() * (b - a), flip = () => rng() < 0.5; let bad = 0;
const same = (a, b) => typeof a === 'number' ? a === b : a.length === b.length && Array.prototype.every.call(a, (v, i) => v === b[i]);
const check = (name, times, make) => { useRules(book); let miss = 0; for (let i = 0; i < times; i++) { const args = make(), a = J[name](...args), b = N[name](...args); if (!same(a, b) && !miss++) console.log('  beda', name, JSON.stringify(args.map(x => x.length ? [...x] : x)), a, b); } console.log(`${miss ? 'GAGAL' : 'ok   '} ${name}: ${times} percobaan`); bad += miss; };

check('popCap', 20000, () => [int(0, 2), int(1, 5), int(0, 300), flip(), flip()]);
check('popGrowth', 20000, () => [int(0, 2), int(0, 1500), int(0, 1500), int(-3, 9), flip(), rng() < 0.2]);
check('taxLoss', 20000, () => [int(0, 1500), int(0, 1500)]);
check('siegeFood', 2000, () => [int(0, 4), int(1, 5)]);
check('escalation', 20000, () => [int(0, 3), int(0, 12), real(-0.2, 0.6)]);
check('workRate', 20000, () => [int(0, 4000), int(0, 12), real(-0.2, 0.6)]);
check('siegeStep', 40000, () => [real(0, 3), real(-3, 9), real(0, 20), int(0, 1), int(0, 2), int(0, 2), int(0, 2), int(-1, 3), real(0, 40), real(0.25, 1), flip() ? 1 : 0.5]);
check('wallWorth', 20000, () => [int(0, 3), int(0, 2), int(0, 2), int(0, 2), int(0, 2)]);
const context = () => Float64Array.from([flip(), flip(), int(-100, 100), real(0.05, 4), int(-1, 2), real(34, 120), flip() ? int(-15, 15) : 0, flip() ? 8 : 0, flip(), real(0, 100), flip(), int(0, 40), real(0, 9), real(0, 9), int(0, 5), int(0, 5), flip(), flip(), int(0, 6), int(0, 100), flip(), int(1, 40)], Number);
const items = () => Float64Array.from(Array.from({ length: int(1, 6) }, () => { const k = int(0, 12); return [k, int(0, 1), k === 6 || k > 10 ? int(0, 1) : k === 10 ? real(-500, 9000) : int(0, 60) * 25]; }).flat());
if (context().length !== CTX.length) { console.log('GAGAL jumlah angka konteks'); bad++; }
check('deal', 60000, () => [context(), items()]);
check('loyalty', 60000, () => [Float64Array.from([flip(), int(0, 100), int(-20, 20), int(0, 100), int(0, 3), int(0, 22), int(0, 30), real(0, 5), int(0, 9), flip(), real(-12, 2), flip(), int(-5, 3), real(-20, 20), int(1, 90), int(0, 2), flip(), flip(), flip()].slice(0, LOYAL_CTX.length), Number)]);
check('loyalStep', 20000, () => [real(0, 100), int(0, 100)]);
check('riseChance', 2000, () => [flip(), int(0, 6)]);

// Kampanye tujuh giliran, dengan penjaga: hitungan Rust harus benar-benar terpakai.
const play = async rules => { useRules(rules); let used = 0; for (const k of Object.keys(N)) { const f = N[k]; N[k] = (...a) => { used++; return f(...a); }; } const s = newGame('majapahit', { difficulty: 'normal', seed: 77 }); for (let t = 0; t < 7; t++) await endTurn(s, { battle: x => autoResolve(s, x) }); return [serialize(s), used]; };
const [a, usedJs] = await play(null), [b, usedRust] = await play(book); useRules(null);
if (a !== b) { bad++; let i = 0; while (a[i] === b[i]) i++; console.log('GAGAL kampanye berbeda mulai huruf', i, a.slice(i - 80, i + 60), '|', b.slice(i - 80, i + 60)); }
else console.log(`ok    kampanye 7 giliran identik (${a.length} huruf simpanan, ${usedRust} hitungan)`);
if (usedJs !== usedRust || usedRust < 1000) { console.log('GAGAL jumlah hitungan', usedJs, usedRust); bad++; }
console.log(bad ? `${bad} GAGAL` : 'test_rules ok'); process.exit(bad ? 1 : 0);
