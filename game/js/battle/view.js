// Battle rendering, camera, mouse/keyboard controls, sound and HUD.
import { T } from '../i18n.js';
import { BattleSim, DT } from './sim.js';
import * as TR from './terrain.js';
import { RANGED, MOUNTED, CLASS_NAMES } from '../data/units.js';
import { drawIcon, iconSVG, uiIcon } from '../ui/icons.js';
import { el, clamp, shade, rgba, fmt } from '../core/util.js';
import { audio } from '../audio.js';

const MORALE_STATE = u => u.state === 'routing' ? T("Kabur") : u.state === 'shattered' ? T("Bubar") : u.state === 'gone' ? (u.escaped ? T("Lolos") : T("Hancur")) : u.panicT > 0 ? T("Mengamuk") : u.morale < 12 ? T("Goyah") : u.engaged.length ? T("Bertempur") : T("Siap");
const TAU = Math.PI * 2;
const SKIN = '#d9b48a';
const WEAPON = { spear: '#8a6a3c', sword: '#dcdcd2', gun: '#3a3a3a', xbow: '#7a5a30', archer: '#7a5a30' };

export class BattleView {
  constructor(root, setup, opts) {
    this.root = root; this.opts = opts;
    this.T = TR.generateTerrain(setup.terrainOpts);
    this.sim = new BattleSim({ T: this.T, seed: setup.seed, sides: setup.sides, timeLimit: setup.timeLimit });
    this.player = setup.sides.findIndex(s => s.isPlayer);
    this.colors = setup.sides.map(s => s.color);
    this.speed = 1; this.paused = false;
    this.cam = { x: TR.BW / 2, y: this.player === 0 ? TR.BH * 0.7 : TR.BH * 0.3, z: 0.8 };
    this.camT = { ...this.cam }; this.camV = { x: 0, y: 0 }; this.shake = 0;
    this.mouse = { x: 0, y: 0, wx: 0, wy: 0, down: null, inside: false };
    this.keys = new Set();
    this.lastCorpse = 0; this.acc = 0; this.lastT = performance.now(); this.alive = true;
    this.dying = []; this.parts = []; this.al = 1; this.rt = 0;
    this.build();
    this.focusArmy(true);
    audio.playMusic('battle', 3);
    audio.play('horn_signal', { vol: 0.6 });
    requestAnimationFrame(t => this.frame(t));
  }

