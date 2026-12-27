// Factions, cultures and religions.
import { LANG, localize, REFS } from '../i18n/index.js';
import { CULTURES_EN, RELIGIONS_EN, FACTIONS_EN, DIFF_EN } from '../i18n/en_data.js';
export const CULTURES = {
  nusantara: { name: 'Nusantara', gov: 'Keraton', region: 'Nusantara' },
  tenggara: { name: 'Asia Tenggara daratan', gov: 'Istana Wang', region: 'Asia Tenggara daratan' },
  tiongkok: { name: 'Tiongkok', gov: 'Yamen', region: 'Asia Timur' },
  korea: { name: 'Korea', gov: 'Gwana', region: 'Asia Timur' },
  jepang: { name: 'Jepang', gov: 'Yakata', region: 'Asia Timur' },
  india: { name: 'India Selatan & Dekkan', gov: 'Durbar', region: 'Asia Selatan' },
  persia: { name: 'Persia–Turkik', gov: 'Divan', region: 'Asia Tengah', horsey: true },
  stepa: { name: 'Stepa', gov: 'Ordu', region: 'Asia Tengah', horsey: true },
  portugal: { name: 'Portugis', gov: 'Feitoria', region: 'Eropa', foreign: true }, // foreign: datang dari seberang samudra; kota yang direbutnya tidak ikut berganti budaya
};

export const RELIGIONS = {
  hindubuddha: { name: 'Hindu–Buddha', temple: 'Candi' },
  islam: { name: 'Islam', temple: 'Masjid' },
  theravada: { name: 'Buddha Theravada', temple: 'Wat' },
  mahayana: { name: 'Buddha Mahayana & Konfusianisme', temple: 'Kuil & Akademi' },
  shinto: { name: 'Shinto–Buddha', temple: 'Jinja' },
  stepa: { name: 'Kepercayaan Stepa', temple: 'Ovoo' },
  kristen: { name: 'Katolik', temple: 'Gereja' },
};

