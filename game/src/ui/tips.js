// Keterangan melayang untuk seluruh permainan. Menggantikan tooltip bawaan peramban yang lambat, kecil, dan tidak muncul bagi pemakai keyboard.
// Kode lain tetap menulis atribut `title`; berkas ini memindahkannya ke data-tip begitu elemennya disentuh kursor atau mendapat fokus.
import { el } from '../core/util.js';
import { uiScale } from './prefs.js';

const WAIT = 260, HOLD = 450, GAP = 8;
let box = null, host = null, timer = 0, watch = 0, warm = 0;

function take(node) {
  const e = node?.closest?.('[title], [data-tip]'); if (!e) return null;
  const t = e.getAttribute('title');
  if (t !== null) {
    if (t) e.dataset.tip = t; else delete e.dataset.tip;
    if (t && !e.hasAttribute('aria-label') && !e.textContent.trim()) e.setAttribute('aria-label', t);
    e.removeAttribute('title');
  }
  return e.dataset.tip ? e : take(e.parentElement);
}
function show(e) {
  if (!e.isConnected) return; const text = e.dataset.tip, cut = text.indexOf('\n');
  box.replaceChildren(...(cut > 0 ? [el('b', {}, text.slice(0, cut)), text.slice(cut + 1)] : [text])); box.classList.remove('hidden'); host = e; warm = Date.now();
  const k = uiScale(), a = e.getBoundingClientRect(), b = box.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  const below = a.bottom + GAP + b.height <= H - 4, top = below ? a.bottom + GAP : a.top - GAP - b.height >= 4 ? a.top - GAP - b.height : Math.max(4, H - b.height - 4);
  box.style.left = Math.max(4, Math.min(W - b.width - 4, a.left + a.width / 2 - b.width / 2)) / k + 'px'; box.style.top = top / k + 'px';
  clearInterval(watch); watch = setInterval(() => { if (!host?.isConnected || host.dataset.tip !== text && host.getAttribute('title') === null) hide(); }, 200);
}
export function hide() { clearTimeout(timer); clearInterval(watch); timer = 0; if (host) warm = Date.now(); host = null; box?.classList.add('hidden'); }
function plan(node, wait) {
  const e = take(node); if (e && e === host) return; hide(); if (!e) return;
  timer = setTimeout(() => show(e), Date.now() - warm < 400 ? 40 : wait);
}
export function initTips() {
  box = el('div', { class: 'tooltip hidden', role: 'tooltip' }); document.body.append(box);
  document.addEventListener('pointerover', e => { if (e.pointerType !== 'touch' && !e.buttons) plan(e.target, WAIT); });
  document.addEventListener('pointerout', e => { if (e.pointerType !== 'touch' && !e.relatedTarget) hide(); });
  document.addEventListener('pointerdown', e => { hide(); if (e.pointerType === 'touch') plan(e.target, HOLD); });
  document.addEventListener('pointerup', e => { if (e.pointerType === 'touch') { clearTimeout(timer); if (host) setTimeout(hide, 2500); } });
  document.addEventListener('focusin', e => { if (e.target.matches?.(':focus-visible')) plan(e.target, WAIT * 2); });
  document.addEventListener('focusout', hide); document.addEventListener('wheel', hide, { passive: true, capture: true });
  document.addEventListener('keydown', e => { if (e.key !== 'Tab' && e.key !== 'Shift') hide(); }, true);
}
