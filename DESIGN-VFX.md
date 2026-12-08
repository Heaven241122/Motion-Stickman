# Stickman Combat Visual & Motion Contract (Antigravity × Claude)

Dokumen ini mendefinisikan pembagian peran dan kontrak data antara **desain/visual/VFX (Antigravity)** dan **koreografi/motion (Claude)** pada **Stickman Motion Studio**.

## 1. Pembagian Peran
- **Desain & Gambar (Antigravity):**
  - Renderer karakter stickman bertenaga (`js/skeleton.js`): proporsi tegas, tapered ink limbs, kontras sisi depan/belakang, kepalan/kaki tegas, ikat kepala merah dinamis dengan fisika kibaran.
  - Mesin efek pertarungan anime (`js/vfx.js`): impact frames (hitam-putih / merah kontras), hitstop (jeda benturan), camera shake & zoom punch, motion smear arcs pada tangan/kaki, afterimage, shockwave rings, starburst spikes, retakan tanah, debu & percikan, serta speedlines manga.
  - Panggung & UI studio (`index.html`, `style.css`, `js/editor.js`, `js/player.js`).
- **Motion & Koreografi (Claude):**
  - Menyusun keyframe pertarungan yang terasa berat dan berdamage lewat timing anime: **anticipation (tarikan)** → **snap cepat (`t: 0.05–0.09`)** → **impact hold** → **follow-through & recovery**.
  - Boleh menambahkan metadata `fx` opsional pada keyframe agar momen ledakan ("DUAR!") tepat di frame benturan.

## 2. Palet Warna Dasar
Untuk menjaga siluet tajam seperti pertarungan stickman anime klasik:
- **Hitam (`#111318`)**: tinta utama karakter, garis panggung, retakan tanah, speedlines.
- **Putih (`#ffffff`)**: kertas arena, inti kilatan impact, high-contrast impact frame.
- **Merah (`#e63946`)**: ikat kepala, inti ledakan serangan berat, shockwave impact, aksen utama.
- **Biru (`#2563eb`)**: aksen kecepatan/dash, limb sisi belakang (editor), smear energi angin/kecepatan.
- **Kuning (`#facc15`)**: percikan benturan, kilatan bintang impact, muatan energi/charge.

## 3. Kontrak Keyframe `fx` (Opsional & Backward-Compatible)
Setiap keyframe dari Claude (`server.js` → `/api/motion`) atau agen lokal (`js/motions.js`) tetap valid hanya dengan `{ t, h, dx, pose }`.
Agar efek benturan lebih presisi, Claude dapat menambahkan field opsional `fx`:

```json
{
  "label": "Pukulan keras",
  "t": 0.07,
  "h": 0,
  "dx": 28,
  "pose": { "...": 0 },
  "fx": {
    "type": "heavy",
    "power": 1.0,
    "limb": "handR"
  }
}
```

### Nilai `fx.type` yang Didukung
| `type` | Efek Visual di `js/vfx.js` | Cocok untuk |
|---|---|---|
| `punch` | Starburst tajam, smear pukulan merah-kuning, shockwave terarah, camera shake ringan-sedang, hitstop singkat | Jab, cross, uppercut, kombo pukulan |
| `kick` | Smear lengkung lebar, ring kejut elips, percikan angin biru-kuning, camera shake sedang, hitstop | Tendangan depan, tendangan putar, tendangan terbang |
| `heavy` | **Impact frame B&W/merah**, hitstop kuat, double shockwave, starburst besar, speedlines radial, zoom punch + shake keras | Pukulan/tendangan pamungkas, finisher |
| `slam` | **Impact frame**, retakan tanah (ground cracks), gelombang kejut horizontal, debu & serpihan batu melesat, shake vertikal keras | Hantaman ke lantai, tendangan meteor, pendaratan super |
| `dash` | Speedlines horizontal, kerucut angin, afterimage padat, kepulan debu pijakan | Dash cepat, teleport singkat, serbuan maju |
| `charge` | Aura kilatan energi kuning-merah, partikel tersedot ke tubuh, getaran halus | Kuda-kuda kumpul tenaga, persiapan jurus |
| `burst` | Ledakan radial penuh 360°, impact frame, double ring, kilatan petir/bintang | Ledakan aura, teriakan power-up, tabrakan puncak |

### Nilai `fx.limb` (Titik Pusat Efek)
`"handR"` | `"handL"` | `"footR"` | `"footL"` | `"head"` | `"hip"` | `"ground"` (bawaan otomatis mengikuti tipe efek).

### Nilai `fx.power`
Angka `0.2` sampai `1.2` (bawaan `0.8`). Mengatur ukuran shockwave, intensitas shake, dan durasi hitstop.

## 4. Deteksi Otomatis (Auto-VFX Fallback)
Jika keyframe **tidak** menyertakan `fx`, `SM.analyzeCombat(anim)` di `js/vfx.js` otomatis menganalisis kinematika animasi:
- Kecepatan ujung tangan (`handR`/`handL`) tinggi + perlambatan mendadak → memicu `punch` / `heavy`.
- Kecepatan ujung kaki (`footR`/`footL`) tinggi + perlambatan mendadak → memicu `kick` / `heavy`.
- Pendaratan dari lompatan tinggi (`h > 45` → `0`) → memicu `slam` (debu + retakan bila sangat tinggi).
- Perpindahan horizontal sangat cepat (`|vx|`) → memicu `dash` (speedlines + debu tolakan).
