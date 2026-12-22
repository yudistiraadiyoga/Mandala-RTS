# Riset Mendalam Mekanisme Total War — Blueprint untuk Game Design MANDALA

Dokumen ini membedah seluruh lapisan mekanisme inti dari seri **Total War** (*Shogun 2, Rome II, Attila, Three Kingdoms, Pharaoh: Dynasties,* dan *Warhammer*) hingga ke rumus matematis, *state machine*, dan interaksi antarsistemnya, lalu memetakannya untuk membantu **MANDALA: Perang Kerajaan Asia** mencapai kedalaman yang menyamai bahkan melampaui Total War.

---

## 1. Arsitektur Dual-Layer (Campaign ↔ Real-Time Battle)

Kekuatan utama Total War berasal dari **umpan balik tertutup (*closed feedback loop*)** antara peta strategi *turn-based* (makro) dan medan pertempuran *real-time* (mikro): setiap keputusan di kampanye memengaruhi kondisi tempur, dan setiap detail hasil pertempuran kembali mengubah kondisi kampanye.

```mermaid
flowchart LR
    A["Campaign Layer (Turn-Based)"] -->|"Komposisi Pasukan, Suplai, Musim, Medan, Tembok, Trait Jenderal"| B["Battle Layer (Real-Time)"]
    B -->|"Korban, Tawanan, XP, Trait Dinamis, Kerusakan Kota, Wibawa"| C["Post-Battle Resolution"]
    C -->|"Replenishment, Loot, Diplomasi, Politik Internal"| A
```

### Transfer State Kritis Antara Kedua Layer
1. **Campaign → Battle:**
   - **Kondisi awal pasukan:** Jumlah prajurit tersisa (*entity count*), tingkat kelelahan awal (jika *Forced March* mulai dengan status *Tired/Very Tired*), amunisi (berkurang jika terputus suplai), dan moral awal (dipengaruhi suplai, musim, dan sifat jenderal).
   - **Konteks taktis:** Jenis pertempuran (*Land Battle, Ambush, Encampment/Fort Battle, River Crossing, Siege Assault, Sally Out, Combined Naval-Land*), arah datangnya bala bantuan (*reinforcement angle* sesuai posisi di peta kampanye), dan waktu/cuaca.
2. **Battle → Campaign (Post-Battle Options):**
   - Setelah menang, pemain memilih nasib tawanan yang menukar manfaat jangka pendek vs jangka panjang:
     - **Tebus / Lepaskan (*Ransom / Release*):** Tambah emas atau naikkan hubungan diplomatik & *Wibawa*.
     - **Rekrut / Paksa Masuk Barisan (*Enlist*):** Memulihkan *replenishment* pasukan sendiri secara instan, tetapi menurunkan moral/disiplin sementara.
     - **Eksekusi (*Execute*):** Menimbulkan efek *dread*/takut (menurunkan moral musuh di wilayah sekitar), tetapi merusak reputasi diplomatik.
   - Setelah merebut kota: **Occupy** (utuh, ketertiban turun sedang), **Loot & Occupy** (dapat emas, bangunan rusak, ketertiban anjlok), **Sack** (rampas emas besar tanpa menduduki), **Raze** (ratakan kota, cocok untuk faksi nomaden/Mongol), atau **Liberate / Subjugate** (jadikan **Vassal** — sangat krusial untuk Sistem Mandala!).

---

## 2. Matematika & Fisika Pertempuran Real-Time (The Combat Engine)

Total War modern tidak menghitung kerusakan sebagai "DPS unit vs HP unit" secara abstrak, melainkan mensimulasikan **interaksi per prajurit (*entity-level*)** yang dibungkus oleh **formasi & psikologi per unit (*regiment-level*)**.

### 2.1 Atribut Inti per Unit & Entity
| Kategori | Atribut | Fungsi Mekanis |
| :--- | :--- | :--- |
| **Pertahanan Fisik** | HP per Entity, Armor (0–200), Shield Block (%), Melee Defense (MD) | Menentukan peluang kena pukul, blokir panah, dan reduksi damage |
| **Serangan Fisik** | Melee Attack (MA), Base Weapon Damage, Armor-Piercing (AP) Damage, Attack Interval (detik), Weapon Reach | Menentukan akurasi ayunan, damage tembus zirah, dan ritme serangan |
| **Fisika & Momentum** | Mass (massa per entity), Speed, Acceleration, Charge Bonus (CB), Bracing Multiplier | Menentukan daya tabrak kavaleri/gajah, penetrasi barisan, dan efek *knockdown* |
| **Bonus Spesifik** | Bonus vs Large (kavaleri/gajah), Bonus vs Infantry | Ditambahkan sekaligus ke **MA** dan **Weapon Damage** (proporsional Base/AP) |
| **Psikologi & Stamina** | Base Morale (Leadership), Fatigue Pool, Lethality (%) | Menentukan ketahanan mental, daya tahan stamina, dan peluang *instant kill* |

---

