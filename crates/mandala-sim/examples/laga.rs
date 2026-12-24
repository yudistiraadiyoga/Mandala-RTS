//! Menjalankan banyak laga tanpa layar dan mencetak ringkasannya.
//! cargo run --release --example laga -- <jumlah seed> <unit per pihak> [jejak | berkas setup]
use mandala_sim::battle_sim::Battle;
use mandala_sim::combat::setup::Setup;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let get = |i: usize, d: u32| a.get(i).and_then(|v| v.parse().ok()).unwrap_or(d);
    let (seeds, units) = (get(1, 10), get(2, 1) as usize);
    let trace = a.get(3).is_some_and(|v| v == "jejak");
    let setup = a.get(3).filter(|v| *v != "jejak").map_or_else(Setup::sample, |p| {
        let text = std::fs::read_to_string(p).expect("berkas setup tidak terbaca");
        let v: Vec<f32> = text.split_whitespace().map(|w| w.parse().expect("bukan angka")).collect();
        Setup::from_slice(&v).expect("setup rusak")
    });
    for seed in 1..=seeds {
        let mut b = Battle::new(seed, units, setup.clone());
        let mut met = 0;
        while b.winner().is_none() && b.tick < 20 * 60 * 15 {
            b.step();
            if met == 0 && b.engaged() > 0 {
                met = b.tick;
            }
            if trace && b.tick.is_multiple_of(100) {
                println!("{:>5.0} s  hidup {:?}  berduel {}", b.tick as f32 * 0.05, b.alive(), b.engaged());
            }
        }
        let secs = (b.tick - met) as f32 * 0.05;
        println!("{seed} menang {} detik {secs:.1} hidup {:?}", b.winner().map_or(-1, i32::from), b.alive());
    }
}
