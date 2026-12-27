// Historical and random events. Events fire on conditions, not fixed dates.
import { M } from '../i18n/index.js';
import { PROV, PROV_IDS } from './world.js';
import { FACTIONS } from '../data/factions.js';
import { UNITS, UNITS_BY_CULTURE } from '../data/units.js';
import * as R from './rules.js';
import * as D from './diplomacy.js';
import { createArmy, addMem, yearOf } from './state.js';
import { makeRng, clamp } from './util.js';
import { PORTUGIS } from '../data/portugis.js';
import { LAM_SON } from '../data/politics.js';
import { TRUST } from '../data/diplomacy.js';
import { checkDestroyed, captureProvince } from './military.js';
import { besiege } from './siege.js';
import { updateFigures } from './figures.js';
import * as G from './geo.js';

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
  const a = createArmy(s, 'rebels', pid, units, rng, culture);
  if (label) a.general.name = label;
  a.culture = culture;
  return a;
}
export { spawnRebels };

// ---------- Portugis ----------
const CULTURE_OF_STRAIT = 'nusantara';
const portugisAshore = s => R.ownedProvinces(s, 'portugis').length > 0;
// Armada tiba di depan pelabuhan: satu pasukan mendarat dan langsung mengepung, satu lagi menutup laut.
function landPortugis(s) {
  const P = PORTUGIS, pid = P.target, old = s.provinces[pid].owner, fs = s.factions.portugis, rng = makeRng(s.seed + 1511 + s.turn);
  const crew = ids => { const a = createArmy(s, 'portugis', pid, ids, rng); for (const u of a.units) u.xp = P.xp; return a; };
  Object.assign(fs, { alive: true, gold: Math.max(fs.gold, P.gold), wibawa: P.wibawa, capital: null });
  const army = crew(P.landing), fleet = crew(P.fleet);
  updateFigures(s); // Albuquerque memimpin pasukan pendarat
  if (old === 'rebels') { captureProvince(s, pid, 'portugis'); return old; }
  delete s.vassals.portugis; D.declareWar(s, 'portugis', old, { noCascade: true });
  if (s.geo && G.hasEngine()) { G.survey(s, fleet); const at = G.offshore(s, pid); if (at) G.place(s, fleet, at.x, at.y); }
  besiege(s, army, pid); // sesudah armada di tempatnya, supaya perkiraan pangan sudah menghitung pelabuhan yang tertutup
  R.touch(s); return old;
}

// ---------- Lam Sơn ----------
// Kota Đại Việt yang bisa direbut kembali: milik penguasa asing dan sedang tidak dijaga pasukannya.
const lamSonCity = s => LAM_SON.homes.find(p => { const o = s.provinces[p].owner; return o !== 'daiviet' && o !== 'rebels' && !R.siegeOf(s, p) && !R.factionArmies(s, o).some(a => a.prov === p); });
function riseLamSon(s) {
  const H = s.factions.daiviet, L0 = LAM_SON, rng = makeRng(s.seed + 1418), lord = H.alive ? s.vassals.daiviet : s.provinces[lamSonCity(s)].owner;
  let seat = H.alive ? H.capital || R.ownedProvinces(s, 'daiviet')[0] : lamSonCity(s);
  if (H.alive) D.releaseVassal(s, 'daiviet');
  else {
    Object.assign(H, { alive: true, capital: seat, gold: L0.gold, wibawa: L0.wibawa, trust: TRUST.start, research: null, tax: 'normal', governors: {}, lostCapital: undefined });
    const P = s.provinces[seat]; Object.assign(P, { owner: 'daiviet', recent: 0, unrest: 0, build: null, garrisonDmg: 0 }); P.orderMods = [{ text: 'Takhta sendiri kembali', v: L0.order, turns: 10 }];
  }
  R.touch(s);
  const a = createArmy(s, 'daiviet', seat, rosterPick('tenggara', u => u.tier <= 2 && u.cls !== 'art' && u.cls !== 'ele', L0.units, rng), rng); for (const u of a.units) u.xp = L0.xp;
  D.declareWar(s, 'daiviet', lord, { noCascade: true }); addMem(s, 'daiviet', lord, 'jajah', 'Pernah memerintah kami', -30); updateFigures(s); R.touch(s);
  return { lord, seat };
}

