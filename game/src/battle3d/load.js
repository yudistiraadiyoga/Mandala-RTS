// Menyiapkan pertempuran 3D sebelum layarnya dibuka: simulasi, panggung Rust, model prajurit, dan bangunan.
import { battleOf } from '../battle/view.js';
import { loadSim } from '../render3d/bridge.js';
import { TheatreBridge } from '../render3d/theatre.js';
import { loadKinds } from '../render3d/kit.js';
import { loadPieces } from '../campaign3d/pieces.js';
import { BattleView3D } from './view3d.js';

let pieces = null;
export async function loadBattle3D(setup) {
  const sim = battleOf(setup), [memory, town] = await Promise.all([loadSim(), pieces ||= loadPieces().catch(e => { pieces = null; throw e; })]);
  const bridge = new TheatreBridge(memory, sim, { colors: setup.sides.map(s => s.color), seed: setup.seed >>> 0 || 1 });
  try { return { sim, bridge, kinds: await loadKinds(bridge.kinds), pieces: town, View: BattleView3D }; } catch (e) { bridge.dispose(); throw e; }
}