### 2.2 Rumus Melee Hit Chance (Peluang Kena)
Setiap kali seorang prajurit mengayunkan senjata (sesuai *Attack Interval*, mis. setiap 3,8–4,5 detik), simulasi melempar RNG untuk menentukan apakah serangan berhasil mengenai target:

$$\text{HitChance} = \text{clamp}\big(\text{BaseHit} + \text{MA}_{\text{eff}} - \text{MD}_{\text{eff}},\ 8\%,\ 90\%\big)$$

- **BaseHit:** Umumnya `35%` (beberapa judul historis memakai `40%`).
- **Hard Caps:** Tidak pernah di bawah `8%–10%` dan tidak pernah di atas `90%`. Ini menjamin milisi lemah tetap bisa melukai prajurit elite jika mengepung dalam jumlah besar, dan unit elite tidak pernah kebal mutlak.
- **Penalti Arah Serangan (Directional MD Penalty):**
  - Serangan dari **Depan (Front Arc):** `100%` MD penuh.
  - Serangan dari **Samping (Flank Arc):** MD target dipotong **−40%** (`MD_eff = MD × 0.60`).
  - Serangan dari **Belakang (Rear Arc):** MD target dipotong **−75%** (`MD_eff = MD × 0.25`).
- **Bonus vs Large / Infantry:** Jika unit tombak memiliki `Bonus vs Large = +18`, maka melawan kavaleri atau gajah, nilai `+18` ditambahkan ke `MA` sekaligus ditambahkan ke total `Weapon Damage`.

---

### 2.3 Rumus Damage, Armor Mitigation, Lethality & Armor Degradation
Jika lemparan *Hit Chance* berhasil, kerusakan dihitung dalam dua jalur terpisah:

1. **Armor-Piercing (AP) Damage:** Langsung menembus 100% tanpa dikurangi zirah.
2. **Base Damage vs Armor (Sistem RNG Mitigation):**
   Armor tidak mengurangi damage secara datar, melainkan menggulirkan persentase mitigasi acak antara **50% hingga 100% dari nilai Armor** (dengan batas atas efektif pada Armor `200`):

   $$R_{\text{armor}} = \min\!\Big(1.0,\ \text{Uniform}\!\big(0.5 \times \text{Armor},\ 1.0 \times \text{Armor}\big) / 100\Big)$$

   $$\text{Damage}_{\text{final}} = \max\!\big(1,\ \text{BaseDmg} \times (1 - R_{\text{armor}})\big) + \text{APDmg}$$

   - Contoh: Unit dengan `Armor = 100` akan memblokir antara `50%` hingga `100%` *Base Damage* (rata-rata 75%). Unit dengan `Armor = 200` selalu memblokir 100% *Base Damage*, tetapi **Aturan Minimum Damage** memastikan serangan yang kena minimal tetap menghasilkan `1 Base Damage + AP Damage`.
3. **Inovasi *Total War: Pharaoh* (Sangat Bagus untuk MANDALA):**
   - **Lethality (%):** Peluang serangan/panah menghasilkan **luka fatal instan** (mengabaikan sisa HP entity). Zirah tinggi mengurangi peluang *Lethality*, tetapi tidak pernah menol-kannya. Ini mengembalikan rasa realistis era *Medieval 2 / Shogun 2* (di mana 1 tusukan tombak atau tembakan senapan bisa langsung menjatuhkan prajurit, bukan sekadar mengikis bar HP).
   - **Armor Degradation:** Selama bertempur jarak dekat atau ditembaki, nilai *Armor* unit perlahan menurun (rusak/penyok). Unit berzirah berat yang sangat kuat di menit awal perlahan melemah di pertarungan berkepanjangan.

---

### 2.4 Charge Bonus, Momentum, Mass & Bracing
Tabrakan kavaleri dan gajah perang adalah nyawa pertempuran Total War:
- **Charge Bonus (CB) & Decay 13 Detik:**
  Saat unit berhasil melakukan *charge* (harus punya jarak lari minimal untuk mencapai kecepatan puncak), nilai `CB` ditambahkan ke **MA** dan **Weapon Damage** (dibagi proporsional antara Base dan AP). Nilai ini meluruh linier dari 100% ke 0% selama **13 detik**:

  $$\text{CB}_{\text{aktif}}(t) = \text{CB} \times \max\!\left(0,\ 1 - \frac{t}{13}\right)$$

  *Implikasi taktis:* **Cycle-charging** (tabrak → bertarung 5–8 detik → tarik mundur → tabrak ulang) menjadi taktik vital kavaleri berat.
- **Impact Damage & Mass:**
  Saat dua entity bertabrakan dengan kecepatan relatif tinggi, game menghitung *impact damage* dan peluang *knockdown* (terlempar) berdasarkan rasio **Mass** dan **Speed**. Gajah perang (`Mass` sangat tinggi) dapat membelah barisan infanteri ringan secara fisik.