  // ---------- DOM ----------
  build() {
    this.wrap = el('div', { class: 'battle-screen' });
    this.canvas = el('canvas', { class: 'battle-canvas' });
    this.ctx = this.canvas.getContext('2d');
    this.terrainCanvas = document.createElement('canvas'); this.terrainCanvas.width = TR.BW; this.terrainCanvas.height = TR.BH;
    TR.renderTerrain(this.T, this.terrainCanvas);
    this.cctx = this.terrainCanvas.getContext('2d');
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
      el('button', { class: 'ib', title: T("Pengaturan suara"), html: uiIcon('gear', 18), onclick: () => this.opts.settings?.() }),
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
    this.msgs = el('div', { class: 'bhud-msgs' });
    this.tip = el('div', { class: 'bhud-tip hidden' });
    this.deployBox = el('div', { class: 'deploy-box' },
      el('h3', {}, T("Atur barisan")),
      el('p', {}, T("Pilih unit dengan klik atau tarik kotak, lalu klik kanan di dalam zona emas untuk memindahkannya. Tarik klik kanan untuk membentuk barisan.")),
      el('button', { class: 'btn-primary', 'data-sfx': 'none', onclick: () => this.begin() }, T("Mulai pertempuran")));
    this.mini = el('canvas', { class: 'minimap', width: 220, height: 154, title: T("Klik untuk memindah kamera") });
    this.miniBase = document.createElement('canvas'); this.miniBase.width = 220; this.miniBase.height = 154;
    this.miniBase.getContext('2d').drawImage(this.terrainCanvas, 0, 0, 220, 154);
    this.helpBtn = el('button', { class: 'ib help-btn', title: T("Kontrol"), html: uiIcon('help', 18), onclick: () => this.help.classList.toggle('hidden') });
    this.help = el('div', { class: 'bhud-help hidden' }, el('div', { html: T("<b>Klik</b> pilih unit · <b>tarik kotak</b> pilih banyak<br><b>Klik kanan</b> gerak / serang · <b>2× klik kanan</b> lari<br><b>Tarik klik kanan</b> bentuk barisan<br><b>Roda</b> zoom · <b>WASD</b>, tepi layar, atau tombol tengah: geser<br><b>Spasi</b> jeda · <b>1–3</b> kecepatan") }));
    this.wrap.append(this.canvas, this.hudTop, this.timeBar, this.cards, this.orders, this.msgs, this.tip, this.deployBox, this.mini, this.helpBtn, this.help);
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
    this.buildCards();
    this.setSpeed(1);
  }
  destroy() {
    this.alive = false;
    audio.stopLoops(0.8);
    window.removeEventListener('resize', this.onResize); window.removeEventListener('mousemove', this.onMove);
    window.removeEventListener('mouseup', this.onUp); window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.wrap.remove();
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
      const card = el('div', { class: 'ucard' + (u.isGen ? T(" gen") : ''), title: u.name },
        el('div', { class: 'ic', html: iconSVG(u.isGen ? 'gen' : u.cls, 'currentColor', 24) }),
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
  cmdWidth(f) { for (const u of this.selected()) { this.sim.setFiles(u, u.files * f); if (this.sim.phase === 'deploy') this.sim.snapSoldiers(u); } }
  askRetreat() {
    if (this.sim.over) return;
    this.opts.confirm(T("Mundur dari pertempuran?"), T("Pasukan yang mundur dianggap kalah dan menderita korban tambahan saat dikejar."), () => this.sim.retreat(this.player));
  }
  toWorld(sx, sy) { return [(sx - this.W / 2) / this.cam.z + this.cam.x, (sy - this.H / 2) / this.cam.z + this.cam.y]; }
  toScreen(wx, wy) { return [(wx - this.cam.x) * this.cam.z + this.W / 2, (wy - this.cam.y) * this.cam.z + this.H / 2]; }
  minZoom() { return Math.max(0.3, Math.min(this.W / TR.BW, this.H / TR.BH) * 0.9); }
  clampCam(c = this.cam) {
    const hw = this.W / 2 / c.z, hh = this.H / 2 / c.z;
    c.x = hw * 2 >= TR.BW ? TR.BW / 2 : clamp(c.x, hw, TR.BW - hw);
    c.y = hh * 2 >= TR.BH + 120 / c.z ? TR.BH / 2 : clamp(c.y, hh - 70 / c.z, TR.BH - hh + 130 / c.z);
  }
  zoomAt(sx, sy, f) {
    const [wx, wy] = this.toWorld(sx, sy);
    const z = clamp(this.camT.z * f, this.minZoom(), 2.8);
    this.camT.z = z;
    this.camT.x = wx - (sx - this.W / 2) / z; this.camT.y = wy - (sy - this.H / 2) / z;
    this.clampCam(this.camT);
  }
  unitAt(wx, wy, side = null) {
    let best = null, bd = 1e9;
    for (const u of this.sim.units) {
      if (u.state === 'gone' || (side !== null && u.side !== side)) continue;
      const fx = Math.cos(u.a), fy = Math.sin(u.a);
      const dx = wx - u.x, dy = wy - u.y;
      const lf = dx * fx + dy * fy, lr = -dx * fy + dy * fx;
      if (Math.abs(lr) < u.w / 2 + 8 && Math.abs(lf) < u.d / 2 + 8) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = u; } }
    }
    if (!best) {
      const [sx, sy] = this.toScreen(wx, wy);
      for (const u of this.sim.units) {
        if (u.state === 'gone' || (side !== null && u.side !== side)) continue;
        const [bx, by] = this.bannerPos(u);
        if (Math.abs(sx - bx) < 15 && sy > by - 34 && sy < by + 4) return u;
      }
    }
    return best;
  }
  onDown(e) {
    const [wx, wy] = this.toWorld(e.offsetX, e.offsetY);
    this.mouse.down = { b: e.button, sx: e.offsetX, sy: e.offsetY, wx, wy, shift: e.shiftKey || e.ctrlKey, cx: this.cam.x, cy: this.cam.y };
  }
  onMouseMove(e) {
    const r = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - r.left; this.mouse.y = e.clientY - r.top;
    this.mouse.inside = e.target === this.canvas;
    [this.mouse.wx, this.mouse.wy] = this.toWorld(this.mouse.x, this.mouse.y);
    const d = this.mouse.down;
    if (d && d.b === 1) { this.cam.x = this.camT.x = d.cx - (this.mouse.x - d.sx) / this.cam.z; this.cam.y = this.camT.y = d.cy - (this.mouse.y - d.sy) / this.cam.z; this.clampCam(); this.clampCam(this.camT); }
    if (d && d.b === 0 && Math.hypot(this.mouse.x - d.sx, this.mouse.y - d.sy) > 6) d.box = true;
    if (d && d.b === 2 && Math.hypot(this.mouse.x - d.sx, this.mouse.y - d.sy) > 12) d.line = true;
    const u = !d ? this.unitAt(this.mouse.wx, this.mouse.wy) : null;
    if (u && e.target === this.canvas) {
      this.tip.classList.remove('hidden');
      this.tip.style.left = (this.mouse.x + 16) + 'px'; this.tip.style.top = (this.mouse.y + 12) + 'px';
      const mf = u.state === 'ready' ? clamp(u.morale / 60, 0, 1) : 0;
      this.tip.innerHTML = T("<b>{0}</b><div class=\"dim\">{1}, {2}</div>\n        <div class=\"tip-row\"><span>Prajurit</span><b>{3} / {4}</b></div>\n        <div class=\"tip-row\"><span>Moral</span><b>{5}</b></div><div class=\"tip-bar\"><i style=\"width:{6}%\"></i></div>\n        {7}", u.name, CLASS_NAMES[u.cls], this.sim.sides[u.side].name, u.mount === 'ele' ? u.men + T(" gajah") : u.men, u.startMen, MORALE_STATE(u), Math.round(mf * 100), u.def.range ? T("<div class=\"tip-row\"><span>Amunisi</span><b>{0}</b></div>", u.ammo) : '');
    } else this.tip.classList.add('hidden');
  }
  onMouseUp(e) {
    const d = this.mouse.down; this.mouse.down = null; if (!d) return;
    const S = this.sim;
    if (d.b === 0) {
      if (d.box) {
        const [x0, y0] = [Math.min(d.wx, this.mouse.wx), Math.min(d.wy, this.mouse.wy)], [x1, y1] = [Math.max(d.wx, this.mouse.wx), Math.max(d.wy, this.mouse.wy)];
        if (!d.shift) S.units.forEach(u => u.selected = false);
        let n = 0;
        for (const u of S.units) if (u.side === this.player && u.state === 'ready' && u.x > x0 && u.x < x1 && u.y > y0 && u.y < y1) { u.selected = true; n++; }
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
    else if (k === 'escape') this.sim.units.forEach(u => u.selected = false);
    else if (k === 'a' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.selectAll(); }
  }

  // ---------- loop ----------
  frame(t) {
    if (!this.alive) return;
    const dt = Math.min(0.1, (t - this.lastT) / 1000); this.lastT = t;
    this.updateCamera(dt);
    const S = this.sim;
    if (!this.paused && S.phase === 'battle') {
      this.acc += dt * this.speed;
      let n = 0; while (this.acc >= DT && n < 12) { S.step(); this.acc -= DT; n++; }
      if (n >= 12) this.acc = 0;
    }
    this.al = S.phase === 'battle' && !this.paused ? clamp(this.acc / DT, 0, 1) : 1;
    this.rt = S.time - DT + this.al * DT;
    this.handleEvents();
    this.updateParticles(dt);
    this.render(dt);
    if ((this.hudT = (this.hudT || 0) + dt) > 0.2) { this.hudT = 0; this.updateHud(); this.updateSound(); }
    if (S.over && !this.ended) { this.ended = true; setTimeout(() => this.showEnd(), 1400); }
    requestAnimationFrame(tt => this.frame(tt));
  }
  updateCamera(dt) {
    const c = this.cam, TX = this.camT, k = this.keys;
    let ix = 0, iy = 0;
    if (k.has('w') || k.has('arrowup')) iy -= 1;
    if (k.has('s') || k.has('arrowdown')) iy += 1;
    if ((k.has('a') && !k.has('control')) || k.has('arrowleft')) ix -= 1;
    if (k.has('d') || k.has('arrowright')) ix += 1;
    if (this.mouse.inside && !this.mouse.down && document.hasFocus()) {
      const m = 14;
      if (this.mouse.x < m) ix -= 1; else if (this.mouse.x > this.W - m) ix += 1;
      if (this.mouse.y < m) iy -= 1; else if (this.mouse.y > this.H - m) iy += 1;
    }
    const sp = 760 / c.z;
    const ease = 1 - Math.exp(-dt * 9);
    this.camV.x += (ix * sp - this.camV.x) * ease; this.camV.y += (iy * sp - this.camV.y) * ease;
    TX.x += this.camV.x * dt; TX.y += this.camV.y * dt;
    this.clampCam(TX);
    const f = 1 - Math.exp(-dt * 11);
    c.z += (TX.z - c.z) * f; c.x += (TX.x - c.x) * f; c.y += (TX.y - c.y) * f;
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
        case 'clash': this.sfxAt(audio.pick('clash', 4), e.x, e.y, 0.9); this.sparks(e.x, e.y, 8); if (Math.random() < 0.35) this.sfxAt('warcry', e.x, e.y, 0.5); break;
        case 'charge': {
          const p = this.sfxAt(e.mount === 'horse' || e.mount === 'ele' ? 'charge' : 'warcry', e.x, e.y, 0.9);
          if (p.near && (e.mount === 'ele' || e.mount === 'horse')) this.shake = Math.max(this.shake, e.mount === 'ele' ? 5 : 3);
          if (e.mount === 'ele') this.sfxAt('elephant', e.x, e.y, 0.8);
          break;
        }
        case 'volley': {
          const name = e.cls === 'gun' ? 'guns' : e.cls === 'art' ? 'cannon' : e.cls === 'rocket' ? 'rocket' : 'arrows';
          const p = this.sfxAt(name, e.x, e.y, 0.85);
          if (e.cls === 'art' && p.near) this.shake = Math.max(this.shake, 4);
          if (e.cls === 'gun' || e.cls === 'art') this.flashes(e);
          break;
        }
        case 'impact':
          if (e.cls === 'art') { const p = this.sfxAt(audio.pick('hit', 3), e.x, e.y, 1); if (p.near) this.shake = Math.max(this.shake, 3); this.debris(e.x, e.y); }
          else if (e.cls === 'archer' || e.cls === 'xbow' || e.cls === 'harcher') this.sfxAt('arrow_hits', e.x, e.y, 0.6);
          break;
        case 'rout': this.sfxAt('rout', e.x, e.y, 0.8); break;
        case 'elephant': this.sfxAt('elephant', e.x, e.y, 1); break;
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
  sparks(x, y, n) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = 30 + Math.random() * 60; this.parts.push({ k: 'spark', x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.25 + Math.random() * 0.2, age: 0 }); } }
  debris(x, y) { for (let i = 0; i < 10; i++) { const a = Math.random() * TAU, v = 20 + Math.random() * 50; this.parts.push({ k: 'dirt', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.4, age: 0, r: 1 + Math.random() * 1.5 }); } }
  flashes(e) {
    const u = this.sim.units.find(x => x.side === e.side && Math.abs(x.x - e.x) < 1 && Math.abs(x.y - e.y) < 1); if (!u) return;
    const fx = Math.cos(u.a), fy = Math.sin(u.a);
    const sold = u.soldiers.filter(s => s.alive);
    const n = e.cls === 'art' ? (u.guns || 1) : Math.min(14, sold.length);
    for (let i = 0; i < n; i++) {
      let x, y;
      if (e.cls === 'art') [x, y] = this.sim.slot(u, i); else { const s = sold[Math.floor(Math.random() * sold.length)]; x = s.x; y = s.y; }
      this.parts.push({ k: 'flash', x: x + fx * (e.cls === 'art' ? 13 : 5), y: y + fy * (e.cls === 'art' ? 13 : 5), life: 0.12 + Math.random() * 0.08, age: -Math.random() * 0.15, r: e.cls === 'art' ? 7 : 2.5 });
    }
  }
  updateParticles(dt) {
    const S = this.sim, sdt = this.paused ? 0 : dt * this.speed;
    // dust behind moving horsemen and running men on dry ground
    if (sdt > 0 && S.phase === 'battle' && this.parts.length < 500) {
      for (const u of S.units) {
        if (u.state === 'gone' || u.speedNow < 22 || TR.inMarsh(this.T, u.x, u.y)) continue;
        const rate = (u.mount === 'horse' ? 26 : u.mount === 'ele' ? 14 : u.run ? 8 : 0) * sdt * (this.T.rain ? 0.3 : 1);
        if (Math.random() > rate) continue;
        const bx = u.x - Math.cos(u.a) * u.d / 2, by = u.y - Math.sin(u.a) * u.d / 2;
        const l = (Math.random() - 0.5) * u.w;
        this.parts.push({ k: 'dust', x: bx - Math.sin(u.a) * l, y: by + Math.cos(u.a) * l, vx: -Math.cos(u.a) * 6, vy: -Math.sin(u.a) * 6, life: 1.6, age: 0, r: u.mount === 'ele' ? 14 : 9 });
      }
    }
    for (const p of this.parts) { p.age += sdt; if (p.age < 0) continue; p.x += p.vx * sdt; p.y += p.vy * sdt; p.vx *= 1 - 2 * sdt; p.vy *= 1 - 2 * sdt; }
    this.parts = this.parts.filter(p => p.age < p.life);
  }

  // ---------- drawing ----------
  render() {
    const ctx = this.ctx, S = this.sim, z = this.cam.z, dpr = this.dpr, al = this.al;
    for (const u of S.units) { u.rx = u.px + (u.x - u.px) * al; u.ry = u.py + (u.y - u.py) * al; u.ra = u.pa + angd(u.pa, u.a) * al; }
    const shx = (Math.random() - 0.5) * this.shake, shy = (Math.random() - 0.5) * this.shake;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#20251c'; ctx.fillRect(0, 0, this.W, this.H);
    ctx.setTransform(z * dpr, 0, 0, z * dpr, (this.W / 2 - this.cam.x * z + shx) * dpr, (this.H / 2 - this.cam.y * z + shy) * dpr);
    ctx.imageSmoothingEnabled = true;
    // only the visible part of the ground
    { const hw = this.W / 2 / z + 40, hh = this.H / 2 / z + 40, x0 = clamp(this.cam.x - hw, 0, TR.BW), y0 = clamp(this.cam.y - hh, 0, TR.BH), x1 = clamp(this.cam.x + hw, 0, TR.BW), y1 = clamp(this.cam.y + hh, 0, TR.BH);
      if (x1 > x0 && y1 > y0) ctx.drawImage(this.terrainCanvas, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0); }
    this.stampCorpses();
    if (S.phase === 'deploy') {
      const zn = S.deployZone(this.player);
      const pulse = 0.65 + 0.25 * Math.sin(performance.now() / 400);
      ctx.fillStyle = 'rgba(232,198,104,0.09)'; ctx.fillRect(zn.x0, zn.y0, zn.x1 - zn.x0, zn.y1 - zn.y0);
      ctx.setLineDash([14, 10]); ctx.strokeStyle = `rgba(232,198,104,${pulse})`; ctx.lineWidth = 2 / z; ctx.strokeRect(zn.x0, zn.y0, zn.x1 - zn.x0, zn.y1 - zn.y0); ctx.setLineDash([]);
    }
    // selection outlines & destinations
    for (const u of S.units) {
      if (u.state === 'gone') continue;
      if (u.selected) {
        this.drawOBB(ctx, u.rx, u.ry, u.ra, u.w + 10, u.d + 10, 'rgba(255,232,140,0.95)', 1.8 / z, true);
        if (u.path.length) {
          ctx.strokeStyle = 'rgba(255,232,140,0.6)'; ctx.lineWidth = 1.6 / z; ctx.setLineDash([7 / z, 6 / z]);
          ctx.beginPath(); ctx.moveTo(u.rx, u.ry); for (const p of u.path) ctx.lineTo(p[0], p[1]); ctx.stroke(); ctx.setLineDash([]);
          const fin = u.path[u.path.length - 1]; this.drawOBB(ctx, fin[0], fin[1], u.destA ?? u.a, u.w, u.d, 'rgba(255,232,140,0.5)', 1.2 / z);
        }
        if (u.order?.type === 'attack' && S.alive(u.order.target)) { ctx.strokeStyle = 'rgba(232,80,56,0.75)'; ctx.lineWidth = 1.8 / z; ctx.beginPath(); ctx.moveTo(u.rx, u.ry); ctx.lineTo(u.order.target.rx ?? u.order.target.x, u.order.target.ry ?? u.order.target.y); ctx.stroke(); }
      } else if (u.side === this.player && z > 0.5) {
        this.drawOBB(ctx, u.rx, u.ry, u.ra, u.w + 6, u.d + 6, rgba(this.colors[u.side], 0.35), 1 / z, true);
      }
    }
    // dust under units
    for (const p of this.parts) if (p.k === 'dust' && p.age >= 0) { const k = p.age / p.life; ctx.fillStyle = `rgba(190,165,115,${0.22 * (1 - k)})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.6 + k * 1.4), 0, TAU); ctx.fill(); }
    this.drawDying(ctx);
    const list = S.units.filter(u => u.state !== 'gone').sort((a, b) => a.ry - b.ry);
    const lod = z < 0.6 ? 0 : z < 1.2 ? 1 : 2;
    const vx0 = this.cam.x - this.W / 2 / z - 60, vx1 = this.cam.x + this.W / 2 / z + 60, vy0 = this.cam.y - this.H / 2 / z - 60, vy1 = this.cam.y + this.H / 2 / z + 60;
    for (const u of list) { const r = Math.max(u.w, u.d) / 2 + 30; if (u.rx + r < vx0 || u.rx - r > vx1 || u.ry + r < vy0 || u.ry - r > vy1) continue; this.drawUnit(ctx, u, lod); }
    // projectiles
    const now = this.rt;
    for (const p of S.projectiles) {
      if (now < p.t0 || now > p.t1) continue;
      const k = (now - p.t0) / (p.t1 - p.t0);
      const x = p.x0 + (p.x1 - p.x0) * k, y = p.y0 + (p.y1 - p.y0) * k - Math.sin(k * Math.PI) * p.h;
      const k2 = Math.max(0, k - 0.06); const x2 = p.x0 + (p.x1 - p.x0) * k2, y2 = p.y0 + (p.y1 - p.y0) * k2 - Math.sin(k2 * Math.PI) * p.h;
      if (p.kind === 'arrow') { ctx.strokeStyle = 'rgba(40,30,20,0.9)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x, y); ctx.stroke(); ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(p.x0 + (p.x1 - p.x0) * k - 0.8, p.y0 + (p.y1 - p.y0) * k - 0.8, 1.6, 1.6); }
      else if (p.kind === 'bullet') { ctx.strokeStyle = 'rgba(255,240,180,0.9)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x, y); ctx.stroke(); }
      else if (p.kind === 'rocket') { ctx.strokeStyle = 'rgba(255,150,40,0.95)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x, y); ctx.stroke(); ctx.fillStyle = 'rgba(255,230,120,0.9)'; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, TAU); ctx.fill(); if (Math.random() < 0.3 && this.parts.length < 600) this.parts.push({ k: 'smoke', x, y, vx: 0, vy: -4, life: 1.2, age: 0, r: 3 }); }
      else { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(p.x0 + (p.x1 - p.x0) * k, p.y0 + (p.y1 - p.y0) * k, 2.5, 0, TAU); ctx.fill(); ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(x, y - 4 * Math.sin(k * Math.PI), 2.6, 0, TAU); ctx.fill(); }
    }
    // effects from the simulation
    for (const e of S.effects) {
      const age = now - e.t; if (age < 0) continue;
      if (e.kind === 'smoke') { const a = Math.max(0, 0.42 - age * 0.085); ctx.fillStyle = `rgba(228,226,218,${a})`; const n = 6; for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(e.x + (i - n / 2) * (e.w || 30) / n + Math.sin(age + i) * 3, e.y - age * 5, e.r * (0.5 + age * 0.35), 0, TAU); ctx.fill(); } }
      else if (e.kind === 'dust') { const a = Math.max(0, 0.38 - age * 0.3); ctx.fillStyle = `rgba(180,150,100,${a})`; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (1 + age), 0, TAU); ctx.fill(); }
      else if (e.kind === 'blast') { const a = Math.max(0, 0.9 - age * 1.4); ctx.fillStyle = `rgba(255,180,70,${a})`; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (0.4 + age * 1.6), 0, TAU); ctx.fill(); ctx.fillStyle = `rgba(70,60,50,${a * 0.6})`; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (0.8 + age * 2), 0, TAU); ctx.fill(); }
    }
    for (const p of this.parts) {
      if (p.age < 0 || p.k === 'dust') continue;
      const k = p.age / p.life;
      if (p.k === 'spark') { ctx.strokeStyle = `rgba(255,230,150,${1 - k})`; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke(); }
      else if (p.k === 'flash') { ctx.fillStyle = `rgba(255,${200 - k * 80},90,${1 - k})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - k * 0.5), 0, TAU); ctx.fill(); }
      else if (p.k === 'dirt') { ctx.fillStyle = `rgba(80,60,40,${1 - k})`; ctx.fillRect(p.x, p.y - Math.sin(k * Math.PI) * 8, p.r, p.r); }
      else if (p.k === 'smoke') { ctx.fillStyle = `rgba(210,210,205,${0.35 * (1 - k)})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + k * 2), 0, TAU); ctx.fill(); }
      else if (p.k === 'blood') { ctx.fillStyle = `rgba(120,20,15,${0.8 * (1 - k)})`; ctx.fillRect(p.x, p.y - Math.sin(k * Math.PI) * 3, 1.1, 1.1); }
    }
    if (this.marks) {
      const tn = performance.now(); this.marks = this.marks.filter(m => tn - m.t < 650);
      for (const m of this.marks) { const k = (tn - m.t) / 650; ctx.strokeStyle = m.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 2 / z; for (const r of [0, 0.35]) { const kk = clamp(k - r, 0, 1); ctx.beginPath(); ctx.arc(m.x, m.y, (8 + kk * 26) / z, 0, TAU); ctx.stroke(); } ctx.globalAlpha = 1; }
    }
    const d = this.mouse.down;
    if (d && d.box) { ctx.strokeStyle = 'rgba(255,232,140,0.9)'; ctx.lineWidth = 1.2 / z; ctx.fillStyle = 'rgba(255,232,140,0.08)'; ctx.fillRect(d.wx, d.wy, this.mouse.wx - d.wx, this.mouse.wy - d.wy); ctx.strokeRect(d.wx, d.wy, this.mouse.wx - d.wx, this.mouse.wy - d.wy); }
    if (d && d.line) {
      ctx.strokeStyle = 'rgba(255,232,140,0.9)'; ctx.lineWidth = 3 / z; ctx.beginPath(); ctx.moveTo(d.wx, d.wy); ctx.lineTo(this.mouse.wx, this.mouse.wy); ctx.stroke();
      const L = Math.hypot(this.mouse.wx - d.wx, this.mouse.wy - d.wy) || 1; const fx = -(this.mouse.wy - d.wy) / L, fy = (this.mouse.wx - d.wx) / L;
      const mx = (d.wx + this.mouse.wx) / 2, my = (d.wy + this.mouse.wy) / 2;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - fx * 40, my - fy * 40); ctx.stroke();
    }
    // screen space
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.T.rain) {
      ctx.strokeStyle = 'rgba(200,212,235,0.26)'; ctx.lineWidth = 1;
      const tt = performance.now() / 1000; ctx.beginPath();
      for (let i = 0; i < 170; i++) { const x = ((i * 137.5 + tt * 300) % (this.W + 100)) - 50, y = ((i * 71.3 + tt * 900 + i * i) % (this.H + 60)) - 30; ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 16); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(40,52,72,0.14)'; ctx.fillRect(0, 0, this.W, this.H);
    }
    if (this.T.fog) {
      const tt = performance.now() / 9000;
      const g = ctx.createLinearGradient(0, 0, this.W, this.H);
      g.addColorStop(0, 'rgba(232,232,226,0.30)'); g.addColorStop(0.5 + Math.sin(tt) * 0.2, 'rgba(232,232,226,0.16)'); g.addColorStop(1, 'rgba(232,232,226,0.28)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, this.W, this.H);
    }
    // vignette
    if (!this.vig || this.vig.w !== this.W || this.vig.h !== this.H) {
      const g = ctx.createRadialGradient(this.W / 2, this.H / 2, Math.min(this.W, this.H) * 0.45, this.W / 2, this.H / 2, Math.max(this.W, this.H) * 0.75);
      g.addColorStop(0, 'rgba(10,12,20,0)'); g.addColorStop(1, 'rgba(10,12,20,0.45)'); this.vig = { g, w: this.W, h: this.H };
    }
    ctx.fillStyle = this.vig.g; ctx.fillRect(0, 0, this.W, this.H);
    for (const u of list) this.drawBanner(ctx, u);
  }
  drawOBB(ctx, x, y, a, w, d, color, lw, corners = false) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2);
    ctx.strokeStyle = color; ctx.lineWidth = lw;
    if (!corners) ctx.strokeRect(-w / 2, -d / 2, w, d);
    else {
      const cw = Math.min(w / 3, 14), cd = Math.min(d / 3, 10);
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const px = sx * w / 2, py = sy * d / 2; ctx.moveTo(px - sx * cw, py); ctx.lineTo(px, py); ctx.lineTo(px, py - sy * cd); }
      ctx.stroke();
    }
    ctx.restore();
  }
  stampCorpses() {
    const cs = this.sim.corpses;
    for (let i = this.lastCorpse; i < cs.length; i++) {
      const c = cs[i];
      this.dying.push({ ...c, born: this.rt });
      if (this.parts.length < 600) for (let k = 0; k < 3; k++) this.parts.push({ k: 'blood', x: c.x, y: c.y, vx: (Math.random() - 0.5) * 30 + (c.vx || 0) * 0.3, vy: (Math.random() - 0.5) * 30 + (c.vy || 0) * 0.3, life: 0.4, age: 0 });
    }
    this.lastCorpse = cs.length;
    const cc = this.cctx;
    this.dying = this.dying.filter(c => {
      if (this.rt - c.born < 0.55) return true;
      const a = c.a ?? Math.random() * TAU, col = this.colors[c.side];
      cc.save(); cc.translate(c.x + Math.cos(a + Math.PI) * 2, c.y + Math.sin(a + Math.PI) * 2); cc.rotate(a);
      cc.fillStyle = 'rgba(95,22,14,0.32)'; cc.beginPath(); cc.ellipse(-1, 0.5, 4, 3, 0, 0, TAU); cc.fill();
      if (c.mount === 'horse') { cc.fillStyle = 'rgba(78,52,30,0.9)'; cc.beginPath(); cc.ellipse(0, 3, 5.5, 2.6, 0.3, 0, TAU); cc.fill(); }
      else if (c.mount === 'ele') { cc.fillStyle = 'rgba(105,102,98,0.95)'; cc.beginPath(); cc.ellipse(0, 0, 12, 7, 0.2, 0, TAU); cc.fill(); }
      cc.fillStyle = shade(col, -0.25); cc.beginPath(); cc.ellipse(-1.8, 0, 2.6, 1.5, 0, 0, TAU); cc.fill();
      cc.fillStyle = SKIN; cc.beginPath(); cc.arc(-4.4, 0, 0.9, 0, TAU); cc.fill();
      cc.restore();
      return false;
    });
  }
  drawDying(ctx) {
    for (const c of this.dying) {
      const k = clamp((this.rt - c.born) / 0.55, 0, 1), e = 1 - (1 - k) * (1 - k);
      const a = c.a ?? 0, col = this.colors[c.side];
      const x = c.x + (c.vx || 0) * 0.08 * e - Math.cos(a) * 2 * e, y = c.y + (c.vy || 0) * 0.08 * e - Math.sin(a) * 2 * e;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.globalAlpha = 1 - k * 0.3;
      if (c.mount === 'ele') { ctx.fillStyle = '#8a8884'; ctx.beginPath(); ctx.ellipse(0, 0, 12, 7.5 - e * 1.5, e * 0.2, 0, TAU); ctx.fill(); }
      else {
        if (c.mount === 'horse') { ctx.fillStyle = '#6b4a2e'; ctx.beginPath(); ctx.ellipse(0, e * 3, 5, 2.3 + e * 0.3, e * 0.3, 0, TAU); ctx.fill(); }
        ctx.fillStyle = shade(col, -0.4); ctx.beginPath(); ctx.ellipse(-e * 1.8, 0, 1.6 + e, 2.4 - e * 0.9, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(-e * 1.8, 0, 1.1 + e * 0.8, 1.7 - e * 0.5, 0, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  drawUnit(ctx, u, lod) {
    const col = this.colors[u.side];
    const dark = shade(col, -0.5), light = shade(col, 0.3);
    const sold = u.soldiers.filter(s => s.alive);
    if (!sold.length) return;
    const al = this.al;
    const P = sold.map(s => [s.px + (s.x - s.px) * al, s.py + (s.y - s.py) * al, s.h, Math.hypot(s.vx, s.vy), s]);
    ctx.globalAlpha = u.state === 'ready' ? 1 : 0.8;
    if (lod === 0 && u.mount !== 'ele' && u.mount !== 'gun') { // far away: simple blocks are enough
      const r = u.mount === 'horse' ? 3.2 : 2.4;
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); for (const [x, y] of P) ctx.rect(x - r + 1.2, y - r + 1.2, r * 2, r * 2); ctx.fill();
      ctx.fillStyle = dark; ctx.beginPath(); for (const [x, y] of P) ctx.rect(x - r, y - r, r * 2, r * 2); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); for (const [x, y] of P) ctx.rect(x - r + 0.7, y - r + 0.7, r * 2 - 1.4, r * 2 - 1.4); ctx.fill();
      ctx.globalAlpha = 1; return;
    }
    if (u.mount === 'foot') {
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath();
      for (const [x, y] of P) { ctx.moveTo(x + 3.4, y + 1.4); ctx.arc(x + 1.1, y + 1.4, 2.3, 0, TAU); } ctx.fill();
      if (lod >= 1) { // stepping feet
        ctx.fillStyle = 'rgba(45,35,25,0.85)'; ctx.beginPath();
        for (const [x, y, h, sp, s] of P) {
          if (sp < 6) continue;
          const st = Math.sin(s.wp) * 1.4, c = Math.cos(h), sn = Math.sin(h);
          const lx = -sn * 0.9, ly = c * 0.9;
          ctx.moveTo(x + lx + c * st + 0.55, y + ly + sn * st); ctx.arc(x + lx + c * st, y + ly + sn * st, 0.55, 0, TAU);
          ctx.moveTo(x - lx - c * st + 0.55, y - ly - sn * st); ctx.arc(x - lx - c * st, y - ly - sn * st, 0.55, 0, TAU);
        }
        ctx.fill();
      }
      ctx.fillStyle = dark; ctx.beginPath(); for (const [x, y, h] of P) { ctx.moveTo(x + 2.7, y); ctx.ellipse(x, y, 1.9, 2.7, h, 0, TAU); } ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); for (const [x, y, h] of P) { ctx.moveTo(x + 2.1, y); ctx.ellipse(x, y, 1.35, 2.1, h, 0, TAU); } ctx.fill();
      if (lod >= 1 && WEAPON[u.cls]) {
        const len = u.cls === 'spear' ? 7.5 : u.cls === 'gun' ? 5 : u.cls === 'sword' ? 3.6 : 3;
        ctx.strokeStyle = WEAPON[u.cls]; ctx.lineWidth = u.cls === 'spear' ? 0.7 : 0.9; ctx.lineCap = 'round'; ctx.beginPath();
        for (const [x, y, h, , s] of P) {
          const sw = u.cls === 'sword' ? Math.sin(s.ph * 2) * s.lunge * 1.2 : 0;
          const ha = h + sw, c = Math.cos(ha), sn = Math.sin(ha);
          const bx = x - Math.sin(h) * 1.5, by = y + Math.cos(h) * 1.5;
          const ext = s.lunge * (u.cls === 'spear' ? 2.4 : 1);
          ctx.moveTo(bx - c * (1 - ext), by - sn * (1 - ext)); ctx.lineTo(bx + c * (len + ext), by + sn * (len + ext));
        }
        ctx.stroke();
        if (u.cls === 'spear' && lod >= 2) {
          ctx.fillStyle = '#d8d4c8'; ctx.beginPath();
          for (const [x, y, h, , s] of P) { const c = Math.cos(h), sn = Math.sin(h), ext = s.lunge * 2.4; const tx = x - sn * 1.5 + c * (len + ext), ty = y + c * 1.5 + sn * (len + ext); ctx.moveTo(tx + c * 1.4, ty + sn * 1.4); ctx.lineTo(tx - sn * 0.5, ty + c * 0.5); ctx.lineTo(tx + sn * 0.5, ty - c * 0.5); }
          ctx.fill();
        }
      }
      if (u.def.shield) { ctx.fillStyle = light; ctx.strokeStyle = dark; ctx.lineWidth = 0.4; ctx.beginPath(); for (const [x, y, h] of P) { const bx = x + Math.cos(h) * 1.4 + Math.sin(h) * 1.6, by = y + Math.sin(h) * 1.4 - Math.cos(h) * 1.6; ctx.moveTo(bx + 1.3, by); ctx.arc(bx, by, 1.3, 0, TAU); } ctx.fill(); if (lod >= 2) ctx.stroke(); }
      ctx.fillStyle = SKIN; ctx.beginPath(); for (const [x, y, h] of P) { const hx = x + Math.cos(h) * 0.5, hy = y + Math.sin(h) * 0.5; ctx.moveTo(hx + 0.95, hy); ctx.arc(hx, hy, 0.95, 0, TAU); } ctx.fill();
      if (lod >= 2) { ctx.fillStyle = shade(col, -0.2); ctx.beginPath(); for (const [x, y, h] of P) { const hx = x + Math.cos(h) * 0.3, hy = y + Math.sin(h) * 0.3; ctx.moveTo(hx + 0.7, hy); ctx.arc(hx, hy, 0.7, 0, TAU); } ctx.fill(); }
    } else if (u.mount === 'horse') {
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); for (const [x, y, h] of P) { ctx.moveTo(x + 7, y + 2.2); ctx.ellipse(x + 2, y + 2.2, 5.4, 2.6, h, 0, TAU); } ctx.fill();
      if (lod >= 1) { // legs
        ctx.strokeStyle = '#3e2a18'; ctx.lineWidth = 0.8; ctx.beginPath();
        for (const [x, y, h, sp, s] of P) {
          const c = Math.cos(h), sn = Math.sin(h), g = sp > 8 ? Math.sin(s.wp * 1.6) : 0;
          for (const [f, side, ph] of [[3, 1, 0], [3, -1, 0.5], [-3, 1, 0.25], [-3, -1, 0.75]]) {
            const sw = sp > 8 ? Math.sin(s.wp * 1.6 + ph * TAU) * 2 : 0; void g;
            const ax = x + c * f - sn * side * 1.6, ay = y + sn * f + c * side * 1.6;
            ctx.moveTo(ax, ay); ctx.lineTo(ax + c * sw - sn * side * 1.4, ay + sn * sw + c * side * 1.4);
          }
        }
        ctx.stroke();
      }
      ctx.fillStyle = '#6b4a2e'; ctx.beginPath(); for (const [x, y, h] of P) { ctx.moveTo(x + 5, y); ctx.ellipse(x, y, 5, 2.3, h, 0, TAU); } ctx.fill();
      ctx.fillStyle = '#4a3220'; ctx.beginPath(); for (const [x, y, h, sp, s] of P) { const bob = sp > 8 ? Math.sin(s.wp * 1.6) * 0.5 : 0; const hx = x + Math.cos(h) * (5.3 + bob), hy = y + Math.sin(h) * (5.3 + bob); ctx.moveTo(hx + 1.5, hy); ctx.ellipse(hx, hy, 1.9, 1.2, h, 0, TAU); } ctx.fill();
      ctx.fillStyle = dark; ctx.beginPath(); for (const [x, y] of P) { ctx.moveTo(x + 2.4, y); ctx.arc(x, y, 2.4, 0, TAU); } ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); for (const [x, y] of P) { ctx.moveTo(x + 1.7, y); ctx.arc(x, y, 1.7, 0, TAU); } ctx.fill();
      ctx.fillStyle = SKIN; ctx.beginPath(); for (const [x, y, h] of P) { const hx = x + Math.cos(h) * 0.4, hy = y + Math.sin(h) * 0.4; ctx.moveTo(hx + 0.9, hy); ctx.arc(hx, hy, 0.9, 0, TAU); } ctx.fill();
      if (lod >= 1 && (u.cls === 'cav' || u.cls === 'hcav' || u.cls === 'gen')) { ctx.strokeStyle = '#d0c4a8'; ctx.lineWidth = 0.7; ctx.beginPath(); for (const [x, y, h, , s] of P) { const c = Math.cos(h), sn = Math.sin(h), e = s.lunge * 2; ctx.moveTo(x - sn * 1.6, y + c * 1.6); ctx.lineTo(x - sn * 1.6 + c * (9 + e), y + c * 1.6 + sn * (9 + e)); } ctx.stroke(); }
      if (lod >= 1 && u.cls === 'harcher') { ctx.strokeStyle = '#5a3e1c'; ctx.lineWidth = 0.6; ctx.beginPath(); for (const [x, y, h] of P) { const c = Math.cos(h), sn = Math.sin(h); ctx.moveTo(x + sn * 2.4 + c * 0.5, y - c * 2.4 + sn * 0.5); ctx.arc(x + sn * 2.4, y - c * 2.4, 1.8, h - 1.2, h + 1.2); } ctx.stroke(); }
    } else if (u.mount === 'ele') {
      const t = performance.now() / 1000;
      for (const [x, y, h, sp, s] of P) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(h);
        const walk = sp > 5 ? Math.sin(s.wp * 0.8) : 0, ear = Math.sin(t * 2 + s.ph) * 0.25;
        ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(3, 3, 12.5, 8, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#6f6d69'; for (const [lx, ly] of [[6, 5.5], [6, -5.5], [-6, 5.5], [-6, -5.5]]) { ctx.beginPath(); ctx.ellipse(lx + walk * (lx * ly > 0 ? 1.5 : -1.5), ly, 2.2, 1.8, 0, 0, TAU); ctx.fill(); }
        ctx.fillStyle = '#8c8a86'; ctx.beginPath(); ctx.ellipse(0, 0, 12, 7.5, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#7a7874'; ctx.beginPath(); ctx.ellipse(10, 0, 5, 4.5, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(7, -5.5, 3.5, 2.5, 0.4 - ear, 0, TAU); ctx.ellipse(7, 5.5, 3.5, 2.5, -0.4 + ear, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#6f6d69'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(14, 0); ctx.quadraticCurveTo(18, Math.sin(t * 1.5 + s.ph) * 3, 20 + s.lunge * 3, Math.sin(t * 1.1 + s.ph) * 4); ctx.stroke();
        ctx.strokeStyle = '#f4efe2'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(13, -2); ctx.lineTo(17, -3.5); ctx.moveTo(13, 2); ctx.lineTo(17, 3.5); ctx.stroke();
        ctx.fillStyle = dark; ctx.fillRect(-5, -4, 8, 8); ctx.fillStyle = col; ctx.fillRect(-4, -3, 6, 6);
        ctx.fillStyle = SKIN; ctx.beginPath(); ctx.arc(-1, 0, 1.2, 0, TAU); ctx.fill();
        if (u.panicT > 0) { ctx.strokeStyle = '#ff5030'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.stroke(); }
        ctx.restore();
      }
    } else {
      const guns = u.guns || 1;
      const ox = u.rx - u.x, oy = u.ry - u.y;
      for (let g = 0; g < guns; g++) {
        const [x, y] = this.sim.slot(u, g);
        ctx.save(); ctx.translate(x + ox, y + oy); ctx.rotate(u.ra);
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-6, -3, 16, 8);
        if (u.cls === 'rocket') { ctx.fillStyle = '#6b4a2e'; ctx.fillRect(-7, -5, 12, 10); ctx.fillStyle = '#3a2a1a'; for (let i = -4; i <= 4; i += 2) ctx.fillRect(-6, i - 0.5, 12, 1); }
        else { ctx.fillStyle = '#4a3a26'; ctx.beginPath(); ctx.arc(-3, -5, 2.6, 0, TAU); ctx.arc(-3, 5, 2.6, 0, TAU); ctx.fill(); ctx.fillStyle = '#5a4a32'; ctx.fillRect(-7, -4, 8, 8); ctx.fillStyle = '#a07a3a'; ctx.fillRect(-4, -2, 15, 4); ctx.fillStyle = '#7a5a28'; ctx.fillRect(9, -2.5, 2.5, 5); }
        ctx.restore();
      }
      ctx.fillStyle = dark; ctx.beginPath(); for (const [x, y, h] of P) { ctx.moveTo(x + 2.4, y); ctx.ellipse(x, y, 1.7, 2.4, h, 0, TAU); } ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); for (const [x, y, h] of P) { ctx.moveTo(x + 1.8, y); ctx.ellipse(x, y, 1.2, 1.8, h, 0, TAU); } ctx.fill();
      ctx.fillStyle = SKIN; ctx.beginPath(); for (const [x, y] of P) { ctx.moveTo(x + 0.9, y); ctx.arc(x, y, 0.9, 0, TAU); } ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  bannerPos(u) {
    const x = u.rx ?? u.x, y = u.ry ?? u.y, a = u.ra ?? u.a;
    return this.toScreen(x - Math.cos(a) * (u.d / 2 + 4), y - Math.sin(a) * (u.d / 2 + 4));
  }
  drawBanner(ctx, u) {
    let [sx, sy] = this.bannerPos(u);
    if (sx < -40 || sy < -40 || sx > this.W + 40 || sy > this.H + 40) return;
    const col = this.colors[u.side]; const mine = u.side === this.player;
    const h = 32, fw = 24, fh = 19;
    const t = performance.now() / 1000 + u.id * 0.7;
    const wind = 1 + Math.min(1, (u.speedNow || 0) / 40);
    // pole
    ctx.strokeStyle = '#1a140c'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - h - 3); ctx.stroke();
    ctx.fillStyle = '#e8c868'; ctx.beginPath(); ctx.arc(sx, sy - h - 4, 1.8, 0, TAU); ctx.fill();
    const x0 = sx, y0 = sy - h;
    // waving cloth: hangs from the pole toward the right
    const wave = k => Math.sin(t * 4 * wind - k * 3.2) * 1.6 * k * wind;
    ctx.beginPath();
    const N = 6;
    ctx.moveTo(x0, y0);
    for (let i = 1; i <= N; i++) { const k = i / N; ctx.lineTo(x0 + fw * k, y0 + wave(k)); }
    for (let i = N; i >= 0; i--) { const k = i / N; ctx.lineTo(x0 + fw * k, y0 + fh + wave(k) + (i === N ? -3 : 0)); }
    ctx.closePath();
    ctx.fillStyle = u.selected ? '#ffe9a0' : mine ? '#14161f' : '#2a0d0b'; ctx.lineWidth = 4; ctx.strokeStyle = ctx.fillStyle; ctx.stroke();
    ctx.fillStyle = col; ctx.fill();
    // fold shading
    const gr = ctx.createLinearGradient(x0, 0, x0 + fw, 0); gr.addColorStop(0, 'rgba(0,0,0,0.12)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = gr; ctx.fill();
    drawIcon(ctx, u.isGen ? 'gen' : u.cls, x0 + fw / 2, y0 + fh / 2 + wave(0.5), 14, '#fff7e0');
    // strength and morale under the flag
    const menF = u.men / Math.max(1, u.startMen), st = u.state;
    const mf = st !== 'ready' ? 0 : clamp(u.morale / 60, 0, 1);
    const by = y0 + fh + 4;
    ctx.fillStyle = 'rgba(10,12,20,0.85)'; ctx.fillRect(x0 - 1, by - 1, fw + 2, 7);
    ctx.fillStyle = '#ece4cf'; ctx.fillRect(x0, by, fw * menF, 2.4);
    ctx.fillStyle = st !== 'ready' ? '#e0402c' : mf > 0.5 ? '#79c86a' : mf > 0.25 ? '#e8c04a' : '#e0702a';
    ctx.fillRect(x0, by + 3, fw * (st !== 'ready' ? 1 : Math.max(0.08, mf)), 2.4);
    if (st === 'routing' || st === 'shattered') { ctx.fillStyle = '#ff5a3c'; ctx.font = '700 13px "Alegreya Sans", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', x0 + fw / 2, y0 - 6); }
    if (u.run && st === 'ready' && mine) { ctx.fillStyle = '#ffe9a0'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('»', x0 + fw + 3, y0 + 9); }
    if (u.engaged.length && st === 'ready') { ctx.strokeStyle = 'rgba(255,170,80,0.9)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(sx - 5, sy - h + 2); ctx.lineTo(sx - 9, sy - h + 6); ctx.moveTo(sx - 9, sy - h + 2); ctx.lineTo(sx - 5, sy - h + 6); ctx.stroke(); }
  }

  updateHud() {
    const S = this.sim;
    const m = Math.floor(S.time / 60), s = Math.floor(S.time % 60);
    this.timeEl.textContent = `${m}:${String(s).padStart(2, '0')}`;
    const me = S.stats(this.player), en = S.stats(1 - this.player);
    this.numMe.textContent = fmt(me.men); this.numEn.textContent = fmt(en.men);
    const pw = side => S.units.filter(u => u.side === side && u.state === 'ready').reduce((t, u) => t + u.men * (0.5 + clamp(u.morale / 60, 0, 1) * 0.5), 0);
    const a = pw(this.player), b = pw(1 - this.player);
    this.balEl.style.setProperty('--p', (a + b ? a / (a + b) * 100 : 50).toFixed(1) + '%');
    for (const [u, card] of this.cardEls) {
      card.classList.toggle('sel', u.selected);
      card.classList.toggle('rout', u.state === 'routing' || u.state === 'shattered');
      card.classList.toggle('dead', u.state === 'gone');
      card.classList.toggle('fight', u.engaged.length > 0 && u.state === 'ready');
      card.querySelector('.men').textContent = u.mount === 'ele' ? T("{0} gajah", u.men) : u.men;
      const mf = u.state === 'ready' ? clamp(u.morale / 60, 0.05, 1) : 0;
      const bar = card.querySelector('.mor i'); bar.style.width = (mf * 100) + '%'; bar.style.background = mf > 0.5 ? '#79c86a' : mf > 0.25 ? '#e8c04a' : '#e0702a';
      card.title = `${u.name}: ${MORALE_STATE(u)}${u.def.range ? T(", amunisi {0}", u.ammo) : ''}`;
    }
    const recent = S.messages.slice(-5);
    this.msgs.innerHTML = recent.map(m => T("<div class=\"{0}\" style=\"opacity:{1}\">{2}</div>", m.side === this.player ? 'mine' : m.side === null ? '' : 'enemy', clamp(1 - (S.time - m.t) / 30, 0.2, 1), m.text)).join('');
    this.drawMinimap();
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
    const hw = this.W / 2 / this.cam.z, hh = this.H / 2 / this.cam.z;
    g.strokeStyle = 'rgba(255,240,200,0.9)'; g.lineWidth = 1.2;
    g.strokeRect((this.cam.x - hw) * sx, (this.cam.y - hh) * sy, hw * 2 * sx, hh * 2 * sy);
  }
  showEnd() {
    const S = this.sim; const won = S.winner === this.player;
    const me = S.stats(this.player), en = S.stats(1 - this.player);
    const res = S.result();
    this.opts.onEnd(res, { won, me, en, retreated: S.retreated === this.player });
  }
}
function angd(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
const TR_NAMES = { sawah: T("Sawah"), dataran: T("Dataran"), rawa: T("Rawa"), bukit: T("Perbukitan"), hutan: T("Hutan"), gurun: T("Gurun"), stepa: T("Stepa"), gunung: T("Pegunungan") };
