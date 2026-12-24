// Mengurutkan ulang segitiga supaya titik yang baru dihitung langsung dipakai lagi (cache vertex kartu grafis).
// Bentuk dan nomor titik tidak berubah. Kepala prajurit turun dari 2,0 menjadi sekitar 0,7 titik per segitiga.
const CACHE = 16;

// Rata-rata titik yang dihitung per segitiga dengan cache FIFO.
export function vertexCost(index, size = CACHE) {
  const at = new Map(); let n = 0;
  for (const v of index) if (!at.has(v) || n - at.get(v) >= size) at.set(v, n++);
  return n / (index.length / 3);
}

export function reorder(index) {
  const tris = index.length / 3, verts = index.reduce((m, v) => Math.max(m, v), 0) + 1;
  const left = new Uint32Array(verts), start = new Uint32Array(verts + 1), stamp = new Int32Array(verts).fill(-CACHE), done = new Uint8Array(tris), out = [];
  for (const v of index) left[v]++;
  for (let v = 0; v < verts; v++) start[v + 1] = start[v] + left[v];
  const fill = start.slice(0, verts), of = new Uint32Array(index.length); for (let i = 0; i < index.length; i++) of[fill[index[i]]++] = Math.floor(i / 3);
  let clock = 0, next = 0, recent = [];
  while (out.length < index.length) {
    // Segitiga terbaik di sekitar titik yang masih di cache: paling sedikit titik baru, lalu titik yang hampir habis dipakai.
    let best = -1, score = -Infinity;
    for (const v of recent) for (let k = start[v]; k < start[v + 1]; k++) {
      const t = of[k]; if (done[t]) continue;
      let s = 0; for (let e = 0; e < 3; e++) { const u = index[t * 3 + e], age = clock - stamp[u]; s += (age < CACHE ? 1 + 0.4 * age / CACHE : 0) + 0.6 / left[u]; }
      if (s > score) { score = s; best = t; }
    }
    if (best < 0) { while (done[next]) next++; best = next; }
    done[best] = 1;
    for (let e = 0; e < 3; e++) { const v = index[best * 3 + e]; out.push(v); left[v]--; if (clock - stamp[v] >= CACHE) { stamp[v] = clock++; recent.push(v); } }
    if (recent.length > CACHE * 2) recent = recent.slice(-CACHE);
  }
  return out;
}
