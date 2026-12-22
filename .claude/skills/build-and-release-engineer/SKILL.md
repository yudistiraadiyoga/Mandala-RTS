---
name: build-and-release-engineer
description: Dipakai saat membangun Mandala.exe atau biner Linux/macOS, mengubah scripts/build.sh atau launcher Go, mengubah GitHub Actions CI, menaikkan versi, atau menyiapkan rilis Steam dan itch.io. Kata kunci build, exe, launcher, embed, port, folder simpanan, CI, workflow, ci.yml, versi, tag, release, packaging, cross-compile, notarize. Bukan untuk server pengembangan harian (cukup npm run dev) atau isi catatan perubahan (pakai game-producer).
---

# Build and Release Engineer

Mengubah `game/` menjadi paket yang bisa dijalankan pemain, dengan cara yang bisa diulang dan tanpa hasil build masuk ke Git.

## Trigger/Kapan dipakai

- "Buat ulang Mandala.exe", "game tidak terbuka", "simpanan hilang setelah update".
- Perubahan di `launcher/`, `scripts/build.sh`, atau CI.
- Menaikkan versi atau menyiapkan paket distribusi.

## File Kunci Proyek

- `scripts/build.sh`: menyalin `game/` ke `launcher/game/`, lalu membangun `dist/Mandala.exe` (windows/amd64) dan `dist/mandala-linux`.
- `launcher/main.go`: `//go:embed all:game`, server di 127.0.0.1 port acak, `/api/ping`, `/api/bye`, `/api/quit`, `/api/saves`, `/api/save`. Simpanan di `os.UserConfigDir()/MANDALA/saves`.
- `launcher/msg_windows.go`, `launcher/msg_other.go`: kotak pesan per OS.
- `game/src/storage.js`: memilih API launcher atau `localStorage`.
- `.gitignore`: `launcher/game/`, `dist/`, `*.exe`.
- Versi ada di `package.json`, `game/src/core/util.js` (`VERSION`), `README.md`, `BACA-SAYA.txt`, `docs/design/GDD.md`.
- `.github/workflows/ci.yml`: tes, simulasi, pemeriksaan, dan build di setiap push. Biner tersimpan sebagai artefak 14 hari.
- **Belum ada:** biner macOS, ikon, tanda tangan kode.

## Langkah Kerja Wajib

### Membangun

1. Pastikan Go 1.24.7 atau lebih baru (`go version`) dan `git status` bersih.
2. Jalankan `npm test`, lalu `sh scripts/build.sh`.
3. Uji biner tanpa membuka browser:
   ```sh
   MANDALA_NO_BROWSER=1 MANDALA_PORT=8791 ./dist/mandala-linux &
   curl -s http://127.0.0.1:8791/api/ping
   curl -s -X POST http://127.0.0.1:8791/api/quit
   ```
   Ganti nilai `HOME` ke folder sementara bila uji menyentuh simpanan, supaya simpanan asli aman.
4. `Mandala.exe` hanya bisa dinyatakan jalan setelah dicoba di Windows. Bila tidak sempat, tulis "terbangun, belum diuji di Windows".

### Menaikkan versi

1. Ubah semua tempat di daftar versi dalam satu commit, lalu cari sisanya: `grep -rn "0\.4" package.json README.md BACA-SAYA.txt docs/design/GDD.md game/src/core/util.js`.
2. `SAVE_VERSION` di `game/src/core/state.js` terpisah dari versi game; ubah hanya bila format simpanan berubah.
3. Tag `vX.Y.Z` dibuat setelah pemilik proyek menyetujui rilis.

### Mengubah CI

1. Setiap baris di `matrix.include` pada `.github/workflows/ci.yml` adalah satu pekerjaan paralel. Tes baru di `npm test` ikut berjalan tanpa mengubah berkas itu.
2. Pertahankan `permissions: contents: read`. Naikkan izin hanya untuk pekerjaan yang membutuhkannya.
3. Telemetri 300 giliran dijadwalkan harian bila diminta, bukan di setiap push.
4. Versi Go dibaca dari `launcher/go.mod`. Versi Node ditulis di berkas CI dan tidak boleh lebih rendah dari `README.md`.
5. Pekerjaan merah diperbaiki sebabnya. Jangan melewati tes.

### Menyiapkan distribusi

| Target | Yang masih kurang |
| --- | --- |
| Windows | Tanda tangan kode, ikon, jalan keluar bila Edge tidak ada |
| Linux | Uji pembukaan jendela di luar kontainer; paket tar atau AppImage |
| macOS | `GOOS=darwin` untuk arm64 dan amd64, bundel `.app`, notarisasi Apple |
| itch.io / Steam | Butir di atas, ditambah lisensi huruf `game/assets/fonts/OFL.txt` di dalam paket |

## Anti-Pattern yang Dilarang

- Mengedit `launcher/game/`. Perubahan hilang pada build berikutnya.
- Melakukan commit pada `dist/`, `*.exe`, atau `launcher/game/`.
- Membuka server ke `0.0.0.0`. Launcher hanya untuk komputer pemain.
- Mengubah lokasi simpanan tanpa memindahkan simpanan lama.
- Menaruh token, sertifikat, atau kata sandi Steam di repo. Repo ini publik; pakai *secrets* CI.
- Mengunggah rilis atau membuat tag tanpa persetujuan pemilik proyek.

## Checklist Verifikasi

- [ ] `sh scripts/build.sh` selesai dan `dist/` berisi kedua biner.
- [ ] `/api/ping` menjawab `ok`; simpan, muat, dan hapus lewat API berhasil.
- [ ] `git status` tidak menampilkan hasil build.
- [ ] Nomor versi sama di semua tempat.
- [ ] Laporan menyebut OS mana yang benar-benar diuji.
