/* Pustaka gerakan + pose tempur anime + penyusun (compile) keyframe dengan dukungan tag `fx` + pengambil sampel.
 * Pose ditulis dalam derajat absolut (lihat konvensi di skeleton.js).
 */
(function () {
  'use strict';
  const SM = window.SM;

  const W = (base, ch) => Object.assign({}, base, ch);
  const mirror = (p) => ({ torso: p.torso, head: p.head, uaL: p.uaR, faL: p.faR, uaR: p.uaL, faR: p.faL, thL: p.thR, shL: p.shR, thR: p.thL, shR: p.shL });
  const rot = (p, d) => { const o = {}; for (const k in p) o[k] = p[k] + d; return o; };
  const K = (abs, t, o = {}) => ({ pose: SM.fromAbs(abs), t, h: o.h || 0, dx: o.dx || 0, fx: o.fx || null });

  // ---------- Pose dasar & pose tempur anime (derajat absolut) ----------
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

  // Pose tempur anime yang lebih agresif & bertenaga
  P.GUARD = { torso: -78, head: -84, uaL: 48, faL: -65, uaR: 78, faR: -58, thL: 118, shL: 108, thR: 58, shR: 88 };
  P.WINDUP_R = { torso: -104, head: -88, uaL: 15, faL: -20, uaR: 162, faR: 128, thL: 115, shL: 110, thR: 54, shR: 96 };
  P.PUNCH_R = { torso: -62, head: -78, uaL: 148, faL: 115, uaR: -4, faR: -2, thL: 128, shL: 122, thR: 42, shR: 92 };
  P.PUNCH_L = { torso: -66, head: -80, uaL: -4, faL: -2, uaR: 138, faR: 92, thL: 124, shL: 118, thR: 48, shR: 92 };
  P.UPPERCUT_PREP = { torso: -54, head: -74, uaL: 120, faL: 60, uaR: 112, faR: 78, thL: 118, shL: 124, thR: 30, shR: 112 };
  P.UPPERCUT = { torso: -102, head: -95, uaL: 135, faL: 95, uaR: -78, faR: -92, thL: 105, shL: 102, thR: 72, shR: 86 };
  P.CHAMBER = { torso: -100, head: -92, uaL: 35, faL: -45, uaR: 125, faR: 68, thL: 102, shL: 96, thR: -8, shR: 122 };
  P.KICK = { torso: -120, head: -102, uaL: 28, faL: -18, uaR: 150, faR: 126, thL: 102, shL: 98, thR: -14, shR: -12 };
  P.FLY_KICK = { torso: -128, head: -108, uaL: 155, faL: 140, uaR: 35, faR: -15, thL: 45, shL: 132, thR: -8, shR: -6 };
  P.SLAM_AIR = { torso: -108, head: -92, uaL: -115, faL: -130, uaR: -105, faR: -125, thL: 55, shL: 130, thR: 30, shR: 125 };
  P.SLAM_HIT = { torso: -24, head: -42, uaL: 145, faL: 125, uaR: 84, faR: 92, thL: 125, shL: 122, thR: 14, shR: 102 };
  P.DASH_LEAN = { torso: -42, head: -68, uaL: 155, faL: 162, uaR: 148, faR: 158, thL: 136, shL: 155, thR: 48, shR: 102 };
  P.CHARGE_POSE = { torso: -72, head: -86, uaL: 126, faL: 32, uaR: 118, faR: 22, thL: 118, shL: 112, thR: 46, shR: 102 };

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
    { id: 'kuda', label: 'Kuda-kuda tempur', abs: P.GUARD },
    { id: 'jongkok', label: 'Jongkok', abs: P.CROUCH },
    { id: 'berdiri', label: 'Berdiri', abs: P.STAND },
    { id: 'dash', label: 'Siap dash anime', abs: P.DASH_LEAN },
    { id: 'pukul', label: 'Pukulan super', abs: P.PUNCH_R },
    { id: 'tendang', label: 'Tendangan terbang', abs: P.FLY_KICK },
    { id: 'hantam', label: 'Hantam lantai', abs: P.SLAM_HIT },
    { id: 'charge', label: 'Kumpul tenaga', abs: P.CHARGE_POSE },
    { id: 'kodok', label: 'Posisi kodok', abs: P.FROG_PREP },
    { id: 'setengah', label: 'Setengah jongkok', abs: P.HALF },
    { id: 'duduk', label: 'Duduk', abs: P.SIT },
    { id: 'plank', label: 'Plank', abs: P.PLANK },
  ];

  // ---------- Gerakan ----------
  // build(o) -> daftar keyframe {pose, t (detik dari key sebelumnya), h (tinggi lompat), dx (maju), fx (opsional)}
  const repeat = (n, fn) => { const out = []; for (let i = 0; i < n; i++) out.push(...fn(i)); return out; };

  const MOTIONS = [
    {
      id: 'superpunch', label: 'Pukulan super (DUAR)', defCount: 1,
      keywords: ['pukulan super', 'pukul keras', 'tinju super', 'serius punch', 'serious punch', 'uppercut', 'smash', 'finisher'],
      build: (o) => [
        K(P.GUARD, 0.2),
        ...repeat(o.count, () => [
          K(P.WINDUP_R, 0.26, { dx: -12, fx: { type: 'charge', power: 0.75, limb: 'handR' } }),
          K(P.WINDUP_R, 0.08),
          K(P.PUNCH_R, 0.065, { dx: 46, fx: { type: 'heavy', power: 1.1, limb: 'handR' } }),
          K(P.PUNCH_R, 0.14),
          K(P.GUARD, 0.28, { dx: -6 }),
        ]),
      ],
    },
    {
      id: 'slam', label: 'Hantam lantai (Slam)', defCount: 1,
      keywords: ['hantam', 'banting', 'gebrak', 'slam', 'meteor', 'ground slam', 'hancurkan lantai'],
      build: (o) => repeat(o.count, () => [
        K(P.HALF, 0.22),
        K(P.SLAM_AIR, 0.24, { h: 125, dx: 45, fx: { type: 'dash', power: 0.85, limb: 'hip' } }),
        K(P.SLAM_AIR, 0.08, { h: 132, dx: 12 }),
        K(P.SLAM_HIT, 0.09, { h: 0, dx: 24, fx: { type: 'slam', power: 1.15, limb: 'ground' } }),
        K(P.SLAM_HIT, 0.22),
        K(P.GUARD, 0.34),
      ]),
    },
    {
      id: 'flykick', label: 'Tendangan terbang', defCount: 1,
      keywords: ['tendangan terbang', 'tendang terbang', 'flying kick', 'rider kick', 'tendangan meteor'],
      build: (o) => repeat(o.count, () => [
        K(P.HALF, 0.2),
        K(P.CHAMBER, 0.16, { h: 68, dx: 32, fx: { type: 'dash', power: 0.85 } }),
        K(P.FLY_KICK, 0.08, { h: 82, dx: 72, fx: { type: 'heavy', power: 1.05, limb: 'footR' } }),
        K(P.FLY_KICK, 0.12, { h: 66, dx: 30 }),
        K(P.LAND, 0.16, { h: 0, dx: 22, fx: { type: 'slam', power: 0.65, limb: 'ground' } }),
        K(P.GUARD, 0.28),
      ]),
    },
    {
      id: 'dash', label: 'Dash / serbu cepat', defCount: 1,
      keywords: ['dash', 'serbu', 'melesat', 'teleport', 'lunge', 'maju cepat'],
      build: (o) => repeat(o.count, () => [
        K(P.HALF, 0.16),
        K(P.DASH_LEAN, 0.09, { h: 12, dx: 115, fx: { type: 'dash', power: 1.0, limb: 'hip' } }),
        K(P.GUARD, 0.18, { h: 0, dx: 24 }),
      ]),
    },
    {
      id: 'charge', label: 'Kumpul tenaga (Aura)', defCount: 1,
      keywords: ['charge', 'kumpul tenaga', 'aura', 'power up', 'powerup', 'teriak', 'ledakan aura'],
      build: (o) => repeat(o.count, () => [
        K(P.CHARGE_POSE, 0.24, { fx: { type: 'charge', power: 0.95, limb: 'hip' } }),
        K(P.CHARGE_POSE, 0.36, { fx: { type: 'charge', power: 1.05, limb: 'hip' } }),
        K(P.CHEER, 0.09, { h: 10, fx: { type: 'burst', power: 1.15, limb: 'hip' } }),
        K(P.GUARD, 0.28, { h: 0 }),
      ]),
    },
    {
      id: 'frog', label: 'Lompat kodok', defCount: 3,
      keywords: ['lompat kodok', 'loncat kodok', 'lompatan kodok', 'frog jump', 'frog jumps', 'kodok', 'katak'],
      build: (o) => repeat(o.count, (i) => [
        K(P.FROG_PREP, i === 0 ? 0.36 : 0.2),
        K(P.FROG_AIR, 0.2, { h: 56, dx: 44, fx: { type: 'dash', power: 0.55 } }),
        K(P.FROG_TUCK, 0.17, { h: 74, dx: 24 }),
        K(P.FROG_PREP, 0.22, { h: 0, dx: 28, fx: { type: 'slam', power: 0.45, limb: 'ground' } }),
      ]),
    },
    {
      id: 'backflip', label: 'Salto belakang', defCount: 1, noDir: true,
      keywords: ['salto belakang', 'salto ke belakang', 'backflip', 'back flip', 'salto', 'flip'],
      build: (o) => repeat(o.count, () => [
        K(P.HALF, 0.28),
        K(P.JUMP_AIR, 0.14, { h: 62, fx: { type: 'dash', power: 0.7 } }),
        K(rot(P.TUCK, -90), 0.14, { h: 108 }),
        K(rot(P.TUCK, -180), 0.14, { h: 126 }),
        K(rot(P.TUCK, -270), 0.14, { h: 92 }),
        K(rot(P.FALL, -360), 0.16, { h: 0, fx: { type: 'slam', power: 0.72, limb: 'ground' } }),
        K(P.LAND, 0.14),
        K(P.GUARD, 0.3),
      ]),
    },
    {
      id: 'frontflip', label: 'Salto depan', defCount: 1, noDir: true,
      keywords: ['salto depan', 'salto ke depan', 'frontflip', 'front flip', 'jungkir balik'],
      build: (o) => repeat(o.count, () => [
        K(P.HALF, 0.28),
        K(P.JUMP_AIR, 0.14, { h: 62, dx: 12, fx: { type: 'dash', power: 0.7 } }),
        K(rot(P.TUCK, 90), 0.14, { h: 108, dx: 14 }),
        K(rot(P.TUCK, 180), 0.14, { h: 126, dx: 14 }),
        K(rot(P.TUCK, 270), 0.14, { h: 92, dx: 14 }),
        K(rot(P.FALL, 360), 0.16, { h: 0, dx: 12, fx: { type: 'slam', power: 0.72, limb: 'ground' } }),
        K(P.LAND, 0.14),
        K(P.GUARD, 0.3),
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
        const d = o.far ? 135 : 0;
        return repeat(o.count, (i) => [
          K(P.HALF, 0.28),
          K(P.JUMP_AIR, 0.24, { h: 96, dx: d / 2, fx: { type: 'dash', power: 0.65 } }),
          K(P.FALL, 0.22, { h: 0, dx: d / 2, fx: { type: 'slam', power: 0.68, limb: 'ground' } }),
          K(P.LAND, 0.14),
          ...(i === o.count - 1 ? [K(P.STAND, 0.3)] : []),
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
        K(P.RUN_A, 0.22, { dx: 18, fx: { type: 'dash', power: 0.7 } }),
        ...repeat(o.count, () => [
          K(P.RUN_FLY, 0.12, { h: 12, dx: 36 }),
          K(mirror(P.RUN_A), 0.12, { dx: 36 }),
          K(mirror(P.RUN_FLY), 0.12, { h: 12, dx: 36 }),
          K(P.RUN_A, 0.12, { dx: 36 }),
        ]),
        K(P.GUARD, 0.32, { dx: 20 }),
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
        ...repeat(o.count, (i) => [
          K(P.CHAMBER, 0.18, { dx: 6 }),
          K(P.KICK, 0.08, {
            dx: 16,
            fx: { type: i === o.count - 1 ? 'heavy' : 'kick', power: i === o.count - 1 ? 0.98 : 0.82, limb: 'footR' },
          }),
          K(P.KICK, 0.07),
          K(P.CHAMBER, 0.14),
        ]),
        K(P.GUARD, 0.24),
      ],
    },
    {
      id: 'punch', label: 'Pukul / tinju', defCount: 2,
      keywords: ['pukul', 'memukul', 'pukulan', 'tinju', 'meninju', 'punch', 'punches', 'jab', 'boxing', 'kombo'],
      build: (o) => [
        K(P.GUARD, 0.2),
        ...repeat(o.count, (i) => {
          const isLast = i === o.count - 1;
          const isLeft = i % 2 === 1;
          return [
            K(isLeft ? P.PUNCH_L : P.PUNCH_R, isLast ? 0.07 : 0.08, {
              dx: isLast ? 20 : 10,
              fx: {
                type: isLast && o.count >= 2 ? 'heavy' : 'punch',
                power: isLast && o.count >= 2 ? 1.0 : 0.78,
                limb: isLeft ? 'handL' : 'handR',
              },
            }),
            K(P.GUARD, 0.14),
          ];
        }),
        K(P.GUARD, 0.22),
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
      build: () => [K(P.STAND, 0.5)],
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
    const keys = [{ pose: SM.clonePose(start), time: 0, x: 0, h: 0, f: 1, fx: null }];
    let time = 0, x = 0, f = 1;
    const spans = [];
    const last = () => keys[keys.length - 1];
    const turnTo = (nf) => {
      if (nf === f) return;
      f = nf;
      time += 0.3;
      keys.push(Object.assign({}, last(), { pose: SM.clonePose(last().pose), time, h: 0, f, fx: null }));
    };
    for (const st of steps) {
      // langkah dari agen AI membawa keyframe sendiri (pose absolut derajat + opsional fx)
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
        keys.push({ pose, time, x, h: (k.h || 0) * o.height, f, fx: k.fx || null });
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
