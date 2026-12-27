// Campaign screen: HUD, panels, dialogs, turn flow and battle hand-off.
import { PROV, PROV_IDS, NB } from '../core/world.js';
import { FACTIONS, CULTURES, RELIGIONS } from '../data/factions.js';
import { UNITS, CLASS_NAMES, RANGED, GENERAL_UNIT } from '../data/units.js';
import { BUILDINGS, BUILDING_ORDER, TECHS, TECH_TREES, RESOURCES, TERRAIN, WALL_NAMES } from '../data/buildings.js';
import * as R from '../core/rules.js';
import * as M from '../core/military.js';
import * as D from '../core/diplomacy.js';
import * as SG from '../core/siege.js';
import * as N from '../core/naval.js';
import { SHIPS } from '../data/naval.js';
import { shipKey } from '../battle/naval.js';
import { STAGES, GEAR, GEAR_ORDER, FORT_OF, FORTS } from '../data/siege.js';
import { endTurn, resolveOffer, offerText, victoryProgress, VICTORY } from '../core/turn.js';
import { yearOf, seasonOf, SEASON_NAME, serialize } from '../core/state.js';
import { MapView, RES_ICON, legendOf } from './mapview.js';
import { modal, alertBox, confirmBox, confirmDanger, toast, closeTop } from './modal.js';
import { iconSVG, uiIcon, buildingIcon } from './icons.js';
import { audio, REGION_MUSIC } from '../audio.js';
import { openSettings } from './settings.js';
import { el, fmt, sign, clamp, hexToRgb } from '../core/util.js';
import { saveGame, listSaves } from '../storage.js';
import { T, L, msgText } from '../i18n/index.js';
import { FIGURES, FIG } from '../data/figures.js';
import { rulerOf, courtOf, commandersOf, upcomingOf, figTitle, realmTraitText, genTraitText, figOfArmy, realmCount, figState } from '../core/figures.js';
import { PROV_REGION, REGIONS, regionName } from '../data/regions.js';
import { UNITS_BY_REGION } from '../data/units.js';
import { factionTraitBlock, generalTraitChips } from './traitsui.js';
import { openDiplomacy, dealLists, trustMeter } from './diplomacy-ui.js';
import { courtSection, personBox } from './court-ui.js';
import { portrait } from './portrait-ui.js';
import { agentPanel, agentRows, hirePanel, agentLine } from './agents-ui.js';
import * as A from '../core/agents.js';
import * as PO from '../core/politics.js';
import { popCap, popGrowth, realmPop, classOf } from '../core/population.js';
import { POP, CLASSES } from '../data/population.js';
import { inCity, together } from '../core/geo.js';
import { agendaBox, newsBox, matterText, goMatter, nextMatter } from './agenda-ui.js';
import { stepsBox, markStep } from './steps.js';
import { prefs, savePrefs, uiScale } from './prefs.js';
import { orderAt, apBar, raidButtons, nodeList, nodeTip, planTip } from './map3d-ui.js';


export class CampaignUI {
  // `engine`: hasil loadMap3D() untuk peta 3D, atau null untuk peta 2.5D.
  constructor(root, state, app, engine = null) {
    this.root = root; this.state = state; this.app = app; this.stamp = 0;
    this.matters = []; this.selProv = null; this.selArmy = null; this.selAgent = null; this.reach = null; this.armySel = new Set(); this.provTab = 'ringkasan';
    this.busy = false; this.alive = true;
    this.build();
    this.map = engine ? new engine.MapView3D(this.mapCanvas, this, engine) : new MapView(this.mapCanvas, this); this.is3d = !!engine;
    const cap = state.factions[state.player].capital;
    if (cap) this.map.centerOn(cap, 0.8, true);
    this.refresh();
    this.last = performance.now();
    requestAnimationFrame(t => this.loop(t));
    this.onKey = e => this.key(e); window.addEventListener('keydown', this.onKey);
    this.onUi = () => { this.stamp++; this.renderLeft(); this.refreshModes(); }; window.addEventListener('mandala-ui', this.onUi);
    this.music();
    setTimeout(() => this.startOfTurn(true), 200);
  }
  music() { audio.playMusic(REGION_MUSIC[FACTIONS[this.me].culture] || 'nusantara', 3); }
  destroy() { this.alive = false; this.map.destroy?.(); window.removeEventListener('keydown', this.onKey); window.removeEventListener('mandala-ui', this.onUi); this.wrap.remove(); }
  get s() { return this.state; }
  get me() { return this.state.player; }

