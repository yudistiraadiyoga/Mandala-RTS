// Menyalin berkas Three.js yang dipakai game dari node_modules/ ke game/vendor/three/ (tidak masuk Git).
// Game tidak memakai bundler: browser memuat berkas ini lewat import map di game/3d.html.
// Pakai: npm ci && npm run vendor
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const from = new URL('../node_modules/three/', import.meta.url), to = new URL('../game/vendor/three/', import.meta.url);
if (!fs.existsSync(from)) { console.error('node_modules/three belum ada. Jalankan npm ci dulu.'); process.exit(1); }
fs.rmSync(to, { recursive: true, force: true }); fs.mkdirSync(to, { recursive: true });
for (const [a, b] of [['build/three.module.js', 'three.module.js'], ['build/three.core.js', 'three.core.js'], ['LICENSE', 'LICENSE'],
  ...['loaders/GLTFLoader.js', 'libs/meshopt_decoder.module.js', 'utils/BufferGeometryUtils.js', 'utils/SkeletonUtils.js'].map(p => ['examples/jsm/' + p, 'addons/' + p])]) {
  fs.mkdirSync(new URL('.', new URL(b, to)), { recursive: true }); fs.copyFileSync(new URL(a, from), new URL(b, to));
}
console.log(`three ${JSON.parse(fs.readFileSync(new URL('package.json', from), 'utf8')).version} -> ${fileURLToPath(to)}`);
