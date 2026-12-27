// Battle camera, mouse/keyboard controls, sound and HUD. The picture itself is drawn by battle/scene.js.
import { T, L } from '../i18n/index.js';
import { GEN_TRAITS, fxLines } from '../data/traits.js';
import { BattleSim, DT } from './sim.js';
import * as TR from './terrain.js';
import { RANGED, MOUNTED, CLASS_NAMES } from '../data/units.js';
import { iconSVG, uiIcon } from '../ui/icons.js';
import { el, clamp, fmt } from '../core/util.js';
import { audio } from '../audio.js';
import { K, PAD } from './projection.js';
import { FORMATIONS, MODES, DOCTRINES, DOCTRINE_NEEDS, MORALE, MORALE_WHY, doctrinesOf } from '../data/combat.js';
import { canForm, canMode, docBonus } from './formations.js';
import { moraleReasons } from './morale.js';
import { fatigueOf, chargeLeft, CHARGE_SECS } from './combat-math.js';
import { Scene, quant } from './scene.js';
import { helpPanel, placeTip } from './hud.js';
import { partName, siegeTask } from './siege.js';
import { GEAR, STAGES } from '../data/siege.js';

// Writes to the page only when the value has changed. The panels sit on top of the battle, so every needless write
// makes the browser lay them out and paint them again.
const put = (e, k, v) => { const was = e.shown ||= {}; if (was[k] === v) return; was[k] = v; if (k in e) e[k] = v; else e.style.setProperty(k, v); };
const MORALE_STATE = u => u.state === 'routing' ? T("Kabur") : u.state === 'shattered' ? T("Bubar") : u.state === 'gone' ? (u.escaped ? T("Lolos") : T("Hancur")) : u.panicT > 0 ? T("Mengamuk") : u.morale < MORALE.waver ? T("Goyah") : u.engaged.length ? T("Bertempur") : T("Siap");
export const battleOf = setup => new BattleSim({ T: TR.generateTerrain(setup.terrainOpts), seed: setup.seed, sides: setup.sides, siege: setup.siege, timeLimit: setup.timeLimit });
export class BattleView {
  // `kit`: what battle3d/load.js prepared for the 3D view, with the simulation already built.
  constructor(root, setup, opts, kit = null) {
    this.root = root; this.opts = opts; this.kit = kit;
    this.sim = kit?.sim || battleOf(setup); this.T = this.sim.T;
    this.player = setup.sides.findIndex(s => s.isPlayer);
    this.colors = setup.sides.map(s => s.color);
    this.speed = 1; this.paused = false;
    this.cam = { x: TR.BW / 2, y: this.player === 0 ? TR.BH * 0.7 : TR.BH * 0.3, z: 0.8 };
    this.camT = { ...this.cam }; this.camV = { x: 0, y: 0 }; this.shake = 0;
    this.mouse = { x: 0, y: 0, wx: 0, wy: 0, down: null, inside: false };
    this.keys = new Set();
    this.acc = 0; this.lastT = performance.now(); this.alive = true;
    this.al = 1; this.rt = 0;
    this.scene = this.makeScene(); this.ground = this.scene.ground;
    this.build();
    this.focusArmy(true);
    audio.playMusic('battle', 3);
    audio.play('horn_signal', { vol: 0.6 });
    requestAnimationFrame(t => this.frame(t));
  }

  makeScene() { return new Scene(this); }
  helpText() { return T("<b>Klik</b> pilih unit · <b>tarik kotak</b> pilih banyak<br><b>Klik kanan</b> gerak / serang · <b>2× klik kanan</b> lari<br><b>Tarik klik kanan</b> bentuk barisan<br><b>Roda</b> zoom · <b>WASD</b>, tepi layar, atau tombol tengah: geser<br><b>Spasi</b> jeda · <b>1–3</b> kecepatan"); }

