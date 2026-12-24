//! Aturan tiruan: dua unit berbentuk balok yang bertemu, menembak, dan kehilangan orang menurut jadwal.

use super::*;
use crate::render_buf::{Cast, LodLimits, RenderBuf};

/// [prajurit, pihak, himpunan, perisai, mata senjata, peluru, meriam]
#[allow(clippy::too_many_arguments)] // urutannya sama dengan baris yang dibuat
fn row(
    men: usize,
    side: usize,
    kind: usize,
    set: u8,
    shield: bool,
    blade: u8,
    shot: i8,
    guns: usize,
) -> [f32; UNIT_SETUP] {
    [
        men as f32,
        side as f32,
        kind as f32,
        f32::from(set),
        f32::from(u8::from(shield)),
        f32::from(blade),
        f32::from(shot),
        guns as f32,
        if guns > 0 { 9.0 } else { 0.0 },
        f32::from(if guns > 0 { set::CANNON } else { 0 }),
    ]
}

struct Rules {
    th: Theatre,
    /// Titik tengah tiap unit dan arah hadapnya.
    at: Vec<(f32, f32)>,
    alive: Vec<bool>,
    cues: usize,
}

impl Rules {
    fn new(rows: &[[f32; UNIT_SETUP]], gap: f32) -> Self {
        let ground = Ground::flat(160.0, 120.0);
        let th = Theatre::new(3, &rows.concat(), ground).unwrap();
        let mut n = [0.0f32; 2];
        let at = rows
            .iter()
            .map(|r| {
                let s = r[1] as usize;
                n[s] += 1.0;
                ((n[s] - 1.0) * 24.0, if s == 0 { gap * 0.5 } else { -gap * 0.5 })
            })
            .collect();
        let alive = vec![true; th.men];
        let mut r = Rules { th, at, alive, cues: 0 };
        for k in 0..rows.len() {
            r.unit(k, 0.0, -1, -1, 9.0);
        }
        r.pose();
        r.th.step(0, true);
        r
    }
    fn unit(&mut self, k: usize, state: f32, foe: i32, target: i32, reload: f32) {
        self.th.unit_in[k * UNIT_IN..][..5].copy_from_slice(&[state, foe as f32, target as f32, reload, 0.0]);
    }
    fn pose(&mut self) {
        for (k, t) in self.th.troops.clone().iter().enumerate() {
            let (cx, cz) = self.at[k];
            let (wide, step) = if t.beast() {
                (5, 4.0)
            } else if t.mounted() {
                (12, 1.7)
            } else {
                (20, 1.0)
            };
            let back = if t.side == 0 { 1.0 } else { -1.0 };
            for m in 0..t.men {
                if self.alive[t.first + m] {
                    let (f, r) = ((m % wide) as f32 - wide as f32 * 0.5, (m / wide) as f32);
                    let p = [cx + f * step, cz + back * r * step, if t.side == 0 { PI } else { 0.0 }];
                    self.th.man_in[(t.first + m) * MAN_IN..][..MAN_IN].copy_from_slice(&p);
                }
            }
            for g in 0..t.guns {
                let p = [cx + g as f32 * 4.0, cz + back, if t.side == 0 { PI } else { 0.0 }];
                self.th.man_in[(t.gun_first + g) * MAN_IN..][..MAN_IN].copy_from_slice(&p);
            }
        }
    }
    fn cue(&mut self, q: [f32; CUE]) {
        self.th.cue_in[self.cues * CUE..][..CUE].copy_from_slice(&q);
        self.cues += 1;
    }
    /// Matikan orang hidup ke-`n` dari unit `k`.
    fn kill(&mut self, k: usize, n: usize, why: u8, by: i32) {
        let t = self.th.troops[k];
        let Some(m) = (t.first..t.first + t.men).filter(|&m| self.alive[m]).nth(n) else { return };
        self.alive[m] = false;
        self.cue([0.0, m as f32, f32::from(why), by as f32]);
    }
    fn step(&mut self) {
        self.pose();
        self.th.step(self.cues, false);
        self.cues = 0;
        let living = self.alive.iter().filter(|&&a| a).count();
        assert_eq!(self.th.standing(), living, "langkah {}: jumlah yang gugur berbeda dari aturan", self.th.tick);
        for b in &self.th.bodies {
            assert!(b.x.is_finite() && b.y.is_finite() && b.z.is_finite() && b.yaw.is_finite() && b.tumble.is_finite());
            assert!((0.0..=1.0).contains(&b.phase), "fase {} pada {:?}", b.phase, b.clip);
        }
    }
    fn dead(&self) -> usize {
        self.th.bodies.iter().filter(|b| b.act >= Act::Fly && b.act != Act::Gone).count()
    }
}