- **Bracing & Charge Defence (Anti-Kavaleri):**
  Unit infanteri tombak yang **diam menghadap ke depan** selama ≥ 2–3 detik masuk ke status **Braced**.
  - **Charge Defence vs Large:** Membatalkan seluruh `Charge Bonus` musuh yang menabrak dari depan.
  - **Charge Reflection** *(fitur Three Kingdoms / Warhammer III)*: Memantulkan sebagian *Charge Bonus* kavaleri kembali sebagai damage ke kavaleri yang menabrak dinding tombak!
  - Kedalaman barisan (*ranks*) memperkuat *Bracing Mass* — formasi 6 baris jauh lebih sulit ditembus kavaleri dibanding formasi tipis 2 baris.

---

### 2.5 Sistem Proyektil, Balistik & Line of Sight (Gunpowder)
Proyektil tidak menggunakan *hitscan* sederhana, melainkan simulasi lintasan fisik:
1. **Calibration Distance & Calibration Area (Akurasi):**
   Setiap senjata jarak jauh punya jarak kalibrasi dan luas sebaran (*dispersion radius*). Semakin kecil `CalibrationArea`, semakin rapat tembakannya:

   $$\text{Spread}_{\text{eff}} = \text{CalibrationArea} \times \left(1 - \frac{\text{Accuracy}}{\text{Accuracy} + 100}\right) \times \frac{\text{Dist}}{\text{CalibrationDist}}$$

2. **Shield Block Chance (Blokir Perisai):**
   Sebelum cek Armor, proyektil yang datang dari **busur depan (~180°)** dicek terhadap perisai:
   - Perisai ringan (*Bronze Shield*): **35%** peluang blokir total.
   - Perisai berat (*Silver Shield*): **55%** peluang blokir total (bisa 70%+ dalam formasi *Testudo* / dinding perisai).
   - Serangan dari **samping/belakang** atau **artileri/ledakan** mengabaikan blokir perisai sepenuhnya.
3. **Firing Arc & Line of Sight (LoS):**
   - **Busur / Panah (High Parabolic Arc):** Bisa menembak melengkung melewati kepala infanteri kawan di depan (dengan sedikit risiko *friendly fire* jika terlalu rapat).
   - **Senapan / Meriam (Flat Direct Arc):** Memerlukan **Line of Sight mutlak**. Jika terhalang bukit kecil atau pasukan kawan, penembak berhenti menembak. Pemain wajib memakai formasi **Checkerboard (papan catur)**, **Chevron (huruf V)**, atau memanfaatkan **lereng bukit bertingkat** agar senapan bisa menembak bebas.
4. **Height Advantage (Keunggulan Ketinggian):**
   Menembak dari dataran tinggi menambah jarak efektif proyektil (dibantu gravitasi), memperbaiki LoS, dan memberi bonus damage/akurasi; menembak ke atas bukit memendekkan jarak dan mengurangi efektivitas.

---

## 3. Psikologi Medan Perang: Fatigue, Morale, Shock & Routing

Di Total War, sangat jarang pasukan mati 100%. Pertempuran dimenangkan dengan **mematahkan moral musuh** melalui kombinasi kelelahan, *flanking*, dan *shock*.

### 3.1 Enam Tingkat Kelelahan (Fatigue System)
Setiap aktivitas menambah beban stamina (lari, bertempur jarak dekat, menanjak bukit, bertarung di lumpur/gurun, menembak terus-menerus). Berdiri diam atau berjalan perlahan memulihkan stamina.

| Tingkat Fatigue | Kecepatan | Melee Attack | Melee Defense | Armor | Charge Bonus | Reload |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **1. Fresh** | 100% | 100% | 100% | 100% | 100% | 100% |
| **2. Active** | 100% | 100% | 100% | 100% | 95% | 100% |
| **3. Winded** | −5% | −5% | 0% | 0% | −10% | −5% |
| **4. Tired** | −10% | −15% | −10% | −10% | −20% | −10% |
| **5. Very Tired** | −15% | −25% | −20% | −15% | −25% | −20% |
| **6. Exhausted** | −15% s/d −25% | −30% | −30% | −25% | −30% | −35% |

> [!IMPORTANT]
> **Efek Domino (Ripple Effect):** Unit yang *Exhausted* kehilangan 25–30% stat tempur → mulai kalah dalam adu pedang → menerima penalti moral *"Losing Combat"* → moral jatuh di bawah 0 → kabur! Inilah mengapa **menyimpan pasukan cadangan (*reserves*) yang masih *Fresh*** menjadi kunci taktik Total War.

### 3.2 Mesin Moral (Rolling Morale & State Machine)
Moral efektif dihitung setiap detik sebagai `BaseMorale + Σ PositiveModifiers − Σ NegativeModifiers`, lalu dirata-ratakan (*rolling average*) agar tidak berkedip liar:

