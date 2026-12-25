// Pembuka .glb yang dimampatkan scripts/pack-models.mjs (EXT_meshopt_compression): hasilnya .glb biasa yang bisa dibaca parseGlb() di kit.js
// maupun GLTFLoader. Berkas yang tidak dimampatkan dikembalikan apa adanya, jadi kedua bentuk boleh ada di game/assets/models/.
const EXT = 'EXT_meshopt_compression', even = n => n + 3 & ~3;

export async function unpack(buffer) {
  const head = new DataView(buffer), n = head.getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, n)));
  if (!doc.extensionsUsed?.includes(EXT)) return buffer;
  const { MeshoptDecoder: M } = await import('three/addons/libs/meshopt_decoder.module.js'); await M.ready;
  let size = 0; const views = doc.bufferViews.map(v => { const at = size; size = even(size + v.byteLength); return at; }), bin = new Uint8Array(size);
  doc.bufferViews.forEach((v, i) => {
    const e = v.extensions?.[EXT], out = bin.subarray(views[i], views[i] + v.byteLength);
    if (e) M.decodeGltfBuffer(out, e.count, e.byteStride, new Uint8Array(buffer, 28 + n + (e.byteOffset || 0), e.byteLength), e.mode, e.filter); else out.set(new Uint8Array(buffer, 28 + n + (v.byteOffset || 0), v.byteLength));
    v.buffer = 0; v.byteOffset = views[i]; delete v.extensions;
  });
  for (const k of ['extensionsUsed', 'extensionsRequired']) { doc[k] = (doc[k] || []).filter(x => x !== EXT); if (!doc[k].length) delete doc[k]; }
  doc.buffers = [{ byteLength: size }]; return joinGlb(doc, bin);
}

// Satukan JSON dan data menjadi satu berkas .glb. Panjang `bin` harus kelipatan 4.
export function joinGlb(doc, bin) {
  const text = new TextEncoder().encode(JSON.stringify(doc)), n = even(text.length), out = new Uint8Array(28 + n + bin.length), v = new DataView(out.buffer);
  v.setUint32(0, 0x46546C67, true); v.setUint32(4, 2, true); v.setUint32(8, out.length, true); v.setUint32(12, n, true); v.setUint32(16, 0x4E4F534A, true); out.fill(32, 20, 20 + n); out.set(text, 20);
  v.setUint32(20 + n, bin.length, true); v.setUint32(24 + n, 0x004E4942, true); out.set(bin, 28 + n); return out.buffer;
}
