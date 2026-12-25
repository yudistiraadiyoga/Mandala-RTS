// Siapa memakai wajah, topi, dan busana apa di potret 3D. Dipakai dua pihak: game merakit potretnya (render3d/portrait.js), dan
// scripts/build-models.mjs mengirim daftar wajah dari sini ke Blender (tools/blender/build_faces.py).
// Hampir semua tokoh ini tidak punya potret sezaman yang bisa ditiru, jadi wajahnya rekaan menurut zaman, usia, dan kawasan.
import { FIGURES } from './figures.js';
import { FACTIONS } from './factions.js';

const FACE = { nusantara: 'nusantara', tenggara: 'tenggara', tiongkok: 'asia_timur', korea: 'asia_timur', jepang: 'asia_timur', stepa: 'stepa', india: 'asia_selatan', persia: 'persia_turkik', portugal: 'eropa' };
const FACE_OF = { daiviet: 'asia_timur', delhi: 'persia_turkik' }; // wajah istananya lain dari budayanya
const DRESS_OF = { daiviet: 'tiongkok' }; // busana istananya mengikuti budaya lain

// Usia 0 muda .. 1 tua, lalu kumis, janggut, dan kekhasan lain. Yang tidak tertulis mengikuti aturan di bawah.
const M = (age, moustache = 0, beard = 0, o) => ({ age, moustache, beard, ...o });
const PEOPLE = {
  wikramawardhana: M(.65, .8, .35), suhita: M(.2), kertawijaya: M(.55, .6), rajasawardhana: M(.45, .4), girisawardhana: M(.35), singhawikramawardhana: M(.5, .7, .4), girindrawardhana: M(.4, .8), radengajah: M(.35, .9, 0, { scar: .1 }),
  parameswara: M(.6, .6, .3, { hat: 'makuta', body: 'istana_nusantara' }), tunperak: M(.7, .7, .6), hangtuah: M(.35, .9, 0, { hat: 'tengkolok', body: 'istana_melayu' }), mahmudshah: M(.4, .7, .4),
  trailokanat: M(.4), hoquyly: M(.8, .7, .9), leloi: M(.5, .8, .7), nguyentrai: M(.6, .6, .8), lenhantong: M(0), lethanhtong: M(.35, .4, .3), lehientong: M(.4, .4, .3), minyekyawswa: M(.1, .5),
  yongle: M(.6, 1, 1), hongxi: M(.55, .8, .6, { width: 1.08, jaw: 1.12 }), xuande: M(.35, .8, .8), zhengtong: M(.0), jingtai: M(.25, .4), tianshun: M(.3, .6, .4), chenghua: M(.3, .6, .4), hongzhi: M(.3, .6, .5), zhengde: M(.1, .3), jiajing: M(.4, .7, .7),
  zhenghe: M(.5, 0, 0, { hat: 'wushamao', body: 'istana_tiongkok', stubble: 0, width: 1.05 }), zhangfu: M(.5, .9, .7), musheng: M(.55, .8, .6), yuqian: M(.6, .8, .8), wangyangming: M(.6, .7, .9, { hat: 'wushamao', body: 'istana_tiongkok' }), yangshiqi: M(.8, .7, 1),
  taejong: M(.6, .8, .7), sejong: M(.45, .7, .6, { width: 1.04 }), munjong: M(.35, .7, .7), danjong: M(0), sejo: M(.5, .8, .5), yejong: M(.05), seongjong: M(.3, .5, .3), yeonsangun: M(.2, .3), jungjong: M(.4, .6, .4), kimjongseo: M(.75, .8, .9), choeyundeok: M(.6, .8, .6), hwanghui: M(.95, .7, .9), jangyeongsil: M(.4, .5, .2),
  yoshimitsu: M(.6, .6, .5, { hat: 'gundul' }), yoshimochi: M(.4, .5, .3), yoshikazu: M(0, 0, 0, { stubble: 0 }), yoshinori: M(.45, .7, .2), yoshikatsu: M(0, 0, 0, { stubble: 0 }), yoshimasa: M(.4, .5, .4), yoshihisa: M(.1), mitsumoto: M(.4, .6), mitsuie: M(.6, .8, .6), mitsusuke: M(.55, .9, .3, { scar: .4 }), zeami: M(.6, 0, .3), sesshu: M(.85, .3, .5, { hat: 'gundul', body: 'rahib' }),
  katsumoto: M(.4, .6, .3), masamoto: M(.35), sozen: M(.75, .8, .5, { hat: 'gundul', scar: .6 }),
  shahrukh: M(.65, .9, 1), ulughbeg: M(.5, .8, .7), gawharshad: M(.35), baysunghur: M(.2, .5, .2), husaynbayqara: M(.6, .9, .7), alishir: M(.6, .8, .8), khalilsultan: M(.15, .5, .1), babur: M(.35, .7, .6), humayun: M(.35, .8, .5),
  orugtemur: M(.5, .7, .3), taisun: M(.35, .6, .2), dayan: M(.35, .7, .3), arughtai: M(.6, .8, .5, { scar: .2 }), mandukhai: M(.25), toghon: M(.6, .8, .5), esen: M(.4, .8, .3, { scar: .5 }),
  devaraya2: M(.4, .9), krishnadevaraya: M(.4, 1), lakkanna: M(.55, 1, .4, { scar: .3 }), timmarusu: M(.8, .8, .8), virupaksha2: M(.4, .6),
  firuzshah: M(.6, .8, .9), ahmadshah1: M(.65, .8, 1), humayunshah: M(.35, .8, .4), nizamshah: M(0), muhammadshah3: M(.05, .3), khalafhasan: M(.5, .8, .8, { region: 'persia_turkik' }), mahmudgawan: M(.8, .8, 1, { region: 'persia_turkik' }), yusufadil: M(.45, .9, .6, { region: 'persia_turkik' }),
  siliwangi: M(.45, .9, .3), wastukancana: M(.75, .7, .7), shinsawbu: M(.55), dhammazedi: M(.6), razadarit: M(.45, .6), tilokaraj: M(.5, .4), begada: M(.55, 1, .9), ranasanga: M(.5, 1, .7, { scar: .3 }), ranakumbha: M(.45, 1, .5), zainulabidin: M(.55, .8, .8),
  parakramabahu6: M(.55, .7, .3), radenpatah: M(.5, .6, .5), patiunus: M(.25, .5, .1), trenggana: M(.4, .6, .3),
  manuel1: M(.45, .5, .4), joao3: M(.3, .8, .7), albuquerque: M(.75, .9, 1, { hat: 'gorro_bulu', body: 'istana_portugal' }), // Albuquerque: janggut panjang, pakaian hitam Ordo Santiago
};
// Nama agen perempuan di data/agents.js.
const WOMEN = new Set(['Nyai Rara Sekar', 'Dang Cempaka', 'Ni Wayan Sari', 'Dayang Seri', 'Mae Kham', 'Ma Nyein', 'Trần Thị Mai', 'Mei Lan', 'Wu Lian', 'Oh Rin', 'Shin Ok', 'Jang Hwa', 'Ayame', 'Okiku', 'Osen', 'Lakkamma', 'Nur Bibi', 'Devaki', 'Shirin', 'Gulnar', 'Mahin', 'Altani', 'Sarnai', 'Saran']);

