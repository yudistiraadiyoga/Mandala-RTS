// Unit definitions. Stats are numbers on a 0–100-ish scale.
import { LANG, localize } from '../i18n/index.js';
import { REGIONS } from './regions.js';
import { UNIT_EN, GEN_EN, CLASS_EN } from '../i18n/en_units.js';
// cls: spear, sword, archer, xbow, gun, rocket, art, cav, hcav, harcher, ele, gen
// mount: foot | horse | ele | gun (visual + movement)
// req: [building, level]; res: strategic resources; tech: required tech id
const BASE = {
  spear:   { mount: 'foot', men: 120, atk: 24, def: 36, chg: 8, arm: 25, ap: 0.1, mor: 45, spd: 26, cost: 450, upk: 90, files: 30 },
  sword:   { mount: 'foot', men: 100, atk: 34, def: 28, chg: 14, arm: 25, ap: 0.15, mor: 48, spd: 28, cost: 500, upk: 100, files: 25 },
  archer:  { mount: 'foot', men: 100, atk: 12, def: 14, chg: 4, arm: 8, ap: 0, mor: 35, spd: 28, cost: 380, upk: 75, range: 230, rdmg: 1.0, rap: 0.1, reload: 5, ammo: 30, acc: 0.42, files: 25 },
  xbow:    { mount: 'foot', men: 100, atk: 12, def: 16, chg: 4, arm: 12, ap: 0, mor: 36, spd: 26, cost: 420, upk: 85, range: 215, rdmg: 1.35, rap: 0.4, reload: 7, ammo: 25, acc: 0.45, files: 25 },
  gun:     { mount: 'foot', men: 100, atk: 14, def: 14, chg: 4, arm: 12, ap: 0, mor: 38, spd: 24, cost: 650, upk: 130, range: 185, rdmg: 2.0, rap: 0.75, reload: 10, ammo: 20, acc: 0.35, shock: 3, rainFail: 0.6, fire: true, files: 25 },
  rocket:  { mount: 'gun', men: 40, atk: 8, def: 8, chg: 0, arm: 8, ap: 0, mor: 32, spd: 18, cost: 700, upk: 140, range: 320, rdmg: 1.2, rap: 0.3, reload: 22, ammo: 8, acc: 0.18, shots: 320, shock: 10, rainFail: 0.5, fire: true, splash: true, files: 4, crewPer: 10 },
  art:     { mount: 'gun', men: 32, atk: 6, def: 6, chg: 0, arm: 8, ap: 0, mor: 34, spd: 14, cost: 900, upk: 170, range: 480, rdmg: 6.0, rap: 0.9, reload: 14, ammo: 20, acc: 0.5, shots: 4, shock: 8, rainFail: 0.4, fire: true, splash: true, siege: true, files: 4, crewPer: 8 },
  cav:     { mount: 'horse', men: 60, atk: 28, def: 20, chg: 30, arm: 20, ap: 0.15, mor: 46, spd: 58, cost: 600, upk: 130, files: 20 },
  hcav:    { mount: 'horse', men: 50, atk: 34, def: 30, chg: 42, arm: 45, ap: 0.3, mor: 60, spd: 50, cost: 950, upk: 190, files: 17 },
  harcher: { mount: 'horse', men: 60, atk: 16, def: 16, chg: 12, arm: 14, ap: 0, mor: 46, spd: 64, cost: 620, upk: 125, range: 200, rdmg: 1.55, rap: 0.15, reload: 4.2, ammo: 32, acc: 0.4, files: 12 },
  ele:     { mount: 'ele', men: 10, atk: 50, def: 30, chg: 75, arm: 40, ap: 0.4, mor: 48, spd: 32, cost: 1150, upk: 220, panic: true, files: 5 },
};

// Weapons and bodies (see battle/combat-math.js). hp: health of one man, animal or gunner; dmg: melee damage, of which the share ap
// pierces armour; every: seconds between two blows; leth: chance that a landed blow kills outright; mass: weight in a charge;
// vsLarge / vsInf: bonus to attack and damage against riders and elephants / men on foot.
// Missiles: mdmg × rdmg damage, share rap pierces; mleth: lethality; calA / calD: spread radius at the calibrated distance;
// worth: what one coin spent on the class achieves in simulated battles; used by estimates of strength, not by the battle.
// arc: 'high' shots fly over friends, 'flat' ones need a free line of sight; bodies: how many men one hit goes through.
const COMBAT = {
  spear:   { hp: 100, dmg: 27, every: 4.8, leth: 0.05, mass: 1.1, vsLarge: 20, worth: 1.05 },
  sword:   { hp: 100, dmg: 32, every: 4.4, leth: 0.07, mass: 1.1, vsInf: 5, worth: 1.05 },
  archer:  { hp: 90, dmg: 18, every: 4.8, leth: 0.04, mass: 0.9, mdmg: 13, mleth: 0.11, calA: 9, calD: 120, arc: 'high', worth: 0.75 },
  xbow:    { hp: 90, dmg: 18, every: 4.8, leth: 0.04, mass: 0.9, mdmg: 16, mleth: 0.15, calA: 7.5, calD: 120, arc: 'high', worth: 0.9 },
  gun:     { hp: 90, dmg: 18, every: 4.8, leth: 0.04, mass: 0.9, mdmg: 38, mleth: 0.4, calA: 10.5, calD: 90, arc: 'flat', worth: 0.8 },
  rocket:  { hp: 90, dmg: 14, every: 5, leth: 0.03, mass: 1, mdmg: 22, mleth: 0.1, calA: 32, calD: 200, arc: 'high', worth: 0.9 },
  art:     { hp: 90, dmg: 14, every: 5, leth: 0.03, mass: 1, mdmg: 40, mleth: 0.75, calA: 9, calD: 240, arc: 'flat', bodies: 8, worth: 0.9 },
  cav:     { hp: 150, dmg: 34, every: 3.9, leth: 0.07, mass: 4.5, worth: 1.2 },
  hcav:    { hp: 185, dmg: 44, every: 3.7, leth: 0.1, mass: 6, worth: 1.45 },
  harcher: { hp: 130, dmg: 24, every: 4.5, leth: 0.05, mass: 4, mdmg: 12, mleth: 0.1, calA: 9.5, calD: 110, arc: 'high', worth: 1.15 },
  ele:     { hp: 1200, dmg: 90, every: 3.4, leth: 0.4, mass: 45, sweep: 2, worth: 1 },
};
for (const c in COMBAT) Object.assign(BASE[c], COMBAT[c]);
export const LARGE = new Set(['horse', 'ele']); // mounts that count as large targets