  // ---------- DOM ----------
  build() {
    this.wrap = el('div', { class: 'battle-screen' });
    this.canvas = el('canvas', { class: 'battle-canvas' });
    this.ctx = this.canvas.getContext('2d');
    const sd = this.sim.sides, me = this.player, en = 1 - me;
    const weather = this.T.rain ? T('hujan') : this.T.fog ? T('berkabut') : T('cerah');
    this.hudTop = el('div', { class: 'bhud-top' },
      el('div', { class: 'bt-side me', style: { '--c': this.colors[me] } }, el('i', { class: 'sw' }), el('b', {}, sd[me].name), this.numMe = el('span', { class: 'num' })),
      el('div', { class: 'bt-mid' },
        el('div', { class: 'bt-title' }, this.opts.title || T("Pertempuran")),
        this.balEl = el('div', { class: 'bt-balance', style: { '--a': this.colors[me], '--b': this.colors[en] } }, el('i')),
        el('div', { class: 'bt-sub' }, `${TR_NAMES[this.T.type] || ''}, ${weather}${this.T.town ? T(", pengepungan") : ''}`)),
      el('div', { class: 'bt-side en', style: { '--c': this.colors[en] } }, this.numEn = el('span', { class: 'num' }), el('b', {}, sd[en].name), el('i', { class: 'sw' })),
    );
    this.timeBar = el('div', { class: 'bhud-time' },
      this.timeEl = el('span', { class: 'clock' }, '0:00'),
      ...(this.speedBtns = [['pause', T("Jeda (Spasi)")], ['play', T("Normal (1)")], ['ff', T("Cepat (2)")], ['fff', T("Sangat cepat (3)")]].map(([ic, t], i) =>
        el('button', { class: 'ib', title: t, 'data-sfx': 'none', html: uiIcon(ic, 18), onclick: () => this.setSpeed(i) }))),
      el('button', { class: 'ib', title: T("Pengaturan"), html: uiIcon('gear', 18), onclick: () => this.opts.settings?.() }),
      el('button', { class: 'ib help-btn', title: T("Kontrol"), html: uiIcon('help', 18), onclick: () => this.help.classList.toggle('hidden') }),
      el('button', { class: 'retreat', onclick: () => this.askRetreat() }, T("Mundur")));
    this.cards = el('div', { class: 'bhud-cards' });
    const ob = (ic, label, key, fn) => el('button', { class: 'ob', title: `${label}${key ? ` (${key})` : ''}`, onclick: fn, html: T("{0}<span>{1}</span>{2}", uiIcon(ic, 20), label, key ? T("<kbd>{0}</kbd>", key) : '') });
    this.orders = el('div', { class: 'bhud-orders' },
      ob('run', T("Lari/jalan"), 'R', () => this.cmdRun()),
      ob('halt', T("Berhenti"), 'H', () => this.cmdHalt()),
      ob('fire', T("Tembak bebas"), 'F', () => this.cmdFire()),
      ob('widen', T("Lebarkan"), '', () => this.cmdWidth(1.25)),
      ob('narrow', T("Rapatkan"), '', () => this.cmdWidth(0.8)),
      ob('all', T("Pilih semua"), T("Ctrl+A"), () => this.selectAll()));
    const fb = (d, fn, k) => { const b = ob(d.icon, L(d.name), d.key, fn); b.title += `\n${L(d.desc)}`; b.dataset.k = k; return b; };
    this.formBtns = Object.keys(FORMATIONS).map(k => fb(FORMATIONS[k], () => this.cmdForm(k), k)); this.modeBtns = Object.keys(MODES).map(k => fb(MODES[k], () => this.cmdMode(k), k));
    this.orders.prepend(this.formNow = el('div', { class: 'ob-now' }), this.formBox = el('div', { class: 'ob-forms', role: 'group', 'aria-label': T('Formasi') }, ...this.formBtns, ...this.modeBtns));
    this.msgs = el('div', { class: 'bhud-msgs' });
    this.tip = el('div', { class: 'bhud-tip hidden' });
    this.deployBox = el('div', { class: 'deploy-box' },
      el('h3', {}, T("Atur barisan")),
      el('p', {}, T("Pilih unit dengan klik atau tarik kotak, lalu klik kanan di dalam zona emas untuk memindahkannya. Tarik klik kanan untuk membentuk barisan.")),
      this.docBox = el('div', { class: 'doc-box' }),
      el('button', { class: 'btn-primary', 'data-sfx': 'none', onclick: () => this.begin() }, T("Mulai pertempuran")));
    this.mini = el('canvas', { class: 'minimap', width: 220, height: 154, title: T("Klik untuk memindah kamera") });
    this.miniBase = document.createElement('canvas'); this.miniBase.width = 220; this.miniBase.height = 154;
    this.miniBase.getContext('2d').drawImage(this.scene.mini, 0, 0, 220, 154);
    this.paintMiniTown();
    this.help = helpPanel(this.helpText());
    this.wrap.append(this.canvas, this.hudTop, this.timeBar, this.cards, this.orders, this.msgs, this.tip, this.deployBox, this.mini, this.help);
    this.root.append(this.wrap);
    this.resize();
    this.onResize = () => this.resize(); window.addEventListener('resize', this.onResize);
    const c = this.canvas;
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('mousedown', e => this.onDown(e));
    c.addEventListener('mouseleave', () => { this.mouse.inside = false; });
    this.onMove = e => this.onMouseMove(e); window.addEventListener('mousemove', this.onMove);
    this.onUp = e => this.onMouseUp(e); window.addEventListener('mouseup', this.onUp);
    this.onBlur = () => { this.keys.clear(); this.mouse.inside = false; }; window.addEventListener('blur', this.onBlur);
    c.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(e.offsetX, e.offsetY, Math.pow(1.0015, -e.deltaY)); }, { passive: false });
    this.onKey = e => this.onKeyDown(e); window.addEventListener('keydown', this.onKey);
    this.onKeyUp = e => this.keys.delete(e.key.toLowerCase()); window.addEventListener('keyup', this.onKeyUp);
    const miniGo = e => { const r = this.mini.getBoundingClientRect(); this.camT.x = (e.clientX - r.left) / r.width * TR.BW; this.camT.y = (e.clientY - r.top) / r.height * TR.BH; this.clampCam(this.camT); };
    this.mini.addEventListener('mousedown', e => { miniGo(e); this.miniDrag = true; });
    this.mini.addEventListener('mousemove', e => { if (this.miniDrag && e.buttons & 1) miniGo(e); });
    this.mini.addEventListener('mouseup', () => { this.miniDrag = false; });
    if (this.sim.siege) this.wrap.append(this.siegeEl = el('div', { class: 'bhud-siege' }));
    this.buildCards(); this.buildDoctrines();
    this.setSpeed(1);
  }
  destroy() {
    this.alive = false;
    audio.stopLoops(0.8);
    window.removeEventListener('resize', this.onResize); window.removeEventListener('mousemove', this.onMove);
    window.removeEventListener('mouseup', this.onUp); window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.wrap.remove(); this.scene.dispose();
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = this.root.clientWidth || window.innerWidth; this.H = this.root.clientHeight || window.innerHeight;
    this.canvas.width = this.W * dpr; this.canvas.height = this.H * dpr; this.dpr = dpr;
    this.canvas.style.width = this.W + 'px'; this.canvas.style.height = this.H + 'px';
  }
  focusArmy(instant) {
    const mine = this.sim.units.filter(u => u.side === this.player);
    if (!mine.length) return;
    this.camT.x = mine.reduce((t, u) => t + u.x, 0) / mine.length;
    this.camT.y = mine.reduce((t, u) => t + u.y, 0) / mine.length + (this.player === 0 ? -120 : 120);
    this.clampCam(this.camT);
    if (instant) Object.assign(this.cam, this.camT);
  }
  buildCards() {
    this.cards.innerHTML = '';
    this.cardEls = new Map();
    const mine = this.sim.units.filter(u => u.side === this.player);
    const order = u => u.isGen ? 0 : MOUNTED.has(u.cls) ? 3 : RANGED.has(u.cls) ? 2 : u.mount === 'gun' ? 4 : 1;
    for (const u of mine.sort((a, b) => order(a) - order(b))) {
      const card = el('div', { class: 'ucard' + (u.isGen ? ' gen' : ''), title: u.name },
        el('div', { class: 'ic', html: iconSVG(u.isGen ? 'gen' : u.cls, 'currentColor', 24) }),
        u.gear ? el('span', { class: 'gear', title: `${L(GEAR[u.gear].name)}: ${L(GEAR[u.gear].desc)}`, html: uiIcon(GEAR[u.gear].icon, 15) }) : null,
        el('div', { class: 'nm' }, u.name.replace(/ \(.*\)/, '')),
        el('div', { class: 'men' }), el('div', { class: 'mor' }, el('i')));
      card.addEventListener('click', e => {
        if (!(e.shiftKey || e.ctrlKey)) this.sim.units.forEach(x => x.selected = false);
        if (this.sim.alive(u) && u.state !== 'gone') { u.selected = !u.selected || !(e.shiftKey || e.ctrlKey); if (u.selected) this.selectFeedback(); }
      });
      card.addEventListener('dblclick', () => { this.camT.x = u.x; this.camT.y = u.y; this.clampCam(this.camT); });
      this.cards.append(card); this.cardEls.set(u, card);
    }
  }

  // The doctrine is chosen before the battle: the army lines up in its shape and keeps the bonus while its conditions hold.
  buildDoctrines() {
    const sd = this.sim.sides[this.player], list = doctrinesOf(sd.culture); this.docBox.innerHTML = ''; if (!list.length) return;
    const btn = (k, name) => el('button', { class: 'doc-btn' + ((sd.doctrine || null) === k ? ' on' : ''), onclick: () => { this.sim.setDoctrine(this.player, k); this.buildDoctrines(); } }, name), D = DOCTRINES[sd.doctrine];
    this.docBox.append(el('div', { class: 'doc-h' }, T("Taktik pasukan")), el('div', { class: 'doc-row' }, btn(null, T("Tanpa taktik")), ...list.map(k => btn(k, L(DOCTRINES[k].name)))));
    if (D) this.docBox.append(el('p', {}, L(D.desc)), el('ul', {}, ...D.needs.map(n => el('li', {}, L(DOCTRINE_NEEDS[n])))), el('div', { class: 'doc-gain' }, doctrineGain(D)));
  }

  // ---------- controls ----------
  setSpeed(i) { this.paused = i === 0; if (i > 0) this.speed = i; this.speedBtns.forEach((b, k) => b.classList.toggle('on', k === (this.paused ? 0 : this.speed))); }
  begin() {
    this.sim.begin(); this.deployBox.remove();
    audio.play('drums_start'); audio.play('war_horn', { at: 1.4, vol: 0.7 });
    audio.say(T("Pertempuran dimulai!"), { interrupt: true });
  }
  selected() { return this.sim.units.filter(u => u.selected && u.side === this.player && u.state === 'ready'); }
  selectFeedback() { audio.play('select'); audio.ack('select'); }
  selectAll() { this.sim.units.forEach(u => { if (u.side === this.player && u.state === 'ready') u.selected = true; }); this.selectFeedback(); }
  cmdRun() { const s = this.selected(); if (!s.length) return; const v = !s.every(u => u.run); s.forEach(u => u.run = v); if (v) audio.ack('run'); }
  cmdHalt() { const s = this.selected(); s.forEach(u => this.sim.orderHalt(u)); if (s.length) audio.ack('halt'); }
  cmdFire() { const s = this.selected(); const v = !s.every(u => u.fireAtWill); s.forEach(u => u.fireAtWill = v); }
  cmdForm(k) { const s = this.selected().filter(u => canForm(u, k)); if (!s.length) return; const v = s.every(u => u.form === k) ? 'line' : k; s.forEach(u => this.sim.orderForm(u, v)); audio.ack('halt'); this.updateForms(); }
  cmdMode(k) { const s = this.selected().filter(u => canMode(u, k)); const v = !s.every(u => u[k]); s.forEach(u => this.sim.orderMode(u, k, v)); this.updateForms(); }
  updateForms() {
    const s = this.selected();
    for (const b of this.formBtns) { const k = b.dataset.k, can = s.filter(u => canForm(u, k)); put(b, 'disabled', !can.length); b.classList.toggle('on', can.length > 0 && can.every(u => u.form === k)); }
    const names = [...new Set(s.map(u => L(FORMATIONS[u.form]?.name) || ''))], text = !s.length ? T('Pilih unit untuk mengatur formasi') : names.length === 1 ? T('Formasi: {0}', names[0]) : T('Formasi: campuran'); if (this.formText !== text) this.formNow.textContent = this.formText = text;
    for (const b of this.modeBtns) { const k = b.dataset.k, can = s.filter(u => canMode(u, k)); put(b, 'disabled', !can.length); b.classList.toggle('on', can.length > 0 && can.every(u => u[k])); }
  }
  cmdWidth(f) { for (const u of this.selected()) { this.sim.setFiles(u, u.files * f); if (this.sim.phase === 'deploy') this.sim.snapSoldiers(u); } }
  askRetreat() {
    if (this.sim.over) return;
    this.opts.confirm(T("Mundur dari pertempuran?"), T("Pasukan yang mundur dianggap kalah dan menderita korban tambahan saat dikejar."), () => this.sim.retreat(this.player));
  }
  // The camera looks down at a tilt: heights and the foreshortening K live in battle/projection.js.
  toWorld(sx, sy) { const x = (sx - this.W / 2) / this.cam.z + this.cam.x; return [x, this.ground.uy(clamp(x, 0, TR.BW), (sy - this.H / 2) / this.cam.z + this.cam.y * K)]; }
  toScreen(wx, wy) { return [(wx - this.cam.x) * this.cam.z + this.W / 2, (this.ground.sy(wx, wy) - this.cam.y * K) * this.cam.z + this.H / 2]; }
  minZoom() { return Math.max(0.35, Math.min(this.W / TR.BW, this.H / (TR.BH * K + PAD)) * 0.92); }
  clampCam(c = this.cam) {
    const hw = this.W / 2 / c.z, hh = this.H / 2 / (c.z * K), top = (PAD * 0.6 + 40 / c.z) / K, low = 150 / (c.z * K); // room for the northern hills and for the unit cards
    c.x = hw * 2 >= TR.BW ? TR.BW / 2 : clamp(c.x, hw, TR.BW - hw);
    c.y = hh * 2 >= TR.BH + top + low ? (TR.BH + low - top) / 2 : clamp(c.y, hh - top, TR.BH - hh + low);
  }
  zoomAt(sx, sy, f) {
    const [wx, wy] = this.toWorld(sx, sy);
    const z = clamp(this.camT.z * f, this.minZoom(), 2.8);
    this.camT.z = z; this.wheelT = performance.now();
    this.camT.x = wx - (sx - this.W / 2) / z; this.camT.y = (this.ground.sy(clamp(wx, 0, TR.BW), wy) - (sy - this.H / 2) / z) / K;
    this.clampCam(this.camT);
  }
  unitAt(wx, wy, side = null) { return this.unitOn(wx, wy, side) || this.unitOn(wx, wy + 12, side) || this.flagOf(wx, wy, side); } // a click on heads and shoulders counts too
  unitOn(wx, wy, side) {
    let best = null, bd = 1e9;
    for (const u of this.sim.units) {
      if (u.state === 'gone' || (side !== null && u.side !== side)) continue;
      const fx = Math.cos(u.a), fy = Math.sin(u.a);
      const dx = wx - u.x, dy = wy - u.y;
      const lf = dx * fx + dy * fy, lr = -dx * fy + dy * fx;
      if (Math.abs(lr) < u.w / 2 + 8 && Math.abs(lf) < u.d / 2 + 8) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = u; } }
    }
    return best;
  }
  flagOf(wx, wy, side) {
    const [sx, sy] = this.toScreen(wx, wy); let best = null;
    for (const u of this.sim.units) {
      if (u.state === 'gone' || (side !== null && u.side !== side)) continue;
      const [bx, by] = this.scene.flagAt(u);
      if (sx > bx - 13 && sx < bx + 24 && sy > by - 60 && sy < by + 4 && (!best || u.y > best.y)) best = u;
    }
    return best;
  }
  // The stretch of wall, gate or tower under the pointer; the picture rises above its foot, so a click on it counts too.
  partAt(wx, wy) {
    if (!this.sim.siege) return null; let best = null, bd = 17;
    for (const p of this.T.parts) {
      if (p.down) continue; const dx = p.x1 - p.x0, dy = p.y1 - p.y0, L2 = dx * dx + dy * dy;
      for (const up of [0, 14, 28]) { const y = wy + up, k = L2 ? clamp(((wx - p.x0) * dx + (y - p.y0) * dy) / L2, 0, 1) : 0, d = Math.hypot(wx - p.x0 - k * dx, y - p.y0 - k * dy) - (p.kind === 'tower' ? 8 : p.kind === 'gate' ? 4 : 0); if (d < bd) { bd = d; best = p; } }
    }
    return best;
  }
  onDown(e) {
    const [wx, wy] = this.toWorld(e.offsetX, e.offsetY);
    this.mouse.down = { b: e.button, sx: e.offsetX, sy: e.offsetY, wx, wy, shift: e.shiftKey || e.ctrlKey, cx: this.cam.x, cy: this.cam.y };
  }
  dragCam(d) { this.cam.x = this.camT.x = d.cx - (this.mouse.x - d.sx) / this.cam.z; this.cam.y = this.camT.y = d.cy - (this.mouse.y - d.sy) / (this.cam.z * K); this.clampCam(); this.clampCam(this.camT); }
  onMouseMove(e) {
    const r = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - r.left; this.mouse.y = e.clientY - r.top;
    this.mouse.inside = e.target === this.canvas;
    [this.mouse.wx, this.mouse.wy] = this.toWorld(this.mouse.x, this.mouse.y);
    const d = this.mouse.down;
    if (d && d.b === 1) this.dragCam(d);
    if (d && d.b === 0 && Math.hypot(this.mouse.x - d.sx, this.mouse.y - d.sy) > 6) d.box = true;
    if (d && d.b === 2 && Math.hypot(this.mouse.x - d.sx, this.mouse.y - d.sy) > 12) d.line = true;
    const u = !d ? this.unitAt(this.mouse.wx, this.mouse.wy) : null;
    const part = !u && !d && e.target === this.canvas ? this.partAt(this.mouse.wx, this.mouse.wy) : null, sel = part && this.player === 0 ? this.selected() : []; this.hoverPart = sel.some(x => siegeTask(this.sim, x, part)) ? part : null;
    if (part) { this.tip.classList.remove('hidden'); this.tip.innerHTML = partTip(this, part, sel); placeTip(this.tip, this.mouse.x, this.mouse.y, this.W, this.H); }
    else if (u && e.target === this.canvas) {
      this.tip.classList.remove('hidden');
      this.tip.innerHTML = unitTip(this, u);
      placeTip(this.tip, this.mouse.x, this.mouse.y, this.W, this.H); // keep the long card on the screen
    } else this.tip.classList.add('hidden');
  }
  onMouseUp(e) {
    const d = this.mouse.down; this.mouse.down = null; if (!d) return;
    const S = this.sim;
    if (d.b === 0) {
      if (d.box) {
        const m = this.mouse, x0 = Math.min(d.sx, m.x), x1 = Math.max(d.sx, m.x), y0 = Math.min(d.sy, m.y), y1 = Math.max(d.sy, m.y);
        const inBox = u => { const [x, y] = this.toScreen(u.x, u.y); return x > x0 && x < x1 && y > y0 && y < y1; };
        if (!d.shift) S.units.forEach(u => u.selected = false);
        let n = 0;
        for (const u of S.units) if (u.side === this.player && u.state === 'ready' && inBox(u)) { u.selected = true; n++; }
        if (n) this.selectFeedback();
      } else if (e.target === this.canvas) {
        const u = this.unitAt(this.mouse.wx, this.mouse.wy, this.player);
        if (!d.shift) S.units.forEach(x => x.selected = false);
        if (u && u.state === 'ready') { u.selected = d.shift ? !u.selected : true; if (u.selected) this.selectFeedback(); }
      }
      return;
    }
    if (d.b !== 2) return;
    const sel = this.selected(); if (!sel.length) return;
    const now = performance.now();
    const dbl = now - (this.lastRight || 0) < 350; this.lastRight = now;
    if (d.line) { this.formLine(sel, d.wx, d.wy, this.mouse.wx, this.mouse.wy, dbl); audio.ack('move'); return; }
    const enemy = this.unitAt(this.mouse.wx, this.mouse.wy, 1 - this.player);
    if (enemy && S.phase === 'battle') { for (const u of sel) S.orderAttack(u, enemy, dbl ? true : undefined); this.flash(enemy.x, enemy.y, '#e04030'); audio.ack(dbl ? 'run' : 'attack'); return; }
    const part = this.player === 0 && S.phase === 'battle' ? this.partAt(this.mouse.wx, this.mouse.wy) : null, crew = part ? sel.filter(u => S.orderPart(u, part, dbl ? true : undefined)) : [];
    if (crew.length) { this.flash(part.x, part.y, '#e07030'); audio.ack(dbl ? 'run' : 'attack'); return; }
    this.groupMove(sel, this.mouse.wx, this.mouse.wy, dbl);
    if (S.phase === 'battle') audio.ack(dbl ? 'run' : 'move'); else audio.play('march', { vol: 0.6 });
  }
  groupMove(sel, x, y, run) {
    const cx = sel.reduce((t, u) => t + u.x, 0) / sel.length, cy = sel.reduce((t, u) => t + u.y, 0) / sel.length;
    const dist = Math.hypot(x - cx, y - cy);
    const curA = Math.atan2(sel.reduce((t, u) => t + Math.sin(u.a), 0), sel.reduce((t, u) => t + Math.cos(u.a), 0));
    const newA = dist > 60 && sel.length > 0 ? Math.atan2(y - cy, x - cx) : curA;
    const rot = this.sim.phase === 'deploy' ? 0 : newA - curA;
    for (const u of sel) {
      const ox = u.x - cx, oy = u.y - cy;
      const rx = ox * Math.cos(rot) - oy * Math.sin(rot), ry = ox * Math.sin(rot) + oy * Math.cos(rot);
      this.sim.orderMove(u, x + rx, y + ry, sel.length > 1 || dist > 60 ? u.a + rot : null, run ? true : undefined);
    }
    this.flash(x, y, '#f0d878');
  }
  formLine(sel, x0, y0, x1, y1, run) {
    const L = Math.hypot(x1 - x0, y1 - y0); if (L < 10) return;
    const dx = (x1 - x0) / L, dy = (y1 - y0) / L;
    const face = Math.atan2(-dx, dy);
    const order = sel.slice().sort((a, b) => (a.x * dx + a.y * dy) - (b.x * dx + b.y * dy));
    const melee = order.filter(u => !RANGED.has(u.cls) || MOUNTED.has(u.cls));
    const ranged = order.filter(u => RANGED.has(u.cls) && !MOUNTED.has(u.cls));
    const rows = melee.length && ranged.length ? [ranged, melee] : [order];
    const fx = Math.cos(face), fy = Math.sin(face);
    rows.forEach((row, ri) => {
      const gap = 10; const share = (L - gap * (row.length - 1)) / row.length;
      let t = 0;
      for (const u of row) {
        this.sim.setFiles(u, Math.max(3, share / u.sx));
        const mid = t + u.w / 2;
        const off = rows.length > 1 ? (ri === 0 ? 40 : -46) : 0;
        this.sim.orderMove(u, x0 + dx * mid + fx * off, y0 + dy * mid + fy * off, face, run ? true : undefined);
        t += u.w + gap;
      }
    });
  }
  flash(x, y, color) { this.marks = this.marks || []; this.marks.push({ x, y, t: performance.now(), color }); }
  onKeyDown(e) {
    const k = e.key.toLowerCase();
    if (document.querySelector('.modal-back')) return;
    this.keys.add(k);
    if (k === ' ') { e.preventDefault(); this.setSpeed(this.paused ? this.speed : 0); }
    else if (k === '1' || k === '2' || k === '3') this.setSpeed(+k);
    else if (k === 'r') this.cmdRun();
    else if (k === 'h') this.cmdHalt();
    else if (k === 'f') this.cmdFire();
    else if (FORM_KEYS[k]) this.cmdForm(FORM_KEYS[k]);
    else if (MODE_KEYS[k]) this.cmdMode(MODE_KEYS[k]);
    else if (k === 'escape') this.sim.units.forEach(u => u.selected = false);
    else if (k === 'a' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.selectAll(); }
  }

  // ---------- loop ----------
  frame(t) {
    if (!this.alive) return;
    const dt = clamp((t - this.lastT) / 1000, 0, 0.1); this.lastT = t;
    this.updateCamera(dt);
    const S = this.sim; let n = 0;
    if (!this.paused && S.phase === 'battle') {
      this.acc += dt * this.speed;
      while (this.acc >= DT && n < 12) { S.step(); this.scene.stepped(); this.acc -= DT; n++; }
      if (n >= 12) this.acc = 0;
    }
    this.al = S.phase === 'battle' && !this.paused ? clamp(this.acc / DT, 0, 1) : 1;
    this.rt = S.time - DT + this.al * DT;
    this.handleEvents();
    this.scene.update(dt, this.paused ? 0 : dt * this.speed);
    this.render(dt);
    if ((this.hudT = (this.hudT || 0) + dt) > (n ? 0.3 : 0.2)) { this.hudT = 0; this.updateHud(); this.updateSound(); } // preferably in a frame without a rules step
    if (S.over && !this.ended) { this.ended = true; setTimeout(() => this.showEnd(), 1400); }
    requestAnimationFrame(tt => this.frame(tt));
  }
  // Where the player pushes the camera: keys and screen edges, -1..1.
  wish() {
    const k = this.keys; let ix = 0, iy = 0;
    if (k.has('w') || k.has('arrowup')) iy -= 1;
    if (k.has('s') || k.has('arrowdown')) iy += 1;
    if ((k.has('a') && !k.has('control')) || k.has('arrowleft')) ix -= 1;
    if (k.has('d') || k.has('arrowright')) ix += 1;
    if (this.mouse.inside && !this.mouse.down && document.hasFocus()) {
      const m = 14;
      if (this.mouse.x < m) ix -= 1; else if (this.mouse.x > this.W - m) ix += 1;
      if (this.mouse.y < m) iy -= 1; else if (this.mouse.y > this.H - m) iy += 1;
    }
    return [ix, iy];
  }
  updateCamera(dt) {
    const c = this.cam, TX = this.camT, [ix, iy] = this.wish(), sp = 760 / c.z;
    const ease = 1 - Math.exp(-dt * 9);
    this.camV.x += (ix * sp - this.camV.x) * ease; this.camV.y += (iy * sp - this.camV.y) * ease;
    TX.x += this.camV.x * dt; TX.y += this.camV.y * dt / K;
    // after the wheel stops, settle on a zoom step that has its own sprites: they stay crisp there
    if (this.wheelT && performance.now() - this.wheelT > 160) { TX.z = Math.max(this.minZoom(), quant(TX.z * this.dpr) / this.dpr); this.wheelT = 0; }
    this.clampCam(TX);
    const f = 1 - Math.exp(-dt * 11);
    c.z += (TX.z - c.z) * f; c.x += (TX.x - c.x) * f; c.y += (TX.y - c.y) * f;
    if (Math.abs(TX.z - c.z) < 0.003) c.z = TX.z;
    this.clampCam(c);
    this.shake *= Math.exp(-dt * 7);
  }

  // ---------- sound & particles from simulation events ----------
  posAudio(x, y) {
    const [sx, sy] = this.toScreen(x, y);
    const nx = (sx - this.W / 2) / (this.W / 2), ny = (sy - this.H / 2) / (this.H / 2);
    const d = Math.hypot(nx, ny);
    let vol = d < 1 ? 1 - 0.3 * d : Math.max(0, 0.7 - (d - 1) * 0.55);
    vol *= clamp(0.45 + this.cam.z * 0.5, 0.45, 1.15);
    return { vol, pan: clamp(nx * 0.75, -0.9, 0.9), near: d < 1.1 };
  }
  sfxAt(name, x, y, vol = 1, extra = {}) { const p = this.posAudio(x, y); if (p.vol > 0.02) audio.play(name, { vol: p.vol * vol, pan: p.pan, ...extra }); return p; }
  handleEvents() {
    const S = this.sim;
    if (!S.events.length) return;
    for (const e of S.events.splice(0)) {
      switch (e.t) {
        case 'clash': this.sfxAt(audio.pick('clash', 4), e.x, e.y, 0.9); this.scene.sparks(e.x, e.y, 8); if (Math.random() < 0.35) this.sfxAt('warcry', e.x, e.y, 0.5); break;
        case 'charge': {
          const p = this.sfxAt(e.mount === 'horse' || e.mount === 'ele' ? 'charge' : 'warcry', e.x, e.y, 0.9);
          if (p.near && (e.mount === 'ele' || e.mount === 'horse')) this.jolt(e.mount === 'ele' ? 5 : 3);
          if (e.mount === 'ele') this.sfxAt('elephant', e.x, e.y, 0.8);
          break;
        }
        case 'volley': {
          const name = e.cls === 'gun' ? 'guns' : e.cls === 'art' ? 'cannon' : e.cls === 'rocket' ? 'rocket' : 'arrows';
          const p = this.sfxAt(name, e.x, e.y, 0.85);
          if (e.cls === 'art' && p.near) this.jolt(4);
          if (e.cls === 'gun' || e.cls === 'art') this.scene.muzzle(e);
          break;
        }
        case 'impact':
          if (e.cls === 'art') { const p = this.sfxAt(audio.pick('hit', 3), e.x, e.y, 1); if (p.near) this.jolt(3); this.scene.debris(e.x, e.y); }
          else if (e.cls === 'archer' || e.cls === 'xbow' || e.cls === 'harcher') this.sfxAt('arrow_hits', e.x, e.y, 0.6);
          break;
        case 'rout': this.sfxAt('rout', e.x, e.y, 0.8); break;
        case 'elephant': this.sfxAt('elephant', e.x, e.y, 1); break;
        case 'climb': this.sfxAt('warcry', e.x, e.y, 0.9); break;
        case 'ram': { const p = this.sfxAt(audio.pick('hit', 3), e.x, e.y, e.heavy ? 0.9 : 0.4); if (p.near && e.heavy) this.jolt(1.5); break; }
        case 'breach': { const p = this.sfxAt('cannon', e.x, e.y, 0.7); if (p.near) this.jolt(5); this.scene.debris(e.x, e.y); this.scene.debris(e.x, e.y); this.paintMini(); break; }
        case 'oil': this.sfxAt('arrows', e.x, e.y, 0.7); this.sfxAt('rout', e.x, e.y, 0.5); break;
        case 'fire': this.sfxAt('rocket', e.x, e.y, 0.5); break;
        case 'point':
          if (e.kind === 'tower') break; audio.play(e.own === this.player ? 'horn_signal' : 'war_horn', { vol: 0.6 }); this.paintMini();
          if (e.kind === 'centre') audio.say(e.own === this.player ? T("Pusat kota di tangan kita!") : T("Musuh merebut pusat kota!"), { interrupt: true });
          break;
        case 'gendead':
          audio.play('war_horn', { vol: 0.8 });
          audio.say(e.side === this.player ? T("Panglima kita gugur!") : T("Panglima musuh gugur!"), { interrupt: true });
          break;
        case 'end': {
          const won = e.winner === this.player;
          audio.stopLoops(2);
          audio.stopMusic(1.5);
          audio.stinger(won ? 'victory' : 'defeat', 1);
          audio.say(won ? T("Kemenangan! Musuh telah dikalahkan.") : T("Kita kalah dalam pertempuran ini."), { interrupt: true });
          break;
        }
      }
    }
  }
  updateSound() {
    const S = this.sim; if (S.phase !== 'battle' || S.over) { if (S.phase === 'deploy') audio.loop('ambience', 0.5); return; }
    let melee = 0, mx = 0, hoof = 0, hx = 0;
    for (const u of S.units) {
      if (u.state === 'gone') continue;
      const p = this.posAudio(u.x, u.y);
      if (u.engaged.length && u.side === 0) { const w = p.vol * Math.min(1, u.men / 60); melee += w; mx += p.pan * w; }
      if (u.mount === 'horse' && u.speedNow > 20) { const w = p.vol * Math.min(1, u.speedNow / 50); hoof += w; hx += p.pan * w; }
    }
    audio.loop('ambience', 0.55);
    audio.loop('melee_loop', Math.min(1.1, melee * 0.45), melee ? mx / melee : 0);
    audio.loop('hooves_loop', Math.min(1, hoof * 0.5), hoof ? hx / hoof : 0);
  }
  jolt(n) { if (audio.settings.shake !== false) this.shake = Math.max(this.shake, n); }
  render() { this.scene.render(); }

  updateHud() {
    const S = this.sim;
    const m = Math.floor(S.time / 60), s = Math.floor(S.time % 60);
    put(this.timeEl, 'textContent', `${m}:${String(s).padStart(2, '0')}`);
    const me = S.stats(this.player), en = S.stats(1 - this.player);
    put(this.numMe, 'textContent', fmt(me.men)); put(this.numEn, 'textContent', fmt(en.men));
    const pw = side => S.units.filter(u => u.side === side && u.state === 'ready').reduce((t, u) => t + u.men * (0.5 + clamp(u.morale / 60, 0, 1) * 0.5), 0);
    const a = pw(this.player), b = pw(1 - this.player);
    put(this.balEl, '--p', Math.round(a + b ? a / (a + b) * 100 : 50) + '%');
    for (const [u, card] of this.cardEls) {
      card.classList.toggle('sel', u.selected);
      card.classList.toggle('rout', u.state === 'routing' || u.state === 'shattered');
      card.classList.toggle('dead', u.state === 'gone');
      card.classList.toggle('fight', u.engaged.length > 0 && u.state === 'ready');
      put(card.querySelector('.men'), 'textContent', String(u.mount === 'ele' ? T("{0} gajah", u.men) : u.men));
      const mf = u.state === 'ready' ? clamp(u.morale / 60, 0.05, 1) : 0;
      const bar = card.querySelector('.mor i'); put(bar, 'width', Math.ceil(mf * 25) * 4 + '%'); put(bar, 'background', mf > 0.5 ? '#79c86a' : mf > 0.25 ? '#e8c04a' : '#e0702a');
      put(card, 'title', `${u.name}: ${MORALE_STATE(u)}${u.def.range ? T(", amunisi {0}", u.ammo) : ''}${u.isGen ? '\n' + genTraitLines(u).join('\n') : ''}`);
    }
    const recent = S.messages.slice(-5);
    put(this.msgs, 'innerHTML', recent.map(m => T("<div class=\"{0}\" style=\"opacity:{1}\">{2}</div>", m.side === this.player ? 'mine' : m.side === null ? '' : 'enemy', clamp(Math.round(10 - (S.time - m.t) / 3) / 10, 0.2, 1), m.text)).join(''));
    this.updateForms(); this.updateDoctrine(); this.updateSiegeBox();
    this.drawMinimap();
  }
  // The points of the city: who holds the gates and the centre, the countdown, the fires.
  updateSiegeBox() {
    const S = this.sim, Q = S.siege; if (!Q) return; const c = Q.centre, own = q => q.own === this.player, dot = q => `<i class="${own(q) ? 'ours' : 'theirs'}${q.fight ? ' fight' : ''}"></i>`;
    const gates = Q.points.filter(q => q.kind === 'gate'), towers = Q.points.filter(q => q.kind === 'tower' && !q.part.down);
    let h = `<div class="doc-h">${T("Titik rebut")}</div>` + row(T("Gerbang"), gates.map(dot).join('')) + (towers.length ? row(T("Menara"), towers.map(dot).join('')) : '') + row(T("Pusat kota"), c.fight ? T("Diperebutkan") : own(c) ? T("Milik kita") : T("Milik musuh"), own(c) ? 'good' : 'bad');
    const p = c.own === 0 ? Q.hold / Q.limit : c.prog / c.need; if (p > 0) h += `<div class="tip-bar hold"><i style="width:${Math.min(100, p * 100)}%"></i></div>`;
    if (c.own === 0) h += `<div class="${this.player === 0 ? 'good' : 'bad'}">${T("Kota jatuh dalam {0} detik", Math.ceil(Q.limit - Q.hold))}</div>`;
    if (Q.burning) h += `<div class="bad">${T("Kebakaran: {0}% rumah hangus", Math.round(Q.burnt / Math.max(1, Q.houses) * 100))}</div>`;
    if (S.phase === 'deploy') h += `<div class="dim">${T("Eskalasi: {0}", L(STAGES[Q.stage].name))}</div>`;
    if (this.siegeHtml !== h) this.siegeEl.innerHTML = this.siegeHtml = h;
  }
  updateDoctrine() {
    const sd = this.sim.sides[this.player], D = DOCTRINES[sd.doctrine]; if (!this.docEl) this.wrap.append(this.docEl = el('div', { class: 'bhud-doc hidden' }));
    this.docEl.classList.toggle('hidden', !D || this.sim.phase !== 'battle'); if (!D || !sd.docNeeds) return;
    put(this.docEl, 'innerHTML', `<b>${L(D.name)}</b> <span class="num">${Math.round((sd.docPower || 0) * 100)}%</span><div class="tip-bar"><i style="width:${Math.round((sd.docPower || 0) * 100)}%"></i></div>${D.needs.map((n, i) => `<div class="doc-need${sd.docNeeds[i] ? ' ok' : ''}">${L(DOCTRINE_NEEDS[n])}</div>`).join('')}`);
  }
  drawMinimap() {
    const g = this.mini.getContext('2d'), W = 220, H = 154, sx = W / TR.BW, sy = H / TR.BH;
    g.drawImage(this.miniBase, 0, 0);
    g.fillStyle = 'rgba(16,20,34,0.25)'; g.fillRect(0, 0, W, H);
    for (const u of this.sim.units) {
      if (u.state === 'gone') continue;
      g.fillStyle = u.selected ? '#ffe9a0' : this.colors[u.side];
      g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 1;
      const w = Math.max(3, u.w * sx), d = Math.max(2.5, u.d * sy);
      g.save(); g.translate(u.x * sx, u.y * sy); g.rotate(u.a + Math.PI / 2); g.fillRect(-w / 2, -d / 2, w, d); g.strokeRect(-w / 2, -d / 2, w, d); g.restore();
    }
    g.strokeStyle = 'rgba(255,240,200,0.9)'; g.lineWidth = 1.2; g.beginPath(); this.sight().forEach(([x, y], i) => i ? g.lineTo(x * sx, y * sy) : g.moveTo(x * sx, y * sy)); g.closePath(); g.stroke();
  }
  // The corners of the visible ground, for the minimap.
  sight() { const hw = this.W / 2 / this.cam.z, hh = this.H / 2 / (this.cam.z * K), { x, y } = this.cam; return [[x - hw, y - hh], [x + hw, y - hh], [x + hw, y + hh], [x - hw, y + hh]]; }
  paintMini() { this.miniBase.getContext('2d').drawImage(this.scene.mini, 0, 0, 220, 154); this.paintMiniTown(); }
  paintMiniTown() {
    const g = this.miniBase.getContext('2d'), sx = 220 / TR.BW, sy = 154 / TR.BH;
    g.fillStyle = 'rgba(46,72,34,0.85)'; for (const s of this.scene.statics) if (s.key.startsWith('tree')) g.fillRect(s.x * sx - 1, s.y * sy - 1.5, 2, 2);
    g.fillStyle = 'rgba(110,88,70,0.9)'; for (const r of this.T.rocks) g.fillRect(r.x * sx - 1.5, r.y * sy - 1.5, 3, 3);
    if (!this.T.town) return;
    g.fillStyle = 'rgba(96,58,40,0.8)'; for (const s of this.scene.statics) if (s.burn) g.fillRect(s.x * sx - 1.5, s.y * sy - 2.5, 3, 2);
    g.strokeStyle = '#3a2a1e'; g.lineWidth = 2.2; g.beginPath(); for (const w of this.T.wallSegs) { g.moveTo(w[0] * sx, w[1] * sy); g.lineTo(w[2] * sx, w[3] * sy); } g.stroke();
  }
  showEnd() {
    const S = this.sim; const won = S.winner === this.player;
    const me = S.stats(this.player), en = S.stats(1 - this.player);
    const res = S.result();
    this.opts.onEnd(res, { won, me, en, retreated: S.retreated === this.player });
  }
}
const TR_NAMES = { sawah: T("Sawah"), dataran: T("Dataran"), rawa: T("Rawa"), bukit: T("Perbukitan"), hutan: T("Hutan"), gurun: T("Gurun"), stepa: T("Stepa"), gunung: T("Pegunungan") };

