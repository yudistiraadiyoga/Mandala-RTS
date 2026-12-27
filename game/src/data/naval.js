// Kapal, angin, dan angka pertempuran laut. Aturannya ada di battle/naval.js, keputusannya di docs/adr/004-pertempuran-laut.md.
// Jarak dalam meter, waktu dalam detik. Satu unit menumpang satu kapal.

// rig: 'layar' bergantung pada angin; 'dayung' tidak, tetapi pendayungnya lelah.
// len, beam: ukuran lambung; high: tinggi geladak di atas air (yang lebih tinggi menang saat naik kapal dan terlindung dari panah)
// hull: daya tahan; stout: tebal papan, mengurangi pukulan tubruk dan peluru; spd: laju dengan angin dari samping atau laju dayung
// turn: radian per detik; up: sisa laju saat melawan angin; guns: meriam kecil di tiap sisi (layar) atau di haluan (dayung); ram: tenaga tubruk
export const SHIPS = {
  jong: { rig: 'layar', len: 46, beam: 13, high: 4.6, hull: 1750, stout: 1.6, spd: 6.2, turn: 0.13, up: 0.55, guns: 4, ram: 0.35, name: { id: 'Jong', en: 'Jong' }, desc: { id: 'Kapal layar raksasa Nusantara, berlapis beberapa papan. Sulit ditembus meriam, lambat berbelok.', en: 'The giant sailing ship of Nusantara, sheathed in several layers of planks. Hard for cannon to pierce, slow to turn.' } },
  jung: { rig: 'layar', len: 36, beam: 10.5, high: 3.8, hull: 1350, stout: 1.3, spd: 6.8, turn: 0.17, up: 0.6, guns: 4, ram: 0.35, name: { id: 'Jung', en: 'Junk' }, desc: { id: 'Lambung bersekat dan layar berbilah. Tahan bocor dan mudah diatur melawan angin.', en: 'A hull with bulkheads and battened sails. It survives leaks and handles well against the wind.' } },
  maengseon: { rig: 'layar', len: 28, beam: 9, high: 3.4, hull: 1200, stout: 1.4, spd: 6.4, turn: 0.2, up: 0.65, guns: 4, ram: 0.4, name: { id: 'Maengseon', en: 'Maengseon' }, desc: { id: 'Kapal Joseon berdasar rata, dipakai untuk perang dan mengangkut beras pajak. Kokoh, tetapi berat.', en: 'A flat-bottomed Joseon ship used for war and for carrying tax grain. Sturdy, but heavy.' } },
  kenminsen: { rig: 'layar', len: 30, beam: 9, high: 3.2, hull: 1050, stout: 1.1, spd: 6.6, turn: 0.17, up: 0.5, guns: 2, ram: 0.3, name: { id: 'Kapal Dagang Kenmin', en: 'Kenmin Trade Ship' }, desc: { id: 'Kapal saudagar besar yang disewa untuk misi dagang ke Ming. Geladaknya lapang untuk pemanah.', en: 'A large merchant ship hired for trade missions to Ming. Its deck has room for archers.' } },
  dau: { rig: 'layar', len: 26, beam: 7.5, high: 2.8, hull: 1150, stout: 1.15, spd: 8, turn: 0.23, up: 0.7, guns: 3, ram: 0.3, name: { id: 'Dau', en: 'Dhow' }, desc: { id: 'Papan yang dijahit dan layar miring. Cepat dan pandai mendekati arah angin, tetapi ringkih.', en: 'Sewn planks and slanting sails. Fast and good close to the wind, but frail.' } },
  nau: { rig: 'layar', len: 36, beam: 11, high: 5, hull: 1600, stout: 1.45, spd: 6.6, turn: 0.15, up: 0.5, guns: 4, ram: 0.35, name: { id: 'Nau', en: 'Nau' }, desc: { id: 'Kapal besar Portugis dengan benteng di haluan dan buritan serta meriam di sepanjang lambung.', en: 'The great Portuguese ship with castles fore and aft and cannon along the hull.' } },
  karavel: { rig: 'layar', len: 23, beam: 7, high: 2.9, hull: 900, stout: 1.15, spd: 8.2, turn: 0.26, up: 0.75, guns: 2, ram: 0.3, name: { id: 'Karavel', en: 'Caravel' }, desc: { id: 'Kapal ramping berlayar segitiga. Paling lincah di antara kapal layar.', en: 'A slim ship with triangular sails. The nimblest of the sailing ships.' } },
  lancaran: { rig: 'dayung', len: 30, beam: 5.5, high: 1.9, hull: 620, stout: 0.85, spd: 6.9, turn: 0.36, up: 1, guns: 2, ram: 1, name: { id: 'Lancaran', en: 'Lancaran' }, desc: { id: 'Kapal dayung cepat Nusantara dengan geladak tempur di atas pendayung.', en: 'The fast oared ship of Nusantara, with a fighting deck above the rowers.' } },
  perahu: { rig: 'dayung', len: 32, beam: 3.6, high: 1.3, hull: 560, stout: 0.85, spd: 7.8, turn: 0.34, up: 1, guns: 1, ram: 0.8, name: { id: 'Perahu Perang', en: 'War Boat' }, desc: { id: 'Perahu panjang dari satu batang pohon, didayung puluhan orang. Cepat dan rapuh.', en: 'A long boat hewn from one trunk and paddled by dozens of men. Quick and fragile.' } },
  duolu: { rig: 'dayung', len: 25, beam: 5.5, high: 2, hull: 640, stout: 0.95, spd: 6.7, turn: 0.38, up: 1, guns: 2, ram: 1, name: { id: 'Kapal Banyak Dayung', en: 'Many-oared Ship' }, desc: { id: 'Kapal pengejar perompak milik Ming, digerakkan banyak dayung.', en: 'The Ming pirate chaser, driven by many oars.' } },
  geomseon: { rig: 'dayung', len: 22, beam: 5, high: 2, hull: 620, stout: 1, spd: 6.6, turn: 0.4, up: 1, guns: 2, ram: 1.05, spikes: 1, name: { id: 'Geomseon', en: 'Geomseon' }, desc: { id: 'Kapal pedang Korea: bilah di sepanjang tepi menyulitkan musuh melompat naik.', en: 'The Korean sword ship: blades along its edge make it hard to leap aboard.' } },
  hayabune: { rig: 'dayung', len: 20, beam: 4.4, high: 1.8, hull: 500, stout: 0.85, spd: 7.3, turn: 0.42, up: 1, guns: 1, ram: 0.85, name: { id: 'Hayabune', en: 'Hayabune' }, desc: { id: 'Kapal cepat perompak dan klan pesisir Jepang, dibuat untuk naik ke kapal lawan.', en: 'The fast boat of Japanese pirates and coastal clans, made for boarding.' } },
  parau: { rig: 'dayung', len: 24, beam: 4.4, high: 1.6, hull: 620, stout: 0.8, spd: 7.6, turn: 0.4, up: 1, guns: 2, ram: 0.85, name: { id: 'Parau Malabar', en: 'Malabar Parau' }, desc: { id: 'Kapal dayung ramping dari pantai Malabar, menyerang berkelompok.', en: 'A slender oared boat of the Malabar coast that attacks in packs.' } },
  terrada: { rig: 'dayung', len: 23, beam: 5, high: 1.8, hull: 700, stout: 0.95, spd: 7, turn: 0.38, up: 1, guns: 2, ram: 0.85, name: { id: 'Terrada', en: 'Terrada' }, desc: { id: 'Kapal dayung Teluk Persia yang mengawal Hormuz.', en: 'The oared boat of the Persian Gulf that guards Hormuz.' } },
};
// Kapal layar dan kapal dayung tiap budaya. Bangsa stepa menyewa kapal pelaut Teluk Persia.
export const FLEETS = {
  nusantara: ['jong', 'lancaran'], tenggara: ['jung', 'perahu'], tiongkok: ['jung', 'duolu'], korea: ['maengseon', 'geomseon'], jepang: ['kenminsen', 'hayabune'],
  india: ['dau', 'parau'], persia: ['dau', 'terrada'], stepa: ['dau', 'terrada'], portugal: ['nau', 'karavel'],
};
// Kapal menurut mutu pasukannya (tingkat 1 sampai 3): milisi mendapat kapal kecil sewaan, pasukan elite kapal pilihan. Pengali lambung, laju, meriam, dan tempat bagi pemanah di tepi geladak.
export const GRADE = { hull: [0, 0.7, 1, 1.25], spd: [0, 0.94, 1, 1.03], guns: [0, 0.5, 1, 1.25], room: [0, 0.7, 1, 1.15] };
// Kelas pasukan yang naik kapal dayung; sisanya, juga panglima, naik kapal layar.
export const ROWERS = ['spear', 'sword'];
// Pasukan yang bertempur buruk di geladak: kuda dan gajah ditambatkan, awak meriam sibuk dengan meriamnya. Nilai: bagian orang yang ikut berkelahi.
export const ABOARD = { cav: 0.7, hcav: 0.7, harcher: 0.8, ele: 0, art: 0.5, rocket: 0.5 };