// chance that a shield stops a missile from the front: light bucklers and long wooden shields, or heavy rattan and body shields
const LIGHT = 0.35, HEAVY = 0.55;

const U = [];
function u(id, culture, cls, name, tier, req, extra = {}) {
  const def = { ...BASE[cls], ...extra, id, culture, cls, name, tier, req };
  if (!def.res) def.res = [];
  U.push(def);
}
// tier scaling helpers (applied as extra)
const T1 = { hp: -10, atk: -6, def: -8, arm: -12, mor: -12, cost: -170, upk: -40, men: 20 };
// Militia shoot as well as trained archers, so their bows are not as cheap as their spears.
const T1_SHOT = { ...T1, cost: -100, upk: -25 };
const T3 = { hp: 75, atk: 10, def: 10, arm: 18, mor: 22, cost: 550, upk: 110, men: -40 };
function tier(cls, t, extra = {}) {
  const b = BASE[cls]; const m = t === 1 ? (cls === 'archer' || cls === 'xbow' ? T1_SHOT : T1) : t === 3 ? T3 : {};
  const o = { rank: t }; // the training behind the numbers; the unit's own tier says when it can be recruited
  for (const k of ['hp', 'atk', 'def', 'arm', 'mor', 'cost', 'upk']) o[k] = b[k] + (m[k] || 0);
  if (m.men && b.mount === 'foot') o.men = b.men + m.men;
  if (t === 3 && b.mount === 'horse') o.men = b.men - 10;
  for (const k in extra) {
    const baseVal = k in o ? o[k] : b[k];
    o[k] = (k !== 'men' && typeof extra[k] === 'number' && typeof baseVal === 'number') ? baseVal + extra[k] : extra[k];
  }
  return o;
}

// ---------- Nusantara ----------
u('nus_milisi', 'nusantara', 'spear', 'Laskar Desa', 1, ['barak', 1], tier('spear', 1));
u('nus_tombak', 'nusantara', 'spear', 'Prajurit Tombak & Perisai', 2, ['barak', 2], tier('spear', 2, { def: 4, shield: LIGHT }));
u('nus_keris', 'nusantara', 'sword', 'Pendekar Keris', 2, ['barak', 2], tier('sword', 2, { atk: 6, arm: -10, spd: 4 }));
u('nus_bhayangkara', 'nusantara', 'spear', 'Bhayangkara', 3, ['barak', 3], { ...tier('spear', 3, { atk: 8 }), shield: LIGHT, res: ['besi'], desc: 'Pengawal elite kerajaan. Kuat melawan kavaleri.' });
u('nus_pemanah', 'nusantara', 'archer', 'Pemanah Jawa', 1, ['panahan', 1], tier('archer', 2));
u('nus_sumpit', 'nusantara', 'archer', 'Penyumpit', 2, ['panahan', 2], { ...tier('archer', 2, { mor: 6 }), range: 140, rdmg: 1.5, rap: 0.0, reload: 4, acc: 0.5, shock: 2, spd: 32, desc: 'Sumpit beracun jarak pendek; cepat dan menakutkan.' });
u('nus_kav', 'nusantara', 'cav', 'Kavaleri Ringan Jawa', 2, ['istal', 1], { ...tier('cav', 1), res: ['kuda'] });
u('nus_cetbang', 'nusantara', 'art', 'Meriam Cetbang', 2, ['bengkel', 1], { range: 320, rdmg: 3.2, reload: 11, cost: 700, upk: 140, noSendawa: true, tech: 'mesiu', traitFree: 'cetbang', desc: 'Meriam perunggu khas Majapahit. Majapahit dapat membuatnya tanpa teknologi mesiu dan 25% lebih murah; kerajaan Nusantara lain butuh teknologi mesiu.' });
u('nus_istinggar', 'nusantara', 'gun', 'Penembak Istinggar', 2, ['bengkel', 1], { tech: 'mesiu', res: ['sendawa'] });

// ---------- Asia Tenggara daratan ----------
u('ten_milisi', 'tenggara', 'spear', 'Milisi Tombak', 1, ['barak', 1], tier('spear', 1));
u('ten_tombak', 'tenggara', 'spear', 'Prajurit Tombak', 2, ['barak', 2], tier('spear', 2));
u('ten_pedangganda', 'tenggara', 'sword', 'Pendekar Pedang Ganda', 2, ['barak', 2], tier('sword', 2, { atk: 8, def: -6 }));
u('ten_pengawal', 'tenggara', 'sword', 'Pengawal Istana', 3, ['barak', 3], { ...tier('sword', 3), res: ['besi'] });
u('ten_pemanah', 'tenggara', 'archer', 'Pemanah', 1, ['panahan', 1], tier('archer', 1));
u('ten_busursilang', 'tenggara', 'xbow', 'Pemanah Busur Silang', 2, ['panahan', 2], tier('xbow', 2));
u('ten_kav', 'tenggara', 'cav', 'Kavaleri Ringan', 2, ['istal', 1], { ...tier('cav', 1), res: ['kuda'] });
u('ten_gajah', 'tenggara', 'ele', 'Gajah Perang', 2, ['istal', 2], { res: ['gajah'] });
u('ten_gajahzirah', 'tenggara', 'ele', 'Gajah Perang Berzirah', 3, ['istal', 3], { atk: 58, arm: 58, mor: 60, cost: 1600, upk: 300, res: ['gajah', 'besi'] });
u('ten_senapan', 'tenggara', 'gun', 'Penembak Senapan', 2, ['bengkel', 1], { tech: 'mesiu', res: ['sendawa'] });

// ---------- Tiongkok ----------
u('chn_milisi', 'tiongkok', 'spear', 'Prajurit Garnisun', 1, ['barak', 1], tier('spear', 1));
u('chn_tombak', 'tiongkok', 'spear', 'Infanteri Tombak', 2, ['barak', 2], tier('spear', 2));
u('chn_perisai', 'tiongkok', 'sword', 'Infanteri Perisai Rotan', 2, ['barak', 2], tier('sword', 2, { def: 8, shield: HEAVY }));
u('chn_pengawal', 'tiongkok', 'sword', 'Pengawal Istana', 3, ['barak', 3], { ...tier('sword', 3), res: ['besi'] });
u('chn_busursilang', 'tiongkok', 'xbow', 'Busur Silang', 1, ['panahan', 1], tier('xbow', 1, { men: 120, cost: 60, upk: 10 }));
u('chn_pemanah', 'tiongkok', 'archer', 'Pemanah', 2, ['panahan', 2], tier('archer', 2));
u('chn_senapan', 'tiongkok', 'gun', 'Senapan Tangan', 2, ['bengkel', 1], { tech: 'mesiu', res: ['sendawa'] });
u('chn_roket', 'tiongkok', 'rocket', 'Roket Panah Api', 2, ['bengkel', 1], { tech: 'mesiu', res: ['sendawa'] });
u('chn_kav', 'tiongkok', 'cav', 'Kavaleri Ringan', 2, ['istal', 1], { res: ['kuda'] });
u('chn_kavberat', 'tiongkok', 'hcav', 'Kavaleri Berat', 3, ['istal', 3], { res: ['kuda', 'besi'] });
u('chn_meriam', 'tiongkok', 'art', 'Meriam Besar', 3, ['bengkel', 2], { tech: 'meriam', res: ['sendawa'] });

