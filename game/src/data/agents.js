// The four agents who walk the campaign map: what they cost, how many a realm may keep and what they can do. core/agents.js holds the rules.
// quota: base, one more per `per` levels of these buildings in the realm, one more per tech; never above max.
export const AGENTS = {
  telik: { icon: 'telik', cost: 350, upkeep: 25, quota: { base: 1, bld: ['pemerintahan'], per: 14, tech: ['administrasi'], max: 4 }, name: { id: 'Telik Sandi', en: 'Spy' }, desc: { id: 'Mata-mata. Membuka kabut di sekitarnya, menyabotase gerbang, meracuni lumbung, dan membunuh panglima. Di negeri sendiri ia menangkap agen asing.', en: 'A spy. Lifts the fog nearby, sabotages gates, poisons granaries and kills commanders. At home, arrests foreign agents.' } },
  duta: { icon: 'duta', cost: 300, upkeep: 25, quota: { base: 1, bld: ['pasar'], per: 10, tech: ['hukum'], max: 4 }, name: { id: 'Duta', en: 'Envoy' }, desc: { id: 'Utusan. Selama berada di negeri lain, tawaran kita di sana dinilai 6 lebih tinggi. Ia mempererat hubungan atau menghasut bawahan.', en: 'An envoy. While in a foreign land, makes our offers there worth 6 more. Improves relations or turns vassals and governors.' } },
  pemuka: { icon: 'pemuka', cost: 300, upkeep: 20, quota: { base: 0, bld: ['ibadah'], per: 5, tech: ['hukum'], max: 4 }, name: { id: 'Pemuka Agama', en: 'Religious Teacher' }, desc: { id: 'Guru yang dihormati. Menenangkan rakyat dan menyebarkan ajarannya.', en: 'A respected teacher. Calms the people and spreads the teaching.' } },
  saudagar: { icon: 'saudagar', cost: 400, upkeep: 0, quota: { base: 0, bld: ['pelabuhan', 'pasar'], per: 8, tech: ['jalurrempah'], max: 4 }, name: { id: 'Saudagar', en: 'Merchant' }, desc: { id: 'Pedagang besar. Mendatangkan emas tiap giliran dari kota mitra dagang dan membuka jalan ke sumber daya langka.', en: 'A great trader. Brings gold every turn from the cities of trade partners and opens the way to rare resources.' } },
};
export const KINDS = Object.keys(AGENTS);
// where: 'own' our land, 'foreign' any other realm, 'any'. base: chance of success in percent before the causes are added. cool: turns before the same act works on the same place again.
export const ACTIONS = {
  gate: { kind: 'telik', where: 'foreign', base: 42, cool: 4, turns: 3, icon: 'tembok', name: { id: 'Sabotase gerbang', en: 'Sabotage the gate' }, desc: { id: 'Satu gerbang luar terbuka saat kita menyerbu kota ini dalam 3 giliran.', en: 'One outer gate stands open when we storm this city within 3 turns.' } },
  granary: { kind: 'telik', where: 'foreign', base: 48, cool: 4, food: 2, garrison: 0.25, icon: 'pertanian', name: { id: 'Racuni lumbung', en: 'Poison the granary' }, desc: { id: 'Garnisun melemah 25%. Jika kota dikepung, pangan berkurang 2 giliran.', en: 'The garrison weakens by 25%. A besieged city also loses 2 turns of food.' } },
  murder: { kind: 'telik', where: 'foreign', base: 22, cool: 6, icon: 'dagger', name: { id: 'Bunuh panglima', en: 'Assassinate the commander' }, desc: { id: 'Panglima di provinsi ini tewas dan digantikan orang baru.', en: 'The commander in this province dies and is replaced by someone new.' } },
  arrest: { kind: 'telik', where: 'own', base: 50, cool: 0, icon: 'm_guard', name: { id: 'Tangkap agen asing', en: 'Arrest a foreign agent' }, desc: { id: 'Menyingkirkan satu agen asing di provinsi ini.', en: 'Removes one foreign agent in this province.' } },
  court: { kind: 'duta', where: 'foreign', base: 65, cool: 3, rel: 12, relMax: 30, icon: 'diplomacy', name: { id: 'Pererat hubungan', en: 'Improve relations' }, desc: { id: 'Hubungan mereka dengan kita naik 12, dari kunjungan duta paling banyak 30, dan pudar 1 tiap giliran.', en: 'Their relation with us rises by 12, at most 30 from visits, and fades by 1 per turn.' } },
  incite: { kind: 'duta', where: 'foreign', base: 38, cool: 4, agit: 24, vassal: -18, icon: 'people', name: { id: 'Hasut bawahan', en: 'Turn a subject' }, desc: { id: 'Loyalitas gubernur dan panglima di sini turun 24 dan pulih 2 tiap giliran. Jika negeri ini vassal, hubungannya dengan tuannya turun 18.', en: 'The loyalty of the governor and commanders here falls by 24 and recovers by 2 per turn. If this land is a vassal, its relation with its overlord falls by 18.' } },
  calm: { kind: 'pemuka', where: 'own', base: 72, cool: 4, order: 4, turns: 5, icon: 'order', name: { id: 'Tenangkan rakyat', en: 'Calm the people' }, desc: { id: 'Ketertiban +4 selama 5 giliran dan kerusuhan reda.', en: 'Public order +4 for 5 turns and unrest ends.' } },
  teach: { kind: 'pemuka', where: 'any', base: 55, cool: 2, faith: 12, need: 36, icon: 'ibadah', name: { id: 'Sebarkan ajaran', en: 'Spread the teaching' }, desc: { id: 'Ajaran kita di provinsi ini bertambah 12. Pada 36, kepercayaan rakyatnya berganti.', en: 'Our teaching here grows by 12. At 36 the faith of its people changes.' } },
  caravan: { kind: 'saudagar', where: 'foreign', base: 62, cool: 5, share: 1.2, icon: 'gold', name: { id: 'Kirim kafilah', en: 'Send a caravan' }, desc: { id: 'Untung sekali jalan sebesar 1,2 kali pendapatan kota ini.', en: 'A single profit worth 1.2 times the income of this city.' } },
  contract: { kind: 'saudagar', where: 'foreign', base: 50, cool: 4, gold: 300, turns: 12, icon: 'bengkel', name: { id: 'Kontrak sumber daya', en: 'Resource contract' }, desc: { id: 'Membayar 300 emas untuk memakai sumber daya provinsi ini selama 12 giliran.', en: 'Pays 300 gold to use the resource of this province for 12 turns.' } },
};
export const AGENT_RULES = {
  range: 3, reach: 60, // provinces per turn; the farthest search for a route
  skill: 6, maxSkill: 5, xp: [0, 3, 7, 12, 18], // each level of skill adds this much to the chance; xp needed for each level
  office: -5, guard: -14, wall: -4, kin: 8, ally: 10, war: { telik: -6, duta: -25, saudagar: -40 }, relation: 0.2, unrest: 2.5, faithLow: 6, star: -4, // causes that move the chance
  min: 5, max: 95, // a chance is never certain
  caught: { telik: 0.45, duta: 0.12, pemuka: 0.1, saudagar: 0.1 }, scandal: -14, trust: -4, // when an act fails: chance to lose the agent, what the victim remembers, what the world hears
  envoy: 6, trade: { base: 45, value: 0.35 }, // a merchant in the city of a trade partner earns base + value × the trade value of that realm, once per realm
};
// Invented names in the manner of each culture; agents are not historical people.
export const AGENT_NAMES = {
  nusantara: ['Ki Sasmita', 'Nyai Rara Sekar', 'Wira Santika', 'Dang Cempaka', 'Patra Laksana', 'Tuan Sulaiman', 'Ni Wayan Sari', 'Ki Tambak', 'Dayang Seri', 'Empu Raga'],
  tenggara: ['Nai Boonma', 'Mae Kham', 'Khun In', 'Maung Shwe', 'Ma Nyein', 'Nguyễn Văn An', 'Trần Thị Mai', 'Chao Saeng', 'Sok Chan', 'Nai Mun'],
  tiongkok: ['Lin Wen', 'Shen Rui', 'Gao Ping', 'Mei Lan', 'Wu Lian', 'Zhao Yan', 'Qian Bo', 'Liang Zhi', 'He Shan', 'Tang Yi'],
  korea: ['Seo Mun', 'Han Yeong', 'Im Su', 'Oh Rin', 'Bae Jin', 'Shin Ok', 'Kwon Do', 'No Sam', 'Jang Hwa', 'Min Gyeong'],
  jepang: ['Kohei', 'Ayame', 'Genzō', 'Sōan', 'Hanzaemon', 'Okiku', 'Jirō', 'Ryōsai', 'Tōbei', 'Osen'],
  portugal: ['Gonçalo', 'Tristão', 'Bastião', 'Vasco', 'Estêvão', 'Álvaro', 'Heitor', 'Brás'],
  india: ['Gopala', 'Lakkamma', 'Chandu', 'Ramappa', 'Nur Bibi', 'Karim', 'Devaki', 'Madhava', 'Hari Das', 'Salim'],
  persia: ['Bahram', 'Shirin', 'Mirza Kamal', 'Ustad Ali', 'Nizam', 'Gulnar', 'Tahir Beg', 'Khwaja Hasan', 'Mahin', 'Yusuf'],
  stepa: ['Delger', 'Altani', 'Bayan', 'Sarnai', 'Nomun', 'Saran', 'Tolun', 'Erdeni', 'Chagan', 'Sorghan'],
};
// Teachers carry names that fit their teaching, not only their land.
export const TEACHER_NAMES = {
  hindubuddha: ['Empu Wirasena', 'Pandita Sukarta', 'Ida Made Rai', 'Acharya Vasudev', 'Pandit Somnath', 'Swami Achyuta'],
  islam: ['Haji Salim', 'Ustad Ali', 'Mullah Karim', 'Kyai Mursid', 'Bibi Halimah', 'Shaykh Junaid'],
  theravada: ['Luang Po Suk', 'U Panna', 'Achan Kham', 'Bhante Sumana', 'Lok Ta Chan', 'U Wisara'],
  mahayana: ['Huiming', 'Zongxin', 'Hyeon-gak', 'Thích Tâm An', 'Gen Lobsang', 'Kong Wenli'],
  shinto: ['Ryōsai', 'Sōan', 'Kannushi Tadanao', 'Miko Haru', 'Enryū', 'Kannushi Sukeyasu'],
  stepa: ['Böö Nergüi', 'Udgan Saran', 'Böö Tolun', 'Udgan Altani', 'Böö Erdeni', 'Böö Chagan'],
  kristen: ['Frei Domingos', 'Frei João', 'Frei Luís', 'Frei Agostinho', 'Padre Afonso', 'Padre Álvares'],
};
