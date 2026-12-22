// Headless AI-vs-AI campaign run: every faction (including the "player") is driven by the AI.
import { newGame } from '../../game/src/core/state.js';
import { endTurn, victoryProgress } from '../../game/src/core/turn.js';
import { aiTurn } from '../../game/src/core/ai.js';
import { autoResolve } from '../../game/src/core/military.js';
import { runEvents } from '../../game/src/core/events.js';
import * as R from '../../game/src/core/rules.js';
import { FACTIONS } from '../../game/src/data/factions.js';
import { msgText } from '../../game/src/i18n/index.js';

const player = process.argv[2] || 'majapahit';
const turns = +(process.argv[3] || 60);
const seed = +(process.argv[4] || 12345);
const s = newGame(player, { seed });
runEvents(s);
let battles = 0;
const hooks = { battle: async b => { battles++; return autoResolve(s, b); } };
const t0 = Date.now();
for (let t = 0; t < turns; t++) {
  s.popups = []; s.offers = [];
  await aiTurn(s, player, hooks);
  await endTurn(s, hooks);
  if (s.defeated) { console.log('player defeated at turn', s.turn); break; }
}
const dt = Date.now() - t0;
const alive = Object.keys(s.factions).filter(f => s.factions[f].alive);
const rows = alive.filter(f => FACTIONS[f].playable || FACTIONS[f].event).map(f => [f, R.ownedProvinces(s, f).length, Math.round(s.factions[f].gold), R.factionArmies(s, f).length, Math.round(s.factions[f].wibawa), s.factions[f].techs.length, Math.round(R.factionIncome(s, f).net)]);
console.log(`turns=${s.turn} battles=${battles} ms=${dt} (${(dt / turns).toFixed(0)} ms/turn) alive=${alive.length} wars=${Object.keys(s.wars).length} armies=${Object.keys(s.armies).length}`);
console.log('faction provs gold armies wibawa techs net');
for (const r of rows.sort((a, b) => b[1] - a[1])) console.log(r.join(' '));
console.log('rebel provinces', R.ownedProvinces(s, 'rebels').length, 'vassals', Object.keys(s.vassals).length, 'trade', Object.keys(s.trade).length);
console.log('victory', JSON.stringify(victoryProgress(s)));
console.log(s.log.slice(-8).map(l => l.msg ? msgText(l.msg) : l.text).join('\n'));
