# Rumus tempur: sekarang dan target

Kolom "Sekarang" dibaca dari `game/src/battle/sim.js` v0.4. Kolom "Target" berasal dari `docs/design/GDD.md`, bagian "2. Kesehatan dan fatalitas", dengan rincian di `docs/design/total_war_mechanics_deep_dive.md` §2–4. Bila keduanya berbeda, GDD yang berlaku. Setelah sebuah baris selesai, perbarui kolom "Sekarang".

| Mekanik | Sekarang | Target | Tempat |
| --- | --- | --- | --- |
| Peluang kena | `clamp(0.4 + (atk − def)/100, 0.08, 0.92)` | `clamp(0.35 + (MA_eff − MD_eff)/100, 0.08, 0.90)` | `melee()` |
| Samping / belakang | Pengali kerusakan 1,4 / 1,8; terjangan 1,25 / 1,5 | MD × 0,60 / MD × 0,25; hapus pengali kerusakan supaya tidak dihitung dua kali | `melee()`, `facingSide()` |
| Zirah | Tetap: `clamp(arm/100·(1 − ap), 0, 0.85)·0.75` | `R = min(1, U(0.5·A, A)/100)`, `dmg = max(1, dasar·(1 − R)) + AP`, A dibatasi 200 | `melee()`, `fire()`, `resolvePending()` |
| Lethality | Belum ada | Peluang tewas seketika per serangan dan proyektil; turun oleh zirah, tidak pernah 0 | `melee()`, `inflict()` |
| Degradasi zirah | Belum ada | `u.armor` berjalan menyusut saat melee dan dihujani proyektil; jangan ubah `def.arm` | `addUnit()`, `inflict()` |
| Bonus terjangan | `chg·0.45·(chargeT/3.5)`, habis dalam 3,5 detik | `CB·max(0, 1 − t/13)` | `charge()`, `melee()` |
| Massa / menjatuhkan | Belum ada | Peluang jatuh dari selisih massa dan kecepatan | `charge()` |
| Bracing | Tombak siap dari depan: pengali 0,2 dan pantulan | Bonus lawan jadi 0 dari depan, sebagian dipantulkan; syarat diam 2–3 detik | `charge()` |
| Kelelahan | Kontinu 0..1 | 6 tingkat, tabel di bawah | `moveUnit()`, `melee()` |
| Moral | Dihitung seketika tiap langkah | Rata-rata bergulir + shock + kabur berantai + amuk gajah | `morale()`, `rout()`, `amok()` |

## Kelelahan (riset §3.1)

| Tingkat | Kecepatan | MA | MD | Zirah | Terjangan | Isi ulang |
| --- | --- | --- | --- | --- | --- | --- |
| Fresh | 0 | 0 | 0 | 0 | 0 | 0 |
| Active | 0 | 0 | 0 | 0 | −5% | 0 |
| Winded | −5% | −5% | 0 | 0 | −10% | −5% |
| Tired | −10% | −15% | −10% | −10% | −20% | −10% |
| Very Tired | −15% | −25% | −20% | −15% | −25% | −20% |
| Exhausted | −15..−25% | −30% | −30% | −25% | −30% | −35% |

## Formasi per unit (riset §4.1)

| Formasi | Untung | Rugi |
| --- | --- | --- |
| Shieldwall | MD +15, tangkis +20%, bracing ×2 | Lambat |
| Longgar | Korban proyektil −40..−50% | Lemah saat melee |
| Baji | Terjangan +25% | Rentan dari samping |
| Kotak | Tidak punya samping/belakang | Tidak bergerak |

## Taktik budaya (tingkat pasukan)

| Taktik | Budaya | Bentuk yang dinilai |
| --- | --- | --- |
| Supit Urang | Jawa | Dua sayap menjorok ke depan, inti menahan |
| Garuda Nglayang | Jawa | Inti kuat dengan panglima di tengah, sayap lebar |
| Tulughma | Mongol, Timuriyah | Sayap kavaleri memutar ke belakang lawan |

Bonusnya hanya aktif bila posisi unit memenuhi bentuk, dan angkanya disimpan sebagai data, bukan di `sim.js`.