const FORM_KEYS = Object.fromEntries(Object.keys(FORMATIONS).filter(k => FORMATIONS[k].key).map(k => [FORMATIONS[k].key.toLowerCase(), k]));
const MODE_KEYS = Object.fromEntries(Object.keys(MODES).map(k => [MODES[k].key.toLowerCase(), k]));
const sign = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v));
const row = (name, val, cls = '') => `<div class="tip-row"><span>${name}</span><b class="${cls}">${val}</b></div>`;
const GROUPS = () => ({ all: T("Semua unit"), wings: T("Sayap"), centre: T("Inti barisan"), foot: T("Infanteri"), mounted: T("Pasukan berkuda"), shoot: T("Penembak") });
const GAINS = () => ({ atk: T("serang"), def: T("bertahan"), chg: T("terjangan"), mor: T("moral") });
function doctrineGain(D) { return Object.entries(D.bonus).map(([g, b]) => `${GROUPS()[g]}: ${Object.entries(b).map(([k, v]) => k === 'reload' ? T("isi ulang {0}%", sign((v - 1) * 100)) : `${GAINS()[k]} ${sign(v)}`).join(', ')}`).join(' · '); }

// Everything the battle rules know about one unit, taken from the same functions that the simulation uses.
function unitTip(v, u) {
  const S = v.sim, F = fatigueOf(u.fatigue), out = u.state === 'ready', bar = (p, c = '') => `<div class="tip-bar"><i style="width:${Math.round(p)}%${c ? `;background:${c}` : ''}"></i></div>`, tags = [];
  if (out && u.form !== 'line') tags.push([L(FORMATIONS[u.form].name), u.formT > 0 ? 'dim' : 'good']);
  if (out && u.chargeT < CHARGE_SECS && u.chargePow > 0 && u.engaged.length) tags.push([T("Terjangan {0}%", Math.round(chargeLeft(u.chargeT) * u.chargePow * 100)), 'good']);
  if (out && S.phase === 'battle' && (u.cls === 'spear' || u.form === 'square') && u.stillT >= 2.5 && !u.engaged.length) tags.push([T("Siap menahan terjangan"), 'good']);
  if (u.rearT > 0) tags.push([T("Diserang dari belakang"), 'bad']); else if (u.flankedT > 0) tags.push([T("Diserang dari samping"), 'bad']);
  if (u.down > 0.1) tags.push([T("Barisan tergilas"), 'bad']);
  if (u.noSight) tags.push([T("Garis tembak terhalang"), 'bad']);
  if (u.skirmish) tags.push([L(MODES.skirmish.name), 'dim']); if (u.guard) tags.push([L(MODES.guard.name), 'dim']);
  let h = `<b>${u.name}</b><div class="dim">${CLASS_NAMES[u.cls]}, ${S.sides[u.side].name}</div>`;
  if (tags.length) h += `<div class="tip-tags">${tags.map(([t, c]) => `<i class="${c}">${t}</i>`).join('')}</div>`;
  h += row(T("Prajurit"), `${u.mount === 'ele' ? T("{0} gajah", u.men) : u.men} / ${u.startMen}`) + row(T("Kelelahan"), L(F.name), u.fatigue > 0.52 ? 'bad' : '') + bar(100 - u.fatigue * 100, u.fatigue > 0.72 ? '#e0702a' : u.fatigue > 0.32 ? '#e8c04a' : '');
  const arm = Math.round(S.armorOf(u)); h += row(T("Zirah"), arm < Math.round(u.arm) ? T("{0} dari {1}", arm, Math.round(u.arm)) : arm, u.wear > 0.2 ? 'bad' : '');
  if (u.def.range) h += row(T("Amunisi"), u.ammo, u.ammo <= 3 ? 'bad' : '');
  const foe = out && u.engaged.length ? u.meleeTarget : null, shot = !foe && out ? u.rangedTarget : null;
  if (foe && foe.state !== 'gone') { const m = S.meleeOdds(u, foe); h += `<div class="tip-sec">${T("Melawan {0}", foe.name)}</div>` + row(T("Peluang kena"), Math.round(m.hit * 100) + '%') + row(T("Serang lawan tahan"), `${Math.round(m.atk)} : ${Math.round(m.def)}`) + row(T("Kerusakan per pukulan"), Math.round(m.dmg)) + (m.charge >= 1 ? row(T("Bonus terjangan"), sign(m.charge), 'good') : '') + (m.plus ? row(T("Bonus jenis musuh"), sign(m.plus), 'good') : ''); }
  if (shot) { const o = S.shotOdds(u, shot); h += `<div class="tip-sec">${T("Menembak {0}", shot.name)}</div>` + row(T("Peluang kena per tembakan"), Math.round(o.p * 100) + '%') + (o.block ? row(T("Ditangkis perisai"), Math.round(o.block * 100) + '%', 'bad') : ''); }
  const atk = docBonus(S, u, 'atk'), def = docBonus(S, u, 'def'); if (Math.abs(atk) + Math.abs(def) >= 1) h += row(L(DOCTRINES[S.sides[u.side].doctrine].name), [atk >= 1 ? `${GAINS().atk} ${sign(atk)}` : '', def >= 1 ? `${GAINS().def} ${sign(def)}` : ''].filter(Boolean).join(', '), 'good');
  if (u.state !== 'gone') {
    const why = u.why || moraleReasons(S, u, S.units.find(g => g.side === u.side && g.isGen && g.state === 'ready'));
    h += `<div class="tip-sec">${T("Moral")}: ${MORALE_STATE(u)} (${Math.round(u.morale)})</div>` + bar(out ? clamp(u.morale / 60, 0, 1) * 100 : 0) + '<div class="tip-why">' + Object.keys(MORALE_WHY).filter(k => Math.abs(why[k] || 0) >= 0.5).map(k => `<span>${L(MORALE_WHY[k])}</span><b class="${k === 'base' ? '' : why[k] > 0 ? 'good' : 'bad'}">${k === 'base' ? Math.round(why[k]) : sign(why[k])}</b>`).join('') + '</div>';
  }
  return h + (u.isGen ? genTraitHtml(u) : '');
}

