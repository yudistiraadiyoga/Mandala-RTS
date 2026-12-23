// Membangun crates/mandala-sim menjadi game/wasm/ (tidak masuk Git). Butuh Rust dan wasm-pack.
// Pakai: npm run build:wasm      Tool di luar PATH: isi MANDALA_TOOLS dengan folder berisi cargo/, rustup/, dan bin/.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), OUT = path.join(ROOT, 'game', 'wasm');
export function toolEnv() {
  const dir = process.env.MANDALA_TOOLS, env = { ...process.env };
  if (!dir) return env;
  const key = Object.keys(env).find(k => k.toUpperCase() === 'PATH') || 'PATH';
  env[key] = [path.join(dir, 'cargo', 'bin'), path.join(dir, 'bin'), env[key]].join(path.delimiter);
  return { ...env, CARGO_HOME: path.join(dir, 'cargo'), RUSTUP_HOME: path.join(dir, 'rustup') };
}
const r = spawnSync('wasm-pack', ['build', path.join(ROOT, 'crates', 'mandala-sim'), '--release', '--target', 'web', '--no-typescript', '--no-pack', '--out-dir', OUT, '--out-name', 'mandala_sim'], { stdio: 'inherit', env: toolEnv() });
if (r.error) { console.error(`wasm-pack tidak bisa dijalankan (${r.error.code}). Cara memasang: docs/architecture/engine-3d.md`); process.exit(1); }
if (r.status) process.exit(r.status);
fs.rmSync(path.join(OUT, '.gitignore'), { force: true });
console.log(`game/wasm/mandala_sim_bg.wasm: ${(fs.statSync(path.join(OUT, 'mandala_sim_bg.wasm')).size / 1024).toFixed(0)} kB`);
