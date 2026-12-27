// Loyalty and ambition of commanders and governors: every number behind core/politics.js.
export const LOYAL = {
  base: 50, drift: 3, // moves this much per turn toward the sum of its causes
  wibawa: { mid: 45, per: 4, min: -10, max: 12 },
  ambition: { from: 50, per: 5 }, // ambitious people ask for more
  star: -4, title: 9, wins: 2, winsMax: 8, // stars without a title feel unrewarded
  unpaid: -15, tax: { rendah: 3, normal: 0, tinggi: -5 }, ring: [2, -4, -12], foreign: -7, order: { min: -6, max: 4 },
  lostCapital: { v: -10, turns: 8 }, crown: { v: -8, turns: 6 }, // the capital fell; a new ruler has just been crowned
  wide: { from: 22, tech: 6, techs: ['administrasi', 'birokrasi'], per: 1.6, max: -70 }, // a realm too wide to be ruled by one court; each of these techs widens it
  mighty: { share: 0.45, armies: 3, v: -6 }, // one commander holds almost half of all soldiers
  order_talent: 3, tyrant: -6,
};
export const PLOT = { loyal: 30, amb: 50, desperate: 10, calm: 36, warn: 2, chance: 0.3, join: 38, perProvs: 40 }; // a plot starts under loyal with that ambition, ends above calm; join: governors under this rise with a rebel commander; one rising per turn, and one more for every perProvs provinces
export const ACTS = {
  gift: { gold: 150, star: 60, prov: 45, income: 0.03, fav: 12, now: 8, wait: 7, max: 22 }, // fav fades by 1 per turn; income: share of the realm's gross income, since a rich king is expected to give more
  title: { wibawa: 5, now: 12, amb: 6, wait: 8, max: 3 },
  sack: { risk: 0.5 }, // a plotter who is dismissed may rise at once
};
// The Lam Sơn rising: the turns it can begin in (1418-1427), the cities it can begin in, and what it starts with.
export const LAM_SON = { from: 26, span: 18, homes: ['thanhhoa', 'thuanhoa', 'thanglong'], units: 13, xp: 2, gold: 2200, wibawa: 45, order: 10 };
export const SECEDE = { size: 5, army: 3, gold: 1500, wibawa: 35, defect: 0.6, order: 6 }; // most provinces that leave at once; soldiers in each of them; what a reborn realm starts with
export const START = { loyal: [58, 74], amb: [20, 72], fig: [74, 32] }; // new people, and historical commanders without a mark of their own
export const HEART = { // [loyalty, ambition] of commanders whose history says more
  hangtuah: [92, 12], yuqian: [90, 15], zhenghe: [88, 20], kimjongseo: [84, 30], wangyangming: [80, 25], mandukhai: [90, 40], yijongmu: [80, 25], choeyundeok: [82, 20],
  leloi: [55, 70], arughtai: [52, 80], mitsusuke: [38, 62], khalilsultan: [50, 75], pirmuhammad: [66, 60], iskandarsultan: [50, 72], saluvanarasimha: [58, 82], narasanayaka: [58, 78], yusufadil: [55, 76], lakkanna: [72, 55], samphraya: [76, 45],
};
export const AI_COURT = { care: 38, rich: 2.5, title: 42, sack: 0.3 }; // acts for people under care when the treasury holds rich times the cost

