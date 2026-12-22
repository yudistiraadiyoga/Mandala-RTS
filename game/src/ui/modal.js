// Modal dialogs.
import { T } from '../i18n/index.js';
import { el } from '../core/util.js';
import { audio } from '../audio.js';

let layer = null;
export function setModalLayer(node) { layer = node; }

export function modal({ title, body, buttons = [{ text: T("Tutup") }], wide = false, kind = '', onClose = null, dismiss = true }) {
  return new Promise(resolve => {
    const box = el('div', { class: `modal ${wide ? 'wide' : ''} ${kind ? 'kind-' + kind : ''}` });
    const back = el('div', { class: 'modal-back' }, box);
    const close = v => { back.remove(); document.removeEventListener('keydown', key); onClose?.(v); resolve(v); };
    const key = e => {
      if (e.key === 'Escape' && dismiss) { e.stopPropagation(); close(null); }
      if (e.key === 'Enter') { const def = buttons.find(b => b.primary) || (buttons.length === 1 ? buttons[0] : null); if (def) { e.preventDefault(); close(def.value ?? def.text); } }
    };
    if (title) box.append(el('h2', {}, title));
    const content = el('div', { class: 'modal-body' });
    if (typeof body === 'string') content.innerHTML = body; else if (body) content.append(body);
    box.append(content);
    if (buttons.length) {
      const row = el('div', { class: 'modal-buttons' });
      for (const b of buttons) {
        const btn = el('button', { class: b.primary ? 'btn-primary' : b.danger ? 'btn-danger' : '', disabled: b.disabled }, b.text);
        btn.addEventListener('click', () => close(b.value ?? b.text));
        row.append(btn);
      }
      box.append(row);
    }
    if (dismiss) back.addEventListener('mousedown', e => { if (e.target === back) close(null); });
    document.addEventListener('keydown', key);
    (layer || document.body).append(back);
    audio.play('ui_open');
    box.closeModal = close;
    const first = box.querySelector('.btn-primary'); if (first) setTimeout(() => first.focus(), 30);
  });
}
export const alertBox = (title, text, kind) => modal({ title, body: T("<p>{0}</p>", text), kind, buttons: [{ text: T("Baik"), primary: true }] });
export function confirmBox(title, text, okText = 'Ya', cancelText = T("Batal")) {
  return modal({ title, body: T("<p>{0}</p>", text), buttons: [{ text: cancelText, value: false }, { text: okText, value: true, primary: true }] }).then(v => v === true);
}
export function toast(text, kind = '') {
  const t = el('div', { class: `toast ${kind}` }, text);
  if (kind === 'bad') audio.play('ui_error'); else audio.play('notify', { vol: 0.5 });
  (layer || document.body).append(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3200);
}
