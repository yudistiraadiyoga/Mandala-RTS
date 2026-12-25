"""Empat pekerjaan berat MANDALA untuk Google Colab. Dipanggil bangun_aset.ipynb; bisa juga dijalankan di Linux tanpa Colab:

    python3 tools/colab/pekerjaan.py A C D          (alat diambil dari PATH bila sudah terpasang)

A  aset 3D bermutu tinggi, dimampatkan     B  foto periksa: pasukan, wajah, benteng, alat kepung
C  WebAssembly dengan optimasi penuh       D  sapuan kampanye dan laga dengan banyak benih
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

GAME = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KERJA = os.environ.get('MANDALA_KERJA', '/content/mandala')
HASIL = os.path.join(KERJA, 'hasil')
MODEL = os.path.join(GAME, 'game', 'assets', 'models')
INTI = os.cpu_count() or 2
BATAS = 24e6  # batas isi game/assets/models, sama dengan scripts/pack-models.mjs
LINGKUNGAN = dict(os.environ, CARGO_HOME=f'{KERJA}/cargo', RUSTUP_HOME=f'{KERJA}/rustup', PYTHONDONTWRITEBYTECODE='1')

# Alamat resmi dan sidik SHA-256. Versinya sama dengan CI dan docs/architecture/engine-3d.md.
UNDUHAN = {
    'blender': ('https://download.blender.org/release/Blender4.5/blender-4.5.10-linux-x64.tar.xz', '198a4248b38899af661aa9241cebd746394eaddbfafbeb53152440de80b118f7'),
    'node': ('https://nodejs.org/dist/v22.24.0/node-v22.24.0-linux-x64.tar.xz', 'd97f6cf3dcda8aac8401ffc168b0e6b6debb387a10816752e40e4bc88de33fa2'),
    'rustup': ('https://static.rust-lang.org/rustup/archive/1.28.2/x86_64-unknown-linux-gnu/rustup-init', '20a06e644b0d9bd2fbdbfd52d42540bdde820ea7df86e92e533c073da0cdd43c'),
    'wasm-pack': ('https://github.com/wasm-bindgen/wasm-pack/releases/download/v0.15.2/wasm-pack-v0.15.2-x86_64-unknown-linux-musl.tar.gz', '2de6f571dc0dcaa5e141930310b2ac63be16d93712f74897c110399a16203adf'),
    'binaryen': ('https://github.com/WebAssembly/binaryen/releases/download/version_130/binaryen-version_130-x86_64-linux.tar.gz', '0a18362361ad05465118cd8eeb72edaeec89de6894bc283576ef4e07aa3babcc'),
}


def jalankan(*perintah, tampil=False, **lain):
    """Jalankan perintah di folder permainan. `tampil` = teruskan barisnya saat itu juga, untuk pekerjaan yang lama."""
    lain = {'cwd': GAME, 'env': LINGKUNGAN, **lain}
    if not tampil:
        r = subprocess.run(perintah, text=True, capture_output=True, **lain)
        keluaran = r.stdout + r.stderr
    else:
        r, baris = subprocess.Popen(perintah, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, **lain), []
        for b in r.stdout:
            baris.append(b)
            print(b, end='', flush=True)
        r.wait()
        keluaran = ''.join(baris)
    if r.returncode:
        raise SystemExit(f"Gagal: {' '.join(perintah)}" + ('' if tampil else f'\n{keluaran[-4000:]}'))
    return keluaran


# ---------- alat ----------
def ambil(nama):
    """Unduh satu alat, cocokkan sidiknya, lalu ekstrak. Mengembalikan foldernya."""
    folder = os.path.join(KERJA, 'alat', nama)
    if os.path.isdir(folder):
        return folder
    url, sidik = UNDUHAN[nama]
    baru, berkas = folder + '.baru', os.path.join(KERJA, url.split('/')[-1])
    shutil.rmtree(baru, ignore_errors=True)
    os.makedirs(baru)
    urllib.request.urlretrieve(url, berkas)
    h = hashlib.sha256()
    with open(berkas, 'rb') as f:
        while blok := f.read(1 << 20):
            h.update(blok)
    if h.hexdigest() != sidik:
        os.remove(berkas)
        raise SystemExit(f'Sidik {url} tidak cocok, unduhan rusak. Jalankan sel ini lagi.')
    if '.tar.' in berkas:
        jalankan('tar', '-xf', berkas, '-C', baru, '--strip-components=1')
        os.remove(berkas)
    else:
        os.chmod(berkas, 0o755)
        shutil.move(berkas, baru)
    os.rename(baru, folder)
    return folder


def siapkan(pekerjaan):
    """Pasang hanya alat yang dipakai pekerjaan terpilih. Alat yang sudah ada di PATH dipakai langsung."""
    os.makedirs(HASIL, exist_ok=True)
    punya, tambah = lambda p: shutil.which(p, path=LINGKUNGAN['PATH']), lambda d: LINGKUNGAN.update(PATH=d + os.pathsep + LINGKUNGAN['PATH'])
    blender, rust = bool({'A', 'B'} & set(pekerjaan)), bool({'C', 'D'} & set(pekerjaan))
    if not punya('node') or int(jalankan('node', '--version')[1:].split('.')[0]) < 22:
        tambah(ambil('node') + '/bin')
    if blender and not (LINGKUNGAN.get('BLENDER') or punya('blender')):
        jalankan('apt-get', 'update', '-qq')
        jalankan('apt-get', 'install', '-y', '-qq', 'libxrender1', 'libxi6', 'libxkbcommon-x11-0', 'libsm6', 'libxxf86vm1', 'libxfixes3', 'libgl1', 'libegl1', 'xz-utils')
        LINGKUNGAN['BLENDER'] = ambil('blender') + '/blender'
    if blender:
        LINGKUNGAN['BLENDER'] = LINGKUNGAN.get('BLENDER') or punya('blender')
    if rust:
        if punya('cargo'):  # Rust yang sudah terpasang di komputer sendiri
            for k in ('CARGO_HOME', 'RUSTUP_HOME'):
                LINGKUNGAN.pop(k) if k not in os.environ else LINGKUNGAN.update({k: os.environ[k]})
        else:
            if not os.path.exists(f'{KERJA}/cargo/bin/cargo'):
                jalankan(ambil('rustup') + '/rustup-init', '-y', '--no-modify-path', '--profile', 'minimal', '--default-toolchain', 'none')
            tambah(f'{KERJA}/cargo/bin')
        for nama, sub in (('wasm-pack', ''), ('binaryen', '/bin')):
            if not punya('wasm-opt' if nama == 'binaryen' else nama):
                tambah(ambil(nama) + sub)
        jalankan('cargo', '--version')  # memasang versi Rust dari rust-toolchain.toml
    jalankan('npm', 'ci', '--no-audit', '--no-fund')
    jalankan('npm', 'run', '-s', 'vendor')
    print('Siap:', ' | '.join(filter(None, [f"node {jalankan('node', '--version').strip()}", blender and jalankan(LINGKUNGAN['BLENDER'], '--version').splitlines()[0], rust and jalankan('cargo', '--version').strip(), f'{INTI} inti'])))


# ---------- Job A ----------
BAGIAN = ['lukisan', 'wajah', 'prajurit', 'potret', 'benteng', 'kepala', 'peta', 'gerak', 'benteng-bahan', 'kapal', 'bahan']  # yang terlama lebih dulu


def job_a(mutu=2, mampatkan=True, bagian=BAGIAN):
    mulai = time.time()

    def bangun(nama):
        tmp = os.path.join(KERJA, 'tmp-' + nama)
        os.makedirs(tmp, exist_ok=True)
        r = subprocess.run(['node', 'scripts/build-models.mjs', nama], cwd=GAME, env={**LINGKUNGAN, 'TMPDIR': tmp, 'MANDALA_MUTU': str(mutu)}, text=True, capture_output=True)
        print(f"{'GAGAL' if r.returncode else 'selesai'}: {nama} ({time.time() - mulai:.0f} detik sejak mulai)", flush=True)
        return nama, r

    with ThreadPoolExecutor(max(2, INTI)) as kolam:
        gagal = [(n, r) for n, r in kolam.map(bangun, bagian) if r.returncode]
    if gagal:
        raise SystemExit('\n'.join(f'===== {n} =====\n{r.stdout[-3000:]}\n{r.stderr[-3000:]}' for n, r in gagal))
    if mampatkan:
        jalankan('node', 'scripts/pack-models.mjs', tampil=True)
    besar = sum(os.path.getsize(os.path.join(MODEL, f)) for f in os.listdir(MODEL))
    print(f'Isi game/assets/models: {besar / 1e6:.1f} MB dari batas {BATAS / 1e6:.0f} MB')
    if besar > BATAS:
        raise SystemExit('Melewati batas ukuran. Nyalakan MAMPATKAN atau pakai MUTU 1.')
    print(jalankan('node', 'tests/sim3d/test_models.mjs'), jalankan('node', 'tests/sim3d/test_pack.mjs'), sep='')


# ---------- Job B ----------
def job_b(sampel=24, putar=12, tampilkan=None):
    """Mengembalikan daftar berkas gambar. `tampilkan(judul, berkas)` dipanggil untuk tiap lembar."""
    adegan, keluar = os.path.join(KERJA, 'adegan'), os.path.join(HASIL, 'periksa-visual')
    for d in (adegan, keluar):
        shutil.rmtree(d, ignore_errors=True)
    os.makedirs(os.path.join(adegan, 'foto'))
    os.makedirs(keluar)
    jalankan('node', 'scripts/qa-scene.mjs', adegan, *(['--putar', str(putar)] if putar else []), tampil=True)
    kartu = shutil.which('nvidia-smi') is not None and subprocess.run(['nvidia-smi'], capture_output=True).returncode == 0
    proses = 1 if kartu else max(1, INTI // 4)  # Cycles memakai semua inti, tetapi foto kecil tidak mengisinya penuh
    potret = lambda k: jalankan(LINGKUNGAN['BLENDER'], '--background', '--factory-startup', '--python-exit-code', '1', '--python', 'tools/blender/qa_render.py', '--', adegan, str(sampel), f'{k}/{proses}')
    print(f"Memotret dengan {'kartu grafis' if kartu else f'{proses} proses prosesor'}, tanpa kabar sampai selesai...", flush=True)
    mulai = time.time()
    with ThreadPoolExecutor(proses) as kolam:
        for teks in kolam.map(potret, range(proses)):
            print(next((b for b in teks.splitlines() if 'alat render' in b), ''))
    print(f'Foto selesai dalam {time.time() - mulai:.0f} detik')
    return susun(adegan, keluar, tampilkan)


def font_judul(huruf):
    """Huruf judul yang punya aksara seperti ō dan ü; bawaan Pillow tidak lengkap."""
    for berkas in ('DejaVuSans.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'):
        try:
            return huruf.truetype(berkas, 17)
        except OSError:
            continue
    return huruf.load_default(20)


def susun(adegan, keluar, tampilkan=None):
    """Gabungkan foto menjadi lembar periksa berjudul (JPEG) dan meja putar (GIF)."""
    from PIL import Image, ImageDraw, ImageFont
    with open(os.path.join(adegan, 'adegan.json'), encoding='utf-8') as f:
        lembar = json.load(f)['lembar']
    huruf, tepi, kepala, jadi = font_judul(ImageFont), 8, 40, []
    buka = lambda n: Image.open(os.path.join(adegan, 'foto', n + '.png')).convert('RGB')
    for l in lembar:
        if 'gerak' in l:
            berkas = os.path.join(keluar, l['nama'] + '.gif')
            satu, *lain = [buka(n) for n in l['gerak']]
            satu.save(berkas, save_all=True, append_images=lain, duration=160, loop=0)
        else:
            baris = [[buka(n) for n in b] for b in l['baris'] if b]
            if not baris:
                continue
            lebar = max(sum(g.width + tepi for g in b) for b in baris) + tepi
            papan = Image.new('RGB', (lebar, kepala + tepi + sum(max(g.height for g in b) + tepi for b in baris)), '#1b1712')
            ImageDraw.Draw(papan).text((tepi * 2, 9), l['judul'], fill='#e8d9b0', font=huruf)
            y = kepala
            for b in baris:
                x = tepi
                for g in b:
                    papan.paste(g, (x, y))
                    x += g.width + tepi
                y += max(g.height for g in b) + tepi
            berkas = os.path.join(keluar, l['nama'] + '.jpg')
            papan.save(berkas, quality=90)
        jadi.append(berkas)
        if tampilkan:
            tampilkan(l['judul'], berkas)
    print(len(jadi), 'lembar periksa di', keluar)
    return jadi


# ---------- Job C ----------
def job_c():
    jalankan('cargo', 'test', '--workspace', '--release', '--quiet')
    jalankan('npm', 'run', '-s', 'build:wasm', tampil=True)  # LTO penuh dari Cargo.toml, wasm-opt -O4 dari crates/mandala-sim/Cargo.toml
    for t in ('test_wasm', 'test_combat3d', 'test_theatre'):
        print(jalankan('node', f'tests/sim3d/{t}.mjs').strip().splitlines()[-1])


# ---------- Job D ----------
def job_d(giliran=300, benih=16, laga=12):
    if not os.path.exists(os.path.join(GAME, 'game', 'wasm', 'mandala_sim_bg.wasm')):
        jalankan('npm', 'run', '-s', 'build:wasm')
    keluar = os.path.join(HASIL, 'sapuan')
    jalankan('node', 'scripts/sweep.mjs', '--giliran', str(giliran), '--benih', str(benih), '--laga', str(laga), '--inti', str(INTI), '--keluar', keluar, tampil=True)
    return keluar


# ---------- kemas ----------
def kemas(pekerjaan, tujuan='/content'):
    """mandala-pasang.zip diekstrak ke folder permainan; mandala-laporan.zip hanya untuk dibaca."""
    paket = []
    for nama, isi in (('mandala-pasang', [(MODEL, 'game/assets/models')] * ('A' in pekerjaan) + [(os.path.join(GAME, 'game', 'wasm'), 'game/wasm')] * ('C' in pekerjaan)),
                      ('mandala-laporan', [(os.path.join(HASIL, 'periksa-visual'), 'periksa-visual')] * ('B' in pekerjaan) + [(os.path.join(HASIL, 'sapuan'), 'sapuan')] * ('D' in pekerjaan))):
        isi = [(a, b) for a, b in isi if os.path.isdir(a)]
        if not isi:
            continue
        rakit = os.path.join(KERJA, nama)
        shutil.rmtree(rakit, ignore_errors=True)
        for a, b in isi:
            shutil.copytree(a, os.path.join(rakit, b), ignore=shutil.ignore_patterns('mentah'))
        paket.append(shutil.make_archive(os.path.join(tujuan, nama), 'zip', rakit))
        print(f'{paket[-1]}: {os.path.getsize(paket[-1]) / 1e6:.1f} MB')
    return paket


if __name__ == '__main__':
    pilih = [a.upper() for a in sys.argv[1:]] or ['A', 'B', 'C', 'D']
    if set(pilih) - set('ABCD'):
        raise SystemExit(__doc__)
    KERJA = os.environ.get('MANDALA_KERJA', os.path.join(GAME, 'hasil-colab'))
    HASIL = os.path.join(KERJA, 'hasil')
    LINGKUNGAN.update(CARGO_HOME=f'{KERJA}/cargo', RUSTUP_HOME=f'{KERJA}/rustup')
    siapkan(pilih)
    for huruf, kerja in (('A', job_a), ('C', job_c), ('B', job_b), ('D', job_d)):
        if huruf in pilih:
            print(f'\n===== Job {huruf} =====', flush=True)
            kerja()
    kemas(pilih, KERJA)
