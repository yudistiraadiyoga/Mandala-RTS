// Prajurit sementara untuk menguji jembatan dan anggaran gambar. Diganti model Blender di Slice 2.
// Jumlah segitiga tiap LOD sengaja mendekati anggaran model akhir, supaya angka FPS tetap berarti.
import * as THREE from 'three';
import { bakeVat } from './vat.js';

const SKIN = 0xb98058, CLOTH = 0xffffff, IRON = 0x8d9297, WOOD = 0x6b4a2c, DARK = 0x2a1d16;
// Bagian tubuh yang bergerak bersama. Angka y adalah sendinya.
const BODY = 0, LEG_L = 1, LEG_R = 2, ARM_L = 3, ARM_R = 4;
const JOINT = [0, 0.88, 0.88, 1.38, 1.38];

function parts(lod) {
  const q = [3, 1, 0][lod], seg = [14, 7, 4][lod], g = [];
  const add = (geo, color, part, x, y, z, cloth = 0, rx = 0) => { geo.rotateX(rx); geo.translate(x, y, z); g.push({ geo, color, part, cloth }); };
  const tube = (r1, r2, h) => new THREE.CylinderGeometry(r1, r2, h, seg, 1 + q);
  const ball = r => new THREE.SphereGeometry(r, seg, Math.max(3, seg - 2));
  add(tube(0.2, 0.17, 0.62), CLOTH, BODY, 0, 1.14, 0, 1);
  add(tube(0.18, 0.25, 0.32), CLOTH, BODY, 0, 0.74, 0, 1);
  add(ball(0.115), SKIN, BODY, 0, 1.6, 0.01);
  add(lod < 2 ? new THREE.SphereGeometry(0.135, seg, Math.max(3, seg >> 1), 0, Math.PI * 2, 0, Math.PI * 0.42) : new THREE.ConeGeometry(0.14, 0.12, seg), IRON, BODY, 0, lod < 2 ? 1.625 : 1.72, -0.01);
  for (const [s, leg, arm] of [[-1, LEG_L, ARM_L], [1, LEG_R, ARM_R]]) {
    add(tube(0.085, 0.06, 0.86), SKIN, leg, s * 0.1, 0.45, 0);
    add(tube(0.06, 0.045, 0.56), SKIN, arm, s * 0.26, 1.12, 0.03);
    if (lod === 2) continue;
    add(new THREE.BoxGeometry(0.1, 0.07, 0.25), DARK, leg, s * 0.1, 0.035, 0.05);
    add(ball(0.055), SKIN, arm, s * 0.26, 0.82, 0.05);
    add(ball(0.11), IRON, arm, s * 0.24, 1.38, 0);
    // Wajah: mata dan alis. Hidung dan mulut di bawah.
    add(new THREE.BoxGeometry(0.03, 0.016, 0.012), DARK, BODY, s * 0.042, 1.625, 0.115);
    if (lod === 0) add(new THREE.BoxGeometry(0.045, 0.01, 0.014), DARK, BODY, s * 0.042, 1.652, 0.113);
  }
  if (lod < 2) { add(new THREE.ConeGeometry(0.018, 0.05, 4), SKIN, BODY, 0, 1.6, 0.128); add(new THREE.BoxGeometry(0.05, 0.01, 0.012), DARK, BODY, 0, 1.553, 0.112); }
  add(new THREE.CylinderGeometry(0.014, 0.014, 2.3, lod ? 3 : 8), WOOD, ARM_R, 0.26, 1.05, 0.1);
  add(new THREE.ConeGeometry(0.035, 0.22, lod ? 3 : 8), IRON, ARM_R, 0.26, 2.3, 0.1);
  add(new THREE.CylinderGeometry(0.27, 0.27, 0.035, lod === 2 ? 6 : seg * 2), CLOTH, ARM_L, -0.3, 1.02, 0.2, 1, Math.PI / 2);
  return g;
}

function merge(list) {
  const pos = [], nor = [], color = [], cloth = [], part = [], index = [], c = new THREE.Color();
  for (const { geo, color: hex, part: p, cloth: k } of list) {
    const base = pos.length / 3; c.set(hex);
    pos.push(...geo.attributes.position.array); nor.push(...geo.attributes.normal.array);
    for (let i = 0; i < geo.attributes.position.count; i++) { color.push(c.r, c.g, c.b); cloth.push(k); part.push(p); }
    for (const i of geo.index.array) index.push(base + i);
    geo.dispose();
  }
  const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', f(pos, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('color', f(color, 3)); g.setAttribute('cloth', f(cloth, 1));
  g.setIndex(index); g.userData.part = part;
  return g;
}

const X = new THREE.Vector3(1, 0, 0);
function pose(part) {
  return (clip, t, v, p, n) => {
    const k = part[v], w = Math.sin(t * Math.PI * 2);
    let turn = 0;
    if (clip === 0) { if (k === ARM_L || k === ARM_R) turn = -0.12 + w * 0.02; }                                        // siap: napas
    if (clip === 1) turn = [0.04, w * 0.55, -w * 0.55, -w * 0.3 - 0.15, w * 0.2 - 0.15][k];                              // jalan
    if (clip === 2) turn = [0.12 + w * 0.08, 0.35, -0.3, -0.9, -0.7 - Math.max(0, w) ** 2 * 0.75][k];                    // tusuk
    p.y -= JOINT[k]; p.applyAxisAngle(X, turn); n.applyAxisAngle(X, turn); p.y += JOINT[k];
    if (clip === 0 && k !== LEG_L && k !== LEG_R) p.y += w * 0.006;
    if (clip === 1) p.y += Math.abs(w) * 0.03;
  };
}

// Geometri dan VAT untuk LOD0, LOD1, LOD2.
export function protoSoldier() {
  return [0, 1, 2].map(lod => { const geometry = merge(parts(lod)); return { geometry, vat: bakeVat(geometry, 3, pose(geometry.userData.part)) }; });
}
