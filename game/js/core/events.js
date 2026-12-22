// Historical and random events. Events fire on conditions, not fixed dates.
import { T, M } from '../i18n.js';
import { PROV, PROV_IDS } from './world.js';
import { FACTIONS } from '../data/factions.js';
import { UNITS_BY_CULTURE } from '../data/units.js';
import * as R from './rules.js';
import * as D from './diplomacy.js';
import { createArmy, yearOf } from './state.js';
import { makeRng, clamp } from './util.js';

function popup(s, title, text, kind = 'event', fac = null) { s.popups.push({ title, text, kind, fac }); }
const involves = (s, ...fs) => fs.includes(s.player);
function rosterPick(culture, filter, n, rng) {
  const roster = UNITS_BY_CULTURE[culture].filter(filter);
  return Array.from({ length: n }, () => rng.pick(roster).id);
}
function spawnRebels(s, pid, size, label) {
  const culture = s.provinces[pid].culture || 'nusantara';
  const rng = makeRng(s.seed + s.turn * 13 + pid.length);
  const units = rosterPick(culture, u => u.tier <= 2 && !u.tech && u.cls !== 'art' && u.cls !== 'ele', size, rng);
  s.factions.rebels.alive = true;
  const a = createArmy(s, 'rebels', pid, units, rng);
  a.general.name = label || T("Pemimpin Pemberontak");
  a.culture = culture;
  return a;
}
export { spawnRebels };

