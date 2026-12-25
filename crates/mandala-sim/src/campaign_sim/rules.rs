//! Hitungan kampanye: populasi berkelas, pengepungan, nilai kesepakatan, dan kesetiaan.
//! Padanan persis dari `game/src/core/formulas.js`; angka keseimbangan datang dari `game/src/data/` lewat `Weights::read`.

/// Pembulatan yang sama dengan `Math.round` JavaScript: setengah dibulatkan ke atas.
pub fn round(x: f64) -> f64 {
    let f = x.floor();
    if x - f >= 0.5 { f + 1.0 } else { f }
}
fn clamp(x: f64, a: f64, b: f64) -> f64 {
    if x < a {
        a
    } else if x > b {
        b
    } else {
        x
    }
}

#[derive(Clone, Default)]
struct Class {
    base: f64,
    level: f64,
    capital: f64,
    foreign: f64,
    grow: f64,
    commoner: bool,
}
#[derive(Clone, Default)]
struct Siege {
    food: [f64; 3],
    rate: f64,
    rate_wall: f64,
    gun_max: f64,
    gun: f64,
    work: f64,
    work_men: f64,
    work_gun: f64,
    gear: [(f64, f64); 4],
    stage: [f64; 4],
    loss: [f64; 4],
    least: f64,
}
#[derive(Clone, Default)]
struct Deal {
    need: f64,
    weight: f64,
    far_ally: f64,
    far_vassal: f64,
    from: f64,
    per: f64,
    min: f64,
    max: f64,
    pride: f64,
    small: f64,
    great: f64,
    each: f64,
    wibawa: f64,
    turns: f64,
    later: f64,
    sell: f64,
    strategic: f64,
    resource: f64,
    give: f64,
    goodwill: f64,
    /// Pernikahan: keberatan awal, bobot hubungan, beda kepercayaan, jauh, bobot Wibawa, kerajaan lemah.
    marry: [f64; 6],
    claim: f64,
}
#[derive(Clone, Default)]
struct Loyal {
    base: f64,
    wibawa: [f64; 4],
    ambition: [f64; 2],
    title: f64,
    star: f64,
    wins_max: f64,
    wins: f64,
    mighty: f64,
    foreign: f64,
    order: [f64; 2],
    wide: [f64; 4],
    unpaid: f64,
    lost: f64,
    crown: f64,
    drift: f64,
    warn: f64,
    chance: f64,
}

#[derive(Clone, Default)]
pub struct Rules {
    class: [Class; 3],
    hunger: f64,
    tax: f64,
    start: f64,
    siege: Siege,
    deal: Deal,
    loyal: Loyal,
}

/// Jenis pasal, dalam urutan `DEAL_KINDS`.
mod kind {
    pub const PEACE: u32 = 0;
    pub const TRADE: u32 = 1;
    pub const NAP: u32 = 2;
    pub const ACCESS: u32 = 3;
    pub const DEFALL: u32 = 4;
    pub const ALLIANCE: u32 = 5;
    pub const VASSAL: u32 = 6;
    pub const TRIBUTE: u32 = 7;
    pub const GOLD: u32 = 8;
    pub const GOLD_TURN: u32 = 9;
    pub const PROV: u32 = 10;
    pub const RES: u32 = 11;
    pub const MARRIAGE: u32 = 12;
}
/// Sebab nilai, dalam urutan `CAUSES`.
mod cause {
    pub const NAME: f64 = 0.0;
    pub const TRAIT: f64 = 1.0;
    pub const ENVOY: f64 = 2.0;
    pub const WORD: f64 = 3.0;
    pub const REL: f64 = 4.0;
    pub const POWER: f64 = 5.0;
    pub const WEARY: f64 = 6.0;
    pub const SCORE: f64 = 7.0;
    pub const FRESH: f64 = 8.0;
    pub const MOOD: f64 = 9.0;
    pub const PROFIT: f64 = 10.0;
    pub const FEAR: f64 = 11.0;
    pub const SAFE: f64 = 12.0;
    pub const BUSY: f64 = 13.0;
    pub const PASS: f64 = 14.0;
    pub const FOREIGN: f64 = 15.0;
    pub const FOE: f64 = 16.0;
    pub const THREAT: f64 = 17.0;
    pub const FAR: f64 = 18.0;
    pub const THEIRS: f64 = 19.0;
    pub const DRAGGED: f64 = 20.0;
    pub const TRIB: f64 = 21.0;
    pub const HELD: f64 = 22.0;
    pub const WIBAWA: f64 = 23.0;
    pub const PRESSED: f64 = 24.0;
    pub const GREAT: f64 = 25.0;
    pub const PRIDE: f64 = 26.0;
    pub const SMALL: f64 = 27.0;
    pub const HONOUR: f64 = 28.0;
    pub const PAY: f64 = 29.0;
    pub const GET: f64 = 30.0;
    pub const PAY_TURN: f64 = 31.0;
    pub const GET_TURN: f64 = 32.0;
    pub const SIGN: f64 = 33.0;
    pub const KIN: f64 = 34.0;
    pub const FAITH: f64 = 35.0;
    pub const CLAIM: f64 = 36.0;
}

