// Sound: music with crossfades, sound effects (optionally positioned), ambience loops and
// spoken narration through the browser's speech engine (English or Indonesian voices).
import { LANG } from './i18n/index.js';

const DEFAULTS = { master: 0.85, music: 0.55, sfx: 0.8, voice: 1, narrator: true, unitVoice: true, announceTurn: true, voiceName: '', advisorName: '', shake: true, gore: 'sedang' };
const KEY = 'mandala.settings';

// Per-sound loudness trims (the files are peak-normalised).
const TRIM = {
  ui_click: 0.32, ui_hover: 0.12, ui_open: 0.45, ui_close: 0.35, ui_error: 0.4, coin: 0.5, build: 0.6, recruit: 0.55, gong: 0.55, war_horn: 0.6,
  select: 0.45, march: 0.45, notify: 0.45, page: 0.5,
  clash0: 0.55, clash1: 0.55, clash2: 0.55, clash3: 0.55, hit0: 0.5, hit1: 0.5, hit2: 0.5,
  arrows: 0.5, arrow_hits: 0.4, guns: 0.85, cannon: 0.9, rocket: 0.6, charge: 0.6, warcry: 0.6, rout: 0.45, elephant: 0.6,
  drums_start: 0.7, horn_signal: 0.55, melee_loop: 0.7, hooves_loop: 0.55, ambience: 0.5,
};
const SFX_NAMES = Object.keys(TRIM);
const MIN_GAP = { ui_hover: 0.05, clash0: 0.05, clash1: 0.05, clash2: 0.05, clash3: 0.05, hit0: 0.04, hit1: 0.04, hit2: 0.04, arrows: 0.12, arrow_hits: 0.1, guns: 0.15, cannon: 0.1, select: 0.08 };

// Music for each culture region.
export const REGION_MUSIC = { nusantara: 'nusantara', tenggara: 'tenggara', tiongkok: 'timur', korea: 'timur', jepang: 'timur', india: 'selatan', persia: 'selatan', stepa: 'stepa', portugal: 'selatan' };