// personality: ekspansionis | pedagang | bertahan | oportunis
// capitalBuildings: building levels the capital starts with; startBuildings: the same for other provinces.
export const FACTIONS = {
  majapahit: {
    name: 'Majapahit', color: '#b33a2b', culture: 'nusantara', religion: 'hindubuddha', playable: true, personality: 'ekspansionis',
    difficulty: 'Sedang', gold: 2600, wibawa: 60, techs: [], capitalBuildings: { bengkel: 1 },
    style: 'Kekaisaran maritim, jaringan vassal',
    trait: 'Armada jung besar; meriam cetbang tanpa perlu teknologi mesiu.',
    intro: 'Tahun 1405. Perang Paregreg membelah Majapahit: Bhre Wirabhumi dari Blambangan memberontak melawan Wikramawardhana di Trowulan. Padamkan pemberontakan, lalu satukan kembali Nusantara.',
    goal: { text: 'Satukan Nusantara: kuasai Sunda, Palembang, Pagaruyung, Pasai, Malaka, Negara Daha, Gowa-Luwu, dan Ternate.', provinces: ['sunda', 'palembang', 'pagaruyung', 'pasai', 'malaka', 'daha', 'gowa', 'ternate'] },
    armies: [
      { prov: 'trowulan', units: ['nus_bhayangkara', 'nus_tombak', 'nus_tombak', 'nus_tombak', 'nus_keris', 'nus_keris', 'nus_pemanah', 'nus_pemanah', 'nus_cetbang', 'nus_kav'] },
      { prov: 'jawatengah', units: ['nus_milisi', 'nus_milisi', 'nus_tombak', 'nus_pemanah'] },
    ],
  },
  malaka: {
    name: 'Kesultanan Malaka', color: '#1d6b45', culture: 'nusantara', religion: 'islam', playable: true, personality: 'pedagang',
    difficulty: 'Sulit', gold: 3200, wibawa: 35, techs: ['jalurrempah'], capitalBuildings: { tembok: 2, pelabuhan: 2 },
    style: 'Dagang dan diplomasi',
    trait: 'Pajak pelabuhan tertinggi (+50% pendapatan pelabuhan); hubungan dagang lebih mudah.',
    intro: 'Parameswara baru saja mendirikan Malaka di tepi selat tersibuk di Asia. Kerajaanmu kecil, tetapi setiap kapal yang lewat adalah emas. Kuasai jalur rempah lewat dagang dan diplomasi.',
    goal: { text: 'Kuasai Selat Malaka: Malaka, Pahang, Pasai, Palembang, dan Pattani, serta punya 4 perjanjian dagang.', provinces: ['malaka', 'pahang', 'pasai', 'palembang', 'pattani'], trade: 4 },
    armies: [
      { prov: 'malaka', units: ['nus_tombak', 'nus_tombak', 'nus_keris', 'nus_keris', 'nus_pemanah', 'nus_pemanah', 'nus_milisi'] },
    ],
  },
  ayutthaya: {
    name: 'Ayutthaya', color: '#d07a1c', culture: 'tenggara', religion: 'theravada', playable: true, personality: 'ekspansionis',
    difficulty: 'Mudah', gold: 2400, wibawa: 50, techs: [], capitalBuildings: { tembok: 2 }, startBuildings: { sukhothai: { tembok: 1 } },
    style: 'Ekspansi darat di lembah sungai',
    trait: 'Gajah perang; panen padi berlimpah (+15% pendapatan provinsi sawah).',
    intro: 'Ayutthaya menguasai lembah Chao Phraya yang subur. Di utara ada Sukhothai dan Lanna, di timur Angkor yang mulai rapuh. Bangun kekuatan gajah perangmu dan jadilah penguasa daratan Asia Tenggara.',
    goal: { text: 'Kuasai Lanna, Kamboja (Angkor), Luang Prabang, Vientiane, dan Pegu.', provinces: ['lanna', 'khmer', 'luangprabang', 'vientiane', 'pegu'] },
    armies: [
      { prov: 'ayutthaya', units: ['ten_gajah', 'ten_gajah', 'ten_tombak', 'ten_tombak', 'ten_tombak', 'ten_pedangganda', 'ten_pedangganda', 'ten_pemanah', 'ten_pemanah', 'ten_busursilang'] },
      { prov: 'sukhothai', units: ['ten_milisi', 'ten_milisi', 'ten_tombak', 'ten_pemanah', 'ten_gajah'] },
    ],
  },
  daiviet: {
    name: 'Đại Việt', color: '#7a3b96', culture: 'tenggara', religion: 'mahayana', playable: true, personality: 'bertahan',
    difficulty: 'Sulit', gold: 2200, wibawa: 45, techs: ['mesiu'], capitalBuildings: { bengkel: 1, tembok: 2 },
    style: 'Bertahan, lalu ekspansi ke selatan',
    trait: 'Senjata api sejak awal; bonus bertahan di hutan dan bukit (+10 moral).',
    intro: 'Dinasti Hồ memerintah Đại Việt, tetapi Kaisar Yongle dari Ming sedang mencari alasan untuk menyerbu. Pertahankan Thăng Long dari raksasa utara, lalu tekan Champa di selatan.',
    goal: { text: 'Bertahan dari Ming dan kuasai Champa (Vijaya), Panduranga, serta Guangxi.', provinces: ['vijaya', 'panduranga', 'guangxi'] },
    armies: [
      { prov: 'thanglong', units: ['ten_tombak', 'ten_tombak', 'ten_tombak', 'ten_pedangganda', 'ten_busursilang', 'ten_busursilang', 'ten_senapan', 'ten_senapan', 'ten_gajah'] },
      { prov: 'thanhhoa', units: ['ten_milisi', 'ten_milisi', 'ten_busursilang', 'ten_tombak'] },
    ],
  },
  ava: {
    name: 'Ava', color: '#13866f', culture: 'tenggara', religion: 'theravada', playable: true, personality: 'oportunis',
    difficulty: 'Sedang', gold: 2200, wibawa: 45, techs: [],
    style: 'Perang panjang dengan tetangga',
    trait: 'Rekrutmen cepat: biaya unit milisi dan reguler −20%.',
    intro: 'Perang Empat Puluh Tahun dengan Hanthawaddy di selatan belum usai. Raja Minkhaung dari Ava harus merebut pelabuhan Pegu dan Martaban untuk membuka jalan ke laut.',
    goal: { text: 'Akhiri Perang Empat Puluh Tahun: kuasai Pegu, Martaban, Arakan, dan Lanna.', provinces: ['pegu', 'martaban', 'arakan', 'lanna'] },
    armies: [
      { prov: 'inwa', units: ['ten_gajah', 'ten_tombak', 'ten_tombak', 'ten_tombak', 'ten_pedangganda', 'ten_pemanah', 'ten_pemanah', 'ten_kav', 'ten_milisi'] },
      { prov: 'prome', units: ['ten_tombak', 'ten_milisi', 'ten_pemanah', 'ten_gajah'] },
    ],
  },
  ming: {
    name: 'Ming', color: '#d9b11e', culture: 'tiongkok', religion: 'mahayana', playable: true, personality: 'oportunis',
    marry: false, // istana Ming tidak menjalankan pernikahan politik (heqin) dengan penguasa asing
    difficulty: 'Sedang', gold: 4500, wibawa: 85, techs: ['mesiu', 'formasi'], capitalBuildings: { istal: 3, bengkel: 1 }, startBuildings: { beiping: { bengkel: 1 } },
    style: 'Raksasa birokrasi',
    trait: 'Pasukan terbesar dan senjata api; korupsi tinggi (+18% korupsi di semua lingkar).',
    intro: 'Kaisar Yongle baru merebut takhta dan memindahkan perhatian ke seluruh dunia: armada harta Zheng He siap berlayar, bangsa Mongol masih mengancam di utara, dan Đại Việt menolak tunduk.',
    goal: { text: 'Kuasai Karakorum, Kherlen, dan Thăng Long, serta terima upeti dari 4 vassal.', provinces: ['karakorum', 'kherlen', 'thanglong'], vassals: 4 },
    armies: [
      { prov: 'nanjing', units: ['chn_tombak', 'chn_tombak', 'chn_perisai', 'chn_perisai', 'chn_busursilang', 'chn_busursilang', 'chn_senapan', 'chn_roket', 'chn_kav', 'chn_kav'] },
      { prov: 'beiping', units: ['chn_tombak', 'chn_tombak', 'chn_perisai', 'chn_busursilang', 'chn_senapan', 'chn_kav', 'chn_kav', 'chn_kavberat', 'chn_kavberat'] },
      { prov: 'guangxi', units: ['chn_milisi', 'chn_milisi', 'chn_tombak', 'chn_busursilang', 'chn_busursilang', 'chn_perisai'] },
      { prov: 'shaanxi', units: ['chn_milisi', 'chn_tombak', 'chn_busursilang', 'chn_kav'] },
    ],
  },
  joseon: {
    name: 'Joseon', color: '#4a9fd8', culture: 'korea', religion: 'mahayana', playable: true, personality: 'bertahan',
    difficulty: 'Sedang', gold: 2400, wibawa: 50, techs: ['mesiu'], capitalBuildings: { bengkel: 1 },
    style: 'Bertahan dan teknologi',
    trait: 'Pemanah terbaik; riset teknologi +25%.',
    intro: 'Raja Taejong memperkuat dinasti Joseon yang masih muda. Di utara ada suku Jurchen, di seberang laut ada bajak laut Jepang. Lindungi semenanjung, kembangkan Hwacha, dan tunjukkan bahwa Joseon bukan sekadar vassal Ming.',
    goal: { text: 'Kuasai Jianzhou, Haixi, Liaodong, dan Kyūshū.', provinces: ['jianzhou', 'haixi', 'liaodong', 'kyushu'] },
    armies: [
      { prov: 'hanseong', units: ['kor_tombak', 'kor_tombak', 'kor_pedang', 'kor_pemanah', 'kor_pemanah', 'kor_pemanah', 'kor_kavpemanah', 'kor_kav', 'kor_hwacha'] },
      { prov: 'pyongan', units: ['kor_milisi', 'kor_tombak', 'kor_pemanah', 'kor_kavpemanah'] },
    ],
  },
  ashikaga: {
    name: 'Keshogunan Ashikaga', color: '#d9786b', culture: 'jepang', religion: 'shinto', playable: true, personality: 'oportunis',
    difficulty: 'Sulit', gold: 2600, wibawa: 55, techs: [],
    style: 'Mempertahankan kesatuan Jepang',
    trait: 'Samurai elit (+5 moral semua unit); risiko pecah menjadi klan-klan jika ketertiban rendah.',
    intro: 'Shogun Ashikaga Yoshimochi memerintah dari Kyōto, tetapi para daimyo di provinsi makin kuat. Jaga ketertiban agar Jepang tidak runtuh ke zaman perang, lalu cari kejayaan di seberang laut.',
    goal: { text: 'Jaga Jepang tetap utuh dan kuasai Ryūkyū, Gyeongsang, dan Jeolla.', provinces: ['kyoto', 'kanto', 'tohoku', 'kyushu', 'chugoku', 'shikoku', 'chubu', 'ryukyu', 'gyeongsang', 'jeolla'] },
    armies: [
      { prov: 'kyoto', units: ['jpn_samuraipedang', 'jpn_samuraitombak', 'jpn_samuraitombak', 'jpn_ashigaru', 'jpn_ashigaru', 'jpn_ashigarupanah', 'jpn_samuraipanah', 'jpn_kavsamurai', 'jpn_sohei'] },
      { prov: 'kanto', units: ['jpn_ashigaru', 'jpn_ashigaru', 'jpn_ashigarupanah', 'jpn_kavsamurai'] },
    ],
  },
  timuriyah: {
    name: 'Timuriyah', color: '#1f5d8c', culture: 'persia', religion: 'islam', playable: true, personality: 'ekspansionis',
    difficulty: 'Sulit', gold: 3500, wibawa: 70, techs: ['zirah'], capitalBuildings: { istal: 3, bengkel: 1 },
    style: 'Penaklukan cepat',
    trait: 'Kavaleri berat dan pengepungan; mulai dengan perang suksesi setelah wafatnya Timur.',
    intro: 'Timur wafat di Otrar dalam perjalanan menyerbu Tiongkok. Kekaisarannya yang luas langsung goyah: para pangeran berebut takhta. Pulihkan ketertiban di Samarkand dan lanjutkan penaklukan sang Amir.',
    goal: { text: 'Lanjutkan penaklukan Timur: kuasai Delhi, Lahore, Kashgar, dan Gansu.', provinces: ['delhi', 'lahore', 'kashgar', 'gansu'] },
    armies: [
      { prov: 'samarkand', units: ['per_ghulam', 'per_kavberat', 'per_kavberat', 'per_pemanahkuda', 'per_pemanahkuda', 'per_tombak', 'per_tombak', 'per_pemanah', 'per_manjanik', 'per_gajah'] },
      { prov: 'herat', units: ['per_kavberat', 'per_pemanahkuda', 'per_tombak', 'per_tombak', 'per_pemanah', 'per_milisi'] },
      { prov: 'kabul', units: ['per_pemanahkuda', 'per_kav', 'per_milisi', 'per_pemanah'] },
    ],
  },
  mongol: {
    name: 'Mongol Utara', color: '#7c5326', culture: 'stepa', religion: 'stepa', playable: true, personality: 'ekspansionis',
    difficulty: 'Sulit', gold: 2900, wibawa: 55, techs: [], capitalBuildings: { istal: 3, tembok: 1 },
    style: 'Nomaden penyerbu',
    trait: 'Pemanah berkuda ringan dari stepa; pasukan berkudanya paling cepat di Asia.',
    intro: 'Dinasti Yuan sudah terusir dari Tiongkok, tetapi keturunan Khan masih berkuasa di stepa. Satukan suku-suku, tundukkan Oirat, lalu kembalilah ke tembok besar.',
    goal: { text: 'Bangkitkan Yuan: kuasai Beiping, Ordos, Shanxi, dan wilayah Oirat (Khovd, Jungaria).', provinces: ['beiping', 'ordos', 'shanxi', 'khovd', 'jungaria'] },
    armies: [
      { prov: 'karakorum', units: ['stp_kavberat', 'stp_pemanahkuda', 'stp_pemanahkuda', 'stp_pemanahkuda', 'stp_pemanahkuda', 'stp_kavtombak', 'stp_kavtombak', 'stp_pengintai', 'stp_bangsawanpanah'] },
      { prov: 'kherlen', units: ['stp_pemanahkuda', 'stp_pemanahkuda', 'stp_pemanahkuda', 'stp_kavtombak', 'stp_kavtombak', 'stp_pengintai'] },
      { prov: 'ordos', units: ['stp_pemanahkuda', 'stp_pemanahkuda', 'stp_kavtombak', 'stp_pengintai'] },
    ],
  },
  vijayanagara: {
    name: 'Vijayanagara', color: '#b8287a', culture: 'india', religion: 'hindubuddha', playable: true, personality: 'bertahan',
    difficulty: 'Mudah', gold: 3600, wibawa: 60, techs: [], capitalBuildings: { istal: 3, tembok: 3 },
    style: 'Kaya dan berbenteng',
    trait: 'Kota benteng terkuat, dengan tembok terbaik sejak awal; kekayaan berlian.',
    intro: 'Kota Vijayanagara di tepi Tungabhadra adalah salah satu kota terkaya di dunia. Di utara, Kesultanan Bahmani terus menyerang Doab Raichur. Pertahankan kerajaanmu dan kuasai seluruh India Selatan.',
    goal: { text: 'Kuasai seluruh Dekkan: Gulbarga, Daulatabad, Telingana, Kondavidu, dan Kozhikode.', provinces: ['gulbarga', 'daulatabad', 'telingana', 'kondavidu', 'kozhikode'] },
    armies: [
      { prov: 'vijayanagara', units: ['ind_gajahzirah', 'ind_gajah', 'ind_tombak', 'ind_tombak', 'ind_pedang', 'ind_pedang', 'ind_pemanah', 'ind_pemanah', 'ind_kavbayaran', 'ind_kav'] },
      { prov: 'kanchi', units: ['ind_paik', 'ind_paik', 'ind_tombak', 'ind_pemanah', 'ind_gajah'] },
    ],
  },
  bahmani: {
    name: 'Kesultanan Bahmani', color: '#4fbf72', culture: 'india', religion: 'islam', playable: true, personality: 'ekspansionis',
    difficulty: 'Sedang', gold: 2600, wibawa: 50, techs: [], capitalBuildings: { istal: 3 },
    style: 'Perang terus-menerus di Dekkan',
    trait: 'Kavaleri bayaran −25% biaya; rekrut tentara bayaran tanpa sumber daya kuda.',
    intro: 'Sultan Firuz Shah memerintah Bahmani dari Gulbarga, dikelilingi musuh: Vijayanagara di selatan, Telingana di timur, Malwa dan Gujarat di utara. Kavaleri bayaran Persia dan Arab adalah ujung tombakmu.',
    goal: { text: 'Kalahkan Vijayanagara: kuasai Vijayanagara, Goa-Kanara, Telingana, dan Kondavidu.', provinces: ['vijayanagara', 'kanara', 'telingana', 'kondavidu'] },
    armies: [
      { prov: 'gulbarga', units: ['ind_kavbayaran', 'ind_kavbayaran', 'ind_kavbayaran', 'ind_kav', 'ind_tombak', 'ind_tombak', 'ind_pedang', 'ind_pemanah', 'ind_pemanah', 'ind_gajah'] },
      { prov: 'daulatabad', units: ['ind_paik', 'ind_tombak', 'ind_pemanah', 'ind_kavbayaran'] },
    ],
  },

  // ---------------- minor factions (AI only) ----------------
  sunda: { name: 'Sunda', color: '#7f9c7a', culture: 'nusantara', religion: 'hindubuddha', minor: true },
  pagaruyung: { name: 'Pagaruyung', color: '#9c8f63', culture: 'nusantara', religion: 'hindubuddha', minor: true },
  pasai: { name: 'Samudera Pasai', color: '#6e9a8c', culture: 'nusantara', religion: 'islam', minor: true },
  daha: { name: 'Negara Daha', color: '#a58a6e', culture: 'nusantara', religion: 'hindubuddha', minor: true },
  kutai: { name: 'Kutai', color: '#8f7d9e', culture: 'nusantara', religion: 'hindubuddha', minor: true },
  brunei: { name: 'Brunei', color: '#8aa169', culture: 'nusantara', religion: 'islam', minor: true },
  gowa: { name: 'Gowa-Luwu', color: '#b0925a', culture: 'nusantara', religion: 'hindubuddha', minor: true },
  ternate: { name: 'Ternate', color: '#6f7fae', culture: 'nusantara', religion: 'islam', minor: true },
  tondo: { name: 'Tondo', color: '#5e8a5a', culture: 'nusantara', religion: 'hindubuddha', minor: true },
  sulu: { name: 'Sulu', color: '#88a9b8', culture: 'nusantara', religion: 'islam', minor: true },
  lanka: { name: 'Lanka (Kotte)', color: '#c19a5b', culture: 'india', religion: 'theravada', minor: true },
  lanna: { name: 'Lanna', color: '#8c5a46', culture: 'tenggara', religion: 'theravada', minor: true },
  khmer: { name: 'Kamboja', color: '#5f9e6c', culture: 'tenggara', religion: 'theravada', minor: true },
  champa: { name: 'Champa', color: '#8db0d8', culture: 'tenggara', religion: 'hindubuddha', minor: true },
  lanxang: { name: 'Lan Xang', color: '#a3c48e', culture: 'tenggara', religion: 'theravada', minor: true },
  arakan: { name: 'Arakan', color: '#d38aa0', culture: 'tenggara', religion: 'theravada', minor: true },
  hanthawaddy: { name: 'Hanthawaddy', color: '#4f7fc9', culture: 'tenggara', religion: 'theravada', minor: true },
  jurchen: { name: 'Jurchen', color: '#6f8fb6', culture: 'stepa', religion: 'stepa', minor: true },
  ryukyu: { name: 'Ryūkyū', color: '#c7a0c9', culture: 'jepang', religion: 'shinto', minor: true },
  oirat: { name: 'Oirat', color: '#d3ae4f', culture: 'stepa', religion: 'stepa', minor: true },
  moghulistan: { name: 'Moghulistan', color: '#8f57a8', culture: 'stepa', religion: 'islam', minor: true },
  tibet: { name: 'Tibet', color: '#6d4b85', culture: 'stepa', religion: 'mahayana', minor: true },
  ulusjochi: { name: 'Ulus Jochi', color: '#a49c55', culture: 'stepa', religion: 'islam', minor: true },
  hormuz: { name: 'Hormuz', color: '#4f93c9', culture: 'persia', religion: 'islam', minor: true },
  delhi: { name: 'Kesultanan Delhi', color: '#8fc27a', culture: 'india', religion: 'islam', minor: true },
  kashmir: { name: 'Kashmir', color: '#c07a46', culture: 'india', religion: 'islam', minor: true },
  jaunpur: { name: 'Jaunpur', color: '#8a3346', culture: 'india', religion: 'islam', minor: true },
  nepal: { name: 'Nepal', color: '#57c4b3', culture: 'india', religion: 'hindubuddha', minor: true },
  bengala: { name: 'Bengala', color: '#3f69a3', culture: 'india', religion: 'islam', minor: true },
  ahom: { name: 'Ahom', color: '#8fd07e', culture: 'tenggara', religion: 'hindubuddha', minor: true },
  orissa: { name: 'Odisha', color: '#5e3c8a', culture: 'india', religion: 'hindubuddha', minor: true },
  gond: { name: 'Gondwana', color: '#8b8f5c', culture: 'india', religion: 'hindubuddha', minor: true },
  malwa: { name: 'Malwa', color: '#bca5e0', culture: 'india', religion: 'islam', minor: true },
  mewar: { name: 'Mewar', color: '#e0b37a', culture: 'india', religion: 'hindubuddha', minor: true },
  sindh: { name: 'Sindh', color: '#d8c450', culture: 'india', religion: 'islam', minor: true },
  gujarat: { name: 'Gujarat', color: '#d9b582', culture: 'india', religion: 'islam', minor: true },
  velama: { name: 'Telingana', color: '#8aa877', culture: 'india', religion: 'hindubuddha', minor: true },
  reddi: { name: 'Reddi', color: '#c79acb', culture: 'india', religion: 'hindubuddha', minor: true },
  zamorin: { name: 'Kozhikode', color: '#c98a3b', culture: 'india', religion: 'hindubuddha', minor: true },

  // ---------------- event / special factions ----------------
  demak: { name: 'Kesultanan Demak', color: '#2f8a68', culture: 'nusantara', religion: 'islam', event: true, personality: 'ekspansionis' },
  mughal: { name: 'Mughal', color: '#2c7a2c', culture: 'persia', religion: 'islam', event: true, personality: 'ekspansionis' },
  hosokawa: { name: 'Klan Hosokawa', color: '#c94f7c', culture: 'jepang', religion: 'shinto', event: true, personality: 'oportunis' },
  yamana: { name: 'Klan Yamana', color: '#9a5fd0', culture: 'jepang', religion: 'shinto', event: true, personality: 'oportunis' },
  // seaborne: hidup dari armadanya. Tidak runtuh saat kehilangan kota terakhir selama masih punya pasukan, dan hanya mengincar kota pelabuhan.
  portugis: { name: 'Portugis (Estado da Índia)', color: '#e9e4d2', culture: 'portugal', religion: 'kristen', event: true, seaborne: true, techs: ['formasi', 'mesiu', 'zirah', 'meriam', 'navigasi'], marry: false, personality: 'ekspansionis' },
  rebels: { name: 'Pemberontak', color: '#6b6b6b', culture: null, religion: null, special: true },
};

