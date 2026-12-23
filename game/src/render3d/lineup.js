// Jajar prajurit untuk memeriksa model: 3d.html?jajar=8&klip=0&fase=0.3&lod=0. Pengganti sumber data simulasi di Crowd.
import * as THREE from 'three';

// Tiap jenis model satu baris; baris belakang memakai ekspresi berikutnya.
export function lineup({ perRow = 8, lod = 0, clip = 0, phase = 0, blood = 0, lost = 0, kinds = 2, lods = 3, turn = 0, rows = 5, gap = 1.05, wide = 0 } = {}) {
  if (wide) return parade({ lod, clip, phase, blood, lost, kinds, lods, turn, gap, wide });
  const n = perRow * rows, groups = kinds * lods, make = size => Array.from({ length: groups }, () => new Float32Array(n * size));
  const b = { count: new Uint32Array(groups), matrix: make(16), anim: make(4), look: make(3), soldiers: n * kinds };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  for (let kind = 0; kind < kinds; kind++) {
    const g = kind * lods + lod; b.count[g] = n;
    for (let i = 0; i < n; i++) {
      const col = i % perRow, row = Math.floor(i / perRow);
      p.set((col - (perRow - 1) / 2) * 1.05 + (kind - 0.5) * (perRow * 1.05 + 0.6), 0, -row * 2); q.setFromAxisAngle(up, turn);
      m.compose(p, q, one).toArray(b.matrix[g], i * 16);
      b.anim[g].set([clip, phase, row, blood], i * 4); b.look[g].set([kind, ((i * 5) % 16 + 0.5) / 16, lost], i * 3);
    }
  }
  b.play = t => { for (const a of b.anim) for (let i = 1; i < a.length; i += 4) a[i] = (phase + t) % 1; };
  return b;
}

// Satu orang per jenis, `wide` jenis per baris, untuk memeriksa banyak unit sekaligus: 3d.html?unit=jpn,kor&lebar=8
function parade({ lod, clip, phase, blood, lost, kinds, lods, turn, gap, wide }) {
  const groups = kinds * lods, make = size => Array.from({ length: groups }, () => new Float32Array(size));
  const b = { count: new Uint32Array(groups), matrix: make(16), anim: make(4), look: make(3), soldiers: kinds };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), one = new THREE.Vector3(1, 1, 1);
  for (let k = 0; k < kinds; k++) {
    const g = k * lods + lod, row = Math.floor(k / wide), n = Math.min(wide, kinds - row * wide); b.count[g] = 1;
    m.compose(new THREE.Vector3((k % wide - (n - 1) / 2) * gap, 0, -row * gap * 1.6), q, one).toArray(b.matrix[g], 0);
    b.anim[g].set([clip, phase, 0, blood]); b.look[g].set([0, ((k * 5) % 16 + 0.5) / 16, lost]);
  }
  b.play = t => { for (const a of b.anim) a[1] = (phase + t) % 1; };
  return b;
}
