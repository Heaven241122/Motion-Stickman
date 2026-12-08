/* DESAIN VISUAL: wilayah agy.
 * Semua warna & gaya gambar petarung, panggung, dan efek ada di sini.
 * Mesin gerak (Claude) hanya membaca nilai-nilai ini, tidak mengubahnya.
 */
(function () {
  'use strict';
  const SM = (window.SM = window.SM || {});

  SM.DESIGN = {
    stage: {
      skyTop: '#fdfcf9',
      skyBottom: '#f1ede4',
      floor: '#e6e0d3',
      floorLine: '#9b927f',
      floorTick: '#c7bea9',
      shadow: 'rgba(60,50,30,0.18)',
    },
    // Urutan = petarung A, B, C, D
    fighters: [
      { name: 'Hitam', near: '#1f2430', far: '#7d8494', head: '#ffffff', width: 5, smear: 'rgba(31,36,48,0.22)' },
      { name: 'Merah', near: '#c92a2a', far: '#e8868a', head: '#ffffff', width: 5, smear: 'rgba(201,42,42,0.22)' },
      { name: 'Biru', near: '#1c5fd4', far: '#86a9ea', head: '#ffffff', width: 5, smear: 'rgba(28,95,212,0.22)' },
      { name: 'Hijau', near: '#2b8a3e', far: '#8cc79a', head: '#ffffff', width: 5, smear: 'rgba(43,138,62,0.22)' },
    ],
    fx: {
      hitCore: '#ffffff',
      hitRing: '#ffd43b',
      hitSpark: '#ff922b',
      flash: '#ffffff',
      dust: 'rgba(150,138,112,0.45)',
    },
  };
})();