  // ---------------- layout ----------------
  build() {
    this.wrap = el('div', { class: 'campaign-screen' });
    this.mapCanvas = el('canvas', { class: 'map-canvas' });
    this.top = el('div', { class: 'topbar' });
    this.side = el('div', { class: 'sidepanel panel hidden' });
    this.armyPanel = el('div', { class: 'armypanel panel hidden' });
    this.left = el('div', { class: 'leftcol' });
    const nav = (icon, title, fn) => el('button', { class: 'ib', title, 'aria-label': title, onclick: fn, html: uiIcon(icon, 20) }), zoom = f => () => { const c = this.mapCanvas; this.map.zoomAt(c.clientWidth / 2, c.clientHeight / 2, f); };
    this.nav = el('div', { class: 'mapnav panel' }, nav('plus', T('Perbesar peta (+)'), zoom(1.35)), nav('home', T('Ke ibu kota (Home)'), () => this.goHome()), nav('minus', T('Perkecil peta (−)'), zoom(1 / 1.35)), nav('next', T('Pasukan berikutnya yang masih bisa bergerak (Tab)'), () => this.cycleArmy()));
    this.zoomBy = f => zoom(f)();
    this.endBtn = el('button', { class: 'endturn', 'data-sfx': 'none', title: T("Akhiri giliran (Ctrl+Enter)"), onclick: () => this.doEndTurn() },
      el('span', { class: 'ring', html: SEAL_RING }), el('span', { class: 'seal' }), el('span', { class: 'todo hidden' }), el('span', { class: 'lbl' }));
    this.modes = el('div', { class: 'mapmodes', role: 'group', 'aria-label': T('Warna peta') }, ...[
      ['politik', T("Politik"), T('Warna tiap kerajaan.')], ['diplomasi', T("Diplomasi"), T('Siapa musuh, sekutu, vassal, dan mitra dagang kita.')], ['mandala', T("Mandala"), T('Jarak dari ibu kota: makin luar makin tinggi korupsi.')],
      ['ketertiban', T("Ketertiban"), T('Provinsi mana yang rawan memberontak.')], ['sumber', T("Medan & sumber"), T('Jenis medan dan sumber daya.')], ['kepercayaan', T("Kepercayaan"), T('Kepercayaan mayoritas tiap provinsi.')],
      ['wilayah', T("Wilayah pasukan"), T('Wilayah asal pasukan khas.')], ['populasi', T('Populasi'), T('Padat atau jarangnya penduduk.')], ['loyalitas', T('Loyalitas'), T('Kesetiaan gubernur kita.')]].map(([k, t, tip]) =>
      el('button', { 'data-mode': k, title: `${t}\n${tip}`, onclick: () => { this.map.mode = k; this.refreshModes(); } }, t)));
    this.legend = el('div', { class: 'maplegend hidden' });
    this.tip = el('div', { class: 'maptip hidden' });
    this.busyEl = el('div', { class: 'busy hidden' }, el('div', { class: 'busy-box panel' }, el('div', { class: 'busy-title' }, T("Kerajaan lain sedang bergerak")), el('div', { class: 'busy-fac' }), el('div', { class: 'bar' }, el('i'))));
    this.wrap.append(this.mapCanvas, this.top, el('div', { class: 'mapbar' }, this.modes), this.legend, this.left, this.side, this.armyPanel, this.nav, this.endBtn, this.tip, this.busyEl);
    this.root.append(this.wrap);
  }
  refreshModes() {
    for (const b of this.modes.children) b.classList.toggle('on', b.dataset.mode === this.map.mode);
    const l = legendOf(this.map.mode); this.legend.classList.toggle('hidden', !l); if (!l) return;
    this.legend.replaceChildren(...(l.gradient ? [el('span', {}, l.ends[0]), el('i', { class: 'grad', style: { background: `linear-gradient(90deg, ${l.gradient.join(', ')})` } }), el('span', {}, l.ends[1])] : l.chips.map(([c, n]) => el('span', { class: 'lg' }, el('i', { style: { background: c } }), n))));
  }
  loop(t) {
    if (!this.alive) return;
    const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
    if (this.wrap.isConnected && this.wrap.style.display !== 'none') this.map.render(dt);
    requestAnimationFrame(tt => this.loop(tt));
  }
  key(e) {
    if (document.querySelector('.modal-back') || this.busy || this.wrap.style.display === 'none') return;
    if (e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase(), focused = document.activeElement?.matches?.('.campaign-screen button:focus-visible');
    if (k === 'enter' && (e.ctrlKey || e.shiftKey)) this.doEndTurn();
    else if (k === 'escape') this.clearSelection();
    else if (k === 'f1') { e.preventDefault(); this.openHelp(); }
    else if (k === 'q') this.openDiplomacy();
    else if (k === 't') this.openTech();
    else if (k === 'k') this.openKingdom();
    else if (k === 'n') { if (!nextMatter(this)) toast(T('Semua beres. Giliran bisa diakhiri.')); }
    else if (k === 'home') { e.preventDefault(); this.goHome(); }
    else if (k === '+' || k === '=') this.zoomBy(1.35);
    else if (k === '-') this.zoomBy(1 / 1.35);
    // Tab picks the next army, unless the player is walking through the buttons with the keyboard (F6 starts that).
    else if (k === 'f6') { e.preventDefault(); this.top.querySelector('button')?.focus(); }
    else if (k === 'tab' && !focused && !e.shiftKey) { e.preventDefault(); this.cycleArmy(); }
  }
  goHome() { const c = this.s.factions[this.me].capital; if (c) { this.map.centerOn(c); this.selectProvince(c); } }
  goProvince(pid) { this.map.centerOn(pid); this.selectProvince(pid); }
  goArmy(id) { const a = this.s.armies[id]; if (!a) return; this.selectArmy(id); if (this.is3d) this.map.lookAt(a.x, a.y); else this.map.centerOn(a.prov); }
  goAgent(id) { const a = this.s.agents[id]; if (!a) return; this.selectAgent(id); this.map.centerOn(a.prov); }
  pulseEnd() { this.endBtn.classList.add('pulse'); setTimeout(() => this.endBtn.classList.remove('pulse'), 4000); }

  // ---------------- refresh ----------------
  refresh() {
    this.stamp++;
    const s = this.s, me = this.me, f = s.factions[me], F = FACTIONS[me];
    const inc = R.factionIncome(s, me);
    const season = seasonOf(s.turn);
    this.top.innerHTML = '';
    const goldTip = T('Pemasukan dan pengeluaran tiap giliran') + '\n' + T("Provinsi {0}\nDagang {1}\nUpeti diterima {2}\nPemeliharaan pasukan −{3}{4}", sign(inc.prov * inc.diffMult), sign(inc.trade), sign(inc.tribute), fmt(inc.upkeep), inc.paid ? T("\nUpeti dibayar −{0}", fmt(inc.paid)) : '') + extraMoney(inc).map(([t, v]) => `\n${t} ${v}`).join('');
    const res = (icon, value, sub, title, cls = '', onclick = null) => el('div', { class: 'tb-res' + (onclick ? ' click' : ''), title, onclick, ...(onclick ? { role: 'button', tabindex: '0', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onclick(); } } } : {}) }, el('span', { html: uiIcon(icon, 24) }), el('div', { class: 'v' }, el('b', {}, value), sub ? (typeof sub === 'string' ? el('small', { class: cls }, sub) : sub) : null));
    const cost = f.research ? R.techCost(s, me, f.research.id) : 1;
    const resSub = el('small', {}, f.research ? TECHS[f.research.id].name : T("Pilih riset"));
    const resBox = el('div', {}, resSub, f.research ? el('div', { class: 'mini-bar' }, el('i', { style: { width: clamp(f.research.progress / cost * 100, 0, 100) + '%' } })) : null);
    const lab = (icon, text, fn, key, extra = '') => el('button', { class: 'lab ' + extra, title: `${text}${key ? ` (${key})` : ''}`, onclick: fn, html: T("{0}<span>{1}</span>", uiIcon(icon, 18), text) });
    const ib = (icon, title, fn) => el('button', { class: 'ib', title, onclick: fn, html: uiIcon(icon, 18) });
    this.top.append(
      el('div', { class: 'tb-fac', style: { '--c': F.color }, title: T('Kerajaan (K)'), role: 'button', tabindex: '0', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.openKingdom(); } }, onclick: () => this.openKingdom() }, el('span', { class: 'emb' }, F.name[0]), el('div', { class: 'tb-fac-t' }, el('b', {}, F.name), rulerOf(s, me) ? el('small', {}, figTitle(rulerOf(s, me))) : null)),
      res('gold', fmt(f.gold), T("{0} per giliran", sign(inc.net)), goldTip, inc.net >= 0 ? 'pos' : 'neg', () => this.openKingdom('uang')),
      res('wibawa', Math.round(f.wibawa), T("Wibawa"), T("Wibawa: prestise kerajaan. Menentukan kesetiaan vassal dan ketertiban.")),
      res('research', el('span', { class: 'era' }, R.ERA_NAMES[R.eraOf(s, me)]), resBox, f.research ? T("Riset: {0} ({1}/{2})", TECHS[f.research.id].name, Math.floor(f.research.progress), cost) : T("Belum ada riset"), '', () => this.openTech()),
      res('season', seasonLabel(season), T("Tahun {0}, giliran {1}", yearOf(s.turn), s.turn + 1), season === 'barat' ? `${SEASON_NAME[season]}\n` + T("Musim Barat: angin ke timur, hujan.") : `${SEASON_NAME[season]}\n` + T("Musim Timur: angin ke barat, kering.")),
      el('div', { class: 'tb-spacer' }),
      el('div', { class: 'tb-btns' },
        lab('diplomacy', T("Diplomasi"), () => this.openDiplomacy(), 'Q'),
        lab('tech', T("Teknologi"), () => this.openTech(), 'T', f.research ? '' : 'attn'),
        lab('kingdom', T("Kerajaan"), () => this.openKingdom(), 'K'),
        ib('save', T("Simpan permainan"), () => this.openSave()),
        ib('gear', T("Pengaturan"), () => openSettings()),
        ib('menu', T("Menu"), () => this.openMenu())),
    );
    this.endBtn.querySelector('.seal').innerHTML = T("<span><b>{0}</b><small>{1}</small></span>", yearOf(s.turn), season === 'barat' ? T("Barat") : T("Timur"));
    this.endBtn.querySelector('.lbl').innerHTML = T("Akhiri giliran");
    this.refreshModes();
    this.renderLeft();
    this.renderSide();
    this.renderArmy();
  }
  // First steps, matters of the turn and news, one under the other.
  renderLeft() {
    const s = this.s, news = s.log.filter(l => (l.fac || []).includes(this.me) || ['war', 'fall', 'capital'].includes(l.type) && (l.fac || []).some(x => FACTIONS[x]?.playable)).slice(-7);
    const rows = news.map(l => el(l.prov ? 'button' : 'div', { class: 'lc-log log-' + (l.type || 'x'), onclick: l.prov ? () => this.goProvince(l.prov) : null }, el('span', { class: 'yr' }, yearOf(l.turn)), el('span', { class: 'grow' }, l.msg ? msgText(l.msg) : l.text))).reverse();
    this.left.replaceChildren(...[stepsBox(this), agendaBox(this), newsBox(rows)].filter(Boolean));
    const n = this.matters.length, urgent = this.matters.some(m => m.urgent), dot = this.endBtn.querySelector('.todo'); dot.classList.toggle('hidden', !n); dot.classList.toggle('urgent', urgent); dot.textContent = n;
    const tip = T("Akhiri giliran (Ctrl+Enter)") + (n ? '\n' + this.matters.map(m => '• ' + matterText(m)).join('\n') : ''); this.endBtn.title = tip;
    this.fitLeft();
  }
  // The left column ends above the army panel.
  fitLeft() { this.left.style.bottom = this.armyPanel.classList.contains('hidden') ? '' : this.armyPanel.offsetHeight + 22 + 'px'; }

  // ---------------- selection ----------------
  selectProvince(pid) {
    if (PROV[pid].wild) { this.selProv = null; this.renderSide(); return; }
    this.selProv = pid; this.selArmy = null; this.selAgent = null; this.reach = null; this.armySel.clear();
    const mine = Object.values(this.s.armies).filter(a => a.prov === pid && a.faction === this.me);
    if (!this.is3d && mine.length === 1 && this.s.provinces[pid].owner !== this.me) { this.selectArmy(mine[0].id); return; }
    this.renderSide(); this.renderArmy(); if (pid === this.s.factions[this.me].capital) markStep(this, 'kota');
  }
  selectArmy(id) {
    const a = this.s.armies[id]; if (!a) return;
    if (this.selArmy !== id) audio.play('select');
    this.selArmy = id; this.selAgent = null; this.selProv = a.prov; this.armySel.clear();
    this.reach = a.faction === this.me && !this.is3d ? M.reachable(this.s, a) : null;
    this.renderSide(); this.renderArmy();
  }
  selectAgent(id) {
    const a = this.s.agents[id]; if (!a) return; if (this.selAgent !== id) audio.play('select');
    this.selAgent = id; this.selArmy = null; this.armySel.clear(); this.selProv = a.prov; this.reach = null;
    if (a.faction === this.me && a.moves > 0 && !this.is3d) { const w = A.walk(this.s, a); this.reach = Object.fromEntries(Object.keys(w).filter(p => w[p]).map(p => [p, { agent: true, route: [a.prov, p] }])); }
    this.renderSide(); this.renderArmy();
  }
  clearSelection() { this.selArmy = null; this.selAgent = null; this.selProv = null; this.reach = null; this.armySel.clear(); this.renderSide(); this.renderArmy(); }
  cycleArmy() {
    const list = R.factionArmies(this.s, this.me).filter(a => a.moves > 0);
    if (!list.length) { toast(T('Semua pasukan sudah bergerak giliran ini.')); return; }
    const i = list.findIndex(a => a.id === this.selArmy);
    const a = list[(i + 1) % list.length];
    this.goArmy(a.id);
  }
  rightClickPoint(t) { return orderAt(this, t); }
  onHover(pid, army, mouse, agent, node) {
    if (!pid && !army && !agent) { this.tip.classList.add('hidden'); return; }
    const s = this.s;
    let html = '';
    if (agent) html = `<b>${agentLine(agent)}</b><br>${FACTIONS[agent.faction].name}`;
    else if (army) {
      const F = FACTIONS[army.faction];
      html = T("<b>{0}</b><br>{1} · {2} unit · {3} prajurit", army.general.name, F.name, army.units.length, fmt(army.units.reduce((t, u) => t + u.men, 0)));
      if (this.is3d && this.selArmy && this.selArmy !== army.id && s.armies[this.selArmy]?.faction === this.me && army.faction !== this.me) html += planTip(this, T('Klik kanan: serang'));
    } else if (node) html = nodeTip(this, node) + (this.selArmy ? planTip(this, T('Jarak')) : '');
    else {
      const P = s.provinces[pid], S = PROV[pid];
      if (S.wild) html = T("<b>{0}</b><br>Wilayah liar, tidak bisa dilalui", S.name);
      else {
        html = T("<b>{0}</b> · {1}<br>{2}{3} · {4}", S.name, FACTIONS[P.owner]?.name || '', TERRAIN[S.terrain].name, S.res ? ' · ' + RESOURCES[S.res].name : '', T('kota tingkat {0}', P.level));
        if (this.map.mode === 'wilayah' && PROV_REGION[pid]) html += T("<br>{0}: {1}", T('Pasukan khas {0}', regionName(PROV_REGION[pid])), (UNITS_BY_REGION[PROV_REGION[pid]] || []).map(d => d.name).join(', '));
        if (this.map.mode === 'populasi') html += '<br>' + CLASSES.map(k => `${L(POP[k].name)}: ${fmt(P.pop[k])} / ${fmt(popCap(s, pid, k))}`).join('<br>');
        const gov = this.map.mode === 'loyalitas' && P.owner === this.me && PO.governorOf(s, pid); if (gov) html += '<br>' + T('Gubernur {0}: loyalitas {1}', gov.name, Math.round(gov.loyal));
        if (!A.sees(s, this.me, pid)) html += '<br><span class="dim">' + T('Tertutup kabut: pasukan di sini tidak terlihat.') + '</span>';
        if (this.is3d) { if (this.selAgent || this.selArmy && s.armies[this.selArmy]?.faction === this.me) html += planTip(this, T('Klik kanan: berjalan ke sini')); }
        else if (this.selAgent) { if (this.reach?.[pid]) html += '<br><span class="pos">' + T('Klik kanan: berjalan ke sini') + '</span>'; }
        else if (this.reach && this.reach[pid]) html += T("<br><span class=\"{0}\">{1}</span>", this.reach[pid].hostile ? 'neg' : 'pos', this.reach[pid].hostile ? T("Klik kanan: serang") : this.reach[pid].sea ? T("Klik kanan: berlayar") : T("Klik kanan: bergerak"));
        else if (this.selArmy && s.armies[this.selArmy]?.faction === this.me) {
          const w = M.needsWarToEnter(s, this.me, pid);
          if (w && (NB[s.armies[this.selArmy].prov].includes(pid))) html += T("<br><span class=\"neg\">Damai dengan {0}: perlu menyatakan perang</span>", FACTIONS[w].name);
        }
      }
    }
    this.tip.innerHTML = html; this.tip.classList.remove('hidden');
    const k = uiScale(), r = this.tip.getBoundingClientRect(), W = this.mapCanvas.clientWidth, H = this.mapCanvas.clientHeight;
    this.tip.style.left = Math.max(4, mouse.x + 18 + r.width > W - 6 ? mouse.x - r.width - 12 : mouse.x + 18) / k + 'px'; this.tip.style.top = Math.max(4, Math.min(mouse.y + 16, H - r.height - 6)) / k + 'px';
  }

  async rightClickProvince(pid) {
    if (this.busy) return;
    const s = this.s; const ag = s.agents[this.selAgent];
    if (ag) { if (ag.faction !== this.me || pid === ag.prov) return; if (!A.moveAgent(s, ag, pid)) toast(T('Tidak terjangkau giliran ini.')); else audio.play('page'); this.selectAgent(ag.id); this.refresh(); return; }
    const a = s.armies[this.selArmy];
    if (!a || a.faction !== this.me) return;
    if (pid === a.prov && !this.canStorm(a)) return;
    if (a.moves <= 0) { toast(T("Pasukan ini sudah tidak punya langkah giliran ini.")); return; }
    if (pid === a.prov) { await this.storm(a); return; }
    let reach = this.reach || M.reachable(s, a);
    if (!reach[pid]) {
      const w = M.needsWarToEnter(s, this.me, pid);
      if (w && w !== 'rebels') {
        const truce = D.truceUntil(s, this.me, w) > s.turn;
        const ok = await confirmBox(T("Nyatakan perang?"), T("Wilayah ini milik <b>{0}</b>. Pasukan hanya bisa masuk jika kita berperang dengannya.{1}", FACTIONS[w].name, truce ? T("<br><br><span class=\"neg\">Masih ada gencatan senjata: melanggarnya menurunkan Wibawa dan hubungan dengan semua kerajaan.</span>") : ''), T("Nyatakan perang"));
        if (!ok) return;
        D.declareWar(s, this.me, w); this.warSound(FACTIONS[w].name);
        reach = M.reachable(s, a);
        this.refresh();
        if (!reach[pid]) { toast(T("Wilayah itu terlalu jauh untuk dicapai giliran ini.")); this.reach = reach; return; }
      } else { toast(T("Tidak terjangkau giliran ini.")); return; }
    }
    const res = M.moveArmyTo(s, a, pid); markStep(this, 'gerak');
    audio.play(reach[pid].sea ? 'page' : 'march');
    if (res.battle) { await Promise.race([this.map.waitMoves(), new Promise(r => setTimeout(r, 2000))]); await this.battleFlow(res.battle, true); }
    if (s.armies[a.id]) this.selectArmy(a.id); else this.clearSelection();
    this.refresh();
    this.checkDefeat();
  }

  // ---------------- sieges ----------------
  canStorm(a) { return a.faction === this.me && inCity(this.s, a, a.prov) && SG.canBesiege(this.s, a, a.prov); }
  async storm(a) {
    if (a.moves <= 0) { toast(T("Pasukan ini sudah tidak punya langkah giliran ini.")); return; }
    const b = M.battleAt(this.s, a, a.prov); if (!b) return;
    await this.afterBattle(a, await this.battleFlow(b, true));
  }
  async sally(pid) {
    const b = SG.sallyBattle(this.s, pid, this.me); if (!b) return;
    await this.afterBattle(this.s.armies[b.attacker.armies[0]], await this.battleFlow(b, true));
  }
  async afterBattle(a) { if (a && this.s.armies[a.id]) this.selectArmy(a.id); this.refresh(); this.checkDefeat(); }
  // Everything about a siege in one box: supplies, escalation, blockade, siege works, and what either side can do now.
  siegePanel(pid) {
    const s = this.s, sg = R.siegeOf(s, pid); if (!sg) return null;
    const P = s.provinces[pid], st = SG.stageOf(sg), ours = sg.by === this.me, mine = P.owner === this.me || SG.shutIn(s, pid).some(a => a.faction === this.me), left = Math.max(0, Math.ceil(sg.food / SG.eats(s, pid)));
    const box = el('div', { class: 'siege-box' }, el('div', { class: 'siege-h' }, el('span', { html: uiIcon('siege', 20) }), el('b', {}, T("Dikepung {0}", FACTIONS[sg.by].name)), el('span', { class: 'dim' }, T("giliran ke-{0}", s.turn - sg.since + 1))));
    const bar = (label, val, k, cls, tip) => el('div', { class: 'siege-bar', title: tip }, el('span', {}, label), el('b', { class: cls }, val), el('div', { class: 'meter' }, el('i', { style: { width: clamp(k * 100, 0, 100) + '%' } })));
    box.append(
      bar(T("Persediaan kota"), sg.food > 0 ? T("{0} giliran", left) : T("Habis"), sg.food / sg.maxFood, left <= 2 ? 'neg' : '', T("Lumbung dari pertanian dan tingkat kota. Pelabuhan yang tidak diblokade menambah persediaan. Setelah habis, garnisun kelaparan lalu menyerah.")),
      bar(T("Eskalasi: {0}", L(STAGES[st].name)), `${sg.meter.toFixed(1)} / 3`, sg.meter / 3, '', STAGES.map((x, i) => `${i}. ${L(x.name)}: ${L(x.desc)}`).join('\n')));
    if (PROV[pid].coastal && P.buildings.pelabuhan) box.append(el('div', { class: R.blockaded(s, pid) ? 'warn' : 'dim' }, R.blockaded(s, pid) ? T("Pelabuhan diblokade.") : T("Pelabuhan masih terbuka: pangan datang dari laut.")));
    const have = GEAR_ORDER.filter(k => sg.gear[k]); 
    if (ours) {
      const rate = SG.workRate(s, pid), works = el('div', { class: 'siege-works' });
      for (const k of GEAR_ORDER) { const G = GEAR[k], full = sg.gear[k] >= G.max, on = sg.build === k; works.append(el('button', { class: on ? 'on' : '', disabled: full ? '' : null, title: `${L(G.name)}: ${L(G.desc)}\n${T("Selesai dalam {0} giliran", Math.max(1, Math.ceil((G.cost - (on ? sg.work : Math.min(sg.work, G.cost))) / rate)))}`, onclick: () => { SG.setWork(s, pid, k); this.refresh(); } }, el('span', { html: uiIcon(G.icon, 22) }), el('span', {}, L(G.name)), el('b', { class: 'num' }, `${sg.gear[k]}/${G.max}`), on ? el('div', { class: 'meter' }, el('i', { style: { width: clamp(sg.work / G.cost * 100, 0, 100) + '%' } })) : null)); }
      const a = s.armies[this.selArmy] && inCity(s, s.armies[this.selArmy], pid) && this.canStorm(s.armies[this.selArmy]) ? s.armies[this.selArmy] : SG.besiegers(s, pid).sort((x, y) => y.moves - x.moves || R.armyPower(y) - R.armyPower(x))[0];
      box.append(el('div', { class: 'sec' }, T("Alat kepung")), works, el('button', { class: 'btn-primary wide', disabled: a && a.moves > 0 ? null : '', onclick: () => this.storm(a) }, a && a.moves > 0 ? T("Serbu kota") : T("Serbu kota (giliran depan)")), el('div', { class: 'dim' }, T("Kepungan berakhir jika semua pasukan pengepung pergi.")));
    } else {
      if (have.length) box.append(el('div', { class: 'chips' }, ...have.map(k => el('span', { class: 'chip', title: L(GEAR[k].desc), html: uiIcon(GEAR[k].icon, 14) + `${L(GEAR[k].name)} ${sg.gear[k]}` }))));
      if (mine) { const can = SG.sallyBattle(s, pid, this.me); box.append(el('button', { class: 'btn-primary wide', disabled: can ? null : '', onclick: () => this.sally(pid) }, T("Keluar menyerang")), el('div', { class: 'dim' }, T("Pasukan bantuan dari luar menyerang pengepung bersama garnisun."))); }
    }
    return box;
  }

  // ---------------- battles ----------------
  playerSideOf(b) {
    const sides = M.battleSides(this.s, b);
    if (sides.att.some(u => u.faction === this.me)) return 0;
    if (sides.def.some(u => u.faction === this.me)) return 1;
    return -1;
  }
  // Perkiraan kekuatan kedua pihak: [penyerang, bertahan].
  sidePowers(b, sides) {
    if (b.naval) return [N.sidePower(this.s, b.attacker, sides.att), N.sidePower(this.s, b.defender, sides.def)]; const power = list => list.reduce((t, u) => t + R.unitPower(u), 0);
    return [power(sides.att), power(sides.def) * R.wallPower(b.walls, b.culture, SG.wallWorth(b.siege))];
  }
  battleTitle(b) { return b.naval ? T("Pertempuran laut di dekat {0}", PROV[b.pid].name) : T("Pertempuran di {0}", PROV[b.pid].name); }
  // Kapal tiap pihak, dari yang terbanyak.
  shipList(list) { const c = {}; for (const u of list) { const a = this.s.armies[u.army], k = shipKey(R.armyCulture(a || { faction: u.faction }) || 'nusantara', u.t); c[k] = (c[k] || 0) + 1; } return Object.entries(c).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${n}× ${L(SHIPS[k].name)}`).join(', '); }
  // Angin dan musim bagi pihak kita.
  windBrief(b, side) {
    const w = N.windFor(b, side), text = w > 0.4 ? T("Angin berpihak kepada kita. Kapal layar kita lebih cepat sampai dan lebih mudah menubruk.") : w < -0.4 ? T("Angin bertiup dari arah musuh. Kapal layar kita lambat maju; andalkan kapal dayung.") : T("Angin datang dari samping dan tidak memihak siapa pun.");
    return el('div', { class: 'siege-brief' }, el('b', {}, SEASON_NAME[b.season]), el('p', {}, text), b.naval.rain ? el('p', {}, T("Hujan memadamkan api: panah api hampir tidak berguna.")) : null);
  }
  async battleFlow(b, playerAttacking) {
    const s = this.s;
    const sides = M.battleSides(s, b);
    const pSide = playerAttacking ? 0 : this.playerSideOf(b);
    const [pa, pd] = this.sidePowers(b, sides);
    const myP = pSide === 0 ? pa : pd, enP = pSide === 0 ? pd : pa;
    const ratio = myP / Math.max(1, myP + enP);
    const att = FACTIONS[b.attacker.faction], def = FACTIONS[b.defender.faction];
    const describe = list => {
      if (b.naval) return this.shipList(list); const c = {}; for (const u of list) { const n = u.general ? T("Panglima") : UNITS[u.t].name; c[n] = (c[n] || 0) + 1; }
      return Object.entries(c).map(([n, k]) => `${k}× ${n}`).join(', ');
    };
    const men = list => fmt(list.reduce((t, u) => t + u.men, 0));
    const body = el('div', { class: 'battle-pre' },
      el('p', {}, b.naval ? T("Perairan dekat {0}", PROV[b.pid].name) : `${PROV[b.pid].name} · ${TERRAIN[b.terrain].name}${b.walls ? ' · ' + WALL_NAMES[b.walls] : ''}${b.rebelRising ? T(" · pemberontakan") : ''}`),
      el('div', { class: 'pre-sides' },
        el('div', { class: 'pre-side', style: { '--c': att.color } }, el('h4', {}, T("Penyerang: {0}", att.name)), el('div', { class: 'big' }, T("{0} prajurit", men(sides.att))), el('small', {}, describe(sides.att))),
        el('div', { class: 'pre-side', style: { '--c': def.color } }, el('h4', {}, T("Bertahan: {0}", def.name)), el('div', { class: 'big' }, T("{0} prajurit", men(sides.def))), el('small', {}, describe(sides.def))),
      ),
      el('div', { class: 'balance' }, el('span', {}, T("Perkiraan kekuatan kita")), el('div', { class: 'bar' }, el('i', { style: { width: (ratio * 100).toFixed(0) + '%' } })), el('b', {}, oddsText(ratio))),
    );
    body.append(el('p', { class: 'dim' }, autoNote()));
    const buttons = [{ text: T("Hasil otomatis"), value: 'auto' }, { text: T("Pimpin langsung"), value: 'manual', primary: true }];
    const lead = s.armies[b.attacker.armies[0]], fresh = playerAttacking && b.siege && b.walls && lead && (!inCity(s, lead, b.pid) || !R.siegeOf(s, b.pid)) && SG.canBesiege(s, lead, b.pid);
    if (b.naval) body.append(this.windBrief(b, pSide)); if (b.siege && b.walls) body.append(this.siegeBrief(b)); if (b.sally || b.relief) body.append(el('p', {}, b.sally ? T("Garnisun keluar menyerang pengepung.") : b.rear?.length ? T("Garnisun keluar dan menyerang pengepung dari belakang.") : T("Pasukan bantuan menyerang pengepung.")));
    if (fresh) buttons.unshift({ text: T("Kepung kota"), value: 'siege' });
    if (playerAttacking) buttons.unshift({ text: T("Batal"), value: 'cancel' });
    const title = b.sally || b.relief ? T("Patahkan kepungan!") : b.naval && playerAttacking ? T("Cegat armada musuh!") : playerAttacking ? T("Serbu!") : T("{0} menyerang!", att.name);
    audio.play('horn_signal', { vol: 0.7 });
    const choice = await modal({ title, body, buttons, wide: true, dismiss: false, kind: 'war' });
    if (choice === 'cancel') { const a = s.armies[b.attacker.armies[0]]; if (a) a.pendingPath = null; return null; }
    if (choice === 'siege') { SG.besiege(s, lead, b.pid); audio.play('march'); toast(T("Kepungan dimulai. Alat kepung dibuat tiap giliran.")); this.selectProvince?.(b.pid); this.refresh(); return null; }
    let res;
    if (choice === 'manual') { res = await this.app.runBattle(this.battleSetup(b, sides, pSide)); this.music(); }
    else res = M.autoResolve(s, b);
    const out = M.applyBattle(s, b, res);
    await this.battleSummary(b, res, out, pSide, sides);
    this.refresh();
    return res;
  }
  // What the walls and the siege mean for this assault.
  siegeBrief(b) {
    const F = FORTS[FORT_OF[b.culture] || 'batu'], g = GEAR_ORDER.filter(k => b.siege.gear[k]);
    return el('div', { class: 'siege-brief' }, el('b', {}, L(F.name)), el('p', {}, L(F.desc)),
      el('div', { class: 'chips' }, R.siegeOf(this.s, b.pid) ? el('span', { class: 'chip', title: L(STAGES[b.siege.stage].desc) }, T("Eskalasi: {0}", L(STAGES[b.siege.stage].name))) : null, b.siege.hungry ? el('span', { class: 'chip' }, T("Garnisun kelaparan")) : null, ...(g.length ? g.map(k => el('span', { class: 'chip', title: L(GEAR[k].desc), html: uiIcon(GEAR[k].icon, 14) + `${L(GEAR[k].name)} ${b.siege.gear[k]}` })) : [el('span', { class: 'chip' }, T("Tanpa alat kepung"))])));
  }
  battleSetup(b, sides, pSide) {
    const s = this.s;
    const colA = FACTIONS[b.attacker.faction].color, colD = FACTIONS[b.defender.faction].color;
    const [c0, c1] = contrastColors(pSide === 0 ? colA : colD, pSide === 0 ? colD : colA);
    const colors = pSide === 0 ? [c0, c1] : [c1, c0];
    const seed = (s.seed ^ (s.turn * 9973) ^ b.pid.length * 131) >>> 0;
    if (b.naval) return { ...N.navalSetup(s, b, sides, seed, colors.map((color, i) => ({ color, isPlayer: pSide === i }))), title: this.battleTitle(b) };
    return {
      seed, title: this.battleTitle(b),
      terrainOpts: { terrain: b.terrain, walls: b.walls, seed, season: b.season, culture: b.culture, religion: b.religion, coastal: b.coastal }, siege: b.siege,
      sides: [
        { name: FACTIONS[b.attacker.faction].name, faction: b.attacker.faction, color: colors[0], units: sides.att, isPlayer: pSide === 0, techs: s.factions[b.attacker.faction]?.techs || [], traits: realmCount(s, b.attacker.faction, 'army') ? ['army'] : [] },
        { name: FACTIONS[b.defender.faction].name, faction: b.defender.faction, color: colors[1], units: sides.def, isPlayer: pSide === 1, techs: s.factions[b.defender.faction]?.techs || [], traits: realmCount(s, b.defender.faction, 'army') ? ['army'] : [] },
      ],
    };
  }
  shipLosses(res, side) { const me = side ? 'def' : 'att', en = side ? 'att' : 'def'; return `<p>${T("Kapal kita: {0} karam, {1} direbut. Kapal musuh: {2} karam, {3} direbut.", res.sunk[me], res.prizes[en], res.sunk[en], res.prizes[me])}</p>`; }
  async battleSummary(b, res, out, pSide, before) {
    const won = (res.winner === 'att') === (pSide === 0);
    const lost = (key) => {
      const pre = before[key].reduce((t, u) => t + u.men, 0);
      const post = res[key].reduce((t, r) => t + r.menLeft, 0);
      return [pre, post];
    };
    const [a0, a1] = lost('att'), [d0, d1] = lost('def');
    const mine = pSide === 0 ? [a0, a1] : [d0, d1], theirs = pSide === 0 ? [d0, d1] : [a0, a1];
    const body = `<div class="sum ${won ? 'won' : 'lost'}"><div class="sum-big">${won ? T("Kemenangan!") : T("Kekalahan")}</div>
      <table><tr><th></th><th>${T('Awal')}</th><th>${T('Sisa')}</th><th>${T('Gugur')}</th></tr>
      <tr><td>${T('Pasukan kita')}</td><td>${fmt(mine[0])}</td><td>${fmt(mine[1])}</td><td class="neg">${fmt(mine[0] - mine[1])}</td></tr>
      <tr><td>${T('Musuh')}</td><td>${fmt(theirs[0])}</td><td>${fmt(theirs[1])}</td><td class="pos">${fmt(theirs[0] - theirs[1])}</td></tr></table>
      ${b.naval ? this.shipLosses(res, pSide) : ''}${out.captured ? T("<p><b>{0}</b> kini dikuasai {1}.</p>", PROV[b.pid].name, FACTIONS[out.winner].name) : ''}
      ${out.log.map(l => T("<p>{0}</p>", l)).join('')}${res.auto ? T("<p class=\"dim\">Diselesaikan otomatis.</p>") : ''}</div>`;
    if (res.auto) { audio.stinger(won ? 'victory' : 'defeat'); audio.say(won ? T("Kemenangan di {0}!", PROV[b.pid].name) : T("Kita kalah di {0}.", PROV[b.pid].name), { interrupt: true }); }
    await modal({ title: this.battleTitle(b), body, buttons: [{ text: T("Lanjut"), primary: true }], kind: won ? 'good' : 'bad' });
  }

  // ---------------- turn flow ----------------
  async doEndTurn() {
    if (this.busy || document.querySelector('.modal-back')) return;
    const s = this.s;
    // Only matters that hurt when forgotten stop the player; the rest is a number on the seal.
    const ask = prefs.remind ? this.matters.filter(m => m.kind === 'riset' || m.kind === 'kas') : [];
    if (ask.length) {
      const again = el('input', { type: 'checkbox' }); let pick = null;
      const list = el('div', { class: 'ask-list' }, ...ask.map(m => el('button', { class: 'lc-row urgent', onclick: () => { pick = m; closeTop('go'); } }, el('span', { class: 'grow' }, matterText(m)), el('span', { class: 'go' }, T('Buka')))));
      const go = await modal({ title: T('Akhiri giliran sekarang?'), body: el('div', {}, el('p', {}, T('Masih ada urusan yang sebaiknya diselesaikan dulu:')), list, el('label', { class: 'set-check' }, again, el('span', {}, T('Jangan ingatkan lagi'), el('small', {}, T('Bisa dinyalakan lagi di Pengaturan.'))))), buttons: [{ text: T('Kembali'), value: null }, { text: T('Akhiri saja'), value: 'end', primary: true }] });
      if (again.checked) savePrefs({ remind: false });
      if (pick) { goMatter(this, pick); return; }
      if (go !== 'end') return;
    }
    markStep(this, 'akhiri');
    audio.play('gong'); audio.stopVoice();
    this.endBtn.classList.remove('stamp'); void this.endBtn.offsetWidth; this.endBtn.classList.add('stamp');
    await Promise.race([this.map.waitMoves(), new Promise(r => setTimeout(r, 2000))]);
    this.busy = true; this.busyEl.classList.remove('hidden'); this.clearSelection();
    this.map.recordMoves = true;
    const hooks = {
      progress: (f, p) => { this.busyEl.querySelector('.busy-fac').textContent = FACTIONS[f]?.name || ''; this.busyEl.querySelector('.bar i').style.width = (p * 100) + '%'; },
      battle: async b => {
        const side = this.playerSideOf(b);
        if (side === -1) return M.autoResolve(s, b);
        this.busyEl.classList.add('hidden');
        this.map.playRecorded();
        if (this.is3d && b.field) this.map.lookAt(b.x, b.y, Math.max(this.map.cam.z, 1.1)); else this.map.centerOn(b.pid, Math.max(this.map.cam.z, 0.8));
        await Promise.race([this.map.waitMoves(), new Promise(r => setTimeout(r, 2500))]);
        // the flow applies the battle itself; tell the AI fight() not to apply again
        const res = await this.battleFlowFromAI(b, side);
        this.busyEl.classList.remove('hidden');
        this.map.recordMoves = true;
        return res;
      },
    };
    try {
      await endTurn(s, hooks);
    } catch (err) {
      console.error(err);
      alertBox(T("Terjadi kesalahan"), T("Ada masalah saat memproses giliran: ") + err.message);
    }
    this.busy = false; this.busyEl.classList.add('hidden');
    this.map.recordMoves = false; this.map.playRecorded();
    this.refresh();
    if (this.checkDefeat()) return;
    // autosave
    saveGame('autosave', serialize(s), this.saveMeta()).catch(() => {});
    await this.startOfTurn(false);
  }
  async battleFlowFromAI(b, side) {
    // ai.fight() applies the result returned here, so only decide and run the battle
    const s = this.s; const sides = M.battleSides(s, b);
    const att = FACTIONS[b.attacker.faction];
    const myArmyIds = new Set((side === 0 ? b.attacker.armies : b.defender.armies).filter(id => s.armies[id]?.faction === this.me));
    void myArmyIds;
    const [pa, pd] = this.sidePowers(b, sides);
    const ratio = side === 0 ? pa / (pa + pd) : pd / (pa + pd);
    const body = el('div', { class: 'battle-pre' },
      el('p', {}, b.naval ? T("Armada {0} mencegat armada kita di perairan dekat {1}.", att.name, PROV[b.pid].name) : T("{0} menyerang {1} ({2}{3}).", b.rebelRising ? T("Pemberontak") : att.name, PROV[b.pid].name, TERRAIN[b.terrain].name, b.walls ? ', ' + WALL_NAMES[b.walls] : '')),
      el('div', { class: 'pre-sides' },
        el('div', { class: 'pre-side', style: { '--c': att.color } }, el('h4', {}, T("Penyerang")), el('div', { class: 'big' }, fmt(sides.att.reduce((t, u) => t + u.men, 0)) + T(" prajurit")), el('small', {}, b.naval ? this.shipList(sides.att) : sides.att.length + T(" unit"))),
        el('div', { class: 'pre-side', style: { '--c': FACTIONS[b.defender.faction].color } }, el('h4', {}, T("Bertahan")), el('div', { class: 'big' }, fmt(sides.def.reduce((t, u) => t + u.men, 0)) + T(" prajurit")), el('small', {}, b.naval ? this.shipList(sides.def) : sides.def.length + T(" unit") + (b.defender.garrison ? T(" (termasuk garnisun)") : '')))),
      el('div', { class: 'balance' }, el('span', {}, T("Perkiraan kekuatan kita")), el('div', { class: 'bar' }, el('i', { style: { width: (ratio * 100).toFixed(0) + '%' } })), el('b', {}, oddsText(ratio))),
    );
    if (b.naval) body.append(this.windBrief(b, side)); body.append(el('p', { class: 'dim' }, autoNote()));
    audio.play('war_horn', { vol: 0.7 });
    if (side === 1) audio.say(T("{0} menyerang {1}!", b.rebelRising ? T("Pemberontak") : att.name, PROV[b.pid].name), { interrupt: true });
    const choice = await modal({ title: side === 1 ? T("Kita diserang!") : T("Pertempuran"), body, buttons: [{ text: T("Hasil otomatis"), value: 'auto' }, { text: T("Pimpin langsung"), value: 'manual', primary: true }], wide: true, dismiss: false, kind: 'war' });
    let res;
    if (choice === 'manual') { res = await this.app.runBattle(this.battleSetup(b, sides, side)); this.music(); }
    else res = M.autoResolve(s, b);
    // show a summary after the AI applies it
    const before = sides;
    setTimeout(() => {}, 0);
    this.pendingSummaries = this.pendingSummaries || [];
    this.pendingSummaries.push({ b, res, side, before });
    return res;
  }
  async startOfTurn(first) {
    const s = this.s;
    // battle summaries from the AI phase
    for (const p of (this.pendingSummaries || []).splice(0)) {
      const won = (p.res.winner === 'att') === (p.side === 0);
      if (p.res.auto) audio.stinger(won ? 'victory' : 'defeat');
      const pre = k => p.before[k].reduce((t, u) => t + u.men, 0), post = k => p.res[k].reduce((t, r) => t + r.menLeft, 0);
      const mk = p.side === 0 ? 'att' : 'def', ek = p.side === 0 ? 'def' : 'att';
      await modal({ title: this.battleTitle(p.b), kind: won ? 'good' : 'bad', buttons: [{ text: T("Lanjut"), primary: true }],
        body: T("<div class=\"sum {0}\"><div class=\"sum-big\">{1}</div><table><tr><th></th><th>Awal</th><th>Gugur</th></tr><tr><td>Pasukan kita</td><td>{2}</td><td class=\"neg\">{3}</td></tr><tr><td>Musuh</td><td>{4}</td><td class=\"pos\">{5}</td></tr></table></div>", won ? 'won' : 'lost', won ? T("Kemenangan!") : T("Kekalahan"), fmt(pre(mk)), fmt(pre(mk) - post(mk)), fmt(pre(ek)), fmt(pre(ek) - post(ek))) });
    }
    if (!first && audio.settings.announceTurn) audio.say(T("{0}, tahun {1}.", SEASON_NAME[seasonOf(s.turn)].replace(/\s*\(.*\)/, ''), yearOf(s.turn)), { role: 'advisor' });
    if (first && s.turn === 0) {
      const F = FACTIONS[this.me];
      audio.say(T("Tahun 1405. Paduka memimpin {0}. Tujuan sejarah: {1}", F.name, F.goal.text), { interrupt: true });
      await modal({ title: F.name, kind: 'news', wide: true, buttons: [{ text: T("Mulai memerintah"), primary: true }],
        body: T("<p class=\"intro\">{0}</p><p><b>{1}:</b> {2}</p>{3}<p class=\"dim\">Tips: klik provinsi untuk membangun dan merekrut, klik bendera pasukan lalu klik kanan provinsi tujuan untuk bergerak. Tekan F1 untuk panduan.</p>", F.intro, T('Tujuan sejarah'), F.goal.text, this.introFigures()) });
    }
    const news = s.popups.splice(0); let skip = false;
    for (const [i, raw] of news.entries()) {
      if (skip && !WEIGHTY.has(raw.kind)) continue;
      const p = { ...raw, title: msgText(raw.title), text: msgText(raw.text) };
      if (p.kind === 'war') audio.stinger('war'); else if (p.kind === 'victory') audio.stinger('victory'); else audio.stinger('event', 0.7);
      audio.say(`${p.title}. ${p.text}`);
      if (p.prov) this.map.centerOn(p.prov);
      const left = news.length - i - 1, minor = news.slice(i + 1).some(x => !WEIGHTY.has(x.kind));
      const v = await modal({ title: p.title, body: T("<p>{0}</p>", p.text), kind: p.kind, buttons: [...(!skip && minor ? [{ text: T('Lewati kabar biasa'), value: 'skip', left: true }] : []), { text: left ? T('Berikutnya ({0}/{1})', i + 1, news.length) : T("Baik"), value: 'ok', primary: true }] });
      audio.stopVoice(); if (v === 'skip') skip = true;
    }
    for (const o of s.offers.splice(0)) {
      if (!s.factions[o.from]?.alive) continue;
      const t = offerText(s, o);
      audio.play('notify'); audio.say(t.title, { role: 'advisor' });
      const body = el('div', { html: T("<p>{0}</p><p class=\"dim\">Hubungan mereka dengan kita: {1}</p>", t.text, D.relation(s, o.from, this.me)) });
      if (o.type === 'deal') { if (o.deal.items.some(it => D.blocked(s, o.deal, it))) continue; body.append(dealLists(o.deal, this.me), trustMeter(s, o.from, T('Keandalan mereka'))); }
      const v = await modal({ title: t.title, body, buttons: [{ text: T("Tolak"), value: false }, { text: T("Terima"), value: true, primary: true }], dismiss: false });
      resolveOffer(s, o, v === true);
    }
    this.refresh();
    this.checkDefeat();
  }
  warSound(name) { audio.play('war_horn'); audio.stinger('war', 0.8); if (name) audio.say(T("Perang dinyatakan kepada {0}!", name), { interrupt: true }); }
  checkDefeat() {
    if (!this.s.defeated) return false;
    modal({ title: T("Kerajaan runtuh"), kind: 'bad', dismiss: false, body: T("<p>{0} telah kehilangan seluruh wilayahnya pada tahun {1}. Sejarah akan mencatat perjuanganmu.</p>", FACTIONS[this.me].name, yearOf(this.s.turn)), buttons: [{ text: T("Kembali ke menu utama"), primary: true }] })
      .then(() => this.app.showMenu());
    return true;
  }
  saveMeta() { const s = this.s; return { faction: FACTIONS[s.player].name, factionId: s.player, year: yearOf(s.turn), turn: s.turn }; }

  // ---------------- province panel ----------------
  renderSide() {
    const s = this.s, pid = this.selProv;
    const p = this.side; p.innerHTML = '';
    if (!pid) { p.classList.add('hidden'); return; }
    p.classList.remove('hidden');
    const P = s.provinces[pid], S = PROV[pid], o = P.owner, F = FACTIONS[o];
    const mine = o === this.me;
    p.append(el('div', { class: 'sp-head', style: { '--c': F?.color || '#777' } },
      el('button', { class: 'x', title: T("Tutup (Esc)"), onclick: () => this.clearSelection(), html: uiIcon('close', 16) }),
      el('h2', {}, S.name), el('div', { class: 'sub' }, `${F?.name || T("Tanpa penguasa")}${s.factions[o]?.capital === pid ? T(", ibu kota") : ''}`),
      el('div', { class: 'chips' }, el('span', { class: 'chip' }, TERRAIN[S.terrain].name), S.res ? el('span', { class: 'chip' }, (RES_ICON[S.res] || '') + ' ' + RESOURCES[S.res].name) : null,
        el('span', { class: 'chip' }, T("Kota tingkat {0}", P.level)), S.coastal ? el('span', { class: 'chip', html: uiIcon('sea', 14) + T("Pesisir") }) : null,
        P.buildings.tembok ? el('span', { class: 'chip', html: uiIcon('tembok', 14) + WALL_NAMES[P.buildings.tembok] }) : null,
        PROV_REGION[pid] ? el('span', { class: 'chip', title: T('Wilayah rekrutmen'), html: uiIcon('army', 14) + regionName(PROV_REGION[pid]) }) : null)));
    const sbox = this.siegePanel(pid); if (sbox) p.append(sbox);
    if (this.is3d && (!mine || this.provTab === 'ringkasan')) this.nodeBox = nodeList(this, pid); else this.nodeBox = null;
    if (mine) {
      const tabs = el('div', { class: 'tabs' }, ...[['ringkasan', T("Ringkasan")], ['bangun', T("Bangun")], ['rekrut', T("Rekrut")], ['agen', T('Agen')]].map(([k, t]) => el('button', { class: this.provTab === k ? 'on' : '', onclick: () => { this.provTab = k; this.renderSide(); } }, t)));
      p.append(tabs);
      const body = el('div', { class: 'sp-body' });
      p.append(body);
      if (this.provTab === 'ringkasan') { this.provSummary(body, pid); if (this.nodeBox) body.append(this.nodeBox); }
      else if (this.provTab === 'bangun') this.provBuild(body, pid);
      else if (this.provTab === 'agen') hirePanel(this, body, pid);
      else this.provRecruit(body, pid);
    } else {
      const body = el('div', { class: 'sp-body' }); p.append(body);
      if (o && s.factions[o] && o !== 'rebels') {
        const st = D.status(s, this.me, o);
        const rel = D.relation(s, o, this.me);
        body.append(el('div', { class: 'tiles' },
          tile('diplomacy', D.STATUS_NAMES[st], T("Status"), st === 'perang' ? 'neg' : ''),
          tile('people', sign(rel), T("Sikap pada kita"), rel < 0 ? 'neg' : 'pos'),
          tile('army', `${R.garrisonUnits(s, pid).length}`, T("Unit garnisun"))));
        body.append(el('div', { class: 'sec' }, T("Wilayah")));
        body.append(el('div', { class: 'kv' }, el('span', {}, T("Budaya")), el('b', {}, CULTURES[P.culture]?.name || '-')));
        body.append(el('div', { class: 'kv' }, el('span', {}, T("Kepercayaan")), el('b', {}, RELIGIONS[P.religion]?.name || '-')));
        body.append(el('div', { class: 'kv' }, el('span', {}, T("Tembok")), el('b', {}, WALL_NAMES[P.buildings.tembok || 0]))); if (this.nodeBox) body.append(this.nodeBox);
        const gov = PO.governorOf(s, pid), eyes = gov && A.agentsOf(s, this.me).some(a => a.prov === pid && (a.kind === 'telik' || a.kind === 'duta'));
        if (gov) body.append(el('div', { class: 'sec' }, T('Gubernur {0}', gov.name)), eyes ? personBox(this, { key: '', kind: 'gov', who: gov, region: PROV_REGION[pid], f: o }, () => {}, { traits: false }) : el('div', { class: 'dim' }, T('Kirim Duta atau Telik Sandi ke sini untuk mengetahui kesetiaannya.')));
        body.append(el('button', { class: 'wide', onclick: () => this.openDiplomacy(o), html: T("{0}<span>Diplomasi dengan {1}</span>", uiIcon('diplomacy', 18), FACTIONS[o].name) }));
      } else if (o === 'rebels') body.append(el('p', {}, T("Wilayah ini dikuasai pemberontak. Rebut kembali dengan pasukan.")));
    }
    if (mine && this.provTab !== 'ringkasan') return; // the other tabs need the whole height
    const clear = A.sees(s, this.me, pid), armies = clear ? Object.values(s.armies).filter(a => a.prov === pid) : [];
    if (!clear) p.append(el('div', { class: 'sp-armies dim' }, T('Tertutup kabut: pasukan di sini tidak terlihat.')));
    if (armies.length) {
      const list = el('div', { class: 'sp-armies' }, el('div', { class: 'sec' }, T("Pasukan di sini")));
      for (const a of armies) list.append(el('button', { class: 'army-row', style: { '--c': FACTIONS[a.faction].color }, onclick: () => this.selectArmy(a.id) }, el('i'), el('span', {}, a.general.name), el('span', { class: 'dim' }, T("{0} unit, {1} prajurit", a.units.length, fmt(a.units.reduce((t, u) => t + u.men, 0))))));
      p.append(list);
    }
    const ags = agentRows(this, pid); if (ags) p.append(ags);
  }
  provSummary(body, pid) {
    const s = this.s, P = s.provinces[pid];
    const inc = R.provinceIncome(s, pid), ord = R.provinceOrder(s, pid);
    const ring = R.mandalaRing(s, this.me, pid);
    const incTip = inc.parts.map(([t, v]) => `${t}: +${fmt(v)}`).join('\n') + '\n' + inc.mods.filter(m => m[1]).map(([t, v]) => `${t}: ${sign(v * 100)}%`).join('\n');
    if (P.build) body.append(el('div', { class: 'building-now' }, el('span', { html: uiIcon(P.build.type, 24) }), el('span', { class: 'grow' }, T("Membangun {0} tingkat {1}", R.buildingName(P.build.type, pid, s), P.build.level)), el('b', {}, T("{0} giliran", P.build.turns))));
    const growT = P.level >= 5 ? null : el('div', { class: 'meter' }, el('i', { style: { width: clamp(P.growth / R.growthNeeded(P.level) * 100, 0, 100) + '%' } }));
    body.append(el('div', { class: 'tiles' },
      tile('gold', '+' + fmt(inc.total), T("Pendapatan"), 'pos', incTip),
      tile('order', sign(ord.total * 10), T("Ketertiban"), ord.total < 0 ? 'neg' : 'pos', ord.parts.map(([t, v]) => `${t}: ${sign(v * 10)}`).join('\n')),
      tile('growth', P.level >= 5 ? T("Maks") : `+${R.provinceGrowth(s, pid)}`, P.level >= 5 ? T("Pertumbuhan") : T("Tumbuh {0}/{1}", P.growth, R.growthNeeded(P.level)), '', T("Penduduk tumbuh setiap giliran; saat penuh, kota naik tingkat."), growT),
      tile('wibawa', R.RING_NAMES[ring], T("Lingkar Mandala"), ring === 2 ? 'neg' : '', T("Makin jauh dari ibu kota, makin tinggi korupsi dan makin rendah ketertiban.")),
      tile('gold', Math.round(R.corruption(s, this.me, pid) * 100) + '%', T("Korupsi"), R.corruption(s, this.me, pid) > 0.2 ? 'neg' : ''),
      tile('army', `${R.garrisonUnits(s, pid).length}`, T("Unit garnisun"))));
    if (P.unrest) body.append(el('p', { class: 'warn' }, T("Keresahan {0}/3: pemberontakan pecah jika ketertiban tetap rendah.", P.unrest)));
    body.append(el('div', { class: 'sec' }, T("Ketertiban")));
    body.append(el('div', { class: 'breakdown' }, ...ord.parts.map(([t, v]) => el('div', {}, el('span', {}, t), el('span', { class: v < 0 ? 'neg' : 'pos' }, sign(v * 10))))));
    const regU = UNITS_BY_REGION[PROV_REGION[pid]] || [];
    if (regU.length) body.append(el('div', { class: 'sec' }, T('Pasukan khas {0}', regionName(PROV_REGION[pid]))), el('div', { class: 'chips reg-units' }, ...regU.map(d => el('span', { class: 'chip', title: d.desc || '', html: iconSVG(d.cls, 'currentColor', 14) + d.name }))));
    body.append(el('div', { class: 'sec' }, T("Penduduk")), popBars(s, pid));
    const gp = PO.people(s, this.me).find(x => x.kind === 'gov' && x.region === PROV_REGION[pid]);
    body.append(el('div', { class: 'sec' }, gp ? T('Gubernur {0}', gp.who.name) : T('Gubernur')), gp ? personBox(this, gp, () => this.refresh()) : el('div', { class: 'dim' }, T('Wilayah ibu kota diperintah langsung oleh istana.')));
    body.append(el('div', { class: 'sec' }, T('Rakyat dan kepercayaan')));
    body.append(el('div', { class: 'kv' }, el('span', {}, T("Budaya")), el('b', { class: P.culture !== FACTIONS[this.me].culture ? 'neg' : '' }, CULTURES[P.culture]?.name || '-')));
    body.append(el('div', { class: 'kv' }, el('span', {}, T("Kepercayaan")), el('b', { class: P.religion !== FACTIONS[this.me].religion ? 'neg' : '' }, RELIGIONS[P.religion]?.name || '-')));
  }
  provBuild(body, pid) {
    const s = this.s, P = s.provinces[pid];
    if (P.build) body.append(el('div', { class: 'building-now' }, el('span', { html: uiIcon(P.build.type, 24) }), el('span', { class: 'grow' }, T("{0} tingkat {1}", R.buildingName(P.build.type, pid, s), P.build.level), el('br'), el('small', { class: 'dim' }, T("{0} giliran lagi", P.build.turns))),
      el('button', { class: 'small', onclick: () => { R.cancelBuilding(s, pid); this.refresh(); } }, T("Batalkan"))));
    const opts = R.buildOptions(s, pid).sort((a, b) => b.ok - a.ok), icon = (k, n) => el('span', { html: buildingIcon(k, FACTIONS[P.owner]?.culture, P.religion, n) });
    const row = o => {
      const b = el(o.ok ? 'button' : 'div', { class: 'opt' + (o.ok ? '' : ' off') }, icon(o.type, 30), el('span', { class: 'nm' }, o.name, el('small', { class: 'lv' }, o.level > 1 ? T("Naik ke tingkat {0}", o.level) : T("Bangunan baru")), el('small', {}, BUILDINGS[o.type].desc)),
        el('span', { class: 'cost' }, el('b', { class: s.factions[this.me].gold < o.cost ? 'neg' : '' }, el('span', { html: uiIcon('gold', 14) }), fmt(o.cost)), el('small', {}, T("{0} giliran", o.turns))));
      if (o.ok) b.addEventListener('click', () => { R.startBuilding(s, pid, o.type); audio.play('build'); this.refresh(); toast(T("Mulai membangun {0}.", o.name), 'good'); markStep(this, 'bangun'); });
      else if (!P.build) b.append(el('small', { class: 'why' }, o.reason)); return b;
    };
    const can = opts.filter(o => o.ok), not = opts.filter(o => !o.ok), slots = T("Slot terpakai {0} dari {1}. Pemerintahan dan tembok tidak memakai slot.", R.slotUsed(P), R.buildSlots(s, pid));
    if (can.length) body.append(el('div', { class: 'sec first' }, T('Bisa dibangun sekarang')), el('div', { class: 'blist' }, ...can.map(row)));
    else if (!P.build) body.append(el('p', { class: 'warn' }, opts.length ? T('Belum ada yang bisa dibangun sekarang. Alasannya tertulis di bawah tiap bangunan.') : T('Semua bangunan sudah selesai.')));
    const have = BUILDING_ORDER.filter(k => P.buildings[k]);
    const old = el('div', { class: 'blist' }, ...have.map(k => el('div', { class: 'opt have' }, icon(k, 26), el('span', { class: 'nm' }, R.buildingName(k, pid, s), el('small', {}, BUILDINGS[k].desc)), el('span', { class: 'pips', title: T('Tingkat {0} dari {1}', P.buildings[k], BUILDINGS[k].max) }, ...Array.from({ length: BUILDINGS[k].max }, (_, i) => el('i', { class: i < P.buildings[k] ? 'on' : '' }))))));
    body.append(el('div', { class: 'sec' }, T('Sudah berdiri')), el('div', { class: 'dim gap' }, slots), have.length ? old : el('p', { class: 'dim' }, T("Belum ada bangunan.")));
    if (not.length) body.append(el('div', { class: 'sec' }, P.build ? T('Setelah pembangunan ini selesai') : T('Belum bisa dibangun')), el('div', { class: 'blist' }, ...not.map(row)));
  }
  provRecruit(body, pid) {
    const s = this.s;
    const army = Object.values(s.armies).find(a => inCity(s, a, pid) && a.faction === this.me && a.units.length < R.MAX_UNITS);
    body.append(el('div', { class: 'dim', style: { marginBottom: '8px' } }, army ? T("Unit baru bergabung dengan pasukan {0} ({1}/{2}).", army.general.name, army.units.length, R.MAX_UNITS) : T("Unit baru membentuk pasukan baru ({0}/{1} pasukan).", R.factionArmies(s, this.me).length, R.maxArmies(s, this.me))));
    const opts = R.recruitOptions(s, pid);
    const reg = PROV_REGION[pid];
    const list = el('div', { class: 'rlist' });
    let shownReg = false;
    list.append(el('div', { class: 'sec' }, T('Pasukan kerajaan')));
    if (!opts.some(o => o.ok)) list.prepend(el('p', { class: 'warn' }, T('Belum ada unit yang bisa direkrut sekarang. Alasannya tertulis di bawah tiap unit.')));
    for (const o of opts.sort((a, b) => (a.regional - b.regional) || (b.ok - a.ok) || a.d.tier - b.d.tier)) {
      if (o.regional && !shownReg) { shownReg = true; list.append(el('div', { class: 'sec' }, T('Pasukan khas {0}', regionName(reg))), el('div', { class: 'dim', style: { marginBottom: '6px' } }, T('Siapa pun yang menguasai wilayah ini dapat merekrut mereka. Tidak butuh sumber daya strategis.'))); }
      const d = o.d;
      const b = el(o.ok ? 'button' : 'div', { class: 'opt' + (o.ok ? '' : ' off'), title: unitTip(d) },
        el('span', { html: iconSVG(d.cls, 'currentColor', 26) }), el('span', { class: 'nm' }, d.name, el('small', {}, `${CLASS_NAMES[d.cls]}, ${d.mount === 'ele' ? T('{0} gajah', d.men) : T('{0} prajurit', d.men)}`), el('small', { class: 'stats' }, T('Serang {0} · Bertahan {1} · Zirah {2}', d.atk, d.def, d.arm)), el('small', { class: 'who' }, T('{0} dari {1}', fmt(o.heads), `${L(POP[classOf(d)].name)} (${fmt(s.provinces[pid].pop[classOf(d)])})`))),
        el('span', { class: 'cost' }, el('b', { class: s.factions[this.me].gold < o.cost ? 'neg' : '' }, el('span', { html: uiIcon('gold', 14) }), fmt(o.cost)), el('small', {}, T("gaji {0}", Math.round(d.upk * 0.55)))));
      if (o.ok) b.addEventListener('click', () => {
        const r = M.recruit(s, pid, d.id);
        if (!r.ok) { toast(r.reason, 'bad'); audio.play('ui_error'); } else { toast(T("{0} direkrut.", d.name)); audio.play('recruit'); markStep(this, 'rekrut'); }
        this.refresh();
      });
      else b.append(el('small', { class: 'why' }, o.reason));
      list.append(b);
    }
    body.append(list);
  }

  // ---------------- army panel ----------------
  renderArmy() { this.drawArmy(); this.fitLeft(); }
  drawArmy() {
    const s = this.s, p = this.armyPanel; p.innerHTML = '';
    const ag = s.agents[this.selAgent]; if (ag) { p.classList.remove('hidden'); agentPanel(this, p, ag); return; }
    const a = s.armies[this.selArmy];
    if (!a) { p.classList.add('hidden'); return; }
    p.classList.remove('hidden');
    const mine = a.faction === this.me; const F = FACTIONS[a.faction];
    const total = a.units.reduce((t, u) => t + u.men, 0);
    const G = GENERAL_UNIT[R.armyCulture(a)];
    const stars = Math.floor(a.general.stars || 0);
    p.append(el('div', { class: 'ap-head', style: { '--c': F.color } },
      portrait({ name: a.general.name, faction: a.faction, fig: a.general.fig, culture: R.armyCulture(a) }, { size: 64 }),
      el('span', { class: 'gname' }, a.general.name), stars ? el('span', { class: 'stars', title: T('{0} bintang', stars), html: uiIcon('star', 14).repeat(Math.min(5, stars)) }) : null,
      figOfArmy(a) ? el('span', { class: 'fig-badge', title: L(figOfArmy(a).bio) || '' }, T('Tokoh sejarah')) : null,
      el('span', { class: 'meta' }, T("{0}, {1}/{2} unit, {3} prajurit", F.name, a.units.length, R.MAX_UNITS, fmt(total))),
      mine && R.shipHire(this.me, a) ? el('span', { class: 'meta', title: T('Selama di laut, tiap kapal disewa per giliran.') }, T('Sewa kapal {0} emas', fmt(R.shipHire(this.me, a)))) : null,
      mine && this.is3d ? apBar(a) : mine ? el('span', { class: 'moves', title: T("Langkah tersisa giliran ini") }, T("Langkah"), ...Array.from({ length: M_MAX(a) }, (_, i) => el('i', { class: i < a.moves ? 'on' : '' }))) : null,
      el('button', { class: 'x', title: T("Tutup (Esc)"), onclick: () => this.clearSelection(), html: uiIcon('close', 16) })));
    const gp = mine && PO.personOf(s, this.me, 'gen:' + a.id), gtr = generalTraitChips(a.general); if (gp) p.append(el('div', { class: 'ap-gen' }, gtr, personBox(this, gp, () => { if (s.armies[a.id]?.faction !== this.me) this.clearSelection(); this.refresh(); }, { traits: false }))); else if (gtr) p.append(gtr);
    const row = el('div', { class: 'ap-units' });
    row.append(el('div', { class: 'acard gen', title: T("{0}\nPengawal panglima. Jika gugur, moral seluruh pasukan turun.", G.name) }, el('span', { class: 'ic', html: iconSVG('gen', 'currentColor', 24) }), el('div', { class: 'nm' }, T("Panglima")), el('div', { class: 'bar' }, el('i', { style: { width: ((a.genHp ?? 1) * 100) + '%' } }))));
    a.units.forEach((u, i) => {
      const d = UNITS[u.t];
      const c = el(mine ? 'button' : 'div', { class: 'acard' + (this.armySel.has(i) ? ' sel' : ''), 'aria-pressed': mine ? String(this.armySel.has(i)) : null, title: unitTip(d) + T("\n\nPrajurit: {0}/{1}{2}", u.men, d.men, u.xp >= 1 ? T("\nPengalaman: {0}", '▲'.repeat(Math.floor(u.xp))) : '') },
        el('span', { class: 'ic', html: iconSVG(d.cls, 'currentColor', 24) }), el('div', { class: 'nm' }, d.name),
        el('div', { class: 'bar' }, el('i', { style: { width: (u.men / d.men * 100) + '%' } })), u.xp >= 1 ? el('span', { class: 'xp' }, '▲'.repeat(Math.floor(u.xp))) : null);
      if (mine) c.addEventListener('click', () => { this.armySel.has(i) ? this.armySel.delete(i) : this.armySel.add(i); audio.play('ui_click'); this.renderArmy(); });
      row.append(c);
    });
    p.append(row);
    if (mine) {
      const others = Object.values(s.armies).filter(o => together(s, o, a) && o.faction === this.me && o.id !== a.id);
      const acts = el('div', { class: 'ap-actions' });
      if (this.canStorm(a) && a.moves > 0) acts.append(el('button', { class: 'btn-primary', onclick: () => this.storm(a) }, T("Serbu kota")));
      else if (SG.shutIn(s, a.prov).includes(a)) acts.append(el('button', { class: 'btn-primary', onclick: () => this.sally(a.prov) }, T("Keluar menyerang")));
      if (this.is3d) acts.append(...raidButtons(this, a));
      if (this.armySel.size) {
        acts.append(el('button', { onclick: () => { const nb = M.splitArmy(s, a.id, [...this.armySel]); if (!nb) toast(T("Tidak bisa memisah: batas jumlah pasukan tercapai."), 'bad'); else { this.selectArmy(nb.id); toast(T("Pasukan dipisah.")); } this.refresh(); } }, T("Pisahkan {0} unit", this.armySel.size)));
        acts.append(el('button', { class: 'btn-danger', onclick: async () => { if (await confirmDanger(T("Bubarkan unit?"), T("Bubarkan {0} unit terpilih? Tindakan ini tidak bisa dibatalkan.", this.armySel.size), T("Bubarkan"))) { [...this.armySel].sort((x, y) => y - x).forEach(i => M.disband(s, a.id, i)); this.armySel.clear(); if (s.armies[a.id]) this.selectArmy(a.id); else this.clearSelection(); this.refresh(); } } }, T("Bubarkan")));
      }
      for (const o of others) acts.append(el('button', { disabled: !!M.mergeBlock(a, o), title: M.mergeBlock(a, o), onclick: () => { M.mergeArmies(s, a.id, o.id); this.selectArmy(a.id); this.refresh(); } }, T("Gabung dengan {0}", o.general.name)));
      if (!this.armySel.size && a.units.length > 1) acts.append(el('span', { class: 'dim' }, T('Klik kartu unit untuk memisahkan atau membubarkannya.')));
      acts.append(el('span', { class: 'dim' }, a.moves > 0 ? this.is3d ? T('Klik kanan tempat mana pun untuk bergerak atau menyerang.') : T("Klik kanan provinsi tujuan untuk bergerak atau menyerang.") : T("Langkah habis giliran ini.")));
      p.append(acts);
    }
  }

  // ---------------- dialogs ----------------
  openDiplomacy(focus = null, tab) { openDiplomacy(this, focus, tab); }
  openTech() {
    const s = this.s, me = this.me, fs = s.factions[me];
    const wrap = el('div', { class: 'tech' });
    const render = () => {
      wrap.innerHTML = '';
      wrap.append(el('p', { class: 'dim' }, T("Laju riset: {0} per giliran. Teknologi yang sudah dimiliki tetangga atau mitra dagang 30% lebih murah. {1}.", R.researchRate(s, me), R.ERA_NAMES[R.eraOf(s, me)])));
      const cols = el('div', { class: 'tech-cols' });
      for (const tree in TECH_TREES) {
        const col = el('div', { class: 'tech-col' }, el('h4', {}, TECH_TREES[tree]));
        for (const t of Object.keys(TECHS).filter(k => TECHS[k].tree === tree)) {
          const TT = TECHS[t];
          const done = fs.techs.includes(t), avail = R.techAvailable(s, me, t), curT = fs.research?.id === t;
          const cost = R.techCost(s, me, t);
          const card = el('button', { class: 'tcard' + (done ? ' done' : curT ? ' cur' : avail ? ' avail' : ' locked'), disabled: !avail || curT },
            el('b', {}, TT.name), el('small', {}, TT.desc),
            el('span', { class: 'meta' }, done ? T("Sudah dikuasai") : curT ? T("Diteliti: {0}/{1}", Math.floor(fs.research.progress), cost) : avail ? T("Biaya {0} · ±{1} giliran", cost, Math.ceil(cost / Math.max(0.1, R.researchRate(s, me)))) : T("Butuh: ") + TT.req.map(r => TECHS[r].name).join(', ')));
          if (avail && !curT) card.addEventListener('click', () => { fs.research = { id: t, progress: fs.research?.id === t ? fs.research.progress : 0 }; render(); this.refresh(); markStep(this, 'riset'); });
          col.append(card);
        }
        cols.append(col);
      }
      wrap.append(cols);
    };
    render();
    modal({ title: T("Teknologi"), body: wrap, wide: true, buttons: [{ text: T("Tutup"), primary: true }] }).then(() => this.refresh());
  }
  // Four tabs: money, provinces, the court, and how to win.
  openKingdom(tab = this.kingdomTab || 'uang') {
    const s = this.s, me = this.me, fs = s.factions[me], F = FACTIONS[me], body = el('div', { class: 'kingdom' }); let bar = null;
    const pages = {
      uang: () => {
        const inc = R.factionIncome(s, me), tax = { rendah: [T('Rendah'), T('pendapatan −25%, ketertiban +2')], normal: [T('Normal'), T('tanpa perubahan')], tinggi: [T('Tinggi'), T('pendapatan +30%, ketertiban −3')] };
        return [el('div', { class: 'k-grid' },
          el('div', {}, el('h4', {}, T("Keuangan per giliran")),
            line(T("Pendapatan provinsi"), '+' + fmt(inc.prov * inc.diffMult)), line(T("Perjanjian dagang"), '+' + fmt(inc.trade)), line(T("Upeti diterima"), '+' + fmt(inc.tribute)),
            line(T("Pemeliharaan pasukan"), '−' + fmt(inc.upkeep)), inc.paid ? line(T("Upeti dibayar"), '−' + fmt(inc.paid)) : null, ...extraMoney(inc).map(([t, v]) => line(t, v)), el('div', { class: 'k-total' }, line(T("Bersih"), sign(inc.net), inc.net >= 0 ? 'pos' : 'neg'))),
          el('div', {}, el('h4', {}, T('Pajak')), el('div', { class: 'tax-opts' }, ...Object.entries(tax).map(([k, [n, d]]) => el('button', { class: fs.tax === k ? 'on' : '', 'aria-pressed': String(fs.tax === k), onclick: () => { fs.tax = k; R.touch(s); this.refresh(); draw(); } }, el('b', {}, n), el('small', {}, d)))),
            el('h4', {}, T("Kerajaan")), line(T("Provinsi"), R.ownedProvinces(s, me).length), line(T("Pasukan"), `${R.factionArmies(s, me).length}/${R.maxArmies(s, me)}`), line(T("Vassal"), R.vassalsOf(s, me).map(v => FACTIONS[v].name).join(', ') || '—'),
            line(T("Mitra dagang"), R.tradePartners(s, me).map(v => FACTIONS[v].name).join(', ') || '—'), line(T("Sumber daya strategis"), [...R.factionResources(s, me)].filter(r => RESOURCES[r].strategic).map(r => RESOURCES[r].name).join(', ') || '—'),
            line(T("Pertempuran"), T("{0} menang · {1} kalah", s.stats.battlesWon, s.stats.battlesLost)))),
          el('div', { class: 'k-trait' }, el('h4', {}, T('Ciri kerajaan')), factionTraitBlock(me))];
      },
      provinsi: () => {
        const pop = realmPop(s, me), rows = R.ownedProvinces(s, me).map(pid => ({ pid, P: s.provinces[pid], inc: R.provinceIncome(s, pid).total, o: R.provinceOrder(s, pid).total, ring: R.mandalaRing(s, me, pid) }));
        const cols = [[T("Provinsi"), (a, b) => PROV[a.pid].name.localeCompare(PROV[b.pid].name)], [T('Tingkat'), (a, b) => b.P.level - a.P.level], [T("Pendapatan"), (a, b) => b.inc - a.inc], [T("Ketertiban"), (a, b) => a.o - b.o], [T("Lingkar"), (a, b) => b.ring - a.ring], [T("Membangun"), (a, b) => !!a.P.build - !!b.P.build]], at = this.provSort ?? 1;
        rows.sort(cols[at][1]);
        const tbl = el('table', {}, el('tr', {}, ...cols.map(([h], i) => el('th', { 'aria-sort': at === i ? 'descending' : null }, el('button', { class: 'th' + (at === i ? ' on' : ''), title: T('Urutkan menurut {0}', h), onclick: () => { this.provSort = i; draw(); } }, h, at === i ? el('span', { html: uiIcon('down', 12) }) : null)))));
        for (const r of rows) tbl.append(el('tr', { onclick: () => leave(() => this.goProvince(r.pid)) }, el('td', {}, el('button', { class: 'plink' }, PROV[r.pid].name)), el('td', {}, r.P.level), el('td', {}, '+' + fmt(r.inc)), el('td', { class: r.o < 0 ? 'neg' : 'pos' }, sign(r.o * 10)), el('td', {}, R.RING_NAMES[r.ring]), el('td', {}, r.P.build ? `${R.buildingName(r.P.build.type, r.pid, s)} (${r.P.build.turns})` : '—')));
        return [el('div', { class: 'k-pop' }, trustMeter(s, me, T('Keandalan kita')), ...CLASSES.map(k => line(L(POP[k].name), `${fmt(pop.have[k])} / ${fmt(pop.cap[k])}`))), el('p', { class: 'dim' }, T('Klik nama kolom untuk mengurutkan, klik baris untuk membuka provinsinya.')), el('div', { class: 'k-provs' }, tbl)];
      },
      istana: () => [courtSection(this, () => { this.refresh(); draw(); }, (pid, army) => leave(() => army ? this.goArmy(army.id) : this.goProvince(pid))), this.courtSection(() => leave())],
      menang: () => {
        const vp = victoryProgress(s), pct = (a, b) => clamp(a / b, 0, 1), V = VICTORY;
        return [el('p', {}, T('Cukup capai salah satu dari empat jalan ini.')), el('div', { class: 'victory' },
          vrow(T("Tujuan sejarah"), F.goal.text, vp.goal ? T('{0}/{1} provinsi', vp.goal.have, vp.goal.need) : '', vp.goal?.done, vp.goal ? pct(vp.goal.have, vp.goal.need) : 0),
          vrow(V.conquest.name, T("Kuasai {0} provinsi termasuk {1} ibu kota kerajaan besar lain.", V.conquest.provinces, V.conquest.capitals), T('{0}/{1} provinsi · {2}/{3} ibu kota', vp.conquest.own, V.conquest.provinces, vp.conquest.caps, V.conquest.capitals), vp.conquest.done, (pct(vp.conquest.own, V.conquest.provinces) + pct(vp.conquest.caps, V.conquest.capitals)) / 2),
          vrow(V.mandala.name, T("Miliki {0} vassal dan Wibawa {1}.", V.mandala.vassals, V.mandala.wibawa), T("{0} vassal · Wibawa {1}", vp.mandala.vassals, vp.mandala.wibawa), vp.mandala.done, (pct(vp.mandala.vassals, V.mandala.vassals) + pct(vp.mandala.wibawa, V.mandala.wibawa)) / 2),
          vrow(V.trade.name, T("Simpan {0} emas dan {1} perjanjian dagang.", fmt(V.trade.gold), V.trade.trades), T("{0} emas · {1} perjanjian", fmt(vp.trade.gold), vp.trade.trades), vp.trade.done, (pct(vp.trade.gold, V.trade.gold) + pct(vp.trade.trades, V.trade.trades)) / 2))];
      },
    };
    let after = null; const leave = fn => { after = fn; closeTop(); };
    const draw = () => {
      this.kingdomTab = tab; const at = body.parentElement?.scrollTop || 0, names = [['uang', T('Keuangan')], ['provinsi', T("Provinsi")], ['istana', T('Istana')], ['menang', T("Kemenangan")]];
      bar = el('div', { class: 'tabs' }, ...names.map(([k, n]) => el('button', { class: tab === k ? 'on' : '', onclick: () => { tab = k; draw(); body.parentElement.scrollTop = 0; body.querySelector('.tabs .on').focus({ preventScroll: true }); } }, n)));
      body.replaceChildren(bar, ...pages[tab]()); if (body.parentElement) body.parentElement.scrollTop = at;
    };
    draw();
    modal({ title: T("Kerajaan {0}", F.name), body, wide: true, buttons: [{ text: T("Tutup"), primary: true }] }).then(() => { this.refresh(); after?.(); });
  }
  // ---------------- historical figures ----------------
  figCard(x, role, extra = null, dim = false) {
    const F = FACTIONS[x.faction];
    const yrs = role === 'ruler' ? x.reign : role === 'adv' ? x.adv : x.gen;
    const trait = role === 'gen' ? genTraitText(x.gt, x.id) : realmTraitText(x.rt);
    return el('div', { class: 'fig-card' + (dim ? T(" dim") : ''), style: { '--c': F.color } },
      portrait({ name: x.name, faction: x.faction, fig: x.id }, { size: 96 }),
      el('div', { class: 'fig-body' },
        el('b', {}, figTitle(x)),
        el('small', { class: 'fig-role' }, `${role === 'ruler' ? T('Penguasa') : role === 'adv' ? T('Istana') : x.gt === 'navy' ? T('Laksamana') : T('Panglima')}${yrs ? ` · ${yrs[0]}–${yrs[1]}` : ''}${x.stars && role === 'gen' ? ' · ' + '★'.repeat(x.stars) : ''}`),
        trait ? el('div', { class: 'fig-trait' }, trait) : null,
        x.bio ? el('div', { class: 'fig-bio' }, L(x.bio)) : null,
        extra));
  }
  introFigures() {
    const s = this.s, me = this.me, r = rulerOf(s, me);
    const names = [...commandersOf(s, me), ...courtOf(s, me)].map(x => x.name);
    if (!r && !names.length) return '';
    return T("<p><b>{0}:</b> {1}{2}.</p>", T('Istana'), r ? figTitle(r) + (names.length ? '; ' : '') : '', names.length ? T('bersama {0}', names.join(', ')) : '');
  }
  courtSection(close) {
    const s = this.s, me = this.me;
    const box = el('div', { class: 'court' }, el('h4', {}, T('Istana dan tokoh')));
    const grid = el('div', { class: 'fig-grid' });
    const r = rulerOf(s, me);
    if (r) grid.append(this.figCard(r, 'ruler'));
    for (const x of courtOf(s, me)) grid.append(this.figCard(x, 'adv'));
    for (const x of commandersOf(s, me)) {
      const st = figState(s, x.id);
      const a = Object.values(s.armies).find(a => a.general?.fig === x.id);
      grid.append(this.figCard(x, 'gen', a ? el('button', { class: 'small', onclick: () => { close(); this.selectArmy(a.id); this.map.centerOn(a.prov); } }, T('Memimpin pasukan di {0}', PROV[a.prov].name)) : el('div', { class: 'dim' }, st.st === 'court' ? T('Menunggu pasukan untuk dipimpin') : '')));
    }
    if (!grid.children.length) grid.append(el('p', { class: 'dim' }, T('Belum ada tokoh tercatat di istana.')));
    box.append(grid);
    const up = upcomingOf(s, me).slice(0, 6);
    if (up.length) {
      box.append(el('h4', {}, T('Tokoh yang akan datang')));
      const g2 = el('div', { class: 'fig-grid' });
      for (const { x, year } of up) g2.append(this.figCard(x, x.reign && (!x.gen || x.reign[0] <= year) && !x.adv ? 'ruler' : x.adv ? 'adv' : 'gen', el('div', { class: 'dim' }, T('Muncul sekitar tahun {0}', year)), true));
      box.append(g2);
    }
    const fallen = (FIGURES[me] || []).filter(x => figState(s, x.id).st === 'dead');
    if (fallen.length) box.append(el('p', { class: 'dim' }, T('Gugur: {0}', fallen.map(x => x.name).join(', '))));
    return box;
  }
  async openSave() {
    const name = 'simpan-' + yearOf(this.s.turn) + '-' + FACTIONS[this.me].name.toLowerCase().replace(/[^a-z]+/g, '-');
    const old = (await listSaves().catch(() => [])).filter(x => x.name !== 'autosave'), input = el('input', { type: 'text', value: name, maxlength: 40, autofocus: true, 'aria-label': T("Nama file simpanan:") });
    const pick = old.length ? el('div', {}, el('p', { class: 'dim' }, T('Atau timpa simpanan yang sudah ada:')), el('div', { class: 'save-pick' }, ...old.slice(0, 6).map(x => el('button', { class: 'small', onclick: () => { input.value = x.name; input.focus(); } }, x.name)))) : null;
    const v = await modal({ title: T("Simpan permainan"), body: el('div', {}, el('p', {}, T("Nama file simpanan:")), input, pick), buttons: [{ text: T("Batal"), value: null }, { text: T("Simpan"), value: 'ok', primary: true }] });
    if (v !== 'ok') return;
    const n = input.value.trim().replace(/[^\w\- ]+/g, '') || name;
    if (old.some(x => x.name === n) && !await confirmDanger(T('Timpa simpanan?'), T('Simpanan "{0}" sudah ada. Isinya akan diganti.', n), T('Timpa'))) return;
    const ok = await saveGame(n, serialize(this.s), this.saveMeta());
    toast(ok ? T("Permainan disimpan.") : T("Gagal menyimpan."), ok ? 'good' : 'bad');
  }
  async openMenu() {
    const v = await modal({ title: T("Menu"), list: true, body: T("<p>Permainan otomatis tersimpan di setiap akhir giliran.</p>"), buttons: [{ text: T("Kembali ke permainan"), value: null, primary: true }, { text: T("Simpan permainan"), value: 'save', icon: 'save' }, { text: T("Pengaturan"), value: 'settings', icon: 'gear' }, { text: T("Panduan bermain"), value: 'help', icon: 'help', note: 'F1' }, { text: this.is3d ? T('Pindah ke peta 2.5D') : T('Pindah ke peta 3D'), value: 'map', icon: 'g_tower' }, { text: T("Simpan dan ke menu utama"), value: 'menu', icon: 'home' }] });
    if (v === 'help') this.openHelp();
    if (v === 'settings') openSettings();
    if (v === 'save') this.openSave();
    if (v === 'map') await this.app.switchMap(!this.is3d);
    if (v === 'menu') { await saveGame('autosave', serialize(this.s), this.saveMeta()); this.app.showMenu(); }
  }
  openHelp() { this.app.showHelp(); }
}

// "Musim Timur (Apr–Sep)": the months step aside on narrow screens; the tooltip explains the season.
const seasonLabel = k => { const [, name, months] = SEASON_NAME[k].match(/^(.*?)(\s*\(.*\))?$/); return el('span', {}, name, el('span', { class: 'months' }, months || '')); };
const oddsText = r => r > 0.62 ? T("Unggul jauh") : r > 0.52 ? T("Sedikit unggul") : r > 0.45 ? T("Seimbang") : r > 0.35 ? T("Kalah kuat") : T("Sangat berbahaya");
const autoNote = () => T('Pimpin langsung: bertempur sendiri di medan perang. Hasil otomatis: langsung dihitung dari kekuatan kedua pihak.');
const WEIGHTY = new Set(['war', 'bad', 'victory']); // news that "skip" does not hide
// Lines of income that only some realms have.
const extraMoney = inc => [[T('Emas dari kesepakatan'), inc.deals], [T('Sewa kapal'), -inc.ships], [T('Saudagar'), inc.merchants], [T('Gaji agen'), -inc.agents]].filter(x => x[1]).map(([t, v]) => [t, (v < 0 ? '−' : '+') + fmt(Math.abs(v))]);
// Three classes of people: how many there are, how many can live here, and how fast they come back.
function popBars(s, pid) {
  const P = s.provinces[pid];
  return el('div', { class: 'pops' }, ...CLASSES.map(k => { const cap = popCap(s, pid, k), g = popGrowth(s, pid, k); return cap || P.pop[k] ? el('div', { class: 'pop pop-' + k, title: L(POP[k].desc) }, el('span', { html: uiIcon(POP[k].icon, 18) }), el('span', { class: 'grow' }, L(POP[k].name)), el('b', { class: 'num' }, `${fmt(P.pop[k])} / ${fmt(cap)}`), el('small', { class: g < 0 ? 'neg' : 'pos' }, sign(g)), el('div', { class: 'meter' }, el('i', { style: { width: clamp(P.pop[k] / Math.max(1, cap) * 100, 0, 100) + '%' } }))) : null; }));
}
function tile(icon, value, label, cls = '', title = '', extra = null) {
  return el('div', { class: 'tile', title }, el('div', { class: 't-top' }, el('span', { html: uiIcon(icon, 18) }), el('b', { class: cls }, String(value))), el('small', {}, label), extra);
}
const SEAL_RING = T("<svg viewBox=\"0 0 100 100\" aria-hidden=\"true\"><g fill=\"none\" stroke=\"#d4ad5b\" stroke-width=\"1.2\"><circle cx=\"50\" cy=\"50\" r=\"48\" opacity=\".9\"/><circle cx=\"50\" cy=\"50\" r=\"43\" stroke-dasharray=\"2 4\" opacity=\".8\"/>{0}</g></svg>", Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2; const x = 50 + Math.cos(a) * 45.5, y = 50 + Math.sin(a) * 45.5; return `<path d="M${(x - 2.2).toFixed(1)} ${y.toFixed(1)}L${x.toFixed(1)} ${(y - 2.2).toFixed(1)}L${(x + 2.2).toFixed(1)} ${y.toFixed(1)}L${x.toFixed(1)} ${(y + 2.2).toFixed(1)}Z" fill="#d4ad5b" stroke="none" transform="rotate(${(i / 16 * 360).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`; }).join(''));
function M_MAX(a) { return a.units.length && a.units.every(u => UNITS[u.t]?.mount === 'horse') ? 3 : 2; }
function line(k, v, cls = '') { return el('div', { class: 'kv' }, el('span', {}, k), el('b', { class: cls }, String(v))); }
function vrow(name, desc, prog, done, part = 0) { return el('div', { class: 'vrow' + (done ? ' done' : '') }, el('b', {}, (done ? '✔ ' : '') + name), el('span', {}, desc), el('small', {}, prog), el('div', { class: 'meter' }, el('i', { style: { width: Math.round((done ? 1 : part) * 100) + '%' } }))); }
export function unitTip(d) {
  let t = T("{0} — {1}\n{2}Serang {3} · Bertahan {4} · Zirah {5} · Terjang {6} · Moral {7} · Laju {8}", d.name, CLASS_NAMES[d.cls], d.desc ? d.desc + '\n' : '', d.atk, d.def, d.arm, d.chg, d.mor, d.spd);
  if (d.range) t += T("\nJangkauan {0} · Amunisi {1}", d.range, d.ammo);
  t += T("\nKesehatan {0} · Kerusakan {1} ({2}% tembus zirah)", d.hp, d.dmg, Math.round(d.ap * 100)); if (d.vsLarge) t += T(" · +{0} lawan kavaleri dan gajah", d.vsLarge); if (d.shield) t += T("\nPerisai menahan {0}% proyektil dari depan", Math.round(d.shield * 100));
  if (d.range) t += T("\nProyektil {0} ({1}% tembus zirah), {2}", Math.round(d.mdmg * d.rdmg), Math.round((d.rap || 0) * 100), d.arc === 'flat' ? T("butuh garis tembak bersih") : T("melengkung melewati kawan"));
  t += T("\nPemeliharaan {0}/giliran", Math.round(d.upk * 0.55));
  return t;
}
export function contrastColors(mine, theirs) {
  const [r1, g1, b1] = hexToRgb(mine), [r2, g2, b2] = hexToRgb(theirs);
  const d = Math.abs(r1 - r2) + Math.abs(g1 - g2) + Math.abs(b1 - b2);
  if (d > 160) return [mine, theirs];
  const alts = ['#2f5fb8', '#c9c2b0', '#c8402e', '#3a9a4a', '#8a3fb0'];
  const pick = alts.map(c => [c, hexToRgb(c)]).sort((a, b) => {
    const da = Math.abs(a[1][0] - r1) + Math.abs(a[1][1] - g1) + Math.abs(a[1][2] - b1);
    const db = Math.abs(b[1][0] - r1) + Math.abs(b[1][1] - g1) + Math.abs(b[1][2] - b1);
    return db - da;
  })[0][0];
  return [mine, pick];
}
void clamp; void RANGED; void PROV_IDS;
