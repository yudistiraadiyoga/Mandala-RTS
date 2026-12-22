// Treasury check: after 160 turns no computer realm may sit on a pile of idle gold.
// Usage: node tests/sim/test_economy.mjs [turns]
import assert from 'node:assert/strict';
import { newGame } from '../../game/src/core/state.js';
import { endTurn } from '../../game/src/core/turn.js';
import { aiTurn, treasuryCap } from '../../game/src/core/ai.js';
import { autoResolve } from '../../game/src/core/military.js';
import { runEvents } from '../../game/src/core/events.js';
import * as R from '../../game/src/core/rules.js';

const turns = +(process.argv[2] || 160);
for (const [player, seed] of [['vijayanagara', 12345], ['ming', 777]]) {
  const s = newGame(player, { seed }); runEvents(s);
  const hooks = { battle: async b => autoResolve(s, b) };
  // if the realm of the player falls, the world goes on without a player
  while (s.turn < turns) { s.popups = []; s.offers = []; await aiTurn(s, s.player, hooks); await endTurn(s, hooks); if (!s.factions[s.player].alive) s.player = 'rebels'; s.defeated = false; }
  const alive = Object.keys(s.factions).filter(f => f !== 'rebels' && s.factions[f].alive);
  let worst = { x: 0 }, broke = 0;
  for (const f of alive) {
    const inc = R.factionIncome(s, f), gross = inc.prov + inc.trade + inc.tribute, gold = s.factions[f].gold;
    if (gold < 0) broke++;
    const x = gold / (treasuryCap(inc) + Math.max(0, inc.net)); if (x > worst.x) worst = { f, x, gold, gross: Math.round(gross) };
  }
  console.log(`${player} seed ${seed}: turn ${s.turn}, ${alive.length} realms, fullest treasury ${worst.f} ${worst.gold} gold on ${worst.gross} gross income, ${broke} in debt`);
  assert.ok(worst.x < 1.5, `${worst.f} hoards ${worst.gold} gold`);
  assert.ok(broke <= alive.length / 4, `${broke} realms in debt`);
}
console.log('economy ok');