const EVENTS = [
  {
    id: 'paregreg', when: s => s.turn === 0 && s.provinces.blambangan.owner === 'majapahit',
    fire(s) {
      spawnRebels(s, 'blambangan', 6, T("Bhre Wirabhumi"));
      if (involves(s, 'majapahit')) popup(s, T("Perang Paregreg"), T("Bhre Wirabhumi memimpin pemberontakan di Blambangan dan menolak tunduk pada Trowulan. Pasukannya akan menyerbu kota Blambangan pada akhir giliran ini. Kirim pasukan untuk memadamkannya, atau perkuat pertahanan kota."), 'war', 'majapahit');
    },
  },
  {
    id: 'timur', when: s => s.turn === 0 && s.factions.timuriyah.alive,
    fire(s) {
      for (const p of R.ownedProvinces(s, 'timuriyah')) s.provinces[p].orderMods.push({ text: T("Perang suksesi"), v: -3, turns: 8 });
      spawnRebels(s, 'khorasan', 5, T("Pir Muhammad"));
      if (involves(s, 'timuriyah')) popup(s, T("Wafatnya Sang Amir"), T("Timur wafat di Otrar. Para pangeran berebut takhta, dan Pir Muhammad mengangkat senjata di Khorasan. Ketertiban di seluruh kekaisaran turun selama 4 tahun."), 'war', 'timuriyah');
    },
  },
  {
    id: 'ming_daiviet', when: s => s.turn === 2 && s.factions.ming.alive && s.factions.daiviet.alive && !R.atWar(s, 'ming', 'daiviet') && s.player !== 'ming',
    fire(s) {
      D.declareWar(s, 'ming', 'daiviet');
      const rng = makeRng(s.seed + 2);
      createArmy(s, 'ming', 'guangxi', ['chn_tombak', 'chn_tombak', 'chn_perisai', 'chn_perisai', 'chn_busursilang', 'chn_busursilang', 'chn_senapan', 'chn_kav'], rng);
      if (involves(s, 'daiviet')) popup(s, T("Ming Menyerbu"), T("Kaisar Yongle menyatakan Dinasti Hồ tidak sah dan mengirim pasukan besar dari Guangxi. Pertahankan Thăng Long!"), 'war', 'daiviet');
      else popup(s, T("Ming Menyerbu Đại Việt"), T("Kaisar Yongle mengirim pasukan besar ke selatan untuk menggulingkan Dinasti Hồ di Đại Việt."), 'news', 'ming');
    },
  },
  {
    id: 'ming_daiviet_player', when: s => s.turn === 2 && s.player === 'ming' && s.factions.daiviet.alive && !R.atWar(s, 'ming', 'daiviet'),
    fire(s) {
      const rng = makeRng(s.seed + 2);
      createArmy(s, 'ming', 'guangxi', ['chn_tombak', 'chn_perisai', 'chn_busursilang', 'chn_busursilang', 'chn_senapan', 'chn_kav'], rng);
      popup(s, T("Utusan dari Selatan"), T("Pelarian dari istana Trần melapor bahwa Dinasti Hồ merebut takhta Đại Việt secara tidak sah. Sebuah pasukan tambahan telah berkumpul di Guangxi. Kaisar bebas memutuskan apakah akan menyerbu."), 'news', 'ming');
    },
  },
  {
    id: 'zhenghe', repeat: true, when: s => s.turn >= 1 && s.turn <= 56 && s.turn % 4 === 1 && s.factions.ming.alive,
    fire(s) {
      const rng = makeRng(s.seed + s.turn * 3);
      const cands = Object.keys(s.factions).filter(f => f !== 'ming' && f !== 'rebels' && s.factions[f].alive && !R.atWar(s, f, 'ming') && R.ownedProvinces(s, f).some(p => s.provinces[p].buildings.pelabuhan));
      if (!cands.length) return;
      const f = cands.includes(s.player) && rng() < 0.4 ? s.player : rng.pick(cands);
      const port = R.ownedProvinces(s, f).find(p => s.provinces[p].buildings.pelabuhan);
      s.factions[f].gold += 250;
      s.factions.ming.wibawa = clamp(s.factions.ming.wibawa + 1, 0, 100);
      D.relation; // keep import used
      s.factions[f].mem.ming ||= {};
      s.factions.ming.mem[f] ||= {};
      s.factions.ming.mem[f].zhenghe = { text: T("Menyambut armada harta"), v: 10 };
      s.log.push({ turn: s.turn, msg: M("Armada harta Zheng He singgah di {0}.", { prov: port }), fac: [f, 'ming'], type: 'event' });
      if (f === s.player) popup(s, T("Armada Harta Zheng He"), T("Ratusan kapal jung raksasa Ming berlabuh di {0}. Para pedagang mendapat untung besar: +250 emas, dan istana Ming memandang kita lebih baik.", PROV[port].name), 'good');
      if (s.player === 'ming' && s.turn === 1) popup(s, T("Armada Harta Berlayar"), T("Laksamana Zheng He memimpin armada harta ke Samudra Barat. Selama 30 tahun ke depan, armada ini akan singgah di pelabuhan-pelabuhan Asia dan menambah Wibawa Ming."), 'good');
    },
  },
  {
    id: 'onin', when: s => s.turn >= 124 && s.factions.ashikaga.alive,
    fire(s) {
      const jp = ['kanto', 'chubu', 'tohoku', 'chugoku', 'shikoku', 'kyushu'].filter(p => s.provinces[p].owner === 'ashikaga');
      if (jp.length < 3) return;
      const avg = R.ownedProvinces(s, 'ashikaga').reduce((t, p) => t + R.provinceOrder(s, p).total, 0) / Math.max(1, R.ownedProvinces(s, 'ashikaga').length);
      if (s.player === 'ashikaga' && avg >= 2) {
        s.factions.ashikaga.wibawa = clamp(s.factions.ashikaga.wibawa + 10, 0, 100);
        popup(s, T("Ketegangan Klan Diredam"), T("Persaingan Hosokawa dan Yamana memanas, tetapi ketertiban yang kuat di seluruh negeri mencegah perang terbuka. Wibawa +10."), 'good');
        return;
      }
      const rng = makeRng(s.seed + 1467);
      const east = jp.filter(p => ['kanto', 'chubu', 'tohoku'].includes(p));
      const west = jp.filter(p => ['chugoku', 'shikoku', 'kyushu'].includes(p));
      const give = (fac, provs) => {
        if (!provs.length) return;
        for (const p of provs) { s.provinces[p].owner = fac; s.provinces[p].recent = 0; }
        s.factions[fac].alive = true; s.factions[fac].capital = provs[0];
        createArmy(s, fac, provs[0], rosterPick('jepang', u => u.tier <= 2 && !u.tech, 8, rng), rng);
        D.declareWar(s, fac, 'ashikaga', { noCascade: true });
      };
      give('hosokawa', east); give('yamana', west);
      if (s.factions.hosokawa.alive && s.factions.yamana.alive) D.declareWar(s, 'hosokawa', 'yamana', { noCascade: true });
      R.touch(s);
      popup(s, T("Perang Ōnin"), T("Perebutan pengaruh antara klan Hosokawa dan Yamana meledak menjadi perang terbuka. Jepang terpecah: zaman negeri-negeri berperang telah dimulai."), involves(s, 'ashikaga') ? 'war' : 'news', 'ashikaga');
    },
  },
  {
    id: 'demak', when: s => s.turn >= 140 && s.factions.majapahit.alive && s.provinces.jawatengah.owner === 'majapahit',
    fire(s) {
      const avg = R.ownedProvinces(s, 'majapahit').reduce((t, p) => t + R.provinceOrder(s, p).total, 0) / Math.max(1, R.ownedProvinces(s, 'majapahit').length);
      if (s.player === 'majapahit' && avg >= 2) { popup(s, T("Pesisir Tetap Setia"), T("Para adipati pesisir utara Jawa sempat menimbang memisahkan diri, tetapi ketertiban yang baik membuat mereka tetap setia pada Majapahit."), 'good'); return; }
      const rng = makeRng(s.seed + 1475);
      s.provinces.jawatengah.owner = 'demak'; s.provinces.jawatengah.religion = 'islam';
      s.factions.demak.alive = true; s.factions.demak.capital = 'jawatengah';
      createArmy(s, 'demak', 'jawatengah', ['nus_tombak', 'nus_tombak', 'nus_keris', 'nus_keris', 'nus_pemanah', 'nus_pemanah', 'nus_milisi', 'nus_cetbang'], rng);
      D.declareWar(s, 'demak', 'majapahit', { noCascade: true });
      R.touch(s);
      popup(s, T("Bangkitnya Demak"), T("Raden Patah memproklamasikan Kesultanan Demak di pesisir utara Jawa dan memutus kesetiaan pada Majapahit."), involves(s, 'majapahit') ? 'war' : 'news', 'demak');
    },
  },
  {
    id: 'mughal', when: s => s.turn >= 242 && PROV.kabul && s.provinces.kabul.owner !== 'mughal',
    fire(s) {
      const old = s.provinces.kabul.owner;
      if (old === s.player && R.provinceOrder(s, 'kabul').total >= 3) { popup(s, T("Babur Berpaling"), T("Seorang pangeran keturunan Timur bernama Babur mengincar Kabul, tetapi pertahanan dan ketertiban kita membuatnya berpaling."), 'good'); return; }
      const rng = makeRng(s.seed + 1526);
      s.provinces.kabul.owner = 'mughal'; s.factions.mughal.alive = true; s.factions.mughal.capital = 'kabul';
      s.factions.mughal.techs = ['formasi', 'mesiu', 'zirah', 'meriam']; s.factions.mughal.gold = 3000;
      createArmy(s, 'mughal', 'kabul', ['per_ghulam', 'per_kavberat', 'per_kavberat', 'per_pemanahkuda', 'per_pemanahkuda', 'per_senapan', 'per_senapan', 'per_meriam', 'per_tombak', 'per_tombak', 'per_pemanah'], rng);
      if (old && s.factions[old]?.alive) D.declareWar(s, 'mughal', old, { noCascade: true });
      const delhiOwner = s.provinces.delhi.owner; if (delhiOwner !== old && s.factions[delhiOwner]?.alive) D.declareWar(s, 'mughal', delhiOwner, { noCascade: true });
      R.touch(s);
      popup(s, T("Babur Datang"), T("Babur, keturunan Timur dan Jenghis Khan, merebut Kabul dengan pasukan bersenjata meriam dan senapan. Ia mengincar Hindustan."), involves(s, old, delhiOwner) ? 'war' : 'news', 'mughal');
    },
  },
];

