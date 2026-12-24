// Numbers of the battle rules that belong to no single unit: fatigue, formations and army doctrines.
// Rules that use them: battle/combat-math.js, battle/formations.js, battle/morale.js.

// ---------- fatigue: six steps ----------
// from: tiredness (0–1) at which the step begins; the rest are multipliers, mor is added to morale.
export const FATIGUE = [
  { from: 0,    name: { id: 'Segar', en: 'Fresh' },             spd: 1,    atk: 1,    def: 1,   arm: 1,    chg: 1,    rel: 1,    mor: 0 },
  { from: 0.14, name: { id: 'Aktif', en: 'Active' },            spd: 1,    atk: 1,    def: 1,   arm: 1,    chg: 0.95, rel: 1,    mor: 0 },
  { from: 0.32, name: { id: 'Terengah', en: 'Winded' },         spd: 0.95, atk: 0.95, def: 1,   arm: 1,    chg: 0.9,  rel: 1.05, mor: -2 },
  { from: 0.52, name: { id: 'Lelah', en: 'Tired' },             spd: 0.9,  atk: 0.85, def: 0.9, arm: 0.9,  chg: 0.8,  rel: 1.1,  mor: -5 },
  { from: 0.72, name: { id: 'Sangat lelah', en: 'Very tired' }, spd: 0.85, atk: 0.75, def: 0.8, arm: 0.85, chg: 0.75, rel: 1.2,  mor: -9 },
  { from: 0.9,  name: { id: 'Kehabisan tenaga', en: 'Exhausted' }, spd: 0.78, atk: 0.7, def: 0.7, arm: 0.75, chg: 0.7, rel: 1.35, mor: -14 },
];
// tiredness gained (or lost) per second; heavy armour and hot, steep or muddy ground cost more
export const TIRE = { run: 0.011, ride: 0.0065, fight: 0.0065, shoot: 0.0012, walk: -0.004, rest: -0.011, desert: 1.5, mud: 1.35, climb: 1.4 };

// ---------- formations of one unit ----------
// for: which units can take it. sp: spacing between men, spd: speed, run: may it run, atk / def: added, chg: charge multiplier,
// chgIn: multiplier of charges it receives, block: added to the shield, brace: bracing strength, arrows: hits by missiles,
// around: no flank or rear, still: cannot march. Bonuses hold only once the men have taken their places (secs).
export const FORMATIONS = {
  line:   { icon: 'f_line', key: '', name: { id: 'Barisan', en: 'Line' }, desc: { id: 'Barisan biasa tanpa untung dan rugi.', en: 'The ordinary line, without bonus or malus.' }, for: () => true, secs: 1.5 },
  wall:   { icon: 'f_wall', key: 'T', name: { id: 'Dinding perisai/tombak', en: 'Shield/spear wall' }, desc: { id: 'Pertahanan +15, tangkis +20%, siap tombak ×2. Berjalan sangat pelan dan tidak bisa lari.', en: 'Defence +15, shield block +20%, bracing ×2. Very slow and cannot run.' },
    for: d => d.mount === 'foot' && (d.cls === 'spear' || !!d.shield), secs: 3, sp: 0.88, spd: 0.6, run: false, def: 15, block: 0.2, brace: 2 },
  loose:  { icon: 'f_loose', key: 'L', name: { id: 'Barisan longgar', en: 'Loose order' }, desc: { id: 'Kena proyektil jauh lebih sedikit. Lemah saat ditabrak dan bertarung jarak dekat.', en: 'Far fewer missile hits. Weak against charges and in melee.' },
    for: d => d.mount !== 'gun' && d.mount !== 'ele', secs: 2, sp: 1.4, atk: -6, def: -8, chgIn: 1.3 },
  wedge:  { icon: 'f_wedge', key: 'B', name: { id: 'Baji', en: 'Wedge' }, desc: { id: 'Terjangan +25% dan menembus lebih dalam. Pertahanan −6 dan rentan dari samping.', en: 'Charge +25% and deeper penetration. Defence −6 and open flanks.' },
    for: d => d.mount === 'horse', secs: 2.5, chg: 1.25, def: -6 },
  square: { icon: 'f_square', key: 'K', name: { id: 'Kotak berongga', en: 'Hollow square' }, desc: { id: 'Tidak punya samping maupun belakang dan menahan kavaleri dari semua arah. Tidak bisa bergerak dan sasaran empuk panah.', en: 'No flank or rear, and it stops cavalry from every side. Cannot move, and an easy target for missiles.' },
    for: d => d.mount === 'foot' && (d.cls === 'spear' || d.cls === 'sword'), secs: 4, still: true, around: true, atk: -6, brace: 1.2, arrows: 1.3 },
};
// switches that can be on together with any formation
export const MODES = {
  skirmish: { icon: 'm_skirmish', key: 'J', name: { id: 'Jaga jarak', en: 'Skirmish' }, desc: { id: 'Mundur sendiri saat musuh mendekat, lalu menembak lagi.', en: 'Falls back on its own when the enemy comes close, then shoots again.' }, for: d => !!d.range && d.mount !== 'gun' },
  guard:    { icon: 'm_guard', key: 'G', name: { id: 'Jaga posisi', en: 'Guard' }, desc: { id: 'Bertahan di tempat dan tidak mengejar musuh yang kabur.', en: 'Holds its place and does not chase routing enemies.' }, for: () => true },
};

