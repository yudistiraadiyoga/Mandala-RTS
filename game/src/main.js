// App shell: switches between menu, campaign and battle screens.
import { T, LANG } from './i18n/index.js';
import { newGame, deserialize, serialize } from './core/state.js';
import { runEvents } from './core/events.js';
import { updateFigures } from './core/figures.js';
import { upgradeGenerals } from './core/generals.js';
import { CampaignUI } from './ui/campaign.js';
import { MainMenu, helpContent } from './ui/menu.js';
import { BattleView } from './battle/view.js';
import { NavalView } from './battle/naval-view.js';
import { modal, setModalLayer, alertBox, toast } from './ui/modal.js';
import { loadGame, saveGame, heartbeat } from './storage.js';
import { FACTIONS } from './data/factions.js';
import { el } from './core/util.js';
import { audio } from './audio.js';
import { openSettings } from './ui/settings.js';
import { loadMap3D, mapChoice, openBattle3D, setMapChoice } from './ui/map3d-ui.js';
import { ready, leave } from './core/geo.js';
import { initPrefs } from './ui/prefs.js';
import { initTips } from './ui/tips.js';
initPrefs(); initTips();
document.title = T('MANDALA: Perang Kerajaan Asia'); document.documentElement.lang = LANG;

class App {
  constructor(root) {
    this.root = root;
    this.layer = el('div', { class: 'modal-layer' });
    document.body.append(this.layer);
    setModalLayer(this.layer);
    this.campaign = null; this.menu = null; this.battle = null;
    heartbeat();
    window.addEventListener('mandala-lang', () => this.switchLanguage());
    let resume = null; try { resume = sessionStorage.getItem('mandala.resume'); sessionStorage.removeItem('mandala.resume'); } catch { /* ignore */ }
    if (resume) this.loadSave(resume).then(() => { if (!this.campaign) this.showMenu(); });
    else this.showMenu();
  }
  // Reload the page in the new language, resuming the campaign from an autosave.
  async switchLanguage() {
    if (this.battle) return;
    if (this.campaign) {
      await saveGame('autosave', serialize(this.campaign.state), this.campaign.saveMeta()).catch(() => {});
      try { sessionStorage.setItem('mandala.resume', 'autosave'); } catch { /* ignore */ }
    }
    location.reload();
  }
  clear() {
    this.menu?.destroy(); this.menu = null;
    this.campaign?.destroy(); this.campaign = null;
    this.battle?.destroy(); this.battle = null;
    this.layer.innerHTML = '';
  }
  showMenu() { this.clear(); this.menu = new MainMenu(this.root, this); }
  // Mesin peta 3D, atau null bila pemain memilih 2.5D atau komputer ini tidak sanggup membukanya.
  async engine3d(want) {
    if (!want) return null; const cover = el('div', { class: 'map-loading' }, el('div', {}, el('b', {}, T('Melukis peta Asia')), el('span', {}, T('Gunung, sungai, dan kota sedang disiapkan.')))); document.body.append(cover);
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
    try { return await loadMap3D(); } catch (e) { console.warn('Peta 3D tidak bisa dibuka:', e); toast(T('Peta 3D tidak bisa dibuka di komputer ini. Permainan memakai peta 2.5D.'), 'bad'); return null; } finally { cover.remove(); }
  }
  async switchMap(to3d) {
    const s = this.campaign.state, engine = await this.engine3d(to3d); if (to3d && !engine) return; setMapChoice(to3d ? '3d' : '2.5d'); if (engine) ready(s); else leave(s);
    this.clear(); this.campaign = new CampaignUI(this.root, s, this, engine);
  }
  async newCampaign(faction, difficulty, map = mapChoice(), options = {}) {
    const engine = await this.engine3d(map === '3d'), s = newGame(faction, { difficulty, geo: !!engine, ...options });
    updateFigures(s, true);
    runEvents(s);
    this.clear();
    this.campaign = new CampaignUI(this.root, s, this, engine);
    saveGame('autosave', serialize(s), this.campaign.saveMeta()).catch(() => {});
  }
  async loadSave(name) {
    try {
      const txt = await loadGame(name);
      if (!txt) { alertBox(T("Gagal memuat"), T("File simpanan tidak ditemukan.")); return; }
      const engine = await this.engine3d(mapChoice() === '3d'), s = deserialize(txt);
      if (engine) ready(s); else if (s.geo) leave(s);
      if (!s.rulers) updateFigures(s, true);
      upgradeGenerals(s); // saves from v0.3: commanders get their born trait and a record
      this.clear();
      this.campaign = new CampaignUI(this.root, s, this, engine);
      toast(T("Melanjutkan sebagai {0}.", FACTIONS[s.player].name));
    } catch (e) { console.error(e); alertBox(T("Gagal memuat"), T("File simpanan rusak atau tidak cocok: ") + e.message); }
  }
  // Run a real-time battle on top of the campaign; resolves with the battle result.
  async runBattle(setup) {
    const kit = await openBattle3D(setup);
    return new Promise(resolve => {
      const camp = this.campaign?.wrap;
      if (camp) camp.style.display = 'none';
      const host = el('div', { class: 'battle-host' }); this.root.append(host);
      const view = new (setup.naval ? NavalView : kit?.View || BattleView)(host, setup, {
        title: setup.title, settings: () => openSettings({ inBattle: true }),
        confirm: (t, txt, ok) => modal({ title: t, body: T("<p>{0}</p>", txt), safe: true, kind: 'bad', buttons: [{ text: T("Lanjut bertempur"), value: false }, { text: T("Mundur"), value: true, danger: true }] }).then(v => v && ok()),
        onEnd: async (res, info) => {
          await modal({
            title: info.won ? T("Kemenangan") : info.retreated ? T("Mundur") : T("Kekalahan"), kind: info.won ? 'good' : 'bad', dismiss: false,
            body: T("<div class=\"sum {0}\"><div class=\"sum-big\">{1}</div><table><tr><th></th><th>Awal</th><th>Sisa</th><th>Musuh dikalahkan</th></tr>\n              <tr><td>Pasukan kita</td><td>{2}</td><td>{3}</td><td>{4}</td></tr>\n              <tr><td>Musuh</td><td>{5}</td><td>{6}</td><td>{7}</td></tr></table></div>", info.won ? 'won' : 'lost', info.won ? T("Medan perang milik kita") : info.retreated ? T("Pasukan mundur") : T("Pasukan kita terpukul"), info.me.start, info.me.men, info.me.kills, info.en.start, info.en.men, info.en.kills),
            buttons: [{ text: T("Kembali ke peta"), primary: true }],
          });
          audio.stopVoice();
          view.destroy(); host.remove();
          if (camp) camp.style.display = '';
          this.battle = null;
          resolve(res);
        },
      }, kit);
      this.battle = view;
    });
  }
  async runCustomBattle(setup) {
    const kit = await openBattle3D(setup); this.menu?.destroy(); this.menu = null;
    const host = el('div', { class: 'battle-host' }); this.root.append(host);
    await new Promise(resolve => {
      const view = new (setup.naval ? NavalView : kit?.View || BattleView)(host, setup, {
        title: setup.title, settings: () => openSettings({ inBattle: true }),
        confirm: (t, txt, ok) => modal({ title: t, body: T("<p>{0}</p>", txt), safe: true, kind: 'bad', buttons: [{ text: T("Lanjut bertempur"), value: false }, { text: T("Mundur"), value: true, danger: true }] }).then(v => v && ok()),
        onEnd: async (res, info) => {
          await modal({ title: info.won ? T("Kemenangan") : T("Kekalahan"), kind: info.won ? 'good' : 'bad', dismiss: false, body: T("<p>Prajurit tersisa: {0} dari {1}. Musuh dikalahkan: {2}.</p>", info.me.men, info.me.start, info.me.kills), buttons: [{ text: T("Menu utama"), primary: true }] });
          audio.stopVoice();
          view.destroy(); host.remove(); resolve();
        },
      }, kit);
      this.battle = view;
    });
    this.battle = null;
    this.showMenu();
  }
  showHelp() { modal({ title: T("Panduan bermain"), body: helpContent(), wide: true, kind: 'help', buttons: [{ text: T("Tutup"), primary: true }] }); }
}

window.addEventListener('error', e => {
  const box = document.querySelector('.fatal');
  if (box) return;
  console.error(e.error || e.message);
});
window.app = new App(document.getElementById('app'));