/// Mengumpulkan sebab dan menjumlahkan nilainya, seperti `add` di JavaScript.
struct Sum {
    out: Vec<f64>,
    score: f64,
    goods: f64,
    item: f64,
    kind: u32,
}
impl Sum {
    fn add(&mut self, cause: f64, value: f64) {
        let v = round(value);
        if v == 0.0 {
            return;
        }
        self.out.extend_from_slice(&[cause, v, self.item]);
        self.score += v;
        if self.item >= 0.0 && self.kind >= kind::GOLD && self.kind != kind::MARRIAGE {
            self.goods += v;
        }
    }
}

impl Rules {
    /// Urutan angka: lihat `weights()` di formulas.js.
    pub fn read(w: &[f64]) -> Option<Rules> {
        let mut it = w.iter().copied();
        let mut n = || it.next();
        let mut r = Rules::default();
        for c in r.class.iter_mut() {
            *c = Class { base: n()?, level: n()?, capital: n()?, foreign: n()?, grow: n()?, commoner: n()? > 0.0 };
        }
        (r.hunger, r.tax, r.start) = (n()?, n()?, n()?);
        let s = &mut r.siege;
        s.food = [n()?, n()?, n()?];
        (s.rate, s.rate_wall, s.gun_max, s.gun) = (n()?, n()?, n()?, n()?);
        (s.work, s.work_men, s.work_gun) = (n()?, n()?, n()?);
        for g in s.gear.iter_mut() {
            *g = (n()?, n()?);
        }
        for v in s.stage.iter_mut().chain(s.loss.iter_mut()) {
            *v = n()?;
        }
        s.least = n()?;
        r.deal = Deal {
            need: n()?,
            weight: n()?,
            far_ally: n()?,
            far_vassal: n()?,
            from: n()?,
            per: n()?,
            min: n()?,
            max: n()?,
            pride: n()?,
            small: n()?,
            great: n()?,
            each: n()?,
            wibawa: n()?,
            turns: n()?,
            later: n()?,
            sell: n()?,
            strategic: n()?,
            resource: n()?,
            give: n()?,
            goodwill: n()?,
            marry: [n()?, n()?, n()?, n()?, n()?, n()?],
            claim: n()?,
        };
        r.loyal = Loyal {
            base: n()?,
            wibawa: [n()?, n()?, n()?, n()?],
            ambition: [n()?, n()?],
            title: n()?,
            star: n()?,
            wins_max: n()?,
            wins: n()?,
            mighty: n()?,
            foreign: n()?,
            order: [n()?, n()?],
            wide: [n()?, n()?, n()?, n()?],
            unpaid: n()?,
            lost: n()?,
            crown: n()?,
            drift: n()?,
            warn: n()?,
            chance: n()?,
        };
        if n().is_some() {
            return None;
        }
        Some(r)
    }

