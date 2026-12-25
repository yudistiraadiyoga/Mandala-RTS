// Effects shared by faction traits and commander traits, and the commander traits themselves.
// An effect set ("fx") is a plain object of numbers, for example { mor: 6, chg: 8, seaRange: 1 }.
// Faction effects apply to the whole realm; commander effects apply to the army he leads
// (campaign effects such as trade or prestige count for the realm while he commands).
import { L } from '../i18n/index.js';

// How each effect is described. {0} is the value with its sign; pct effects are shown as percentages.
export const FX = {
  // ---- economy ----
  income:      { pct: 1, id: 'Pendapatan provinsi {0}', en: 'Province income {0}' },
  portIncome:  { pct: 1, id: 'Pendapatan pelabuhan {0}', en: 'Port income {0}' },
  tradeIncome: { pct: 1, id: 'Pendapatan dagang {0}', en: 'Trade income {0}' },
  sawahIncome: { pct: 1, id: 'Pajak provinsi sawah {0}', en: 'Rice-paddy province tax {0}' },
  resIncome:   { pct: 1, id: 'Nilai sumber daya {0}', en: 'Resource value {0}' },
  gemIncome:   { pct: 1, id: 'Tambang berlian, emas & batu mulia {0}', en: 'Diamond, gold & gem mines {0}' },
  tribute:     { id: 'Upeti {0} emas dari tiap kerajaan pengirim misi', en: '{0} gold from every tributary mission' },
  vassalTax:   { pct: 1, id: 'Upeti vassal {0}', en: 'Vassal tribute {0}' },
  corruption:  { pct: 1, bad: 1, id: 'Korupsi {0}', en: 'Corruption {0}' },
  research:    { pct: 1, id: 'Riset {0}', en: 'Research {0}' },
  order:       { id: 'Ketertiban {0} di semua provinsi', en: 'Public order {0} in every province' },
  wibawa:      { id: 'Wibawa {0} tiap giliran', en: 'Prestige {0} per turn' },
  growth:      { id: 'Pertumbuhan kota {0}', en: 'City growth {0}' },
  buildCost:   { pct: 1, bad: 1, id: 'Biaya bangunan {0}', en: 'Building cost {0}' },
  unitCost:    { pct: 1, bad: 1, id: 'Biaya semua unit {0}', en: 'Cost of all units {0}' },
  levyCost:    { pct: 1, bad: 1, id: 'Biaya unit milisi & reguler {0}', en: 'Militia & regular unit cost {0}' },
  mercCost:    { pct: 1, bad: 1, id: 'Biaya tentara bayaran {0}', en: 'Mercenary cost {0}' },
  artCost:     { pct: 1, bad: 1, id: 'Biaya meriam & mesin perang {0}', en: 'Artillery & war-machine cost {0}' },
  horseUpkeep: { pct: 1, bad: 1, id: 'Gaji pasukan berkuda {0}', en: 'Mounted unit upkeep {0}' },
  upkeep:      { pct: 1, bad: 1, id: 'Gaji pasukan {0}', en: 'Army upkeep {0}' },
  diplo:       { id: 'Hubungan {0} dalam perundingan', en: 'Relations {0} in negotiations' },
  // ---- court politics ----
  loyal:       { id: 'Loyalitas {0}', en: 'Loyalty {0}' },
  amb:         { bad: 1, id: 'Ambisi {0}', en: 'Ambition {0}' },
  govOrder:    { id: 'Ketertiban {0} di wilayahnya', en: 'Public order {0} in the governed region' },
  govIncome:   { pct: 1, id: 'Pendapatan {0} di wilayahnya', en: 'Income {0} in the governed region' },
  govGrowth:   { id: 'Pertumbuhan kota {0} di wilayahnya', en: 'City growth {0} in the governed region' },
  // ---- campaign movement & defence ----
  seaRange:    { id: 'Jangkauan pelayaran {0}', en: 'Sailing range {0}' },
  moves:       { id: 'Langkah pasukan {0}', en: 'Army moves {0}' },
  mountedMoves:{ id: 'Pasukan yang sebagian besar berkuda melangkah {0}', en: 'Mostly mounted armies move {0}' },
  cetbang:     { flag: 1, id: 'Meriam cetbang tanpa teknologi mesiu', en: 'Cetbang cannon without gunpowder technology' },
  steppeStride:{ flag: 1, id: 'Pasukan berkuda melintasi stepa & gurun dengan setengah langkah', en: 'Mounted armies cross steppe & desert at half cost' },
  garrison:    { pct: 1, id: 'Kekuatan garnisun kota {0}', en: 'City garrison strength {0}' },
  wallHp:      { pct: 1, id: 'Kekuatan tembok kota {0}', en: 'City wall strength {0}' },
  replen:      { pct: 1, id: 'Pemulihan prajurit {0}', en: 'Troop replenishment {0}' },
  // ---- battle ----
  mor:         { id: 'Moral semua unit {0}', en: 'Morale of all units {0}' },
  atk:         { id: 'Serangan jarak dekat {0}', en: 'Melee attack {0}' },
  def:         { id: 'Pertahanan {0}', en: 'Defence {0}' },
  infAtk:      { id: 'Serangan infanteri {0}', en: 'Infantry attack {0}' },
  chg:         { id: 'Daya terjang kavaleri {0}', en: 'Cavalry charge {0}' },
  cavAtk:      { id: 'Serangan kavaleri {0}', en: 'Cavalry attack {0}' },
  acc:         { pct: 1, id: 'Ketepatan pasukan jarak jauh {0}', en: 'Missile accuracy {0}' },
  gunAcc:      { pct: 1, id: 'Ketepatan senjata api {0}', en: 'Firearm accuracy {0}' },
  harcherAcc:  { pct: 1, id: 'Ketepatan pemanah berkuda {0}', en: 'Horse-archer accuracy {0}' },
  siegeDmg:    { pct: 1, id: 'Kerusakan meriam & mesin pengepung, juga ke tembok {0}', en: 'Artillery & siege-engine damage, also to walls {0}' },
  eleMor:      { id: 'Moral gajah perang {0}', en: 'War-elephant morale {0}' },
  forestMor:   { id: 'Moral di hutan & perbukitan {0}', en: 'Morale in forests & hills {0}' },
  forestAtk:   { id: 'Serangan di hutan & perbukitan {0}', en: 'Attack in forests & hills {0}' },
  coastMor:    { id: 'Moral saat bertempur di provinsi pesisir {0}', en: 'Morale when fighting in a coastal province {0}' },
  defendMor:   { id: 'Moral saat mempertahankan kota bertembok {0}', en: 'Morale when defending a walled city {0}' },
  rebelAtk:    { id: 'Serangan melawan pemberontak {0}', en: 'Attack against rebels {0}' },
  terror:      { id: 'Moral musuh {0} di awal pertempuran', en: 'Enemy morale {0} at the start of battle' },
  rally:       { pct: 1, id: 'Pemulihan moral {0}', en: 'Morale recovery {0}' },
  genAura:     { pct: 1, id: 'Jangkauan aura panglima {0}', en: 'Commander aura range {0}' },
  bodyguard:   { id: 'Pengawal panglima: serangan & moral {0}', en: 'Commander\'s bodyguard: attack & morale {0}' },
};

