# Rumus tempur: sekarang dan target

Kolom "Sekarang" dibaca dari `game/src/battle/combat-math.js` dan `sim.js` setelah Tahap 3. Kolom "Target" berasal dari `docs/design/GDD.md`, bagian "2. Kesehatan dan fatalitas", dengan rincian di `docs/design/total_war_mechanics_deep_dive.md` §2–4. Bila keduanya berbeda, GDD yang berlaku. Setelah sebuah baris selesai, perbarui kolom "Sekarang".

| Mekanik | Sekarang | Target | Tempat |
| --- | --- | --- | --- |
| Peluang kena | Sesuai target | `clamp(0.35 + (MA_eff − MD_eff)/100, 0.08, 0.90)` | `hitChance()`, `meleeOdds()` |
| Samping / belakang | Sesuai target, tanpa pengali kerusakan | MD × 0,60 / MD × 0,25 | `SIDE_DEF`, `sideOf()` |
| Zirah | Sesuai target | `R = min(1, U(0.5·A, A)/100)`, `dmg = max(1, dasar·(1 − R)) + AP`, A dibatasi 200 | `damage()` |
| Lethality | `leth·max(0,25, 1/(1 + A/60))`, kuda ×0,75, gajah ×0,06 | Turun oleh zirah, tidak pernah 0 | `lethality()`, `strike()` |
| Degradasi zirah | `u.wear` sampai 50% | `def.arm` tidak berubah | `wear()`, `armorOf()` |
| Bonus terjangan | Sesuai target | `CB·max(0, 1 − t/13)` | `chargeLeft()`, `charge()` |
| Massa / menjatuhkan | `0,16·(massa/massa lawan)·laju²/kedalaman`, dibagi `1 + 3·siap` | Dari massa dan kecepatan | `knockdown()` |
| Bracing | Diam 2,5 detik; bonus penunggang 0; pantulan 45% × kekuatan siap | Syarat diam 2–3 detik | `braceOf()`, `braceAgainst()` |
| Balistik | Sebaran kalibrasi, perisai 35%/55% dari depan, `arc` tinggi atau datar | Riset §2.4 | `spread()`, `shotOdds()`, `clearShot()` |
| Kelelahan | 6 tingkat di `FATIGUE` | 6 tingkat, tabel di bawah | `fatigueOf()` |
| Moral | Rata-rata bergulir dari daftar alasan, kabur berantai, dihimpun, bubar | Rata-rata bergulir + shock | `updateMorale()`, `moraleReasons()` |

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
| Tembok Perisai & Busur Silang | Tiongkok, Korea | Penembak di belakang barisan rapat |
| Serbuan Samurai & Yari | Jepang | Infanteri rapat menyerang serentak |

Bonusnya hanya aktif bila posisi unit memenuhi bentuk. Angkanya ada di `game/src/data/combat.js`, penilaiannya di `updateDoctrine()`.
