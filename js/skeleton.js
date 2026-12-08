/* Kerangka stickman: tulang, sudut, forward kinematics, dan gambar.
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
      hip, neck, head, elbowL, handL, elbowR, handR, kneeL, footL, kneeR, footR,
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

  SM.drawFigure = function (ctx, s, st = {}) {
    const near = st.near || '#1f2430';
    const far = st.far || '#8a909c';
    const body = st.body || near;
    ctx.save();
    ctx.globalAlpha = st.alpha == null ? 1 : st.alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = st.width || 5;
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
    // leher pendek ke kepala
    const dx = s.head.x - s.neck.x, dy = s.head.y - s.neck.y;
    const len = Math.hypot(dx, dy) || 1;
    const r = BONES.headR;
    line([s.neck, { x: s.head.x - (dx / len) * r, y: s.head.y - (dy / len) * r }], body);
    ctx.beginPath();
    ctx.arc(s.head.x, s.head.y, r, 0, TAU);
    ctx.fillStyle = st.headFill || '#ffffff';
    ctx.fill();
    ctx.strokeStyle = body;
    ctx.stroke();
    line([s.hip, s.kneeR, s.footR], near);
    line([s.neck, s.elbowR, s.handR], near);
    ctx.restore();
  };
})();