| Modifier Positif | Nilai Tipikal | Modifier Negatif | Nilai Tipikal |
| :--- | :---: | :--- | :---: |
| Aura Jenderal terdekat (*Encourage*) | `+6` s/d `+15` | Diserang dari Samping (*Flank*) | `−10` s/d `−16` |
| Flank diamankan unit kawan | `+4` s/d `+8` | Diserang dari Belakang (*Rear*) | `−20` s/d `−30` |
| Menang pertempuran jarak dekat | `+5` s/d `+10` | **Shock** (hilang >15–20% pasukan dalam <10 dtk) | `−20` s/d `−40` |
| Posisi lebih tinggi (bukit/tembok) | `+5` | Ditembaki artileri / api / mesiu | `−6` s/d `−18` |
| Musuh sekitar mulai kabur | `+6` | Unit kawan di dekatnya kabur (*Chain Rout*) | `−8` s/d `−20` |
| Kemampuan aktif (*Stand Ground / Warcry*) | `+10` s/d `+20` | **Jenderal Gugur** | `−15` s/d `−25` |
| — | — | **Army Losses** (kekuatan total pasukan jatuh jauh) | `−30` s/d `−60` |

```mermaid
stateDiagram-v2
    [*] --> Steady
    Steady --> Wavering : "Effective Morale < 0"
    Wavering --> Steady : "Morale kembali > 5"
    Wavering --> Routing : "Bertahan < 0 selama 8–12 dtk (atau Shock berat)"
    Routing --> Steady : "Rally (aman dari musuh & Morale pulih; BaseMorale -10 permanen)"
    Routing --> Shattered : "Rout 3x / Korban >80% / Morale < -40"
    Steady --> Rampaging : "Gajah / Unit Khusus kena Api atau Shock"
    Rampaging --> Steady : "Timer Amok selesai"
    Shattered --> [*] : "Keluar Peta Permanen"
```

---

## 4. Formasi Taktis, Medan Dinamis & Cuaca Aktif

### 4.1 Formasi & Toggle Kontrol Unit
| Formasi / Mode | Efek Mekanis | Trade-off |
| :--- | :--- | :--- |
| **Shieldwall / Spear Wall** | MD `+15`, Shield Block `+20%`, Bracing `×2` | Kecepatan turun drastis, rentan dikepung dari belakang |
| **Loose Formation** | Jarak antar prajurit `×2`, mengurangi kerugian panah/artileri hingga 40–50% | Lemah saat ditabrak kavaleri atau adu jarak dekat |
| **Wedge / Diamond (Kavaleri)** | Penetrasi barisan lebih dalam, `Charge Bonus +25%` | Mudah terjepit jika tidak segera ditarik mundur |
| **Hollow Square** | Kebal penalti flank/rear & anti-kavaleri 360° | Tidak bisa bergerak, sasaran empuk artileri & pemanah |
| **Skirmish Mode** | Unit otomatis mundur menjaga jarak tembak saat didekati musuh | Bisa salah lari ke sudut peta jika tidak dikawal |
| **Guard Mode** | Unit tetap di posisinya, tidak mengejar musuh yang kabur | Mencegah formasi garis depan pecah |
| **Fire-at-Will / Toggle Melee** | Pemanah/senapan bisa diarahkan menahan amunisi atau langsung serbu jarak dekat | Penting untuk hemat amunisi di pertempuran panjang |

### 4.2 Interaksi Berat Unit × Medan & Cuaca Dinamis (*Pharaoh*-Style)
Di Total War tingkat lanjut, **berat unit (*Light, Medium, Heavy*)** berinteraksi dengan kondisi tanah:
- **Sawah / Lumpur / Rawa:** Unit *Heavy* dan kavaleri kehilangan 40–50% kecepatan & 60% *Charge Bonus*; unit *Light* atau lokal (seperti prajurit Nusantara/Dai Viet) hampir tidak terpengaruh.
- **Hutan Lebat:** Memecah formasi kavaleri, menyerap ~30% anak panah (tabrakan batang pohon), dan memungkinkan status **Hidden / Stalk** (tidak terlihat musuh sampai jarak dekat, memicu bonus *Ambush* jika menyerang tiba-tiba).
- **Cuaca Dinamis (Sangat cocok dengan Monsun MANDALA):**
  - **Hujan Lebat (Monsun Barat):** Mengubah tanah datar jadi berlumpur di tengah pertempuran, memadamkan panah api, peluang *misfire* senapan/meriam 50–60%, jangkauan busur turun 15%.
  - **Kabut Tebal:** Memotong jarak pandang (*sight radius*) semua unit & menara hingga 50%, membuka ruang taktik penyergapan.
  - **Panas Terik / Badai Pasir:** Menguras *Fatigue* 2× lebih cepat untuk unit berzirah berat di gurun/stepa.

---

## 5. Mekanisme Pengepungan (Siege Warfare) Multi-Tahap

Pengepungan di Total War bukan sekadar "kota ada tembok", melainkan operasi strategis lintas giliran:

### 5.1 Fase Kampanye (Pra-Pertempuran)
1. **Siege Supplies & Attrition:** Setiap kota punya cadangan pangan (mis. 4–8 giliran tergantung lumbung & pelabuhan). Jika pelabuhan tidak diblokade armada laut, kota pesisir bisa bertahan jauh lebih lama!
2. **Siege Escalation (*Attila*):** Setiap giliran pengepungan berlangsung, meter eskalasi naik:
   - Tahap 1: Populasi mulai kelaparan, garnisun terkena atrisi.
   - Tahap 2: Tembok mulai retak (*breached*) sebagian sebelum pertempuran dimulai.
   - Tahap 3: Menara pertahanan rusak dan kebakaran sudah terjadi di dalam kota saat perang dimulai.