class AudioEngine {
  constructor() {
    this.settings = { ...DEFAULTS };
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* ignore */ }
    this.ctx = null; this.buffers = new Map(); this.loading = new Map();
    this.music = null; this.musicWant = null; this.loops = new Map(); this.lastPlay = new Map();
    this.voices = []; this.speaking = 0; this.ackT = 0;
    if ('speechSynthesis' in window) {
      const load = () => { this.voices = speechSynthesis.getVoices(); };
      load(); speechSynthesis.addEventListener?.('voiceschanged', load);
    }
    const unlock = () => { this.init(); if (this.ctx?.state === 'suspended') this.ctx.resume(); };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    this.bindUi();
  }
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
    this.musicBus = this.ctx.createGain(); this.musicBus.connect(this.master);
    this.duck = this.ctx.createGain(); this.duck.connect(this.musicBus);
    this.sfxBus = this.ctx.createGain(); this.sfxBus.connect(this.master);
    this.applyVolumes();
    for (const n of SFX_NAMES) this.load('sfx/' + n);
    if (this.musicWant) { const w = this.musicWant; this.musicWant = null; this.playMusic(w); }
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.settings)); } catch { /* ignore */ } this.applyVolumes(); }
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, st = this.settings;
    this.master.gain.setTargetAtTime(st.master, t, 0.05);
    this.musicBus.gain.setTargetAtTime(st.music * 0.8, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(st.sfx, t, 0.05);
  }
  load(path) {
    if (this.buffers.has(path)) return Promise.resolve(this.buffers.get(path));
    if (this.loading.has(path)) return this.loading.get(path);
    const p = fetch(`assets/audio/${path}.ogg`).then(r => { if (!r.ok) throw new Error(path); return r.arrayBuffer(); })
      .then(b => new Promise((res, rej) => this.ctx.decodeAudioData(b, res, rej)))
      .then(buf => { this.buffers.set(path, buf); this.loading.delete(path); return buf; })
      .catch(err => { this.loading.delete(path); console.warn('audio', path, err); return null; });
    this.loading.set(path, p);
    return p;
  }

  // ---------- music ----------
  playMusic(name, fade = 2.5) {
    if (!this.ctx) { this.musicWant = name; return; }
    if (this.music?.name === name && !this.music.stopping) return;
    this.musicWant = name;
    const token = name + ':' + Math.random();
    this.musicToken = token;
    this.stopMusic(fade);
    this.load('music/' + name).then(buf => {
      if (!buf || this.musicToken !== token) return;
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const g = this.ctx.createGain(); g.gain.value = 0.0001;
      src.connect(g); g.connect(this.duck);
      const t = this.ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + fade);
      src.start();
      this.music = { name, src, g, path: 'music/' + name };
    });
  }
  stopMusic(fade = 2) {
    const m = this.music; if (!m || m.stopping) return;
    m.stopping = true;
    const t = this.ctx.currentTime;
    m.g.gain.cancelScheduledValues(t); m.g.gain.setValueAtTime(Math.max(0.0001, m.g.gain.value), t); m.g.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    m.src.stop(t + fade + 0.1);
    m.src.onended = () => { if (this.music?.path !== m.path) this.buffers.delete(m.path); };
    this.music = null;
  }
  // a short piece over the current music (victory, defeat, war, event)
  stinger(name, gain = 0.9) {
    if (!this.ctx) return;
    this.duckMusic(0.25, 1.2);
    this.load('music/' + name).then(buf => {
      if (!buf) return;
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const g = this.ctx.createGain(); g.gain.value = gain;
      src.connect(g); g.connect(this.musicBus); src.start();
      src.onended = () => this.duckMusic(1, 2);
    });
  }
  duckMusic(level, time = 0.6) { if (this.ctx) this.duck.gain.setTargetAtTime(level, this.ctx.currentTime, time / 3); }

  // ---------- effects ----------
  // opts: { vol, pan, rate, at }  at = seconds delay
  play(name, opts = {}) {
    if (!this.ctx || this.settings.sfx <= 0) return null;
    const buf = this.buffers.get('sfx/' + name); if (!buf) { this.load('sfx/' + name); return null; }
    const now = this.ctx.currentTime;
    const gap = MIN_GAP[name] ?? 0.03;
    if (now - (this.lastPlay.get(name) || -9) < gap) return null;
    this.lastPlay.set(name, now);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    src.playbackRate.value = opts.rate ?? (0.94 + Math.random() * 0.12);
    const g = this.ctx.createGain(); g.gain.value = (opts.vol ?? 1) * (TRIM[name] ?? 0.6);
    let node = src.connect(g);
    if (opts.pan) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, opts.pan)); node = node.connect(p); }
    node.connect(this.sfxBus);
    src.start(now + (opts.at || 0));
    return src;
  }
  pick(prefix, n) { return prefix + Math.floor(Math.random() * n); }
  // continuous loops (battle ambience, melee din, hooves) with smoothed volume
  loop(name, vol, pan = 0) {
    if (!this.ctx) return;
    let L = this.loops.get(name);
    if (!L) {
      const buf = this.buffers.get('sfx/' + name); if (!buf) { this.load('sfx/' + name); return; }
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const g = this.ctx.createGain(); g.gain.value = 0;
      const p = this.ctx.createStereoPanner();
      src.connect(g); g.connect(p); p.connect(this.sfxBus);
      src.start(this.ctx.currentTime, Math.random() * buf.duration);
      L = { src, g, p }; this.loops.set(name, L);
    }
    const t = this.ctx.currentTime;
    L.g.gain.setTargetAtTime(Math.max(0, vol) * (TRIM[name] ?? 0.6), t, 0.25);
    L.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.3);
  }
  stopLoops(fade = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [, L] of this.loops) { L.g.gain.setTargetAtTime(0, t, fade / 3); L.src.stop(t + fade + 0.2); }
    this.loops.clear();
  }

  // ---------- voice ----------
  // voices for the active language
  langVoices() {
    const re = LANG === 'id' ? /^id([-_]|$)/i : /^en([-_]|$)/i;
    return this.voices.filter(v => re.test(v.lang));
  }
  indoVoices() { return this.langVoices(); }
  voiceFor(role) {
    const st = this.settings, all = this.voices;
    const named = role === 'advisor' ? st.advisorName : st.voiceName;
    if (named) { const v = all.find(x => x.name === named && (LANG === 'id' ? /^id/i : /^en/i).test(x.lang)); if (v) return v; }
    const list = this.langVoices();
    if (!list.length) return null;
    const pref = LANG === 'id'
      ? (role === 'advisor' ? [/gadis/i, /natural/i, /online/i] : [/ardi/i, /natural/i, /online/i, /andika/i])
      : (role === 'advisor' ? [/sonia.*natural/i, /libby.*natural/i, /aria.*natural/i, /natural/i, /zira/i, /hazel/i, /female/i] : [/ryan.*natural/i, /thomas.*natural/i, /guy.*natural/i, /christopher.*natural/i, /natural/i, /george/i, /david/i, /mark/i]);
    for (const re of pref) { const v = list.find(x => re.test(x.name)); if (v) return v; }
    return list[0];
  }
  canSpeak() { return 'speechSynthesis' in window && !!this.voiceFor('narrator'); }
  say(text, { role = 'narrator', interrupt = false, rate = 1, pitch = 1 } = {}) {
    if (!('speechSynthesis' in window) || !this.settings.narrator || this.settings.voice <= 0 || !text) return;
    const v = this.voiceFor(role); if (!v) return;
    if (interrupt) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean(text));
    u.voice = v; u.lang = v.lang; u.rate = rate; u.pitch = pitch; u.volume = Math.min(1, this.settings.voice * this.settings.master * 1.1);
    u.onstart = () => { this.speaking++; this.duckMusic(0.45); };
    u.onend = u.onerror = () => { this.speaking = Math.max(0, this.speaking - 1); if (!this.speaking) this.duckMusic(1, 1.5); };
    speechSynthesis.speak(u);
  }
  stopVoice() { if ('speechSynthesis' in window) speechSynthesis.cancel(); this.speaking = 0; this.duckMusic(1); }
  // short unit acknowledgements in battle; skipped while a narrator line is playing
  ack(kind) {
    if (!this.settings.unitVoice || this.settings.voice <= 0 || !('speechSynthesis' in window)) return;
    const now = performance.now(); if (now - this.ackT < 1400 || speechSynthesis.speaking) return;
    const lines = ACKS[kind]; if (!lines) return;
    const v = this.voiceFor('narrator'); if (!v) return;
    this.ackT = now;
    const u = new SpeechSynthesisUtterance(lines[Math.floor(Math.random() * lines.length)]);
    u.voice = v; u.lang = v.lang; u.rate = 1.15; u.pitch = 0.75 + Math.random() * 0.4; u.volume = Math.min(1, this.settings.voice * this.settings.master);
    speechSynthesis.speak(u);
  }

  // ---------- interface sounds ----------
  bindUi() {
    let lastHover = null;
    document.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      const k = b.dataset.sfx; if (k === 'none') return;
      this.play(k || 'ui_click');
    }, true);
    document.addEventListener('pointerover', e => {
      const b = e.target.closest('button:not(:disabled)');
      if (b && b !== lastHover && !b.closest('.ucard, .acard')) this.play('ui_hover', { rate: 1 });
      lastHover = b;
    }, true);
  }
}

const ACKS = LANG === 'en' ? {
  select: ['Ready!', 'At your command.', 'Awaiting orders.', 'Yes, my lord!'],
  move: ['On our way!', 'Moving out!', 'As you command!', 'Marching!'],
  attack: ['Attack!', 'Charge!', 'At them!', 'For the king!'],
  run: ['Double time!', 'Run!'],
  halt: ['Halt!', 'Hold!'],
} : {
  select: ['Siap!', 'Hamba siap.', 'Menunggu perintah.', 'Siap, Gusti!'],
  move: ['Laksanakan!', 'Bergerak!', 'Siap, maju!', 'Kami berangkat.'],
  attack: ['Serang!', 'Gempur mereka!', 'Maju, serbu!', 'Hancurkan!'],
  run: ['Cepat!', 'Lari!'],
  halt: ['Berhenti!', 'Tahan!'],
};
function clean(t) { return String(t).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/[★▲✔]/g, '').trim(); }

export const audio = new AudioEngine();
window.mandalaAudio = audio;