    // ---------- populasi ----------
    pub fn pop_cap(&self, k: usize, level: f64, buildings: f64, capital: bool, foreign: bool) -> f64 {
        let c = &self.class[k];
        let n = c.base + c.level * level + buildings + if capital { c.capital } else { 0.0 };
        round(n * if foreign { c.foreign } else { 1.0 })
    }
    pub fn pop_growth(&self, k: usize, now: f64, cap: f64, plenty: f64, restless: bool, besieged: bool) -> f64 {
        let c = &self.class[k];
        if now > cap {
            return -((now - cap) * 0.1).ceil();
        }
        if besieged {
            return if c.commoner { -round(now * self.hunger) } else { 0.0 };
        }
        let food = 0.7 + 0.15 * plenty;
        let calm = if restless { 0.6 } else { 1.0 };
        (cap - now).min(round(cap * c.grow * food * calm).max(1.0))
    }
    pub fn tax_loss(&self, now: f64, cap: f64) -> f64 {
        if cap == 0.0 {
            return 0.0;
        }
        self.tax * (1.0 - now / cap - (1.0 - self.start)).max(0.0)
    }

    // ---------- pengepungan ----------
    pub fn siege_food(&self, farms: f64, level: f64) -> f64 {
        let f = &self.siege.food;
        round((f[0] + f[1] * farms + f[2] * level) * 2.0) / 2.0
    }
    pub fn escalation(&self, walls: f64, guns: f64, bonus: f64) -> f64 {
        let s = &self.siege;
        (s.rate + s.rate_wall * walls + (guns * s.gun).min(s.gun_max) + 0.5 * bonus).max(0.25)
    }
    pub fn work_rate(&self, men: f64, guns: f64, bonus: f64) -> f64 {
        let s = &self.siege;
        (s.work + men / s.work_men + guns * s.work_gun) * (1.0 + bonus)
    }
    /// Masuk: [meter, pangan, kerja, 4 alat, dibangun, laju kerja, eskalasi, konsumsi]. Keluar: [meter, pangan, kerja, 4 alat, dibangun, 4 selesai].
    pub fn siege_step(&self, v: &[f64; 11]) -> [f64; 12] {
        let s = &self.siege;
        let mut gear = [v[3], v[4], v[5], v[6]];
        let mut done = [0.0; 4];
        let mut work = v[2];
        let mut build = if v[7] >= 0.0 { Some(v[7] as usize) } else { None };
        if build.is_some() {
            work += v[8];
        }
        while let Some(b) = build {
            let (cost, max) = s.gear[b];
            if work < cost {
                break;
            }
            work -= cost;
            gear[b] += 1.0;
            done[b] += 1.0;
            if gear[b] >= max || b == 0 {
                let free = |i: &usize| gear[*i] < s.gear[*i].1;
                build = (1..4).find(free).or_else(|| (0..4).find(free));
            }
        }
        let b = build.map_or(-1.0, |b| b as f64);
        [
            (v[0] + v[9]).min(3.0),
            v[1] - v[10],
            work,
            gear[0],
            gear[1],
            gear[2],
            gear[3],
            b,
            done[0],
            done[1],
            done[2],
            done[3],
        ]
    }
    pub fn wall_worth(&self, stage: usize, ladder: f64, ram: f64, tower: f64, sap: f64) -> f64 {
        let (s, l) = (&self.siege, &self.siege.loss);
        let n = 1.0 - s.stage[stage.min(3)] - ladder.min(1.0) * l[0] - ram.min(1.0) * l[1] - tower * l[2] - sap * l[3];
        clamp(n, s.least, 1.0)
    }

