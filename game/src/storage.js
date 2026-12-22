// Save files: through the desktop launcher's local API when available, otherwise browser storage.
let mode = null;
async function detect() {
  if (mode) return mode;
  try {
    const r = await fetch('/api/ping', { cache: 'no-store' });
    mode = r.ok && (await r.json()).ok ? 'api' : 'local';
  } catch { mode = 'local'; }
  return mode;
}
const LS_PREFIX = 'mandala.save.';
function lsGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }

export async function listSaves() {
  if (await detect() === 'api') {
    try { const r = await fetch('/api/saves'); if (r.ok) return await r.json(); } catch { /* fall through */ }
  }
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); if (!k.startsWith(LS_PREFIX)) continue;
      const meta = JSON.parse(lsGet(k + '.meta') || 'null');
      if (k.endsWith('.meta')) continue;
      out.push({ name: k.slice(LS_PREFIX.length), ...(meta || {}) });
    }
  } catch { /* storage unavailable */ }
  return out.sort((a, b) => (b.time || 0) - (a.time || 0));
}
export async function saveGame(name, data, meta) {
  const payload = JSON.stringify({ meta: { ...meta, time: Date.now() }, data });
  if (await detect() === 'api') {
    try { const r = await fetch('/api/save?name=' + encodeURIComponent(name), { method: 'POST', body: payload }); if (r.ok) return true; } catch { /* fall through */ }
  }
  return lsSet(LS_PREFIX + name, payload) && lsSet(LS_PREFIX + name + '.meta', JSON.stringify({ ...meta, time: Date.now() }));
}
export async function loadGame(name) {
  let txt = null;
  if (await detect() === 'api') {
    try { const r = await fetch('/api/save?name=' + encodeURIComponent(name)); if (r.ok) txt = await r.text(); } catch { /* fall through */ }
  }
  if (!txt) txt = lsGet(LS_PREFIX + name);
  if (!txt) return null;
  const obj = JSON.parse(txt);
  return obj.data;
}
export async function deleteSave(name) {
  if (await detect() === 'api') { try { await fetch('/api/save?name=' + encodeURIComponent(name), { method: 'DELETE' }); } catch { /* ignore */ } }
  try { localStorage.removeItem(LS_PREFIX + name); localStorage.removeItem(LS_PREFIX + name + '.meta'); } catch { /* ignore */ }
}
export async function isDesktop() { return (await detect()) === 'api'; }
export async function quitApp() {
  if (await detect() === 'api') { try { await fetch('/api/quit', { method: 'POST' }); } catch { /* ignore */ } }
  window.close();
}
export function heartbeat() {
  detect().then(m => {
    if (m !== 'api') return;
    setInterval(() => fetch('/api/ping', { cache: 'no-store' }).catch(() => {}), 5000);
    // tell the launcher the window is closing; it waits briefly in case this is just a reload
    window.addEventListener('pagehide', () => { try { navigator.sendBeacon('/api/bye'); } catch { /* ignore */ } });
  });
}
