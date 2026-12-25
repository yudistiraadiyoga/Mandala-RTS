//! Angka keseimbangan untuk satu laga. Sumbernya tetap game/src/data/; game/src/battle/setup3d.js menyusunnya menjadi satu
//! deret angka dengan urutan yang sama seperti struktur di bawah.

pub const FATIGUE_STEPS: usize = 6;
/// Panjang deret angka yang diterima `Setup::from_slice`.
pub const SETUP_LEN: usize = 2 * SIDE_LEN + 7 + 4 + FATIGUE_STEPS * 7;
const SIDE_LEN: usize = 25;

/// Bonus taktik pasukan untuk satu kelompok unit.
#[derive(Clone, Copy, Debug, Default)]
pub struct Bonus {
    pub atk: f32,
    pub def: f32,
    pub chg: f32,
    pub mor: f32,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Doctrine {
    None,
    /// Supit Urang: dua sayap maju menjepit, inti menahan.
    Supit,
    /// Garuda Nglayang: sayap terbentang lebar, inti kuat.
    Garuda,
    /// Tulughma: sayap memutar ke belakang barisan lawan.
    Tulughma,
    /// Tembok Perisai & Busur Silang.
    Busur,
    /// Serbuan Samurai & Yari: seluruh infanteri menyerbu serentak.
    Samurai,
}

#[derive(Clone, Copy, Debug)]
pub struct Side {
    /// Prajurit per unit.
    pub men: usize,
    pub atk: f32,
    pub def: f32,
    pub arm: f32,
    pub ap: f32,
    pub dmg: f32,
    /// Detik antara dua pukulan.
    pub every: f32,
    pub leth: f32,
    pub hp: f32,
    pub mor: f32,
    pub chg: f32,
    pub mass: f32,
    /// Bonus serang dan kerusakan melawan prajurit jalan kaki.
    pub vs_foot: f32,
    pub shield: bool,
    /// Senjata tebas berat: bisa memutus anggota tubuh pada gore Penuh. Hanya tampilan.
    pub cuts: bool,
    pub spear: bool,
    pub doctrine: Doctrine,
    pub wings: Bonus,
    pub centre: Bonus,
}

#[derive(Clone, Copy, Debug)]
pub struct MoraleRules {
    pub waver: f32,
    pub break_secs: f32,
    pub crash: f32,
    pub shatter: f32,
    pub roll_secs: f32,
    pub rally_loss: f32,
    pub max_routs: u32,
}

/// Kelelahan bertambah atau berkurang per detik.
#[derive(Clone, Copy, Debug)]
pub struct Tire {
    pub run: f32,
    pub fight: f32,
    pub walk: f32,
    pub rest: f32,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct FatigueStep {
    pub from: f32,
    pub spd: f32,
    pub atk: f32,
    pub def: f32,
    pub arm: f32,
    pub chg: f32,
    pub mor: f32,
}

#[derive(Clone, Debug)]
pub struct Setup {
    pub sides: [Side; 2],
    pub morale: MoraleRules,
    pub tire: Tire,
    pub fatigue: [FatigueStep; FATIGUE_STEPS],
}

impl Setup {
    /// Mengembalikan pesan galat bila panjang atau isinya tidak masuk akal.
    pub fn from_slice(v: &[f32]) -> Result<Setup, String> {
        if v.len() != SETUP_LEN {
            return Err(format!("setup berisi {} angka, seharusnya {SETUP_LEN}", v.len()));
        }
        if let Some(i) = v.iter().position(|x| !x.is_finite()) {
            return Err(format!("angka setup ke-{i} tidak sah"));
        }
        let mut it = v.iter().copied();
        let mut f = || it.next().unwrap_or(0.0);
        let side = |f: &mut dyn FnMut() -> f32| {
            let mut bonus = [Bonus::default(); 2];
            let s = Side {
                men: f() as usize,
                atk: f(),
                def: f(),
                arm: f(),
                ap: f(),
                dmg: f(),
                every: f(),
                leth: f(),
                hp: f(),
                mor: f(),
                chg: f(),
                mass: f(),
                vs_foot: f(),
                shield: f() > 0.0,
                cuts: f() > 0.0,
                spear: f() > 0.0,
                doctrine: match f() as u32 {
                    1 => Doctrine::Supit,
                    2 => Doctrine::Garuda,
                    3 => Doctrine::Tulughma,
                    4 => Doctrine::Busur,
                    5 => Doctrine::Samurai,
                    _ => Doctrine::None,
                },
                wings: Bonus::default(),
                centre: Bonus::default(),
            };
            for b in &mut bonus {
                *b = Bonus { atk: f(), def: f(), chg: f(), mor: f() };
            }
            Side { wings: bonus[0], centre: bonus[1], ..s }
        };
        let sides = [side(&mut f), side(&mut f)];
        let morale = MoraleRules {
            waver: f(),
            break_secs: f(),
            crash: f(),
            shatter: f(),
            roll_secs: f(),
            rally_loss: f(),
            max_routs: f() as u32,
        };
        let tire = Tire { run: f(), fight: f(), walk: f(), rest: f() };
        let mut fatigue = [FatigueStep::default(); FATIGUE_STEPS];
        for s in &mut fatigue {
            *s = FatigueStep { from: f(), spd: f(), atk: f(), def: f(), arm: f(), chg: f(), mor: f() };
        }
        if sides.iter().any(|s| s.men == 0 || s.every <= 0.0 || s.hp <= 0.0 || s.mass <= 0.0) || morale.roll_secs <= 0.0
        {
            return Err("jumlah prajurit, jeda pukulan, kesehatan, dan massa harus di atas nol".into());
        }
        Ok(Setup { sides, morale, tire, fatigue })
    }

    /// Laga acuan untuk tes: Bhayangkara lawan samurai naginata. Berkasnya ditulis `npm run setup:3d`.
    pub fn sample() -> Setup {
        let v: Vec<f32> =
            include_str!("../../tests/setup.txt").split_whitespace().filter_map(|w| w.parse().ok()).collect();
        Setup::from_slice(&v).expect("tests/setup.txt rusak; jalankan npm run setup:3d")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn setup_rusak_ditolak() {
        assert!(Setup::from_slice(&[1.0; 5]).is_err());
        assert!(Setup::from_slice(&[0.0; SETUP_LEN]).is_err());
        assert!(Setup::from_slice(&[f32::NAN; SETUP_LEN]).is_err());
    }

    #[test]
    fn laga_acuan_terbaca() {
        let s = Setup::sample();
        assert!(s.sides[0].shield && !s.sides[1].shield && s.sides[1].cuts);
        assert_eq!(s.sides[0].doctrine, Doctrine::Supit);
        assert!(s.fatigue[5].mor < 0.0 && s.morale.crash < 0.0);
    }
}
