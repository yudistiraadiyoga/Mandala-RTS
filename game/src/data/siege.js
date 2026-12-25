// Numbers of sieges: the campaign phase (core/siege.js), the forts of each culture and the fight for the walls (battle/siege.js).

// ---------- campaign ----------
// food: turns a city can hold out; an open harbour halves what it eats. The escalation meter runs from 0 to 3.
export const SIEGE = {
  food: 3, foodFarm: 1, foodLevel: 0.4, portShare: 0.5, surrender: -3,
  rate: 0.75, rateWall: -0.12, rateGun: 0.15, rateGunMax: 0.6, // escalation per turn: base, per wall level, per piece of artillery
  ration: { garrison: 0.04, army: 0.03 }, starve: { garrison: 0.15, army: 0.12 }, // share of men lost per turn from stage 1, and once the granary is empty
  work: 2, workMen: 250, workGun: 1, // building points per turn: base, one per so many men, one per piece of artillery
  income: -0.5,
};
export const STAGES = [
  { name: { id: 'Baru dikepung', en: 'Newly besieged' }, desc: { id: 'Kota masih utuh.', en: 'The city is still intact.' } },
  { name: { id: 'Kelaparan', en: 'Hunger' }, desc: { id: 'Garnisun berkurang tiap giliran.', en: 'The garrison shrinks every turn.' } },
  { name: { id: 'Tembok retak', en: 'Cracked walls' }, desc: { id: 'Sebagian tembok sudah runtuh saat penyerbuan dimulai.', en: 'Part of the wall is already down when the assault begins.' } },
  { name: { id: 'Kota terbakar', en: 'City in flames' }, desc: { id: 'Menara rusak dan kebakaran sudah terjadi saat penyerbuan dimulai.', en: 'Towers are damaged and fires already burn when the assault begins.' } },
];
export const GEAR = {
  ladder: { cost: 4, max: 3, icon: 'g_ladder', name: { id: 'Tangga', en: 'Ladders' }, desc: { id: 'Satu unit infanteri bisa memanjat tembok di mana saja, tanpa pelindung.', en: 'One infantry unit can climb the wall anywhere, without cover.' } },
  ram: { cost: 8, max: 2, icon: 'g_ram', name: { id: 'Pendobrak', en: 'Battering ram' }, desc: { id: 'Menghancurkan gerbang dengan cepat. Atapnya menahan panah dan minyak panas.', en: 'Breaks a gate quickly. Its roof stops arrows and hot oil.' } },
  tower: { cost: 14, max: 2, icon: 'g_tower', name: { id: 'Menara kepung', en: 'Siege tower' }, desc: { id: 'Melindungi satu unit dari panah, lalu menaikkannya ke tembok dengan cepat. Berjalan lambat.', en: 'Shields one unit from arrows and lifts it onto the wall quickly. Slow to move.' } },
  sap: { cost: 18, max: 2, icon: 'g_sap', name: { id: 'Terowongan', en: 'Sapping' }, desc: { id: 'Satu ruas tembok runtuh begitu pertempuran dimulai.', en: 'One stretch of wall collapses as the battle begins.' } },
};
export const GEAR_ORDER = ['ladder', 'ram', 'tower', 'sap'];

// Soldiers who live in a city: units for the city itself, per level of the government and of the walls, and the guard of the court in the capital.
export const GARRISON = { base: 1, gov: 1, wall: 2, capital: 3 };
// AI: strength against the defenders' (walls included) for a sudden assault, for one out of a siege, for investing at all; and the
// relief that makes besiegers leave.
export const AI_SIEGE = { storm: 1.6, press: 1.25, last: 1.4, invest: 0.8, flee: 1.35 };