// ---------- army doctrines ----------
// needs: conditions judged from where the units really stand (battle/formations.js); bonus: per group of units, reached in full
// when every condition holds. Groups: all, wings, centre, foot, mounted, shoot. Keys: atk, def, chg, mor added; reload multiplies.
export const DOCTRINES = {
  supit: { cultures: ['nusantara'], name: { id: 'Supit Urang', en: 'Supit Urang (Crab Claws)' }, desc: { id: 'Dua sayap menjepit ke depan sementara inti menahan.', en: 'Two wings reach forward like claws while the centre holds.' },
    needs: ['wings', 'wingsAhead', 'centre'], bonus: { wings: { atk: 7, chg: 8, mor: 4 }, centre: { def: 7, mor: 5 } } },
  garuda: { cultures: ['nusantara'], name: { id: 'Garuda Nglayang', en: 'Garuda Nglayang (Soaring Garuda)' }, desc: { id: 'Inti kuat dengan panglima di tengah dan sayap yang terbentang lebar.', en: 'A strong centre around the commander, with wings spread wide.' },
    needs: ['wingsWide', 'centreStrong', 'general'], bonus: { centre: { atk: 5, def: 5, mor: 6 }, wings: { def: 5, mor: 4 } } },
  tulughma: { cultures: ['stepa', 'persia'], name: { id: 'Tulughma', en: 'Tulughma' }, desc: { id: 'Sayap berkuda memutar ke belakang barisan lawan.', en: 'Mounted wings ride around to the enemy rear.' },
    needs: ['riders', 'wingsWide', 'ridersBehind'], bonus: { mounted: { atk: 6, chg: 8, mor: 5 }, shoot: { reload: 0.88 } } },
  busur: { cultures: ['tiongkok', 'korea'], name: { id: 'Tembok Perisai & Busur Silang', en: 'Shield Wall & Crossbows' }, desc: { id: 'Penembak berlindung tepat di belakang barisan perisai dan tombak.', en: 'Shooters stand close behind a line of shields and spears.' },
    needs: ['shooters', 'screened', 'closed'], bonus: { foot: { def: 5, mor: 4 }, shoot: { reload: 0.86, mor: 4 } } },
  samurai: { cultures: ['jepang'], name: { id: 'Serbuan Samurai & Yari', en: 'Samurai & Yari Assault' }, desc: { id: 'Seluruh infanteri menyerbu serentak di belakang tombak yari.', en: 'All the infantry storms forward together behind the yari.' },
    needs: ['spears', 'together', 'assault'], bonus: { foot: { atk: 6, chg: 12, mor: 6 } } },
};
export const DOCTRINE_NEEDS = {
  wings: { id: 'Ada unit di kedua sayap', en: 'Units on both wings' },
  wingsAhead: { id: 'Kedua sayap lebih maju daripada inti', en: 'Both wings ahead of the centre' },
  centre: { id: 'Inti berisi sedikitnya dua unit infanteri', en: 'At least two infantry units in the centre' },
  wingsWide: { id: 'Sayap terbentang lebar', en: 'Wings spread wide' },
  centreStrong: { id: 'Sepertiga kekuatan ada di inti', en: 'A third of the strength in the centre' },
  general: { id: 'Panglima berada di inti', en: 'The commander stands in the centre' },
  riders: { id: 'Sedikitnya tiga unit berkuda', en: 'At least three mounted units' },
  ridersBehind: { id: 'Dua unit berkuda melewati garis lawan', en: 'Two mounted units past the enemy line' },
  shooters: { id: 'Sedikitnya dua unit penembak', en: 'At least two missile units' },
  screened: { id: 'Penembak berlindung di belakang infanteri', en: 'Shooters sheltered behind infantry' },
  closed: { id: 'Barisan depan rapat', en: 'A closed front line' },
  spears: { id: 'Sedikitnya satu unit yari', en: 'At least one yari unit' },
  together: { id: 'Infanteri bergerak rapat', en: 'The infantry keeps together' },
  assault: { id: 'Separuh infanteri menyerang serentak', en: 'Half of the infantry attacks at once' },
};
export const doctrinesOf = culture => Object.keys(DOCTRINES).filter(k => DOCTRINES[k].cultures.includes(culture));

