// Agents on screen: hiring in a province, the panel of a chosen agent with the chance of every act, and the list of agents in a province.
import { apBar } from './map3d-ui.js';
import { PROV } from '../core/world.js';
import { FACTIONS } from '../data/factions.js';
import { AGENTS, KINDS, ACTIONS, AGENT_RULES } from '../data/agents.js';
import { portrait } from './portrait-ui.js';
import * as A from '../core/agents.js';
import { uiIcon } from './icons.js';
import { toast, confirmDanger } from './modal.js';
import { audio } from '../audio.js';
import { el, fmt, sign } from '../core/util.js';
import { T, L, msgText } from '../i18n/index.js';

export const agentLine = a => `${a.name} · ${L(AGENTS[a.kind].name)}`;
export function agentRows(ui, pid) {
  const list = A.agentsIn(ui.s, pid).filter(a => A.agentSeen(ui.s, ui.me, a)); if (!list.length) return null;
  return el('div', { class: 'sp-armies' }, el('div', { class: 'sec' }, T('Agen di sini')), ...list.map(a => el('button', { class: 'army-row', style: { '--c': FACTIONS[a.faction].color }, onclick: () => ui.selectAgent(a.id) }, el('i'), el('span', { html: uiIcon(AGENTS[a.kind].icon, 18) }), el('span', {}, a.name), el('span', { class: 'dim' }, a.faction === ui.me ? L(AGENTS[a.kind].name) : `${L(AGENTS[a.kind].name)}, ${FACTIONS[a.faction].name}`))));
}
export function hirePanel(ui, body, pid) {
  const s = ui.s; body.append(el('div', { class: 'dim', style: { marginBottom: '8px' } }, T('Agen berjalan sampai {0} provinsi per giliran di negeri mana pun dan bertindak sekali per giliran. Jumlahnya dibatasi bangunan dan teknologi.', AGENT_RULES.range)));
  const list = el('div', { class: 'blist' });
  for (const k of KINDS) {
    const X = AGENTS[k], i = A.hireInfo(s, ui.me, k);
    list.append(el('button', { class: 'opt' + (i.reason ? ' off' : ''), title: `${L(X.desc)}\n\n${quotaTip(k)}${i.reason ? '\n' + i.reason : ''}`, onclick: () => { if (i.reason) return; const a = A.hire(s, ui.me, k, pid); if (a) { audio.play('recruit'); toast(T('{0} siap bertugas mulai giliran depan.', agentLine(a))); ui.refresh(); } } },
      el('span', { html: uiIcon(X.icon, 26) }), el('span', { class: 'nm' }, L(X.name), el('small', {}, T('{0} dari {1}', i.have, i.max))), el('span', { class: 'cost' }, el('b', {}, fmt(X.cost)), el('small', {}, X.upkeep ? T('gaji {0}', X.upkeep) : T('tanpa gaji'))), i.reason ? el('small', { class: 'why' }, i.reason) : null));
  }
  body.append(list);
  const mine = A.agentsOf(s, ui.me); if (mine.length) body.append(el('div', { class: 'sec' }, T('Semua agen kita')), ...mine.map(a => el('button', { class: 'army-row', style: { '--c': FACTIONS[ui.me].color }, onclick: () => { ui.selectAgent(a.id); ui.map.centerOn(a.prov); } }, el('i'), el('span', { html: uiIcon(AGENTS[a.kind].icon, 18) }), el('span', {}, a.name), el('span', { class: 'dim' }, PROV[a.prov].name))));
}
function quotaTip(k) {
  const q = AGENTS[k].quota; return T('Kuota: {0}, +1 tiap {1} tingkat {2}, +1 dengan {3}, paling banyak {4}.', q.base, q.per, q.bld.map(b => A.bldName(b)).join(' / '), q.tech.map(t => A.techName(t)).join(', '), q.max);
}
// The bottom panel for a chosen agent.
export function agentPanel(ui, p, a) {
  const s = ui.s, X = AGENTS[a.kind], F = FACTIONS[a.faction], mine = a.faction === ui.me;
  p.append(el('div', { class: 'ap-head', style: { '--c': F.color } }, portrait(a, { size: 64 }), el('span', { class: 'gname' }, a.name), el('span', { html: uiIcon(X.icon, 22) }), el('span', { class: 'meta', title: L(X.desc) }, `${L(X.name)}, ${F.name}, ${PROV[a.prov].name}`),
    mine ? el('span', { class: 'moves', title: T('Kecakapan naik dengan pengalaman. Tiap tingkat menambah peluang {0}%.', AGENT_RULES.skill) }, T('Kecakapan'), ...Array.from({ length: AGENT_RULES.maxSkill }, (_, i) => el('i', { class: i < a.skill ? 'on' : '' }))) : null,
    mine && ui.is3d ? apBar(a) : mine ? el('span', { class: 'moves', title: T('Langkah tersisa giliran ini') }, T('Langkah'), ...Array.from({ length: AGENT_RULES.range }, (_, i) => el('i', { class: i < a.moves ? 'on' : '' }))) : null,
    el('button', { class: 'x', title: T('Tutup (Esc)'), onclick: () => ui.clearSelection(), html: uiIcon('close', 16) })));
  if (!mine) { p.append(el('div', { class: 'dim' }, L(X.desc))); return; }
  const acts = el('div', { class: 'agent-acts' });
  for (const k in ACTIONS) if (ACTIONS[k].kind === a.kind) {
    const C = ACTIONS[k], why = A.actBlock(s, a, k), c = why ? null : A.chance(s, a, k);
    acts.append(el('button', { class: 'agent-act', disabled: !!why, title: L(C.desc) + (c ? '\n\n' + c.parts.map(([t, v]) => `${t}: ${sign(v)}`).join('\n') : ''), onclick: () => {
      const r = A.perform(s, a, k); toast(r.reason || msgText(r.msg), r.ok ? 'good' : 'bad'); audio.play(r.ok ? 'notify' : 'ui_error'); if (!s.agents[a.id]) ui.clearSelection(); else ui.selectAgent(a.id); ui.refresh();
    } }, el('span', { html: uiIcon(C.icon, 22) }), el('span', { class: 'nm' }, el('b', {}, L(C.name)), el('small', {}, why || L(C.desc))), c ? el('b', { class: 'pct ' + (c.value >= 60 ? 'pos' : c.value < 35 ? 'neg' : '') }, c.value + '%') : null));
  }
  p.append(acts, el('div', { class: 'ap-actions' }, el('button', { class: 'small btn-danger', onclick: async () => { if (await confirmDanger(T('Berhentikan agen?'), T('{0} akan pulang dan tidak kembali.', a.name), T('Berhentikan'))) { A.dismissAgent(s, a.id); ui.clearSelection(); ui.refresh(); } } }, T('Berhentikan')), el('span', { class: 'dim' }, a.moves > 0 ? T('Klik kanan provinsi tujuan untuk berjalan.') : a.acted === s.turn ? T('Sudah bertindak giliran ini.') : T('Langkah habis giliran ini.'))));
}