3. **Alat Kepung (*Siege Equipment*):** Penyerang mendapat poin kerja per giliran (berdasarkan jumlah prajurit & trait insinyur) untuk membangun **Battering Ram** (pendobrak gerbang beratap), **Siege Tower** (pelindung panah untuk naik tembok), **Ladders**, atau **Sapping/Mining** (menggali terowongan meruntuhkan tembok).
4. **Sally Out & Relief Army:** Pembela boleh keluar menyerang pengepung (*Sally Out*), atau mendatangkan pasukan bantuan dari luar sehingga pengepung terjepit dari dua arah.

### 5.2 Fase Pertempuran Pengepungan
- **Tipe Benteng Berbeda per Budaya:**
  - *Tembok Dataran + Gerbang + Menara (Tiongkok/India/Persia):* Fokus pada perusakan tembok dengan meriam/manjanik, *burning oil* di gerbang, dan perebutan gerbang agar kavaleri bisa masuk.
  - *Benteng Bertingkat / Multi-Tier Terrace (Jepang — Shogun 2):* 2–3 lapisan teras menanjak; infanteri bisa memanjat dinding batu tanpa tangga (dengan risiko jatuh & kelelahan berat), dan pembela bisa mundur lapis demi lapis.
  - *Kota Kayu / Sungai / Kanal (Nusantara & AT Daratan):* Pagar kayu/bata yang rentan api, parit air/jembatan sempit sebagai *chokepoint*.
- **Capture Points & Victory Tickets:**
  - Titik kunci (Gerbang, Menara, Titik Suplai, Alun-alun/Keraton Pusat) bisa direbut. Merebut Gerbang mematikan *burning oil* dan menara gerbang; merebut Pusat Kota memulai *countdown* kemenangan (mis. 120 detik).
- **Simulasi Api Dinamis (*Attila*):** Panah api, roket, dan meriam bisa membakar rumah kayu; api menjalar searah angin dan memberi penalti moral + stat bagi pembela di dalam kota.

---

## 6. Ekonomi Makro, Provinsi, Populasi & Logistik Kampanye

### 6.1 Struktur Wilayah & Bangunan
- **Provinsi = 1 Ibu Kota Provinsi (bertembok, 6–8 slot) + 1–3 Kota Kecil (tanpa tembok atau tembok rendah, 3–4 slot, penghasil sumber daya khusus).**
- **Provincial Edicts / Dekret:** Hanya aktif jika 1 provinsi dikuasai penuh (mis. *Pajak Darurat, Dorong Pertumbuhan, Asimilasi Budaya, Mobilisasi Militer*).
- **Outposts (*Pharaoh*):** Pos kecil di luar kota (menara pengawas, kuil jalan, lumbung militer, benteng perbatasan) yang memberi bonus penyembuhan, tambahan langkah gerak, atau pertahanan garis depan.

### 6.2 Populasi & Sistem Manpower (Klasik + *Divide et Impera*)
Salah satu kritik terhadap Total War modern adalah prajurit bisa direkrut "dari udara kosong" selama punya uang. Mekanisme paling mendalam menggabungkan **Populasi Berkelas**:
- **Kelas Bangsawan / Elite:** Sumber rekrutmen unit tingkat 3 (Samurai, Bhayangkara, Kavaleri Bangsawan). Tumbuh sangat lambat! Kehilangan 1 pasukan elite terasa menyakitkan selama bertahun-tahun.
- **Kelas Rakyat / Warga:** Sumber rekrutmen infanteri reguler & milisi.
- **Kelas Asing / Lokal Taklukan:** Sumber rekrutmen **Pasukan Khas Wilayah (AOR / Auxiliaries)** — selaras penuh dengan 74 unit regional yang sudah ada di MANDALA!
- **Dampak Rekrutmen & Replenishment:** Merekrut atau memulihkan pasukan mengurangi populasi kelas terkait secara nyata, sehingga perang panjang menguras tenaga kerja dan menurunkan pendapatan pajak.

