// Hitungan populasi, pengepungan, nilai kesepakatan, dan kesetiaan sebagai fungsi angka murni: angka masuk, angka keluar.
// Ada dua salinan yang hasilnya sama persis: JavaScript di sini dan Rust di campaign_sim/rules.rs. Peta 3D memakai Rust
// (useRules), peta 2.5D memakai JavaScript. tests/sim/test_rules.mjs membandingkan keduanya.
import { CLASSES, CAP, GROW, POP_RULES as POP } from '../data/population.js';
import { SIEGE, GEAR, GEAR_ORDER, WALL_LOSS as W } from '../data/siege.js';
import { DEAL, MARRY, TRUST } from '../data/diplomacy.js';
import { LOYAL as Y, PLOT } from '../data/politics.js';
import { clamp } from './util.js';

// ---------- kesepakatan ----------
export const DEAL_KINDS = ['peace', 'trade', 'nap', 'access', 'defall', 'alliance', 'vassal', 'tribute', 'gold', 'goldTurn', 'prov', 'res', 'marriage'];
const K = Object.fromEntries(DEAL_KINDS.map((k, i) => [k, i]));
export const MOODS = ['ekspansionis', 'pedagang', 'bertahan']; // watak yang punya angka sendiri; yang lain dihitung netral
// Sebab-sebab nilai sebuah kesepakatan. Dua sebab pertama dan nama provinsi atau sumber daya diisi pemanggil.
export const CAUSES = ['', '', 'Duta mereka di istana', 'Keandalan', 'Hubungan', 'Kekuatan relatif', 'Kelelahan perang', 'Hasil perang', 'Perang baru dimulai', 'Watak', 'Untung dagang', 'Takut diserang', 'Tidak merasa terancam', 'Sibuk berperang',
  'Jalan bagi pasukan kami', 'Pasukan asing di tanah kami', 'Musuh bersama', 'Ancaman bersama', 'Terlalu jauh', 'Kekuatan mereka', 'Takut terseret perang', 'Upeti dan Wibawa', 'Vassal yang sudah dimiliki', 'Wibawa mereka', 'Sedang terdesak perang',
  'Kerajaan besar menolak tunduk', 'Harga diri', 'Kerajaan kecil', 'Penghormatan kepada istana', 'Emas yang kami bayar', 'Emas untuk kami', 'Emas yang kami bayar tiap giliran', 'Emas tiap giliran untuk kami', 'Tanda tangan saja tidak semahal itu', 'Menyatukan dua dinasti', 'Kepercayaan berbeda', 'Klaim takhta'];
const [NAME, TRAIT, ENVOY, WORD, REL, POWER, WEARY, SCORE, FRESH, MOOD, PROFIT, FEAR, SAFE, BUSY, PASS, FOREIGN, FOE, THREAT, FAR, THEIRS, DRAGGED, TRIB, HELD, WIBAWA, PRESSED, GREAT, PRIDE, SMALL, HONOUR, PAY, GET, PAYT, GETT, SIGN, KIN, FAITH, CLAIM] = CAUSES.map((_, i) => i);
// Urutan angka tentang kedua pihak; lihat dealContext() di diplomacy.js.
export const CTX = ['war', 'far', 'rel', 'ratio', 'mood', 'unit', 'diplo', 'envoy', 'promise', 'trust', 'record', 'turns', 'ours', 'theirs', 'warsUs', 'warsThem', 'sharedFoe', 'sharedThreat', 'vassals', 'wibawa', 'great', 'provs'];

// ---------- kesetiaan ----------
export const LOYAL_CAUSES = ['Sumpah setia', 'Wibawa takhta', 'Watak dan riwayat', 'Ambisi', 'Gelar kehormatan', 'Hadiah', 'Dihasut pihak asing', 'Bintang tanpa gelar', 'Menang bersama', 'Pasukannya terlalu kuat', 'Jarak dari pusat Mandala', 'Rakyatnya berbudaya lain', 'Pajak', 'Ketertiban wilayah',
  'Kerajaan terlalu luas', 'Kas kosong', 'Ibu kota jatuh', 'Takhta baru berganti'];
