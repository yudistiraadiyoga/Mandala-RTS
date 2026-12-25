// Laksamana AI: memilih lawan dan cara bertempur tiap kapal. Kapal penembak menjaga jarak, kapal dayung menubruk atau naik, pengangkut menjauh.
import { GUNS, SEA } from '../data/naval.js';

const THINK = 1.2;
// Tenaga di atas geladak: siapa yang menang bila dua kapal saling mengait.
export const deckPower = s => s.men * s.fight * (s.atk + s.defn + s.arm * 0.6) * (1 + s.ship.high * 0.05) * s.def.hp / 100;
export class NavalAI {
  constructor(sim, side) { this.sim = sim; this.side = side; this.t = 0; }
  porter(s, foes) { return !s.guns && !(s.ammo > 0) && (s.fight < 0.75 || s.isGen) || s.isGen && foes > 3; }
  update(dt) {
    if ((this.t -= dt) > 0) return; this.t = THINK; const S = this.sim, foes = S.ships.filter(s => s.side !== this.side && S.alive(s)), mine = S.ships.filter(s => s.side === this.side && S.active(s)); if (!foes.length) return;
    const fighters = mine.filter(s => !this.porter(s, foes.length)), last = !fighters.length; // tanpa kapal tempur, sisanya menyerah pada angin atau ikut bertarung
    if (last && S.time > 60 && S.strength(this.side) < S.strength(1 - this.side) * 0.35) { for (const s of mine) if (!s.holds) S.flee(s); return; }
    const taken = new Map(); for (const s of mine) if (s.order?.type === 'attack') taken.set(s.order.target, (taken.get(s.order.target) || 0) + 1);
    for (const s of mine) {
      if (s.holds) { if (!s.cut && deckPower(s) < 0.3 * S.links.reduce((t, l) => t + (l.a === s ? deckPower(l.b) : l.b === s ? deckPower(l.a) : 0), 0) && s.rig === 'dayung') s.cut = 6; continue; }
      const idle = !s.guns && !(s.ammo > 0), porter = !last && this.porter(s, foes.length);
      const cost = e => { const d = S.dist(s, e), n = (taken.get(e) || 0) - (s.order?.target === e ? 1 : 0); return d + n * 70 + (e.state === 'flee' ? 260 : 0) - (s.order?.target === e ? 60 : 0) - (s.rig === 'dayung' ? 90 * Math.min(1, deckPower(s) / Math.max(1, deckPower(e)) / 2) : 0) - (1 - e.hull / e.maxHull) * 50 + (S.season && s.rig === 'layar' ? Math.max(0, -Math.cos(Math.atan2(e.y - s.y, e.x - s.x) - S.wind.a)) * 40 : 0); };
      let best = foes[0], top = Infinity; for (const e of foes) { const c = cost(e); if (c < top) { top = c; best = e; } }
      if (porter) { // panglima dan pengangkut berada di belakang barisan
        const d = S.dist(s, best); if (d < 190) { const a = Math.atan2(s.y - best.y, s.x - best.x); S.orderMove(s, s.x + Math.cos(a) * 90, Math.min(SEA.h - 60, Math.max(60, s.y + Math.sin(a) * 90))); } else if (d > 420) S.orderMove(s, s.x + (best.x - s.x) * 0.25, s.y + (best.y - s.y) * 0.25); continue;
      }
      const ratio = deckPower(s) / Math.max(1, deckPower(best)); let how;
      if (s.rig === 'dayung') how = best.holds && ratio > 0.5 ? 'naik' : ratio > 1.15 ? 'naik' : s.ship.ram >= 0.8 && s.tired < 0.8 && best.ship.stout < 1.5 ? 'tubruk' : 'naik';
      else how = idle ? (ratio > 0.9 ? 'naik' : 'tembak') : ratio > 2.2 && best.rig === 'dayung' && S.dist(s, best) < 60 ? 'naik' : 'tembak';
      s.flame = !!s.ranged && !s.def.fire && !S.rain && best.fire < 0.6 && best.maxHull > 700 && S.dist(s, best) < Math.max(s.reach, GUNS.range * 0.5);
      if (s.order?.target !== best || s.stance !== how) { taken.set(best, (taken.get(best) || 0) + 1); S.orderAttack(s, best, how); }
    }
  }
}
