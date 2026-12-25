// English text for buildings, technologies, resources, terrain, cultures, faiths, realms and places.
export const BUILDINGS_EN = {
  pemerintahan: { name: 'Government', desc: 'Income +10% per level, order +1, garrison +1 unit, research +1. Unlocks higher levels of other buildings.' },
  barak: { name: 'Barracks', desc: 'Recruits melee infantry. Level 2: regulars, level 3: elites. Speeds up army replenishment.' },
  panahan: { name: 'Archery Range', desc: 'Recruits archers and crossbowmen.' },
  istal: { name: 'Stables & Pens', desc: 'Recruits cavalry and war elephants (needs the horse or elephant resource).' },
  bengkel: { name: 'Armoury', desc: 'Recruits gunpowder weapons and siege engines. Level 2 needs the Cannon technology.' },
  pasar: { name: 'Market', desc: 'Adds gold income.' },
  pelabuhan: { name: 'Port', desc: 'Sea trade income; level 2 and above add +1 sailing range.' },
  pertanian: { name: 'Fields & Farms', desc: 'Population growth and income.' },
  ibadah: { name: 'Place of Worship', desc: 'Order +2 per level. Speeds up cultural assimilation.' },
  tembok: { name: 'Walls', desc: 'City walls in battle and garrison +2 units per level.' },
  jalan: { name: 'Highway', desc: 'Armies and agents travel further on the roads of this province: road cost drops from 0.72 to 0.60, 0.50 and 0.42.' },
};
export const WALLS_EN = ['No walls', 'Wooden palisade', 'Stone walls', 'Fortress'];
export const TECHS_EN = {
  formasi: { name: 'Close Formation', desc: 'All units +5 morale.' },
  zirah: { name: 'Iron Armour', desc: 'Tier 2 and 3 units +8 armour.' },
  mesiu: { name: 'Gunpowder', desc: 'Unlocks musket and rocket units. Enters the Age of Gunpowder.' },
  meriam: { name: 'Cannon', desc: 'Unlocks Armoury level 2 and great cannon.' },
  irigasi: { name: 'Irrigation', desc: 'Growth +1 and farm income +25%.' },
  hukum: { name: 'Law Code', desc: 'Order +2 in every province.' },
  administrasi: { name: 'Mandala Administration', desc: 'The Mandala rings extend one step further.' },
  birokrasi: { name: 'Imperial Bureaucracy', desc: 'Corruption is halved.' },
  navigasi: { name: 'Monsoon Navigation', desc: 'Sailing range +1.' },
  galangan: { name: 'Junk Shipyards', desc: 'Port income +25%.' },
  jalurrempah: { name: 'Spice Route', desc: 'Trade agreement income +50%.' },
  armada: { name: 'Great Fleet', desc: 'Sailing no longer uses all remaining moves (1 is left).' },
};
export const TREES_EN = { militer: 'Military', pemerintahan: 'Government', maritim: 'Maritime' };
export const RES_EN = { kuda: 'Horses', gajah: 'Elephants', besi: 'Iron', sendawa: 'Saltpetre', jati: 'Teak', sutra: 'Silk', porselen: 'Porcelain', teh: 'Tea', rempah: 'Spices', lada: 'Pepper', kain: 'Cloth', emas: 'Gold', berlian: 'Diamonds' };
export const TERRAIN_EN = { sawah: 'Paddy fields', dataran: 'Plains', rawa: 'Swamp', bukit: 'Hills', hutan: 'Forest', gurun: 'Desert', stepa: 'Steppe', gunung: 'Mountains' };
export const CULTURES_EN = {
  nusantara: { name: 'Nusantara', gov: 'Keraton', region: 'Nusantara' },
  tenggara: { name: 'Mainland Southeast Asia', gov: 'Royal Palace', region: 'Mainland Southeast Asia' },
  tiongkok: { name: 'Chinese', gov: 'Yamen', region: 'East Asia' },
  korea: { name: 'Korean', gov: 'Gwana', region: 'East Asia' },
  jepang: { name: 'Japanese', gov: 'Yakata', region: 'East Asia' },
  india: { name: 'South Indian & Deccani', gov: 'Durbar', region: 'South Asia' },
  persia: { name: 'Persian–Turkic', gov: 'Divan', region: 'Central Asia' },
  stepa: { name: 'Steppe', gov: 'Ordu', region: 'Central Asia' },
  portugal: { name: 'Portuguese', gov: 'Feitoria', region: 'Europe' },
};
export const RELIGIONS_EN = {
  hindubuddha: { name: 'Hindu–Buddhist', temple: 'Candi' },
  islam: { name: 'Islam', temple: 'Mosque' },
  theravada: { name: 'Theravada Buddhism', temple: 'Wat' },
  mahayana: { name: 'Mahayana & Confucianism', temple: 'Temple & Academy' },
  shinto: { name: 'Shintō–Buddhist', temple: 'Jinja' },
  stepa: { name: 'Steppe faith', temple: 'Ovoo' },
  kristen: { name: 'Catholicism', temple: 'Church' },
};
export const DIFF_EN = { Mudah: 'Easy', Sedang: 'Medium', Sulit: 'Hard' };
export const FACTIONS_EN = {
  majapahit: {
    style: 'Maritime empire, network of vassals',
    trait: 'Great junk fleet; cetbang cannon without the gunpowder technology.',
    intro: 'The year is 1405. The Paregreg war tears Majapahit apart: Bhre Wirabhumi of Blambangan has risen against Wikramawardhana in Trowulan. Crush the rebellion, then reunite Nusantara.',
    goal: { text: 'Unite Nusantara: hold Sunda, Palembang, Pagaruyung, Pasai, Malacca, Negara Daha, Gowa-Luwu and Ternate.' },
  },
  malaka: {
    name: 'Malacca Sultanate', style: 'Trade and diplomacy',
    trait: 'Highest port duties (+50% port income); trade deals come easier.',
    intro: 'Parameswara has just founded Malacca on the busiest strait in Asia. Your realm is small, but every passing ship is gold. Master the spice route through trade and diplomacy.',
    goal: { text: 'Command the Strait of Malacca: hold Malacca, Pahang, Pasai, Palembang and Pattani, and have 4 trade agreements.' },
  },
  ayutthaya: {
    style: 'Land expansion along the river valleys',
    trait: 'War elephants; abundant rice harvests (+15% income from paddy provinces).',
    intro: 'Ayutthaya rules the fertile Chao Phraya valley. To the north lie Sukhothai and Lanna, to the east a weakening Angkor. Build up your war elephants and become master of mainland Southeast Asia.',
    goal: { text: 'Hold Lanna, Cambodia (Angkor), Luang Prabang, Vientiane and Pegu.' },
  },
  daiviet: {
    style: 'Hold firm, then expand south',
    trait: 'Firearms from the start; defensive bonus in forest and hills (+10 morale).',
    intro: 'The Hồ dynasty rules Đại Việt, but the Yongle Emperor of the Ming is looking for a pretext to invade. Hold Thăng Long against the northern giant, then press Champa in the south.',
    goal: { text: 'Survive the Ming and hold Champa (Vijaya), Panduranga and Guangxi.' },
  },
  ava: {
    style: 'Long war with its neighbours',
    trait: 'Quick recruitment: militia and regular units cost 20% less.',
    intro: 'The Forty Years\' War with Hanthawaddy in the south is not over. King Minkhaung of Ava must take the ports of Pegu and Martaban to open the road to the sea.',
    goal: { text: 'End the Forty Years\' War: hold Pegu, Martaban, Arakan and Lanna.' },
  },
  ming: {
    style: 'Bureaucratic giant',
    trait: 'The largest armies and firearms; high corruption (+10% in every ring).',
    intro: 'The Yongle Emperor has just seized the throne and turns his gaze to the whole world: Zheng He\'s treasure fleet is ready to sail, the Mongols still threaten the north, and Đại Việt refuses to bow.',
    goal: { text: 'Hold Karakorum, Kherlen and Thăng Long, and receive tribute from 4 vassals.' },
  },
  joseon: {
    style: 'Defence and technology',
    trait: 'The finest archers; research +25%.',
    intro: 'King Taejong strengthens the young Joseon dynasty. To the north are the Jurchen tribes, across the sea the Japanese pirates. Protect the peninsula, develop the hwacha and show that Joseon is more than a Ming vassal.',
    goal: { text: 'Hold Jianzhou, Haixi, Liaodong and Kyūshū.' },
  },
  ashikaga: {
    name: 'Ashikaga Shogunate', style: 'Keep Japan united',
    trait: 'Elite samurai (+5 morale for all units); risk of splintering into clans if order is low.',
    intro: 'Shōgun Ashikaga Yoshimochi rules from Kyōto, but the provincial daimyō grow ever stronger. Keep order so Japan does not fall into an age of war, then seek glory across the sea.',
    goal: { text: 'Keep Japan whole and hold Ryūkyū, Gyeongsang and Jeolla.' },
  },
  timuriyah: {
    name: 'Timurid Empire', style: 'Swift conquest',
    trait: 'Heavy cavalry and siegecraft; begins with a war of succession after Timur\'s death.',
    intro: 'Timur has died at Otrar on his way to invade China. His vast empire immediately totters as the princes fight for the throne. Restore order in Samarkand and continue the Amir\'s conquests.',
    goal: { text: 'Continue Timur\'s conquests: hold Delhi, Lahore, Kashgar and Gansu.' },
  },
  mongol: {
    name: 'Northern Yuan', style: 'Nomad raiders',
    trait: 'Light horse archers of the steppe; the fastest mounted armies in Asia.',
    intro: 'The Yuan dynasty has been driven from China, but the descendants of the Khans still rule the steppe. Unite the tribes, subdue the Oirats, then return to the Great Wall.',
    goal: { text: 'Restore the Yuan: hold Beiping, Ordos, Shanxi and the Oirat lands (Khovd, Dzungaria).' },
  },
  vijayanagara: {
    style: 'Rich and fortified',
    trait: 'The strongest fortress city, with the best walls from the start; diamond wealth.',
    intro: 'The city of Vijayanagara on the Tungabhadra is one of the richest in the world. To the north, the Bahmani Sultanate keeps attacking the Raichur Doab. Defend your realm and master all of South India.',
    goal: { text: 'Hold the whole Deccan: Gulbarga, Daulatabad, Telingana, Kondavidu and Kozhikode.' },
  },
  bahmani: {
    name: 'Bahmani Sultanate', style: 'Endless war in the Deccan',
    trait: 'Mercenary cavalry 25% cheaper; mercenaries need no horse resource.',
    intro: 'Sultan Firuz Shah rules the Bahmanis from Gulbarga, ringed by enemies: Vijayanagara to the south, Telingana to the east, Malwa and Gujarat to the north. Persian and Arab mercenary horse are your spearhead.',
    goal: { text: 'Defeat Vijayanagara: hold Vijayanagara, Goa-Kanara, Telingana and Kondavidu.' },
  },
  pasai: 'Samudera Pasai', khmer: 'Cambodia', delhi: 'Delhi Sultanate', bengala: 'Bengal', velama: 'Telingana', zamorin: 'Kozhikode',
  demak: 'Demak Sultanate', hosokawa: 'Hosokawa Clan', yamana: 'Yamana Clan', portugis: 'Portuguese (Estado da Índia)', rebels: 'Rebels', ulusjochi: 'Ulus of Jochi',
};
export const PROV_EN = {
  jawatengah: 'Central Java', nusatenggara: 'Lesser Sunda Islands', malaka: 'Malacca', gorontalo: 'North Sulawesi', khmer: 'Cambodia (Angkor)', mekong: 'Lower Mekong',
  shan: 'Shan States', gaur: 'Bengal (Gaur)', papua: 'West Papua', papua2: 'East Papua', jungaria: 'Dzungaria', khovd: 'Oirat (Khovd)', almaliq: 'Moghulistan',
};