    // ---------- diplomasi ----------
    /// `c`: urutan `CTX`. `items`: [jenis, milik penilai, jumlah] berulang. Keluar: [nilai, (sebab, nilai, nomor pasal) ...].
    pub fn deal(&self, c: &[f64; 22], items: &[f64]) -> Vec<f64> {
        let d = &self.deal;
        let [
            war,
            far,
            rel,
            ratio,
            mood,
            unit,
            diplo,
            envoy,
            promise,
            trust,
            record,
            turns,
            ours,
            theirs,
            wars_us,
            wars_them,
            foe,
            threat,
            vassals,
            wibawa,
            great,
            provs,
        ] = *c;
        let yes = |v: f64| v != 0.0;
        let has = |k: u32| items.as_chunks::<3>().0.iter().any(|i| i[0] == k as f64);
        let mood3 = |a: f64, b: f64, c: f64| {
            if mood == 0.0 {
                a
            } else if mood == 1.0 {
                b
            } else if mood == 2.0 {
                c
            } else {
                0.0
            }
        };
        let mut s = Sum { out: vec![0.0], score: 0.0, goods: 0.0, item: -1.0, kind: 0 };
        if yes(diplo) {
            s.add(cause::TRAIT, diplo);
        }
        if yes(envoy) {
            s.add(cause::ENVOY, envoy);
        }
        if yes(promise) {
            s.add(cause::WORD, clamp((trust - d.need) * d.weight, -24.0, 8.0));
        } else if rel < 0.0 && !yes(war) {
            s.add(cause::REL, rel / 4.0);
        }
        let loot = has(kind::VASSAL);
        for (i, it) in items.as_chunks::<3>().0.iter().enumerate() {
            let (k, mine, n) = (it[0] as u32, it[1] > 0.0, it[2]);
            s.item = i as f64;
            s.kind = k;
            match k {
                kind::PEACE => {
                    s.add(cause::REL, rel / 3.0);
                    s.add(cause::POWER, clamp((ratio - 1.0) * 30.0, -40.0, 40.0));
                    s.add(cause::WEARY, (turns * 1.5).min(30.0));
                    if yes(record) {
                        s.add(cause::SCORE, clamp((theirs - ours) * 6.0, -36.0, 36.0));
                    }
                    if turns < 4.0 {
                        s.add(cause::FRESH, -25.0);
                    }
                    s.add(cause::MOOD, mood3(-10.0, 10.0, 0.0));
                }
                kind::TRADE => {
                    s.add(cause::REL, rel / 2.0);
                    s.add(cause::PROFIT, 15.0);
                    s.add(cause::MOOD, mood3(-5.0, 20.0, 0.0));
                }
                kind::NAP => {
                    s.add(cause::REL, rel / 3.0);
                    s.add(
                        if ratio > 1.0 { cause::FEAR } else { cause::SAFE },
                        clamp((ratio - 1.0) * 18.0, -14.0, 22.0),
                    );
                    s.add(cause::MOOD, mood3(-12.0, 0.0, 8.0));
                    if yes(wars_us) {
                        s.add(cause::BUSY, 8.0);
                    }
                }
                kind::ACCESS if !mine => s.add(cause::PASS, 4.0),
                kind::ACCESS => {
                    s.add(cause::REL, rel / 3.0);
                    s.add(cause::FOREIGN, -16.0);
                    if yes(foe) {
                        s.add(cause::FOE, 14.0);
                    }
                    if ratio > 1.5 {
                        s.add(cause::FEAR, -8.0);
                    }
                }
                kind::DEFALL | kind::ALLIANCE => {
                    let mil = k == kind::ALLIANCE;
                    s.add(cause::REL, rel - if mil { 40.0 } else { 26.0 });
                    if yes(foe) {
                        s.add(cause::FOE, 25.0);
                    }
                    if yes(threat) {
                        s.add(cause::THREAT, 22.0);
                    }
                    if yes(far) {
                        s.add(cause::FAR, d.far_ally);
                    }
                    let weak = if mil { -20.0 } else { -10.0 };
                    s.add(
                        cause::THEIRS,
                        if ratio > 0.6 {
                            10.0
                        } else if ratio > 0.3 {
                            weak
                        } else {
                            -32.0
                        },
                    );
                    if wars_them > wars_us + if mil { 1.0 } else { 0.0 } {
                        s.add(cause::DRAGGED, -15.0);
                    }
                }
                kind::VASSAL if !mine => s.add(cause::TRIB, 40.0),
                kind::VASSAL => {
                    s.add(cause::REL, rel / 3.0);
                    s.add(cause::POWER, clamp((ratio - d.from) * d.per, d.min, d.max));
                    if yes(far) {
                        s.add(cause::FAR, d.far_vassal);
                    }
                    s.add(cause::HELD, vassals * d.each);
                    s.add(cause::WIBAWA, (wibawa - 50.0) * d.wibawa);
                    if yes(war) {
                        s.add(cause::PRESSED, if ratio > 2.0 { 15.0 } else { -10.0 });
                    }
                    if yes(great) {
                        s.add(cause::GREAT, d.great);
                    }
                    s.add(cause::PRIDE, d.pride);
                    if provs <= 2.0 {
                        s.add(cause::SMALL, d.small);
                    }
                    if yes(n) {
                        s.add(cause::CLAIM, d.claim);
                    }
                }
                kind::TRIBUTE => s.add(cause::HONOUR, if mine { -8.0 } else { 25.0 }),
                kind::GOLD | kind::GOLD_TURN => {
                    let turn = k == kind::GOLD_TURN;
                    let v = if turn { n * d.turns * d.later / unit } else { n / unit };
                    if mine {
                        s.add(if turn { cause::PAY_TURN } else { cause::PAY }, if turn { -v / d.later } else { -v });
                    } else {
                        s.add(if turn { cause::GET_TURN } else { cause::GET }, if loot { v.min(30.0) } else { v });
                    }
                }
                kind::PROV => {
                    let v = n / unit;
                    s.add(cause::NAME, if mine { -v.max(12.0) * d.sell } else { v });
                }
                kind::RES => {
                    let v = if yes(n) { d.strategic } else { d.resource };
                    s.add(cause::NAME, if mine { -v * d.give } else { v });
                }
                kind::MARRIAGE => {
                    let [kin, bond, faith, away, fame, weak] = d.marry;
                    s.add(cause::KIN, kin);
                    s.add(cause::REL, rel * bond);
                    if yes(n) {
                        s.add(cause::FAITH, faith);
                    }
                    if yes(far) {
                        s.add(cause::FAR, away);
                    }
                    s.add(cause::WIBAWA, (wibawa - 50.0) * fame);
                    if ratio < 0.3 {
                        s.add(cause::THEIRS, weak);
                    }
                }
                _ => {}
            }
        }
        s.item = -1.0;
        let free = if yes(far) { 0.0 } else { d.goodwill };
        let soft = s.score - s.goods;
        if s.goods < 0.0 && soft > free && !(yes(war) && has(kind::PEACE)) {
            s.add(cause::SIGN, free - soft);
        }
        s.out[0] = s.score;
        s.out
    }