// A wall, gate or tower: its strength, and what the selected units would do to it.
function partTip(v, p, sel) {
  const k = p.hp / p.max, tasks = [...new Set(sel.map(u => siegeTask(v.sim, u, p)).filter(Boolean))], what = { breach: T("Klik kanan: dobrak"), climb: T("Klik kanan: panjat"), bombard: T("Klik kanan: bombardir") };
  return `<b>${partName(p)}</b>` + (p.open ? `<div class="bad">${T("Terbuka")}</div>` : row(T("Ketahanan"), `${Math.ceil(p.hp)} / ${Math.round(p.max)}`, k < 0.35 ? 'bad' : '') + `<div class="tip-bar"><i style="width:${Math.round(k * 100)}%;background:${k < 0.35 ? '#e0702a' : k < 0.7 ? '#e8c04a' : '#79c86a'}"></i></div>`) + tasks.map(t => `<div class="good">${what[t]}</div>`).join('') + (sel.length && !tasks.length && p.kind !== 'tower' && !p.open ? `<div class="dim">${T("Unit terpilih tidak bisa menyerang bagian ini.")}</div>` : '');
}
// The commander's traits, for the bodyguard unit's tooltip and card.
function genTraitLines(u) { return (u.src.genTraits || []).filter(id => GEN_TRAITS[id]).map(id => `${L(GEN_TRAITS[id].name)}: ${fxLines(GEN_TRAITS[id].fx).join(', ')}`); }
function genTraitHtml(u) {
  const ids = (u.src.genTraits || []).filter(id => GEN_TRAITS[id]);
  if (!ids.length) return '';
  return `<div class="tip-traits"><div class="dim">${T('Sifat panglima')}</div>${ids.map(id => `<div class="tip-trait${GEN_TRAITS[id].bad ? ' bad' : ''}"><b>${L(GEN_TRAITS[id].name)}</b> <span>${fxLines(GEN_TRAITS[id].fx).join(' · ')}</span></div>`).join('')}</div>`;
}
