// Rupa 3D tiap unit: potongan mana dari prajurit.glb yang dipakai, wajah kawasan mana, dan himpunan gerak mana.
// Nama potongan sama dengan tools/blender/kit_gen.py. Tidak ada DOM dan tidak ada Three.js di sini, jadi bisa diuji di Node.
export const REGIONS = ['nusantara', 'tenggara', 'asia_timur', 'stepa', 'asia_selatan', 'persia_turkik', 'eropa']; // urutan REGIONS di build_kit.py
// Himpunan gerak, urutannya sama dengan SETS di poses.py dan enum Set di crates/mandala-sim/src/theatre.rs.
export const SETS = ['tombak', 'galah', 'pedangperisai', 'pedang', 'katana', 'ganda', 'busur', 'senapan', 'sumpit', 'lembing', 'awak', 'kudatombak', 'kudapedang', 'kudapanah', 'gajah', 'meriam', 'manjanik'];

const FACE = { nusantara: 'nusantara', tenggara: 'tenggara', tiongkok: 'asia_timur', korea: 'asia_timur', jepang: 'asia_timur', stepa: 'stepa', india: 'asia_selatan', persia: 'persia_turkik', portugal: 'eropa' };
const FACE_OF = { turkestan: 'persia_turkik', kipchak: 'persia_turkik', transoxiana: 'persia_turkik', himalaya: 'stepa', daiviet: 'asia_timur', bengala: 'asia_selatan', cnbarat: 'tenggara' }; // daerah yang wajahnya lain dari budayanya
export const regionOf = d => FACE_OF[d.region] || FACE[d.culture] || 'nusantara';

// [tingkat 1, tingkat 2, tingkat 3]
const HATS = {
  nusantara: ['destar', 'destar', 'jamang'], tenggara: ['caping', 'topi_tembaga', 'chada'], tiongkok: ['topi_bambu', 'helm_ming', 'helm_istana'], korea: ['ikat_putih', 'jeonrip', 'helm_joseon'],
  jepang: ['hachimaki', 'kabuto', 'kabuto'], india: ['serban_putih', 'serban_faksi', 'khud'], persia: ['serban', 'khud_serban', 'khud'], stepa: ['bulu', 'helm_kulit', 'helm_mongol'], portugal: ['gorro', 'capacete', 'celada'],
};
const HAT_OF = { kalimantan: 'enggang', maluku: 'burung', filipina: 'ikat', daiviet: 'caping', cnbarat: 'ikat', champa: 'ikat', oirat: 'bulu', tibet: 'bulu_raja', ryukyu: 'ikat', malabar: 'ikat', turkestan: 'khud_serban', transoxiana: 'khud_serban', himalaya: 'bulu', rajputana: 'serban_faksi' };
const GENERAL_HAT = { nusantara: 'makuta', tenggara: 'chada', tiongkok: 'helm_raja_timur', korea: 'helm_raja_timur', jepang: 'kabuto', india: 'serban_raja', persia: 'khud_emas', stepa: 'bulu_raja', portugal: 'celada_emas' };
const BODY_OF = { kalimantan: 'dayak', maluku: 'pesisir', semenanjung: 'pesisir', sulawesi: 'pesisir', filipina: 'pesisir' };
const TAMENG = ['anyaman', 'anyaman', 'bundar']; // perisai Jawa menurut tingkat: anyaman rotan, lalu bundar merah berbenjol emas milik pengawal
const RIDERS = { nusantara: 'nusantara', tenggara: 'tenggara', india: 'india', persia: 'india' }; // awak gajah
const RIDER_FACE = { nusantara: 'nusantara', tenggara: 'tenggara', india: 'asia_selatan' };

// Senjata genggam menurut kelas, budaya, dan nama unit: [potongan senjata, himpunan gerak, boleh berperisai].
function armsOf(d) {
  const { id, cls, culture: c, tier = 1 } = d, east = c === 'tiongkok' || c === 'korea';
  if (cls === 'gun') return [(east && tier < 3) || /hoadong/.test(id) ? 'senapantangan' : 'istinggar', 'senapan'];
  if (cls === 'xbow') return ['busursilang', 'senapan'];
  if (cls === 'archer') return /sumpit/.test(id) ? ['sumpit', 'sumpit'] : /lembing|mlk_tombak/.test(id) ? ['lembing', 'lembing'] : [c === 'jepang' ? 'yumi' : c === 'nusantara' || c === 'tenggara' || c === 'india' ? 'busurpanjang' : 'komposit', 'busur'];
  if (cls === 'harcher') return [c === 'jepang' ? 'yumi' : 'komposit', 'kudapanah'];
  if (cls === 'cav' || cls === 'hcav') return /pengintai|jpw|bargir/.test(id) || (cls === 'cav' && tier < 2) ? [BLADE[c], 'kudapedang', true] : ['tombakkuda', 'kudatombak', true];
  if (cls === 'gen') return [BLADE[c], d.mount === 'horse' ? 'kudapedang' : 'pedang', true];
  if (cls === 'spear') {
    if (/biksu/.test(id)) return ['tongkat', 'galah'];
    if (/samuraitombak|shuri/.test(id)) return ['naginata', 'galah'];
    if (/thanhduc|jalapati/.test(id) || (c === 'tiongkok' && tier === 3)) return ['glaif', 'galah'];
    const pole = c === 'jepang' ? 'yari' : c === 'nusantara' || c === 'tenggara' ? 'tombak' : 'tombakpanjang';
    return [pole, d.shield ? 'tombak' : 'galah', true];
  }
  if (/pedangganda|krabi/.test(id)) return ['krabiganda', 'ganda'];
  if (/sohei/.test(id)) return ['naginata', 'galah'];
  if (c === 'jepang') return ['katana', 'katana'];
  const blade = /kampilan/.test(id) ? 'kampilan' : /dayak/.test(id) ? 'mandau' : /keris|hulubalang|moro|tubarani/.test(id) ? 'keris' : c === 'nusantara' || c === 'tenggara' || d.region === 'himalaya' ? 'parang' : BLADE[c];
  return [blade, d.shield ? 'pedangperisai' : 'pedang', true];
}
const BLADE = { nusantara: 'keris', tenggara: 'krabi1', tiongkok: 'dao', korea: 'dao', jepang: 'katana', india: 'talwar', persia: 'talwar', stepa: 'talwar', portugal: 'espada' };
const MACHINE = d => (/cetbang/.test(d.id) ? 'cetbang' : /hwacha/.test(d.id) ? 'hwacha' : /manjanik/.test(d.id) ? 'manjanik' : d.cls === 'rocket' ? 'roket' : d.culture === 'india' ? 'meriam_besar' : 'meriam');