const sign = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
// One line of text per effect, in the active language.
export function fxLines(fx) {
  const out = [];
  for (const k in fx || {}) {
    const d = FX[k]; const v = fx[k]; if (!d || !v) continue;
    if (d.flag) { out.push(L(d)); continue; }
    const val = d.pct ? sign(Math.round(v * 100)) + '%' : sign(v);
    out.push(L(d).replace('{0}', val));
  }
  return out;
}
// Is this effect good for its owner? (Used to colour malus lines.)
export function fxIsBad(k, v) { const d = FX[k]; return d ? (d.bad ? v > 0 : v < 0) : false; }
export function addFx(into, fx) { for (const k in fx || {}) into[k] = (into[k] || 0) + fx[k]; return into; }

// ---------- commander traits ----------
// kind: 'basic' (the classic talents of historical figures), 'sig' (signature of one figure),
// 'born' (procedural commanders get one, by culture), 'earned' (won or lost through his record),
// 'gov' and 'govEarned' (governors of a region, see core/politics.js).
const tr = (kind, id, en, fx, extra = {}) => ({ kind, name: { id: id[0], en: en[0] }, desc: { id: id[1] || '', en: en[1] || '' }, fx, ...extra });
export const GEN_TRAITS = {
  // basic talents
  morale: tr('basic', ['Pemimpin karismatik'], ['Charismatic leader'], { mor: 10 }),
  attack: tr('basic', ['Penyerbu'], ['Aggressor'], { atk: 6 }),
  defense: tr('basic', ['Ahli bertahan'], ['Defender'], { def: 6 }),
  cavalry: tr('basic', ['Panglima berkuda'], ['Cavalry commander'], { chg: 12, cavAtk: 4 }),
  missile: tr('basic', ['Ahli tembak'], ['Marksman'], { acc: 0.15 }),
  navy: tr('basic', ['Laksamana'], ['Admiral'], { seaRange: 2 }),
  siege: tr('basic', ['Ahli pengepungan'], ['Siege master'], { siegeDmg: 0.25 }),

  // signatures of great historical commanders
  sig_zhenghe: tr('sig', ['Armada Harta', 'Memimpin armada terbesar di dunia; pelabuhan asing tunduk karena kagum.'], ['Treasure Fleet', 'Commands the greatest fleet on earth; foreign ports bow in awe.'], { seaRange: 3, tradeIncome: 0.15, wibawa: 1, coastMor: 6 }),
  sig_radengajah: tr('sig', ['Pemenggal Wirabhumi', 'Prajuritnya menyerbu tanpa ampun, terlebih melawan pemberontak.'], ['Slayer of Wirabhumi', 'His men strike without mercy, above all against rebels.'], { atk: 6, infAtk: 4, rebelAtk: 10 }),
  sig_hangtuah: tr('sig', ['Laksamana Melaka', 'Konon tak terkalahkan di pesisir; pengawalnya bertarung seperti harimau.'], ['Admiral of Melaka', 'Said to be unbeaten on the coasts; his bodyguard fights like tigers.'], { seaRange: 2, coastMor: 10, bodyguard: 12, loyal: 15 }),
  sig_leloi: tr('sig', ['Pemberontak Lam Sơn', 'Menyergap dari hutan dan bangkit lagi setelah setiap kekalahan.'], ['Rebel of Lam Sơn', 'Ambushes from the forest and rises again after every defeat.'], { forestAtk: 8, forestMor: 10, rally: 0.5 }),
  sig_minyekyawswa: tr('sig', ['Pangeran Ava yang Ditakuti', 'Terjangan kavalerinya mematahkan nyali musuh sebelum bentrok.'], ['Dread Prince of Ava', 'His cavalry charge breaks the enemy\'s nerve before contact.'], { chg: 16, cavAtk: 4, terror: 8 }),
  sig_zhangfu: tr('sig', ['Penakluk Đại Việt', 'Pengepungan teratur dan infanteri yang menghantam tembok.'], ['Conqueror of Đại Việt', 'Methodical sieges and infantry that hammers the walls.'], { siegeDmg: 0.3, infAtk: 5, atk: 2 }),
  sig_yuqian: tr('sig', ['Penyelamat Beijing', 'Tak pernah menyerahkan kota; pasukannya bertahan sampai orang terakhir.'], ['Saviour of Beijing', 'Never yields a city; his troops hold to the last man.'], { defendMor: 14, def: 6, rally: 0.3, loyal: 15 }),
  sig_sejongs: tr('sig', ['Penjaga Enam Benteng', 'Benteng di perbatasan utara tak tertembus.'], ['Warden of the Six Garrisons', 'The northern frontier forts cannot be breached.'], { def: 8, defendMor: 8, acc: 0.1 }),
  sig_arughtai: tr('sig', ['Taishi Asud', 'Kavaleri stepa yang tak kenal lelah.'], ['Taishi of the Asud', 'Tireless steppe horsemen.'], { harcherAcc: 0.15, chg: 8, moves: 1, amb: 15 }),
  sig_mandukhai: tr('sig', ['Ratu Bijak', 'Menyatukan suku-suku dan memimpin di garis depan.'], ['The Wise Queen', 'Unites the tribes and leads from the front.'], { mor: 12, rally: 0.4, genAura: 0.4 }),
  sig_yijongmu: tr('sig', ['Ekspedisi Tsushima', 'Pemburu wakō di laut dan pesisir.'], ['Tsushima Expedition', 'Hunter of the wakō at sea and on the coasts.'], { seaRange: 2, coastMor: 8, acc: 0.1 }),
  sig_samphraya: tr('sig', ['Penakluk Angkor', 'Gajah-gajahnya meruntuhkan gerbang kota.'], ['Conqueror of Angkor', 'His elephants batter down city gates.'], { eleMor: 12, siegeDmg: 0.2, atk: 3 }),
  sig_khalilsultan: tr('sig', ['Pewaris Samarkand', 'Kavaleri berat Timuriyah di bawah panji cucu Timur.'], ['Heir of Samarkand', 'Timurid heavy horse under the banner of Timur\'s grandson.'], { chg: 10, cavAtk: 4, wibawa: 1 }),
  sig_lakkanna: tr('sig', ['Penakluk Lanka', 'Memimpin armada Vijayanagara menyeberang ke Lanka.'], ['Conqueror of Lanka', 'Led the Vijayanagara fleet across to Lanka.'], { seaRange: 2, coastMor: 6, gemIncome: 0.15 }),
  sig_mitsusuke: tr('sig', ['Pedang Akamatsu', 'Samurai berkuda yang menyerbu tanpa ragu.'], ['Blade of the Akamatsu', 'Mounted samurai who charge without hesitation.'], { chg: 10, mor: 6, amb: 15 }),
  sig_hhtrung: tr('sig', ['Ahli Senjata Api Hồ', 'Merancang meriam dan senapan yang kelak ditiru Ming.'], ['Hồ Firearms Master', 'Designed the guns the Ming would later copy.'], { gunAcc: 0.25, siegeDmg: 0.2 }),
  sig_kertawijaya: tr('sig', ['Bhre Tumapel', 'Pangeran yang menjaga jantung Jawa.'], ['Bhre Tumapel', 'The prince who guards the heart of Java.'], { def: 6, defendMor: 8, order: 1 }),
  sig_wangyangming: tr('sig', ['Filsuf Perang', 'Kesatuan pengetahuan dan tindakan: pasukannya tak goyah.'], ['Philosopher-General', 'Unity of knowledge and action: his troops never waver.'], { mor: 8, rally: 0.4, rebelAtk: 8 }),

  sig_saluva: tr('sig', ['Pendiri Wangsa Saluva', 'Penguasa Chandragiri yang merebut takhta ketika kerajaan melemah.'], ['Founder of the Saluva House', 'The lord of Chandragiri who took the throne as the kingdom weakened.'], { defendMor: 6, mor: 6, amb: 20 }),
  sig_narasa: tr('sig', ['Wali Takhta', 'Memerintah atas nama raja yang masih muda, dan enggan melepaskannya.'], ['Regent of the Throne', 'Rules in the name of a young king, and will not let go.'], { atk: 4, order: 1, amb: 20 }),
  sig_yusufadil: tr('sig', ['Penguasa Bijapur', 'Gubernur yang kelak mendirikan kesultanannya sendiri.'], ['Lord of Bijapur', 'The governor who would found a sultanate of his own.'], { chg: 8, cavAtk: 3, amb: 20 }),

  sig_albuquerque: tr('sig', ['Penakluk Selat', 'Merebut pelabuhan kunci satu demi satu untuk mengunci Samudra Hindia.'], ['Conqueror of the Straits', 'Takes one key port after another to lock the Indian Ocean.'], { seaRange: 2, siegeDmg: 0.2, coastMor: 8 }),

  // born traits (procedural commanders get one according to their culture)
  b_tide: tr('born', ['Anak Laut', 'Tumbuh di atas perahu; berani di pesisir.'], ['Child of the Sea', 'Raised on boats; bold on the coasts.'], { seaRange: 1, coastMor: 6 }),
  b_kris: tr('born', ['Pewaris Keris', 'Ahli silat yang memimpin dari depan.'], ['Heir of the Kris', 'A silat master who leads from the front.'], { infAtk: 4, bodyguard: 6 }),
  b_jungle: tr('born', ['Pemburu Rimba', 'Mengenal setiap jalan setapak di hutan.'], ['Jungle Tracker', 'Knows every forest path.'], { forestAtk: 5, forestMor: 5 }),
  b_mahout: tr('born', ['Pawang Gajah', 'Gajah-gajahnya patuh dan berani.'], ['Elephant Master', 'His elephants are obedient and brave.'], { eleMor: 10 }),
  b_monsoon: tr('born', ['Pembaca Monsun', 'Memimpin pasukan menyeberangi sungai dan laut.'], ['Monsoon Reader', 'Leads his men across rivers and seas.'], { seaRange: 1, replen: 0.2 }),
  b_drill: tr('born', ['Pelatih Barisan', 'Barisan tombaknya rapat dan disiplin.'], ['Drillmaster', 'His spear lines are tight and disciplined.'], { def: 5, mor: 3 }),
  b_scholar: tr('born', ['Jenderal Sarjana', 'Lulus ujian militer; cermat dalam logistik.'], ['Scholar-General', 'Passed the military examination; careful with supplies.'], { upkeep: -0.1, acc: 0.05 }),
  b_crossbow: tr('born', ['Komandan Busur Silang', 'Salvo yang teratur dan mematikan.'], ['Crossbow Commander', 'Orderly, deadly volleys.'], { acc: 0.12 }),
  b_archerkr: tr('born', ['Pemanah Ulung', 'Dididik dalam tradisi panahan Korea.'], ['Master Archer', 'Trained in the Korean archery tradition.'], { acc: 0.12 }),
  b_fortress: tr('born', ['Penjaga Benteng Gunung', 'Bertahan di benteng-benteng pegunungan.'], ['Mountain Fort Keeper', 'Holds the mountain fortresses.'], { defendMor: 8, def: 3 }),
  b_bushido: tr('born', ['Jalan Busur dan Kuda', 'Lebih baik mati daripada mundur.'], ['Way of Bow and Horse', 'Better to die than retreat.'], { mor: 8 }),
  b_duelist: tr('born', ['Pendekar Pedang', 'Menantang panglima musuh berduel.'], ['Swordmaster', 'Challenges enemy commanders to duels.'], { bodyguard: 10, atk: 2 }),
  b_rajput: tr('born', ['Ksatria', 'Bertarung sampai titik darah penghabisan.'], ['Kshatriya', 'Fights to the last drop of blood.'], { mor: 6, atk: 2 }),
  b_fortind: tr('born', ['Penguasa Benteng', 'Kota bertembok di bawahnya tak mudah jatuh.'], ['Lord of Forts', 'Walled cities under him rarely fall.'], { defendMor: 8, wallHp: 0.15 }),
  b_mamluk: tr('born', ['Amir Kavaleri', 'Memimpin kavaleri berat di sayap.'], ['Cavalry Emir', 'Leads the heavy horse on the wings.'], { chg: 8, cavAtk: 2 }),
  b_engineer: tr('born', ['Insinyur Pengepungan', 'Mesin pelontar dan meriamnya tepat sasaran.'], ['Siege Engineer', 'His engines and guns find their mark.'], { siegeDmg: 0.2 }),
  b_raider: tr('born', ['Penyerbu Stepa', 'Bergerak cepat dan menghilang sebelum dikejar.'], ['Steppe Raider', 'Strikes fast and vanishes before pursuit.'], { moves: 1 }),
  b_horsebow: tr('born', ['Pemanah Berkuda', 'Hujan panah dari punggung kuda.'], ['Horse Archer', 'A rain of arrows from horseback.'], { harcherAcc: 0.15 }),

  b_captain: tr('born', ['Kapitan Mayor', 'Terbiasa memimpin pendaratan di bawah tembakan.'], ['Capitão-mor', 'Used to leading landings under fire.'], { seaRange: 1, coastMor: 8 }),
  b_gunner: tr('born', ['Juru Meriam', 'Meriam kapalnya diturunkan ke darat dan ditembakkan dari jarak dekat.'], ['Master Gunner', 'Brings ship guns ashore and fires them at close range.'], { gunAcc: 0.1, siegeDmg: 0.15 }),

  // earned traits (from the commander's record)
  e_citytaker: tr('earned', ['Penakluk Kota', 'Telah merebut tiga kota bertembok.'], ['City Taker', 'Has stormed three walled cities.'], { siegeDmg: 0.2, atk: 2 }, { need: { sieges: 3 } }),
  e_tiger: tr('earned', ['Harimau Hutan', 'Menang tiga kali di hutan atau rawa.'], ['Forest Tiger', 'Won three times in forest or swamp.'], { forestAtk: 6, forestMor: 6 }, { need: { forest: 3 } }),
  e_veteran: tr('earned', ['Veteran Seratus Laga', 'Telah memenangkan enam pertempuran.'], ['Veteran of a Hundred Fights', 'Has won six battles.'], { mor: 5, def: 3 }, { need: { wins: 6 } }),
  e_giantkiller: tr('earned', ['Pembunuh Raksasa', 'Mengalahkan pasukan yang jauh lebih besar.'], ['Giant Killer', 'Defeated a far larger army.'], { mor: 6, terror: 4 }, { need: { upsets: 1 } }),
  e_steadfast: tr('earned', ['Pantang Menyerah', 'Bertahan dalam tiga pengepungan.'], ['Steadfast', 'Held out through three sieges.'], { defendMor: 10, def: 2 }, { need: { holds: 3 } }),
  e_coward: tr('earned', ['Pengecut', 'Sering kalah dan mundur dari medan perang.'], ['Coward', 'Often beaten and fleeing the field.'], { mor: -8, rally: -0.3 }, { need: { losses: 3 }, bad: true }),
  e_reckless: tr('earned', ['Gegabah', 'Kehilangan sebagian besar pasukannya demi kemenangan.'], ['Reckless', 'Lost most of his army for a victory.'], { atk: 3, def: -5 }, { need: { pyrrhic: 2 }, bad: true }),
  // earned at court: rec.calm counts loyal turns, rec.plots the plots he was bought out of
  e_trusted: tr('earned', ['Orang Kepercayaan', 'Dua belas giliran setia tanpa cela.'], ['Trusted Confidant', 'Twelve turns of spotless loyalty.'], { loyal: 10, mor: 3 }, { need: { calm: 12 } }),
  e_schemer: tr('earned', ['Penyusun Siasat', 'Pernah bersekongkol dan dibujuk kembali. Ia tahu harganya.'], ['Schemer', 'Once plotted and was bought back. Knows the price of loyalty.'], { amb: 12, terror: 3 }, { need: { plots: 1 }, bad: true }),

  // governors: one trait from the start, others with time in office
  g_just: tr('gov', ['Hakim yang Adil', 'Rakyat percaya pada putusannya.'], ['Just Judge', 'The people trust these rulings.'], { govOrder: 2, loyal: 5 }),
  g_builder: tr('gov', ['Pembangun', 'Membuka jalan, bendungan, dan pasar.'], ['Builder', 'Opens roads, dams and markets.'], { govGrowth: 1, govIncome: 0.05 }),
  g_steward: tr('gov', ['Bendahara Cermat', 'Tidak ada sekeping emas yang tercecer.'], ['Careful Steward', 'Not one coin goes astray.'], { govIncome: 0.12 }),
  g_greedy: tr('gov', ['Tamak', 'Sebagian pajak berhenti di gudangnya.'], ['Greedy', 'Part of the taxes ends in a private store.'], { govIncome: -0.12, amb: 10 }),
  g_proud: tr('gov', ['Darah Biru', 'Merasa keluarganya lebih tua daripada takhta.'], ['Old Blood', 'Belongs to a house that thinks itself older than the throne.'], { govOrder: 1, amb: 15 }),
  g_harsh: tr('gov', ['Bertangan Besi', 'Tertib karena takut.'], ['Iron Hand', 'Orderly out of fear.'], { govOrder: 1, govGrowth: -1 }),
  ge_rooted: tr('govEarned', ['Mengakar', 'Dua puluh giliran memerintah. Orang lebih mengenal dia daripada rajanya.'], ['Deep Roots', 'Twenty turns in office. Better known to the people than their king.'], { govOrder: 2, amb: 15 }, { need: { years: 20 } }),
  ge_trusted: tr('govEarned', ['Tangan Kanan Istana', 'Dua belas giliran setia tanpa cela.'], ['Right Hand of the Court', 'Twelve turns of spotless loyalty.'], { loyal: 12, govIncome: 0.04 }, { need: { calm: 12 } }),
  ge_schemer: tr('govEarned', ['Penyusun Siasat', 'Pernah bersekongkol dan dibujuk kembali.'], ['Schemer', 'Once plotted and was bought back.'], { amb: 12 }, { need: { plots: 1 }, bad: true }),
};
export const GOV_TRAITS = Object.keys(GEN_TRAITS).filter(k => GEN_TRAITS[k].kind === 'gov');
// Signature traits of named historical commanders.
export const FIG_SIGNATURE = {
  zhenghe: 'sig_zhenghe', radengajah: 'sig_radengajah', hangtuah: 'sig_hangtuah', leloi: 'sig_leloi',
  minyekyawswa: 'sig_minyekyawswa', zhangfu: 'sig_zhangfu', yuqian: 'sig_yuqian', kimjongseo: 'sig_sejongs',
  arughtai: 'sig_arughtai', mandukhai: 'sig_mandukhai', yijongmu: 'sig_yijongmu', samphraya: 'sig_samphraya',
  khalilsultan: 'sig_khalilsultan', lakkanna: 'sig_lakkanna', mitsusuke: 'sig_mitsusuke', honguyentrung: 'sig_hhtrung',
  kertawijaya: 'sig_kertawijaya', wangyangming: 'sig_wangyangming',
  saluvanarasimha: 'sig_saluva', narasanayaka: 'sig_narasa', yusufadil: 'sig_yusufadil',
  albuquerque: 'sig_albuquerque',
};
// Born traits a procedural commander may get, by culture.
export const BORN_BY_CULTURE = {
  nusantara: ['b_tide', 'b_kris', 'b_jungle'],
  tenggara: ['b_mahout', 'b_jungle', 'b_monsoon'],
  tiongkok: ['b_drill', 'b_scholar', 'b_crossbow'],
  korea: ['b_archerkr', 'b_fortress', 'b_scholar'],
  jepang: ['b_bushido', 'b_duelist', 'b_tide'],
  india: ['b_rajput', 'b_fortind', 'b_mahout'],
  persia: ['b_mamluk', 'b_engineer', 'b_horsebow'],
  stepa: ['b_raider', 'b_horsebow', 'b_mamluk'],
  portugal: ['b_captain', 'b_gunner', 'b_tide'],
};
export const traitName = id => L(GEN_TRAITS[id]?.name);
export const traitDesc = id => L(GEN_TRAITS[id]?.desc);