### 6.3 Ekonomi, Korupsi, Sanitasi & Logistik
1. **Multi-Sumber Daya:** Emas (operasional), Pangan (surplus menaikkan pertumbuhan & *replenishment*; defisit menyebabkan kelaparan, atrisi, dan kerusuhan), serta Sumber Daya Strategis (Kuda, Gajah, Besi, Sendawa, Kayu Jati) untuk membuka unit & perdagangan.
2. **Korupsi Progresif:** Makin banyak provinsi dan makin jauh dari ibu kota (di MANDALA: **Lingkar Mandala**), makin tinggi persentase korupsi yang memangkas pajak bruto — memaksa kerajaan besar membangun birokrasi, gubernur, atau memakai **Vassal**.
3. **Sanitasi & Wabah (*Attila*):** Kota padat + bangunan industri menghasilkan *Squalor*. Jika sanitasi negatif, wabah pecah dan menular lewat jalur dagang & pergerakan pasukan.
4. **Army Stances (Sikap Pasukan):**
   | Stance | Efek Utama | Risiko / Syarat |
   | :--- | :--- | :--- |
   | **Normal** | Gerak 100%, bisa menyerang & *replenish* di wilayah sendiri | Standar |
   | **Forced March** | Gerak +50% | Tidak bisa menyerang; jika diserang mulai **Exhausted** & tidak bisa mundur |
   | **Ambush** | Pasukan tersembunyi di peta; jika musuh lewat, memicu *Ambush Battle* | Peluang sukses tergantung medan (Hutan 80%, Dataran 30%) & *sight* agen musuh |
   | **Encamp / Fortify** | Bisa bangun benteng kamp sementara + *replenish* di tanah musuh + kebal atrisi ringan | Membutuhkan sisa gerak ≥ 50% |
   | **Raiding** | Mencuri emas dari provinsi musuh, menurunkan ketertiban musuh, dan memutus suplai | Pasukan mulai pertempuran dalam keadaan *Winded* |
5. **Supply Lines (*Three Kingdoms / DeI*):** Setiap pasukan punya bar **Military Supplies (0–100)**. Di tanah sendiri/sekutu suplai terisi; di wilayah musuh suplai menyusut tiap giliran (lebih cepat di musim hujan/dingin). Jika suplai = 0 → atrisi berat & moral awal anjlok.
6. **Horde Mechanics (*Attila*):** Untuk faksi nomaden (**Mongol Utara**), pasukan membawa "kota berjalan" di dalam *stance Encamp* (tenda pandai besi, padang rumput kuda, tenda Khan). Mereka bisa menjarah atau meratakan kota (*Raze*) tanpa perlu memegang provinsi permanen.

---

## 7. Diplomasi Transparan, Aliansi & Sistem Spionase

### 7.1 Diplomasi Berbasis Poin (*Three Kingdoms*)
Total War: Three Kingdoms dianggap standar emas diplomasi di seri ini karena **transparan dan fleksibel**:
- **Deal Value (Skala Numerik):** Setiap item tawar-menawar punya nilai angka jelas (mis. `+12.5` vs `-10.0`). Kesepakatan diterima jika total ≥ `0`.
- **Komponen yang Bisa Ditukar:** Emas sekaligus, emas per giliran (10 giliran), pangan per giliran, tukar provinsi/kota, item/pusaka, pernikahan politik, akses militer, janji ikut perang, hingga status **Vassal / Upeti**.
- **Quick Deal:** Fitur 1 klik yang menampilkan daftar semua faksi beserta skor kesediaan mereka untuk setiap jenis perjanjian tanpa harus klik satu per satu.
- **Diplomatic Reliability (Reputasi Janji):** Memutus pakta non-agresi atau menyerang sekutu sebelum 10 giliran setelah pembatalan menjatuhkan *Reliability* ke *Untrustworthy* — membuat semua faksi enggan bersekutu dan lebih mudah menyerang Anda.

### 7.2 Hierarki Perjanjian & Vassal
1. **Trade Agreement** (syarat: terhubung jalur darat/laut ke ibu kota).
2. **Non-Aggression Pact** → **Military Access**.
3. **Defensive Alliance** (hanya wajib membantu jika diserang) vs **Military Alliance** (wajib ikut perang ofensif maupun defensif, bisa menetapkan *War Coordination Target* untuk AI sekutu).
4. **Coalition** *(Three Kingdoms)*: Pakta politik longgar beranggotakan banyak faksi yang bisa mengambil suara (*voting*) untuk menerima/mengeluarkan anggota.
5. **Vassal & Guarantee Autonomy:** Penguasa menerima upeti + pasukan bantuan, tetapi wajib membela vassal jika diserang (jika gagal melindungi, **Wibawa** anjlok & vassal lain membelot).

### 7.3 Spionase: Undercover Network (*Three Kingdoms*) vs Agen Peta
Alih-alih spam unit agen di peta (*Rome II*), sistem **Undercover Network** jauh lebih bersih dan dalam:
1. Kirim karakter dari istana Anda ke *recruitment pool* faksi target.
2. Jika AI merekrutnya sebagai **Jenderal**, **Gubernur**, atau **Menteri/Pewaris**, ia mulai mengumpulkan dua poin tiap giliran:
   - **Undercover Network Points (UNP):** Mata uang untuk aksi sabotase.
   - **Cover Points:** Penyamaran. Aksi agresif mengurangi *Cover*; jika `Cover = 0`, mata-mata terbongkar & dieksekusi.
3. **Aksi Bertingkat Sesuai Jabatan:**
   - *Peringkat rendah:* Membuka Fog of War, mencuri data militer, menurunkan ketertiban.
   - *Sebagai Jenderal:* Meracuni suplai pasukan sebelum perang, membuka gerbang saat pengepungan, atau **membelot membawa pasukannya ke pihak Anda**.
   - *Sebagai Gubernur/Menteri:* Menggelapkan pajak, menurunkan loyalitas jenderal lain, atau **memicu Perang Saudara**.

