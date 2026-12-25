// Layar pertempuran laut: papan kapal, perintah, suara, dan kamera. Gambarnya dikerjakan "adegan": SeaScene di sea-scene.js (2.5D) atau
// Sea3D di battle3d/sea3d.js. Berkas ini hanya memberi perintah kepada NavalSim; aturannya ada di battle/naval.js.
import { T, L } from '../i18n/index.js';
import { DT, NavalSim, turnBy, windPush } from './naval.js';
import { GUNS, SEA, STANCES } from '../data/naval.js';
import { CLASS_NAMES } from '../data/units.js';
import { iconSVG, uiIcon } from '../ui/icons.js';
import { audio } from '../audio.js';
import { clamp, el, fmt } from '../core/util.js';
import { SeaScene } from './sea-scene.js';

const put = (e, k, v) => { const was = e.shown ||= {}; if (was[k] === v) return; was[k] = v; if (k in e) e[k] = v; else e.style.setProperty(k, v); };
const TINT = p => p > 0.5 ? '#79c86a' : p > 0.25 ? '#e8c04a' : '#e0702a', row = (n, v, c = '') => `<div class="tip-row"><span>${n}</span><b class="${c}">${v}</b></div>`, bar = p => `<div class="tip-bar"><i style="width:${Math.round(clamp(p, 0, 1) * 100)}%;background:${TINT(p)}"></i></div>`;
const STATE = s => s.state === 'sunk' ? T('Karam') : s.state === 'taken' ? T('Direbut') : s.state === 'gone' ? T('Lolos') : s.state === 'flee' ? T('Kabur') : s.nerve < 25 ? T('Goyah') : T('Siap tempur');

export class NavalView {
  // `kit`: hasil loadSea3D() untuk tampilan 3D.
  constructor(root, setup, opts, kit = null) {
    Object.assign(this, { root, opts, kit, speed: 1, paused: false, acc: 0, al: 1, shake: 0, alive: true, marks: [] });
    this.sim = kit?.sim || new NavalSim(setup); this.colors = setup.sides.map(s => s.color); this.player = Math.max(0, setup.sides.findIndex(s => s.isPlayer));
    this.mouse = { x: 0, y: 0, wx: 0, wy: 0, down: null, inside: false }; this.keys = new Set(); this.lastT = performance.now();
    this.scene = kit?.Scene ? new kit.Scene(this) : new SeaScene(this); this.build(); this.focusFleet(true); audio.playMusic('battle', 3); audio.play('horn_signal', { vol: 0.6 }); requestAnimationFrame(t => this.frame(t));
  }
  mine() { return this.sim.ships.filter(s => s.side === this.player); }