const RULER = { nusantara: 'makuta', tenggara: 'chada_raja', tiongkok: 'yishan', korea: 'ikseon', jepang: 'eboshi', india: 'kulla', persia: 'taj', stepa: 'bulu_raja', portugal: 'gorro_bulu' };
const COURTIER = { nusantara: 'ikat', tenggara: 'ikat', tiongkok: 'wushamao', korea: 'wushamao', jepang: 'eboshi', india: 'serban_faksi', persia: 'serban', stepa: 'bulu', portugal: 'gorro_bulu' };
const GENERAL = { nusantara: 'jamang', tenggara: 'chada', tiongkok: 'helm_raja_timur', korea: 'helm_raja_timur', jepang: 'kabuto', india: 'khud', persia: 'khud_emas', stepa: 'helm_mongol', portugal: 'celada' };
const COMMON = { nusantara: 'ikat', tenggara: 'ikat', tiongkok: 'topi_bambu', korea: 'jeonrip', jepang: 'ikat', india: 'serban_putih', persia: 'serban', stepa: 'bulu', portugal: 'gorro' };
const QUEEN = { nusantara: 'bhre', tenggara: 'bhre', tiongkok: 'gache', korea: 'gache', jepang: 'gelung', india: 'kerudung_ratu', persia: 'kerudung_ratu', stepa: 'boqta', portugal: 'kerudung_ratu' };
const WOMAN = { ...QUEEN, nusantara: 'gelung', tenggara: 'gelung', stepa: 'bulu' };
const GOWN = { nusantara: 'ratu_nusantara', tenggara: 'ratu_tenggara', tiongkok: 'ratu_timur', korea: 'ratu_timur', jepang: 'istana_jepang', india: 'ratu_india', persia: 'ratu_india', stepa: 'ratu_stepa', portugal: 'ratu_portugal' };
const TEACHER = { islam: 'serban_putih', theravada: 'gundul', mahayana: 'gundul', shinto: 'eboshi', stepa: 'gundul', hindubuddha: 'ikat_putih', kristen: 'tonsur' };

