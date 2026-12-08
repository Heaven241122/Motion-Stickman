/* Pustaka gerakan + penyusun (compile) keyframe + pengambil sampel animasi.
 * Pose ditulis dalam derajat absolut (lihat konvensi di skeleton.js).
 */
(function () {
  'use strict';
  const SM = window.SM;

  const W = (base, ch) => Object.assign({}, base, ch);
  const mirror = (p) => ({ torso: p.torso, head: p.head, uaL: p.uaR, faL: p.faR, uaR: p.uaL, faR: p.faL, thL: p.thR, shL: p.shR, thR: p.thL, shR: p.shL });
  const rot = (p, d) => { const o = {}; for (const k in p) o[k] = p[k] + d; return o; };
  const K = (abs, t, o = {}) => ({ pose: SM.fromAbs(abs), t, h: o.h || 0, dx: o.dx || 0 });

  // ---------- Pose dasar (derajat absolut) ----------
  const P = {};
  P.STAND = { torso: -90, head: -90, uaL: 96, faL: 92, uaR: 84, faR: 78, thL: 94, shL: 92, thR: 86, shR: 88 };
  P.CROUCH = { torso: -68, head: -75, uaL: 72, faL: 62, uaR: 66, faR: 52, thL: -10, shL: 112, thR: -18, shR: 108 };
  P.HALF = { torso: -62, head: -70, uaL: 150, faL: 160, uaR: 145, faR: 155, thL: 32, shL: 122, thR: 26, shR: 118 };
  P.JUMP_AIR = { torso: -86, head: -86, uaL: -62, faL: -70, uaR: -48, faR: -55, thL: 96, shL: 100, thR: 88, shR: 95 };
  P.FALL = { torso: -82, head: -84, uaL: -15, faL: -5, uaR: -5, faR: 5, thL: 82, shL: 102, thR: 72, shR: 96 };
  P.LAND = { torso: -64, head: -74, uaL: 25, faL: 10, uaR: 18, faR: 5, thL: 30, shL: 120, thR: 24, shR: 116 };
  P.FROG_PREP = { torso: -35, head: -45, uaL: 78, faL: 96, uaR: 72, faR: 94, thL: -8, shL: 112, thR: -14, shR: 110 };
  P.FROG_AIR = { torso: -40, head: -35, uaL: -45, faL: -50, uaR: -38, faR: -42, thL: 128, shL: 132, thR: 122, shR: 128 };
  P.FROG_TUCK = { torso: -50, head: -45, uaL: 40, faL: 70, uaR: 32, faR: 62, thL: 15, shL: 100, thR: 8, shR: 95 };
  P.TUCK = { torso: -90, head: -75, uaL: -10, faL: 40, uaR: -15, faR: 35, thL: -60, shL: 95, thR: -55, shR: 100 };
  P.WALK_A = { torso: -87, head: -88, uaL: 65, faL: 45, uaR: 118, faR: 108, thL: 112, shL: 118, thR: 68, shR: 78 };
  P.WALK_PASS = { torso: -88, head: -88, uaL: 88, faL: 75, uaR: 92, faR: 85, thL: 75, shL: 125, thR: 92, shR: 92 };
  P.RUN_A = { torso: -72, head: -80, uaL: 45, faL: -30, uaR: 140, faR: 70, thL: 125, shL: 170, thR: 60, shR: 95 };
  P.RUN_FLY = { torso: -72, head: -80, uaL: 95, faL: 20, uaR: 95, faR: 20, thL: 75, shL: 165, thR: 100, shR: 110 };
  P.WAVE1 = W(P.STAND, { head: -85, uaR: -40, faR: -115 });
  P.WAVE2 = W(P.STAND, { head: -85, uaR: -40, faR: -65 });
  P.CHAMBER = { torso: -95, head: -92, uaL: 30, faL: -40, uaR: 120, faR: 70, thL: 95, shL: 93, thR: 5, shR: 120 };
  P.KICK = { torso: -110, head: -100, uaL: 20, faL: -20, uaR: 140, faR: 120, thL: 97, shL: 95, thR: -8, shR: -8 };
  P.GUARD = { torso: -84, head: -86, uaL: 55, faL: -75, uaR: 70, faR: -65, thL: 108, shL: 100, thR: 72, shR: 82 };
  P.PUNCH_R = W(P.GUARD, { torso: -80, uaL: 65, faL: -80, uaR: -5, faR: -5 });
  P.PUNCH_L = W(P.GUARD, { torso: -86, uaL: -3, faL: -3 });
  P.DANCE1 = { torso: -78, head: -70, uaL: -110, faL: -150, uaR: 40, faR: -30, thL: 100, shL: 110, thR: 65, shR: 105 };
  P.DANCE2 = W(mirror(P.DANCE1), { torso: -102, head: -110 });
  P.SIT = { torso: -100, head: -90, uaL: 120, faL: 100, uaR: 115, faR: 95, thL: -2, shL: 5, thR: 2, shR: 8 };
  P.BOW = { torso: -30, head: -5, uaL: 95, faL: 92, uaR: 88, faR: 88, thL: 95, shL: 92, thR: 88, shR: 90 };
  P.PLANK = { torso: -26, head: -15, uaL: 90, faL: 90, uaR: 88, faR: 88, thL: 154, shL: 154, thR: 155, shR: 155 };
  P.PUSH_DOWN = { torso: -14, head: -5, uaL: 150, faL: 45, uaR: 148, faR: 42, thL: 166, shL: 166, thR: 167, shR: 167 };
  P.CHEER = W(P.STAND, { head: -95, uaL: -128, faL: -120, uaR: -52, faR: -62 });
  P.JJ_OPEN = { torso: -90, head: -90, uaL: -130, faL: -140, uaR: -50, faR: -40, thL: 110, shL: 110, thR: 70, shR: 70 };
  SM.POSES = P;

  SM.PRESETS = [
    { id: 'jongkok', label: 'Jongkok', abs: P.CROUCH },
    { id: 'berdiri', label: 'Berdiri', abs: P.STAND },
    { id: 'setengah', label: 'Setengah jongkok', abs: P.HALF },
    { id: 'kodok', label: 'Posisi kodok', abs: P.FROG_PREP },
    { id: 'duduk', label: 'Duduk', abs: P.SIT },
    { id: 'kuda', label: 'Kuda-kuda tinju', abs: P.GUARD },
    { id: 'hore', label: 'Tangan ke atas', abs: P.CHEER },
    { id: 'plank', label: 'Plank', abs: P.PLANK },
  ];

  // ---------- Gerakan ----------
  // build(o) -> daftar keyframe {pose, t (detik dari key sebelumnya), h (tinggi lompat), dx (maju)}
  const repeat = (n, fn) => { const out = []; for (let i = 0; i < n; i++) out.push(...fn(i)); return out; };

  const MOTIONS = [
    {
      id: 'frog', label: 'Lompat kodok', defCount: 3,
      keywords: ['lompat kodok', 'loncat kodok', 'lompatan kodok', 'frog jump', 'frog jumps', 'kodok', 'katak'],
      build: (o) => repeat(o.count, (i) => [
        K(P.FROG_PREP, i === 0 ? 0.4 : 0.22),
        K(P.FROG_AIR, 0.22, { h: 52, dx: 40 }),
        K(P.FROG_TUCK, 0.18, { h: 70, dx: 22 }),
        K(P.FROG_PREP, 0.24, { h: 0, dx: 28 }),
      ]),
    },
    {
      id: 'backflip', label: 'Salto belakang', defCount: 1, noDir: true,
      keywords: ['salto belakang', 'salto ke belakang', 'backflip', 'back flip', 'salto', 'flip'],
      build: (o) => repeat(o.count, () => [
        K(P.HALF, 0.35),
        K(P.JUMP_AIR, 0.16, { h: 55 }),
        K(rot(P.TUCK, -90), 0.16, { h: 100 }),
        K(rot(P.TUCK, -180), 0.16, { h: 120 }),
        K(rot(P.TUCK, -270), 0.16, { h: 90 }),
        K(rot(P.FALL, -360), 0.18, { h: 0 }),
        K(P.LAND, 0.16),
        K(P.STAND, 0.35),
      ]),
    },
    {
      id: 'frontflip', label: 'Salto depan', defCount: 1, noDir: true,
      keywords: ['salto depan', 'salto ke depan', 'frontflip', 'front flip', 'jungkir balik'],
      build: (o) => repeat(o.count, () => [
        K(P.HALF, 0.35),
        K(P.JUMP_AIR, 0.16, { h: 55, dx: 10 }),
        K(rot(P.TUCK, 90), 0.16, { h: 100, dx: 12 }),
        K(rot(P.TUCK, 180), 0.16, { h: 120, dx: 12 }),
        K(rot(P.TUCK, 270), 0.16, { h: 90, dx: 12 }),
        K(rot(P.FALL, 360), 0.18, { h: 0, dx: 10 }),
        K(P.LAND, 0.16),
        K(P.STAND, 0.35),
      ]),
    },
    {
      id: 'jumpingjack', label: 'Loncat bintang', defCount: 3,
      keywords: ['jumping jack', 'jumping jacks', 'loncat bintang', 'lompat bintang'],
      build: (o) => repeat(o.count, () => [
        K(P.JJ_OPEN, 0.18, { h: 16 }),
        K(P.JJ_OPEN, 0.1),
        K(P.STAND, 0.18, { h: 16 }),
        K(P.STAND, 0.1),
      ]),
    },
    {
      id: 'jump', label: 'Lompat', defCount: 1,
      keywords: ['lompat', 'loncat', 'melompat', 'meloncat', 'jump', 'jumps', 'hop'],
      build: (o) => {
        const d = o.far ? 130 : 0;
        return repeat(o.count, (i) => [
          K(P.HALF, 0.35),
          K(P.JUMP_AIR, 0.28, { h: 90, dx: d / 2 }),
          K(P.FALL, 0.26, { h: 0, dx: d / 2 }),
          K(P.LAND, 0.14),
          ...(i === o.count - 1 ? [K(P.STAND, 0.35)] : []),
        ]);
      },
    },
    {
      id: 'walk', label: 'Jalan', defCount: 2,
      keywords: ['jalan', 'berjalan', 'walk', 'walking', 'melangkah', 'langkah'],
      build: (o) => [
        K(P.WALK_A, 0.3, { dx: 10 }),
        ...repeat(o.count, () => [
          K(P.WALK_PASS, 0.2, { dx: 26 }),
          K(mirror(P.WALK_A), 0.2, { dx: 26 }),
          K(mirror(P.WALK_PASS), 0.2, { dx: 26 }),
          K(P.WALK_A, 0.2, { dx: 26 }),
        ]),
        K(P.STAND, 0.3, { dx: 10 }),
      ],
    },
    {
      id: 'run', label: 'Lari', defCount: 3,
      keywords: ['lari', 'berlari', 'run', 'running', 'sprint'],
      build: (o) => [
        K(P.RUN_A, 0.25, { dx: 15 }),
        ...repeat(o.count, () => [
          K(P.RUN_FLY, 0.13, { h: 10, dx: 32 }),
          K(mirror(P.RUN_A), 0.13, { dx: 32 }),
          K(mirror(P.RUN_FLY), 0.13, { h: 10, dx: 32 }),
          K(P.RUN_A, 0.13, { dx: 32 }),
        ]),
        K(P.STAND, 0.4, { dx: 20 }),
      ],
    },
    {
      id: 'wave', label: 'Melambai', defCount: 2,
      keywords: ['melambai', 'lambai', 'lambaikan tangan', 'dadah', 'wave', 'waving', 'menyapa', 'sapa', 'say hi'],
      build: (o) => [
        K(P.WAVE1, 0.35),
        ...repeat(o.count * 2, (i) => [K(i % 2 ? P.WAVE1 : P.WAVE2, 0.22)]),
        K(P.STAND, 0.35),
      ],
    },
    {
      id: 'kick', label: 'Tendang', defCount: 1,
      keywords: ['tendang', 'menendang', 'tendangan', 'kick', 'kicks'],
      build: (o) => [
        ...repeat(o.count, () => [K(P.CHAMBER, 0.22), K(P.KICK, 0.12), K(P.CHAMBER, 0.16)]),
        K(P.STAND, 0.3),
      ],
    },
    {
      id: 'punch', label: 'Pukul / tinju', defCount: 2,
      keywords: ['pukul', 'memukul', 'pukulan', 'tinju', 'meninju', 'punch', 'punches', 'jab', 'boxing'],
      build: (o) => [
        K(P.GUARD, 0.3),
        ...repeat(o.count, (i) => [K(i % 2 ? P.PUNCH_L : P.PUNCH_R, 0.1), K(P.GUARD, 0.18)]),
        K(P.STAND, 0.35),
      ],
    },
    {
      id: 'dance', label: 'Joget', defCount: 3,
      keywords: ['joget', 'berjoget', 'menari', 'tari', 'tarian', 'dance', 'dancing', 'goyang'],
      build: (o) => [
        ...repeat(o.count * 2, (i) => [K(i % 2 ? P.DANCE2 : P.DANCE1, 0.32)]),
        K(P.STAND, 0.35),
      ],
    },
    {
      id: 'pushup', label: 'Push up', defCount: 3,
      keywords: ['push up', 'pushup', 'push-up', 'push ups', 'pushups'],
      build: (o) => [
        K(P.CROUCH, 0.4),
        K(P.FROG_PREP, 0.3),
        K(P.PLANK, 0.5),
        ...repeat(o.count, () => [K(P.PUSH_DOWN, 0.45), K(P.PLANK, 0.45)]),
      ],
    },
    {
      id: 'squat', label: 'Jongkok', defCount: 1,
      keywords: ['jongkok', 'berjongkok', 'squat', 'squats'],
      build: (o) => o.count > 1
        ? repeat(o.count, () => [K(P.CROUCH, 0.45), K(P.STAND, 0.45)])
        : [K(P.CROUCH, 0.5)],
    },
    {
      id: 'stand', label: 'Berdiri', defCount: 1,
      keywords: ['berdiri', 'bangun', 'bangkit', 'tegak', 'stand', 'stand up'],
      build: () => [K(P.STAND, 0.6)],
    },
    {
      id: 'sit', label: 'Duduk', defCount: 1,
      keywords: ['duduk', 'sit', 'sit down'],
      build: () => [K(P.CROUCH, 0.45), K(P.SIT, 0.5)],
    },
    {
      id: 'bow', label: 'Membungkuk', defCount: 1,
      keywords: ['membungkuk', 'bungkuk', 'hormat', 'menunduk', 'bow'],
      build: (o) => repeat(o.count, () => [K(P.STAND, 0.3), K(P.BOW, 0.5), K(P.BOW, 0.4), K(P.STAND, 0.5)]),
    },
    {
      id: 'cheer', label: 'Angkat tangan (hore)', defCount: 2,
      keywords: ['angkat tangan', 'angkat kedua tangan', 'tangan ke atas', 'hore', 'horee', 'yey', 'cheer', 'selebrasi', 'celebrate'],
      build: (o) => [
        K(P.CHEER, 0.35),
        ...repeat(o.count, () => [K(P.CHEER, 0.2, { h: 24 }), K(P.CHEER, 0.2)]),
      ],
    },
    {
      id: 'turn', label: 'Balik badan', defCount: 1, turn: true,
      keywords: ['balik badan', 'berbalik', 'putar balik', 'turn around'],
      build: () => [],
    },
    {
      id: 'wait', label: 'Diam sejenak', defCount: 1,
      keywords: ['tunggu', 'diam', 'jeda', 'istirahat', 'wait', 'pause'],
      build: (o) => [{ hold: true, t: o.seconds || 1 }],
    },
  ];
  SM.MOTIONS = MOTIONS;
  SM.MOTION_BY_ID = Object.fromEntries(MOTIONS.map((m) => [m.id, m]));

  // ---------- Penyusun animasi ----------
  // start: pose relatif awal (dari gambar). steps: [{motion, opts}] dari agen.
  SM.compile = function (start, steps) {
    const keys = [{ pose: SM.clonePose(start), time: 0, x: 0, h: 0, f: 1 }];
    let time = 0, x = 0, f = 1;
    const spans = [];
    const last = () => keys[keys.length - 1];
    const turnTo = (nf) => {
      if (nf === f) return;
      f = nf;
      time += 0.35;
      keys.push(Object.assign({}, last(), { pose: SM.clonePose(last().pose), time, h: 0, f }));
    };
    for (const st of steps) {
      // langkah dari agen AI membawa keyframe sendiri (pose absolut derajat)
      const m = st.keys ? { build: () => st.keys.map((k) => K(k.pose, k.t, k)) } : SM.MOTION_BY_ID[st.motion];
      const o = st.opts;
      const t0 = time;
      if (m.turn) turnTo(-f);
      else if (o.facing) turnTo(o.facing);
      for (const k of m.build(o)) {
        const prev = last();
        let pose;
        if (k.hold) {
          pose = SM.clonePose(prev.pose);
        } else {
          pose = SM.clonePose(k.pose);
          // ambil jalur putaran badan terpendek dari key sebelumnya
          pose.torso = prev.pose.torso + SM.norm(pose.torso - prev.pose.torso);
        }
        time += k.hold ? k.t : k.t / o.speed;
        x += (k.dx || 0) * o.dist * (m.noDir ? 1 : o.dir) * f;
        keys.push({ pose, time, x, h: (k.h || 0) * o.height, f });
      }
      spans.push({ start: t0, end: time });
    }
    let minX = 0, maxX = 0;
    for (const k of keys) { minX = Math.min(minX, k.x); maxX = Math.max(maxX, k.x); }
    return { keys, duration: time, spans, minX, maxX };
  };

  const easeInOut = (k) => 0.5 - 0.5 * Math.cos(Math.PI * k);
  const easeOut = (k) => 1 - (1 - k) * (1 - k);
  const easeIn = (k) => k * k;

  SM.sample = function (anim, t) {
    const ks = anim.keys;
    const at = (k) => ({ pose: k.pose, x: k.x, h: k.h, f: k.f });
    if (ks.length === 1 || t <= 0) return at(ks[0]);
    if (t >= anim.duration) return at(ks[ks.length - 1]);
    let i = 1;
    while (i < ks.length - 1 && ks[i].time < t) i++;
    const a = ks[i - 1], b = ks[i];
    const span = b.time - a.time;
    const k = span > 0 ? Math.min(1, Math.max(0, (t - a.time) / span)) : 1;
    const e = easeInOut(k);
    const airborne = a.h > 0 || b.h > 0;
    let h = a.h;
    if (b.h > a.h) h = a.h + (b.h - a.h) * easeOut(k);
    else if (b.h < a.h) h = a.h + (b.h - a.h) * easeIn(k);
    return {
      pose: SM.lerpPose(a.pose, b.pose, e),
      x: a.x + (b.x - a.x) * (airborne ? k : e),
      h,
      f: a.f + (b.f - a.f) * e,
    };
  };

  // Posisi dunia: kaki/tangan terendah menapak lantai (y=0), ditambah tinggi lompatan.
  SM.place = function (fr) {
    return SM.solve(fr.pose, fr.x, -SM.lowest(fr.pose) - fr.h, fr.f);
  };
})();