// ---------- Korea ----------
u('kor_milisi', 'korea', 'spear', 'Milisi Tombak', 1, ['barak', 1], tier('spear', 1));
u('kor_tombak', 'korea', 'spear', 'Infanteri Tombak', 2, ['barak', 2], tier('spear', 2));
u('kor_pedang', 'korea', 'sword', 'Infanteri Pedang', 2, ['barak', 2], tier('sword', 2));
u('kor_pemanah', 'korea', 'archer', 'Pemanah Busur Komposit', 1, ['panahan', 1], { ...tier('archer', 2), range: 260, acc: 0.46 });
u('kor_gapsa', 'korea', 'archer', 'Pemanah Elite Gapsa', 3, ['panahan', 3], { ...tier('archer', 3), range: 280, acc: 0.5, rdmg: 1.2, atk: 22, def: 22 });
u('kor_kavpemanah', 'korea', 'harcher', 'Kavaleri Pemanah', 2, ['istal', 2], { res: ['kuda'], range: 210 });
u('kor_kav', 'korea', 'cav', 'Kavaleri', 2, ['istal', 1], { res: ['kuda'] });
u('kor_hwacha', 'korea', 'rocket', 'Hwacha', 2, ['bengkel', 1], { tech: 'mesiu', noSendawa: true, acc: 0.22, desc: 'Peluncur roket banyak. Satu salvo bisa mematahkan moral barisan.' });

// ---------- Jepang ----------
u('jpn_ashigaru', 'jepang', 'spear', 'Ashigaru Tombak', 1, ['barak', 1], tier('spear', 1));
u('jpn_ashigarupanah', 'jepang', 'archer', 'Ashigaru Pemanah', 1, ['panahan', 1], tier('archer', 1));
u('jpn_sohei', 'jepang', 'sword', 'Sōhei', 2, ['barak', 2], tier('sword', 2, { mor: 16, arm: -8 }));
u('jpn_samuraitombak', 'jepang', 'spear', 'Samurai Naginata', 2, ['barak', 2], tier('spear', 2, { atk: 8, mor: 8, men: 100 }));
u('jpn_samuraipedang', 'jepang', 'sword', 'Samurai Pedang', 3, ['barak', 3], tier('sword', 3, { atk: 4 }));
u('jpn_samuraipanah', 'jepang', 'archer', 'Samurai Pemanah', 2, ['panahan', 2], tier('archer', 2, { atk: 14, def: 10, arm: 16, mor: 14 }));
u('jpn_kavsamurai', 'jepang', 'cav', 'Kavaleri Samurai', 2, ['istal', 2], { ...tier('cav', 2, { arm: 10, mor: 8 }), res: ['kuda'] });
u('jpn_samuraiberkuda', 'jepang', 'harcher', 'Samurai Pemanah Berkuda', 3, ['istal', 3], { ...tier('harcher', 3, { atk: 10 }), res: ['kuda'] });
u('jpn_teppo', 'jepang', 'gun', 'Ashigaru Teppō', 2, ['bengkel', 1], { tech: 'mesiu', res: ['sendawa'] });

// ---------- India ----------
u('ind_paik', 'india', 'spear', 'Milisi Paik', 1, ['barak', 1], tier('spear', 1));
u('ind_tombak', 'india', 'spear', 'Infanteri Tombak', 2, ['barak', 2], tier('spear', 2));
u('ind_pedang', 'india', 'sword', 'Pendekar Pedang & Perisai', 2, ['barak', 2], tier('sword', 2, { def: 4, shield: LIGHT }));
u('ind_pengawal', 'india', 'sword', 'Pengawal Pedang Elite', 3, ['barak', 3], { ...tier('sword', 3), res: ['besi'] });
u('ind_pemanah', 'india', 'archer', 'Pemanah Busur Bambu', 1, ['panahan', 1], tier('archer', 1, { range: 10 }));
u('ind_kav', 'india', 'cav', 'Kavaleri Ringan', 2, ['istal', 1], { ...tier('cav', 1), res: ['kuda'] });
u('ind_kavbayaran', 'india', 'hcav', 'Kavaleri Bayaran', 3, ['istal', 2], { cost: 1250, upk: 260, mercenary: true, desc: 'Kavaleri Persia dan Arab. Tidak butuh sumber daya kuda, tetapi mahal.' });
u('ind_gajah', 'india', 'ele', 'Gajah Perang', 2, ['istal', 2], { res: ['gajah'] });
u('ind_gajahzirah', 'india', 'ele', 'Gajah Berzirah', 3, ['istal', 3], { atk: 60, arm: 60, mor: 62, cost: 1650, upk: 310, res: ['gajah'] });
u('ind_senapan', 'india', 'gun', 'Penembak Senapan', 2, ['bengkel', 1], { tech: 'mesiu', res: ['sendawa'] });
u('ind_meriam', 'india', 'art', 'Meriam', 3, ['bengkel', 2], { tech: 'meriam', res: ['sendawa'] });