export const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const roll = (id, k) => (hash(id + ':' + k) % 1000) / 1000;
const placeOf = (faction, home) => { const F = FACTIONS[faction], real = F.culture || home || 'nusantara'; return { real, culture: DRESS_OF[faction] || real, region: FACE_OF[faction] || FACE[real], islam: F.religion === 'islam', religion: F.religion }; };
const robe = ({ culture, islam }) => culture === 'nusantara' && islam ? 'istana_melayu' : `istana_${culture}`;
const crown = ({ culture, islam }) => islam && culture === 'nusantara' ? 'tengkolok' : islam && culture === 'india' ? 'serban_raja' : culture === 'india' && !islam ? RULER.india : RULER[culture];
const hairy = { islam: [1, .8], india: [1, .3], tiongkok: [.7, .6], korea: [.7, .5], jepang: [.6, .3], stepa: [.8, .35], persia: [1, .7], nusantara: [.8, .25], tenggara: [.5, .1], portugal: [.9, .75] };

// Wajah seseorang yang tidak punya catatan: usia dan rambut muka dari namanya, jadi selalu sama.
function plain(id, place) {
  const [m, b] = hairy[place.islam ? 'islam' : place.culture], age = .25 + .45 * roll(id, 'usia');
  return M(age, roll(id, 'kumis') < m ? .5 + .4 * roll(id, 'tebal') : 0, roll(id, 'janggut') < b * (.6 + age * .6) ? .4 + .5 * roll(id, 'lebat') : 0);
}
// Janggut yang cukup lebat punya bentuk sendiri di luar tekstur kulit.
const beardShape = (f, culture) => f.beard < .5 ? null : ['tiongkok', 'korea', 'jepang'].includes(culture) ? 'panjang' : f.beard < .75 ? 'pendek' : 'penuh';

function figure(faction, x) {
  const place = placeOf(faction), { hat, body, region, ...own } = PEOPLE[x.id] || {}, face = x.female ? { age: own.age ?? .3, moustache: 0, beard: 0, female: true } : own.age === undefined ? { ...plain(x.id, place), ...own } : own, soldier = x.gen && !x.reign;
  const dress = x.female ? [QUEEN[place.culture], GOWN[place.culture]] : soldier ? [GENERAL[place.culture], `zirah_${place.culture}`] : [x.reign ? crown(place) : place.islam && place.culture === 'nusantara' ? 'tengkolok' : place.islam ? 'serban' : COURTIER[place.culture], robe(place)];
  return { key: x.id, strip: `potret-${faction}`, region: region || place.region, face, hat: hat || dress[0], body: body || dress[1], beard: beardShape(face, place.culture) };
}
export const MEN = 8, LADIES = 3; // wajah umum tiap budaya, untuk panglima dan agen tanpa catatan sejarah
function common(culture, i) {
  const id = `umum_${culture}_${i}`, female = i >= MEN, place = { culture, region: FACE[culture], islam: culture === 'persia' };
  return { key: id, strip: `potret-umum-${culture}`, region: place.region, face: female ? { age: [.1, .3, .6][i - MEN], moustache: 0, beard: 0, female: true } : { ...plain(id, place), age: [.2, .3, .4, .5, .6, .75, .35, .55][i] } };
}
// Semua wajah yang harus ada di berkas: 164 tokoh, lalu wajah umum.
export function allFaces() { return [...Object.entries(FIGURES).flatMap(([f, l]) => l.map(x => figure(f, x))), ...Object.keys(FACE).flatMap(c => Array.from({ length: MEN + LADIES }, (_, i) => common(c, i)))]; }

const byId = new Map(); for (const [f, l] of Object.entries(FIGURES)) l.forEach((x, index) => byId.set(x.id, () => ({ ...figure(f, x), index })));
// `culture` hanya perlu untuk pemberontak, yang kerajaannya tidak punya budaya sendiri.
// Rupa siapa pun di layar: { key, strip, index, hat, body, beard }; `index` = urutan wajahnya di berkas strip. `kind` = jenis agen, atau kosong untuk panglima.
export function faceOf({ name, faction, fig = null, kind = null, culture: home = null }) {
  if (fig && byId.has(fig)) return byId.get(fig)();
  const place = placeOf(faction, home), { culture, real } = place, woman = WOMEN.has(name), h = hash(name), index = woman ? MEN + h % LADIES : h % MEN, look = common(real, index), out = { ...look, index, beard: beardShape(look.face, culture) };
  if (woman) return { ...out, hat: WOMAN[culture], body: GOWN[culture] };
  if (!kind) return { ...out, hat: GENERAL[culture], body: `zirah_${culture}` };
  if (kind === 'pemuka') { const hat = TEACHER[place.religion] || COURTIER[culture]; return { ...out, hat, body: hat === 'gundul' ? 'rahib' : hat === 'tonsur' ? 'rahib_fransiskan' : robe(place) }; }
  if (kind === 'telik') return { ...out, hat: COMMON[culture], body: `rakyat_${culture}` };
  return { ...out, hat: place.islam && culture !== 'nusantara' ? 'serban' : kind === 'duta' ? COURTIER[culture] : COMMON[culture], body: robe(place) };
}