  // ---------- papan ----------
  build() {
    const S = this.sim, me = this.player, en = 1 - me, sd = S.sides; this.wrap = el('div', { class: 'battle-screen sea' }); this.pad = el('div', { class: 'battle-canvas' });
    this.hudTop = el('div', { class: 'bhud-top' },
      el('div', { class: 'bt-side me', style: { '--c': this.colors[me] } }, el('i', { class: 'sw' }), el('b', {}, sd[me].name), this.numMe = el('span', { class: 'num' })),
      el('div', { class: 'bt-mid' }, el('div', { class: 'bt-title' }, this.opts.title || T('Pertempuran laut')), this.balEl = el('div', { class: 'bt-balance', style: { '--a': this.colors[me], '--b': this.colors[en] } }, el('i')), el('div', { class: 'bt-sub' }, `${S.season === 'timur' ? T('Musim Timur') : T('Musim Barat')}, ${S.rain ? T('hujan') : T('cerah')}`)),
      el('div', { class: 'bt-side en', style: { '--c': this.colors[en] } }, this.numEn = el('span', { class: 'num' }), el('b', {}, sd[en].name), el('i', { class: 'sw' })));
    this.timeBar = el('div', { class: 'bhud-time' }, this.timeEl = el('span', { class: 'clock' }, '0:00'),
      ...(this.speedBtns = [['pause', T('Jeda (Spasi)')], ['play', T('Normal (1)')], ['ff', T('Cepat (2)')], ['fff', T('Sangat cepat (3)')]].map(([ic, t], i) => el('button', { class: 'ib', title: t, 'data-sfx': 'none', html: uiIcon(ic, 18), onclick: () => this.setSpeed(i) }))),
      el('button', { class: 'ib', title: T('Pengaturan suara'), html: uiIcon('gear', 18), onclick: () => this.opts.settings?.() }), el('button', { class: 'retreat', onclick: () => this.askRetreat() }, T('Mundur')));
    const ob = (ic, label, key, fn, tip = '') => el('button', { class: 'ob', title: `${label}${key ? ` (${key})` : ''}${tip ? '\n' + tip : ''}`, onclick: fn, html: `${uiIcon(ic, 20)}<span>${label}</span>${key ? `<kbd>${key}</kbd>` : ''}` });
    this.stanceBtns = Object.keys(STANCES).map(k => { const D = STANCES[k], b = ob(D.icon, L(D.name), D.key, () => this.cmdStance(k), L(D.desc)); b.dataset.k = k; return b; });
    this.orders = el('div', { class: 'bhud-orders' }, el('div', { class: 'sea-stances' }, ...this.stanceBtns),
      this.runBtn = ob('run', T('Dayung penuh'), 'R', () => this.cmdRun(), T('Hanya kapal dayung. Pendayung cepat lelah.')), this.flameBtn = ob('flame', T('Panah api'), 'F', () => this.cmdFlame(), T('Membakar geladak dan layar, tetapi menewaskan lebih sedikit orang. Lemah saat hujan.')),
      ob('halt', T('Berhenti'), 'H', () => this.cmdHalt()), ob('all', T('Pilih semua'), T('Ctrl+A'), () => this.selectAll()));
    this.cards = el('div', { class: 'bhud-cards' }); this.msgs = el('div', { class: 'bhud-msgs' }); this.tip = el('div', { class: 'bhud-tip hidden' });
    this.windEl = el('div', { class: 'sea-wind', title: T('Angin mendorong kapal layar dari belakang dan menahannya dari depan. Kapal dayung tidak terpengaruh.') }, this.needle = el('i', { html: '<svg viewBox="-20 -20 40 40" width="40" height="40"><circle r="18" fill="none" stroke="currentColor" stroke-opacity=".35"/><path d="M14 0 -8 -8 -3 0 -8 8Z" fill="currentColor"/></svg>' }), el('div', {}, el('b', {}, T('Angin')), this.windText = el('span')));
    this.deployBox = el('div', { class: 'deploy-box' }, el('h3', {}, T('Atur armada')), el('p', {}, T('Pilih kapal, lalu klik kanan di perairan kita untuk memindahkannya. Kapal layar yang mendapat angin dari belakang jauh lebih cepat.')), el('p', { class: 'dim' }, this.windAdvice()), el('button', { class: 'btn-primary', 'data-sfx': 'none', onclick: () => this.begin() }, T('Mulai pertempuran')));
    this.mini = el('canvas', { class: 'minimap', width: 220, height: 154, title: T('Klik untuk memindah kamera') }); this.help = el('div', { class: 'bhud-help hidden' }, el('div', { html: this.helpText() }));
    this.wrap.append(...this.scene.canvases, this.pad, this.hudTop, this.timeBar, this.windEl, this.cards, this.orders, this.msgs, this.tip, this.deployBox, this.mini, el('button', { class: 'ib help-btn', title: T('Kontrol'), html: uiIcon('help', 18), onclick: () => this.help.classList.toggle('hidden') }), this.help);
    this.root.append(this.wrap); this.resize(); const on = (o, k, f, q) => { o.addEventListener(k, f, q); this.off.push(() => o.removeEventListener(k, f, q)); }, c = this.pad; this.off = [];
    on(window, 'resize', () => this.resize()); on(c, 'contextmenu', e => e.preventDefault()); on(c, 'mousedown', e => this.onDown(e)); on(c, 'mouseleave', () => { this.mouse.inside = false; }); on(window, 'mousemove', e => this.onMove(e)); on(window, 'mouseup', e => this.onUp(e)); on(window, 'blur', () => { this.keys.clear(); this.mouse.inside = false; });
    on(c, 'wheel', e => { e.preventDefault(); this.scene.zoom(e.offsetX, e.offsetY, Math.pow(1.0015, -e.deltaY)); }, { passive: false }); on(window, 'keydown', e => this.onKey(e)); on(window, 'keyup', e => this.keys.delete(e.key.toLowerCase()));
    const go = e => { const r = this.mini.getBoundingClientRect(); this.scene.lookAt((e.clientX - r.left) / r.width * SEA.w, (e.clientY - r.top) / r.height * SEA.h); }; on(this.mini, 'mousedown', go); on(this.mini, 'mousemove', e => { if (e.buttons & 1) go(e); });
    this.buildCards(); this.setSpeed(1);
  }
  helpText() { return T('<b>Klik</b> pilih kapal · <b>tarik kotak</b> pilih banyak<br><b>Klik kanan</b> berlayar / serang · <b>2× klik kanan</b> dayung penuh<br><b>Tarik klik kanan</b> bentuk barisan<br><b>Z</b> tembak · <b>X</b> tubruk · <b>C</b> naik kapal<br><b>Roda</b> dekat atau jauh · <b>WASD</b> geser · <b>Q</b> / <b>E</b> putar kamera'); }
  windAdvice() {
    const fwd = this.player ? Math.PI / 2 : -Math.PI / 2, c = Math.cos(turnBy(fwd, this.sim.wind.a)); return c > 0.4 ? T('Angin berpihak kepada kita: ia mendorong kapal kita ke arah musuh.') : c < -0.4 ? T('Angin bertiup dari arah musuh. Biarkan mereka datang, atau andalkan kapal dayung.') : T('Angin datang dari samping. Kedua armada mendapat dorongan yang sama.');
  }
  destroy() { this.alive = false; audio.stopLoops(0.8); for (const f of this.off) f(); this.wrap.remove(); this.scene.dispose(); }
  resize() { this.dpr = Math.min(2, window.devicePixelRatio || 1); this.W = this.root.clientWidth || innerWidth; this.H = this.root.clientHeight || innerHeight; this.scene.resize(this.W, this.H, this.dpr); }
  focusFleet(now) { const m = this.mine(); if (m.length) this.scene.lookAt(m.reduce((t, s) => t + s.x, 0) / m.length, m.reduce((t, s) => t + s.y, 0) / m.length + (this.player ? 60 : -60), now); }
  buildCards() {
    this.cardEls = new Map(); const rank = s => s.isGen ? 0 : s.rig === 'layar' ? 1 : 2;
    for (const s of this.mine().sort((a, b) => rank(a) - rank(b))) {
      const card = el('div', { class: 'ucard ship' + (s.isGen ? ' gen' : '') }, el('div', { class: 'ic', html: uiIcon(s.rig === 'layar' ? 'sea' : 'oar', 24) }), el('span', { class: 'gear', html: iconSVG(s.isGen ? 'gen' : s.def.cls, 'currentColor', 14) }), el('div', { class: 'nm' }, L(s.ship.name)), el('div', { class: 'men' }), el('div', { class: 'mor' }, el('i')), el('div', { class: 'mor' }, el('i')));
      card.addEventListener('click', e => { if (!(e.shiftKey || e.ctrlKey)) this.sim.ships.forEach(x => { x.selected = false; }); if (s.state === 'ready') { s.selected = !s.selected || !(e.shiftKey || e.ctrlKey); if (s.selected) audio.play('select'); } }); card.addEventListener('dblclick', () => this.scene.lookAt(s.x, s.y));
      this.cards.append(card); this.cardEls.set(s, card);
    }
  }

