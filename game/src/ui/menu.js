// Main menu, faction selection, custom battle setup, load screen and help.
import { shipOf } from '../battle/naval.js';
import { mapChoice, setMapChoice } from './map3d-ui.js';
import { T, L, LANG, setLang, NUM_LOCALE } from '../i18n/index.js';
import { FIGURES } from '../data/figures.js';
import { figTitle } from '../core/figures.js';
import { factionTraitBlock } from './traitsui.js';
import { PROV_REGION } from '../data/regions.js';
import { MAP } from '../data/map.js';
import { FACTIONS, CULTURES, fmod } from '../data/factions.js';
import { UNITS_BY_CULTURE, UNITS_BY_REGION, GENERAL_UNIT, RANGED, MOUNTED } from '../data/units.js';
import { TERRAIN, WALL_NAMES } from '../data/buildings.js';
import { el, fmt, makeRng, VERSION } from '../core/util.js';
import { modal, confirmBox, confirmDanger, closeTop } from './modal.js';
import { listSaves, loadGame, deleteSave, quitApp, isDesktop } from '../storage.js';
import { iconSVG } from './icons.js';
import { audio } from '../audio.js';
import { openSettings } from './settings.js';
import { politicalMap, factionBounds, capitalName, provinceCount, mandalaSVG } from './worldart.js';
import { contrastColors } from './campaign.js';

const PLAYABLE = Object.keys(FACTIONS).filter(f => FACTIONS[f].playable);

