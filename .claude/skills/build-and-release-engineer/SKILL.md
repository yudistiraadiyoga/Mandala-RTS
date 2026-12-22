---
name: build-and-release-engineer
description: Dipakai saat membangun Mandala.exe atau biner Linux/macOS, mengubah build.sh atau launcher Go, menyiapkan GitHub Actions CI, menaikkan versi, atau menyiapkan rilis Steam dan itch.io. Kata kunci build, exe, launcher, embed, port, folder simpanan, CI, workflow, ci.yml, versi, tag, release, packaging, cross-compile, notarize. Bukan untuk server pengembangan harian (cukup npm run dev) atau isi catatan perubahan (pakai game-producer).
---

# Build and Release Engineer

Mengubah `game/` menjadi paket yang bisa dijalankan pemain, dengan cara yang bisa diulang dan tanpa hasil build masuk ke Git.

## Trigger/Kapan dipakai

- "Buat ulang Mandala.exe", "game tidak terbuka", "simpanan hilang setelah update".
- Perubahan di `launcher/`, `build.sh`, atau CI.
- Menaikkan versi atau menyiapkan paket distribusi.

## File Kunci Proyek

- `build.sh` (di akar repo, bukan `scripts/`): menyalin `game/` ke `launcher/game/`, lalu membangun `dist/Mandala.exe` (windows/amd64) dan `dist/mandala-linux`.
- `launcher/main.go`: `//go:embed all:game`, server di 127.0.0.1 port acak, `/api/ping`, `/api/bye`, `/api/quit`, `/api/saves`, `/api/save`. Simpanan di `os.UserConfigDir()/MANDALA/saves`.
- `launcher/msg_windows.go`, `launcher/msg_other.go`: kotak pesan per OS.
- `game/js/storage.js`: memilih API launcher atau `localStorage`.
- `.gitignore`: `launcher/game/`, `dist/`, `*.exe`.
- Versi ada di `package.json`, `game/js/core/util.js` (`VERSION`), `README.md`, `BACA-SAYA.txt`, `docs/GDD.md`.
- **Belum ada:** `.github/workflows/ci.yml`, biner macOS, ikon, tanda tangan kode, `CHANGELOG.md`.

## Langkah Kerja Wajib

### Membangun

1. Pastikan Go 1.24.7 atau lebih baru (`go version`) dan `git status` bersih.
2. Jalankan `npm test`, lalu `./build.sh`.
3. Uji biner tanpa membuka browser:
   ```sh
   MANDALA_NO_BROWSER=1 MANDALA_PORT=8791 ./dist/mandala-linux &
   curl -s http://127.0.0.1:8791/api/ping
   curl -s -X POST http://127.0.0.1:8791/api/quit
   ```
   Ganti nilai `HOME` ke folder sementara bila uji menyentuh simpanan, supaya simpanan asli aman.
4. `Mandala.exe` hanya bisa dinyatakan jalan setelah dicoba di Windows. Bila tidak sempat, tulis "terbangun, belum diuji di Windows".

### Menaikkan versi

1. Ubah semua tempat di daftar versi dalam satu commit, lalu cari sisanya: `grep -rn "0\.4" package.json README.md BACA-SAYA.txt docs/GDD.md game/js/core/util.js`.
2. `SAVE_VERSION` di `game/js/core/state.js` terpisah dari versi game; ubah hanya bila format simpanan berubah.
3. Tag `vX.Y.Z` dibuat setelah pemilik proyek menyetujui rilis.

### Menambah CI (saat diminta)

1. `.github/workflows/ci.yml`, dipicu `pull_request` dan `push` ke `main`, dengan `permissions: contents: read`.
2. Pekerjaan paralel: `npm test`; `node scripts/check-i18n.mjs` bersama `cek-headless.mjs`; `node tests/sim_battle.mjs`; `node tests/sim_campaign.mjs`; dan `./build.sh` dengan unggahan artefak `dist/`.
3. Telemetri 300 giliran dijadwalkan harian, bukan di setiap PR.
4. Kunci versi Node dan Go sama dengan `README.md`.

### Menyiapkan distribusi

| Target | Yang masih kurang |
| --- | --- |
| Windows | Tanda tangan kode, ikon, jalan keluar bila Edge tidak ada |
| Linux | Uji pembukaan jendela di luar kontainer; paket tar atau AppImage |
| macOS | `GOOS=darwin` untuk arm64 dan amd64, bundel `.app`, notarisasi Apple |
| itch.io / Steam | Butir di atas, ditambah lisensi huruf `game/fonts/OFL.txt` di dalam paket |

## Anti-Pattern yang Dilarang

- Mengedit `launcher/game/`. Perubahan hilang pada build berikutnya.
- Melakukan commit pada `dist/`, `*.exe`, atau `launcher/game/`.
- Membuka server ke `0.0.0.0`. Launcher hanya untuk komputer pemain.
- Mengubah lokasi simpanan tanpa memindahkan simpanan lama.
- Menaruh token, sertifikat, atau kata sandi Steam di repo. Repo ini publik; pakai *secrets* CI.
- Mengunggah rilis atau membuat tag tanpa persetujuan pemilik proyek.

## Checklist Verifikasi

- [ ] `./build.sh` selesai dan `dist/` berisi kedua biner.
- [ ] `/api/ping` menjawab `ok`; simpan, muat, dan hapus lewat API berhasil.
- [ ] `git status` tidak menampilkan hasil build.
- [ ] Nomor versi sama di semua tempat.
- [ ] Laporan menyebut OS mana yang benar-benar diuji.
