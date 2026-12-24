// Menyusun angka keseimbangan untuk simulasi 3D di Rust. Tidak ada angka baru di sini: semuanya diambil dari game/src/data/.
// Urutannya harus sama dengan crates/mandala-sim/src/combat/setup.rs.
import { UNITS } from '../data/units.js';
import { DOCTRINES, FATIGUE, MORALE, TIRE } from '../data/combat.js';

// Unit yang sudah punya model 3D. cuts: senjata tebas yang bisa memutus anggota tubuh pada gore Penuh (hanya tampilan).
export const ARMIES3D = {
  majapahit: { unit: 'nus_bhayangkara', cuts: false, doctrines: ['supit', 'garuda', 'tulughma'] },
  ashikaga: { unit: 'jpn_samuraitombak', cuts: true, doctrines: ['samurai', 'tulughma'] },
};
const DOCTRINE_IDS = ['', 'supit', 'garuda', 'tulughma', 'busur', 'samurai'];
const KEYS = ['atk', 'def', 'chg', 'mor'];

// Bonus kelompok sayap atau inti: jumlah `all`, `foot`, dan kelompoknya sendiri, seperti updateDoctrine() di formations.js.
function bonus(doctrine, group) {
  const B = DOCTRINES[doctrine]?.bonus || {}; return KEYS.map(k => ['all', 'foot', group].reduce((t, g) => t + (B[g]?.[k] || 0), 0));
}
function side({ model, men, doctrine = ARMIES3D[model].doctrines[0] }) {
  const { unit, cuts } = ARMIES3D[model], u = UNITS[unit];
  return [men || u.men, u.atk, u.def, u.arm, u.ap, u.dmg, u.every, u.leth, u.hp, u.mor, u.chg, u.mass, u.vsInf || 0, u.shield ? 1 : 0, cuts ? 1 : 0, u.cls === 'spear' ? 1 : 0, Math.max(0, DOCTRINE_IDS.indexOf(doctrine)), ...bonus(doctrine, 'wings'), ...bonus(doctrine, 'centre')];
}

// sides: dua { model, men, doctrine }. `men` kosong berarti jumlah resmi unit itu.
export function battleSetup(sides) {
  return Float32Array.from([...sides.flatMap(side), MORALE.waver, MORALE.breakSecs, MORALE.crash, MORALE.shatter, MORALE.rollSecs, MORALE.rallyLoss, MORALE.maxRouts, TIRE.run, TIRE.fight, TIRE.walk, TIRE.rest, ...FATIGUE.flatMap(f => [f.from, f.spd, f.atk, f.def, f.arm, f.chg, f.mor])]);
}
// Laga acuan untuk tes Rust (crates/mandala-sim/tests/setup.txt).
export const SAMPLE = [{ model: 'majapahit', men: 100 }, { model: 'ashikaga', men: 100 }];
