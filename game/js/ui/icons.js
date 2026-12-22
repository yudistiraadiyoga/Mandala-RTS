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
  if (!P2D[cls]) P2D[cls] = new Path2D((ICONS[cls] || ICONS.spear).d);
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
  people: { d: 'M9 11a3.2 3.2 0 1 0 0-6.4a3.2 3.2 0 1 0 0 6.4z M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6 M16 11a2.6 2.6 0 1 0 0-5.2 M17.5 14.2c2 .6 3.5 2.6 3.5 5.8' },
  star: { d: 'M12 2.5l2.8 6.3 6.7.6-5 4.5 1.5 6.6L12 17l-6 3.5 1.5-6.6-5-4.5 6.7-.6z', fill: true },
  move: { d: 'M4 12h14 M13 6l6 6-6 6', w: 2 },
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
export function uiIcon(name, size = 20, color = 'currentColor') {
  const ic = UI_ICONS[name]; if (!ic) return '';
  return `<svg class="uic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ic.d}" fill="${ic.fill ? color : 'none'}" stroke="${ic.fill ? 'none' : color}" stroke-width="${ic.w || 1.7}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
