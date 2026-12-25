// Benda lepas (helm, perisai, lengan, tombak): cukup banyak untuk laga besar, dan yang terlalu jauh tidak digambar.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PIECES, Pieces } from '../../game/src/render3d/gore.js';

const HELMET = 4, make = size => new Pieces(new THREE.BoxGeometry(size, size, size), { map: null }, { value: 0 }, { bit: HELMET }), flat = () => 0;
const drop = (p, x, z) => p.launch({ side: 0, variant: 0.5 }, new THREE.Vector3(x, 1, z), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion(), true);

assert.ok(PIECES >= 96, `hanya ${PIECES} benda per jenis`);
{ // penuh, lalu yang tertua diganti
  const p = make(0.3); for (let i = 0; i < PIECES + 10; i++) drop(p, i, 0); p.tick(0.016, () => {}, flat);
  assert.equal(p.count, PIECES); assert.ok(!p.list.some(o => o.p.x < 10), 'yang tertua harus diganti lebih dulu');
}
{ // jauh dari kamera: tidak digambar; dekat: digambar lagi; bayangan hanya untuk yang dekat
  const p = make(0.3); for (let i = 0; i < 100; i++) drop(p, i, 0); const at = x => { p.tick(0.016, () => {}, flat, new THREE.Vector3(x, 1, 0)); return p.count; };
  assert.equal(at(1000), 0); const seen = at(0); assert.ok(seen > 30 && seen < 100, `terlihat ${seen}`); assert.equal(p.near, 24);
  const m = new THREE.Matrix4(), v = new THREE.Vector3(); for (let i = 0; i < p.near; i++) { p.getMatrixAt(i, m); assert.ok(v.setFromMatrixPosition(m).x < 24, 'yang dekat ditulis lebih dulu'); }
  p.onBeforeShadow(); assert.equal(p.count, 24); p.onAfterShadow(); assert.equal(p.count, seen); assert.equal(p.list.length, 100, 'yang tidak digambar tetap tersimpan');
}
{ // benda besar terlihat dari lebih jauh, dan yang jatuh akhirnya diam di tanah
  assert.ok(make(0.9).reach > make(0.3).reach); const p = make(0.3); p.launch({ side: 0, variant: 0.5 }, new THREE.Vector3(0, 2, 0), new THREE.Vector3(1, 2, 0), new THREE.Vector3(3, 0, 0), new THREE.Quaternion());
  let hits = 0; for (let i = 0; i < 400; i++) p.tick(1 / 60, () => { hits++; }, flat, new THREE.Vector3()); assert.ok(hits > 0); assert.equal(p.list[0].moving, false); assert.ok(Math.abs(p.list[0].p.y - 0.15) < 0.01);
}
console.log(`gore ok: ${PIECES} benda per jenis, yang jauh dilewati, yang tertua diganti`);
