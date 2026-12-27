// Vector icons (24×24 SVG paths) shared by canvas banners and DOM cards.
export const ICONS = {
  spear: { d: 'M12 1.5 L14.6 7.5 L13.2 7.5 L13.2 22.5 L10.8 22.5 L10.8 7.5 L9.4 7.5 Z', fill: true },
  sword: { d: 'M5 19 L17.5 4.5 M19 19 L6.5 4.5 M3.5 15.5 L8.5 20.5 M20.5 15.5 L15.5 20.5', fill: false },
  archer: { d: 'M7 2.5 Q20 12 7 21.5 M7 2.5 L7 21.5 M3 12 L21 12 M17.5 8.5 L21 12 L17.5 15.5', fill: false },
  xbow: { d: 'M3.5 8 Q12 1.5 20.5 8 M12 4.8 L12 22 M3.5 8 L12 14 L20.5 8 M9 22 L15 22', fill: false },
  gun: { d: 'M2.5 9.5 L19 9.5 L19 13 L2.5 13 Z M19 8.5 L21.5 8.5 L21.5 14 L19 14 Z M7 13 L5.5 19.5 L9 19.5 L10.5 13', fill: true },
  rocket: { d: 'M4 20 L17 7 M17 7 L13.5 7.5 M17 7 L16.5 10.5 M4 20 L2 22 M8 15 L3 15 M11 18 L11 22.5 M17 7 L21 3', fill: false },
  art: { d: 'M2.5 14 L17 7.5 L19 11.5 L4.5 18 Z M8.5 19.5 m-3.2 0 a3.2 3.2 0 1 0 6.4 0 a3.2 3.2 0 1 0 -6.4 0', fill: true },
  cav: { d: 'M6 21.5 L7.8 12 L4.6 9 L8.8 3.5 L13.2 4.6 L19.5 10.4 L17.2 13.4 L13.4 11.2 L14.4 21.5 Z', fill: true },
  hcav: { d: 'M6 21.5 L7.8 12 L4.6 9 L8.8 3.5 L13.2 4.6 L19.5 10.4 L17.2 13.4 L13.4 11.2 L14.4 21.5 Z M2 2 L7 7', fill: true },
  harcher: { d: 'M7 21.5 L8.5 13 L5.8 10.4 L9.5 5.6 L13.4 6.6 L19 11.8 L17 14.4 L13.6 12.4 L14.6 21.5 Z M18 1.5 Q23 6 18 10.5', fill: true },
  ele: { d: 'M3.5 17 Q3.5 6 12 6 Q20.5 6 20.5 13 L20.5 21 L17.5 21 L17.5 16 Q15.5 18.5 12.5 16.8 L12.5 21 L9.5 21 L9.5 16.8 Q6.5 16.8 6.5 21 L3.5 21 Z M20.5 13 Q23.5 16 22.2 21', fill: true },
  gen: { d: 'M12 1.8 L14.9 8.5 L22.2 9.2 L16.7 14 L18.3 21.2 L12 17.4 L5.7 21.2 L7.3 14 L1.8 9.2 L9.1 8.5 Z', fill: true },
};
const P2D = {};
export function iconPath(cls) {
  if (!P2D[cls]) P2D[cls] = new Path2D((ICONS[cls] || UI_ICONS[cls] || ICONS.spear).d);
  return P2D[cls];
}
export function drawIcon(ctx, cls, x, y, size, color) {
  const ic = ICONS[cls] || ICONS.spear;
  ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(size / 24, size / 24);
  if (ic.fill) { ctx.fillStyle = color; ctx.fill(iconPath(cls)); }
  ctx.strokeStyle = color; ctx.lineWidth = ic.fill ? 1 : 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke(iconPath(cls));
  ctx.restore();
}
export function iconSVG(cls, color = 'currentColor', size = 22) {
  const ic = ICONS[cls] || ICONS.spear;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ic.d}" fill="${ic.fill ? color : 'none'}" stroke="${color}" stroke-width="${ic.fill ? 1 : 2.4}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

