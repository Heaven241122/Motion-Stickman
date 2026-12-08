# Stickman Motion Studio

Alur kerja dari kiri ke kanan:

1. **Gambar pose awal**: seret titik-titik sendi stickman (atau pilih preset, mis. *Jongkok*).
2. **Perintah ke agen**: Claude (atau agen lokal) menerima prompt seperti `lompat kodok 3 kali` atau `berdiri lalu jalan lalu melambai`.
3. **Hasil animasi**: agen menyusun keyframe mulai dari pose gambarmu, lalu animasinya diputar.
   Bisa di-scrub, diperlambat, direkam jadi video `.webm`, atau disimpan sebagai JSON.

## Cara menjalankan

**Dengan Claude & agy (bisa gerakan apa saja):**

```bash
cd ~/projects/stickman
node server.js
```

Lalu buka **http://127.0.0.1:5173** di Chrome.

- **Claude** (`claude`, CLI Claude Code) menyusun keyframe gerakan dari prompt, mulai dari pose gambarmu.
- **agy** (`agy`, CLI Antigravity) menggambar pose awal dari teks (kolom "Minta agy menggambar pose").
- Tidak ada API key. Server memakai akun yang sudah login di PC ini, jadi pemakaian masuk kuota langganan masing-masing.
- Server hanya bisa diakses dari komputer ini (127.0.0.1), menolak permintaan dari situs lain, dan menjalankan
  kedua agen di folder kosong. Claude dijalankan tanpa alat apa pun (`--tools ""`), sedangkan agy memakai `--sandbox`.
- Model Claude bisa diganti: `CLAUDE_MODEL=opus node server.js` (bawaan: `sonnet`, lebih cepat).

**Tanpa server (offline):** buka `index.html` langsung. Yang tersedia hanya agen lokal (lihat di bawah).

## Agen lokal

Dipakai bila server tidak jalan atau "Otak agen" diset ke *Lokal*. Agen ini memakai aturan, bukan model AI:

- memahami kata kunci gerakan dalam bahasa Indonesia/Inggris (lompat kodok, salto, jalan, lari, tendang, pukul, joget, push up, dll.);
- membaca pengubah: jumlah (`3 kali`, `dua kali`), kecepatan (`cepat`, `pelan`, `slow motion`),
  `tinggi`/`rendah`, `jauh`/`pendek`, `mundur`, `ke kiri`/`ke kanan`, `tunggu 2 detik`;
- menyambung beberapa gerakan dengan `lalu`, `kemudian`, `dan`, atau koma;
- "dari jongkok …" dibaca sebagai keterangan pose awal (pose dari gambarmu yang dipakai).

## Struktur

| File | Isi |
|---|---|
| `js/skeleton.js` | tulang, sudut, forward kinematics, tema warna dasar, renderer tempur & ikat kepala |
| `js/vfx.js` | mesin VFX pertarungan anime (impact frames, shockwave, starburst DUAR, smear, retakan, speedlines) |
| `js/motions.js` | pose dasar & tempur, pustaka gerakan, penyusun keyframe (+ dukungan `fx`) & interpolasi |
| `js/agent.js` | pemahaman prompt → rencana gerakan |
| `js/editor.js` | editor pose (panel kiri) |
| `js/player.js` | arena pertarungan, kamera shake/zoom, hitstop, rekam video (panel kanan) |
| `js/main.js` | menyambungkan semuanya |
| `server.js` | server lokal: menyajikan aplikasi + meneruskan prompt ke `claude` (motion + `fx`) dan `agy` |
| `DESIGN-VFX.md` | kontrak desain visual & `fx` antara Antigravity (visual) dan Claude (motion) |

Untuk pengujian, URL menerima parameter: `index.html?pose=berdiri&prompt=salto%20belakang&t=0.8`.