// ---------- Persia–Turkik ----------
u('per_milisi', 'persia', 'spear', 'Milisi Infanteri', 1, ['barak', 1], tier('spear', 1));
u('per_tombak', 'persia', 'spear', 'Infanteri Tombak Persia', 2, ['barak', 2], tier('spear', 2, { shield: LIGHT }));
u('per_pemanah', 'persia', 'archer', 'Pemanah Infanteri', 1, ['panahan', 1], tier('archer', 2));
u('per_pemanahkuda', 'persia', 'harcher', 'Pemanah Berkuda', 1, ['istal', 1], { res: ['kuda'] });
u('per_kav', 'persia', 'cav', 'Kavaleri Ringan', 1, ['istal', 1], { ...tier('cav', 1), res: ['kuda'] });
u('per_kavberat', 'persia', 'hcav', 'Kavaleri Berat', 2, ['istal', 2], { res: ['kuda', 'besi'] });
u('per_ghulam', 'persia', 'hcav', 'Ghulam', 3, ['istal', 3], { ...tier('hcav', 3), shield: LIGHT, res: ['kuda', 'besi'] });
u('per_manjanik', 'persia', 'art', 'Manjanik', 2, ['bengkel', 1], { range: 420, rdmg: 4.5, reload: 20, acc: 0.35, arc: 'high', fire: false, shock: 6, noSendawa: true, cost: 600, upk: 120, desc: 'Pelontar batu untuk pengepungan. Tidak butuh mesiu.' });
u('per_gajah', 'persia', 'ele', 'Gajah Rampasan', 3, ['istal', 3], { res: ['gajah'] });
u('per_senapan', 'persia', 'gun', 'Tufangchi', 2, ['bengkel', 1], { tech: 'mesiu', res: ['sendawa'] });
u('per_meriam', 'persia', 'art', 'Meriam', 3, ['bengkel', 2], { tech: 'meriam', res: ['sendawa'] });

// ---------- Stepa ----------
u('stp_milisi', 'stepa', 'spear', 'Prajurit Kaki', 1, ['barak', 1], tier('spear', 1, { mor: -4 }));
u('stp_pemanahkaki', 'stepa', 'archer', 'Pemanah Kaki', 1, ['panahan', 1], tier('archer', 1));
u('stp_pemanahkuda', 'stepa', 'harcher', 'Pemanah Berkuda', 1, ['istal', 1], { ...tier('harcher', 2, { cost: -120, upk: -25 }), res: ['kuda'] });
u('stp_pengintai', 'stepa', 'cav', 'Pengintai Stepa', 1, ['istal', 1], { ...tier('cav', 1, { spd: 8 }), res: ['kuda'] });
u('stp_kavtombak', 'stepa', 'cav', 'Kavaleri Tombak', 2, ['istal', 2], { ...tier('cav', 2, { chg: 6 }), res: ['kuda'] });
u('stp_bangsawanpanah', 'stepa', 'harcher', 'Pemanah Berkuda Bangsawan', 3, ['istal', 3], { ...tier('harcher', 3), res: ['kuda'] });
u('stp_kavberat', 'stepa', 'hcav', 'Kavaleri Berat Bangsawan', 3, ['istal', 3], { res: ['kuda', 'besi'] });

// ---------- Portugis (datang lewat peristiwa 1511) ----------
u('por_marujo', 'portugal', 'sword', 'Marujo Bersenjata', 1, ['barak', 1], tier('sword', 1, { mor: 4 }));
u('por_piqueiro', 'portugal', 'spear', 'Piqueiro', 2, ['barak', 2], tier('spear', 2, { arm: 10, atk: 2 }));
u('por_rodeleiro', 'portugal', 'sword', 'Rodeleiro', 2, ['barak', 2], tier('sword', 2, { def: 5, arm: 5, shield: LIGHT }));
u('por_fidalgo', 'portugal', 'sword', 'Fidalgo Berzirah', 3, ['barak', 3], { ...tier('sword', 3, { arm: 10, spd: -3 }), res: ['besi'] });
u('por_besteiro', 'portugal', 'xbow', 'Besteiro', 2, ['panahan', 1], {});
u('por_espingardeiro', 'portugal', 'gun', 'Espingardeiro', 2, ['bengkel', 1], { tech: 'mesiu', res: ['sendawa'], arm: 20, acc: 0.4 });
u('por_falcao', 'portugal', 'art', 'Meriam Falcão', 3, ['bengkel', 2], { tech: 'meriam', res: ['sendawa'], reload: 12, rdmg: 5.2 });

