// The diplomacy screen: realms and their view of us, the bargaining table, and Quick Deal with every realm in one table.
import { PROV } from '../core/world.js';
import { FACTIONS, CULTURES, RELIGIONS } from '../data/factions.js';
import { RESOURCES } from '../data/buildings.js';
import { ITEMS, QUICK, TRUST, DEAL, MARRY } from '../data/diplomacy.js';
import * as R from '../core/rules.js';
import * as D from '../core/diplomacy.js';
import { rulerOf, figTitle } from '../core/figures.js';
import { portrait } from './portrait-ui.js';
import { envoyAt } from '../core/agents.js';
import { modal, confirmDanger, toast } from './modal.js';
import { uiIcon } from './icons.js';
import { audio } from '../audio.js';
import { el, fmt, sign, clamp } from '../core/util.js';
import { T, L } from '../i18n/index.js';

const kv = (k, v, cls = '', title = '') => el('div', { class: 'kv', title }, el('span', {}, k), el('b', { class: cls }, v));
const tone = v => v < 0 ? 'neg' : 'pos';
const reasonRows = (list) => list.map(([t, v]) => el('div', {}, el('span', {}, t), v === -99 ? el('span', { class: 'neg' }, '✕') : el('span', { class: tone(v) }, sign(v))));

export function itemText(it) {
  const n = L(ITEMS[it.k].name);
  if (it.k === 'gold') return T('{0} emas', fmt(it.n)); if (it.k === 'goldTurn') return T('{0} emas per giliran selama {1} giliran', fmt(it.n), DEAL.turns);
  if (it.k === 'prov') return PROV[it.p].name; if (it.k === 'res') return T('{0} selama {1} giliran', RESOURCES[it.r].name, DEAL.turns);
  return n;
}
// What each side gives in a deal, seen from us.
export function dealLists(d, me) {
  const part = (title, items) => items.length ? el('div', { class: 'deal-part' }, el('h4', {}, title), ...items.map(it => el('div', { class: 'deal-item', title: L(ITEMS[it.k].desc) }, el('span', { html: uiIcon(ITEMS[it.k].icon, 18) }), el('span', {}, itemText(it))))) : null;
  return el('div', { class: 'deal-lists' }, part(T('Bersama'), d.items.filter(x => ITEMS[x.k].both)), part(T('Kita memberi'), d.items.filter(x => x.by === me)), part(T('Mereka memberi'), d.items.filter(x => x.by && x.by !== me)));
}
export function trustMeter(s, f, label) {
  const v = Math.round(D.trust(s, f));
  return el('div', { class: 'trust', title: T('Keandalan naik perlahan sampai {0} selama janji ditepati. Melanggar aliansi {1}, pakta {2}, gencatan senjata {3}. Di bawah {4}, kerajaan lain menilai janji lebih rendah.', TRUST.calm, TRUST.war.alliance, TRUST.war.nap, TRUST.war.truce, TRUST.need) },
    el('span', {}, label), el('b', { class: v < TRUST.need ? 'neg' : '' }, `${v} · ${D.trustName(v)}`), el('div', { class: 'meter' }, el('i', { style: { width: v + '%' } })));
}

