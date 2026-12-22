# Laporan QA: <perubahan>, <commit>

**Putusan:** LOLOS | LOLOS DENGAN CATATAN | GAGAL | TIDAK DINILAI, TIDAK ADA DATA

| Pemeriksaan | Hasil | Bukti |
| --- | --- | --- |
| `npm test` | | <baris ringkasan atau pesan gagal> |
| `node scripts/check-i18n.mjs` | | |
| `cek-headless.mjs` | | |
| `node tests/sim/sim_battle.mjs` | | <pemenang per laga, dibanding acuan> |
| `node tests/sim/sim_campaign.mjs` | | |
| Telemetri 300 giliran | | <BLOCKING n, ADVISORY n> |
| Tampilan (jika `ui/` atau `view.js` berubah) | | <tangkapan layar, galat konsol> |

## Regresi

| # | Tingkat | Gejala | Cara mengulang (perintah + seed) | Berkas dugaan |
| --- | --- | --- | --- | --- |

## Perubahan keseimbangan terhadap acuan

| Metrik | Sebelum | Sesudah | Disengaja? |
| --- | --- | --- | --- |

## Yang tidak diperiksa

- <sebut terus terang, beserta alasannya>
