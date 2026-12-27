// Items of a deal and the numbers behind Deal Value and Reliability. core/diplomacy.js does the sums.
// both: signed by both sides; promise: holds for a time, so the word of the other side counts; max: most of these in one deal.
export const ITEMS = {
  peace: { both: true, promise: true, icon: 'halt', name: { id: 'Perdamaian', en: 'Peace' }, desc: { id: 'Perang berakhir. Gencatan senjata 10 giliran.', en: 'The war ends. Truce for 10 turns.' } },
  trade: { both: true, icon: 'pasar', name: { id: 'Perjanjian dagang', en: 'Trade agreement' }, desc: { id: 'Kedua pihak mendapat emas dan berbagi sumber daya.', en: 'Both sides earn gold and share resources.' } },
  nap: { both: true, promise: true, icon: 'm_guard', name: { id: 'Pakta non-agresi', en: 'Non-aggression pact' }, desc: { id: 'Tidak saling menyerang selama 20 giliran. Melanggarnya menjatuhkan Keandalan.', en: 'Neither attacks the other for 20 turns. Breaking it ruins Reliability.' } },
  access: { promise: true, icon: 'move', name: { id: 'Akses militer', en: 'Military access' }, desc: { id: 'Pasukan boleh melewati wilayah pemberi.', en: 'Armies may cross the land of the giver.' } },
  defall: { both: true, promise: true, icon: 'tembok', name: { id: 'Aliansi pertahanan', en: 'Defensive alliance' }, desc: { id: 'Saling membela jika diserang. Tidak wajib ikut perang yang dimulai sekutu.', en: 'Each defends the other when attacked. No duty to join a war the ally starts.' } },
  alliance: { both: true, promise: true, icon: 'army', name: { id: 'Aliansi militer', en: 'Military alliance' }, desc: { id: 'Berperang bersama, saat diserang maupun menyerang.', en: 'War side by side, in defence and in attack.' } },
  marriage: { both: true, promise: true, icon: 'marriage', name: { id: 'Pernikahan politik', en: 'Political marriage' }, desc: { id: 'Dua dinasti berbesan selama 60 giliran: hubungan +18. Memerangi besan menjatuhkan Keandalan dan Wibawa. Saat takhta salah satunya berganti, besannya mendapat klaim takhta.', en: 'Two dynasties are joined for 60 turns: relations +18. Making war on in-laws ruins Reliability and Prestige. When the throne of one changes hands, the other gains a claim to it.' } },
  vassal: { promise: true, icon: 'kingdom', name: { id: 'Tunduk sebagai vassal', en: 'Submit as vassal' }, desc: { id: 'Pemberi membayar upeti 25% dan ikut perang tuannya.', en: 'The giver pays 25% tribute and joins the wars of the overlord.' } },
  tribute: { icon: 'wibawa', name: { id: 'Misi upeti ke Ming', en: 'Tribute mission to Ming' }, desc: { id: 'Dagang dengan Ming dan hubungan baik, tetapi Wibawa pengirim turun 8.', en: 'Trade with Ming and good relations, but the sender loses 8 Prestige.' } },
  gold: { amount: 100, icon: 'gold', name: { id: 'Emas', en: 'Gold' }, desc: { id: 'Dibayar sekarang.', en: 'Paid now.' } },
  goldTurn: { amount: 25, promise: true, icon: 'gold', name: { id: 'Emas per giliran', en: 'Gold per turn' }, desc: { id: 'Dibayar 10 giliran. Jumlah semua janji paling banyak 25% pendapatan. Berhenti membayar menurunkan Keandalan.', en: 'Paid for 10 turns. All promises together may reach 25% of income. Failing to pay lowers Reliability.' } },
  prov: { icon: 'pemerintahan', max: 3, name: { id: 'Provinsi', en: 'Province' }, desc: { id: 'Kota berpindah tangan tanpa perang.', en: 'The city changes hands without war.' } },
  res: { promise: true, icon: 'bengkel', max: 3, name: { id: 'Sumber daya', en: 'Resource' }, desc: { id: 'Akses sumber daya selama 10 giliran.', en: 'Access to a resource for 10 turns.' } },
};
export const QUICK = ['peace', 'trade', 'nap', 'marriage', 'access', 'defall', 'alliance', 'vassal']; // columns of Quick Deal
export const DEAL = {
  turns: 10, truce: 10, nap: 20, wait: 10, promise: 0.25, goodwill: 3, // promise: share of its gross income a realm can promise per turn; goodwill: value that pacts and friendship can add against gold, land or resources a neighbour asks for
  // wait: turns before the same two realms sign again after one of them cancelled
  goldUnit: 34, goldGross: 55, // gold behind one point of value: goldUnit + gross income of the judge / goldGross
  later: 0.85, // worth of gold paid later
  provTurns: 14, provLevel: 5, provCapital: 60, provSell: 1.6, provCulture: 8, provBorder: 8, // a province: so many turns of its income, plus size, culture, border; sellers ask more
  resource: 6, strategic: 14, resourceGive: 0.5,
  far: { vassal: -50, ally: -14 }, // the two realms share no border or sea lane
  submit: { from: 2.5, per: 14, min: -60, max: 40, pride: -30, small: 15, great: -40, each: -7, wibawa: 0.3 }, // strength needed; each: for every vassal the overlord already has; wibawa: per point of his Prestige above 50
};
// Political marriage. turns: how long the bond lasts; most: marriages one court can hold at once; wibawa, betray: Prestige at the wedding and lost by making war on in-laws;
// value: how a court judges the match (kin: its reserve, faith: another religion, far: no shared border or sea lane, weak: a much weaker realm).
// claim: when the throne of an in-law passes on, a claim holds for `turns` turns: it adds `value` when asking for submission, `order` in captured provinces for `orderTurns`, and makes the AI `war` times as eager.
export const MARRY = {
  turns: 60, most: 3, relation: 18, wibawa: 2, betray: -8, value: { rel: 0.5, kin: -8, faith: -14, far: -8, weak: -12, wibawa: 0.3 },
  reign: 0.035, // peluang per giliran penguasa wafat di kerajaan tanpa daftar penguasa (rata-rata 14 tahun)
  claim: { turns: 12, value: 35, order: 3, orderTurns: 10, war: 1.6 }, ai: { chance: 0.06, relation: 12, ratio: 0.5 }, // ai: chance per turn to look for a match, the least relation, and how much more superiority it wants before attacking in-laws
};
// Reliability runs from 0 to 100. Breaking a promise costs at once, keeping it heals slowly.
export const TRUST = {
  start: 70, calm: 80, heal: 0.5, need: 60, weight: 0.4, // drifts to calm by heal per turn; every point under need counts weight in a deal
  war: { alliance: -40, marriage: -30, nap: -30, vassal: -25, truce: -25, debt: -25, access: -20 }, refuse: -15, cancel: -4, default: -25, fulfilled: 4,
  names: [[25, { id: 'Tak bisa dipercaya', en: 'Untrustworthy' }], [50, { id: 'Diragukan', en: 'Doubtful' }], [75, { id: 'Cukup dipercaya', en: 'Fairly trusted' }], [101, { id: 'Terpercaya', en: 'Trusted' }]],
};
// How each personality deals: chance per turn to look for a war, a pact, trade, or to drop a pact; how much stronger it wants to be;
// the friendliest neighbour it would still attack; and from which share of its own power it fears a neighbour.
// A long peace makes courts restless: after `calm` turns the wish for war doubles, up to `most` times, and good relations hold back less.
// It also asks for less superiority: `ratio` less per turn after `calm`, down to `ratioMin`, so equal giants do not stare at each other for ever.
export const AI_PEACE = { calm: 12, most: 4, relation: 1.2, relationMax: 45, ratio: 0.02, ratioMin: 0.9, stale: 20, part: 0.03, uneasy: 0.3, submit: { turns: 4, ratio: 1.6, chance: 0.6, last: 2, fallen: 3, crush: 6, floor: -90, oath: 50 } }; // submit: from which turn of a war, and against how much more power, a realm offers to become a vassal; at once, and on worse terms down to `floor`, with `last` provinces left or within `fallen` turns of losing its capital, and after `turns` against `crush` times its power; oath: gratitude for being spared, which fades by 1 per turn and keeps the new vassal loyal; stale, part: after so many quiet turns an alliance without a common foe or fear may be ended
// How often a court reaches beyond its Mandala: the chance per turn that its armies go for cities in the outer ring, and that it starts a war against a realm whose capital lies there.
// land: how much a poor land of another people puts an army off (a power of its income).
export const AI_REACH = { army: 0.2, war: 0.15, land: 5 };
// A coalition strikes the realm everybody fears when its members together have this share of his power.
// Only a realm that holds `provs` provinces, and not again within `rest` turns of the last coalition.
export const COALITION = { chance: 0.25, share: 1.0, provs: 30, rest: 24 };
export const AI_DIPLO = {
  ekspansionis: { war: 0.1, ratio: 1.3, relation: 10, pact: 0.02, fear: 1.3, trade: 0.1, drop: 0.05 },
  oportunis: { war: 0.06, ratio: 1.7, relation: -10, pact: 0.03, fear: 0.9, trade: 0.1, drop: 0.08 },
  pedagang: { war: 0.03, ratio: 1.7, relation: -10, pact: 0.07, fear: 0.7, trade: 0.25, drop: 0 },
  bertahan: { war: 0.025, ratio: 1.7, relation: -10, pact: 0.07, fear: 0.8, trade: 0.1, drop: 0 },
};