// historical enmities / friendships at start (symmetric)
export const START_RELATIONS = [
  ['ming', 'mongol', -60], ['ming', 'daiviet', -40], ['ming', 'timuriyah', -30], ['ming', 'oirat', -20],
  ['ava', 'hanthawaddy', -60], ['vijayanagara', 'bahmani', -60], ['bahmani', 'velama', -20], ['vijayanagara', 'velama', 20],
  ['majapahit', 'malaka', -15], ['majapahit', 'sunda', -20], ['ayutthaya', 'khmer', -40], ['ayutthaya', 'lanna', -20],
  ['daiviet', 'champa', -40], ['mongol', 'oirat', -40], ['timuriyah', 'delhi', -30], ['timuriyah', 'moghulistan', -10],
  ['joseon', 'jurchen', -30], ['joseon', 'ashikaga', -15], ['ming', 'joseon', 30], ['ming', 'ryukyu', 30], ['ming', 'malaka', 25],
  ['delhi', 'jaunpur', -30], ['bengala', 'jaunpur', -20], ['gujarat', 'malwa', -20], ['ming', 'ayutthaya', 15],
];

// treaties and wars already running in 1405
export const START_WARS = [['ava', 'hanthawaddy'], ['vijayanagara', 'bahmani'], ['ming', 'mongol']];
export const START_PACTS = [['ming', 'malaka']]; // defensive alliances: Yongle recognised Malaka in 1405 and warned its neighbours off
export const START_VASSALS = { ryukyu: 'ming' }; // vassal: overlord
export const START_TRADE = [['ming', 'joseon'], ['malaka', 'pasai']];

