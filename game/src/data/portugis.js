// Kedatangan Portugis: kapan, dengan apa, dan akibatnya. Dibaca core/events.js. Bisa dimatikan di menu kampanye baru (s.options.portugis).
// Giliran 208 = musim timur 1509 (Diogo Lopes de Sequeira singgah di Malaka), giliran 212 = musim timur 1511 (Afonso de Albuquerque).
export const PORTUGIS = {
  target: 'malaka',
  scout: 208, arrive: 212,
  gold: 4000, wibawa: 40,
  // Tahun 1511: sekitar 18 kapal, 800 orang Portugis, dan ratusan prajurit Malabar. Skala pasukan mengikuti skala permainan.
  landing: ['por_fidalgo', 'por_fidalgo', 'por_rodeleiro', 'por_rodeleiro', 'por_piqueiro', 'por_piqueiro', 'por_espingardeiro', 'por_espingardeiro', 'por_besteiro', 'reg_mal_nair', 'por_falcao', 'por_falcao'],
  fleet: ['por_marujo', 'por_marujo', 'por_rodeleiro', 'por_besteiro', 'por_espingardeiro', 'por_falcao'],
  xp: 2,
  glory: 5,   // Wibawa bagi lawan mereka saat armada pulang
  stay: 8,    // giliran tanpa kota sebelum armada pulang
  again: 12,  // giliran sampai armada kedua, bila yang pertama gagal; hanya sekali
  // Carreira da Índia: kapal dari Lisboa dan Goa datang setahun sekali selama mereka memegang pelabuhan
  aid: { every: 2, gold: 450, units: ['por_marujo', 'por_espingardeiro', 'por_rodeleiro', 'por_piqueiro'], full: 12 },
  // Malaka jatuh: saudagar Muslim memindahkan dagangannya ke bandar lain
  fall: { gold: 350, mem: -25, order: -3, orderTurns: 8 },
};
