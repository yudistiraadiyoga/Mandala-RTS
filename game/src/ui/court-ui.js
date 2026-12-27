// Loyalty and ambition on screen: a row per commander or governor with the causes, and what the ruler can do about it.
import { PROV } from '../core/world.js';
import { regionName } from '../data/regions.js';
import { PLOT, ACTS } from '../data/politics.js';
import * as PO from '../core/politics.js';
import { generalTraitChips } from './traitsui.js';
import { portrait } from './portrait-ui.js';
import { confirmDanger, toast } from './modal.js';
import { uiIcon } from './icons.js';
import { audio } from '../audio.js';
import { el, fmt, sign, clamp } from '../core/util.js';
import { T } from '../i18n/index.js';

const gauge = (label, v, cls, title) => el('div', { class: 'gauge ' + cls, title }, el('span', {}, label), el('b', { class: 'num' }, Math.round(v)), el('div', { class: 'meter' }, el('i', { style: { width: clamp(v, 0, 100) + '%' } })));
export function loyaltyTip(s, p) {
  const parts = PO.loyaltyParts(s, p), aim = PO.loyaltyTarget(s, p);
  return parts.map(([t, v]) => `${t}: ${sign(v)}`).join('\n') + '\n' + T('Menuju {0}, berubah paling banyak 3 per giliran.', Math.round(aim));
}
const status = (s, p) => PO.isPlotting(p.who) ? (PO.riseChance(s, p) ? T('Siap memberontak: peluang {0}% tiap giliran', Math.round(PO.riseChance(s, p) * 100)) : T('Sedang bersekongkol')) : p.who.loyal < PLOT.loyal ? T('Tidak setia, tetapi belum berani') : '';
// Bars and buttons for one person. done() runs after something changed.
export function personBox(ui, p, done, { traits = true } = {}) {
  const s = ui.s, w = p.who, mine = p.f === ui.me, st = status(s, p), box = el('div', { class: 'person' + (PO.isPlotting(w) ? ' plot' : '') });
  box.append(el('div', { class: 'gauges' }, gauge(T('Loyalitas'), w.loyal, w.loyal < PLOT.loyal ? 'low' : w.loyal < 50 ? 'mid' : 'high', loyaltyTip(s, p)), gauge(T('Ambisi'), PO.ambition(w), 'amb', T('Orang dengan ambisi {0} atau lebih mulai bersekongkol saat loyalitasnya di bawah {1}.', PLOT.amb, PLOT.loyal))));
  if (st) box.append(el('div', { class: 'warn' }, st));
  if (traits) { const c = generalTraitChips(w); if (c) box.append(c); }
  if (mine) box.append(el('div', { class: 'person-acts' }, ...['gift', 'title', 'sack'].map(k => {
    const i = PO.actInfo(s, p, k), name = { gift: T('Beri hadiah ({0} emas)', fmt(i.gold)), title: T('Anugerahi gelar ({0} Wibawa)', i.wibawa), sack: T('Copot') }[k];
    const tip = { gift: T('Loyalitas langsung +{0}, lalu +{1} yang pudar 1 tiap giliran.', ACTS.gift.now, ACTS.gift.fav), title: T('Loyalitas langsung +{0} dan menetap, tetapi ambisi +{1}.', ACTS.title.now, ACTS.title.amb), sack: i.risk ? T('Ia bisa langsung memberontak: peluang {0}%.', i.risk * 100) : T('Digantikan orang baru.') }[k];
    return el('button', { class: 'small' + (k === 'sack' ? ' btn-danger' : ''), disabled: !!i.reason, title: tip + (i.reason ? '\n' + i.reason : ''), onclick: async () => {
      if (k === 'sack' && !await confirmDanger(T('Copot {0}?', w.name), tip, T('Copot'))) return;
      const r = PO.act(s, ui.me, p.key, k); if (r.rose) { toast(T('{0} memberontak!', w.name), 'bad'); audio.stinger('war', 0.8); } else { audio.play(k === 'gift' ? 'coin' : 'notify'); toast(k === 'sack' ? T('{0} dicopot.', w.name) : T('{0} berterima kasih.', w.name), 'good'); }
      done();
    } }, name);
  })));
  return box;
}
// The whole court for the kingdom screen, the least loyal first.
export function courtSection(ui, redraw, go) {
  const s = ui.s, all = PO.people(s, ui.me).sort((a, b) => PO.isPlotting(b.who) - PO.isPlotting(a.who) || a.who.loyal - b.who.loyal), box = el('div', { class: 'court' }, el('h4', {}, T('Loyalitas dan ambisi')));
  box.append(el('p', { class: 'dim' }, T('Panglima yang tidak setia membawa pasukannya. Gubernur yang tidak setia membawa wilayahnya. Arahkan kursor ke batang untuk melihat sebabnya.')));
  if (!all.length) box.append(el('p', { class: 'dim' }, T('Belum ada panglima atau gubernur.')));
  box.append(el('div', { class: 'court-list' }, ...all.map(p => el('div', { class: 'court-row' }, el('button', { class: 'court-n', onclick: () => go(p.kind === 'gen' ? p.army.prov : PO.regionProvs(s, ui.me, p.region)[0], p.army) }, portrait({ name: p.who.name, faction: p.f, fig: p.who.fig, kind: p.kind === 'gen' ? null : 'duta' }, { size: 56, ...(PO.isPlotting(p.who) ? { mood: 'pain', strength: 0.35 } : {}) }), el('span', {}, el('b', {}, p.who.name), el('small', {}, p.kind === 'gen' ? T('Panglima di {0}', PROV[p.army.prov].name) : T('Gubernur wilayah {0}', regionName(p.region))))), personBox(ui, p, redraw)))));
  return box;
}
