// Modal dialogs. Only the dialog on top listens to the keyboard; focus stays inside it and returns to where it was.
import { T } from '../i18n/index.js';
import { el } from '../core/util.js';
import { audio } from '../audio.js';
import { uiIcon } from './icons.js';

let layer = null;
const open = [];
export function setModalLayer(node) { layer = node; }
const top = () => { while (open.length && !open.at(-1).back.isConnected) open.pop(); return open.at(-1) || null; };
export const closeTop = v => top()?.close(v ?? null);
const FOCUS = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea, a[href], [tabindex="0"]';

document.addEventListener('keydown', e => {
  const d = top(); if (!d) return;
  if (e.key === 'Escape' && d.dismiss) { e.stopPropagation(); e.preventDefault(); d.close(null); }
  else if (e.key === 'Enter' && !e.repeat) {
    // A focused button answers for itself, so Enter on "Batal" cancels.
    const at = document.activeElement; if (d.box.contains(at) && at.matches('button, select, textarea, a, summary, input[type=checkbox]')) { e.stopPropagation(); return; }
    const def = d.buttons.find(b => b.primary) || (d.buttons.length === 1 ? d.buttons[0] : null); if (def && !def.disabled) { e.preventDefault(); e.stopPropagation(); d.close(def.value ?? def.text); }
  } else if (e.key === 'Tab') {
    const list = [...d.box.querySelectorAll(FOCUS)].filter(x => x.offsetParent !== null); if (!list.length) { e.preventDefault(); return; }
    const at = list.indexOf(document.activeElement), to = e.shiftKey ? at <= 0 ? list.length - 1 : -1 : at < 0 || at === list.length - 1 ? 0 : -1; if (to >= 0) { e.preventDefault(); list[to].focus(); } e.stopPropagation();
  }
});

// `list`: the buttons stand under each other, for menus. `safe`: the first focus goes to the first button instead of the primary one.
export function modal({ title, body, buttons = [{ text: T("Tutup") }], wide = false, kind = '', onClose = null, dismiss = true, list = false, safe = false }) {
  return new Promise(resolve => {
    const back = el('div', { class: 'modal-back' }), before = document.activeElement;
    const box = el('div', { class: `modal ${wide ? 'wide' : ''} ${list ? 'as-list' : ''} ${kind ? 'kind-' + kind : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title || null, tabindex: '-1' });
    back.append(box); let done = false;
    const close = v => { if (done) return; done = true; const i = open.indexOf(me); if (i >= 0) open.splice(i, 1); back.remove(); if (before?.isConnected && before !== document.body) before.focus({ preventScroll: true }); onClose?.(v); resolve(v); };
    const me = { back, box, buttons, dismiss, close };
    if (title) box.append(el('h2', {}, title));
    if (dismiss) box.append(el('button', { class: 'modal-x', title: T('Tutup (Esc)'), 'aria-label': T('Tutup (Esc)'), html: uiIcon('close', 18), onclick: () => close(null) }));
    const content = el('div', { class: 'modal-body' });
    if (typeof body === 'string') content.innerHTML = body; else if (body) content.append(body);
    if (content.childNodes.length) box.append(content);
    let first = null;
    if (buttons.length) {
      const row = el('div', { class: 'modal-buttons' });
      for (const b of buttons) {
        const btn = el('button', { class: b.primary ? 'btn-primary' : b.danger ? 'btn-danger' : '', disabled: b.disabled, html: b.icon ? uiIcon(b.icon, 20) : null }); btn.append(b.icon ? el('span', {}, b.text) : b.text); if (b.note) btn.append(el('small', {}, b.note));
        btn.addEventListener('click', () => close(b.value ?? b.text)); if (b.left) btn.classList.add('to-left');
        if (!first || b.primary && !safe) first = btn; row.append(btn);
      }
      box.append(row);
    }
    if (dismiss) back.addEventListener('mousedown', e => { if (e.target === back) close(null); });
    open.push(me); (layer || document.body).append(back);
    audio.play('ui_open');
    box.closeModal = close;
    const to = content.querySelector('[autofocus]') || first || box; setTimeout(() => { if (!done && !box.contains(document.activeElement)) { to.focus({ preventScroll: true }); if (to.matches('input[type=text]')) to.select(); } }, 30);
  });
}
export const alertBox = (title, text, kind) => modal({ title, body: T("<p>{0}</p>", text), kind, buttons: [{ text: T("Baik"), primary: true }] });
export function confirmBox(title, text, okText = 'Ya', cancelText = T("Batal")) {
  return modal({ title, body: T("<p>{0}</p>", text), buttons: [{ text: cancelText, value: false }, { text: okText, value: true, primary: true }] }).then(v => v === true);
}
// For steps that cannot be undone: a red button, and Enter means "cancel" until the player moves to it.
export function confirmDanger(title, text, okText, cancelText = T("Batal")) {
  return modal({ title, body: T("<p>{0}</p>", text), safe: true, kind: 'bad', buttons: [{ text: cancelText, value: false }, { text: okText, value: true, danger: true }] }).then(v => v === true);
}
// Messages stack under each other and stay long enough to read.
let pile = null;
export function toast(text, kind = '') {
  if (!pile?.isConnected) { pile = el('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(pile); }
  for (const x of pile.children) if (x.textContent === text) x.remove();
  const t = el('div', { class: `toast ${kind}` }, text), ms = Math.min(7000, 2200 + text.length * 45);
  if (kind === 'bad') audio.play('ui_error'); else audio.play('notify', { vol: 0.5 });
  pile.append(t); while (pile.children.length > 4) pile.firstChild.remove();
  t.addEventListener('click', () => t.remove()); setTimeout(() => t.classList.add('out'), ms); setTimeout(() => t.remove(), ms + 600);
}