// ---------- regional troops: raised by whoever holds a province of the region ----------
// ru(id, region, class, name, tier, [building, level], stats, [English name, English description], description)
function ru(id, region, cls, name, t, req, extra, en, desc) {
  u(id, REGIONS[region].culture, cls, name, t, req, { ...extra, region, desc, en: { name: en[0], desc: en[1] } });
}
ru('reg_jawa_tameng', 'jawa', 'sword', 'Prajurit Tameng Jawa', 2, ['barak', 2], tier('sword', 2, { def: 6, shield: HEAVY }), ['Javanese Shield Infantry', 'Sword infantry with tall shields; hard to break with arrows.'], 'Infanteri pedang bertameng besar; sulit dipatahkan oleh panah.');
ru('reg_jawa_jalapati', 'jawa', 'spear', 'Jalapati', 3, ['barak', 3], tier('spear', 3, { atk: 4, spd: 2 }), ['Jalapati Marines', 'Elite spearmen of the Majapahit fleet, used to fighting on beaches and in swamps.'], 'Penombak elite armada Majapahit, terbiasa bertempur di pantai dan rawa.');
ru('reg_bali_tombak', 'bali', 'spear', 'Penombak Bali', 2, ['barak', 1], tier('spear', 2, { mor: 10 }), ['Balinese Spearmen', 'Spearmen of the Balinese royal courts with unshakeable morale.'], 'Penombak dari puri-puri Bali dengan moral yang sulit goyah.');
ru('reg_sum_silek', 'sumatra', 'sword', 'Pendekar Silek Minang', 2, ['barak', 2], tier('sword', 2, { atk: 8, def: 2, arm: -8, spd: 4, mor: 6 }), ['Minang Silek Masters', 'Martial artists from the Minangkabau highlands; fast and deadly.'], 'Ahli silat dataran tinggi Minangkabau; cepat dan mematikan.');
ru('reg_sum_gajah', 'sumatra', 'ele', 'Gajah Sumatra', 2, ['istal', 2], {}, ['Sumatran War Elephants', 'War elephants from the Sumatran forests, the pride of Pasai.'], 'Gajah perang dari hutan Sumatra, kebanggaan Samudera Pasai.');
ru('reg_mly_hulubalang', 'semenanjung', 'sword', 'Hulubalang Melayu', 3, ['barak', 2], tier('sword', 3, { arm: -6 }), ['Malay Hulubalang', 'Champions of the sultan, armed with kris and sword.'], 'Pendekar pengawal sultan, bersenjata keris dan pedang.');
ru('reg_mly_lembing', 'semenanjung', 'archer', 'Pelempar Lembing Orang Laut', 1, ['panahan', 1], tier('archer', 1, { range: -120, rdmg: 0.6, rap: 0.2, reload: 0, acc: 0.08, spd: 4 }), ['Orang Laut Javelinmen', 'Sea nomads who hurl javelins at close range.'], 'Pengembara laut yang melontarkan lembing dari jarak dekat.');
ru('reg_kal_dayak', 'kalimantan', 'sword', 'Pengayau Dayak', 2, ['barak', 1], tier('sword', 2, { atk: 6, mor: 12, arm: -12, spd: 4, shield: LIGHT }), ['Dayak Headhunters', 'Warriors with mandau and wooden shields, feared in the jungle.'], 'Pejuang bermandau dan berperisai kayu, ditakuti di hutan.');
ru('reg_kal_sumpit', 'kalimantan', 'archer', 'Penyumpit Dayak', 2, ['panahan', 1], { ...tier('archer', 2, { mor: 8 }), range: 150, rdmg: 1.7, rap: 0, reload: 4, acc: 0.55, shock: 3, spd: 32 }, ['Dayak Blowpipers', 'Blowpipes tipped with ipoh poison; few victims survive.'], 'Sumpit beracun ipoh; korban jarang bertahan.');
ru('reg_sul_tubarani', 'sulawesi', 'sword', 'Tubarani Gowa', 3, ['barak', 2], tier('sword', 3, { mor: 10 }), ['Tubarani of Gowa', 'The "brave ones" of Gowa, sworn never to retreat.'], 'Para pemberani Gowa yang bersumpah tidak pernah mundur.');
ru('reg_sul_bugis', 'sulawesi', 'spear', 'Pelaut Bugis', 2, ['barak', 1], tier('spear', 2, { atk: 6, spd: 3 }), ['Bugis Sea Warriors', 'Sailor-warriors as tough ashore as at sea.'], 'Pelaut-prajurit yang sama tangguhnya di darat dan di laut.');
ru('reg_mlk_cakalele', 'maluku', 'sword', 'Prajurit Cakalele', 2, ['barak', 1], tier('sword', 2, { atk: 4, shield: LIGHT, mor: 8 }), ['Cakalele Warriors', 'Moluccan warriors with parang and salawaku shield.'], 'Pejuang Maluku dengan parang dan perisai salawaku.');
ru('reg_mlk_tombak', 'maluku', 'archer', 'Pelempar Tombak Halmahera', 1, ['panahan', 1], tier('archer', 1, { range: -110, rdmg: 0.5, rap: 0.15, acc: 0.06, mor: 6 }), ['Halmahera Javelinmen', 'Island skirmishers who throw light spears.'], 'Penyerang pulau yang melontarkan tombak ringan.');
ru('reg_fil_kampilan', 'filipina', 'sword', 'Mandirigma Kampilan', 2, ['barak', 1], tier('sword', 2, { atk: 10, def: -4, arm: -10 }), ['Kampilan Warriors', 'Warriors wielding the kampilan, the great sword of the Visayas.'], 'Prajurit bersenjata kampilan, pedang besar khas Visayas.');
ru('reg_fil_moro', 'filipina', 'sword', 'Pendekar Kris Moro', 3, ['barak', 2], tier('sword', 3, { spd: 3 }), ['Moro Kris Warriors', 'Elite Sulu warriors with kris and barong.'], 'Prajurit elite Sulu dengan kris dan barong.');
ru('reg_lnk_gajah', 'lanka', 'ele', 'Gajah Sinhala', 2, ['istal', 1], { mor: 6 }, ['Sinhalese Elephants', 'Ceylon elephants, prized across South Asia.'], 'Gajah Sri Lanka yang diburu kerajaan-kerajaan di seluruh Asia Selatan.');
ru('reg_lnk_tombak', 'lanka', 'spear', 'Penombak Sinhala', 2, ['barak', 1], tier('spear', 2), ['Sinhalese Spearmen', 'Spearmen of the kingdom of Kotte.'], 'Penombak kerajaan Kotte.');
ru('reg_siam_krabi', 'siam', 'sword', 'Pengawal Krabi-Krabong', 3, ['barak', 2], tier('sword', 3, { atk: 6, def: -4 }), ['Krabi-Krabong Guard', 'Twin-blade masters of the Ayutthaya court.'], 'Ahli pedang ganda istana Ayutthaya.');
ru('reg_siam_gajah', 'siam', 'ele', 'Gajah Kerajaan Siam', 3, ['istal', 2], { atk: 60, arm: 55, mor: 66, cost: 1500, upk: 280 }, ['Royal Siamese Elephants', 'Royal war elephants carrying mahout and lancers.'], 'Gajah perang kerajaan dengan pawang dan penombak di punggungnya.');
ru('reg_lan_gajah', 'lanna', 'ele', 'Gajah Lan Xang', 2, ['istal', 1], { cost: 1000 }, ['Lan Xang Elephants', 'The Land of a Million Elephants: cheap and plentiful.'], 'Negeri Sejuta Gajah: murah dan berlimpah.');
ru('reg_lan_pemanah', 'lanna', 'archer', 'Pemanah Bukit Lanna', 2, ['panahan', 1], tier('archer', 2, { range: 20, spd: 4 }), ['Lanna Hill Archers', 'Nimble archers of the northern hills.'], 'Pemanah lincah dari perbukitan utara.');
ru('reg_khm_perisai', 'khmer', 'spear', 'Infanteri Perisai Khmer', 2, ['barak', 1], tier('spear', 2, { def: 6, shield: LIGHT }), ['Khmer Shield Infantry', 'Heirs to the military tradition of Angkor.'], 'Pewaris tradisi militer Angkor.');
ru('reg_khm_busur', 'khmer', 'xbow', 'Busur Silang Khmer', 2, ['panahan', 1], tier('xbow', 2), ['Khmer Crossbowmen', 'Heavy crossbows inherited from Angkor.'], 'Busur silang berat warisan Angkor.');
ru('reg_cha_pendekar', 'champa', 'sword', 'Pendekar Cham', 2, ['barak', 1], tier('sword', 2, { atk: 4, spd: 2 }), ['Cham Warriors', 'Coastal warriors who long held Đại Việt at bay.'], 'Prajurit pesisir yang lama menahan Đại Việt.');
ru('reg_cha_busur', 'champa', 'xbow', 'Busur Silang Cham', 2, ['panahan', 1], tier('xbow', 2, { range: 10 }), ['Cham Crossbowmen', 'Heavy crossbows of the Cham coast.'], 'Busur silang berat dari pesisir Champa.');
ru('reg_vn_thanhduc', 'daiviet', 'spear', 'Thánh Dực Quân', 3, ['barak', 2], tier('spear', 3, { mor: 6 }), ['Thánh Dực Guard', 'Elite palace army since the Trần dynasty.'], 'Pasukan elite istana sejak dinasti Trần.');
ru('reg_vn_lamson', 'daiviet', 'xbow', 'Busur Silang Lam Sơn', 2, ['panahan', 1], tier('xbow', 2, { acc: 0.05, mor: 6 }), ['Lam Sơn Crossbowmen', 'Crossbowmen of the Lam Sơn uprising.'], 'Penembak busur silang pemberontakan Lam Sơn.');
ru('reg_vn_hoadong', 'daiviet', 'gun', 'Penembak Hỏa Đồng', 2, ['bengkel', 1], { tech: 'mesiu', noSendawa: true }, ['Hỏa Đồng Gunners', 'Firearms designed by Hồ Nguyên Trừng; no saltpetre needed.'], 'Senjata api rancangan Hồ Nguyên Trừng; tidak butuh sendawa.');
ru('reg_bur_gajah', 'burma', 'ele', 'Gajah Perang Ava', 2, ['istal', 1], {}, ['Ava War Elephants', 'The battle elephants Ava relied on.'], 'Gajah tempur andalan Ava.');
ru('reg_bur_tombak', 'burma', 'spear', 'Penombak Bama', 2, ['barak', 1], tier('spear', 2, { atk: 4 }), ['Bamar Spearmen', 'Infantry of the Irrawaddy valley.'], 'Infanteri dari lembah Irrawaddy.');
ru('reg_shan_kav', 'shan', 'cav', 'Kavaleri Shan', 2, ['istal', 1], tier('cav', 2, { spd: 4 }), ['Shan Horsemen', 'Riders of the Shan highlands.'], 'Penunggang kuda dari dataran tinggi Shan.');
ru('reg_mon_tombak', 'mon', 'spear', 'Prajurit Mon', 2, ['barak', 1], tier('spear', 2, { def: 4 }), ['Mon Spearmen', 'Hanthawaddy soldiers who held off Ava for forty years.'], 'Prajurit Hanthawaddy yang menahan Ava selama empat puluh tahun.');
ru('reg_cs_langbing', 'cnselatan', 'spear', 'Lang Bing Guangxi', 2, ['barak', 1], tier('spear', 2, { atk: 6, mor: 10 }), ['Guangxi Wolf Troops', 'Famously fierce Zhuang tribal troops.'], 'Pasukan suku Zhuang yang terkenal garang.');
ru('reg_cs_marinir', 'cnselatan', 'sword', 'Marinir Armada Fujian', 2, ['barak', 2], tier('sword', 2, { shield: LIGHT }), ['Fujian Fleet Marines', 'Marines of the treasure fleet.'], 'Prajurit armada harta Ming.');
ru('reg_cn_shenji', 'cnutara', 'gun', 'Shenjiying', 3, ['bengkel', 1], { tech: 'mesiu', atk: 18, def: 18, arm: 20, mor: 58, acc: 0.4, rdmg: 2.3, cost: 850, upk: 170 }, ['Shenjiying Gunners', 'The Divine Machinery Division, Ming\'s elite gunners.'], 'Divisi Senjata Ilahi, pasukan senapan elite Ming.');
ru('reg_cn_kavutara', 'cnutara', 'cav', 'Kavaleri Perbatasan Utara', 2, ['istal', 1], tier('cav', 2), ['Northern Frontier Cavalry', 'Horsemen of the Great Wall garrisons.'], 'Penunggang kuda garnisun Tembok Besar.');
ru('reg_cw_yi', 'cnbarat', 'spear', 'Infanteri Gunung Yi', 1, ['barak', 1], tier('spear', 1, { spd: 4, mor: 8 }), ['Yi Mountain Infantry', 'Hill tribe spearmen of Yunnan.'], 'Penombak suku pegunungan Yunnan.');
ru('reg_cw_busur', 'cnbarat', 'xbow', 'Busur Silang Sichuan', 2, ['panahan', 1], tier('xbow', 2, { men: 120 }), ['Sichuan Crossbowmen', 'Massed crossbows of the western provinces.'], 'Busur silang massal dari provinsi barat.');
ru('reg_jur_panah', 'manchuria', 'harcher', 'Pemanah Berkuda Jurchen', 2, ['istal', 1], tier('harcher', 2, { arm: 6 }), ['Jurchen Horse Archers', 'Mounted hunters of the Manchurian forests.'], 'Pemburu berkuda dari hutan Manchuria.');
ru('reg_kor_chongtong', 'korea', 'gun', 'Penembak Chongtong', 2, ['bengkel', 1], { tech: 'mesiu', noSendawa: true }, ['Chongtong Gunners', 'Joseon hand-gunners; Korea has made its own powder since Choe Mu-seon.'], 'Senapan tangan Joseon; Korea membuat mesiu sendiri sejak Choe Mu-seon.');
ru('reg_kor_biksu', 'korea', 'spear', 'Biksu Pejuang', 2, ['barak', 1], tier('spear', 2, { mor: 14 }), ['Warrior Monks', 'Buddhist monks who take up arms for the realm.'], 'Biksu Buddha yang mengangkat senjata demi negeri.');
ru('reg_jpw_wako', 'jpbarat', 'sword', 'Wakō', 2, ['barak', 1], tier('sword', 2, { atk: 8, def: -4, mor: -2, spd: 3 }), ['Wakō Pirates', 'Coastal raiders from Kyūshū who plagued Korea and China.'], 'Bajak laut Kyūshū yang menjarah pesisir Korea dan Tiongkok.');
ru('reg_jpw_sohei', 'jpbarat', 'sword', 'Sōhei Enryaku-ji', 3, ['barak', 2], tier('sword', 3, { mor: 16, arm: -10 }), ['Enryaku-ji Warrior Monks', 'The feared monk-army of Mount Hiei.'], 'Pasukan biksu Gunung Hiei yang ditakuti.');
ru('reg_jpe_bushi', 'jptimur', 'harcher', 'Bushi Kantō', 3, ['istal', 2], tier('harcher', 3, { arm: 8 }), ['Kantō Mounted Bushi', 'Mounted warriors of the Kantō plain.'], 'Prajurit berkuda dari dataran Kantō.');
ru('reg_ryu_shuri', 'ryukyu', 'spear', 'Pengawal Shuri', 2, ['barak', 1], tier('spear', 2, { mor: 6 }), ['Shuri Guard', 'Guards of the Ryūkyū royal castle.'], 'Pengawal istana kerajaan Ryūkyū.');
ru('reg_mgl_khalkha', 'mongolia', 'harcher', 'Pemanah Berkuda Khalkha', 2, ['istal', 1], tier('harcher', 2, { spd: 4 }), ['Khalkha Horse Archers', 'Horse archers of the Mongol heartland.'], 'Pemanah berkuda dari jantung tanah Mongol.');
ru('reg_mgl_tumen', 'mongolia', 'hcav', 'Kavaleri Tümen', 3, ['istal', 2], tier('hcav', 3), ['Tümen Heavy Cavalry', 'Armoured lancers of the Mongol tümens.'], 'Penombak berkuda berzirah dari tümen Mongol.');
ru('reg_oir_kav', 'oirat', 'cav', 'Kavaleri Oirat', 2, ['istal', 1], tier('cav', 2, { chg: 6 }), ['Oirat Lancers', 'The western Mongol riders who humbled the Ming at Tumu.'], 'Penunggang Mongol barat yang mempermalukan Ming di Tumu.');
ru('reg_tur_kav', 'turkestan', 'harcher', 'Penunggang Moghul', 2, ['istal', 1], tier('harcher', 2), ['Moghul Riders', 'Horse archers of Moghulistan.'], 'Pemanah berkuda dari Moghulistan.');
ru('reg_tur_oasis', 'turkestan', 'archer', 'Pemanah Oasis Uyghur', 2, ['panahan', 1], tier('archer', 2), ['Uyghur Oasis Archers', 'Townsmen archers of the Silk Road oases.'], 'Pemanah kota-kota oasis Jalur Sutra.');
ru('reg_tib_khampa', 'tibet', 'hcav', 'Penunggang Khampa', 2, ['istal', 1], tier('hcav', 2, { mor: 8 }), ['Khampa Riders', 'Hardy horsemen of Kham.'], 'Penunggang kuda tangguh dari Kham.');
ru('reg_tib_biksu', 'tibet', 'spear', 'Biksu Pejuang Tibet', 2, ['barak', 1], tier('spear', 2, { mor: 14 }), ['Tibetan Warrior Monks', 'Monastery militias of the high plateau.'], 'Milisi biara dari dataran tinggi.');
ru('reg_kip_panah', 'kipchak', 'harcher', 'Pemanah Berkuda Kipchak', 1, ['istal', 1], tier('harcher', 2, { cost: -150, upk: -30, mor: -6 }), ['Kipchak Horse Archers', 'Cheap, numerous riders of the western steppe.'], 'Penunggang murah dan banyak dari stepa barat.');
ru('reg_tro_chagatai', 'transoxiana', 'hcav', 'Kavaleri Chagatai', 2, ['istal', 1], tier('hcav', 2, { spd: 4 }), ['Chagatai Cavalry', 'Turkic horsemen who conquered half of Asia under Timur.'], 'Kavaleri Turki yang menaklukkan separuh Asia di bawah Timur.');
ru('reg_tro_tajik', 'transoxiana', 'spear', 'Infanteri Tajik', 2, ['barak', 1], tier('spear', 2), ['Tajik Infantry', 'Townsmen spearmen of Samarkand and Bukhara.'], 'Penombak kota Samarkand dan Bukhara.');
ru('reg_irn_daylami', 'iran', 'sword', 'Infanteri Daylami', 2, ['barak', 1], tier('sword', 2, { def: 6, shield: HEAVY }), ['Daylami Infantry', 'Shield infantry from the Caspian mountains.'], 'Infanteri berperisai dari pegunungan Kaspia.');
ru('reg_irn_khorasan', 'iran', 'archer', 'Pemanah Khorasan', 2, ['panahan', 1], tier('archer', 2, { acc: 0.04 }), ['Khorasani Archers', 'Skilled archers of Khorasan.'], 'Pemanah terampil dari Khorasan.');
ru('reg_afg_pashtun', 'afghan', 'sword', 'Prajurit Afghan', 2, ['barak', 1], tier('sword', 2, { mor: 8, spd: 2 }), ['Afghan Tribesmen', 'Mountain clans who would later found the Lodi dynasty.'], 'Suku-suku pegunungan yang kelak mendirikan dinasti Lodi.');
ru('reg_afg_baloch', 'afghan', 'cav', 'Penunggang Baloch', 2, ['istal', 1], tier('cav', 2), ['Baloch Riders', 'Desert horsemen of Baluchistan.'], 'Penunggang kuda gurun Baluchistan.');
ru('reg_hin_purbiya', 'hindustan', 'spear', 'Purbiya', 2, ['barak', 1], tier('spear', 2, { atk: 4, mor: 4 }), ['Purbiya Infantry', 'Soldiers for hire from Bihar and Awadh, backbone of north Indian armies.'], 'Prajurit bayaran dari Bihar dan Awadh, tulang punggung tentara India utara.');
ru('reg_hin_kav', 'hindustan', 'hcav', 'Kavaleri Turk-Afghan', 2, ['istal', 1], tier('hcav', 2), ['Turko-Afghan Cavalry', 'Heavy horse of the Delhi sultanates.'], 'Kavaleri berat kesultanan Delhi.');
ru('reg_raj_kav', 'rajputana', 'hcav', 'Kavaleri Rajput', 3, ['istal', 2], tier('hcav', 3, { chg: 6, mor: 8, shield: LIGHT }), ['Rajput Cavalry', 'Rajput knights who would rather die than yield.'], 'Ksatria Rajput yang memilih mati daripada menyerah.');
ru('reg_raj_kathi', 'rajputana', 'cav', 'Penunggang Kathiawar', 2, ['istal', 1], tier('cav', 2), ['Kathiawari Horsemen', 'Riders on the famous Kathiawari horses.'], 'Penunggang kuda Kathiawar yang termasyhur.');
ru('reg_him_khas', 'himalaya', 'sword', 'Infanteri Gunung Khas', 2, ['barak', 1], tier('sword', 2, { spd: 4, mor: 6 }), ['Khas Hill Infantry', 'Hill soldiers armed with the khukuri.'], 'Prajurit pegunungan bersenjata khukuri.');
ru('reg_him_panah', 'himalaya', 'archer', 'Pemanah Kashmir', 2, ['panahan', 1], tier('archer', 2), ['Kashmiri Archers', 'Archers of the valley of Kashmir.'], 'Pemanah lembah Kashmir.');
ru('reg_ben_paik', 'bengala', 'archer', 'Paik Bengala', 1, ['panahan', 1], tier('archer', 1, { men: 120 }), ['Bengali Paiks', 'Numerous village archers of Bengal.'], 'Pemanah desa Bengala yang berjumlah besar.');
ru('reg_ben_ahom', 'bengala', 'spear', 'Prajurit Ahom', 2, ['barak', 1], tier('spear', 2, { mor: 6 }), ['Ahom Warriors', 'Soldiers of the Ahom kingdom of Assam.'], 'Prajurit kerajaan Ahom di Assam.');
ru('reg_odi_paika', 'odisha', 'sword', 'Paika Odisha', 2, ['barak', 1], tier('sword', 2, { atk: 4 }), ['Paika Warriors', 'Hereditary militia of Odisha.'], 'Milisi petarung turun-temurun Odisha.');
ru('reg_odi_gajah', 'odisha', 'ele', 'Gajah Gond', 2, ['istal', 1], {}, ['Gond Elephants', 'Forest elephants of Gondwana.'], 'Gajah hutan Gondwana.');
ru('reg_dek_bargir', 'dekkan', 'cav', 'Bargir Dekkan', 2, ['istal', 1], tier('cav', 2, { spd: 6, arm: -4 }), ['Deccani Bargirs', 'Swift Deccani light horse.'], 'Kavaleri ringan Dekkan yang gesit.');
ru('reg_dek_telugu', 'dekkan', 'archer', 'Pemanah Telugu', 2, ['panahan', 1], tier('archer', 2), ['Telugu Archers', 'Archers of the Telugu country.'], 'Pemanah dari negeri Telugu.');
ru('reg_kar_nayaka', 'karnataka', 'spear', 'Infanteri Nayaka', 2, ['barak', 1], tier('spear', 2), ['Nayaka Infantry', 'Soldiers raised by the nayakas, the provincial commanders of Vijayanagara.'], 'Prajurit para nayaka, panglima daerah Vijayanagara.');
ru('reg_kar_gajah', 'karnataka', 'ele', 'Gajah Berzirah Vijayanagara', 3, ['istal', 2], { atk: 62, arm: 58, mor: 64, cost: 1600, upk: 300 }, ['Vijayanagara Armoured Elephants', 'Armoured elephants of the City of Victory.'], 'Gajah berzirah dari Kota Kemenangan.');
ru('reg_mal_nair', 'malabar', 'sword', 'Pendekar Nair', 3, ['barak', 2], tier('sword', 3, { spd: 3, shield: LIGHT }), ['Nair Warriors', 'Kalaripayattu masters of the Malabar coast.'], 'Ahli kalaripayattu dari pantai Malabar.');

