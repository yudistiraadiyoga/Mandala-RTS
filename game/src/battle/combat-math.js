// The arithmetic of battle: chances to hit, armour, lethality, charges, missiles and fatigue.
// Pure functions of numbers. sim.js rolls them man by man, autoResolve() uses their averages, tests check them by hand.
// Sources: docs/design/GDD.md "Kesehatan dan fatalitas" and docs/design/total_war_mechanics_deep_dive.md, chapters 2–3.
import { FATIGUE } from '../data/combat.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export const HIT = { base: 35, min: 0.08, max: 0.9 };
export const SIDE_DEF = { front: 1, flank: 0.6, rear: 0.25 }; // share of the defence that still counts
export const ARMOR_CAP = 200;
export const CHARGE_SECS = 13;
export const BRACE_SECS = 2.5;
export const WEAR_MAX = 0.5; // armour never loses more than half its value

// ---------- melee ----------
export function hitChance(attack, defence, side = 'front') { return clamp((HIT.base + attack - Math.max(0, defence) * SIDE_DEF[side]) / 100, HIT.min, HIT.max); }

// ---------- damage ----------
// roll: 0–1. Armour stops between half and all of its value (percent) of the base damage; at least 1 always gets through.
export function armorShare(armor, roll) { return Math.min(1, clamp(armor, 0, ARMOR_CAP) * (0.5 + 0.5 * roll) / 100); }
export function damage(dmg, ap, armor, roll) { return Math.max(1, dmg * (1 - ap) * (1 - armorShare(armor, roll))) + dmg * ap; }
// Mean of damage() over all rolls (used where nothing is rolled).
export function meanDamage(dmg, ap, armor) { let t = 0; for (let i = 0; i < 8; i++) t += damage(dmg, ap, armor, (i + 0.5) / 8); return t / 8; }
// Chance that a landed hit kills outright. Armour lowers it but never to nothing; an elephant is hard to fell with one blow.
export function lethality(leth, armor, mount = 'foot') { return leth * Math.max(0.25, 1 / (1 + clamp(armor, 0, ARMOR_CAP) / 60)) * (mount === 'ele' ? 0.06 : mount === 'horse' ? 0.75 : 1); }
// Part of the armour spoiled by one hit on a unit with this many men.
export function wear(dmg, men) { return dmg / (Math.max(8, men) * 420); }

// ---------- charge ----------
export function chargeLeft(t) { return Math.max(0, 1 - t / CHARGE_SECS); }
// Chance that a man in the front rank is thrown down: weight and speed against weight and depth of the ranks.
export function knockdown(mass, speedShare, targetMass, ranks, braced = 0) { return clamp(0.16 * (mass / targetMass) * speedShare ** 2 / (0.7 + 0.1 * Math.min(6, ranks)) / (1 + braced * 3), 0, 0.85); }
// How firmly a unit receives a charge from the front: 0 = not braced, 1 = spears set, 2 = spear wall; deep ranks help.
export function braceOf(isSpear, stillSecs, strength, ranks) { return isSpear && stillSecs >= BRACE_SECS ? strength * clamp(0.7 + ranks * 0.075, 0.75, 1.15) : 0; }
// Share of the charge bonus thrown back at the riders.
export function reflect(brace) { return clamp(0.45 * brace, 0, 0.95); }

// ---------- missiles ----------
// Radius of the circle that the shots fall into. acc: accuracy in points (40 = trained archers).
export function spread(calA, calD, acc, dist) { return calA * (1 - acc / (acc + 100)) * Math.max(0.35, dist / calD); }
// Chance that one shot strikes a body in a block of men w wide and d deep with men sx, sy apart.
export function shotChance(r, w, d, sx, sy, body, flat) {
  const aimed = Math.min(0.85, (body / Math.max(body, r)) ** 2);
  const inside = Math.min(1, w / (2 * r)) * Math.min(1, (d + (flat ? 14 : 5)) / (2 * r)), dense = Math.min(0.9, Math.PI * body * body * (flat ? 1.25 : 1) / (sx * sy));
  return aimed + (1 - aimed) * inside * dense;
}
export const BODY = { foot: 1.9, horse: 2.9, ele: 7, gun: 3 };

// ---------- fatigue ----------
export function fatigueStep(f) { let i = 0; while (i < FATIGUE.length - 1 && f >= FATIGUE[i + 1].from) i++; return i; }
export const fatigueOf = f => FATIGUE[fatigueStep(f)];

// ---------- averages for the automatic result ----------
const ARC = { front: 0.7, flank: 0.22, rear: 0.08 };
function meleeRate(a, b) { // expected men killed per second by unit type a at full strength
  const large = b.mount === 'horse' || b.mount === 'ele', plus = large ? a.vsLarge || 0 : a.vsInf || 0, chg = a.chg * 0.35 * (b.cls === 'spear' && a.mount !== 'foot' ? 0.35 : 1);
  let hit = 0; for (const s in ARC) hit += ARC[s] * hitChance(a.atk + plus + chg, b.def, s);
  const dmg = a.dmg + plus + chg, L = lethality(a.leth, b.arm, b.mount), kill = L + (1 - L) * Math.min(1, meanDamage(dmg, a.ap, b.arm) / b.hp);
  return Math.min(a.men, a.files * 1.4) * (a.sweep || 1) / a.every * hit * kill;
}
function missileRate(a, b) {
  if (!a.range) return 0;
  const [sx, sy] = b.mount === 'horse' ? [9, 11] : b.mount === 'ele' ? [22, 26] : b.mount === 'gun' ? [28, 24] : [6, 6], ranks = Math.ceil(b.men / b.files);
  const p = shotChance(spread(a.calA, a.calD, a.acc * 100, a.range * 0.7), b.files * sx, ranks * sy, sx, sy, BODY[b.mount], a.arc === 'flat') * (1 - (b.shield || 0) * 0.7);
  const L = lethality(a.mleth, b.arm, b.mount), kill = L + (1 - L) * Math.min(1, meanDamage(a.mdmg * a.rdmg, a.rap || 0, b.arm) / b.hp);
  return (a.shots || a.men) * p * kill * (a.bodies || 1) / Math.max(a.reload, 1);
}
// How well list a fights list b compared with the reverse: 1 = even. Lists of { d: unit type, men }.
export function matchup(A, B) {
  const kills = (X, Y) => { // enemy value destroyed per second, spread over the enemy by its share of men
    const tot = Y.reduce((t, y) => t + y.men, 0) || 1; let v = 0;
    for (const x of X) for (const y of Y) v += x.men / x.d.men * (y.men / tot) * (0.55 * meleeRate(x.d, y.d) + 0.45 * Math.max(missileRate(x.d, y.d), 0.3 * meleeRate(x.d, y.d))) / y.d.men * Math.max(300, y.d.cost);
    return v;
  };
  const worth = X => X.reduce((t, x) => t + x.men / x.d.men * Math.max(300, x.d.cost), 0) || 1, wa = worth(A), wb = worth(B);
  return Math.sqrt(((kills(A, B) / wa) || 1e-6) / ((kills(B, A) / wb) || 1e-6));
}
