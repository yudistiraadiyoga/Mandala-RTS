// Menulis angka laga acuan dari game/src/data/ ke tests/setup.txt, supaya tes Rust memakai statistik yang sama dengan permainan.
// Jalankan setiap kali statistik Bhayangkara, samurai, kelelahan, atau moral berubah: npm run setup:3d
import fs from 'node:fs';
import { SAMPLE, battleSetup } from '../game/src/battle/setup3d.js';

fs.writeFileSync(new URL('../crates/mandala-sim/tests/setup.txt', import.meta.url), [...battleSetup(SAMPLE)].map(v => String(+v.toPrecision(7))).join('\n') + '\n');