// ---------- forts ----------
// wall / gate / tower: hit points at wall level 1; levels multiply by LEVEL_HP. burn: how readily the walls themselves catch fire.
// climb: seconds foot soldiers need to climb without ladders (0 = impossible). moat: width of the water ring. tiers: rings of wall
// at level 1, 2, 3. gates: false = open passages between wagons.
export const LEVEL_HP = [0, 1, 1.9, 3.2];
// What walls of level 1–3 add to the power of their defenders in estimates and automatic battles, fitted against 720 simulated assaults;
// worth: the share that counts for each kind of fort.
export const WALL_GAIN = [0, 0.15, 0.6, 1];
// How much of that an escalation stage and each piece of siege works take away (the first ladder and ram count, further ones do not).
export const WALL_LOSS = { stage: [0, 0, 0.4, 0.55], ladder: 0.17, ram: 0.2, tower: 0.12, sap: 0.2, least: 0.15 };
export const AUTO = { hungry: 0.85, rear: 1.12 }; // automatic battles: a starving garrison, besiegers caught between two fires
export const FORTS = {
  batu: { worth: 1, wall: 900, gate: 520, tower: 420, burn: 0, climb: 0, moat: 0, tiers: [1, 1, 1], gates: true, name: { id: 'Tembok batu dan menara', en: 'Stone walls and towers' }, desc: { id: 'Tembok tebal. Butuh meriam, pendobrak, tangga, atau terowongan.', en: 'Thick walls. Bring cannon, rams, ladders or sappers.' } },
  teras: { worth: 1.1, wall: 1100, gate: 420, tower: 340, burn: 0.3, climb: 15, moat: 0, tiers: [1, 2, 2], gates: true, name: { id: 'Kastel berteras', en: 'Terraced castle' }, desc: { id: 'Infanteri bisa memanjat lereng tanahnya tanpa tangga, tetapi lelah dan sebagian jatuh. Pembela mundur ke teras berikutnya.', en: 'Foot soldiers can climb the earthen slopes without ladders, but tire and some fall. Defenders fall back to the next terrace.' } },
  kayu: { worth: 0.95, wall: 480, gate: 340, tower: 260, burn: 1, climb: 0, moat: 34, tiers: [1, 1, 1], gates: true, name: { id: 'Kota bata dan kayu berparit', en: 'Moated brick and timber town' }, desc: { id: 'Parit air memaksa serangan lewat jembatan gerbang. Pagar kayu dan rumahnya mudah terbakar.', en: 'The moat forces attacks onto the gate bridges. Its palisades and houses burn easily.' } },
  ordu: { worth: 0.2, wall: 260, gate: 0, tower: 0, burn: 0.8, climb: 9, moat: 0, tiers: [1, 1, 1], gates: false, name: { id: 'Lingkar gerobak ordu', en: 'Ordu wagon ring' }, desc: { id: 'Hampir tanpa tembok. Pembelanya mengandalkan serangan keluar.', en: 'Hardly a wall at all. Its defenders rely on riding out.' } },
};
export const FORT_OF = { tiongkok: 'batu', korea: 'batu', india: 'batu', persia: 'batu', jepang: 'teras', nusantara: 'kayu', tenggara: 'kayu', stepa: 'ordu', portugal: 'batu' };
export const fortOf = culture => FORTS[FORT_OF[culture] || 'batu'];

// ---------- assault ----------
export const ASSAULT = {
  hack: 0.55,       // damage per second of one man in the front rank against a gate or a wooden wall
  hackStone: 0.12,  // the same against stone
  ram: 34, ele: 9,  // damage per second of a ram, and of one elephant, against a gate
  shotWall: { art: 60, rocket: 2.2 }, // damage of one cannon or manjanik shot, one rocket
  ladderSecs: 13, towerSecs: 6, fall: 0.05, // climbing times and the share of men who fall when climbing without ladders
  gear: { ram: { spd: 0.62, cover: 0.45 }, tower: { spd: 0.45, cover: 0.4 }, ladder: { spd: 0.9, cover: 1 } }, // speed, and the share of missiles that still hit
  towerRange: 235, towerReload: 5, towerShots: 14, towerHit: 0.3, towerDmg: 15, towerAp: 0.2, towerLeth: 0.12,
  streets: [0, 2, 5, 8], // defence of the garrison against enemies inside, by wall level, until the centre falls; towers shoot more by level
  oilReach: 46, oilEvery: 11, oilMen: 12, oilDmg: 70, oilLeth: 0.4, oilShock: 9,
  takeGate: 6, takeTower: 6, takeCentre: 8, hold: 120, // seconds to take a point, and to hold the city centre for victory
  hungry: { fatigue: 0.2, mor: 8 }, oilEle: 0.25, // a starving garrison starts tired and low; oil runs off most of an elephant
  fireWall: 1 / 420, // share of a timber wall lost per second and burning cell
  fireEvery: 0.5, spread: 0.05, burnSecs: 34, rainSpread: 0.12, fireDmg: 14, fireMor: 10,
  lostGate: 5, lostCentre: 12, // morale the defenders lose
};
// What the battle leaves of a city: above this share of burnt houses a building loses a level.
export const BURNT_LOSS = 0.35;