use crate::math::PI;

fn melee(secs: usize) -> Rules {
    let mut r = Rules::new(
        &[
            row(100, 0, 0, 0, true, 2, -1, 0),
            row(100, 1, 1, 4, false, 1, -1, 0),
            row(40, 0, 2, 12, true, 1, -1, 0),
            row(80, 1, 3, 1, false, 1, -1, 0),
        ],
        1.4,
    );
    for t in 0..secs * 20 {
        for (k, f) in [(0, 1), (1, 0), (2, 3), (3, 2)] {
            r.unit(k, 0.0, f, -1, 9.0);
        }
        if t > 60 && t % 14 == 0 {
            for (k, f) in [(0, 1), (1, 0), (2, 3), (3, 2)] {
                r.kill(k, (t / 14 * 7) % 20, cause::MELEE, f);
            }
        }
        r.step();
    }
    r
}

#[test]
fn yang_gugur_sama_dengan_aturan_dan_kebanyakan_oleh_pukulan_terakhir() {
    let mut r = melee(20);
    assert!(r.th.duelling() > 40, "hanya {} yang berduel", r.th.duelling());
    let told = r.alive.iter().filter(|&&a| !a).count();
    for _ in 0..PATIENCE_TICKS {
        r.step();
    }
    assert!(told > 60 && r.dead() == told, "aturan {told}, panggung {}", r.dead());
}
const PATIENCE_TICKS: usize = 80;

#[test]
fn langkah_sama_hasil_sama() {
    let print = |r: &Rules| {
        r.th.bodies.iter().map(|b| (b.x.to_bits(), b.z.to_bits(), b.phase.to_bits(), b.clip as u8)).collect::<Vec<_>>()
    };
    assert!(print(&melee(8)) == print(&melee(8)));
}

#[test]
fn pasangan_duel_berjarak_sejangkauan_senjata() {
    let r = melee(12);
    let (mut seen, mut off) = (0, 0);
    for d in &r.th.duels {
        let State::Strike(s) = d.state else { continue };
        let (a, b) = (&r.th.bodies[s.by as usize], &r.th.bodies[s.on as usize]);
        if s.landed || b.act != Act::Duel {
            continue;
        }
        let far = ((a.x - b.x).powi(2) + (a.z - b.z).powi(2)).sqrt();
        seen += 1;
        off += usize::from(far > d.gap + 0.5 || far < 1.0);
    }
    assert!(seen > 5 && off * 5 <= seen, "{off} dari {seen}");
}

#[test]
fn panah_dilepas_satu_per_orang_dan_korbannya_tertancap_panah() {
    let mut r = Rules::new(&[row(60, 0, 0, set::BOW, false, 1, 0, 0), row(100, 1, 1, 2, true, 1, -1, 0)], 40.0);
    let mut most = 0;
    for t in 0..200usize {
        let left = 4.0 - (t % 80) as f32 * DT;
        r.unit(0, 0.0, -1, 1, left);
        if t > 0 && t % 80 == 0 {
            r.cue([1.0, 0.0, 1.0, 0.6]);
        }
        if t > 80 && t % 80 == 12 {
            for n in [3, 20, 40, 60, 80] {
                r.kill(1, n, cause::MISSILE, 0);
            }
        }
        r.step();
        most = most.max(r.th.missiles.flying());
    }
    assert!((45..=60).contains(&most), "{most} panah sekaligus");
    let shot = r.th.bodies.iter().filter(|b| b.act == Act::Dead && b.lost & (part::ARROW * 15) != 0).count();
    assert_eq!(shot, 10);
    r.th.missiles.write(1.0);
    assert!(r.th.missiles.count[0] > 40, "panah yang meleset tertancap di tanah");
}
use crate::combat::events::part;