const EVENTS = [
  {
    id: 'paregreg', when: s => s.turn === 0 && s.provinces.blambangan.owner === 'majapahit',
    fire(s) {
      spawnRebels(s, 'blambangan', 6, "Bhre Wirabhumi");
      if (involves(s, 'majapahit')) popup(s, M("Perang Paregreg"), M("Bhre Wirabhumi memimpin pemberontakan di Blambangan dan menolak tunduk pada Trowulan. Pasukannya akan menyerbu kota Blambangan pada akhir giliran ini. Kirim pasukan untuk memadamkannya, atau perkuat pertahanan kota."), 'war', 'majapahit');
    },
  },
  {
    id: 'timur', when: s => s.turn === 0 && s.factions.timuriyah.alive,
    fire(s) {
      for (const p of R.ownedProvinces(s, 'timuriyah')) s.provinces[p].orderMods.push({ text: "Perang suksesi", v: -3, turns: 8 });
      spawnRebels(s, 'khorasan', 5, "Pir Muhammad");
      if (involves(s, 'timuriyah')) popup(s, M("Wafatnya Sang Amir"), M("Timur wafat di Otrar. Para pangeran berebut takhta, dan Pir Muhammad mengangkat senjata di Khorasan. Ketertiban di seluruh kekaisaran turun selama 4 tahun."), 'war', 'timuriyah');
    },
  },
  {
    id: 'ming_daiviet', when: s => s.turn === 2 && s.factions.ming.alive && s.factions.daiviet.alive && !R.atWar(s, 'ming', 'daiviet') && s.player !== 'ming',
    fire(s) {
      D.declareWar(s, 'ming', 'daiviet');
      const rng = makeRng(s.seed + 2);
      createArmy(s, 'ming', 'guangxi', ['chn_tombak', 'chn_tombak', 'chn_perisai', 'chn_perisai', 'chn_busursilang', 'chn_busursilang', 'chn_senapan', 'chn_kav'], rng);
      if (involves(s, 'daiviet')) popup(s, M("Ming Menyerbu"), M("Kaisar Yongle menyatakan Dinasti Hồ tidak sah dan mengirim pasukan besar dari Guangxi. Pertahankan Thăng Long!"), 'war', 'daiviet');
      else popup(s, M("Ming Menyerbu Đại Việt"), M("Kaisar Yongle mengirim pasukan besar ke selatan untuk menggulingkan Dinasti Hồ di Đại Việt."), 'news', 'ming');
    },
  },
  {
    id: 'ming_daiviet_player', when: s => s.turn === 2 && s.player === 'ming' && s.factions.daiviet.alive && !R.atWar(s, 'ming', 'daiviet'),
    fire(s) {
      const rng = makeRng(s.seed + 2);
      createArmy(s, 'ming', 'guangxi', ['chn_tombak', 'chn_perisai', 'chn_busursilang', 'chn_busursilang', 'chn_senapan', 'chn_kav'], rng);
      popup(s, M("Utusan dari Selatan"), M("Pelarian dari istana Trần melapor bahwa Dinasti Hồ merebut takhta Đại Việt secara tidak sah. Sebuah pasukan tambahan telah berkumpul di Guangxi. Kaisar bebas memutuskan apakah akan menyerbu."), 'news', 'ming');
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
      s.factions.ming.mem[f].zhenghe = { text: "Menyambut armada harta", v: 10 };
      s.log.push({ turn: s.turn, msg: M("Armada harta Zheng He singgah di {0}.", { prov: port }), fac: [f, 'ming'], type: 'event' });
      if (f === s.player) popup(s, M("Armada Harta Zheng He"), M("Ratusan kapal jung raksasa Ming berlabuh di {0}. Para pedagang mendapat untung besar: +250 emas, dan istana Ming memandang kita lebih baik.", { prov: port }), 'good');
      if (s.player === 'ming' && s.turn === 1) popup(s, M("Armada Harta Berlayar"), M("Laksamana Zheng He memimpin armada harta ke Samudra Barat. Selama 30 tahun ke depan, armada ini akan singgah di pelabuhan-pelabuhan Asia dan menambah Wibawa Ming."), 'good');
    },
  },
  {
    id: 'lam_son', when: s => s.player !== 'daiviet' && s.turn >= LAM_SON.from + Math.floor(makeRng(s.seed + 1418)() * LAM_SON.span) && s.turn < LAM_SON.from + LAM_SON.span * 2 && (s.factions.daiviet.alive ? !!s.vassals.daiviet && R.ownedProvinces(s, 'daiviet').length > 0 : !!lamSonCity(s)),
    fire(s) {
      const { lord, seat } = riseLamSon(s), city = { prov: seat };
      if (involves(s, lord)) popup(s, M("Pemberontakan Lam Sơn"), M("Lê Lợi mengangkat senjata di Lam Sơn dan menolak kekuasaan kita. {0} sudah di tangannya, dan rakyat Đại Việt bangkit bersamanya.", city), 'war', 'daiviet');
      else popup(s, M("Pemberontakan Lam Sơn"), M("Lê Lợi mengangkat senjata di Lam Sơn melawan {0}. Đại Việt berdiri kembali di {1}.", { fac: lord }, city), 'news', 'daiviet');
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
        popup(s, M("Ketegangan Klan Diredam"), M("Persaingan Hosokawa dan Yamana memanas, tetapi ketertiban yang kuat di seluruh negeri mencegah perang terbuka. Wibawa +10."), 'good');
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
      popup(s, M("Perang Ōnin"), M("Perebutan pengaruh antara klan Hosokawa dan Yamana meledak menjadi perang terbuka. Jepang terpecah: zaman negeri-negeri berperang telah dimulai."), involves(s, 'ashikaga') ? 'war' : 'news', 'ashikaga');
    },
  },
  {
    id: 'demak', when: s => s.turn >= 140 && s.factions.majapahit.alive && s.provinces.jawatengah.owner === 'majapahit',
    fire(s) {
      const avg = R.ownedProvinces(s, 'majapahit').reduce((t, p) => t + R.provinceOrder(s, p).total, 0) / Math.max(1, R.ownedProvinces(s, 'majapahit').length);
      if (s.player === 'majapahit' && avg >= 2) { popup(s, M("Pesisir Tetap Setia"), M("Para adipati pesisir utara Jawa sempat menimbang memisahkan diri, tetapi ketertiban yang baik membuat mereka tetap setia pada Majapahit."), 'good'); return; }
      const rng = makeRng(s.seed + 1475);
      s.provinces.jawatengah.owner = 'demak'; s.provinces.jawatengah.religion = 'islam';
      s.factions.demak.alive = true; s.factions.demak.capital = 'jawatengah';
      createArmy(s, 'demak', 'jawatengah', ['nus_tombak', 'nus_tombak', 'nus_keris', 'nus_keris', 'nus_pemanah', 'nus_pemanah', 'nus_milisi', 'nus_cetbang'], rng);
      D.declareWar(s, 'demak', 'majapahit', { noCascade: true });
      R.touch(s);
      popup(s, M("Bangkitnya Demak"), M("Raden Patah memproklamasikan Kesultanan Demak di pesisir utara Jawa dan memutus kesetiaan pada Majapahit."), involves(s, 'majapahit') ? 'war' : 'news', 'demak');
    },
  },
  {
    id: 'mughal', when: s => s.turn >= 242 && PROV.kabul && s.provinces.kabul.owner !== 'mughal',
    fire(s) {
      const old = s.provinces.kabul.owner;
      if (old === s.player && R.provinceOrder(s, 'kabul').total >= 3) { popup(s, M("Babur Berpaling"), M("Seorang pangeran keturunan Timur bernama Babur mengincar Kabul, tetapi pertahanan dan ketertiban kita membuatnya berpaling."), 'good'); return; }
      const rng = makeRng(s.seed + 1526);
      s.provinces.kabul.owner = 'mughal'; s.factions.mughal.alive = true; s.factions.mughal.capital = 'kabul';
      s.factions.mughal.techs = ['formasi', 'mesiu', 'zirah', 'meriam']; s.factions.mughal.gold = 3000;
      createArmy(s, 'mughal', 'kabul', ['per_ghulam', 'per_kavberat', 'per_kavberat', 'per_pemanahkuda', 'per_pemanahkuda', 'per_senapan', 'per_senapan', 'per_meriam', 'per_tombak', 'per_tombak', 'per_pemanah'], rng);
      if (old && s.factions[old]?.alive) D.declareWar(s, 'mughal', old, { noCascade: true });
      const delhiOwner = s.provinces.delhi.owner; if (delhiOwner !== old && s.factions[delhiOwner]?.alive) D.declareWar(s, 'mughal', delhiOwner, { noCascade: true });
      R.touch(s);
      popup(s, M("Babur Datang"), M("Babur, keturunan Timur dan Jenghis Khan, merebut Kabul dengan pasukan bersenjata meriam dan senapan. Ia mengincar Hindustan."), involves(s, old, delhiOwner) ? 'war' : 'news', 'mughal');
    },
  },
  {
    id: 'portugis_1509', when: s => s.options.portugis && s.turn >= PORTUGIS.scout && s.turn < PORTUGIS.arrive,
    fire(s) {
      const o = s.provinces[PORTUGIS.target].owner;
      if (o === s.player) popup(s, M("Kapal Asing di Malaka"), M("Lima kapal bertiang tinggi dari negeri bernama Portugal berlabuh di Malaka. Kaptennya, Diogo Lopes de Sequeira, meminta izin berdagang. Para saudagar Gujarat memperingatkan: bangsa ini menembaki pelabuhan-pelabuhan India. Pertikaian pecah, kapal mereka kabur, dan sebagian awaknya tertinggal sebagai tawanan.<br><br>Para saudagar yakin mereka akan kembali dengan armada yang lebih besar, mungkin dalam dua tahun. Perkuat tembok dan garnisun Malaka."), 'war', 'portugis');
      else popup(s, M("Kapal Asing di Malaka"), M("Lima kapal dari negeri bernama Portugal singgah di Malaka di bawah Diogo Lopes de Sequeira, lalu kabur setelah bertikai dengan penguasa kota. Para saudagar yakin mereka akan kembali."), 'news', 'portugis');
      s.log.push({ turn: s.turn, msg: M("Kapal Portugis pertama terlihat di {0}.", { prov: PORTUGIS.target }), fac: ['portugis', o], type: 'event' });
    },
  },
  {
    id: 'portugis_1511', when: s => s.options.portugis && s.turn >= PORTUGIS.arrive && !R.siegeOf(s, PORTUGIS.target), // menunggu bila kota sedang dikepung pihak lain
    fire(s) {
      const old = landPortugis(s);
      if (old === s.player) popup(s, M("Armada Portugis Menyerang Malaka"), M("Afonso de Albuquerque muncul di Selat dengan belasan kapal perang. Pasukannya mendarat dan mengepung Malaka, sementara kapal-kapalnya berjaga di Selat. Mereka jauh dari negerinya: bila bertahan cukup lama tanpa merebut kota, mereka akan berlayar pulang."), 'war', 'portugis');
      else if (old === 'rebels') popup(s, M("Armada Portugis Menyerang Malaka"), M("Afonso de Albuquerque muncul di Selat dengan belasan kapal perang dan merebut Malaka dari tangan pemberontak. Kini ada kekuatan dari seberang samudra di Nusantara."), 'news', 'portugis');
      else popup(s, M("Armada Portugis Menyerang Malaka"), M("Afonso de Albuquerque muncul di Selat dengan belasan kapal perang dan mengepung Malaka. Ia mengincar pusat dagang rempah Asia. Kini ada kekuatan dari seberang samudra di Nusantara."), 'news', 'portugis');
      s.log.push({ turn: s.turn, msg: M("Armada Portugis di bawah Afonso de Albuquerque menyerang {0}.", { prov: PORTUGIS.target }), fac: ['portugis', old], type: 'war' });
    },
  },
  {
    // Tanpa kota dan tanpa pasukan, atau terlalu lama di laut: sisa armada pulang.
    id: 'portugis_pulang', repeat: true, when: s => s.factions.portugis.alive && s.player !== 'portugis' && !portugisAshore(s) && (!R.factionArmies(s, 'portugis').length || s.turn - Math.max(s.fired.portugis_lagi ?? s.fired.portugis_1511 ?? 0, s.factions.portugis.lostCapital ?? 0) >= PORTUGIS.stay),
    fire(s) {
      const foes = R.warsOf(s, 'portugis');
      for (const a of R.factionArmies(s, 'portugis')) delete s.armies[a.id];
      checkDestroyed(s, 'portugis');
      for (const [pid, sg] of Object.entries(s.sieges)) if (sg.by === 'portugis') delete s.sieges[pid];
      s.factions.portugis.lostCapital = s.turn;
      for (const f of foes) s.factions[f].wibawa = clamp(s.factions[f].wibawa + PORTUGIS.glory, 0, 100);
      popup(s, M("Armada Portugis Pulang"), foes.includes(s.player) ? M("Tanpa satu pelabuhan pun untuk berlabuh, sisa armada Portugis berlayar kembali ke India. Seluruh Nusantara mendengar kemenangan kita: Wibawa +{0}.", PORTUGIS.glory) : M("Tanpa satu pelabuhan pun untuk berlabuh, sisa armada Portugis berlayar kembali ke India."), foes.includes(s.player) ? 'good' : 'news', 'portugis');
      R.touch(s);
    },
  },
  {
    id: 'portugis_lagi', when: s => s.options.portugis && s.fired.portugis_1511 !== undefined && !s.factions.portugis.alive && s.turn - (s.factions.portugis.lostCapital ?? s.turn) >= PORTUGIS.again && !R.siegeOf(s, PORTUGIS.target),
    fire(s) {
      const old = landPortugis(s);
      popup(s, M("Armada Portugis Kembali"), M("Raja Portugal belum menyerah. Armada baru dari India tiba di Selat dan kembali mengepung Malaka."), old === s.player ? 'war' : 'news', 'portugis');
    },
  },
  {
    id: 'malaka_jatuh', when: s => s.provinces[PORTUGIS.target].owner === 'portugis',
    fire(s) {
      const F = PORTUGIS.fall, P = s.provinces[PORTUGIS.target], ports = [];
      P.orderMods.push({ text: "Pendudukan Portugis", v: F.order, turns: F.orderTurns });
      for (const f of Object.keys(s.factions)) {
        if (!s.factions[f].alive || f === 'portugis' || f === 'rebels' || FACTIONS[f].culture !== CULTURE_OF_STRAIT || FACTIONS[f].religion !== 'islam') continue;
        addMem(s, f, 'portugis', 'malaka1511', "Merebut Malaka dan mengusir saudagar Muslim", F.mem);
        if (R.ownedProvinces(s, f).some(p => s.provinces[p].buildings.pelabuhan)) { s.factions[f].gold += F.gold; ports.push(f); }
      }
      s.log.push({ turn: s.turn, msg: M("Malaka jatuh ke tangan Portugis. Banyak saudagar Muslim pindah ke bandar lain."), fac: ['portugis', ...ports], type: 'event' });
      popup(s, M("Malaka Jatuh"), ports.includes(s.player) ? M("Bendera Portugal berkibar di Malaka. Banyak saudagar Muslim terusir atau memilih pergi, dan sebagian membawa dagangannya ke pelabuhan kita: +{0} emas.", F.gold) : M("Bendera Portugal berkibar di Malaka. Banyak saudagar Muslim terusir atau memilih pergi ke bandar-bandar lain di Nusantara."), R.atWar(s, s.player, 'portugis') ? 'bad' : 'news', 'portugis');
    },
  },
  {
    id: 'carreira', repeat: true, when: s => s.options.portugis && s.factions.portugis.alive && s.player !== 'portugis' && (s.turn - PORTUGIS.arrive) % PORTUGIS.aid.every === 0 && s.turn > (s.fired.portugis_1511 ?? Infinity) && R.ownedProvinces(s, 'portugis').some(p => s.provinces[p].buildings.pelabuhan && !G.portClosed(s, p)),
    fire(s) {
      const A = PORTUGIS.aid, rng = makeRng(s.seed + s.turn * 7 + 1511), port = R.ownedProvinces(s, 'portugis').find(p => s.provinces[p].buildings.pelabuhan && !G.portClosed(s, p));
      s.factions.portugis.gold += A.gold;
      const t = rng.pick(A.units), a = R.factionArmies(s, 'portugis').find(x => G.inCity(s, x, port) && !x.sea && x.units.length < A.full);
      if (a) a.units.push({ t, men: UNITS[t].men, xp: PORTUGIS.xp }); else if (!R.siegeOf(s, port) && R.factionArmies(s, 'portugis').length < 2) createArmy(s, 'portugis', port, [t, 'por_marujo'], rng);
    },
  },
];