export const LOYAL_CTX = ['governor', 'wibawa', 'trait', 'ambition', 'titles', 'gift', 'agitated', 'stars', 'wins', 'mightiest', 'ring', 'foreign', 'tax', 'order', 'provs', 'widening', 'broke', 'lostCapital', 'crown'];

const JS = {
  popCap(k, level, buildings, capital, foreign) { const C = CAP[CLASSES[k]]; return Math.round((C.base + C.level * level + buildings + (capital ? C.capital : 0)) * (foreign ? C.foreign : 1)); },
  popGrowth(k, now, cap, plenty, restless, besieged) {
    if (now > cap) return -Math.ceil((now - cap) * 0.1); if (besieged) return CLASSES[k] === 'rakyat' ? -Math.round(now * POP.hunger) : 0;
    const food = 0.7 + 0.15 * plenty, calm = restless ? 0.6 : 1; return Math.min(cap - now, Math.max(1, Math.round(cap * GROW[CLASSES[k]] * food * calm)));
  },
  taxLoss(now, cap) { return cap ? POP.tax * Math.max(0, 1 - now / cap - (1 - POP.start)) : 0; },
  siegeFood(farms, level) { return Math.round((SIEGE.food + SIEGE.foodFarm * farms + SIEGE.foodLevel * level) * 2) / 2; },
  escalation(walls, guns, bonus) { return Math.max(0.25, SIEGE.rate + SIEGE.rateWall * walls + Math.min(SIEGE.rateGunMax, guns * SIEGE.rateGun) + 0.5 * bonus); },
  workRate(men, guns, bonus) { return (SIEGE.work + men / SIEGE.workMen + guns * SIEGE.workGun) * (1 + bonus); },
  // Satu giliran pengepungan. Hasil: [meter, pangan, kerja, tangga, pendobrak, menara, terowongan, dibangun (-1 tidak ada), selesai: empat angka].
  siegeStep(meter, food, work, ladder, ram, tower, sap, build, rate, escal, eats) {
    const gear = [ladder, ram, tower, sap], done = [0, 0, 0, 0], max = i => GEAR[GEAR_ORDER[i]].max, cost = i => GEAR[GEAR_ORDER[i]].cost, open = from => { for (let i = from; i < 4; i++) if (gear[i] < max(i)) return i; return -1; };
    if (build >= 0) { work += rate; while (build >= 0 && work >= cost(build)) { work -= cost(build); gear[build]++; done[build]++; if (gear[build] >= max(build) || build === 0) { const next = open(1); build = next >= 0 ? next : open(0); } } }
    return [Math.min(3, meter + escal), food - eats, work, ...gear, build, ...done];
  },
  wallWorth(stage, ladder, ram, tower, sap) { return clamp(1 - W.stage[stage] - Math.min(1, ladder) * W.ladder - Math.min(1, ram) * W.ram - tower * W.tower - sap * W.sap, W.least, 1); },
  // Nilai kesepakatan di mata penilainya. ctx: urutan CTX. items: [jenis, milik penilai, jumlah] berulang; jumlah = emas, nilai provinsi, atau 1 untuk sumber daya strategis.
  // Pernikahan: jumlah 1 bila kepercayaannya berbeda. Vassal: jumlah 1 bila peminta memegang klaim takhta.
  // Hasil: [jumlah nilai, lalu (sebab, nilai, nomor pasal atau -1) berulang].
  deal(ctx, items) {
    const [war, far, rel, ratio, mood, unit, diplo, envoy, promise, trust, record, turns, ours, theirs, warsUs, warsThem, foe, threat, vassals, wibawa, great, provs] = ctx, out = [0]; let score = 0, goods = 0, at = -1, kind = -1;
    const add = (c, v) => { v = Math.round(v); if (v) { out.push(c, v, at); score += v; if (at >= 0 && kind >= K.gold && kind !== K.marriage) goods += v; } }, has = k => { for (let i = 0; i < items.length; i += 3) if (items[i] === k) return true; return false; };
    if (diplo) add(TRAIT, diplo); if (envoy) add(ENVOY, envoy); if (promise) add(WORD, clamp((trust - TRUST.need) * TRUST.weight, -24, 8)); else if (rel < 0 && !war) add(REL, rel / 4);
    const loot = has(K.vassal);
    for (let i = 0; i < items.length; i += 3) {
      const mine = items[i + 1] > 0, n = items[i + 2]; kind = items[i]; at = i / 3;
      if (kind === K.peace) { add(REL, rel / 3); add(POWER, clamp((ratio - 1) * 30, -40, 40)); add(WEARY, Math.min(30, turns * 1.5)); if (record) add(SCORE, clamp((theirs - ours) * 6, -36, 36)); if (turns < 4) add(FRESH, -25); add(MOOD, mood === 0 ? -10 : mood === 1 ? 10 : 0); }
      else if (kind === K.trade) { add(REL, rel / 2); add(PROFIT, 15); add(MOOD, mood === 1 ? 20 : mood === 0 ? -5 : 0); }
      else if (kind === K.nap) { add(REL, rel / 3); add(ratio > 1 ? FEAR : SAFE, clamp((ratio - 1) * 18, -14, 22)); add(MOOD, mood === 0 ? -12 : mood === 2 ? 8 : 0); if (warsUs) add(BUSY, 8); }
      else if (kind === K.access) { if (!mine) add(PASS, 4); else { add(REL, rel / 3); add(FOREIGN, -16); if (foe) add(FOE, 14); if (ratio > 1.5) add(FEAR, -8); } }
      else if (kind === K.defall || kind === K.alliance) {
        const mil = kind === K.alliance; add(REL, rel - (mil ? 40 : 26)); if (foe) add(FOE, 25); if (threat) add(THREAT, 22); if (far) add(FAR, DEAL.far.ally);
        add(THEIRS, ratio > 0.6 ? 10 : ratio > 0.3 ? (mil ? -20 : -10) : -32); if (warsThem > warsUs + (mil ? 1 : 0)) add(DRAGGED, -15);
      } else if (kind === K.vassal) {
        if (!mine) { add(TRIB, 40); continue; } const V = DEAL.submit;
        add(REL, rel / 3); add(POWER, clamp((ratio - V.from) * V.per, V.min, V.max)); if (far) add(FAR, DEAL.far.vassal); add(HELD, vassals * V.each); add(WIBAWA, (wibawa - 50) * V.wibawa); if (war) add(PRESSED, ratio > 2 ? 15 : -10);
        if (great) add(GREAT, V.great); add(PRIDE, V.pride); if (provs <= 2) add(SMALL, V.small); if (n) add(CLAIM, MARRY.claim.value);
      } else if (kind === K.tribute) add(HONOUR, mine ? -8 : 25);
      else if (kind === K.gold) { const v = n / unit; add(mine ? PAY : GET, mine ? -v : loot ? Math.min(v, 30) : v); }
      else if (kind === K.goldTurn) { const v = n * DEAL.turns * DEAL.later / unit; add(mine ? PAYT : GETT, mine ? -v / DEAL.later : loot ? Math.min(v, 30) : v); }
      else if (kind === K.prov) { const v = n / unit; add(NAME, mine ? -Math.max(12, v) * DEAL.provSell : v); }
      else if (kind === K.res) { const v = n ? DEAL.strategic : DEAL.resource; add(NAME, mine ? -v * DEAL.resourceGive : v); }
      else if (kind === K.marriage) { const V = MARRY.value; add(KIN, V.kin); add(REL, rel * V.rel); if (n) add(FAITH, V.faith); if (far) add(FAR, V.far); add(WIBAWA, (wibawa - 50) * V.wibawa); if (ratio < 0.3) add(THEIRS, V.weak); }
    }
    at = -1; const free = far ? 0 : DEAL.goodwill, soft = score - goods; if (goods < 0 && soft > free && !(war && has(K.peace))) add(SIGN, free - soft);
    out[0] = score; return out;
  },
  // Sebab kesetiaan, satu angka bulat per LOYAL_CAUSES. ctx: urutan LOYAL_CTX.
  loyalty(ctx) {
    const [gov, wibawa, trait, amb, titles, gift, agit, stars, wins, mighty, ring, foreign, tax, order, provs, techs, broke, lost, crown] = ctx, gen = !gov;
    return [Y.base, clamp((wibawa - Y.wibawa.mid) / Y.wibawa.per, Y.wibawa.min, Y.wibawa.max), trait, -Math.max(0, amb - Y.ambition.from) / Y.ambition.per, titles * Y.title, gift, -agit,
      gen ? Math.max(0, Math.floor(stars) - titles) * Y.star : 0, gen ? Math.min(Y.winsMax, wins * Y.wins) : 0, gen && mighty ? Y.mighty.v : 0, gen ? 0 : ring, !gen && foreign ? Y.foreign : 0, gen ? 0 : tax, gen ? 0 : clamp(order, Y.order.min, Y.order.max),
      Math.max(Y.wide.max, -Math.max(0, provs - Y.wide.from - techs * Y.wide.tech) / Y.wide.per), broke ? Y.unpaid : 0, lost ? Y.lostCapital.v : 0, crown ? Y.crown.v : 0].map(v => Math.round(v));
  },
  loyalStep(now, aim) { return clamp(now + clamp(aim - now, -Y.drift, Y.drift), 0, 100); },
  riseChance(plotting, turns) { return plotting && turns >= PLOT.warn ? PLOT.chance : 0; },
};
// Semua angka keseimbangan dalam satu baris, dibaca Rust dengan urutan yang sama (rules.rs, `Weights::read`).
export const weights = () => new Float64Array([
  ...CLASSES.flatMap(k => [CAP[k].base, CAP[k].level, CAP[k].capital, CAP[k].foreign, GROW[k], +(k === 'rakyat')]), POP.hunger, POP.tax, POP.start,
  SIEGE.food, SIEGE.foodFarm, SIEGE.foodLevel, SIEGE.rate, SIEGE.rateWall, SIEGE.rateGunMax, SIEGE.rateGun, SIEGE.work, SIEGE.workMen, SIEGE.workGun, ...GEAR_ORDER.flatMap(k => [GEAR[k].cost, GEAR[k].max]), ...W.stage, W.ladder, W.ram, W.tower, W.sap, W.least,
  TRUST.need, TRUST.weight, DEAL.far.ally, DEAL.far.vassal, DEAL.submit.from, DEAL.submit.per, DEAL.submit.min, DEAL.submit.max, DEAL.submit.pride, DEAL.submit.small, DEAL.submit.great, DEAL.submit.each, DEAL.submit.wibawa, DEAL.turns, DEAL.later, DEAL.provSell, DEAL.strategic, DEAL.resource, DEAL.resourceGive, DEAL.goodwill, MARRY.value.kin, MARRY.value.rel, MARRY.value.faith, MARRY.value.far, MARRY.value.wibawa, MARRY.value.weak, MARRY.claim.value,
  Y.base, Y.wibawa.mid, Y.wibawa.per, Y.wibawa.min, Y.wibawa.max, Y.ambition.from, Y.ambition.per, Y.title, Y.star, Y.winsMax, Y.wins, Y.mighty.v, Y.foreign, Y.order.min, Y.order.max, Y.wide.max, Y.wide.from, Y.wide.tech, Y.wide.per, Y.unpaid, Y.lostCapital.v, Y.crown.v, Y.drift, PLOT.warn, PLOT.chance,
]);
// N: salinan yang sedang dipakai. useRules(buku) memindahkannya ke Rust; useRules(null) kembali ke JavaScript.
export const N = { ...JS };
export const jsRules = JS;
export function useRules(book) {
  if (!book) { Object.assign(N, JS); return; }
  Object.assign(N, {
    popCap: (k, l, b, c, f) => book.pop_cap(k, l, b, !!c, !!f), popGrowth: (k, n, c, p, r, b) => book.pop_growth(k, n, c, p, !!r, !!b), taxLoss: (n, c) => book.tax_loss(n, c), siegeFood: (f, l) => book.siege_food(f, l), escalation: (w, g, b) => book.escalation(w, g, b),
    workRate: (m, g, b) => book.work_rate(m, g, b), siegeStep: (...v) => book.siege_step(new Float64Array(v)), wallWorth: (s, l, r, t, p) => book.wall_worth(s, l, r, t, p), deal: (c, i) => book.deal(c, i), loyalty: c => book.loyalty(c), loyalStep: (n, a) => book.loyal_step(n, a), riseChance: (p, t) => book.rise_chance(!!p, t),
  });
}