---

## 8. Karakter, Keluarga, Guanxi, Politik Internal & Retinue

### 8.1 Karakter, Skill Tree & Trait Dinamis
- **Atribut Inti Karakter:**
  - *Authority / Wibawa* (moral pasukan, ketertiban, loyalitas faksi)
  - *Cunning / Siasat* (amunisi, jangkauan gerak, peluang *ambush*, kontra-spionase)
  - *Zeal / Keberanian* (serangan jarak dekat, *charge*, duel)
  - *Administration / Tata Negara* (pajak, anti-korupsi, kecepatan bangun)
- **Trait 3 Lapis:**
  1. **Signature Trait** (unik untuk tokoh sejarah legendaris: Zheng He, Raden Gajah, Hang Tuah, Lê Lợi, Sejong).
  2. **Innate Trait** (sifat bawaan acak untuk jenderal prosedural: *Cermat, Pemarah, Pelaut Ulung*).
  3. **Earned / Dynamic Trait** (didapat otomatis dari aksi pemain: *"Penakluk Kota"* setelah 3 pengepungan, *"Jagat Segara"* setelah 3 pertempuran laut, *"Pengecut"* jika sering mundur, *"Pembantai"* jika sering mengeksekusi tawanan).
- **Ancillaries / Pusaka:** Senjata (Keris Pusaka, Katana, Tombak), Kuda/Gajah tunggangan, dan Pengikut (Tabib, Ahli Peta, Pendeta) yang bisa dipindahkan antar tokoh atau dirampas dari jenderal musuh yang kalah.

### 8.2 Guanxi (Relasi Sosial Karakter — *Three Kingdoms*)
Setiap tokoh punya relasi nyata terhadap tokoh lain (Sahabat, Saudara Angkat, Pasangan, Rival, Musuh Bebuyutan):
- Jika dua sahabat/saudara angkat bertempur bersama → bonus moral & serangan; jika salah satu gugur di medan perang, sahabatnya masuk mode **Amarah/Berduka** (serangan melonjak drastis).
- Jika dua rival ditempatkan di istana atau pasukan yang sama → **Satisfaction (Kepuasan)** anjlok → risiko **pembelotan atau pemberontakan** bersama pasukannya.

### 8.3 Politik Internal & Tantangan Late-Game
Agar *late-game* tidak membosankan saat pemain sudah menjadi kerajaan terkuat:
- **Faksi Istana & Loyalti (*Rome II / Attila*):** Bangsawan, panglima ambisius, dan keluarga cabang memiliki *Influence* dan *Loyalty*. Jika terlalu banyak kekuasaan atau terlalu sedikit penghargaan → **Secession** (provinsi & pasukan jenderal itu memisahkan diri menjadi kerajaan rival).
- **Army Traditions (*Rome II*):** Selain jenderal, **kesatuan pasukan itu sendiri** punya level dan tradisi (mis. *"Divisi Bhayangkara I"* mendapat bonus permanen di hutan atau pengepungan) yang bertahan walau jenderalnya berganti.
- **Imperium / Realm Divide (*Shogun 2 / Three Kingdoms*):** Saat pemain terlalu dominan (mendekati kemenangan), kerajaan-kerajaan besar lain mulai melihat pemain sebagai ancaman eksistensial dan membentuk **Koalisi Penyeimbang** — bukan sekadar memutus semua perjanjian secara membabi-buta seperti *Shogun 2* awal, melainkan koalisi diplomatis yang masuk akal secara geopolitik.

---

## 9. Pertempuran Laut & Operasi Amfibi

Untuk peta Asia (terutama Nusantara, Malaka, Ming, Joseon, Jepang), mekanisme laut adalah pembeda besar:
1. **Propulsi & Wind Gauge (Arah Angin):**
   - **Kapal Layar (Jung Majapahit, Kapal Harta Ming):** Sangat cepat & kuat saat searah angin (*downwind*), lambat & susah bermanuver melawan angin (*upwind*).
   - **Kapal Dayung (Penjajap, Lancaran, Panokseon Joseon):** Independen dari angin, lincah untuk *ramming* dan *flanking*, tetapi kru cepat **Exhausted**.
2. **3 Gaya Tempur Laut:**
   - **Ramming (Tabrak):** Kapal ringan/berlapis menghantam lambung kapal musuh hingga bocor & tenggelam.
   - **Ranged / Artillery (Meriam Cetbang, Panah Api, Kapal Api):** Merusak layar (melumpuhkan kecepatan), membakar dek, atau menghancurkan lambung.
   - **Boarding (Merapat & Duel Dek):** Infanteri darat di kapal saling melempar kait dan bertarung jarak dekat di atas dek kapal.
3. **Combined Land-Sea Siege (*Rome II / Attila*):** Armada bisa langsung mendukung serangan kota pesisir dengan membombardir tembok dari laut atau mendaratkan pasukan di pantai di belakang garis pertahanan musuh.
4. **Blokade & Perompakan Jalur Dagang:** Menempatkan armada di jalur rempah memutus pendapatan dagang musuh secara langsung dan mengalihkan sebagian emas ke perompak/pemblokade.