const RANDOM = [
  { title: M("Panen Raya"), ok: (s, p) => ['sawah', 'dataran'].includes(PROV[p].terrain), apply(s, p) { s.factions[s.player].gold += 200; return M("Panen melimpah di {0}. Lumbung penuh: +200 emas.", { prov: p }); }, kind: 'good' },
  { title: M("Wabah"), ok: () => true, apply(s, p) { s.provinces[p].orderMods.push({ text: "Wabah", v: -3, turns: 4 }); s.provinces[p].growth = 0; return M("Wabah menyebar di {0}. Ketertiban −3 selama 2 tahun dan pertumbuhan terhenti.", { prov: p }); }, kind: 'bad' },
  { title: M("Gunung Meletus"), ok: (s, p) => ['trowulan', 'jawatengah', 'sunda', 'bali', 'blambangan', 'nusatenggara', 'pagaruyung', 'ternate', 'kyushu', 'tohoku'].includes(p), apply(s, p) { s.provinces[p].growth = 0; s.provinces[p].orderMods.push({ text: "Bencana gunung api", v: -2, turns: 3 }); return M("Gunung api meletus di dekat {0}. Desa-desa rusak dan ketertiban turun.", { prov: p }); }, kind: 'bad' },
  { title: M("Kafilah Dagang"), ok: () => true, apply(s, p) { s.factions[s.player].gold += 150; return M("Kafilah pedagang dari negeri jauh singgah di {0} dan membayar cukai besar: +150 emas.", { prov: p }); }, kind: 'good' },
  { title: M("Pertanda Baik"), ok: () => true, apply(s, p) { s.factions[s.player].wibawa = clamp(s.factions[s.player].wibawa + 4, 0, 100); return M("Para pendeta di {0} melihat pertanda baik untuk kerajaan. Wibawa +4.", { prov: p }); }, kind: 'good' },
  { title: M("Kerusuhan Pasar"), ok: (s, p) => s.provinces[p].level >= 3, apply(s, p) { s.provinces[p].orderMods.push({ text: "Kerusuhan pasar", v: -2, turns: 2 }); return M("Harga beras melonjak dan terjadi kerusuhan di pasar {0}. Ketertiban −2 selama 1 tahun.", { prov: p }); }, kind: 'bad' },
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