// ---------- general bodyguards (one per army, never recruited) ----------
const GEN = {
  horse: { ...BASE.hcav, cls: 'gen', mount: 'horse', men: 30, atk: 40, def: 34, chg: 40, arm: 50, ap: 0.35, mor: 80, spd: 54, files: 10, hp: 190, dmg: 44, leth: 0.12 },
  foot: { ...BASE.sword, cls: 'gen', men: 50, atk: 48, def: 44, chg: 16, arm: 62, ap: 0.25, mor: 84, spd: 27, files: 13, hp: 185, dmg: 36, leth: 0.1, shield: LIGHT },
  ele: { ...BASE.ele, cls: 'gen', mount: 'ele', men: 6, atk: 58, def: 36, chg: 70, arm: 50, mor: 85, spd: 32, hp: 1700, files: 3 },
};
// Pengawal panglima bergajah saat berlayar: gajahnya ditambatkan, pengawalnya bertempur berjalan kaki.
export const GUARD_AFLOAT = (({ atk, def, chg, arm, ap, mor, spd, hp, dmg, leth, shield }) => ({ atk, def, chg, arm, ap, mor, spd, hp, dmg, leth, shield, men: 30 }))(GEN.foot);
export const GENERAL_UNIT = {
  nusantara: { ...GEN.horse, id: 'gen_nusantara', name: 'Pengawal Panglima' },
  tenggara: { ...GEN.ele, id: 'gen_tenggara', name: 'Gajah Panglima' },
  tiongkok: { ...GEN.horse, id: 'gen_tiongkok', name: 'Pengawal Jenderal' },
  korea: { ...GEN.horse, id: 'gen_korea', name: 'Pengawal Jenderal' },
  jepang: { ...GEN.horse, id: 'gen_jepang', name: 'Hatamoto' },
  india: { ...GEN.ele, id: 'gen_india', name: 'Gajah Panglima' },
  persia: { ...GEN.horse, id: 'gen_persia', name: 'Pengawal Amir' },
  stepa: { ...GEN.horse, id: 'gen_stepa', name: 'Kesig' },
  portugal: { ...GEN.foot, id: 'gen_portugal', name: 'Pengawal Kapitan', shieldType: 'rodela' },
};
for (const c in GENERAL_UNIT) { const g = GENERAL_UNIT[c]; g.culture = c; g.tier = 3; g.req = null; g.res = []; g.cost = 0; g.upk = 60; g.general = true; }

