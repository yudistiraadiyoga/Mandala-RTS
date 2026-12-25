//! Laga uji. Dipakai `3d.html` untuk mengukur kelancaran dan melihat prajurit tanpa membuka kampanye, dan oleh `npm run bench:3d`.
//! Permainan tidak memakainya: pertempuran sungguhan diputuskan game/src/battle/sim.js dan digambar `theatre`. Lihat ADR-003.
//! `formulas` dan `morale` meniru game/src/battle/combat-math.js dan morale.js; tests/sim3d/test_combat3d.mjs menjaga keduanya sama.

pub mod army;
pub mod battle;
mod fight;
pub mod formulas;
pub mod morale;
pub mod setup;
