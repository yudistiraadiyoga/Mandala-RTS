# Acuan visual per budaya

Kolom "Sekarang" dibaca dari `townStyle()` di `game/js/battle/townart.js`, `cityStyle()` di `game/js/ui/citysprites.js`, dan `lookOf()` di `game/js/battle/sprites.js` (v0.4). Kolom lain adalah arah dari GDD "1. Visual 2.5D dan gerak pasukan". Rincian sejarah di luar GDD diperiksa `historical-content-designer` sebelum digambar.

| Budaya (`culture`) | Kota sekarang (medan / peta) | Penanda kota 2.5D | Siluet prajurit | Perisai di `lookOf()` |
| --- | --- | --- | --- | --- |
| `nusantara` | joglo, pendopo atau masjid / `jawa`, `masjid` | Candi bentar, pendopo beratap joglo, meru bertumpuk, bata merah | Ikat kepala, mahkota untuk elite, keris di pinggang | `tameng`; Maluku `salawaku` |
| `tenggara` | atap bersusun / `wat`, `kalan` | Atap susun berujung runcing, stupa, menara bata | Gajah perang, pedang ganda, topi runcing | `round` |
| `tiongkok` | atap lengkung, halaman / `cina` | Gerbang bertingkat, tembok bata abu, pagoda | Helm berjumbai, zirah lamelar | `rattan` |
| `korea` | atap lengkung gelap / `korea` | Gerbang beratap lengkung, tembok batu rendah | Topi lebar, busur komposit, hwacha | `rattan` |
| `jepang` | atap limas, parit / `tenshu` | Tenshu bertingkat di atas alas batu miring, yagura | Kabuto, sashimono di punggung | `tate` |
| `india` | atap datar, gopuram atau kubah / `gopuram`, `dome` | Gopuram berwarna, benteng granit | Sorban, zirah rantai, gajah berzirah | `round` |
| `persia` | iwan / `persia` | Kubah pirus, portal iwan, bata pasir | Sorban di helm kerucut, kavaleri berzirah | `round` |
| `stepa` | ger, ordu / `ger` | Lingkaran ger, tiang panji, pagar kayu | Topi bulu, helm kerucut, busur berkuda | `round` |

## Pembeda yang harus terbaca pada zoom jauh

1. Siluet kepala (topi, helm, ikat kepala) lebih penting daripada detail baju.
2. Satu tanda faksi: warna pada perisai, panji, dan cincin seleksi. Warna budaya tidak boleh menyaingi warna faksi.
3. Tier 3 dibedakan bentuknya (jubah, jumbai, helm emas), bukan hanya lebih terang.
4. Panglima: jubah, helm emas, dan pengawal berpanji.

## Hati-hati

- Jangan memakai kaligrafi yang bisa dibaca, simbol suci, atau nama Tuhan pada tanah, mayat, atau tombol.
- Bangunan ibadah tidak dijadikan sasaran ledakan yang dirayakan.
- GDD meminta sashimono, tetapi panji punggung itu baru lazim pada abad ke-16. Usulkan memunculkannya di era akhir (`eraOf()` di `game/js/core/rules.js`) dan memakai panji pasukan (nobori, hata) untuk awal abad ke-15; pemilik proyek yang memutuskan.
