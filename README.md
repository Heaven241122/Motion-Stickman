# Stickman Motion Studio

Alur kerja dari kiri ke kanan:

1. **Gambar pose awal**: seret titik-titik sendi stickman (atau pilih preset, mis. *Jongkok*).
2. **Perintah ke agen**: tulis prompt seperti `lompat kodok 3 kali` atau `berdiri lalu jalan lalu melambai`.
3. **Hasil animasi**: agen menyusun keyframe mulai dari pose gambarmu, lalu animasinya diputar.
   Bisa di-scrub, diperlambat, direkam jadi video `.webm`, atau disimpan sebagai JSON.

## Cara menjalankan

Buka `index.html` di Chrome (klik dua kali, atau `google-chrome index.html`).
Tidak perlu install, server, internet, akun, ataupun API key.

## Tentang "agen"-nya

Agen gerak berjalan **lokal di browser**, memakai aturan (bukan model AI berbayar):

- memahami kata kunci gerakan dalam bahasa Indonesia/Inggris (lompat kodok, salto, jalan, lari, tendang, pukul, joget, push up, dll.);
- membaca pengubah: jumlah (`3 kali`, `dua kali`), kecepatan (`cepat`, `pelan`, `slow motion`),
  `tinggi`/`rendah`, `jauh`/`pendek`, `mundur`, `ke kiri`/`ke kanan`, `tunggu 2 detik`;
- menyambung beberapa gerakan dengan `lalu`, `kemudian`, `dan`, atau koma;
- "dari jongkok …" dibaca sebagai keterangan pose awal (pose dari gambarmu yang dipakai).

Batasannya: hanya mengenal gerakan yang ada di pustaka (`js/motions.js`). Gerakan baru
ditambah dengan menulis beberapa pose kunci di file itu.

## Struktur

| File | Isi |
|---|---|
| `js/skeleton.js` | tulang, sudut, forward kinematics, menggambar stickman |
| `js/motions.js` | pose dasar, pustaka gerakan, penyusun keyframe & interpolasi |
| `js/agent.js` | pemahaman prompt → rencana gerakan |
| `js/editor.js` | editor pose (panel kiri) |
| `js/player.js` | pemutar animasi, kamera, rekam video (panel kanan) |
| `js/main.js` | menyambungkan semuanya |

Untuk pengujian, URL menerima parameter: `index.html?pose=berdiri&prompt=salto%20belakang&t=0.8`.