export const WIND = {
  with: 1.5, beam: 1.15, // pengali laju: didorong dari belakang, dan dari samping; melawan angin memakai `up` tiap kapal
  gust: 0.25, veer: 0.22, // naik turunnya kekuatan dan arah angin selama laga
  // Arah tujuan angin di peta (x ke timur, y ke selatan). Di sekitar khatulistiwa: musim Timur ke barat, musim Barat ke timur.
  shift: { timur: Math.PI, barat: 0 },
  // Laut Arab, Teluk Benggala, dan Laut Tiongkok: angin barat daya pada April-September, timur laut pada Oktober-Maret.
  north: { lat: 7, timur: -Math.PI / 4, barat: Math.PI * 3 / 4 },
  drift: 0.35, // kapal tanpa kendali hanyut
};
export const OARS = { sprint: 1.4, tire: 0.0125, cruise: 0.0016, rest: 0.006, weak: 0.55 }; // weak: laju saat pendayung habis tenaga
export const SEAMAN = { base: 2, hull: 0.05, spd: 0.03, mor: 3, most: 5 }; // tiap jangkauan pelayaran di atas `base`

export const GUNS = {
  range: 210, near: 0.72, far: 0.2, reload: 14, dmg: 10, kills: 0.6, heavy: 1.3, // near, far: peluang kena dari dekat dan dari jarak terjauh; heavy: teknologi Meriam
  shots: 8, // salvo sampai mesiu habis
  arc: 0.75, bow: 0.55, // setengah sudut tembak sisi lambung dan haluan
  sail: 0.012, // layar yang robek tiap peluru yang kena
  rain: 0.7, // bagian meriam yang tetap menyala saat hujan
};
export const BOWS = {
  scale: 0.52, share: 0.6, // meter laut per satuan jarak tembak pasukan di darat; bagian orang yang mendapat tempat di tepi geladak
  cover: 0.09, hit: 1, wind: 0.18, // wind: panah yang terbang searah angin lebih sering kena, yang melawan angin lebih jarang; perlindungan tiap meter tinggi geladak lawan
  fire: { kills: 0.35, set: 0.0042, rain: 0.2 }, // panah api: korban berkurang, geladak terbakar
  gun: 0.35, // roket dan senapan juga menyalakan sedikit api
};
export const FIRE = { burn: 15, sail: 0.02, spread: 0.012, douse: 0.034, men: 60, kill: 0.12, big: 0.35 };
export const RAM = { speed: 3.5, dmg: 3.7, head: 0.35, self: 0.16, sail: 0.4, rest: 14, back: 7, shock: 9, men: 0.05 };
export const BOARD = { gap: 3, front: 30, pace: 1.35, high: 7, spikes: 9, cut: 6, again: 8, most: 3, yield: 0.12, shock: 0.6 };
export const NERVE = { loss: 46, hull: 38, fire: 9, fleet: 30, flag: 12, outnumbered: 8, near: 170, held: 8, breakAt: 12, secs: 5, aura: 6 };
export const RESCUE = { sunk: 0.35, taken: 0.25, fled: 0.8, prize: 130, lost: 0.9, regained: 0.6, leader: 0.45 }; // orang yang selamat dari kapal karam, direbut, dan lari; emas per kapal rampasan; sisa armada kalah yang utuh; awak kapal yang sempat direbut di pihak pemenang; peluang panglima gugur bersama kapalnya
export const SEA = { w: 1500, h: 1100, limit: 840, step: 0.1, start: 330, gap: 58, row: 66 };
// Perkiraan kekuatan armada untuk AI dan layar sebelum laga: bobot emas 1000 per kapal utuh.
// heavy: teknologi Meriam; crew: nilai kapal kosong dan tambahannya bila awaknya penuh; skill, star: tiap jangkauan pelayaran dan bintang panglima; flag: kapal panglima
export const FLEET_WORTH = { ship: 0.15, guns: 15, men: 0.55, heavy: 1.3, crew: [0.4, 0.6], skill: 0.06, star: 0.05, flag: 400 };
// Di peta kampanye. zoc: jari-jari jagaan armada; blockade: jarak armada musuh yang menutup pelabuhan; join: armada kawan yang ikut bertempur
export const FLEET = {
  zoc: 18, blockade: 22, join: 24, retreat: 40, attrition: 0.015,
  hire: [30, 18], // emas per giliran untuk tiap kapal layar dan kapal dayung selama pasukannya di laut
  storm: { chance: 0.16, loss: [0.03, 0.12], skill: 0.14, seas: [{ lon: [40, 95], lat: [4, 40], season: 'timur' }, { lon: [105, 160], lat: [14, 60], season: 'timur' }] }, // badai; skill: tiap jangkauan pelayaran mengurangi kerugian; laut lain berbadai pada Musim Barat
  ai: { foe: 28, home: 30, blockade: 0.8, busy: 0.6, skill: 2, tired: 0.72 }, // nilai menyerang armada musuh, tambahannya bila armada itu menutup pelabuhan sendiri; peluang pasukan pelaut (jangkauan >= skill) memblokade, bagian peluang itu bila ada kota yang bisa dituju lewat darat (busy), dan sisa kekuatan yang membuatnya pulang
};
export const STANCES = {
  tembak: { icon: 'fire', key: 'Z', name: { id: 'Tembak', en: 'Shoot' }, desc: { id: 'Jaga jarak dan hujani lawan dengan panah atau meriam.', en: 'Keep the distance and pour arrows or cannon fire on the enemy.' } },
  tubruk: { icon: 'g_ram', key: 'X', name: { id: 'Tubruk', en: 'Ram' }, desc: { id: 'Hantam lambung lawan dari samping dengan laju penuh, lalu mundur.', en: 'Strike the side of the enemy hull at full speed, then back away.' } },
  naik: { icon: 'army', key: 'C', name: { id: 'Naik kapal', en: 'Board' }, desc: { id: 'Merapat, mengait lawan, dan bertempur di atas geladak.', en: 'Come alongside, grapple the enemy, and fight on deck.' } },
};