// A short roll of a realm's best-known people: the first rulers, then generals and advisors.
function famousOf(f) {
  const all = FIGURES[f] || [];
  const rulers = all.filter(x => x.reign).slice(0, 3), others = all.filter(x => !x.reign);
  return [...rulers, ...others].slice(0, 8);
}
export class MainMenu {
  constructor(root, app) {
    this.root = root; this.app = app; this.alive = true;
    this.wrap = el('div', { class: 'menu-screen' });
    this.root.append(this.wrap);
    audio.playMusic('menu', 2.5);
    this.home();
  }
  destroy() { this.alive = false; this.wrap.remove(); }
  // slowly drifting political map behind the title
  background() {
    const cv = el('canvas', { class: 'menu-bg' });
    const art = politicalMap(0.5);
    const t0 = performance.now();
    const draw = () => {
      if (!this.alive || !cv.isConnected) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
      if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const t = (performance.now() - t0) / 1000;
      const z = Math.max(W / art.width, H / art.height) * (1.3 + 0.1 * Math.sin(t / 37));
      const cx = art.width * (0.6 + 0.1 * Math.sin(t / 53)), cy = art.height * (0.55 + 0.09 * Math.cos(t / 41));
      g.fillStyle = '#16293f'; g.fillRect(0, 0, W, H);
      g.drawImage(art, W * 0.62 - cx * z, H / 2 - cy * z, art.width * z, art.height * z);
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
    return cv;
  }
  async home() {
    const saves = await listSaves().catch(() => []);
    const auto = saves.find(s => s.name === 'autosave');
    this.wrap.innerHTML = '';
    const item = (text, fn, extra = {}) => el('button', { onclick: fn, ...extra }, text);
    const box = el('div', { class: 'menu-box' },
      el('div', { class: 'logo' }, el('div', { class: 'orn', html: mandalaSVG() }), el('h1', {}, T("Mandala")), el('div', { class: 'subtitle' }, T("Perang kerajaan Asia, 1405"))),
      el('nav', { class: 'menu-list' },
        auto ? item(T("Lanjutkan"), () => this.app.loadSave('autosave'), { class: 'lead' }) : null,
        item(T("Kampanye baru"), () => this.factionSelect(), auto ? {} : { class: 'lead' }),
        item(T("Muat permainan"), () => this.loadScreen()),
        item(T("Pertempuran kustom"), () => this.customBattle()),
        item(T("Panduan bermain"), () => this.app.showHelp()),
        item(T("Pengaturan"), () => openSettings()),
        item(T("Keluar"), async () => { if (await confirmBox(T("Keluar"), T("Keluar dari MANDALA?"), T("Keluar"))) quitApp(); })),
      el('div', { class: 'credit' }, auto ? T("Simpanan terakhir: {0}, tahun {1}", auto.faction || '', auto.year || '?') : T("Versi {0}", VERSION)),
    );
    box.append(el('div', { class: 'lang-switch' }, ...[['en', 'English'], ['id', 'Bahasa Indonesia']].map(([k, t]) => el('button', { class: LANG === k ? 'on' : '', onclick: () => { if (LANG !== k) { setLang(k); window.dispatchEvent(new CustomEvent('mandala-lang')); } } }, t))));
    if (auto) box.querySelector('.menu-list button').append(el('small', {}, `${auto.faction || ''} ${auto.year || ''}`));
    this.wrap.append(this.background(), el('div', { class: 'menu-shade' }), box);
    isDesktop().then(d => { if (!d) box.querySelector('.credit').append(T(", mode peramban")); });
  }
  factionSelect() {
    let cur = this.lastFaction || 'majapahit', diff = 'normal', portugis = true;
    this.wrap.innerHTML = '';
    const list = el('div', { class: 'fac-list' }, el('h1', {}, T("Pilih kerajaan")));
    const main = el('div', { class: 'fac-main' });
    const cv = el('canvas', { class: 'fac-map' });
    const info = el('div', { class: 'fac-info' }), go = el('div', { class: 'fac-go' });
    main.append(cv, el('div', { class: 'shade' }), el('div', { class: 'fac-foot' }, info, go));
    const option = (label, list, now, set, note) => el('div', { class: 'fac-opt' }, el('span', { class: 'lbl' }, label), el('div', { class: 'seg', role: 'group', 'aria-label': label }, ...list.map(([k, t]) => el('button', { class: now === k ? 'on' : '', 'aria-pressed': String(now === k), onclick: () => { set(k); render(); } }, t))), el('small', {}, note));
    const view = { x: 0, y: 0, z: 1, tx: 0, ty: 0, tz: 1 };
    let art = null, first = true;
    const regions = [[T("Nusantara"), ['nusantara']], [T("Asia Tenggara daratan"), ['tenggara']], [T("Asia Timur"), ['tiongkok', 'korea', 'jepang']], [T("Asia Selatan dan Tengah"), ['india', 'persia', 'stepa']]];
    const cards = {};
    for (const [rname, cults] of regions) {
      list.append(el('div', { class: 'region' }, rname));
      for (const f of PLAYABLE.filter(f => cults.includes(FACTIONS[f].culture))) {
        const F = FACTIONS[f];
        cards[f] = el('button', { class: 'fac-card', style: { '--c': F.color }, onclick: () => { cur = f; render(); } },
          el('span', { class: 'emb' }, F.name[0]), el('span', {}, el('b', {}, F.name), el('small', {}, F.style)), el('span', { class: 'diff d-' + F.diffKey }, F.difficulty));
        list.append(cards[f]);
      }
    }
    const draw = () => {
      if (!cv.isConnected || !this.alive) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
      if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const k = 0.08; view.x += (view.tx - view.x) * k; view.y += (view.ty - view.y) * k; view.z += (view.tz - view.z) * k;
      g.fillStyle = '#16293f'; g.fillRect(0, 0, W, H);
      if (art) { const s = view.z * 2; g.drawImage(art, W / 2 - view.x * view.z, H * 0.36 - view.y * view.z, art.width * s, art.height * s); }
      requestAnimationFrame(draw);
    };
    const render = () => {
      this.lastFaction = cur;
      for (const f in cards) cards[f].classList.toggle('on', f === cur);
      const F = FACTIONS[cur];
      art = politicalMap(0.5, cur);
      const b = factionBounds(cur), W = cv.clientWidth || 1200, H = cv.clientHeight || 800;
      view.tz = Math.min(1.6, Math.max(0.35, Math.min(W * 0.55 / Math.max(b.w, 200), H * 0.42 / Math.max(b.h, 160))));
      view.tx = b.x; view.ty = b.y;
      if (first) { Object.assign(view, { x: view.tx, y: view.ty, z: view.tz }); first = false; }
      info.innerHTML = '';
      const diffs = [['mudah', T("Mudah")], ['normal', T("Normal")], ['sulit', T("Sulit")], ['maharaja', T("Maharaja")]];
      info.append(
        el('h2', {}, el('span', { class: 'emb', style: { '--c': F.color } }, F.name[0]), F.name),
        el('div', { class: 'chips' }, el('span', { class: 'chip' }, CULTURES[F.culture].name), el('span', { class: 'chip' }, T("Ibu kota {0}", capitalName(cur))), el('span', { class: 'chip' }, T("{0} provinsi", provinceCount(cur))), el('span', { class: 'chip' }, T("Kesulitan {0}", F.difficulty.toLowerCase()))),
        el('p', { class: 'intro' }, F.intro),
        (FIGURES[cur] || []).length ? el('div', { class: 'fac-figs' }, el('span', { class: 'lbl' }, T('Tokoh')), ...famousOf(cur).map(x => el('span', { class: 'chip', title: L(x.bio) }, figTitle(x)))) : null,
        el('div', { class: 'facts' }, el('div', {}, el('h4', {}, T("Ciri khas")), factionTraitBlock(cur)), el('div', {}, el('h4', {}, T("Tujuan sejarah")), el('p', {}, F.goal.text))),
        el('div', { class: 'fac-opts' },
          option(T("Tingkat kesulitan"), diffs, diff, k => { diff = k; }, { mudah: T("AI pasif dan lebih lambat menyerang."), normal: T("Tanpa bonus untuk AI."), sulit: T("Pendapatan AI +20% dan AI lebih curiga."), maharaja: T("Pendapatan AI +40% dan AI sangat curiga.") }[diff]),
          option(T('Peta'), [['3d', '3D'], ['2.5d', '2.5D']], mapChoice(), setMapChoice, mapChoice() === '3d' ? T('Daratan Asia 3D: pasukan bergerak bebas dengan Action Points.') : T('Peta lukisan per provinsi, untuk komputer yang lebih lama.')),
          option(T('Portugis 1511'), [[true, T('Datang')], [false, T('Tidak datang')]], portugis, k => { portugis = k; }, portugis ? T('Armada Portugis tiba di Selat Malaka pada 1511 dan mengincar kota-kota pelabuhan.') : T('Sejarah tanpa kekuatan Eropa: seluruh permainan murni antar kerajaan Asia.'))));
      go.replaceChildren(el('button', { onclick: () => { audio.stopVoice(); this.home(); } }, T("Kembali")), el('span', { class: 'grow' }),
        el('button', { class: 'btn-primary', 'data-sfx': 'gong', onclick: () => { audio.stopVoice(); this.app.newCampaign(cur, diff, undefined, { portugis }); } }, T("Mulai sebagai {0}", F.name)));
      if (this.spoken !== cur) { this.spoken = cur; audio.say(`${F.name}. ${F.intro}`, { interrupt: true }); }
    };
    this.wrap.append(el('div', { class: 'fac-screen' }, list, main));
    render();
    requestAnimationFrame(draw);
    cards[cur].scrollIntoView({ block: 'center' });
  }
  async loadScreen() {
    const saves = await listSaves().catch(() => []);
    const list = el('div', { class: 'save-list' });
    if (!saves.length) list.append(el('p', {}, T("Belum ada permainan tersimpan.")));
    for (const sv of saves) {
      const d = sv.time ? new Date(sv.time) : null;
      list.append(el('div', { class: 'save-row' },
        el('div', {}, el('b', {}, sv.name === 'autosave' ? T("Simpanan otomatis") : sv.name), el('small', {}, T("{0} · tahun {1}{2}", sv.faction || '', sv.year || '?', d ? ' · ' + d.toLocaleString(NUM_LOCALE) : ''))),
        el('button', { class: 'btn-primary', onclick: () => { closeTop(); this.app.loadSave(sv.name); } }, T("Muat")),
        el('button', { class: 'btn-danger', onclick: async e => { if (await confirmDanger(T("Hapus"), T("Hapus simpanan \"{0}\"?", sv.name), T("Hapus"))) { await deleteSave(sv.name); e.target.closest('.save-row').remove(); } } }, T("Hapus"))));
    }
    modal({ title: T("Muat permainan"), body: list, wide: true, buttons: [{ text: T("Tutup"), primary: true }] });
  }
  customBattle() {
    let me = 'majapahit', foe = 'ayutthaya', terrain = 'dataran', walls = 0, budget = 9000, season = 'timur', siegeSide = 'att';
    this.wrap.innerHTML = '';
    const box = el('div', { class: 'custom-box' });
    const preview = el('div', { class: 'army-preview' });
    let armies = null;
    const sel = (label, opts, get, set) => el('label', { class: 'field' }, el('span', {}, label), (() => {
      const s = el('select', { onchange: e => { set(e.target.value); armies = null; render(); } });
      for (const [v, t] of opts) s.append(el('option', { value: v, selected: String(get()) === String(v) }, t));
      return s;
    })());
    const render = () => {
      if (!armies) armies = [autoArmy(me, budget, 1), autoArmy(foe, budget, 2)];
      box.innerHTML = '';
      const facs = [...PLAYABLE, ...Object.keys(FACTIONS).filter(f => FACTIONS[f].seaborne)].map(f => [f, FACTIONS[f].name]);
      box.append(el('h1', {}, T("Pertempuran kustom")),
        el('div', { class: 'fields' },
          sel(T("Pasukan Anda"), facs, () => me, v => me = v), sel(T("Musuh"), facs, () => foe, v => foe = v),
          sel(T("Medan"), [...Object.entries(TERRAIN).map(([k, t]) => [k, t.name]), ['laut', T("Laut lepas")]], () => terrain, v => terrain = v),
          terrain === 'laut' ? null : sel(T("Tembok kota"), WALL_NAMES.map((t, i) => [i, t]), () => walls, v => walls = +v),
          sel(T("Anda sebagai"), [['att', T("Penyerang")], ['def', T("Bertahan")]], () => siegeSide, v => siegeSide = v),
          sel(T("Musim"), [['timur', T("Musim Timur (kering)")], ['barat', T("Musim Barat (hujan)")]], () => season, v => season = v),
          sel(T("Anggaran pasukan"), [[5000, T("Kecil (5.000)")], [9000, T("Sedang (9.000)")], [15000, T("Besar (15.000)")], [24000, T("Sangat besar (24.000)")]], () => budget, v => budget = +v)),
        preview);
      preview.innerHTML = '';
      armies.forEach((a, i) => {
        const F = FACTIONS[i === 0 ? me : foe];
        preview.append(el('div', { class: 'ap-col panel', style: { '--c': F.color } }, el('h4', {}, i === 0 ? T("Pasukan Anda: {0}", F.name) : T("Musuh: {0}", F.name)), el('div', {}, ...a.map(u => el('span', { class: 'chip', title: u.name, html: iconSVG(u.cls, 'currentColor', 16) + ' ' + (terrain === 'laut' ? `${L(shipOf(F.culture, u.id).name)}: ` : '') + u.name })))));
      });
      box.append(el('div', { class: 'row' }, el('button', { onclick: () => this.home() }, T("Kembali")), el('button', { onclick: () => { armies = null; seedBump++; render(); } }, T("Acak ulang pasukan")),
        el('button', { class: 'btn-primary', onclick: () => {
          const toUnits = (list, f) => [{ t: GENERAL_UNIT[FACTIONS[f].culture].id, men: GENERAL_UNIT[FACTIONS[f].culture].men, general: true, army: 'c', idx: -1, faction: f }, ...list.map((d, i) => ({ t: d.id, men: d.men, army: 'c', idx: i, faction: f }))];
          const iAtt = siegeSide === 'att';
          const [cm, cf] = contrastColors(FACTIONS[me].color, FACTIONS[foe].color);
          const mine = { name: FACTIONS[me].name, faction: me, color: cm, units: toUnits(armies[0], me), isPlayer: true, techs: ['formasi'] };
          const theirs = { name: FACTIONS[foe].name, faction: foe, color: cf, units: toUnits(armies[1], foe), isPlayer: false, techs: ['formasi'] };
          const seed = Math.floor(Math.random() * 1e9);
          if (terrain === 'laut') { const ship = x => ({ ...x, sea: 3, units: x.units.map(u => ({ ...u, culture: FACTIONS[u.faction].culture })) }), two = [ship(mine), ship(theirs)]; this.app.runCustomBattle({ seed, title: T("Pertempuran laut"), naval: { wind: { a: makeRng(seed)() * Math.PI * 2, v: 1 }, rain: season === 'barat', season }, sides: iAtt ? two : two.reverse() }); return; }
          this.app.runCustomBattle({ seed, title: T("Pertempuran Kustom"), terrainOpts: { terrain, walls, seed, season, culture: FACTIONS[iAtt ? foe : me].culture, religion: FACTIONS[iAtt ? foe : me].religion }, sides: iAtt ? [mine, theirs] : [theirs, mine] });
        } }, T("Mulai pertempuran"))));
    };
    let seedBump = 0;
    function autoArmy(f, budget, salt) {
      const F = FACTIONS[f]; const rng = makeRng(Date.now() % 100000 + salt * 7 + seedBump * 13);
      const homeRegions = new Set(MAP.provinces.filter(p => p.owner === f).map(p => PROV_REGION[p.id]));
      const roster = [...UNITS_BY_CULTURE[F.culture], ...[...homeRegions].flatMap(r => UNITS_BY_REGION[r] || [])].filter(u => !u.tech || (F.techs || []).includes(u.tech) || (u.traitFree && fmod(f, u.traitFree)));
      const out = []; let left = budget;
      const want = F.culture === 'stepa' ? ['harcher', 'harcher', 'cav', 'hcav', 'harcher', 'cav', 'spear', 'archer'] : ['spear', 'spear', 'sword', 'archer', 'spear', 'cav', 'archer', 'ele', 'xbow', 'gun', 'art', 'rocket', 'hcav', 'harcher'];
      let guard = 60, k = 0;
      while (left > 300 && out.length < 20 && guard-- > 0) {
        const cls = want[k++ % want.length];
        const opts = roster.filter(u => u.cls === cls && u.cost <= left);
        if (!opts.length) continue;
        const d = rng.pick(opts); out.push(d); left -= d.cost;
      }
      return out.sort((a, b) => (RANGED.has(a.cls) - RANGED.has(b.cls)) || (MOUNTED.has(a.cls) - MOUNTED.has(b.cls)));
    }
    render();
    this.wrap.append(box);
  }
}

// The guide in chapters: contents on the left, one chapter at a time on the right.
export function helpContent(open = 0) {
  const src = el('div', { html: LANG === 'id' ? HELP_ID : helpEn() }).querySelector('.help'), chapters = [];
  for (const n of [...src.children]) if (n.tagName === 'H3') chapters.push([n]); else chapters.at(-1).push(n);
  const page = el('div', { class: 'help help-page', tabindex: '0' }), nav = el('div', { class: 'help-nav', role: 'tablist' });
  const show = i => { page.replaceChildren(...chapters[i]); page.scrollTop = 0; [...nav.children].forEach((b, k) => { b.classList.toggle('on', k === i); b.setAttribute('aria-selected', String(k === i)); }); };
  chapters.forEach(([h], i) => nav.append(el('button', { role: 'tab', onclick: () => show(i) }, h.textContent))); show(open);
  return el('div', { class: 'help-book' }, nav, page);
}
const helpEn = () => {
  return `
  <div class="help">
  <h3>Your first turns</h3>
  <ol>
    <li><b>Click your capital.</b> Its panel opens on the right. Press <b>Home</b> to come back to it at any time.</li>
    <li>In the <b>Build</b> tab, start one building. Fields and markets bring gold.</li>
    <li>In the <b>Recruit</b> tab, raise a unit or two. They join the army in the city.</li>
    <li>Press <b>T</b> and choose a technology. Research then runs by itself.</li>
    <li>Click an army's banner, then <b>right-click</b> where it should go.</li>
    <li>Press the <b>red seal</b> at the bottom right to end the turn.</li>
  </ol>
  <p>The list <b>Matters of this turn</b> on the left shows what is still waiting for you: click a line, or press <b>N</b>, to go there. Rest the mouse on any number or button to see what it means.</p>
  <h3>Goal</h3>
  <p>Lead one of Asia's kingdoms from the year 1405. Win by <b>conquest</b> (55 provinces and 3 capitals of great realms), <b>Mandala</b> (8 vassals and Prestige 80), <b>trade</b> (200,000 gold and 8 trade agreements), or by reaching your realm's <b>historic goal</b>.</p>
  <h3>Campaign map</h3>
  <ul>
    <li><b>Left-click</b> a province to see details, build and recruit. <b>Click a banner</b> to select an army.</li>
    <li>With an army selected, <b>right-click</b> a destination to move, sail or attack. Reachable provinces are highlighted.</li>
    <li>Pan by dragging with the left button, with WASD/arrows, or by moving the mouse to the screen edge. Zoom with the wheel. <b>Tab</b> selects the next army.</li>
    <li><b>Ctrl+Enter</b> ends the turn. One turn is one monsoon season (6 months).</li>
    <li>Shortcuts: <b>N</b> next matter, <b>Home</b> capital, <b>+</b> / <b>−</b> zoom, <b>Q</b> diplomacy, <b>T</b> technology, <b>K</b> kingdom, <b>F1</b> guide, <b>Esc</b> deselect. <b>F6</b> moves the keyboard to the buttons at the top.</li>
  </ul>
  <h3>Regional troops</h3>
  <p>Every province belongs to a recruitment region with its own signature troops: Dayak headhunters in Borneo, Rajput cavalry in Rajputana, wakō in western Japan and more. Whoever holds the province can raise them, as long as its people are of the same culture or order is 0 or higher. They need no strategic resources. The <b>Recruitment regions</b> map mode shows the regions.</p>
  <h3>Historical figures</h3>
  <p>Rulers succeed one another as in history, each with a talent for the realm. Famous generals and admirals such as Zheng He, Hang Tuah or Minye Kyawswa join your armies when their time comes, and court figures like Ulugh Beg or Tun Perak help the realm. See them in the Kingdom screen (K). A general who falls in battle is gone for good.</p>
  <h3>Realm and commander traits</h3>
  <p>Every realm, great or small, has its own trait with bonuses and drawbacks (Kingdom screen, K): Majapahit's junk fleets and cetbang, Mongol nomads who ride further across the steppe, Vijayanagara's fortress cities and diamond mines. Commanders carry traits too: great figures have a signature talent (Zheng He's Treasure Fleet, Lê Lợi's jungle ambushes), every other general is born with one that suits his culture, and all of them earn new ones from their record — City Taker after three stormed cities, Forest Tiger after three wins in the jungle, or Coward after too many defeats. Click an army to see them.</p>
  <h3>The Mandala system</h3>
  <p>Power weakens with distance from the capital. Provinces in the <b>Outer</b> ring suffer high corruption and low order. Realms far from your capital are better made <b>vassals</b> (Diplomacy → Quick Deal → Submit as vassal), paying 25% tribute every turn. They must be neighbours, much weaker, and impressed by your Prestige.</p>
  <h3>Public order</h3>
  <p>Low order for 3 turns sparks rebellion. Raise it with places of worship, garrisons, low taxes and the Law Code technology. Over time the people's culture and faith blend with their ruler's.</p>
  <h3>Population</h3>
  <p>Every province has three classes of people. <b>Commoners</b> fill militia and tier 1–2 units and pay taxes, <b>Nobles</b> fill tier 3 units and grow very slowly, <b>Locals</b> fill the regional troops of their own land. Recruiting and refilling an army takes real people away, so a realm that bleeds every season runs dry. The <b>Population</b> map mode shows who lives where.</p>
  <h3>Bargaining</h3>
  <p>Diplomacy (Q) shows the <b>Deal Value</b> of every offer with all its causes: the other side signs at 0 or more. Combine gold, provinces, resources, pacts, alliances and access on the bargaining table, or sign with one click in <b>Quick Deal</b>. <b>Reliability</b> falls when you break your word and makes every later promise worth less.</p>
  <h3>Loyalty and ambition</h3>
  <p>Commanders and the governors of far regions have loyalty and ambition (Kingdom screen, K). When ambitious people become disloyal you are warned at least 2 turns before they can rise. Give a gift, grant a title, or dismiss them. If a commander rebels, discontented governors may join at once. Commanders take their armies with them; governors take their regions and may bring a fallen realm back to life.</p>
  <h3>Agents and fog of war</h3>
  <p>Foreign armies are only visible near your own lands, armies, friends and agents. Hire agents in the <b>Agents</b> tab of your province: <b>Spies</b> open gates, poison granaries and kill commanders, <b>Envoys</b> improve relations or turn subjects, <b>Religious Teachers</b> calm the people and spread their teaching, <b>Merchants</b> earn gold in the cities of trade partners. Buildings and technology set how many you may keep.</p>
  <h3>Monsoons</h3>
  <p>The west monsoon carries ships east, the east monsoon carries them west: sailing with the wind reaches further. The west monsoon also brings rain, soaking gunpowder and spreading disease in the forests among foreign troops.</p>
  <h3>Sieges</h3>
  <p>Attack a walled city and choose <b>Besiege the city</b> to surround it over several turns. Its granaries run down, siege works (ladders, a ram, a siege tower, sapping) are built outside, and the escalation meter climbs from hunger to cracked walls to a burning city. A harbour that is not blockaded keeps feeding it. The besieged can sally out, and a relief army fights the besiegers together with the garrison.</p>
  <p>In the assault, <b>right-click</b> a gate or a stretch of wall to break, climb or bombard it. Taking a gate opens it for your riders and stops the hot oil. Hold the <b>city centre</b> for two minutes and the city falls. Fire spreads from house to house with the wind; rain holds it back. Stone cities need engines, terraced castles can be climbed without ladders, moated towns can only be reached over their gate bridges until a wall comes down, and an ordu defends itself in the open field.</p>
  <h3>Settings and sound</h3>
  <p><b>Settings</b> also holds the size of text and buttons (90–150%), colours that are safe for colour blindness, and the reminders for new players.</p>
  <p>Set music, effects and narrator volume in <b>Settings</b>, where you can also switch the language. The narrator uses the voices of Windows/Edge; online Edge voices need an internet connection.</p>
  <h3>Real-time battles</h3>
  <ul>
    <li><b>Click</b> or drag a box to select units. <b>Shift</b> adds to the selection. <b>Ctrl+A</b> selects all.</li>
    <li><b>Right-click</b> the ground to move, an enemy to attack. Double right-click to run.</li>
    <li><b>Drag with the right button</b> to form a line; units face forward from the line.</li>
    <li><b>Space</b> pause, <b>1–3</b> speed, <b>R</b> run/walk, <b>H</b> halt, <b>F</b> fire at will. Camera: WASD, screen edge, middle button, or click the minimap.</li>
    <li>Spears that stand still for a moment take the whole charge bonus from riders in front and turn part of it against them. Hit them in the flank or rear, where a unit keeps only 60% or 25% of its defence. A charge bonus fades over 13 seconds, so pull riders back and charge again.</li>
    <li>Shields stop missiles from the front only. Bows shoot over your own men; handguns and cannon need a clear line. Fire and explosions can drive elephants amok.</li>
    <li><b>Formations:</b> <b>T</b> shield or spear wall, <b>L</b> loose order against missiles, <b>B</b> wedge for riders, <b>K</b> hollow square without flanks. <b>J</b> skirmish mode falls back on its own, <b>G</b> guard mode does not pursue.</li>
    <li><b>Army doctrines</b> are chosen before the battle. The bonus grows while your units stand in the shape listed on the left of the screen.</li>
    <li>Hover over a unit to see its fatigue, remaining armour, chance to hit, and everything that raises or lowers its morale.</li>
    <li>Morale decides everything: attacks on the flank or rear, the death of the general and fleeing comrades all lower it. A general nearby raises it.</li>
  </ul>
  </div>`;
};
const HELP_ID = `
  <div class="help">
  <h3>Giliran pertama</h3>
  <ol>
    <li><b>Klik ibu kotamu.</b> Panelnya terbuka di kanan. Tekan <b>Home</b> untuk kembali ke sana kapan saja.</li>
    <li>Di tab <b>Bangun</b>, mulai satu bangunan. Sawah dan pasar menghasilkan emas.</li>
    <li>Di tab <b>Rekrut</b>, ambil satu atau dua unit. Mereka bergabung dengan pasukan di kota itu.</li>
    <li>Tekan <b>T</b> lalu pilih satu teknologi. Riset berjalan sendiri setelah itu.</li>
    <li>Klik bendera pasukan, lalu <b>klik kanan</b> tempat tujuannya.</li>
    <li>Tekan <b>segel merah</b> di kanan bawah untuk mengakhiri giliran.</li>
  </ol>
  <p>Daftar <b>Urusan giliran ini</b> di kiri menunjukkan apa yang masih menunggumu: klik barisnya, atau tekan <b>N</b>, untuk langsung ke sana. Diamkan kursor di atas angka atau tombol mana pun untuk melihat artinya.</p>
  <h3>Tujuan</h3>
  <p>Pimpin satu kerajaan Asia mulai tahun 1405. Menangkan dengan <b>penaklukan</b> (55 provinsi dan 3 ibu kota kerajaan besar), <b>Mandala</b> (8 vassal dan Wibawa 80), <b>perdagangan</b> (200.000 emas dan 8 perjanjian dagang), atau capai <b>tujuan sejarah</b> kerajaanmu.</p>
  <h3>Peta kampanye</h3>
  <ul>
    <li><b>Klik kiri</b> provinsi: lihat detail, bangun, dan rekrut. <b>Klik bendera</b> pasukan untuk memilihnya.</li>
    <li>Dengan pasukan terpilih, <b>klik kanan</b> provinsi tujuan untuk bergerak, berlayar, atau menyerang. Provinsi terjangkau disorot.</li>
    <li>Geser peta dengan menarik klik kiri, WASD/panah, atau mengarahkan mouse ke tepi layar. Zoom dengan roda mouse. <b>Tab</b> memilih pasukan berikutnya.</li>
    <li><b>Ctrl+Enter</b> mengakhiri giliran. Satu giliran = satu musim monsun (6 bulan).</li>
    <li>Pintasan: <b>N</b> urusan berikutnya, <b>Home</b> ibu kota, <b>+</b> / <b>−</b> zoom, <b>Q</b> diplomasi, <b>T</b> teknologi, <b>K</b> kerajaan, <b>F1</b> panduan, <b>Esc</b> batal pilih. <b>F6</b> memindahkan keyboard ke tombol di atas.</li>
  </ul>
  <h3>Pasukan khas wilayah</h3>
  <p>Setiap provinsi termasuk satu wilayah rekrutmen dengan pasukan khasnya: pengayau Dayak di Kalimantan, kavaleri Rajput di Rajputana, wakō di Jepang Barat, dan lainnya. Siapa pun yang menguasai provinsi itu dapat merekrut mereka, asalkan penduduknya sebudaya atau ketertibannya 0 atau lebih. Pasukan khas tidak butuh sumber daya strategis. Mode peta <b>Wilayah pasukan</b> menampilkan wilayah-wilayahnya.</p>
  <h3>Tokoh sejarah</h3>
  <p>Para penguasa silih berganti sesuai sejarah, masing-masing dengan keahlian bagi kerajaan. Panglima dan laksamana termasyhur seperti Zheng He, Hang Tuah, atau Minye Kyawswa bergabung dengan pasukanmu saat tiba masanya, dan tokoh istana seperti Ulugh Beg atau Tun Perak membantu kerajaan. Lihat mereka di layar Kerajaan (K). Panglima yang gugur di medan perang tidak akan kembali.</p>
  <h3>Ciri kerajaan dan sifat panglima</h3>
  <p>Setiap kerajaan, besar maupun kecil, punya ciri sendiri berupa bonus dan kelemahan (layar Kerajaan, K): armada jung dan cetbang Majapahit, pengembara Mongol yang berkuda lebih jauh di stepa, kota benteng dan tambang berlian Vijayanagara. Panglima juga punya sifat: tokoh besar memiliki keahlian khas (Armada Harta Zheng He, penyergapan rimba Lê Lợi), panglima lain lahir dengan sifat yang sesuai budayanya, dan semuanya bisa memperoleh sifat baru dari riwayatnya — Penakluk Kota setelah merebut tiga kota, Harimau Hutan setelah tiga kemenangan di hutan, atau Pengecut setelah terlalu sering kalah. Klik pasukan untuk melihatnya.</p>
  <h3>Sistem Mandala</h3>
  <p>Kekuasaan melemah makin jauh dari ibu kota. Provinsi di lingkar <b>Luar</b> menderita korupsi tinggi dan ketertiban rendah. Kerajaan yang jauh dari ibu kotamu lebih baik dijadikan <b>vassal</b> (Diplomasi → Kesepakatan Cepat → Tunduk sebagai vassal) yang membayar upeti 25% tiap giliran. Mereka harus bertetangga denganmu, jauh lebih lemah, dan terkesan oleh Wibawamu.</p>
  <h3>Ketertiban</h3>
  <p>Ketertiban rendah selama 3 giliran memicu pemberontakan. Naikkan dengan tempat ibadah, pasukan yang berjaga, pajak rendah, dan teknologi Kitab Hukum. Budaya dan kepercayaan penduduk perlahan membaur dengan penguasa.</p>
  <h3>Populasi</h3>
  <p>Setiap provinsi dihuni tiga kelas. <b>Rakyat</b> mengisi milisi dan unit tingkat 1–2 serta membayar pajak, <b>Bangsawan</b> mengisi unit tingkat 3 dan tumbuh sangat lambat, <b>Lokal</b> mengisi pasukan khas tanahnya sendiri. Merekrut dan mengisi ulang pasukan benar-benar mengurangi penduduk, jadi kerajaan yang terus berperang akan kehabisan orang. Mode peta <b>Populasi</b> menunjukkan sebarannya.</p>
  <h3>Berunding</h3>
  <p>Diplomasi (Q) menampilkan <b>Nilai Kesepakatan</b> setiap tawaran beserta semua sebabnya: pihak lain setuju jika nilainya 0 atau lebih. Gabungkan emas, provinsi, sumber daya, pakta, aliansi, dan akses di meja runding, atau tanda tangani dengan sekali klik di <b>Kesepakatan Cepat</b>. <b>Keandalan</b> turun jika kamu ingkar janji, dan membuat semua janji berikutnya dinilai lebih rendah.</p>
  <h3>Loyalitas dan ambisi</h3>
  <p>Panglima dan gubernur wilayah jauh punya loyalitas dan ambisi (layar Kerajaan, K). Jika orang yang ambisius menjadi tidak setia, kamu diperingatkan sedikitnya 2 giliran sebelum ia bisa memberontak. Beri hadiah, anugerahi gelar, atau copot dia. Jika seorang panglima memberontak, gubernur yang tidak puas bisa langsung ikut. Panglima membawa pasukannya; gubernur membawa wilayahnya dan bisa menghidupkan lagi kerajaan yang sudah runtuh.</p>
  <h3>Agen dan kabut perang</h3>
  <p>Pasukan asing hanya terlihat di dekat wilayah, pasukan, sahabat, dan agenmu. Sewa agen di tab <b>Agen</b> pada provinsimu: <b>Telik Sandi</b> membuka gerbang, meracuni lumbung, dan membunuh panglima, <b>Duta</b> mempererat hubungan atau menghasut bawahan, <b>Pemuka Agama</b> menenangkan rakyat dan menyebarkan ajarannya, <b>Saudagar</b> mencari emas di kota mitra dagang. Jumlahnya ditentukan bangunan dan teknologi.</p>
  <h3>Musim monsun</h3>
  <p>Musim Barat mendorong kapal ke timur, Musim Timur ke barat: berlayar searah angin menjangkau lebih jauh. Musim Barat juga membawa hujan yang membuat mesiu basah dan penyakit di hutan bagi pasukan asing.</p>
  <h3>Pengepungan</h3>
  <p>Serang kota bertembok lalu pilih <b>Kepung kota</b> untuk mengurungnya selama beberapa giliran. Lumbungnya menipis, alat kepung (tangga, pendobrak, menara kepung, terowongan) dibuat di luar, dan meter eskalasi naik dari kelaparan, tembok retak, sampai kota terbakar. Pelabuhan yang tidak diblokade terus mengirim pangan. Pihak yang dikepung bisa keluar menyerang, dan pasukan bantuan melawan pengepung bersama garnisun.</p>
  <p>Saat menyerbu, <b>klik kanan</b> gerbang atau ruas tembok untuk mendobrak, memanjat, atau membombardirnya. Gerbang yang direbut terbuka bagi kavaleri dan menghentikan minyak panas. Pertahankan <b>pusat kota</b> selama dua menit maka kota jatuh. Api menjalar dari rumah ke rumah mengikuti angin; hujan menahannya. Kota batu butuh alat kepung, kastel berteras bisa dipanjat tanpa tangga, kota berparit hanya bisa dicapai lewat jembatan gerbang sampai temboknya runtuh, dan ordu bertahan di lapangan terbuka.</p>
  <h3>Pengaturan dan suara</h3>
  <p>Di <b>Pengaturan</b> kamu bisa mengubah ukuran tulisan dan tombol (90–150%), memakai warna yang aman untuk buta warna, dan mengatur pengingat bagi pemain baru.</p>
  <p>Atur volume musik, efek, dan narator di <b>Pengaturan</b>, tempat kamu juga bisa mengganti bahasa. Narator memakai suara bahasa Indonesia milik Windows/Edge: sambungkan internet untuk suara daring Microsoft Edge, atau pasang paket ucapan bahasa Indonesia di Windows.</p>
  <h3>Pertempuran real-time</h3>
  <ul>
    <li><b>Klik</b> atau tarik kotak untuk memilih unit. <b>Shift</b> menambah pilihan. <b>Ctrl+A</b> memilih semua.</li>
    <li><b>Klik kanan</b> tanah: bergerak. Klik kanan musuh: menyerang. Klik kanan dua kali: berlari.</li>
    <li><b>Tarik klik kanan</b>: bentuk barisan sepanjang garis; unit menghadap ke depan garis.</li>
    <li><b>Spasi</b> jeda, <b>1–3</b> kecepatan, <b>R</b> lari/jalan, <b>H</b> berhenti, <b>F</b> tembak bebas. Kamera: WASD, tepi layar, tombol tengah, atau klik peta kecil.</li>
    <li>Tombak yang sudah diam sejenak menghapus seluruh bonus terjangan penunggang dari depan dan memantulkan sebagian ke mereka. Serang dari samping atau belakang: di sana pertahanan unit tinggal 60% atau 25%. Bonus terjangan habis dalam 13 detik, jadi tarik kavaleri mundur lalu terjang lagi.</li>
    <li>Perisai hanya menahan proyektil dari depan. Panah melengkung melewati kawan; senapan dan meriam butuh garis tembak yang bersih. Api dan ledakan bisa membuat gajah mengamuk.</li>
    <li><b>Formasi:</b> <b>T</b> dinding perisai atau tombak, <b>L</b> barisan longgar menghadapi panah, <b>B</b> baji untuk kavaleri, <b>K</b> kotak berongga tanpa sisi lemah. <b>J</b> jaga jarak mundur sendiri, <b>G</b> jaga posisi tidak mengejar.</li>
    <li><b>Taktik pasukan</b> dipilih sebelum pertempuran. Bonusnya tumbuh selama unit berdiri dalam bentuk yang tertulis di kiri layar.</li>
    <li>Arahkan kursor ke unit untuk melihat kelelahan, sisa zirah, peluang kena, dan semua yang menaikkan atau menurunkan moralnya.</li>
    <li>Moral menentukan segalanya: serangan dari samping/belakang, gugurnya panglima, dan kawan yang kabur menurunkan moral. Panglima di dekat pasukan menaikkan moral.</li>
  </ul>
  </div>`;
void fmt;
