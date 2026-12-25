// Pohon jauh sebagai satu gambar per pohon. Gambarnya difoto dari model yang sama dengan arah pandang kamera dan matahari yang sama, lalu
// difoto ulang saat kamera berputar. Hutan 400 pohon dulu memakan 11 ms kartu grafis karena lembar daunnya bertumpuk; begini satu lapis saja.
import * as THREE from 'three';
import { Stock } from '../campaign3d/pieces.js';

const CELL = 256, COLS = 9, WIDE = 1.36, MID = 0.52, TURNS = 3, TURN_FAR = 0.05; // piksel per foto, kolom, lebar foto dan tinggi titik tengahnya dalam tinggi pohon, putaran, sudut (radian) sebelum difoto ulang
const X = new THREE.Vector3(), Y = new THREE.Vector3(), D = new THREE.Vector3();

export class Woods extends THREE.Mesh {
  // `kinds`: [{ shape, hue }], satu per warna daun. `shades`: nama bentuk sederhana untuk bayangan, menurut nama bentuk.
  constructor(pieces, kinds, uniforms, seen, room) {
    const rows = Math.ceil(kinds.length * TURNS / COLS), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4), look = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4); for (const [n, a] of [['tempat', at], ['rupa', look]]) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); } g.instanceCount = 0;
    const film = new THREE.WebGLRenderTarget(CELL * COLS, CELL * rows, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); film.isXRRenderTarget = true; // warna layar jadi, seperti `frame` di scene3d.js
    super(g, new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), foto: { value: film.texture }, kanan: { value: new THREE.Vector3(1, 0, 0) }, atas: { value: new THREE.Vector3(0, 1, 0) }, lihat: seen }, fog: true, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 tempat, rupa; uniform vec3 kanan, atas; uniform vec4 lihat; varying vec2 vFoto; varying float vAda;
        #include <fog_pars_vertex>
        void main() {
          vFoto = (vec2(mod(rupa.x, ${COLS}.0), floor(rupa.x / ${COLS}.0)) + 0.5 + position.xy * 0.496) / vec2(${COLS}.0, ${rows}.0);
          vec3 p = tempat.xyz + vec3(0.0, tempat.w * ${MID}, 0.0) + (kanan * position.x + atas * position.y) * tempat.w * ${(WIDE / 2).toFixed(3)}; vAda = rupa.y;
          if (lihat.w > 0.0) { // pohon di antara kamera dan titik yang dilihat, sama dengan TREE_V di pieces.js
            vec3 garis = lihat.xyz - cameraPosition, q = p - cameraPosition; float maju = dot(q, garis) / dot(garis, garis);
            if (maju < 0.93) vAda = min(vAda, max(0.10, smoothstep(0.75, 1.1, length(q - garis * maju) / (length(garis) * lihat.w * max(maju, 0.02))) + smoothstep(0.86, 0.93, maju)));
          }
          vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D foto; varying vec2 vFoto; varying float vAda;
        #include <fog_pars_fragment>
        void main() {
          if (vAda < 1.0) { vec2 k = mod(floor(gl_FragCoord.xy), 4.0); if (fract((k.x * 5.0 + k.y * 11.0) / 16.0 + 0.03) > vAda) discard; }
          vec4 c = texture2D(foto, vFoto, -0.6); if (c.a < 0.42) discard; gl_FragColor = vec4(c.rgb / c.a, 1.0);
          #include <fog_fragment>
        }`,
    }));
    this.film = film; this.at = at; this.look = look; this.room = room; this.n = 0; this.frustumCulled = false; this.matrixAutoUpdate = false; this.facing = new THREE.Vector3(); this.cell = new Map(kinds.map(({ shape, hue }, i) => [shape + hue, i * TURNS]));
    // Studio foto: semua pohon berjajar di bidang gambar.
    this.kinds = kinds; this.studio = new THREE.Scene(); this.models = new Stock(pieces, { ...uniforms, lihat: { value: new THREE.Vector4(0, 0, 0, 0) } }, { trees: true, shadow: false }); this.studio.add(this.models);
    const w = COLS * WIDE / 2, h = rows * WIDE / 2; this.rows = rows; this.lens = new THREE.OrthographicCamera(-w, w, h, -h, 1, 400);
  }
  begin() { this.n = 0; }
  put(shape, hue, x, y, z, turn, tall, there) {
    if (this.n >= this.room) return; const o = this.n++ * 4; this.at.array.set([x, y, z, tall], o); this.look.array[o] = this.cell.get(shape + hue) + Math.floor(turn / 6.2832 * TURNS) % TURNS; this.look.array[o + 1] = there;
  }
  end() { this.geometry.instanceCount = this.n; this.visible = this.n > 0; if (this.n) for (const a of [this.at, this.look]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
  // Dipanggil sebelum adegan digambar.
  shoot(renderer, camera, lights) {
    if (!this.visible) return; camera.matrixWorld.extractBasis(X, Y, D); const U = this.material.uniforms;
    if (this.facing.dot(D) > Math.cos(TURN_FAR)) return; this.facing.copy(D); U.kanan.value.copy(X); U.atas.value.copy(Y);
    if (!this.lit) { this.lit = lights.map(l => { const c = l.clone(); c.castShadow = false; if (c.target) { c.target = l.target.clone(); this.studio.add(c.target); } this.studio.add(c); return c; }); }
    lights.forEach((l, i) => { this.lit[i].position.copy(l.position); this.lit[i].target?.position.copy(l.target.position); });
    const S = this.models, L = this.lens; S.begin();
    this.kinds.forEach(({ shape, color }, i) => { for (let t = 0; t < TURNS; t++) { const k = i * TURNS + t, c = (k % COLS - (COLS - 1) / 2) * WIDE, r = (Math.floor(k / COLS) - (this.rows - 1) / 2) * WIDE; S.put(shape, X.x * c + Y.x * r, X.y * c + Y.y * r - MID, X.z * c + Y.z * r, (t + 0.5) / TURNS * 6.2832, 1, color); } });
    S.end(); L.position.copy(D).multiplyScalar(200); L.quaternion.setFromRotationMatrix(camera.matrixWorld);
    const r = renderer, auto = r.shadowMap.autoUpdate, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(); r.shadowMap.autoUpdate = false; r.setClearColor(0, 0); r.setRenderTarget(this.film); r.clear(); r.render(this.studio, L); r.setRenderTarget(null); r.setClearColor(clear, alpha); r.shadowMap.autoUpdate = auto;
  }
  dispose() { this.film.dispose(); this.geometry.dispose(); this.material.dispose(); this.models.mat.dispose(); for (const k in this.models.sets) this.models.sets[k].geometry.dispose(); }
}
