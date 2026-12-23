// Membangun prajurit, potret, dan tekstur 3D dengan Blender ke game/assets/models/. Hasilnya masuk Git, jadi pemain dan CI tidak butuh Blender.
// Pakai: npm run build:models [-- majapahit]   Blender dicari di BLENDER, lalu MANDALA_TOOLS/blender, lalu PATH.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), tools = process.env.MANDALA_TOOLS;
const local = tools && ['blender.exe', 'blender'].map(f => path.join(tools, 'blender', f)).find(f => fs.existsSync(f)), blender = process.env.BLENDER || local || 'blender';
const KIT = ['prajurit', 'kepala', 'gerak', 'wajah'], all = ['bahan', ...KIT, 'majapahit', 'ashikaga', 'peta'], want = process.argv.slice(2), bad = want.find(w => !all.includes(w));
if (bad) { console.error(`Tidak dikenal: ${bad}. Pilihan: ${all.join(', ')}`); process.exit(1); }
for (const name of want.length ? want : all) {
  const r = spawnSync(blender, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', `tools/blender/${name === 'peta' ? 'build_map' : KIT.includes(name) ? 'build_kit' : 'build_soldiers'}.py`, '--', ...(name === 'peta' ? [] : [name]), 'game/assets/models'], { cwd: root, encoding: 'utf8' });
  if (r.error) { console.error(`Blender tidak bisa dijalankan (${blender}): ${r.error.message}`); process.exit(1); }
  console.log(r.stdout.split('\n').filter(l => l.startsWith('[')).join('\n'));
  if (r.status) { console.error(r.stdout.slice(-2000) + r.stderr); process.exit(r.status); }
}