function manOf(d, crew = false) {
  const c = d.culture, monk = /sohei|biksu/.test(d.id), gen = d.cls === 'gen', t = crew ? 1 : Math.min(3, Math.max(1, d.tier || 1));
  const body = monk ? (d.region === 'tibet' ? 'biksu_tibet' : 'biksu') : (t > 1 || BODY_OF[d.region] === 'dayak') && BODY_OF[d.region] || `${c}_${t}`;
  const hat = monk ? (c === 'jepang' ? 'kerudung' : 'gundul') : gen ? GENERAL_HAT[c] : !crew && HAT_OF[d.region] || (c === 'jepang' && d.id === 'reg_jpw_wako' ? 'ikat' : HATS[c][t - 1]);
  const [arms, set, shieldable] = crew ? ['galahpelantak', 'awak'] : armsOf(d), parts = [`badan_${body}`, `topi_${hat}`, `senjata_${arms === 'krabi1' ? 'dao' : arms}`];
  if (!crew && shieldable && d.shield) parts.push(`perisai_${d.shieldType === 'tameng' ? TAMENG[t - 1] : d.shieldType}`);
  if (gen) parts.push('tambahan_jubahpanglima'); else if (c === 'jepang' && t >= 2 && !monk && !crew) parts.push('tambahan_sashimono');
  if (!crew && d.mount === 'horse') parts.push('hewan_kuda', d.cls === 'hcav' || gen ? 'pelana_berat' : 'pelana_ringan');
  return { parts, set, region: regionOf(d), head: true, arrows: !!parts.find(p => p.startsWith('perisai_')) };
}

// Resep gambar satu unit: { man, machine }. `man` = prajurit, penunggang, gajah berawak, atau awak meriam; `machine` hanya untuk artileri.
export function look3d(d) {
  if (d.mount === 'ele') {
    const style = RIDERS[d.culture] || 'tenggara', armored = /zirah/.test(d.id) || (d.tier || 1) >= 3;
    return { man: { parts: ['hewan_gajah', `pelana_gajah${armored ? 1 : 0}${style}`, `awak_${d.cls === 'gen' && style !== 'nusantara' ? 'raja' : ''}${style}`], set: 'gajah', region: RIDER_FACE[style], head: false } };
  }
  if (d.mount === 'gun') { const m = MACHINE(d); return { man: manOf(d, true), machine: { parts: [`mesin_${m}`], set: m === 'manjanik' ? 'manjanik' : 'meriam', region: regionOf(d), head: false } }; }
  return { man: manOf(d) };
}
export const kindKey = (r, color) => `${r.parts.join()}|${r.set}|${r.region}|${color}`;

// Peluru yang dilepas unit ini, urutannya sama dengan enum Shot di crates/mandala-sim/src/theatre/missiles.rs.
export const SHOTS = ['panah', 'anaksumpit', 'lembing', 'anakpanahsilang', 'peluru', 'bola', 'roket', 'batu'];
export function shotOf(d) {
  if (!d.range) return -1;
  if (d.cls === 'gun') return 4; if (d.cls === 'xbow') return 3; if (d.cls === 'rocket') return 6;
  if (d.cls === 'art') return d.arc === 'flat' ? 5 : 7;
  const { set } = look3d(d).man; return set === 'sumpit' ? 1 : set === 'lembing' ? 2 : 0;
}
// Mata senjata: 0 tumpul, 1 tebas (bisa memutus), 2 tusuk (bisa tertinggal di badan).
export function bladeOf(look) {
  const w = look.parts.find(p => p.startsWith('senjata_')) || '';
  return /naginata|glaif|espada|dao|katana|talwar|kampilan|mandau|parang|krabi/.test(w) ? 1 : /tombak|yari/.test(w) ? 2 : 0;
}
