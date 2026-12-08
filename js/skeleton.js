/* Kerangka stickman: tulang, sudut, forward kinematics, tema warna dasar, dan renderer tempur anime.
 *
 * Konvensi sudut (radian di dalam pose, derajat saat menulis pose "absolut"):
 *   0 = ke depan (kanan), 90 = ke bawah, -90 = ke atas, 180 = ke belakang.
 * Pose disimpan RELATIF:
 *   torso  : arah pinggul -> leher (absolut)
 *   head   : relatif terhadap torso
 *   ua.., th..: lengan atas / paha, relatif terhadap arah "ke bawah" badan (torso + 180°)
 *   fa.., sh..: lengan bawah / betis, relatif terhadap lengan atas / paha
 *   L = sisi belakang (jauh dari kamera), R = sisi depan (dekat kamera)
 */
(function () {
  'use strict';
  const SM = (window.SM = window.SM || {});
  const D2R = Math.PI / 180;
  const TAU = Math.PI * 2;

  const BONES = (SM.BONES = { torso: 58, neck: 8, headR: 13, upperArm: 32, foreArm: 30, thigh: 42, shin: 44 });
  const KEYS = (SM.ANGLE_KEYS = ['torso', 'head', 'uaL', 'faL', 'uaR', 'faR', 'thL', 'shL', 'thR', 'shR']);

  // Tema warna dasar (Hitam, Putih, Merah, Biru, Kuning) untuk karakter tempur.
  SM.THEMES = {
    ink: {
      id: 'ink', label: 'Hitam + Merah',
      body: '#111318', near: '#111318', far: '#475569',
      headFill: '#111318', rim: '#ffffff',
      headband: '#e63946', accent: '#e63946', secondary: '#2563eb', spark: '#facc15',
    },
    red: {
      id: 'red', label: 'Merah Tempur',
      body: '#b91c1c', near: '#dc2626', far: '#7f1d1d',
      headFill: '#dc2626', rim: '#ffffff',
      headband: '#facc15', accent: '#e63946', secondary: '#111318', spark: '#facc15',
    },
    blue: {
      id: 'blue', label: 'Biru Kilat',
      body: '#1d4ed8', near: '#2563eb', far: '#1e3a8a',
      headFill: '#2563eb', rim: '#ffffff',
      headband: '#e63946', accent: '#2563eb', secondary: '#facc15', spark: '#facc15',
    },
    mono: {
      id: 'mono', label: 'Hitam Manga',
      body: '#111318', near: '#111318', far: '#64748b',
      headFill: '#111318', rim: '#ffffff',
      headband: '#111318', accent: '#111318', secondary: '#64748b', spark: '#facc15',
    },
  };

  // Jendela sudut per sendi (batas bawah, derajat). Dipakai agar interpolasi
  // bergerak lewat jalur yang wajar (mis. tangan diangkat lewat depan, bukan belakang).
  const WIN = (SM.WIN = {
    torso: -270, head: -180,
    uaL: -225, uaR: -225, faL: -215, faR: -215,
    thL: -210, thR: -210, shL: -145, shR: -145,
  });

  function wrap(a, loDeg) {
    const lo = loDeg * D2R;
    let r = (a - lo) % TAU;
    if (r < 0) r += TAU;
    return lo + r;
  }
  SM.wrap = wrap;
  SM.norm = (a) => wrap(a, -180);

  SM.clonePose = (p) => Object.assign({}, p);

  SM.normalizePose = function (p) {
    const o = {};
    for (const k of KEYS) o[k] = wrap(p[k], WIN[k]);
    return o;
  };

  // Pose absolut (derajat) -> pose relatif (radian). Torso dibiarkan apa adanya
  // supaya salto (rotasi > 360°) tetap bisa ditulis.
  SM.fromAbs = function (d) {
    const r = (x) => x * D2R;
    const t = r(d.torso);
    const down = t + Math.PI;
    return {
      torso: t,
      head: wrap(r(d.head) - t, WIN.head),
      uaL: wrap(r(d.uaL) - down, WIN.uaL),
      faL: wrap(r(d.faL - d.uaL), WIN.faL),
      uaR: wrap(r(d.uaR) - down, WIN.uaR),
      faR: wrap(r(d.faR - d.uaR), WIN.faR),
      thL: wrap(r(d.thL) - down, WIN.thL),
      shL: wrap(r(d.shL - d.thL), WIN.shL),
      thR: wrap(r(d.thR) - down, WIN.thR),
      shR: wrap(r(d.shR - d.thR), WIN.shR),
    };
  };

  // Pose relatif (radian) -> pose absolut (derajat), kebalikan fromAbs.
  SM.toAbs = function (p) {
    const d = (x) => Math.round((x / D2R) * 10) / 10;
    const t = p.torso, down = t + Math.PI;
    const uaL = down + p.uaL, uaR = down + p.uaR, thL = down + p.thL, thR = down + p.thR;
    return {
      torso: d(t), head: d(t + p.head),
      uaL: d(uaL), faL: d(uaL + p.faL), uaR: d(uaR), faR: d(uaR + p.faR),
      thL: d(thL), shL: d(thL + p.shL), thR: d(thR), shR: d(thR + p.shR),
    };
  };

  // Tukar sisi depan & belakang.
  SM.mirrorPose = (p) => ({
    torso: p.torso, head: p.head,
    uaL: p.uaR, faL: p.faR, uaR: p.uaL, faR: p.faL,
    thL: p.thR, shL: p.shR, thR: p.thL, shR: p.shL,
  });

  // Forward kinematics. f = arah hadap (1 kanan, -1 kiri, di antaranya = sedang berbalik).
  SM.solve = function (p, x = 0, y = 0, f = 1) {
    const B = BONES;
    const go = (o, a, len) => ({ x: o.x + f * Math.cos(a) * len, y: o.y + Math.sin(a) * len });
    const hip = { x, y };
    const t = p.torso;
    const down = t + Math.PI;
    const neck = go(hip, t, B.torso);
    const ha = t + p.head;
    const head = go(neck, ha, B.neck + B.headR);
    const aUL = down + p.uaL, aFL = aUL + p.faL;
    const aUR = down + p.uaR, aFR = aUR + p.faR;
    const aTL = down + p.thL, aSL = aTL + p.shL;
    const aTR = down + p.thR, aSR = aTR + p.shR;
    const elbowL = go(neck, aUL, B.upperArm), handL = go(elbowL, aFL, B.foreArm);
    const elbowR = go(neck, aUR, B.upperArm), handR = go(elbowR, aFR, B.foreArm);
    const kneeL = go(hip, aTL, B.thigh), footL = go(kneeL, aSL, B.shin);
    const kneeR = go(hip, aTR, B.thigh), footR = go(kneeR, aSR, B.shin);
    return {
      hip, neck, head, elbowL, handL, elbowR, handR, kneeL, footL, kneeR, footR, f,
      abs: { torso: t, head: ha, uaL: aUL, faL: aFL, uaR: aUR, faR: aFR, thL: aTL, shL: aSL, thR: aTR, shR: aSR },
    };
  };

  // Titik paling bawah tubuh bila pinggul di y=0 (y ke bawah positif).
  SM.lowest = function (p) {
    const s = SM.solve(p);
    let m = s.head.y + BONES.headR;
    for (const k of ['hip', 'neck', 'elbowL', 'handL', 'elbowR', 'handR', 'kneeL', 'footL', 'kneeR', 'footR']) {
      if (s[k].y > m) m = s[k].y;
    }
    return m;
  };

  SM.lerpPose = function (a, b, k) {
    const o = {};
    for (const key of KEYS) o[key] = a[key] + (b[key] - a[key]) * k;
    return o;
  };

  // Menggambar segmen tulang meruncing (tapered capsule) bergaya tinta anime agar badan terasa kekar & dinamis.
  function drawTapered(ctx, a, b, r0, r1, fill, rim, rimW) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) {
      ctx.beginPath();
      ctx.arc(a.x, a.y, Math.max(r0, r1), 0, TAU);
      ctx.fillStyle = fill;
      ctx.fill();
      return;
    }
    const nx = -dy / len, ny = dx / len;
    const ang = Math.atan2(dy, dx);
    ctx.beginPath();
    ctx.moveTo(a.x + nx * r0, a.y + ny * r0);
    ctx.lineTo(b.x + nx * r1, b.y + ny * r1);
    ctx.arc(b.x, b.y, r1, ang + Math.PI / 2, ang - Math.PI / 2, true);
    ctx.lineTo(a.x - nx * r0, a.y - ny * r0);
    ctx.arc(a.x, a.y, r0, ang - Math.PI / 2, ang + Math.PI / 2, true);
    ctx.closePath();
    if (rim && rimW > 0) {
      ctx.strokeStyle = rim;
      ctx.lineWidth = rimW * 2;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // Gambar ikat kepala (headband) dengan dua ekor pita berkibar mengikuti arah gerak/kecepatan.
  function drawHeadband(ctx, s, r, color, vel, time, f) {
    const dx = s.head.x - s.neck.x, dy = s.head.y - s.neck.y;
    const headAng = Math.atan2(dy, dx); // arah leher -> puncak kepala
    const facing = (f == null ? (s.f || 1) : f) >= 0 ? 1 : -1;
    // Arah depan kepala (tegak lurus ke kanan/kiri terhadap sumbu leher-kepala)
    const fwdX = -Math.sin(headAng) * facing;
    const fwdY = Math.cos(headAng) * facing;
    const upX = Math.cos(headAng);
    const upY = Math.sin(headAng);

    // Pita melingkar di dahi kepala
    const bandUp = r * 0.24;
    const halfSpan = Math.sqrt(Math.max(1, r * r - bandUp * bandUp)) * 0.98;
    const pFront = { x: s.head.x + upX * bandUp + fwdX * halfSpan, y: s.head.y + upY * bandUp + fwdY * halfSpan };
    const pBack = { x: s.head.x + upX * bandUp - fwdX * halfSpan, y: s.head.y + upY * bandUp - fwdY * halfSpan };

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Ekor pita (2 helai) berkibar berlawanan arah gerak
    const vx = vel ? vel.x : 0;
    const vy = vel ? vel.y : 0;
    const speed = Math.hypot(vx, vy);
    const baseDirX = speed > 45 ? -vx / speed : -fwdX;
    const baseDirY = speed > 45 ? -vy / speed : -fwdY + 0.18;
    const dLen = Math.hypot(baseDirX, baseDirY) || 1;
    const dirX = baseDirX / dLen, dirY = baseDirY / dLen;
    const perpX = -dirY, perpY = dirX;
    const t = time || 0;
    const boost = Math.min(1.5, 0.55 + speed / 340);

    const drawTail = (len, width, phase, spread) => {
      const wave1 = Math.sin(t * 14 + phase) * (4.5 + speed * 0.012);
      const wave2 = Math.cos(t * 18 + phase * 1.4) * (6.5 + speed * 0.018);
      const l = len * boost;
      const m1x = pBack.x + dirX * (l * 0.45) + perpX * (wave1 + spread);
      const m1y = pBack.y + dirY * (l * 0.45) + perpY * (wave1 + spread);
      const endX = pBack.x + dirX * l + perpX * (wave2 + spread * 1.6);
      const endY = pBack.y + dirY * l + perpY * (wave2 + spread * 1.6);

      ctx.beginPath();
      ctx.moveTo(pBack.x, pBack.y);
      ctx.quadraticCurveTo(m1x, m1y, endX, endY);
      ctx.lineWidth = width;
      ctx.stroke();

      // Ujung runcing pita
      ctx.beginPath();
      ctx.moveTo(pBack.x + perpX * (width * 0.5), pBack.y + perpY * (width * 0.5));
      ctx.quadraticCurveTo(m1x + perpX * (width * 0.35), m1y + perpY * (width * 0.35), endX, endY);
      ctx.quadraticCurveTo(m1x - perpX * (width * 0.35), m1y - perpY * (width * 0.35), pBack.x - perpX * (width * 0.5), pBack.y - perpY * (width * 0.5));
      ctx.closePath();
      ctx.fill();
    };

    drawTail(34, 4.4, 0, -3.2);
    drawTail(25, 3.3, 1.8, 3.8);

    // Simpul kecil di belakang kepala
    ctx.beginPath();
    ctx.arc(pBack.x, pBack.y, 3.2, 0, TAU);
    ctx.fill();

    // Pita di dahi
    ctx.beginPath();
    ctx.moveTo(pBack.x, pBack.y);
    ctx.lineTo(pFront.x, pFront.y);
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.restore();
  }

  SM.drawFigure = function (ctx, s, st = {}) {
    const theme = typeof st.theme === 'string' ? (SM.THEMES[st.theme] || SM.THEMES.ink) : (st.theme || SM.THEMES.ink);
    const combat = st.combat !== false;
    const sil = st.silhouette || null; // warna siluet solid saat impact frame / afterimage
    const near = sil || st.near || theme.near;
    const far = sil || st.far || theme.far;
    const body = sil || st.body || theme.body;
    const headFill = sil || st.headFill || (combat ? theme.headFill : '#ffffff');
    const rim = sil ? null : (st.rim !== undefined ? st.rim : (combat ? theme.rim : null));
    const w = st.width || (combat ? 6.2 : 5);
    const r = BONES.headR;

    ctx.save();
    ctx.globalAlpha = st.alpha == null ? 1 : st.alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (!combat) {
      // Mode garis tipis sederhana (mis. ghost lama)
      ctx.lineWidth = w;
      const line = (pts, color) => {
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      };
      line([s.neck, s.elbowL, s.handL], far);
      line([s.hip, s.kneeL, s.footL], far);
      line([s.hip, s.neck], body);
      const dx = s.head.x - s.neck.x, dy = s.head.y - s.neck.y;
      const len = Math.hypot(dx, dy) || 1;
      line([s.neck, { x: s.head.x - (dx / len) * r, y: s.head.y - (dy / len) * r }], body);
      ctx.beginPath();
      ctx.arc(s.head.x, s.head.y, r, 0, TAU);
      ctx.fillStyle = headFill;
      ctx.fill();
      ctx.strokeStyle = body;
      ctx.stroke();
      line([s.hip, s.kneeR, s.footR], near);
      line([s.neck, s.elbowR, s.handR], near);
      ctx.restore();
      return;
    }

    const rimW = rim ? 1.35 : 0;
    const hw = w * 0.5;

    // 1. Anggota gerak sisi belakang (L)
    drawTapered(ctx, s.neck, s.elbowL, hw * 0.96, hw * 0.74, far, null, 0);
    drawTapered(ctx, s.elbowL, s.handL, hw * 0.78, hw * 0.62, far, null, 0);
    drawTapered(ctx, s.hip, s.kneeL, hw * 1.12, hw * 0.82, far, null, 0);
    drawTapered(ctx, s.kneeL, s.footL, hw * 0.86, hw * 0.64, far, null, 0);
    // Kepalan & ujung kaki sisi belakang
    ctx.fillStyle = far;
    ctx.beginPath(); ctx.arc(s.handL.x, s.handL.y, hw * 0.96, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(s.footL.x, s.footL.y, hw * 0.88, 0, TAU); ctx.fill();

    // 2. Badan (torso V-taper kuat dari pinggul ke bahu) + leher
    drawTapered(ctx, s.hip, s.neck, hw * 1.05, hw * 1.48, body, rim, rimW * 0.85);
    const dx = s.head.x - s.neck.x, dy = s.head.y - s.neck.y;
    const len = Math.hypot(dx, dy) || 1;
    const neckTop = { x: s.head.x - (dx / len) * (r * 0.85), y: s.head.y - (dy / len) * (r * 0.85) };
    drawTapered(ctx, s.neck, neckTop, hw * 0.92, hw * 0.72, body, null, 0);

    // 3. Kepala solid + rim tipis + ikat kepala dinamis
    ctx.beginPath();
    ctx.arc(s.head.x, s.head.y, r + 0.5, 0, TAU);
    if (rim && rimW > 0) {
      ctx.strokeStyle = rim;
      ctx.lineWidth = rimW * 2;
      ctx.stroke();
    }
    ctx.fillStyle = headFill;
    ctx.fill();
    if (!sil && st.headStroke) {
      ctx.strokeStyle = st.headStroke;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // Ikat kepala berkibar (jika aktif dan bukan siluet transparan)
    if (st.headband) {
      const bandColor = sil ? (st.headbandSil || sil) : (st.headbandColor || theme.headband);
      drawHeadband(ctx, s, r + 0.5, bandColor, st.vel, st.time, st.facing);
    }

    // 4. Anggota gerak sisi depan (R) dengan rim pemisah agar selalu tajam saat kombo cepat
    drawTapered(ctx, s.hip, s.kneeR, hw * 1.16, hw * 0.86, near, rim, rimW);
    drawTapered(ctx, s.kneeR, s.footR, hw * 0.9, hw * 0.68, near, rim, rimW);
    drawTapered(ctx, s.neck, s.elbowR, hw * 1.04, hw * 0.8, near, rim, rimW);
    drawTapered(ctx, s.elbowR, s.handR, hw * 0.84, hw * 0.68, near, rim, rimW);

    // Kepalan tinju & ujung kaki tegas (sisi depan)
    ctx.fillStyle = near;
    ctx.beginPath(); ctx.arc(s.handR.x, s.handR.y, hw * 1.08, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(s.footR.x, s.footR.y, hw * 0.96, 0, TAU); ctx.fill();

    // Sorotan energi pada kepalan/kaki yang sedang memukul sangat cepat (hotLimbs)
    if (!sil && st.hotLimbs) {
      for (const k of ['handR', 'handL', 'footR', 'footL']) {
        const heat = st.hotLimbs[k] || 0;
        if (heat < 0.25) continue;
        const pt = s[k];
        ctx.save();
        ctx.globalAlpha = Math.min(0.95, heat);
        ctx.strokeStyle = heat > 0.7 ? theme.accent : theme.spark;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, hw * (1.5 + heat * 1.2), 0, TAU);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, hw * 0.65 * heat, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
  };
})();
