// Menyiapkan pertempuran 3D sebelum layarnya dibuka: simulasi, panggung Rust, model prajurit, dan bangunan.
import { battleOf } from '../battle/view.js';
import { loadSim } from '../render3d/bridge.js';
import { TheatreBridge } from '../render3d/theatre.js';
import { loadKinds } from '../render3d/kit.js';
import { loadPieces } from '../campaign3d/pieces.js';
import { loadFort, loadShapes, loadStone } from './fort.js';
import { BattleView3D } from './view3d.js';

let pieces = null;
export async function loadBattle3D(setup) {
  const sim = battleOf(setup), [memory, town, fort] = await Promise.all([loadSim(), pieces ||= loadPieces().catch(e => { pieces = null; throw e; }), sim.T.town ? loadFort() : null]);
  const bridge = new TheatreBridge(memory, sim, { colors: setup.sides.map(s => s.color), seed: setup.seed >>> 0 || 1 });
  try { return { sim, bridge, kinds: await loadKinds(bridge.kinds), pieces: town, fort, View: BattleView3D }; } catch (e) { bridge.dispose(); throw e; }
}
// Pertempuran laut: kapal, bahan, dan awaknya. Tidak butuh panggung Rust.
export async function loadSea3D(setup) {
  const [{ NavalSim }, { Sea3D }, ships, stone, men] = await Promise.all([import('../battle/naval.js'), import('./sea3d.js'), loadShapes('kapal.glb'), loadStone(), pieces ||= loadPieces().catch(e => { pieces = null; throw e; })]);
  return { sim: new NavalSim(setup), ships: { ...ships, ...stone }, pieces: men, Scene: Sea3D };
}