// Interface icons (24×24, drawn with currentColor). fill: true draws solid shapes.
const gear = (() => {
  let d = ''; const n = 8;
  for (let i = 0; i < n * 2; i++) {
    const a0 = (i / (n * 2)) * Math.PI * 2 - Math.PI / (n * 2), a1 = ((i + 1) / (n * 2)) * Math.PI * 2 - Math.PI / (n * 2);
    const r = i % 2 ? 7.2 : 9.6;
    const p = (a, rr) => `${(12 + Math.cos(a) * rr).toFixed(2)} ${(12 + Math.sin(a) * rr).toFixed(2)}`;
    d += (i ? ' L' : 'M') + p(a0, r) + ' L' + p(a1, r);
  }
  return d + ' Z M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0';
})();
export const UI_ICONS = {
  g_ladder: { d: 'M8 21L10.5 3 M15 21L17.5 3 M8.6 17h7 M9.2 13h7 M9.8 9h7 M10.3 5h7' },
  g_ram: { d: 'M3 9l9-5l9 5z M4 13h14 M4 13v2h14v-2 M18 12l3 2l-3 2z M8 19.5a1.8 1.8 0 1 1-3.6 0a1.8 1.8 0 1 1 3.6 0 M18 19.5a1.8 1.8 0 1 1-3.6 0a1.8 1.8 0 1 1 3.6 0' },
  g_tower: { d: 'M7 20L8 4h8l1 16 M8 4V2h2v2 M14 4V2h2v2 M7.8 8h8.4 M7.5 12h9 M7.2 16h9.6 M10.5 20v-3h3v3 M5 21.5h14' },
  g_sap: { d: 'M3 8h18 M5 8v3 M19 8v3 M4 21c0-6 3-8 8-8s8 2 8 8 M9 21c0-3 1-4.5 3-4.5s3 1.5 3 4.5' },
  siege: { d: 'M5 20V9h2.5V7h2v2h5V7h2v2H19v11z M10 20v-4a2 2 0 0 1 4 0v4 M2 4l4 3 M22 4l-4 3' },
  telik: { d: 'M4 21c0-5 3-7.5 8-7.5s8 2.5 8 7.5 M12 2.5c-3.6 0-5.5 2.7-5.5 6.2 0 2.9 2.2 5 5.5 5s5.5-2.1 5.5-5c0-3.5-1.9-6.2-5.5-6.2z M7 8.4h10 M9.3 10.4h.01 M14.7 10.4h.01', w: 1.8 },
  duta: { d: 'M7 3h10v15H7z M7 3a2 2 0 0 0-2 2v1h2 M17 18a2 2 0 0 0 2-2v-1h-2 M9.5 7h5 M9.5 10h5 M12 18v4 M12 14.2a1.6 1.6 0 1 0 0 3.2a1.6 1.6 0 1 0 0-3.2' },
  pemuka: { d: 'M12 6.5C9.5 4.5 6 4 3 4.5v13c3-.5 6.500 0 9 2c2.500-2 6-2.500 9-2v-13c-3-.5-6.500 0-9 2z M12 6.500v13 M6 8.500c1.300-.100 2.600.200 3.600.700 M6 12c1.300-.100 2.600.200 3.600.700 M18 8.500c-1.300-.100-2.600.200-3.600.700 M18 12c-1.300-.100-2.600.200-3.600.700' },
  saudagar: { d: 'M9 6.500L7.500 3h9L15 6.500 M9 6.500h6 M9 6.500C5.500 9 4 12.500 4 15.500C4 19.500 7 21 12 21s8-1.500 8-5.500c0-3-1.500-6.500-5-9 M14.500 11.500c-.6-.8-1.500-1.200-2.500-1.200-1.400 0-2.500.700-2.500 1.800 0 2.600 5 1.200 5 3.800 0 1.100-1.100 1.800-2.500 1.800-1.100 0-2-.4-2.600-1.200 M12 8.800v1.500 M12 17.700v1.300' },
  check: { d: 'M5 12.5l4.5 4.5L19 7.5', w: 2.6 }, down: { d: 'M6 9l6 6 6-6', w: 2.4 }, right: { d: 'M9 6l6 6-6 6', w: 2.4 },
  plus: { d: 'M12 5v14 M5 12h14', w: 2.4 }, minus: { d: 'M5 12h14', w: 2.4 },
  home: { d: 'M12 3l3 3.500H9z M7 6.500h10l1.500 3h-13z M7.500 9.500V20 M16.500 9.500V20 M4 20.500h16 M10.500 20v-5h3v5' }, next: { d: 'M5 21V4 M5 5h9l-2 3 2 3H5 M14 17h7 M18 14l3 3-3 3' },
  pause: { d: 'M8.5 5v14 M15.5 5v14', w: 2.8 },
  play: { d: 'M7 4.5 L19 12 L7 19.5 Z', fill: true },
  ff: { d: 'M3 5.5 L11.5 12 L3 18.5 Z M12 5.5 L20.5 12 L12 18.5 Z', fill: true },
  fff: { d: 'M1 6.5 L8 12 L1 17.5 Z M8.5 6.5 L15.5 12 L8.5 17.5 Z M16 6.5 L23 12 L16 17.5 Z', fill: true },
  gear: { d: gear },
  help: { d: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0 M9.3 9.3a2.8 2.8 0 1 1 3.9 2.6c-.8.35-1.2 .9-1.2 1.8v.6 M12 17.4v.2', w: 1.9 },
  run: { d: 'M5 6l6 6-6 6 M12.5 6l6 6-6 6', w: 2.2 },
  halt: { d: 'M8 4.5h8l3.5 3.5v8l-3.5 3.5h-8l-3.5-3.5v-8z M9 12h6', w: 1.9 },
  fire: { d: 'M19 12a7 7 0 1 1-14 0a7 7 0 1 1 14 0 M12 2v5 M12 17v5 M2 12h5 M17 12h5 M12.6 12a.6 .6 0 1 1-1.2 0a.6 .6 0 1 1 1.2 0' },
  widen: { d: 'M2.5 12h7 M14.5 12h7 M2.5 12l3-3 M2.5 12l3 3 M21.5 12l-3-3 M21.5 12l-3 3 M12 6v12' },
  narrow: { d: 'M2 12h7 M15 12h7 M9 12l-3-3 M9 12l-3 3 M15 12l3-3 M15 12l3 3 M12 6v12' },
  all: { d: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z' },
  f_line: { d: 'M3 9h18 M3 15h18', w: 2.4 },
  f_wall: { d: 'M3 8h5v9H3z M9.5 8h5v9h-5z M16 8h5v9h-5z M5.5 8V3 M12 8V3 M18.5 8V3' },
  f_loose: { d: 'M4 7h.01 M12 7h.01 M20 7h.01 M8 12h.01 M16 12h.01 M4 17h.01 M12 17h.01 M20 17h.01', w: 3.4 },
  f_wedge: { d: 'M3 18L12 5l9 13 M8 18l4-6 4 6' },
  f_square: { d: 'M4 4h16v16H4z M9 9h6v6H9z' },
  m_skirmish: { d: 'M20 12H6 M10 7l-5 5 5 5 M15 5l3-2 M15 19l3 2 M20 8v8' },
  m_guard: { d: 'M12 3l7.5 2.8v5.4c0 4.6-3 8-7.5 9.8-4.5-1.8-7.5-5.2-7.5-9.8V5.8z M12 8v7 M9 11.5h6' },
  gold: { d: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0 M9.6 9.6h4.8v4.8H9.6z M12 4.6v2.2 M12 17.2v2.2 M4.6 12h2.2 M17.2 12h2.2' },
  wibawa: { d: 'M12 2v2.4 M3.2 11.6C5 6.2 19 6.2 20.8 11.6Z M6.4 8C8.8 5.6 15.2 5.6 17.6 8 M12 11.6V21 M10 21h4 M3.2 11.6v1.6 M7.6 11.6v1.6 M16.4 11.6v1.6 M20.8 11.6v1.6' },
  research: { d: 'M2.5 8.5Q12 6.5 21.5 8.5v7Q12 13.5 2.5 15.5z M6 10.4h12 M6 12.8h8.5 M4.2 12h.01' },
  season: { d: 'M3 9h10.5a3 3 0 1 0-3-3 M3 13h15a3 3 0 1 1-3 3 M3 17h7' },
  diplomacy: { d: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M5 17a3 3 0 0 0 3 3 M9 8h6 M9 11h6 M16.5 16.5a1.8 1.8 0 1 1-3.6 0a1.8 1.8 0 1 1 3.6 0' },
  tech: { d: 'M3.5 14.5c2.5 3.2 14.5 3.2 17 0 M3.5 14.5c4.5-2 12.5-2 17 0 M12 12.2c-1.6-2-.2-4.2 0-6.6c.2 2.4 1.6 4.6 0 6.6z M9 21h6 M12 17.2V21' },
  kingdom: { d: 'M12 2l3 3H9z M8.2 9h7.6L14 5h-4z M5 13.5h14l-3.2-4.5H8.2z M6.5 13.5V21h11v-7.5 M10.2 21v-4.2h3.6V21' },
  save: { d: 'M5 3.5h11l3 3V20.5H5z M8 3.5v5h7v-5 M8 20.5v-6.5h8v6.5' },
  menu: { d: 'M4 7h16 M4 12h16 M4 17h16' },
  sound: { d: 'M4 9h4l5-4v14l-5-4H4z M16.2 9.2a4 4 0 0 1 0 5.6 M18.8 6.6a7.6 7.6 0 0 1 0 10.8' },
  order: { d: 'M12 3.5v17 M8 20.5h8 M5 7h14 M5 7l-3 7h6z M19 7l-3 7h6z' },
  close: { d: 'M6 6l12 12 M18 6L6 18', w: 2.2 },
  build: { d: 'M13.5 3.5l6.5 6.5-3 3-6.5-6.5z M10.5 6.5L3.5 13.5l3 3 7-7 M15 18.5h6', w: 1.9 },
  army: { d: 'M5 19L17.5 4.5 M19 19L6.5 4.5 M3.5 15.5l5 5 M20.5 15.5l-5 5' },
  growth: { d: 'M12 21V10 M12 10c-3.5-.5-5.5-3-5.5-6.5 3.5 0 5.5 2.5 5.5 6.5z M12 14c3.5-.5 5.5-3 5.5-6 -3.5 0-5.5 2.5-5.5 6z' },
  dagger: { d: 'M20 4 L9.5 14.5 M20 4 L18.5 9 L11.5 16 M6.5 11.5 L12.5 17.5 M9 15 L4 20' },
  people: { d: 'M9 11a3.2 3.2 0 1 0 0-6.4a3.2 3.2 0 1 0 0 6.4z M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6 M16 11a2.6 2.6 0 1 0 0-5.2 M17.5 14.2c2 .6 3.5 2.6 3.5 5.8' },
  star: { d: 'M12 2.5l2.8 6.3 6.7.6-5 4.5 1.5 6.6L12 17l-6 3.5 1.5-6.6-5-4.5 6.7-.6z', fill: true },
  move: { d: 'M4 12h14 M13 6l6 6-6 6', w: 2 },
  marriage: { d: 'M9 20a6 6 0 1 1 3-11.2 M15 20a6 6 0 1 0-3-11.2 M9 5l3-3 3 3-3 3z', w: 1.8 },
  flame: { d: 'M12 21c-4 0-6-3-6-6 0-4 4-5 4-11 4 2 5 5 5 7 1 0 1-1 1-2 2 2 2 4 2 6 0 3-2 6-6 6z M12 21c-2 0-2-3 0-5 2 2 2 5 0 5', w: 1.8 },
  oar: { d: 'M4 20L15 9 M14 6c2-3 5-4 6-3s0 4-3 6l-3-3z M2 17c3 2 6 2 9 0s6-2 9 0', w: 1.8 },
  sea: { d: 'M2 16c2 0 2-1.6 4-1.6s2 1.6 4 1.6 2-1.6 4-1.6 2 1.6 4 1.6 2-1.6 4-1.6 M5 13l7-9 v9 M12 6.5l5 6.5', w: 1.8 },
  // buildings
  pemerintahan: { d: 'M12 2l3 3H9z M8.2 9h7.6L14 5h-4z M5 13.5h14l-3.2-4.5H8.2z M6.5 13.5V21h11v-7.5 M10.2 21v-4.2h3.6V21' },
  barak: { d: 'M4 20L17 7 M17 7l3-3 M15.6 4.6l3.8 3.8 M20 20L7 7 M7 7L4 4 M4.6 8.4l3.8-3.8' },
  panahan: { d: 'M6.5 3Q20 12 6.5 21 M6.5 3v18 M3 12h17.5 M17.5 9l3 3-3 3' },
  istal: { d: 'M7 21l1-7.5C6 12.4 5.2 9.4 8 6.5L11 3.5l.8 2.6c4.2.2 7.4 3.2 7.4 8l-3 .3-2.2-3.1L13 21z M10.6 9.2h.01' },
  bengkel: { d: 'M3 7.5h13c0 3 2 4.5 5 4.5v2h-6.5l2 4.5H6.5l2-4.5H6.2C4.2 14 3 11.2 3 7.5z' },
  pasar: { d: 'M3 9.5l2-5.5h14l2 5.5 M3 9.5c0 2.2 3.6 2.2 3.6 0 0 2.2 3.6 2.2 3.6 0 0 2.2 3.6 2.2 3.6 0 0 2.2 3.6 2.2 3.6 0 0 2.2 3.6 2.2 3.6 0 M5 12v8.5h14V12 M10 20.5v-5h4v5' },
  pelabuhan: { d: 'M12 7.2a2 2 0 1 0 0-4a2 2 0 1 0 0 4z M12 7.2V21 M8 10.5h8 M4 14c0 4.2 4 7 8 7s8-2.8 8-7 M4 14l2.4 1.2 M20 14l-2.4 1.2' },
  pertanian: { d: 'M12 21V9 M12 9c-3-1-4-3.8-4-6.2 3 0 4 3 4 6.2z M12 13c3-1 5-3.6 5-6-3 0-5 2.8-5 6z M12 17c-3-.8-5-3-5-5.2 3 0 5 2.2 5 5.2z' },
  ibadah: { d: 'M12 2v2.8 M10 4.8h4 M9.2 8.8a2.8 2.8 0 0 1 5.6 0 M6 13.5c0-2.8 2.6-4.7 6-4.7s6 1.9 6 4.7 M4 13.5h16 M5.5 13.5v3h13v-3 M3 20.5h18 M4.5 16.5v4 M19.5 16.5v4' },
  tembok: { d: 'M3 21V8h3v3h3V8h3v3h3V8h3v3h3V8 M21 8V21 M3 21h18 M3 15h18 M8.5 15v6 M15.5 15v6' },
};
// Building icons in each tradition's form: government seat, place of worship, walls and barracks.
const BUILDING_VARIANTS = {
  'pemerintahan:nusantara': 'M2 11 L12 4 L22 11 Z M6.5 11 L12 7.2 L17.5 11 M5 11v9.5 M19 11v9.5 M9.5 11v9.5 M14.5 11v9.5 M3 20.5h18',
  'pemerintahan:tenggara': 'M12 1.5v2.5 M6 12 L12 4.5 L18 12 M4 16 L12 8.5 L20 16 M3.5 16h17 M6 16v5 M18 16v5 M10 21v-3h4v3 M3 21h18 M6 12l-1.6-1.6 M18 12l1.6-1.6',
  'pemerintahan:tiongkok': 'M2 9 Q6 9 7 6 H17 Q18 9 22 9 M4 9h16 M5.5 9v4 M18.5 9v4 M2.5 13 Q6 13 6.5 11.5 H17.5 Q18 13 21.5 13 M5 13v8 M19 13v8 M10 21v-5h4v5 M3 21h18',
  'pemerintahan:jepang': 'M7 6.5 Q10 6 10.5 3.5 h3 Q14 6 17 6.5 M8 6.5v3 M16 6.5v3 M5 10 Q9 9.5 9.5 8 h5 Q15 9.5 19 10 M6.5 10v3 M17.5 10v3 M3.5 13 Q8 12.5 8.5 11 h7 Q16 12.5 20.5 13 M3 17h18 L19.5 21 H4.5 Z M5 13v4 M19 13v4',
  'pemerintahan:india': 'M4 21V11h16v10 M3 21h18 M4 11 Q4 7.5 7.5 7.5 M20 11 Q20 7.5 16.5 7.5 M7.5 7.5 Q12 1.5 16.5 7.5 M12 3.2V1.5 M9 21v-5 Q12 12.5 15 16 v5',
  'pemerintahan:persia': 'M3 21V7h18v14 M3 21h18 M8.5 21V12 Q12 6.5 15.5 12 V21 M3 7l2-2h14l2 2 M5.5 10v3 M18.5 10v3',
  'pemerintahan:stepa': 'M3 20.5 V14 Q3 8 12 7 Q21 8 21 14 V20.5 M2 20.5h20 M12 7V3 M12 3l3 1.5L12 6 M9.5 20.5v-4h5v4 M3 14h18',
  'pemerintahan:portugal': 'M4 21V10h7v11 M4 10V7.5h1.5V10 M6.8 7.5h1.5V10 M9.5 10V7.5H11V10 M11 14 L16 9.5 L21 14 M12 13.5V21 M20 13.5V21 M14.5 21v-4h3v4 M6.5 13.5h2v3h-2z M3 21h18 M4 7.5h7',
  'ibadah:hindubuddha': 'M12 1.5v2 M10 3.5h4 M9 7h6 M10 3.5l-1 3.5 M14 3.5l1 3.5 M7 11h10 M9 7l-2 4 M15 7l2 4 M5 15h14 M7 11l-2 4 M17 11l2 4 M4 21h16 M5 15v6 M19 15v6 M10 21v-3h4v3',
  'ibadah:islam': 'M5 21V12 M19 21V12 M5 12h14 M6.5 12 Q6.5 6 12 4.5 Q17.5 6 17.5 12 M12 4.5V2.5 M3 21h18 M2.5 21V7.5 M2.5 7.5l.9-2 .9 2 M10 21v-4 Q12 14.5 14 17v4',
  'ibadah:theravada': 'M12 1.5V6 M9.5 9.5 Q12 6 14.5 9.5 M7 15 Q7 9.5 12 9.5 Q17 9.5 17 15 M5 15h14 M6 18h12 M5 15v3 M19 15v3 M3.5 21h17 M6 18v3 M18 18v3',
  'ibadah:mahayana': 'M12 1.5v2 M8.5 3.5h7 M6 7 Q8.5 6.5 9 3.5 M18 7 Q15.5 6.5 15 3.5 M6 7h12 M8 7v3 M16 7v3 M4.5 10.5 Q7.5 10 8 7.5 M19.5 10.5 Q16.5 10 16 7.5 M4.5 10.5h15 M6.5 10.5v4 M17.5 10.5v4 M3 14.5h18 M5 14.5v6.5 M19 14.5v6.5 M3 21h18 M10 21v-3h4v3',
  'ibadah:shinto': 'M2.5 5 Q12 3.2 21.5 5 M4 8.5h16 M6.5 4.8V21 M17.5 4.8V21 M12 4.2v4.3 M3 21h18',
  'ibadah:stepa': 'M4 21 Q12 12 20 21 M7.5 21 Q12 15.5 16.5 21 M12 13V3 M12 3l4 2-4 2 M8.5 16 L7 8 M15.5 16 L17 8 M3 21h18',
  'ibadah:kristen': 'M12 1.5v5 M10 3.3h4 M7.5 11 L12 6.5 L16.5 11 M8.5 10.5V21 M15.5 10.5V21 M8.5 15 L4 17v4 M15.5 15 L20 17v4 M10.5 21v-3.5 Q12 15.5 13.5 17.5V21 M3 21h18 M12 11.2v.2',
  'tembok:nusantara': 'M2 21V12h7v9 M15 21V12h7v9 M9 21V9 L10.5 6 L11 3 M15 21V9 L13.5 6 L13 3 M2 21h20 M2 15h7 M15 15h7 M2 18h7 M15 18h7',
  'tembok:tiongkok': 'M3 21V12h18v9 M2 21h20 M9.5 21v-5 Q12 13.5 14.5 16v5 M5 12V9h14v3 M2.5 9 Q6 9 7 6.5 H17 Q18 9 21.5 9 M3 12h18',
  'tembok:jepang': 'M2 21 L4 14 H20 L22 21 Z M4 14V11h16v3 M3.5 11 Q8 10.5 9 8.5 H15 Q16 10.5 20.5 11 M8 8.5V6 h8v2.5 M7 6 Q10 5.8 11 4 h2 Q14 5.8 17 6 M7 17.5h10',
  'tembok:india': 'M2 21V9 a2.5 2.5 0 0 1 5 0 V21 M17 21V9 a2.5 2.5 0 0 1 5 0 V21 M7 21V12h10v9 M7 12v-1.5h1.6V12 M10.2 12v-1.5h1.6V12 M13.4 12v-1.5h1.6V12 M10 21v-4 Q12 14.5 14 17v4 M1.5 21h21',
  'tembok:portugal': 'M2 21V13h20v8 M2 21h20 M2 13v-2h2.5v2 M19.5 13v-2H22v2 M7 21V5h10v16 M7 5V3h2.4v2 M10.8 5V3h2.4v2 M14.6 5V3H17v2 M10 21v-4 Q12 14.5 14 17v4 M10.5 9h3v3h-3z',
  'tembok:stepa': 'M3 21V8l1-2 1 2v13 M7 21V7l1-2 1 2v14 M11 21V8l1-2 1 2v13 M15 21V7l1-2 1 2v14 M19 21V8l1-2 1 2v13 M2 12h20 M2 17h20',
  'barak:nusantara': 'M12 1.5v21 M10.3 5 L12 1.5 L13.7 5 M8 8.5 Q12 6.5 16 8.5 Q17 13 12 19.5 Q7 13 8 8.5Z',
  'barak:jepang': 'M4 20 Q12 13 19 4 M3 17.5l3 3 M20 20 Q12 13 5 4 M21 17.5l-3 3',
  'barak:tiongkok': 'M6 21V3 M6 3l2 2 M6 6.5h4 M3 6 Q6 4 6 8.5 M21 14 a5 5 0 1 1 -10 0 a5 5 0 1 1 10 0 M16 11.5v5 M13.5 14h5',
  'barak:india': 'M4 20 L17 7 M20 20 L7 7 M12 9.5 a5 5 0 1 1 0 10 a5 5 0 1 1 0 -10',
  'barak:portugal': 'M4 20 L16.5 7.5 M14 5.5l4.5 4.5 M17.5 6.5 L20 4 M12.5 10 a5.5 5.5 0 1 1 -3 10 M9 15 a4.5 4.5 0 1 1 9 0 a4.5 4.5 0 1 1 -9 0',
  'barak:stepa': 'M5 3 Q15 12 5 21 M5 3v18 M15 21 Q20 12 16 3 M14 6.5l4-1.5',
};
const CUL_ALIAS = { korea: 'tiongkok', persia: 'india' };
const ICON_ALIAS = { 'pemerintahan:korea': 'pemerintahan:tiongkok', 'tembok:tenggara': 'tembok:nusantara', 'barak:korea': 'barak:tiongkok', 'barak:tenggara': 'barak:nusantara' };
export function buildingIcon(type, culture, religion, size = 26) {
  const key = type === 'ibadah' ? `ibadah:${religion}` : `${type}:${culture}`;
  const d = BUILDING_VARIANTS[key] || BUILDING_VARIANTS[ICON_ALIAS[key]] || BUILDING_VARIANTS[`${type}:${CUL_ALIAS[culture]}`];
  if (!d) return uiIcon(type, size);
  return `<svg class="uic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
export function uiIcon(name, size = 20, color = 'currentColor') {
  const ic = UI_ICONS[name]; if (!ic) return '';
  return `<svg class="uic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ic.d}" fill="${ic.fill ? color : 'none'}" stroke="${ic.fill ? 'none' : color}" stroke-width="${ic.w || 1.7}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
