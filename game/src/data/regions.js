// Recruitment regions: every province belongs to one region with its own signature troops.
// Whoever holds the province can raise them (Rome II style), so conquest widens a kingdom's roster.
import { L } from '../i18n/index.js';

const R = (name, en, culture, color, provinces) => ({ name: { id: name, en }, culture, color, provinces });
export const REGIONS = {
  jawa: R('Jawa', 'Java', 'nusantara', '#c0583c', ['trowulan', 'jawatengah', 'blambangan', 'sunda']),
  bali: R('Bali & Nusa Tenggara', 'Bali & Lesser Sunda', 'nusantara', '#d98b4a', ['bali', 'nusatenggara', 'timor']),
  sumatra: R('Sumatra', 'Sumatra', 'nusantara', '#8c9a3c', ['pagaruyung', 'palembang', 'pasai']),
  semenanjung: R('Semenanjung Melayu', 'Malay Peninsula', 'nusantara', '#3c8c6a', ['malaka', 'pahang', 'pattani']),
  kalimantan: R('Kalimantan', 'Borneo', 'nusantara', '#5a7a3a', ['tanjungpura', 'daha', 'kutai', 'brunei']),
  sulawesi: R('Sulawesi', 'Sulawesi', 'nusantara', '#a0724a', ['gowa', 'gorontalo']),
  maluku: R('Maluku', 'Moluccas', 'nusantara', '#6a5aa0', ['ternate', 'banda']),
  filipina: R('Kepulauan Filipina', 'Philippine Islands', 'nusantara', '#4a8aa0', ['tondo', 'visayas', 'sulu']),
  lanka: R('Sri Lanka', 'Sri Lanka', 'india', '#c0a050', ['lanka']),
  siam: R('Siam', 'Siam', 'tenggara', '#d0802a', ['ayutthaya', 'sukhothai', 'korat', 'tenasserim', 'nakhon']),
  lanna: R('Lanna & Lan Xang', 'Lanna & Lan Xang', 'tenggara', '#9a6a4a', ['lanna', 'luangprabang', 'vientiane']),
  khmer: R('Kamboja', 'Cambodia', 'tenggara', '#5a9a6a', ['khmer', 'mekong']),
  champa: R('Champa', 'Champa', 'tenggara', '#7aa0c8', ['vijaya', 'panduranga']),
  daiviet: R('Đại Việt', 'Đại Việt', 'tenggara', '#8a4aa0', ['thanglong', 'thanhhoa', 'thuanhoa']),
  burma: R('Burma Hulu', 'Upper Burma', 'tenggara', '#3a8a7a', ['inwa', 'prome', 'mogaung']),
  shan: R('Negeri Shan', 'Shan States', 'tenggara', '#7a8a3a', ['shan']),
  mon: R('Arakan & Pegu', 'Arakan & Pegu', 'tenggara', '#4a6ac0', ['arakan', 'pegu', 'martaban']),
  cnselatan: R('Tiongkok Selatan', 'South China', 'tiongkok', '#d0a020', ['nanjing', 'zhejiang', 'fujian', 'guangdong', 'guangxi', 'jiangxi', 'huguang', 'hainan']),
  cnutara: R('Tiongkok Utara', 'North China', 'tiongkok', '#b08a30', ['beiping', 'henan', 'shandong', 'shanxi', 'shaanxi', 'liaodong']),
  cnbarat: R('Tiongkok Barat Daya', 'Southwest China', 'tiongkok', '#a07a40', ['sichuan', 'yunnan', 'guizhou', 'gansu']),
  manchuria: R('Manchuria', 'Manchuria', 'stepa', '#6a8ab0', ['jianzhou', 'haixi']),
  korea: R('Semenanjung Korea', 'Korean Peninsula', 'korea', '#4aa0d8', ['hanseong', 'gyeongsang', 'jeolla', 'pyongan', 'hamgyong']),
  jpbarat: R('Jepang Barat', 'Western Japan', 'jepang', '#d0706a', ['kyoto', 'chugoku', 'shikoku', 'kyushu']),
  jptimur: R('Jepang Timur', 'Eastern Japan', 'jepang', '#b05a7a', ['kanto', 'tohoku', 'chubu']),
  ryukyu: R('Ryūkyū', 'Ryūkyū', 'jepang', '#c0a0c8', ['ryukyu']),
  mongolia: R('Mongolia', 'Mongolia', 'stepa', '#8a5a2a', ['karakorum', 'kherlen', 'gobi', 'ordos']),
  oirat: R('Oirat & Jungaria', 'Oirat & Dzungaria', 'stepa', '#c8a040', ['khovd', 'jungaria']),
  turkestan: R('Turkestan Timur', 'Eastern Turkestan', 'stepa', '#8a5aa0', ['almaliq', 'balkhash', 'kashgar', 'khotan', 'turpan', 'hami']),
  tibet: R('Tibet', 'Tibet', 'stepa', '#6a4a8a', ['lhasa', 'kham', 'amdo']),
  kipchak: R('Padang Kipchak', 'Kipchak Steppe', 'stepa', '#a09a50', ['saryarka', 'kipchak']),
  transoxiana: R('Transoxiana', 'Transoxiana', 'persia', '#2a6a9a', ['samarkand', 'bukhara', 'tashkent', 'fergana', 'khwarazm', 'balkh']),
  iran: R('Iran Timur', 'Eastern Iran', 'persia', '#4a8ac0', ['herat', 'khorasan', 'mazandaran', 'kerman', 'hormuz']),
  afghan: R('Afganistan', 'Afghanistan', 'persia', '#8a7a5a', ['kabul', 'kandahar', 'multan']),
  hindustan: R('Hindustan', 'Hindustan', 'india', '#7ab06a', ['delhi', 'lahore', 'jaunpur', 'bihar']),
  rajputana: R('Rajputana & Gujarat', 'Rajputana & Gujarat', 'india', '#d8a060', ['mewar', 'malwa', 'sindh', 'gujarat']),
  himalaya: R('Himalaya', 'Himalaya', 'india', '#5ab0a0', ['kashmir', 'nepal']),
  bengala: R('Bengala & Assam', 'Bengal & Assam', 'india', '#3a6aa0', ['gaur', 'chittagong', 'kamarupa']),
  odisha: R('Odisha & Gondwana', 'Odisha & Gondwana', 'india', '#6a4a8a', ['odisha', 'gondwana']),
  dekkan: R('Dekkan', 'Deccan', 'india', '#4aa070', ['daulatabad', 'berar', 'gulbarga', 'konkan', 'telingana', 'kondavidu']),
  karnataka: R('Karnataka & Tamil', 'Karnataka & Tamil', 'india', '#b0306a', ['vijayanagara', 'kanara', 'mysore', 'kanchi', 'madurai']),
  malabar: R('Malabar', 'Malabar', 'india', '#c08a3a', ['kozhikode']),
};
export const PROV_REGION = {};
for (const r in REGIONS) for (const p of REGIONS[r].provinces) PROV_REGION[p] = r;
export const regionName = r => L(REGIONS[r]?.name);

// Ports on a great sea lane earn more (share of port income).
export const PORT_BONUS = { malaka: 0.4 };