const RANDOM = [
  { title: T("Panen Raya"), ok: (s, p) => ['sawah', 'dataran'].includes(PROV[p].terrain), apply(s, p) { s.factions[s.player].gold += 200; return T("Panen melimpah di {0}. Lumbung penuh: +200 emas.", PROV[p].name); }, kind: 'good' },
  { title: T("Wabah"), ok: () => true, apply(s, p) { s.provinces[p].orderMods.push({ text: T("Wabah"), v: -3, turns: 4 }); s.provinces[p].growth = 0; return T("Wabah menyebar di {0}. Ketertiban −3 selama 2 tahun dan pertumbuhan terhenti.", PROV[p].name); }, kind: 'bad' },
  { title: T("Gunung Meletus"), ok: (s, p) => ['trowulan', 'jawatengah', 'sunda', 'bali', 'blambangan', 'nusatenggara', 'pagaruyung', 'ternate', 'kyushu', 'tohoku'].includes(p), apply(s, p) { s.provinces[p].growth = 0; s.provinces[p].orderMods.push({ text: T("Bencana gunung api"), v: -2, turns: 3 }); return T("Gunung api meletus di dekat {0}. Desa-desa rusak dan ketertiban turun.", PROV[p].name); }, kind: 'bad' },
  { title: T("Kafilah Dagang"), ok: () => true, apply(s, p) { s.factions[s.player].gold += 150; return T("Kafilah pedagang dari negeri jauh singgah di {0} dan membayar cukai besar: +150 emas.", PROV[p].name); }, kind: 'good' },
  { title: T("Pertanda Baik"), ok: () => true, apply(s, p) { s.factions[s.player].wibawa = clamp(s.factions[s.player].wibawa + 4, 0, 100); return T("Para pendeta di {0} melihat pertanda baik untuk kerajaan. Wibawa +4.", PROV[p].name); }, kind: 'good' },
  { title: T("Kerusuhan Pasar"), ok: (s, p) => s.provinces[p].level >= 3, apply(s, p) { s.provinces[p].orderMods.push({ text: T("Kerusuhan pasar"), v: -2, turns: 2 }); return T("Harga beras melonjak dan terjadi kerusuhan di pasar {0}. Ketertiban −2 selama 1 tahun.", PROV[p].name); }, kind: 'bad' },
];

export function runEvents(s) {
  for (const ev of EVENTS) {
    if (!ev.repeat && s.fired[ev.id]) continue;
    if (!s.factions[s.player]?.alive) break;
    let ok = false; try { ok = ev.when(s); } catch { ok = false; }
    if (!ok) continue;
    if (!ev.repeat) s.fired[ev.id] = s.turn;
    ev.fire(s);
  }
  // random events for the player
  const rng = makeRng(s.seed * 3 + s.turn * 101);
  if (s.turn > 1 && rng() < 0.14) {
    const provs = R.ownedProvinces(s, s.player);
    if (provs.length) {
      const p = rng.pick(provs);
      const evs = RANDOM.filter(e => e.ok(s, p));
      if (evs.length) { const e = rng.pick(evs); const text = e.apply(s, p); popup(s, e.title, text, e.kind); }
    }
  }
  void yearOf; void PROV_IDS; void FACTIONS;
}