// ---------- morale ----------
export const MORALE = { waver: 12, breakSecs: 8, crash: -22, shatter: -48, rollSecs: 2.2, rallyLoss: 10, maxRouts: 2 };
// What moves morale. Shown in the tooltip, in this order of source text.
export const MORALE_WHY = {
  base: { id: 'Semangat dasar', en: 'Base morale' }, stars: { id: 'Pengalaman panglima', en: 'Commander experience' }, aura: { id: 'Panglima di dekatnya', en: 'Commander nearby' }, noGen: { id: 'Panglima gugur', en: 'Commander fallen' },
  height: { id: 'Posisi lebih tinggi', en: 'Higher ground' }, town: { id: 'Membela kota', en: 'Defending the city' }, coast: { id: 'Bertempur di pesisir', en: 'Fighting on the coast' }, wild: { id: 'Mengenal hutan & bukit', en: 'At home in forest & hills' },
  secure: { id: 'Sayap dijaga kawan', en: 'Flanks covered by friends' }, winning: { id: 'Memenangkan pertarungan', en: 'Winning the melee' }, losing: { id: 'Kalah dalam pertarungan', en: 'Losing the melee' }, chase: { id: 'Musuh di dekatnya kabur', en: 'Enemies nearby are routing' },
  losses: { id: 'Korban', en: 'Losses' }, recent: { id: 'Korban mendadak', en: 'Sudden losses' }, shock: { id: 'Guncangan', en: 'Shock' }, tired: { id: 'Kelelahan', en: 'Fatigue' }, flank: { id: 'Diserang dari samping', en: 'Attacked in the flank' }, rear: { id: 'Diserang dari belakang', en: 'Attacked in the rear' },
  gateLost: { id: 'Gerbang jatuh', en: 'Gate lost' }, centreLost: { id: 'Pusat kota jatuh', en: 'City centre lost' }, fire: { id: 'Terbakar atau dikepung api', en: 'Burning or ringed by fire' },
  rout: { id: 'Kawan di dekatnya kabur', en: 'Friends nearby are routing' }, army: { id: 'Pasukan besar hancur', en: 'The army is falling apart' }, doctrine: { id: 'Taktik pasukan', en: 'Army doctrine' },
};

// ---------- gore ----------
// Pilihan pemain. Hanya mengubah tampilan, tidak pernah hasil pertempuran.
export const GORE_LEVELS = { off: { id: 'Tanpa darah', en: 'Off' }, sedang: { id: 'Sedang', en: 'Medium' }, penuh: { id: 'Penuh', en: 'Full' } };