    // ---------- politik internal ----------
    /// `c`: urutan `LOYAL_CTX`. Keluar: satu angka bulat per `LOYAL_CAUSES`.
    pub fn loyalty(&self, c: &[f64; 19]) -> [f64; 18] {
        let y = &self.loyal;
        let [
            gov,
            wibawa,
            nature,
            amb,
            titles,
            gift,
            agit,
            stars,
            wins,
            mighty,
            ring,
            foreign,
            tax,
            order,
            provs,
            techs,
            broke,
            lost,
            crown,
        ] = *c;
        let (gov, on) = (gov != 0.0, |v: f64, x: f64| if v != 0.0 { x } else { 0.0 });
        let general = |x: f64| if gov { 0.0 } else { x };
        let ruler = |x: f64| if gov { x } else { 0.0 };
        [
            y.base,
            clamp((wibawa - y.wibawa[0]) / y.wibawa[1], y.wibawa[2], y.wibawa[3]),
            nature,
            -(amb - y.ambition[0]).max(0.0) / y.ambition[1],
            titles * y.title,
            gift,
            -agit,
            general((stars.floor() - titles).max(0.0) * y.star),
            general((wins * y.wins).min(y.wins_max)),
            general(on(mighty, y.mighty)),
            ruler(ring),
            ruler(on(foreign, y.foreign)),
            ruler(tax),
            ruler(clamp(order, y.order[0], y.order[1])),
            (-(provs - y.wide[1] - techs * y.wide[2]).max(0.0) / y.wide[3]).max(y.wide[0]),
            on(broke, y.unpaid),
            on(lost, y.lost),
            on(crown, y.crown),
        ]
        .map(round)
    }
    pub fn loyal_step(&self, now: f64, aim: f64) -> f64 {
        let d = self.loyal.drift;
        clamp(now + clamp(aim - now, -d, d), 0.0, 100.0)
    }
    pub fn rise_chance(&self, plotting: bool, turns: f64) -> f64 {
        if plotting && turns >= self.loyal.warn { self.loyal.chance } else { 0.0 }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pembulatan_sama_dengan_javascript() {
        for (x, y) in [(0.5, 1.0), (-0.5, 0.0), (-1.5, -1.0), (2.4999, 2.0), (0.49999999999999994, 0.0), (-2.6, -3.0)] {
            assert_eq!(round(x), y, "{x}");
        }
    }
    #[test]
    fn jumlah_angka_harus_tepat() {
        assert!(Rules::read(&[1.0; 10]).is_none());
        assert!(Rules::read(&[1.0; 500]).is_none());
    }
}
