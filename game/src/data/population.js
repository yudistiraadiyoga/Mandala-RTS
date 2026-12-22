// Population classes. The numbers are men who can be called to arms, on the same scale as the size of units.
// elite feeds tier 3, rakyat (commoners) tiers 1–2, lokal the regional units of the province's own region.
export const CLASSES = ['elite', 'rakyat', 'lokal'];
export const POP = {
  elite: { icon: 'wibawa', name: { id: 'Bangsawan', en: 'Nobles' }, desc: { id: 'Mengisi unit tingkat 3. Tumbuh sangat lambat, dan hanya separuh di provinsi yang budayanya berbeda dari kerajaan.', en: 'They fill tier 3 units. They grow very slowly, and only half as many serve in a province whose culture differs from the realm.' } },
  rakyat: { icon: 'people', name: { id: 'Rakyat', en: 'Commoners' }, desc: { id: 'Mengisi milisi dan unit tingkat 1–2, dan membayar pajak. Jika banyak yang gugur, pendapatan provinsi turun.', en: 'They fill militia and tier 1–2 units, and pay taxes. If many fall, the income of the province drops.' } },
  lokal: { icon: 'army', name: { id: 'Penduduk Setempat', en: 'Locals' }, desc: { id: 'Mengisi pasukan khas wilayah. Mereka terikat pada tanahnya: hanya wilayah asalnya yang bisa menggantikan yang gugur.', en: 'They fill the regional troops. They are bound to their land: only their home region can replace the fallen.' } },
};
// most men a province can have: base + per city level + per level of a building
export const CAP = {
  elite: { base: 15, level: 20, bld: { pemerintahan: 18 }, capital: 90, foreign: 0.5 },
  rakyat: { base: 160, level: 170, bld: { pertanian: 70 }, capital: 260, foreign: 1 },
  lokal: { base: 130, level: 70, bld: { ibadah: 20 }, capital: 0, foreign: 1 },
};
export const GROW = { elite: 0.015, rakyat: 0.03, lokal: 0.025 }; // share of the most men that grows back every turn
export const POP_RULES = {
  start: 0.75, conquest: 0.85, disband: 0.9, // share present at the start, left after a conquest, and that returns home when a unit is disbanded
  crew: { ele: 6, art: 1 }, // men behind one elephant or one crewman
  tax: 0.35, // share of the tax lost when every commoner is gone
  hunger: 0.04, // share of the commoners a starving or besieged city loses per turn
  far: 0.5, // share of the usual pace at which home provinces refill an army abroad
};