export const GENERAL_NAMES = {
  nusantara: ['Gajah Enggon', 'Arya Damar', 'Mpu Nala', 'Raden Wijaya', 'Arya Wiraraja', 'Ranggalawe', 'Lembu Sora', 'Nambi', 'Kebo Anabrang', 'Arya Tadah', 'Gagak Sali', 'Tuan Ismail', 'Hang Tuah', 'Hang Jebat', 'Tun Perak', 'Bendahara Seri', 'Panji Laras', 'Jaka Tingkir', 'Arya Penangsang', 'Patih Udara'],
  tenggara: ['Phraya Chakri', 'Khun Luang', 'Phra Ramesuan', 'Minye Kyawswa', 'Smim Byat Za', 'Lagun Ein', 'Lê Lợi', 'Nguyễn Trãi', 'Trần Nguyên Hãn', 'Đinh Lễ', 'Phraya Sri', 'Okya Chakri', 'Thado', 'Minkhaung', 'Nanda Thingyan', 'Khun Pha', 'Hồ Nguyên Trừng', 'Lý Triện', 'Chao Phraya Kosa', 'Byat Za'],
  tiongkok: ['Zhu Neng', 'Zhang Fu', 'Mu Sheng', 'Qiu Fu', 'Wang Zhen', 'Li Jinglong', 'Tan Yuan', 'Chen Xuan', 'Liu Rong', 'Shi Heng', 'Yu Qian', 'Fang Zhi', 'Xu Da', 'Deng Yu', 'Fu Youde', 'Lan Yu', 'Geng Bingwen', 'Guo Ying', 'Song Sheng', 'Hou Xian'],
  korea: ['Choe Yun-deok', 'Yi Jong-mu', 'Kim Jong-seo', 'Ha Gyeong-bok', 'Yi Ji-ran', 'Choe Mu-seon', 'Jeong Ji', 'Bak Seo', 'Gang Sun', 'Yi Seok', 'Kim Seung-gyu', 'Nam Eun', 'Yu Jeong-hyeon', 'Choe Yeong', 'Yun Hoe', 'Hwang Hui', 'Jo Mal-saeng', 'Yi Il', 'Gwon Hong', 'Shin Rip'],
  jepang: ['Hosokawa Mitsumoto', 'Ōuchi Moriharu', 'Shiba Yoshimasa', 'Hatakeyama Mitsuie', 'Yamana Tokihiro', 'Akamatsu Mitsusuke', 'Imagawa Ryōshun', 'Takeda Nobumitsu', 'Uesugi Norizane', 'Kusunoki Masanori', 'Isshiki Mitsunori', 'Toki Yoriyasu', 'Shimazu Hisatoyo', 'Ōtomo Chikayo', 'Kikuchi Kanetomo', 'Sasaki Takauji', 'Kyōgoku Takamitsu', 'Rokkaku Mitsutaka', 'Asakura Toshikage', 'Miura Tokitaka'],
  india: ['Harihara', 'Bukka', 'Deva Raya', 'Lakkanna Dandesa', 'Mallappa Odeya', 'Firuz Khan', 'Mahmud Gawan', 'Khalaf Hasan', 'Malik Ahmad', 'Yusuf Adil', 'Fath Ullah', 'Sayyid Khizr', 'Iqbal Khan', 'Mallu Khan', 'Rana Lakha', 'Rao Chunda', 'Kapilendra', 'Anavema', 'Singhabhupala', 'Raja Ganesha'],
  persia: ['Shah Rukh', 'Khalil Sultan', 'Pir Muhammad', 'Ulugh Beg', 'Iskandar Sultan', 'Baysunghur', 'Shaykh Nur ad-Din', 'Amir Khudaydad', 'Jahan Shah', 'Shah Malik', 'Amir Sulayman', 'Mirza Umar', 'Sayyid Ahmad', 'Babur', 'Humayun', 'Bayram Khan', 'Mir Alishir', 'Husayn Bayqara', 'Abu Said', 'Amir Chakmak'],
  stepa: ['Örüg Temür', 'Arughtai', 'Mahmud Taishi', 'Toghan', 'Esen Taishi', 'Öljei Temür', 'Delbeg', 'Adai', 'Bunyashiri', 'Taisun', 'Altan', 'Batu Möngke', 'Ismail Taishi', 'Beg Arslan', 'Mönke Temür', 'Ahmad Alak', 'Yunus Khan', 'Uways Khan', 'Barak Khan', 'Abul Khayr'],
  portugal: ['Fernão Pires de Andrade', 'Rui de Brito Patalim', 'António de Abreu', 'Francisco Serrão', 'Aires Pereira de Berredo', 'Duarte da Silva', 'Jorge Nunes de Leão', 'Dinis Fernandes de Melo', 'Simão Afonso Bisagudo', 'Gaspar de Paiva', 'Pêro de Alpoim', 'Jorge Botelho', 'João Lopes de Alvim', 'Garcia de Sá', 'Jorge de Albuquerque', 'Pêro Mascarenhas', 'Lopo de Azevedo', 'Martim Afonso de Sousa'],
};