  // ---------- perintah ----------
  setSpeed(i) { this.paused = i === 0; if (i > 0) this.speed = i; this.speedBtns.forEach((b, k) => b.classList.toggle('on', k === (this.paused ? 0 : this.speed))); }
  begin() { this.sim.begin(); this.deployBox.remove(); audio.play('drums_start'); audio.play('war_horn', { at: 1.4, vol: 0.7 }); audio.say(T('Pertempuran dimulai!'), { interrupt: true }); }
  selected() { return this.sim.ships.filter(s => s.selected && s.side === this.player && s.state === 'ready'); }
  selectAll() { for (const s of this.mine()) s.selected = s.state === 'ready'; audio.play('select'); }
  cmdStance(k) { const l = this.selected(); for (const s of l) this.sim.setStance(s, k); if (l.length) audio.ack('halt'); }
  cmdRun() { const l = this.selected().filter(s => s.rig === 'dayung'), v = !l.every(s => s.run); for (const s of l) s.run = v; if (l.length && v) audio.ack('run'); }
  cmdFlame() { const l = this.selected().filter(s => s.ranged && !s.def.fire), v = !l.every(s => s.flame); for (const s of l) s.flame = v; }
  cmdHalt() { const l = this.selected(); for (const s of l) this.sim.orderHalt(s); if (l.length) audio.ack('halt'); }
  askRetreat() { if (!this.sim.over) this.opts.confirm(T('Mundur dari pertempuran?'), T('Armada yang mundur dianggap kalah. Kapal yang masih mengapung sebagian besar selamat.'), () => { if (this.sim.phase === 'deploy') this.begin(); this.sim.retreat(this.player); }); }
  shipAt(x, y, side = null) {
    let best = null, near = 14 / Math.max(0.5, this.scene.scale()) + 4; for (const s of this.sim.ships) { if (!this.sim.alive(s) || side !== null && s.side !== side) continue; const c = Math.cos(s.a), n = Math.sin(s.a), dx = x - s.x, dy = y - s.y, k = clamp(dx * c + dy * n, -s.half, s.half), d = Math.hypot(dx - c * k, dy - n * k) - s.rad; if (d < near) { near = d; best = s; } }
    return best || this.scene.shipOn?.(this.mouse.x, this.mouse.y, side) || null;
  }
  onDown(e) { const [wx, wy] = this.scene.toWorld(e.offsetX, e.offsetY); this.mouse.down = { b: e.button, sx: e.offsetX, sy: e.offsetY, wx, wy, shift: e.shiftKey || e.ctrlKey }; if (e.button === 1) { e.preventDefault(); this.scene.grab(); } }
  onMove(e) {
    const r = this.pad.getBoundingClientRect(), m = this.mouse, d = m.down; m.x = e.clientX - r.left; m.y = e.clientY - r.top; m.inside = e.target === this.pad; [m.wx, m.wy] = this.scene.toWorld(m.x, m.y);
    if (d?.b === 1) this.scene.drag(m.x - d.sx, m.y - d.sy); if (d && d.b !== 1 && Math.hypot(m.x - d.sx, m.y - d.sy) > 8) d.moved = true;
    const s = !d && m.inside ? this.shipAt(m.wx, m.wy) : null; this.hover = s; this.tip.classList.toggle('hidden', !s); if (s) { this.tip.innerHTML = this.shipTip(s); const w = this.tip.offsetWidth, h = this.tip.offsetHeight; this.tip.style.left = Math.min(m.x + 16, this.W - w - 6) + 'px'; this.tip.style.top = Math.max(6, Math.min(m.y + 12, this.H - h - 6)) + 'px'; }
  }
  onUp(e) {
    const m = this.mouse, d = m.down, S = this.sim; m.down = null; if (!d || d.b === 1) return;
    if (d.b === 0) {
      if (!d.moved && e.target !== this.pad) return; if (!d.shift) for (const s of S.ships) s.selected = false; let n = 0;
      if (d.moved) { const x0 = Math.min(d.sx, m.x), x1 = Math.max(d.sx, m.x), y0 = Math.min(d.sy, m.y), y1 = Math.max(d.sy, m.y); for (const s of this.mine()) { const [x, y] = this.scene.toScreen(s.x, s.y, 2); if (s.state === 'ready' && x > x0 && x < x1 && y > y0 && y < y1) { s.selected = true; n++; } } }
      else { const s = this.shipAt(m.wx, m.wy, this.player); if (s?.state === 'ready') { s.selected = d.shift ? !s.selected : true; n++; } } if (n) { audio.play('select'); audio.ack('select'); } return;
    }
    const l = this.selected(); if (!l.length) return; const now = performance.now(), twice = now - (this.lastRight || 0) < 350; this.lastRight = now; for (const s of l) if (s.rig === 'dayung' && S.phase === 'battle') s.run = twice;
    if (d.moved) { this.line(l, d.wx, d.wy, m.wx, m.wy); audio.ack('move'); return; }
    const foe = S.phase === 'battle' && this.shipAt(m.wx, m.wy, 1 - this.player); if (foe) { for (const s of l) S.orderAttack(s, foe); this.mark(foe.x, foe.y, '#ff6a4a'); audio.ack('attack'); return; }
    const cx = l.reduce((t, s) => t + s.x, 0) / l.length, cy = l.reduce((t, s) => t + s.y, 0) / l.length, k = l.length > 8 ? 0.8 : 1; for (const s of l) S.orderMove(s, m.wx + (s.x - cx) * k, m.wy + (s.y - cy) * k); this.mark(m.wx, m.wy, '#f0d878'); audio.ack(twice ? 'run' : 'move');
  }
  // Barisan di sepanjang garis yang ditarik, haluannya tegak lurus garis itu.
  line(l, x0, y0, x1, y1) { const n = l.length, dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1, a = Math.atan2(-dx, dy), list = [...l].sort((p, q) => p.x * dx + p.y * dy - q.x * dx - q.y * dy); list.forEach((s, i) => { const k = n > 1 ? i / (n - 1) : 0.5; this.sim.orderMove(s, x0 + dx * k, y0 + dy * k, d > 30 ? a : null); }); }
  mark(x, y, color) { this.marks.push({ x, y, color, t: performance.now() }); if (this.marks.length > 6) this.marks.shift(); }
  onKey(e) {
    const k = e.key.toLowerCase(); if (document.querySelector('.modal-back')) return; const st = Object.keys(STANCES).find(q => STANCES[q].key.toLowerCase() === k); if (k === 'a' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.selectAll(); return; } this.keys.add(k);
    if (k === ' ') { e.preventDefault(); this.setSpeed(this.paused ? this.speed : 0); } else if (k === '1' || k === '2' || k === '3') this.setSpeed(+k); else if (st) this.cmdStance(st); else if (k === 'r') this.cmdRun(); else if (k === 'f') this.cmdFlame(); else if (k === 'h') this.cmdHalt(); else if (k === 'escape') for (const s of this.sim.ships) s.selected = false;
  }