---

## 10. Arsitektur AI & Blueprint Melampaui Total War di MANDALA

### 10.1 Cara Kerja AI Total War (dan Jebakan yang Harus Dihindari)
| Lapisan AI | Mekanisme Standar Total War | Kelemahan Klasik Total War (Peluang MANDALA Lebih Baik!) |
| :--- | :--- | :--- |
| **Campaign Strategic AI** | *Utility Scoring* (menilai ancaman perbatasan, target ekspansi bernilai tinggi, dan kesiapan ekonomi) + *Personality Template* | AI sering menumpuk emas tanpa membangun dengan cerdas, atau mengirim pasukan jauh tanpa memikirkan suplai & jarak |
| **Diplomatic AI** | Menghitung *Relation + Relative Strength + Threat + Reliability* | Di judul lama, AI sering membuat tuntutan absurd & mengkhianati sekutu secara acak |
| **Battle Tactical AI (Commander)** | Memilih rencana global (*Hold Hill, Envelop Flanks, Skirmish & Kite, Siege Assault*) berdasarkan komposisi unit | AI sering *blobbing* (menumpuk semua unit di 1 titik) dan kavaleri/pemanah berkudanya sering menabrak tombak secara bunuh diri |
| **Battle Squad AI (Micro)** | *Behavior Tree* per unit: jaga jarak panah, hindari tombak, kejar unit kabur | Kurang memanfaatkan cuaca, api, dan rotasi pasukan cadangan (*reserves*) |

---

### 10.2 Matriks Prioritas Implementasi untuk MANDALA

Tidak semua mekanik Total War harus dimasukkan mentah-mentah (agar game tidak tenggelam dalam *micromanagement*). Berikut pemetaan strategis mana yang **Wajib**, **Menengah**, dan **Keunggulan Khas MANDALA**:

| Sistem | Status Rekomendasi untuk MANDALA | Cara MANDALA Bisa Lebih Baik dari Total War |
| :--- | :--- | :--- |
| **Combat Math (Hit Chance, Armor RNG, Flank/Rear, 13s Charge Decay, Bracing, Lethality)** | **Wajib (Prioritas 1)** | Gabungkan *Lethality* + *Armor Degradation* (Pharaoh) dengan *Charge Reflection* (3K) dalam 2D top-down yang jauh lebih mudah dibaca |
| **Psikologi (6-Tier Fatigue, Rolling Morale, Shock, Chain Rout, Amok Gajah)** | **Wajib (Prioritas 1)** | Visualisasikan *flank*, *bracing*, dan *fatigue* dengan indikator 2D yang super jelas |
| **Taktik & Formasi Budaya (*Supit Urang, Garuda Nglayang, Tulughma*)** | **Keunggulan Unik MANDALA** | Total War hanya punya formasi per-unit; MANDALA bisa memberi bonus **formasi lintas-pasukan (army-level doctrine)** jika pemain menata beberapa unit membentuk *Supit Urang* atau *Tulughma*! |
| **Sistem Mandala + Vassal + Upeti Ming** | **Keunggulan Unik MANDALA** | Jauh lebih organik daripada *Realm Divide* atau *Imperium* statis: perluasan wilayah jauh secara alami memaksa pemain memakai vassal dan menjaga **Wibawa** |
| **Monsun Strategis & Taktis** | **Keunggulan Unik MANDALA** | Angin monsun memengaruhi jangkauan armada di peta kampanye, pendapatan pelabuhan, *sekaligus* hujan/lumpur/kegagalan mesiu & arah angin di pertempuran |
| **Diplomasi Poin Transparan + Quick Deal (3K)** | **Wajib (Prioritas 2)** | Sertakan tukar provinsi, sumber daya strategis (kuda/sendawa), dan negosiasi status vassal |
| **Populasi Berkelas + 74 Unit Regional (AOR)** | **Menengah (Prioritas 2)** | Mengikat 74 unit khas wilayah yang sudah ada di MANDALA v0.3 dengan populasi lokal agar penaklukan wilayah punya nilai strategis nyata |
| **Karakter: Signature Traits + Earned Traits + Loyalitas/Guanxi Ringan** | **Wajib (Prioritas 1)** | Setiap faksi punya trait *data-driven*, setiap tokoh legendaris punya *Signature Trait*, dan jenderal prosedural berkembang dinamis dari riwayat perang |
| **Siege Escalation + Arsitektur Unik per Budaya** | **Menengah (Prioritas 2)** | Pengepungan bertingkat (Jepang), gerbang/tembok bata (Ming/India), benteng kayu/sungai (Nusantara) dengan simulasi api & eskalasi per giliran |
| **Undercover Espionage (3K-style)** | **Tahap Lanjut (Prioritas 3)** | Jauh lebih elegan & anti-spam dibanding agen peta klasik Rome II |
| **Horde Mechanics untuk Mongol Utara** | **Tahap Lanjut (Prioritas 3)** | Membuat faksi Stepa benar-benar berbeda cara bermainnya dibanding kerajaan agraris/maritim |
