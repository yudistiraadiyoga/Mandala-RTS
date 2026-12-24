// Penjaga kelancaran: bila frame terlambat, jatah prajurit LOD1 diturunkan bertahap; bila lama lancar, dinaikkan lagi.
// Hanya detail gambar yang berubah. Jumlah prajurit dan hasil laga tetap.
const MIN = 160, MAX = 500, WINDOW = 60, LATE = 22; // milidetik; frame 60 FPS berjarak 16,7

export class Pacer {
  // apply(jumlah) dipanggil setiap kali jatah berubah.
  constructor(apply, start = MAX) { this.apply = apply; this.quota = start; this.last = 0; this.late = 0; this.n = 0; this.calm = 0; this.wait = 10; apply(start); }
  tick(now) {
    const gap = now - this.last; this.last = now;
    if (gap > 250) return; // tab baru dibuka lagi atau adegan sedang dimuat
    if (gap > LATE) this.late++;
    if (++this.n < WINDOW) return;
    if (this.late >= 2) {
      // Setiap kali harus turun lagi, tunggu lebih lama sebelum mencoba naik, supaya detail tidak naik turun terus.
      if (this.quota > MIN) { this.quota = Math.max(MIN, Math.round(this.quota * 0.8)); this.wait = Math.min(120, this.wait * 2); this.apply(this.quota); }
      this.calm = 0;
    } else if (this.late === 0 && ++this.calm >= this.wait && this.quota < MAX) { this.quota = Math.min(MAX, this.quota + 40); this.calm = 0; this.apply(this.quota); }
    this.n = this.late = 0;
  }
}