export function openDiplomacy(ui, focus = null, tab = 'negeri') {
  const s = ui.s, me = ui.me, nbs = new Set(R.neighborsOf(s, me));
  const all = Object.keys(s.factions).filter(f => f !== me && f !== 'rebels' && s.factions[f].alive)
    .sort((a, b) => (nbs.has(b) - nbs.has(a)) || (!!FACTIONS[b].playable - !!FACTIONS[a].playable) || FACTIONS[a].name.localeCompare(FACTIONS[b].name));
  let cur = focus && all.includes(focus) ? focus : all[0], deal = { from: me, to: cur, items: [] }, willing = false;
  const top = el('div', { class: 'diplo-top' }), main = el('div'), wrap = el('div', {}, top, main);
  const redraw = () => { ui.refresh(); draw(); };
  const pick = f => { if (f !== cur) deal = { from: me, to: f, items: [] }; cur = f; };
  function draw() {
    const scroll = main.querySelector('.diplo-list, .quick-wrap')?.scrollTop || 0;
    top.replaceChildren(el('div', { class: 'tabs' }, ...[['negeri', T('Kerajaan lain')], ['runding', T('Meja runding')], ['cepat', T('Kesepakatan Cepat')]].map(([k, t]) => el('button', { class: tab === k ? 'on' : '', onclick: () => { tab = k; draw(); } }, t))), trustMeter(s, me, T('Keandalan kita')));
    if (tab === 'cepat') main.replaceChildren(quick()); else main.replaceChildren(el('div', { class: 'diplo' }, list(), tab === 'runding' ? table() : detail()));
    const box = main.querySelector('.diplo-list, .quick-wrap'); if (box) box.scrollTop = scroll;
  }
  function list() {
    return el('div', { class: 'diplo-list' }, ...all.filter(f => s.factions[f].alive).map(f => { const st = D.status(s, me, f); return el('button', { class: 'drow' + (f === cur ? ' on' : ''), style: { '--c': FACTIONS[f].color }, onclick: () => { pick(f); draw(); } }, el('i'), el('span', { class: 'n' }, FACTIONS[f].name, nbs.has(f) ? el('small', {}, T(' · tetangga')) : null), el('span', { class: 'st st-' + st }, D.STATUS_NAMES[st]), el('b', {}, sign(D.relation(s, f, me)))); }));
  }
  // ---------- a realm ----------
  function detail() {
    const f = cur, F = FACTIONS[f], fs = s.factions[f], ratio = R.factionPower(s, f) / Math.max(1, R.factionPower(s, me)), box = el('div', { class: 'diplo-detail' }), ruler = rulerOf(s, f);
    const friends = Object.keys(s.alliances).filter(k => k.split('|').includes(f)).map(k => k.split('|').find(x => x !== f)), names = l => l.map(x => FACTIONS[x]?.name).join(', ') || '—';
    box.append(...[ruler ? portrait({ name: ruler.name, faction: f, fig: ruler.id }, { size: 132, ...(R.atWar(s, me, f) ? { mood: 'pain', strength: 0.3 } : {}) }) : null, el('h3', {}, el('span', { class: 'emb', style: { '--c': F.color } }, F.name[0]), F.name),
      el('div', { class: 'dim' }, `${CULTURES[F.culture]?.name || ''} · ${RELIGIONS[F.religion]?.name || ''} · ${T('{0} provinsi', R.ownedProvinces(s, f).length)} · ${T('Wibawa')} ${Math.round(fs.wibawa)}`),
      ruler ? kv(T('Penguasa'), figTitle(ruler), '', L(ruler.bio) || '') : null,
      kv(T('Kekuatan dibanding kita'), ratio > 1.6 ? T('Jauh lebih kuat') : ratio > 1.15 ? T('Lebih kuat') : ratio > 0.85 ? T('Seimbang') : ratio > 0.5 ? T('Lebih lemah') : T('Jauh lebih lemah')),
      kv(T('Berperang dengan'), names(R.warsOf(s, f))), kv(T('Sekutu'), names(friends)), D.marriagesOf(s, f).length ? kv(T('Berbesan dengan'), names(D.marriagesOf(s, f))) : null, s.vassals[f] ? kv(T('Vassal dari'), names([s.vassals[f]])) : null,
      kv(T('Perjanjian dengan kita'), pacts(f).join(', ') || '—'), envoyAt(s, me, f) ? el('div', { class: 'dim' }, T('Duta kita berada di sana: tawaran kita dinilai lebih tinggi.')) : null,
      trustMeter(s, f, T('Keandalan mereka')),
      el('div', { class: 'breakdown' }, el('h4', {}, T('Sikap terhadap kita: {0}', sign(D.relation(s, f, me)))), ...reasonRows(D.relationParts(s, f, me)))].filter(Boolean));
    const acts = el('div', { class: 'diplo-acts' }), btn = (label, fn, cls = '', title = '') => acts.append(el('button', { class: cls, title, onclick: async () => { await fn(); redraw(); } }, label)), cost = v => T('Keandalan {0}', v);
    btn(T('Berunding'), () => { tab = 'runding'; }, 'btn-primary');
    if (!R.atWar(s, me, f)) {
      if (R.trading(s, me, f)) btn(T('Batalkan perjanjian dagang'), () => D.cancelTrade(s, me, f), '', cost(TRUST.cancel));
      if (D.napOf(s, me, f)) btn(T('Batalkan pakta non-agresi'), () => D.cancelNap(s, me, f), '', T('Gencatan senjata {0} giliran.', DEAL.truce) + ' ' + cost(TRUST.cancel));
      if (R.allied(s, me, f)) btn(T('Putus persekutuan'), () => D.breakAlliance(s, me, f), '', cost(TRUST.cancel));
      if (s.access[me + '>' + f]) btn(T('Cabut akses militer'), () => D.endAccess(s, me, f));
      if (s.vassals[f] === me) btn(T('Bebaskan vassal'), () => D.releaseVassal(s, f));
      for (const amt of [200, 500, 1000]) if (s.factions[me].gold >= amt) btn(T('Hadiah {0}', amt), () => { D.sendGift(s, me, f, amt); audio.play('coin'); toast(T('Hadiah {0} emas dikirim.', amt)); });
      btn(T('Nyatakan perang'), async () => {
        const broken = R.allied(s, me, f) ? 'alliance' : D.napOf(s, me, f) ? 'nap' : s.vassals[f] === me ? 'vassal' : D.truceUntil(s, me, f) > s.turn ? 'truce' : null, kin = R.inLaws(s, me, f);
        if (await confirmDanger(T('Nyatakan Perang'), T('Nyatakan perang kepada {0}?', F.name) + (broken ? `<br><br><span class="neg">${T('Ini melanggar janji kita: Keandalan {0}.', TRUST.war[broken])}</span>` : '') + (kin ? `<br><br><span class="neg">${T('Mereka besan kita: Keandalan {0}, Wibawa {1}, dan ikatan pernikahan putus.', TRUST.war.marriage, MARRY.betray)}</span>` : ''), T('Nyatakan perang'))) { D.declareWar(s, me, f); ui.warSound(F.name); }
      }, 'btn-danger');
    }
    box.append(acts); return box;
  }
  function pacts(f) {
    const out = [], kind = D.allianceKind(s, me, f);
    if (kind) out.push(L(ITEMS[kind === 'def' ? 'defall' : 'alliance'].name)); if (R.trading(s, me, f)) out.push(L(ITEMS.trade.name));
    if (D.napOf(s, me, f)) out.push(T('{0} ({1} giliran lagi)', L(ITEMS.nap.name), s.naps[[me, f].sort().join('|')] - s.turn));
    const m = R.inLaws(s, me, f); if (m) out.push(T('{0} ({1} giliran lagi)', L(ITEMS.marriage.name), MARRY.turns - (s.turn - m.since))); if (R.claimOn(s, me, f)) out.push(T('Klaim kita atas takhta mereka ({0} giliran lagi)', s.claims[me + '>' + f] - s.turn)); if (R.claimOn(s, f, me)) out.push(T('Klaim mereka atas takhta kita ({0} giliran lagi)', s.claims[f + '>' + me] - s.turn));
    if (s.access[f + '>' + me]) out.push(T('Kita boleh melewati tanah mereka')); if (s.access[me + '>' + f]) out.push(T('Mereka boleh melewati tanah kita'));
    for (const p of s.payments) if ([p.from, p.to].includes(f) && [p.from, p.to].includes(me)) out.push(T('{0} emas per giliran ({1} giliran lagi)', p.to === me ? '+' + p.n : '−' + p.n, p.left));
    for (const p of s.resDeals) if ([p.from, p.to].includes(f) && [p.from, p.to].includes(me)) out.push(T('{0} ({1} giliran lagi)', RESOURCES[p.res].name, p.left));
    const t = D.truceUntil(s, me, f); if (t > s.turn) out.push(T('Gencatan senjata ({0} giliran lagi)', t - s.turn)); return out;
  }
  // ---------- the bargaining table ----------
  function table() {
    const f = cur, F = FACTIONS[f], ev = D.dealValue(s, deal), empty = !deal.items.length, no = !!ev.blocked, box = el('div', { class: 'bargain' });
    const has = (k, by) => deal.items.find(x => x.k === k && x.by === by), drop = it => { deal.items = deal.items.filter(x => x !== it); draw(); }, put = it => { deal.items.push(it); draw(); };
    const both = Object.keys(ITEMS).filter(k => ITEMS[k].both);
    const chip = (k, by) => { const it = { k, ...(by ? { by } : {}) }, on = has(k, by), why = on ? null : D.blocked(s, deal, it); return why && why !== T('Emas tidak cukup') ? null : el('button', { class: 'dchip' + (on ? ' on' : ''), title: L(ITEMS[k].desc), onclick: () => { audio.play('ui_click'); if (on) return drop(on); if (k === 'alliance' || k === 'defall' || k === 'nap') deal.items = deal.items.filter(x => !['alliance', 'defall', 'nap'].includes(x.k)); if (k === 'peace' || k === 'vassal') deal.items = deal.items.filter(x => x.k !== (k === 'peace' ? 'vassal' : 'peace')); put(it); }, html: uiIcon(ITEMS[k].icon, 16) + `<span>${L(ITEMS[k].name)}</span>` }); };
    const side = (by, title) => {
      const o = by === me ? f : me, col = el('div', { class: 'bside', style: { '--c': FACTIONS[by].color } }, el('h4', {}, title), el('div', { class: 'dim' }, T('Kas: {0} emas', fmt(s.factions[by].gold))));
      const chips = ['access', 'vassal', 'tribute'].map(k => chip(k, by)).filter(Boolean); if (chips.length) col.append(el('div', { class: 'dchips' }, ...chips));
      for (const k of ['gold', 'goldTurn']) {
        const it = has(k, by), step = ITEMS[k].amount, set = n => { n = Math.max(0, k === 'gold' ? Math.min(n, Math.floor(s.factions[by].gold / 50) * 50) : n); const other = has(k, o); if (other) deal.items = deal.items.filter(x => x !== other); if (!n) return it ? drop(it) : draw(); if (it) { it.n = n; draw(); } else put({ k, by, n }); };
        col.append(el('div', { class: 'bgold' }, el('span', { html: uiIcon('gold', 18) }), el('span', { class: 'grow' }, k === 'gold' ? T('Emas sekarang') : T('Emas per giliran')), el('button', { class: 'small', disabled: !it, onclick: () => set((it?.n || 0) - step), 'aria-label': T('Kurangi') }, '−'), el('b', { class: 'num' }, fmt(it?.n || 0)), el('button', { class: 'small', onclick: () => set((it?.n || 0) + step), 'aria-label': T('Tambah') }, '+')));
      }
      const adder = (k, label, opts, make) => {
        const mine = deal.items.filter(x => x.k === k && x.by === by);
        for (const it of mine) col.append(el('button', { class: 'deal-item rm', title: T('Klik untuk membatalkan'), onclick: () => drop(it) }, el('span', { html: uiIcon(ITEMS[k].icon, 16) }), el('span', { class: 'grow' }, itemText(it)), '×'));
        const free = opts.filter(v => !mine.some(x => (x.p || x.r) === v) && !D.blocked(s, { ...deal, items: [...deal.items, make(v)] }, make(v))); if (!free.length || mine.length >= ITEMS[k].max) return;
        const sel = el('select', { 'aria-label': label }, el('option', { value: '' }, label), ...free.map(v => el('option', { value: v }, k === 'prov' ? T('{0} (tingkat {1})', PROV[v].name, s.provinces[v].level) : RESOURCES[v].name)));
        sel.addEventListener('change', () => { if (sel.value) put(make(sel.value)); }); col.append(sel);
      };
      adder('prov', T('Tambah provinsi'), R.ownedProvinces(s, by), v => ({ k: 'prov', by, p: v })); adder('res', T('Tambah sumber daya'), [...R.ownRes(s, by)], v => ({ k: 'res', by, r: v }));
      return col;
    };
    const mid = both.map(k => chip(k)).filter(Boolean);
    box.append(el('h3', {}, el('span', { class: 'emb', style: { '--c': F.color } }, F.name[0]), T('Berunding dengan {0}', F.name)),
      R.atWar(s, me, f) && !deal.items.some(x => x.k === 'peace' || x.k === 'vassal') ? el('div', { class: 'warn' }, T('Kita sedang berperang. Kesepakatan harus memuat perdamaian.')) : '');
    const bal = empty || no ? null : D.goldToBalance(s, deal);
    const buttons = el('div', { class: 'diplo-acts' },
      el('button', { class: 'btn-primary', disabled: !ev.ok || empty, onclick: () => sign1(deal) }, T('Tanda tangani')),
      bal ? el('button', { title: T('Mengisi emas sampai nilainya tepat di atas 0.'), onclick: () => { deal.items = deal.items.filter(x => x.k !== 'gold'); put({ k: 'gold', by: bal > 0 ? me : f, n: Math.abs(bal) }); } }, bal > 0 ? T('Seimbangkan: bayar {0} emas', fmt(bal)) : T('Seimbangkan: minta {0} emas', fmt(-bal))) : null,
      el('button', { disabled: empty, onclick: () => { deal.items = []; draw(); } }, T('Kosongkan')));
    const n = empty || no ? 0 : ev.score;
    box.append(el('div', { class: 'dvalue ' + (empty ? '' : ev.ok ? 'ok' : 'bad') }, el('div', { class: 'dv-h' }, el('b', { class: 'dv-n' }, empty ? '0' : no ? '✕' : sign(n)), el('div', {}, el('b', {}, T('Nilai Kesepakatan')), el('div', { class: 'dim' }, empty ? T('Pilih apa yang ditawarkan dan diminta.') : no ? T('Tidak bisa ditandatangani.') + ' ' + (ev.reasons[0]?.[0] || '') : ev.ok ? T('{0} setuju: nilainya 0 atau lebih.', F.name) : T('{0} menolak: nilainya masih di bawah 0.', F.name)))),
      el('div', { class: 'dv-bar' }, el('i', { style: n < 0 ? { right: '50%', width: clamp(-n, 0, 50) + '%' } : { left: '50%', width: clamp(n, 0, 50) + '%' } })),
      buttons));
    box.append(mid.length ? el('div', { class: 'dchips mid' }, ...mid) : '', el('div', { class: 'bsides' }, side(me, T('Kita memberi')), side(f, T('Mereka memberi'))));
    if (!empty) box.append(el('div', { class: 'breakdown' }, el('h4', {}, T('Rincian')), ...reasonRows(ev.reasons)));
    return box;
  }
  function sign1(d) {
    const r = D.propose(s, d); toast(r.ok ? T('Kesepakatan dengan {0} ditandatangani.', FACTIONS[d.to].name) : T('{0} menolak.', FACTIONS[d.to].name), r.ok ? 'good' : 'bad'); audio.play(r.ok ? 'coin' : 'ui_error');
    deal = { from: me, to: cur, items: [] }; redraw();
  }
  // ---------- Quick Deal ----------
  function quick() {
    let rows = D.quickDeals(s, me); const good = r => r.cells.filter(c => c.ev?.ok).length; if (willing) rows = rows.filter(good);
    rows.sort((a, b) => good(b) - good(a) || nbs.has(b.to) - nbs.has(a.to));
    const cell = (to, c) => {
      if (!c.ev) return el('td', { class: 'none', title: c.why || (c.war ? T('Sedang berperang') : '') }, '–');
      return el('td', {}, el('button', { class: 'qcell ' + (c.ev.ok ? 'ok' : 'no'), title: `${L(ITEMS[c.k].name)}, ${FACTIONS[to].name}\n${c.ev.reasons.map(([t, v]) => `${t}: ${sign(v)}`).join('\n')}\n\n${c.ev.ok ? T('Klik untuk menandatangani sekarang.') : T('Klik untuk membukanya di meja runding.')}`, onclick: () => { const d = D.single(c.k, me, to); if (c.ev.ok) sign1(d); else { cur = to; deal = d; tab = 'runding'; draw(); } } }, sign(c.ev.score)));
    };
    const label = el('label', { class: 'set-check' }, el('input', { type: 'checkbox', checked: willing || null, onchange: e => { willing = e.target.checked; draw(); } }), T('Hanya kerajaan yang mau menandatangani sesuatu'));
    return el('div', {}, el('p', { class: 'dim' }, T('Angka hijau langsung ditandatangani dengan sekali klik. Angka merah menunjukkan berapa yang kurang, dan membuka meja runding. Untuk vassal, merekalah yang tunduk kepada kita.')), label,
      rows.length ? el('div', { class: 'quick-wrap' }, el('table', { class: 'quick' }, el('thead', {}, el('tr', {}, el('th', {}, T('Kerajaan')), ...QUICK.map(k => el('th', { title: L(ITEMS[k].desc) }, el('span', { html: uiIcon(ITEMS[k].icon, 18) }), el('small', {}, L(ITEMS[k].name)))))),
        el('tbody', {}, ...rows.map(r => el('tr', {}, el('td', { class: 'qn', style: { '--c': FACTIONS[r.to].color }, onclick: () => { pick(r.to); tab = 'negeri'; draw(); } }, el('div', {}, el('i'), el('span', {}, FACTIONS[r.to].name), el('small', {}, sign(D.relation(s, r.to, me))))), ...r.cells.map(c => cell(r.to, c))))))) : el('p', {}, T('Saat ini tidak ada yang mau menandatangani apa pun.')));
  }
  draw();
  modal({ title: T('Diplomasi'), body: wrap, wide: true, buttons: [{ text: T('Tutup'), primary: true }] }).then(() => ui.refresh());
}
