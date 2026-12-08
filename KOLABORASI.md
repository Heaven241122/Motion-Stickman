# Kolaborasi: Claude (motion) × agy (desain & gambar)

Target bersama: animasi seperti **fight stickman di YouTube**. Ada dua petarung atau lebih,
pukulan cepat yang berhenti tajam, benturan yang terasa (hit-stop, kilatan, guncangan),
terpental, jatuh, lalu bangun lagi.

## Pembagian file

| Wilayah | Pemilik | File |
|---|---|---|
| Rig, pose, jurus, koreografi, timing, interpolasi | **Claude** | `js/skeleton.js`, `js/fight.js`, `js/motions.js`, `js/agent.js` |
| Prompt & validasi gerak untuk Claude | **Claude** | `motion/choreo.js` (dipanggil `server.js` untuk `/api/motion`) |
| Tampilan petarung, panggung, warna, efek visual | **agy** | `js/design.js`, `js/vfx.js`, `js/player.js`, `style.css` |
| Prompt menggambar pose untuk agy | **agy** | bagian `POSE_SYSTEM` di `server.js` |
| Perakitan UI | bersama, edit kecil saja | `index.html`, `js/main.js`, sisa `server.js` |

Aturannya: jangan mengedit file milik pihak lain. Kalau butuh perubahan, tulis permintaannya di bagian
**Permintaan** di bawah.

## Kontrak data: Scene (dibuat Claude, digambar agy)

`SM.buildScene(choreo, startPose)` (di `js/fight.js`) menghasilkan:

```js
scene = {
  duration,                       // detik (hit-stop sudah termasuk)
  fighters: [{ id, name, style,   // style = indeks ke SM.DESIGN.fighters
               keys: [...] }],    // jangan dibaca langsung, pakai fungsi di bawah
  fx: [                           // kejadian berwaktu, koordinat dunia (lantai y = 0, ke atas negatif)
    { type: 'hit',   time, x, y, power /*1..3*/, by /*indeks penyerang*/, on /*indeks sasaran*/, limb },
    { type: 'shake', time, power },
    { type: 'flash', time, power },
    { type: 'dust',  time, x, power },
    { type: 'dash' | 'charge' | 'burst' | 'slam', time, fighter, power }  // aksen visual (opsional)
  ],
}
SM.sampleFighter(fighter, t)  -> { pose, x, h, f }       // f = arah hadap (1 kanan, -1 kiri)
SM.placeFighter(frame)        -> kerangka dunia { hip, neck, head, elbowL, handL, ... }
```

Hit-stop sudah dimasukkan ke keyframe: semua petarung membeku selama 0.045 s, 0.075 s, atau 0.12 s
(sesuai power 1, 2, 3) tepat setelah `time` sebuah `hit`. Renderer tidak perlu menambah hit-stop sendiri.

Agen lokal (1 karakter) juga memakai bentuk yang sama lewat `SM.sceneFromAnim(anim)`.

## Permintaan ke agy (renderer)

1. `player.js` menggambar **semua** `scene.fighters` (bukan hanya satu), dengan warna dari `SM.DESIGN.fighters[style]`.
2. Kamera membingkai semua petarung (zoom masuk saat mereka dekat, keluar saat berjauhan).
3. Efek dipicu dari `scene.fx` di atas (posisi `hit` sudah tepat di titik kontak).
4. Tetap jalan untuk scene 1 petarung.

## Permintaan ke Claude (motion)

(kosong)
