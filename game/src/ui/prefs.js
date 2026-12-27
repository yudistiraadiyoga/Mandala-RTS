// Pilihan tampilan milik pemain: ukuran antarmuka, warna yang aman bagi buta warna, dan pengingat yang dimatikan.
// Ukuran bekerja lewat satu variabel CSS, --ui. Panel memakai `zoom: var(--ui)`; kanvas peta dan pertempuran tidak ikut berubah.
const KEY = 'mandala.ui';
export const UI_SIZES = ['auto', 0.9, 1, 1.15, 1.3, 1.5];
const DEFAULTS = { size: 'auto', safeColors: false, steps: true, remind: true, battleHelp: true, logOpen: true, agendaOpen: true };
export const prefs = { ...DEFAULTS };
try { Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* tanpa penyimpanan */ }
const width = () => globalThis.innerWidth || 1366, height = () => globalThis.innerHeight || 768;
// Layar besar mendapat antarmuka yang lebih besar, supaya tulisan tetap terbaca dari jarak duduk yang sama.
const autoSize = () => { const k = Math.min(width() / 1600, height() / 880); return k >= 1.55 ? 1.5 : k >= 1.3 ? 1.3 : k >= 1.12 ? 1.15 : 1; };
export const uiScale = () => prefs.size === 'auto' ? autoSize() : +prefs.size || 1;
export const safeColors = () => prefs.safeColors;
export function savePrefs(change = {}) { Object.assign(prefs, change); try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* tanpa penyimpanan */ } applyPrefs(); }
// Kelas lebar dihitung dari ruang yang tersisa setelah diperbesar; aturan @media hanya tahu lebar jendela.
export function applyPrefs() {
  const root = document.documentElement, k = uiScale(), w = width() / k;
  root.style.setProperty('--ui', k); root.classList.toggle('w-1440', w <= 1440); root.classList.toggle('w-1280', w <= 1280); root.classList.toggle('w-1180', w <= 1180); root.classList.toggle('w-1000', w <= 1000);
  root.classList.toggle('h-700', height() / k <= 700); root.classList.toggle('safe-colors', prefs.safeColors);
}
export function initPrefs() { applyPrefs(); window.addEventListener('resize', applyPrefs); }