#[test]
fn ledakan_dan_gajah_melempar_lalu_semua_diam_di_tanah() {
    let mut r = Rules::new(
        &[
            row(32, 0, 0, set::CREW, false, 0, 5, 4),
            row(10, 0, 1, set::ELEPHANT, false, 0, -1, 0),
            row(100, 1, 2, 2, true, 1, -1, 0),
            row(100, 1, 3, 0, true, 2, -1, 0),
        ],
        3.0,
    );
    let mut air = 0;
    for t in 0..200usize {
        r.unit(0, 0.0, -1, 2, 1.0);
        r.unit(1, 0.0, 3, -1, 1.0);
        r.unit(3, 0.0, 1, -1, 1.0);
        if t == 20 {
            r.cue([1.0, 0.0, 2.0, 0.4]);
        }
        if t == 28 {
            (0..6).for_each(|n| r.kill(2, n * 9, cause::BLAST, 0));
        }
        if t % 25 == 10 && t < 120 {
            (0..3).for_each(|n| r.kill(3, n * 3, cause::TRAMPLE, 1));
        }
        r.step();
        air = air.max(r.th.bodies.iter().filter(|b| b.act == Act::Fly && b.y > 0.4).count());
    }
    assert!(air >= 4, "{air} tubuh terlempar bersamaan");
    assert_eq!(r.th.bodies.iter().filter(|b| b.act == Act::Fly).count(), 0);
    assert!(r.th.bodies.iter().all(|b| b.act != Act::Dead || (b.y.abs() < 0.01 && b.tumble == 0.0)));
    assert_eq!(r.dead(), 6 + 15);
}

#[test]
fn unit_yang_kabur_lepas_dari_duel_dan_yang_pergi_hilang() {
    let mut r = melee(8);
    r.unit(0, 1.0, -1, -1, 9.0);
    r.unit(1, 0.0, -1, -1, 9.0);
    for _ in 0..PATIENCE_TICKS {
        r.step();
    }
    assert!(r.th.bodies[..100].iter().all(|b| b.act == Act::Flee || b.act >= Act::Fly));
    r.unit(0, 3.0, -1, -1, 9.0);
    r.pose();
    r.th.step(0, false);
    assert!(r.th.bodies[..100].iter().all(|b| b.act >= Act::Dead));
}

#[test]
fn semua_tergambar_menurut_jenisnya() {
    let r = melee(10);
    let mut buf = RenderBuf::new(r.th.kinds());
    #[rustfmt::skip]
    let cam = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, -1.0002, -1.0, 0.0, -2.0, 299.86, 300.0];
    buf.write(&r.th, 0.5, &cam, [0.0, 2.0, 300.0], LodLimits { near: 14.0, mid: 55.0, max_near: 48, max_mid: 500 });
    assert_eq!(buf.count.iter().sum::<u32>() as usize, r.th.bodies.len());
    assert_eq!(buf.count[2], 100);
    assert!(buf.matrix.iter().chain(&buf.anim).all(|v| v.is_finite()));
    assert_eq!(Cast::len(&r.th), 320);
}

#[test]
fn memanjat_tembok_naik_lalu_turun() {
    let mut r = Rules::new(&[row(20, 0, 0, 2, true, 1, -1, 0)], 0.0);
    r.th.unit_in[5..10].copy_from_slice(&[0.0, -6.0, 0.0, 1.0, 5.0]);
    let mut top = 0.0f32;
    for _ in 0..200 {
        r.at[0].1 -= 0.06;
        r.step();
        top = r.th.bodies.iter().map(|b| b.y).fold(top, f32::max);
    }
    assert!(top > 4.5, "{top}");
    assert!(r.th.bodies.iter().all(|b| b.y < 0.01));
}