for (const f in FACTIONS) if (FACTIONS[f].difficulty) FACTIONS[f].diffKey = FACTIONS[f].difficulty.toLowerCase();
if (LANG === 'en') {
  localize(CULTURES, CULTURES_EN); localize(RELIGIONS, RELIGIONS_EN); localize(FACTIONS, FACTIONS_EN);
  for (const f in FACTIONS) if (FACTIONS[f].difficulty) FACTIONS[f].difficulty = DIFF_EN[FACTIONS[f].difficulty] || FACTIONS[f].difficulty;
}
REFS.fac = v => FACTIONS[v.fac]?.name || '';
REFS.cul = v => v.cul === 'nusantara' ? CULTURES.nusantara.name : (CULTURES[v.cul]?.name || '');

// ---------- faction traits (data-driven) ----------
// bonuses / malus are effect sets (see data/traits.js); every effect is read through factionMods().
// name: the trait's title, shown with the list of its effects.
const FT = (name, bonuses, malus = {}) => ({ name: { id: name[0], en: name[1] }, bonuses, malus });
export const FACTION_TRAITS = {
  majapahit: FT(['Armada Jung & Cetbang', 'Junk Fleets & Cetbang'], { seaRange: 1, portIncome: 0.15, vassalTax: 0.2, artCost: -0.25, cetbang: 1 }, { research: -0.1 }),
  malaka: FT(['Bandar Selat', 'Port of the Strait'], { portIncome: 0.5, tradeIncome: 0.3, diplo: 10 }, { unitCost: 0.1 }),
  ayutthaya: FT(['Lumbung Padi & Gajah Raja', 'Rice Bowl & Royal Elephants'], { sawahIncome: 0.15, eleMor: 8 }, { seaRange: -1 }),
  daiviet: FT(['Benteng Rimba', 'Jungle Fortress'], { forestMor: 10, forestAtk: 4, gunAcc: 0.15 }, { diplo: -10 }),
  ava: FT(['Wajib Militer', 'Levy Rolls'], { levyCost: -0.2, replen: 0.25 }, { corruption: 0.05 }),
  ming: FT(['Kekaisaran Langit', 'Celestial Empire'], { tribute: 60, garrison: 0.25, gunAcc: 0.1 }, { corruption: 0.18 }),
  joseon: FT(['Akademi & Busur Komposit', 'Academy & Composite Bow'], { research: 0.25, acc: 0.1 }, { income: -0.05 }),
  ashikaga: FT(['Kehormatan Samurai', 'Samurai Honour'], { mor: 5, bodyguard: 6 }, { order: -1 }),
  timuriyah: FT(['Warisan Timur', 'Legacy of Timur'], { chg: 8, cavAtk: 4, siegeDmg: 0.25 }, { order: -1 }),
  mongol: FT(['Ordu Pengembara', 'Nomad Horde'], { mountedMoves: 1, steppeStride: 1, harcherAcc: 0.1 }, { research: -0.25, buildCost: 0.15 }),
  vijayanagara: FT(['Kota Kemenangan', 'City of Victory'], { garrison: 0.3, wallHp: 0.4, defendMor: 8, gemIncome: 0.6 }, { seaRange: -1 }),
  bahmani: FT(['Kavaleri Afaqi', 'Afaqi Horse'], { mercCost: -0.25, cavAtk: 2 }, { order: -1 }),
  // event factions
  demak: FT(['Bandar Pesisir Demak', 'Ports of the Demak Coast'], { seaRange: 1, order: 1, portIncome: 0.15 }),
  mughal: FT(['Meriam & Tulughma', 'Guns & Tulughma'], { gunAcc: 0.2, siegeDmg: 0.2, chg: 6 }, { order: -1 }),
  hosokawa: FT(['Kapal Kangō', 'Kangō Ships'], { tradeIncome: 0.25, mor: 3 }),
  yamana: FT(['Tuan Sebelas Provinsi', 'Lord of Eleven Provinces'], { garrison: 0.2, mor: 3 }),
  // minor factions
  sunda: FT(['Dataran Tinggi Pasundan', 'Sundanese Highlands'], { forestMor: 6, defendMor: 4 }),
  pagaruyung: FT(['Emas Minangkabau', 'Minangkabau Gold'], { gemIncome: 0.4 }),
  pasai: FT(['Bandar Lada', 'Pepper Port'], { tradeIncome: 0.25 }),
  daha: FT(['Berlian Kalimantan', 'Bornean Diamonds'], { gemIncome: 0.3, order: 1 }),
  kutai: FT(['Pedalaman Mahakam', 'Mahakam Interior'], { forestMor: 6, forestAtk: 3 }),
  brunei: FT(['Bandar Kalimantan Utara', 'North Borneo Harbour'], { portIncome: 0.25 }),
  gowa: FT(['Pelaut Bugis-Makassar', 'Bugis-Makassar Sailors'], { seaRange: 1, coastMor: 5 }),
  ternate: FT(['Pulau Cengkih', 'Clove Island'], { resIncome: 0.4 }),
  tondo: FT(['Pasar Manila', 'Manila Market'], { tradeIncome: 0.2 }),
  sulu: FT(['Perompak Laut Sulu', 'Sulu Sea Raiders'], { seaRange: 1, mor: 3 }),
  lanka: FT(['Kayu Manis & Permata', 'Cinnamon & Gems'], { resIncome: 0.3 }),
  lanna: FT(['Kerajaan Sejuta Sawah', 'Kingdom of a Million Fields'], { forestMor: 6, sawahIncome: 0.1 }),
  khmer: FT(['Warisan Angkor', 'Angkorian Heritage'], { sawahIncome: 0.1, eleMor: 6 }),
  champa: FT(['Pelaut Cham', 'Cham Seafarers'], { seaRange: 1, mor: 3 }),
  lanxang: FT(['Negeri Sejuta Gajah', 'Land of a Million Elephants'], { eleMor: 8 }),
  arakan: FT(['Pesisir Teluk Benggala', 'Bay of Bengal Coast'], { seaRange: 1, portIncome: 0.15 }),
  hanthawaddy: FT(['Pelabuhan Pegu', 'Port of Pegu'], { portIncome: 0.2, def: 2 }),
  jurchen: FT(['Pemburu Hutan Manchuria', 'Manchurian Hunters'], { chg: 4, forestMor: 4 }),
  ryukyu: FT(['Jembatan Bangsa-Bangsa', 'Bridge of Nations'], { tradeIncome: 0.3 }),
  oirat: FT(['Empat Oirat', 'Four Oirat'], { harcherAcc: 0.1, chg: 4 }),
  moghulistan: FT(['Khan Chagatai', 'Chagatai Khans'], { cavAtk: 3 }),
  tibet: FT(['Biara di Atap Dunia', 'Monasteries on the Roof of the World'], { wibawa: 1, defendMor: 6 }),
  ulusjochi: FT(['Gerombolan Emas', 'Golden Horde'], { chg: 4, horseUpkeep: -0.1 }),
  hormuz: FT(['Gerbang Teluk Persia', 'Gate of the Persian Gulf'], { portIncome: 0.4 }),
  delhi: FT(['Takhta Delhi', 'Throne of Delhi'], { cavAtk: 3 }, { order: -1 }),
  kashmir: FT(['Lembah Bertembok Gunung', 'Mountain-Walled Valley'], { defendMor: 6 }),
  jaunpur: FT(['Shiraz dari Timur', 'Shiraz of the East'], { research: 0.15 }),
  nepal: FT(['Benteng Himalaya', 'Himalayan Fortress'], { defendMor: 8 }),
  bengala: FT(['Delta Gangga', 'Ganges Delta'], { sawahIncome: 0.15 }),
  ahom: FT(['Penjaga Brahmaputra', 'Brahmaputra Guardians'], { forestMor: 8 }),
  orissa: FT(['Gajah Gajapati', 'Gajapati Elephants'], { eleMor: 6 }),
  gond: FT(['Raja-Raja Hutan', 'Forest Kings'], { forestMor: 8 }),
  malwa: FT(['Mandu yang Megah', 'Splendid Mandu'], { buildCost: -0.1 }),
  mewar: FT(['Rajput Sisodia', 'Sisodia Rajputs'], { mor: 6 }),
  sindh: FT(['Muara Indus', 'Indus Delta'], { tradeIncome: 0.15 }),
  gujarat: FT(['Pedagang Gujarat', 'Gujarati Merchants'], { portIncome: 0.3 }),
  velama: FT(['Benteng Telingana', 'Telangana Forts'], { defendMor: 6 }),
  reddi: FT(['Sawah Godavari', 'Godavari Paddies'], { sawahIncome: 0.1 }),
  zamorin: FT(['Raja Laut Malabar', 'Sea King of Malabar'], { portIncome: 0.35 }),
  portugis: FT(['Carreira da Índia', 'Carreira da Índia'], { seaRange: 2, gunAcc: 0.15, portIncome: 0.25, garrison: 0.25 }, { replen: -0.25, order: -2 }),
};
// Every faction of a culture shares these.
export const CULTURE_TRAITS = { stepa: { horseUpkeep: -0.35 } };
const MODS = {};
// All effects of a faction (culture + bonuses + malus), cached. Unknown keys read as 0.
export function factionMods(f) {
  if (MODS[f]) return MODS[f];
  const F = FACTIONS[f] || {}; const t = FACTION_TRAITS[f] || {};
  const m = { ...(CULTURE_TRAITS[F.culture] || {}) };
  for (const src of [t.bonuses, t.malus]) for (const k in src || {}) m[k] = (m[k] || 0) + src[k];
  return (MODS[f] = m);
}
export const fmod = (f, k) => factionMods(f)[k] || 0;
for (const f in FACTION_TRAITS) if (FACTIONS[f]) FACTIONS[f].traits = FACTION_TRAITS[f];