// ---------- shields ----------
// shield: chance to stop a missile from the front (LIGHT or HEAVY). shieldType: its form, for the battle sprites.
const SHIELD_OF = { nusantara: 'tameng', tenggara: 'dang', tiongkok: 'rotan', korea: 'rotan', jepang: 'dang', india: 'dhal', persia: 'dhal', stepa: 'dang', portugal: 'rodela' };
const SHIELD_REGION = { maluku: 'salawaku', kalimantan: 'talawang' };
for (const x of U) if (x.shield) x.shieldType ||= SHIELD_REGION[x.region] || SHIELD_OF[x.culture];

export const UNITS = Object.fromEntries(U.map(x => [x.id, x]));
for (const c in GENERAL_UNIT) UNITS[GENERAL_UNIT[c].id] = GENERAL_UNIT[c];
export const UNITS_BY_CULTURE = {};
export const UNITS_BY_REGION = {};
for (const x of U) {
  if (x.region) (UNITS_BY_REGION[x.region] ||= []).push(x);
  else (UNITS_BY_CULTURE[x.culture] ||= []).push(x);
}


export const CLASS_NAMES = {
  spear: 'Infanteri tombak', sword: 'Infanteri pedang', archer: 'Pemanah', xbow: 'Busur silang', gun: 'Senapan',
  rocket: 'Roket', art: 'Artileri', cav: 'Kavaleri', hcav: 'Kavaleri berat', harcher: 'Pemanah berkuda', ele: 'Gajah perang', gen: 'Pengawal jenderal',
};
export const RANGED = new Set(['archer', 'xbow', 'gun', 'rocket', 'art', 'harcher']);
export const MOUNTED = new Set(['cav', 'hcav', 'harcher']);

// English names and descriptions
if (LANG === 'en') {
  for (const x of U) if (x.en) { x.name = x.en.name; if (x.en.desc) x.desc = x.en.desc; }
  localize(UNITS, UNIT_EN);
  for (const c in GENERAL_UNIT) if (GEN_EN[c]) GENERAL_UNIT[c].name = GEN_EN[c];
  Object.assign(CLASS_NAMES, CLASS_EN);
}
