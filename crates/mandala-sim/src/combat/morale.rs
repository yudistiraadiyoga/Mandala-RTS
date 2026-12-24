//! Moral unit: rata-rata bergulir dari semua yang mengangkat atau menakuti pasukan. Dipindah dari game/src/battle/morale.js.
//! Kota, pesisir, bukit, dan panglima belum ada di medan 3D, jadi alasan itu belum dihitung.

/// Keadaan satu unit pada saat ditimbang.
#[derive(Clone, Copy, Debug, Default)]
pub struct Scene {
    /// Moral dasar unit, sudah dikurangi `rally_loss` tiap kali dihimpun kembali.
    pub base: f32,
    pub doctrine: f32,
    /// Kedua sayap dijaga kawan.
    pub secure: bool,
    /// Jumlah unit lawan dan kawan yang kabur di dekatnya.
    pub enemy_routs: u32,
    pub friend_routs: u32,
    pub men: f32,
    pub start_men: f32,
    /// Bagian prajurit yang gugur baru-baru ini; meluruh 10% per detik.
    pub recent_loss: f32,
    pub shock: f32,
    /// Pengurangan moral karena kelelahan.
    pub tired: f32,
    pub engaged: bool,
    pub dealt: f32,
    pub taken: f32,
    pub flanked: bool,
    pub rear: bool,
    /// Bagian kekuatan seluruh pasukan yang sudah hilang.
    pub army_loss: f32,
}

/// Nilai yang dituju moral. Sama dengan jumlah `moraleReasons()` di JavaScript.
pub fn target(s: &Scene) -> f32 {
    let mut m = s.base + 6.0;
    if s.doctrine > 0.5 {
        m += s.doctrine;
    }
    if s.secure {
        m += 5.0;
    }
    if s.enemy_routs > 0 {
        m += (4.0 + s.enemy_routs as f32 * 2.0).min(9.0);
    }
    if s.friend_routs > 0 {
        m -= (s.friend_routs as f32 * 5.0).min(20.0);
    }
    m -= (1.0 - s.men / s.start_men.max(1.0)) * 46.0;
    if s.recent_loss > 0.02 {
        m -= (s.recent_loss * 60.0 + (s.recent_loss - 0.15).max(0.0) * 120.0).min(40.0);
    }
    if s.shock > 0.5 {
        m -= s.shock;
    }
    m += s.tired;
    if s.engaged {
        let (k, all) = (s.dealt - s.taken, s.dealt + s.taken);
        if all > 3.0 {
            if k > all * 0.2 {
                m += (4.0 + k * 0.4).min(8.0);
            } else if k < -all * 0.2 {
                m -= (4.0 - k * 0.4).min(8.0);
            }
        }
    }
    if s.rear {
        m -= 20.0;
    } else if s.flanked {
        m -= 12.0;
    }
    if s.army_loss > 0.45 {
        m -= ((s.army_loss - 0.45) * 80.0).min(40.0);
    }
    m
}

#[cfg(test)]
mod tests {
    use super::*;

    const CALM: Scene = Scene {
        base: 50.0,
        doctrine: 0.0,
        secure: false,
        enemy_routs: 0,
        friend_routs: 0,
        men: 100.0,
        start_men: 100.0,
        recent_loss: 0.0,
        shock: 0.0,
        tired: 0.0,
        engaged: false,
        dealt: 0.0,
        taken: 0.0,
        flanked: false,
        rear: false,
        army_loss: 0.0,
    };

    #[test]
    fn hal_buruk_selalu_menurunkan_moral() {
        let calm = target(&CALM);
        assert_eq!(calm, 56.0);
        for bad in [
            Scene { men: 50.0, ..CALM },
            Scene { recent_loss: 0.2, ..CALM },
            Scene { flanked: true, ..CALM },
            Scene { rear: true, ..CALM },
            Scene { friend_routs: 2, ..CALM },
            Scene { army_loss: 0.7, ..CALM },
            Scene { shock: 9.0, ..CALM },
        ] {
            assert!(target(&bad) < calm, "{bad:?}");
        }
        assert!(target(&Scene { enemy_routs: 1, ..CALM }) > calm);
    }
}
