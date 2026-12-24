//! Simulasi MANDALA. Tidak mengenal layar, jam, atau browser: seed dan perintah yang sama selalu memberi hasil yang sama,
//! di komputer mana pun dan baik sebagai kode asli maupun WebAssembly. Kontrak: docs/architecture/engine-3d.md

pub mod battle_sim;
pub mod campaign_sim;
pub mod combat;
pub mod grid;
pub mod math;
pub mod render_buf;
pub mod rng;
pub mod theatre;

#[cfg(target_arch = "wasm32")]
mod wasm;
#[cfg(target_arch = "wasm32")]
mod wasm_map;
#[cfg(target_arch = "wasm32")]
mod wasm_theatre;