// Invented names of governors, by home region rather than by the wide culture groups; nobody here is a historical person.
const LISTS = {
  jawa: ['Arya Wangsakara', 'Demang Suralaya', 'Ki Wirasaba', 'Rakryan Tirtanata', 'Arya Pamekas', 'Ki Ageng Jatisari', 'Demang Wanagiri', 'Rakryan Sumitra'],
  melayu: ['Tuan Embong', 'Dato Lela Sari', 'Encik Mansur', 'Tuan Putih', 'Dato Sri Alam', 'Encik Dollah', 'Tuan Kechil', 'Dato Megat Awan'],
  timur: ['Daeng Marola', 'Karaeng Balasa', 'Kaicil Ombak', 'Datu Lakan Tala', 'Gat Bayani', 'Daeng Sirua', 'Kaicil Laut', 'Datu Sumakwel Rana'],
  lanka: ['Kumara Bandara', 'Sirisena Mudali', 'Wickrama Adigar', 'Loku Appu', 'Sunanda Rala', 'Jaya Mudali'],
  thai: ['Khun Phithak', 'Khun Songkhram', 'Muen Han', 'Khun Decha', 'Muen Kaeo', 'Khun Wiset', 'Muen Saen', 'Khun Thong'],
  khmer: ['Oknha Sok', 'Oknha Vong', 'Oknha Rith', 'Oknha Sambath', 'Oknha Chey', 'Oknha Meas'],
  champa: ['Po Sah', 'Po Ramu', 'Ja Thak', 'Po Kabrah', 'Ja Bilau', 'Po Dam'],
  viet: ['Phạm Đức Long', 'Đỗ Văn Tín', 'Vũ Quang Hòa', 'Bùi Công Thành', 'Đặng Hữu Phúc', 'Ngô Đình Khoa', 'Hoàng Văn Lương'],
  burma: ['Maung Thit', 'Nga Htun', 'Maung Khaing', 'Nga Shwe Lin', 'Maung Zaw', 'Nga Pyo', 'Maung Tin Nyo'],
  shan: ['Hkun Awng', 'Sao Hkam', 'Hkun Leng', 'Sao Nang Pha', 'Hkun Mong', 'Sao Hseng'],
  mon: ['Nai Chan', 'Nai Tala', 'Nai Sein', 'Nai Okka', 'Nai Pon', 'Nai Mehm'],
  tiongkok: ['Sun Heling', 'Cao Wenbin', 'Luo Zhiyuan', 'Peng Shouli', 'Xie Guangde', 'Cui Mingda', 'Pan Yongnian', 'Dong Qiwei', 'Yuan Boheng', 'Lu Jingtai'],
  jurchen: ['Hada Buyan', 'Suwan Nikan', 'Boro Sahaliyan', 'Kesike Hala', 'Yehe Doro', 'Sanggan Muke'],
  korea: ['Song Gwang-ho', 'Baek Seung-min', 'Ryu Dae-gyeom', 'Heo Man-su', 'Noh Gyeong-ho', 'Seong Ik-jun', 'Moon Tae-sik', 'Cha In-gyu'],
  jepang: ['Kuroda Nobuhide', 'Hayama Tadakatsu', 'Morikawa Yoshisada', 'Sugawa Kagetoki', 'Tanemura Naoshige', 'Iwakura Morinaga', 'Okabe Tsunehira'],
  ryukyu: ['Kamadu', 'Machu', 'Tarugani', 'Umi Kana', 'Sanrā', 'Jirā'],
  stepa: ['Batsaikhan', 'Gerelt', 'Sükhbat', 'Chuluun', 'Enkhtör', 'Mönkhbat', 'Tömörbaatar', 'Ganzorig'],
  turk: ['Tursun Beg', 'Kutlugh Beg', 'Yulbars', 'Arslan Beg', 'Sabir Beg', 'Toqtar', 'Ilyas Beg', 'Yarmuhammad'],
  tibet: ['Tashi Dorje', 'Norbu Gyaltsen', 'Pema Wangdu', 'Dawa Tsering', 'Kunga Phuntsok', 'Lhundrup'],
  persia: ['Mirza Farrukh', 'Khwaja Bahman', 'Amir Kayvan', 'Mirza Dilshad', 'Khwaja Parviz', 'Amir Sohrab', 'Mirza Navid'],
  hindustan: ['Lala Bhagwan', 'Shaykh Mubin', 'Thakur Bhim', 'Malik Rahim', 'Kunwar Jodh', 'Malik Sadiq', 'Thakur Ranjit'],
  bengala: ['Nilambar Ray', 'Shaykh Badal', 'Gopinath Dev', 'Haladhar Sen', 'Malik Tahir', 'Purandar Patra'],
  dekkan: ['Venkanna', 'Timmarasu Bhatta', 'Singanna', 'Malik Yaqut', 'Bhairava Nayaka', 'Peddanna', 'Raghava Mudali', 'Chennappa'],
  malabar: ['Kunjali Menon', 'Raman Nair', 'Kelu Nayar', 'Unni Kurup', 'Chathu Panikkar', 'Govinda Menon'],
  portugis: ['Rui de Araújo', 'Pêro Pessoa', 'Francisco Cardoso', 'Bartolomeu Perestrelo', 'Diogo Mendes', 'Lourenço Moreno', 'Tomé Pires'],
};
const HOME = { jawa: 'jawa', bali: 'jawa', sumatra: 'melayu', semenanjung: 'melayu', kalimantan: 'melayu', sulawesi: 'timur', maluku: 'timur', filipina: 'timur', lanka: 'lanka', siam: 'thai', lanna: 'thai', khmer: 'khmer', champa: 'champa', daiviet: 'viet', burma: 'burma', shan: 'shan', mon: 'mon',
  cnselatan: 'tiongkok', cnutara: 'tiongkok', cnbarat: 'tiongkok', manchuria: 'jurchen', korea: 'korea', jpbarat: 'jepang', jptimur: 'jepang', ryukyu: 'ryukyu', mongolia: 'stepa', oirat: 'stepa', turkestan: 'turk', kipchak: 'turk', tibet: 'tibet', transoxiana: 'persia', iran: 'persia', afghan: 'persia',
  hindustan: 'hindustan', rajputana: 'hindustan', himalaya: 'hindustan', bengala: 'bengala', odisha: 'bengala', dekkan: 'dekkan', karnataka: 'dekkan', malabar: 'malabar' };
export const governorNames = region => LISTS[HOME[region]];