  // ---------- putaran ----------
  frame(t) {
    if (!this.alive) return; const dt = clamp((t - this.lastT) / 1000, 0, 0.1), S = this.sim, sdt = this.paused || S.phase !== 'battle' || S.over ? 0 : dt * this.speed; this.lastT = t; this.advance(sdt);
    this.scene.update(dt, this.paused ? 0 : dt * this.speed); this.shake *= Math.exp(-dt * 7); this.scene.render(); if ((this.hudT = (this.hudT || 0) + dt) > 0.2) { this.hudT = 0; this.updateHud(); }
    if (S.over && !this.ended) { this.ended = true; setTimeout(() => this.alive && this.showEnd(), 1800); } requestAnimationFrame(q => this.frame(q));
  }
  advance(sdt) { const S = this.sim; let n = 0; this.acc += sdt; while (this.acc >= DT && n++ < 8) { S.step(); this.acc -= DT; } if (n >= 8) this.acc = 0; this.al = sdt > 0 ? clamp(this.acc / DT, 0, 1) : this.al; this.handle(); for (const s of S.ships) { s.rx = s.px + (s.x - s.px) * this.al; s.ry = s.py + (s.y - s.py) * this.al; s.ra = s.pa + turnBy(s.pa, s.a) * this.al; } }
  wish() { const k = this.keys; let x = 0, y = 0; if (k.has('w') || k.has('arrowup')) y--; if (k.has('s') || k.has('arrowdown')) y++; if (k.has('a') || k.has('arrowleft')) x--; if (k.has('d') || k.has('arrowright')) x++; if (this.mouse.inside && !this.mouse.down && document.hasFocus()) { const m = 14; if (this.mouse.x < m) x--; else if (this.mouse.x > this.W - m) x++; if (this.mouse.y < m) y--; else if (this.mouse.y > this.H - m) y++; } return [x, y]; }
  sfx(name, x, y, vol = 1) { const p = this.scene.hear(x, y); if (p.vol > 0.02) audio.play(name, { vol: p.vol * vol, pan: p.pan }); return p; }
  jolt(n) { if (audio.settings.shake !== false) this.shake = Math.max(this.shake, n); }
  handle() {
    const S = this.sim, by = id => S.ships[id - 1]; for (const e of S.events.splice(0)) {
      const f = e.from && by(e.from); this.scene.event(e, f, e.to && by(e.to));
      if (e.t === 'volley') this.sfx(e.cls === 'gun' ? 'guns' : e.cls === 'rocket' ? 'rocket' : 'arrows', f.x, f.y, 0.7); else if (e.t === 'gun') { if (this.sfx('cannon', f.x, f.y, 0.7).near) this.jolt(2); }
      else if (e.t === 'ram') { if (this.sfx(audio.pick('hit', 3), e.x, e.y, 1).near) this.jolt(2 + 4 * e.power); } else if (e.t === 'grapple') this.sfx('warcry', e.x, e.y, 0.8); else if (e.t === 'melee') { if (Math.random() < 0.6) this.sfx(audio.pick('clash', 4), e.x, e.y, 0.7); } else if (e.t === 'sink') this.sfx('rout', e.x, e.y, 0.9); else if (e.t === 'take') audio.play(e.side === this.player ? 'horn_signal' : 'war_horn', { vol: 0.5 });
      else if (e.t === 'end') { const won = e.winner === this.player; audio.stopLoops(2); audio.stopMusic(1.5); audio.stinger(won ? 'victory' : 'defeat', 1); audio.say(won ? T('Kemenangan! Musuh telah dikalahkan.') : T('Kita kalah dalam pertempuran ini.'), { interrupt: true }); }
    }
  }
  updateHud() {
    const S = this.sim, m = Math.floor(S.time / 60), q = Math.floor(S.time % 60), me = S.stats(this.player), en = S.stats(1 - this.player), a = S.strength(this.player), b = S.strength(1 - this.player), sel = this.selected(); put(this.timeEl, 'textContent', `${m}:${String(q).padStart(2, '0')}`);
    put(this.numMe, 'textContent', T('{0} kapal, {1} orang', me.ready, fmt(me.men))); put(this.numEn, 'textContent', T('{0} kapal, {1} orang', en.ready, fmt(en.men))); put(this.balEl, '--p', Math.round(a + b ? a / (a + b) * 100 : 50) + '%');
    for (const [s, c] of this.cardEls) { c.classList.toggle('sel', s.selected); c.classList.toggle('rout', s.state === 'flee'); c.classList.toggle('dead', !S.alive(s)); c.classList.toggle('fight', s.holds > 0); put(c.querySelector('.men'), 'textContent', S.alive(s) ? String(s.men) : STATE(s)); const [h, n] = c.querySelectorAll('.mor i'), hp = Math.max(0, s.hull / s.maxHull), mp = s.men / s.startMen; put(h, 'width', Math.ceil(hp * 25) * 4 + '%'); put(h, 'background', TINT(hp)); put(n, 'width', Math.ceil(mp * 25) * 4 + '%'); put(n, 'background', '#7fb2e0'); put(c, 'title', `${s.name}: ${STATE(s)}`); }
    put(this.msgs, 'innerHTML', S.messages.slice(-5).map(x => `<div class="${x.side === this.player ? 'mine' : x.side === null ? '' : 'enemy'}" style="opacity:${clamp(Math.round(10 - (S.time - x.t) / 3) / 10, 0.2, 1)}">${x.text}</div>`).join(''));
    for (const x of this.stanceBtns) { x.disabled = !sel.length; x.classList.toggle('on', sel.length > 0 && sel.every(s => s.stance === x.dataset.k)); } const oars = sel.filter(s => s.rig === 'dayung'), bows = sel.filter(s => s.ranged && !s.def.fire); this.runBtn.disabled = !oars.length; this.runBtn.classList.toggle('on', oars.length > 0 && oars.every(s => s.run)); this.flameBtn.disabled = !bows.length; this.flameBtn.classList.toggle('on', bows.length > 0 && bows.every(s => s.flame));
    const w = S.wind; put(this.needle, 'transform', `rotate(${Math.round((w.a + this.scene.turn()) * 57.3)}deg)`); put(this.windText, 'textContent', w.v < 0.75 ? T('lemah') : w.v < 1.15 ? T('sedang') : T('kencang')); this.miniMap(); if (S.phase === 'battle' && !S.over) { audio.loop('ambience', 0.5); let n = 0; for (const l of S.links) n += this.scene.hear(l.a.x, l.a.y).vol * 0.5; audio.loop('melee_loop', Math.min(1, n)); }
  }
  miniMap() {
    const g = this.mini.getContext('2d'), kx = 220 / SEA.w, ky = 154 / SEA.h; g.fillStyle = '#16384a'; g.fillRect(0, 0, 220, 154); g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 9; i++) g.fillRect(0, 8 + i * 17, 220, 1);
    for (const s of this.sim.ships) { if (s.state === 'gone' || s.state === 'sunk') continue; g.save(); g.translate(s.x * kx, s.y * ky); g.rotate(s.a); g.fillStyle = s.selected ? '#ffe9a0' : this.colors[s.state === 'taken' ? s.by : s.side]; g.strokeStyle = 'rgba(0,0,0,.7)'; g.beginPath(); g.moveTo(6, 0); g.lineTo(-4, -2.6); g.lineTo(-4, 2.6); g.closePath(); g.fill(); g.stroke(); g.restore(); }
    g.strokeStyle = 'rgba(255,240,200,.9)'; g.lineWidth = 1.2; g.beginPath(); this.scene.sight().forEach(([x, y], i) => i ? g.lineTo(x * kx, y * ky) : g.moveTo(x * kx, y * ky)); g.closePath(); g.stroke();
  }
  shipTip(s) {
    const S = this.sim, hp = Math.max(0, s.hull / s.maxHull), push = windPush(s.ship, s.a, S.wind); let h = `<b>${L(s.ship.name)}</b><div class="dim">${s.isGen ? T('Kapal panglima') + ', ' : ''}${s.def.name} · ${S.sides[s.side].name}</div><div class="tip-tags"><i class="${s.state === 'ready' ? 'good' : 'bad'}">${STATE(s)}</i>${s.holds ? `<i class="bad">${T('Bertempur di geladak')}</i>` : ''}${s.fire > 0.15 ? `<i class="bad">${T('Terbakar')}</i>` : ''}${S.alive(s) ? `<i>${L(STANCES[s.stance].name)}</i>` : ''}</div>`;
    h += row(T('Lambung'), `${Math.max(0, Math.round(s.hull))} / ${Math.round(s.maxHull)}`) + bar(hp) + row(T('Orang'), `${s.men} / ${s.startMen}`) + bar(s.men / s.startMen) + row(T('Semangat'), Math.round(s.nerve)) + bar(s.nerve / 60);
    h += s.rig === 'layar' ? row(T('Dorongan angin'), Math.round(push * 100) + '%', push > 1 ? 'good' : push < 0.8 ? 'bad' : '') + row(T('Layar'), Math.round(s.sail * 100) + '%', s.sail < 0.6 ? 'bad' : '') : row(T('Tenaga pendayung'), Math.round((1 - s.tired) * 100) + '%', s.tired > 0.6 ? 'bad' : '');
    if (s.guns) h += row(T('Meriam'), s.rig === 'layar' ? T('{0} tiap sisi', s.guns) : T('{0} di haluan', s.guns)) + row(T('Mesiu'), T('{0} salvo', s.powder), s.powder < 4 ? 'bad' : ''); if (s.ranged) h += row(T('Amunisi'), s.ammo, s.ammo < 4 ? 'bad' : ''); return h + `<div class="tip-sec">${L(s.ship.desc)}</div><div class="dim">${CLASS_NAMES[s.def.cls]}</div>`;
  }
  // Lingkaran pilihan, garis perintah, dan bilah lambung. g: kanvas 2D, atau kuas WebGL milik tampilan 3D. at(x, y, h) = letak di layar.
  overlay(g, at, k = 1) {
    const S = this.sim, now = performance.now(), px = this.dpr * k, path = (x0, y0, x1, y1) => { const a = at(x0, y0, 0.5), b = at(x1, y1, 0.5); if (a[2] <= 0 || b[2] <= 0) return; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
    const ring = (s, color, w) => { const n = 22, c = Math.cos(s.ra), q = Math.sin(s.ra), A = s.half + s.rad + 3, B = s.rad + 3.5; g.strokeStyle = color; g.lineWidth = w * px; g.beginPath(); for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, u = Math.cos(t) * A, v = Math.sin(t) * B, p = at(s.rx + u * c - v * q, s.ry + u * q + v * c, 0.4); if (p[2] <= 0) return; if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } g.stroke(); };
    for (const s of S.ships) if (s.selected && s.state === 'ready') {
      ring(s, '#ffe9a0', 2.2); const o = s.order; if (o?.type === 'move') { g.strokeStyle = 'rgba(240,216,120,.6)'; g.lineWidth = 1.4 * px; path(s.rx, s.ry, o.x, o.y); } else if (o?.type === 'attack' && S.alive(o.target)) { g.strokeStyle = 'rgba(255,110,80,.75)'; g.lineWidth = 1.6 * px; path(s.rx, s.ry, o.target.rx, o.target.ry); }
      if (s.guns && this.selected().length < 4) { g.strokeStyle = 'rgba(255,220,160,.35)'; g.lineWidth = 1.2 * px; for (const side of s.rig === 'layar' ? [-1, 1] : [0]) { const mid = s.ra + side * Math.PI / 2, wide = side ? GUNS.arc : GUNS.bow; let last = null; for (let i = 0; i <= 8; i++) { const t = mid - wide + wide * i / 4, x = s.rx + Math.cos(t) * GUNS.range, y = s.ry + Math.sin(t) * GUNS.range; if (last) path(last[0], last[1], x, y); last = [x, y]; } } }
    }
    if (this.hover && S.alive(this.hover)) ring(this.hover, this.hover.side === this.player ? 'rgba(255,255,255,.7)' : 'rgba(255,120,90,.9)', 1.6);
    for (const s of S.ships) {
      if (!S.alive(s)) continue; const p = at(s.rx, s.ry, s.ship.high + (s.rig === 'layar' ? s.ship.len * 0.45 : 7)), far = clamp(this.scene.scale() / 1.6, 0.55, 1.2); if (p[2] <= 0) continue; const w = 46 * far * px, x = p[0] - w / 2, y = p[1] - 14 * px, hp = Math.max(0, s.hull / s.maxHull), mp = s.men / s.startMen;
      g.fillStyle = 'rgba(10,14,24,.85)'; g.fillRect(x - 12 * px, y - 3 * px, w + 15 * px, 13 * px); g.fillStyle = this.colors[s.side]; g.fillRect(x - 11 * px, y - 2 * px, w + 13 * px, 11 * px); g.fillStyle = 'rgb(14,18,30)'; g.fillRect(x - px, y - px, w + 2 * px, 9 * px); g.fillStyle = TINT(hp); g.fillRect(x, y, w * hp, 3 * px); g.fillStyle = '#7fb2e0'; g.fillRect(x, y + 4 * px, w * mp, 3 * px); if (s.isGen) { g.fillStyle = '#f1d595'; g.fillRect(x, y - 4 * px, w, 2 * px); } if (s.state === 'flee') { g.fillStyle = '#fff'; g.fillRect(x, y + 9 * px, w, 2 * px); }
    }
    this.marks = this.marks.filter(m => now - m.t < 900); for (const m of this.marks) { const k2 = (now - m.t) / 900, r = 5 + 14 * k2; g.strokeStyle = m.color; g.lineWidth = 2 * px; g.globalAlpha = 1 - k2; g.beginPath(); for (let i = 0; i <= 16; i++) { const p = at(m.x + Math.cos(i / 8 * Math.PI) * r, m.y + Math.sin(i / 8 * Math.PI) * r, 0.4); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } g.stroke(); g.globalAlpha = 1; }
    const d = this.mouse.down; if (d?.moved && d.b === 0) { g.strokeStyle = '#ffe9a0'; g.lineWidth = 1.2 * px; const x0 = d.sx * this.dpr, y0 = d.sy * this.dpr, x1 = this.mouse.x * this.dpr, y1 = this.mouse.y * this.dpr; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1, y1); g.lineTo(x0, y1); g.closePath(); g.stroke(); } else if (d?.moved && d.b === 2) { g.strokeStyle = '#f0d878'; g.lineWidth = 2 * px; path(d.wx, d.wy, this.mouse.wx, this.mouse.wy); }
  }
  showEnd() { const S = this.sim; this.opts.onEnd(S.result(), { won: S.winner === this.player, me: S.stats(this.player), en: S.stats(1 - this.player), retreated: S.retreated === this.player }); }
}
