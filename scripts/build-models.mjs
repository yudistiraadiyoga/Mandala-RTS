// Membangun prajurit, benteng, kapal, potret, dan tekstur 3D dengan Blender ke game/assets/models/. Hasilnya masuk Git, jadi pemain dan CI tidak butuh Blender.
// Pakai: npm run build:models [-- potret]   Blender dicari di BLENDER, lalu MANDALA_TOOLS/blender, lalu PATH.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allFaces } from '../game/src/data/portraits.js';

const root = fileURLToPath(new URL('..', import.meta.url)), tools = process.env.MANDALA_TOOLS;
const local = tools && ['blender.exe', 'blender'].map(f => path.join(tools, 'blender', f)).find(f => fs.existsSync(f)), blender = process.env.BLENDER || local || 'blender';
const KIT = ['prajurit', 'kepala', 'gerak', 'wajah'], FACES = ['potret', 'lukisan'], FORT = ['benteng', 'benteng-bahan'], all = ['bahan', ...KIT, ...FACES, 'peta', ...FORT, 'kapal'], want = process.argv.slice(2), bad = want.find(w => !all.includes(w));
if (bad) { console.error(`Tidak dikenal: ${bad}. Pilihan: ${all.join(', ')}`); process.exit(1); }
// Alamat lengkap: Blender di Linux membaca folder kerja dari variabel PWD, bukan dari `cwd`.
const list = path.join(os.tmpdir(), 'mandala-wajah.json'); fs.writeFileSync(list, JSON.stringify(allFaces())); // siapa saja yang dilukis, dari game/src/data/portraits.js
for (const name of want.length ? want : all) {
  const r = spawnSync(blender, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', `${root}tools/blender/${name === 'peta' ? 'build_map' : name === 'kapal' ? 'build_ships' : KIT.includes(name) ? 'build_kit' : FORT.includes(name) ? 'build_siege' : FACES.includes(name) ? 'build_faces' : 'common'}.py`, '--', ...(name === 'peta' ? [] : [name]), `${root}game/assets/models`, ...(FACES.includes(name) ? [list] : [])], { cwd: root, encoding: 'utf8' });
  if (r.error) { console.error(`Blender tidak bisa dijalankan (${blender}): ${r.error.message}`); process.exit(1); }
  console.log(r.stdout.split('\n').filter(l => l.startsWith('[')).join('\n'));
  if (r.status) { console.error(r.stdout.slice(-2000) + r.stderr); process.exit(r.status); }
}
