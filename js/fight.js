/* MESIN PERTARUNGAN: wilayah Claude (motion).
 * - Pustaka jurus (pose absolut, derajat; menghadap kanan; L = sisi belakang, R = sisi depan)
 * - buildScene: koreografi beat-per-beat untuk 1–4 petarung -> keyframe + efek
 *   (penyelaras kontak pukulan, hit-stop, debu mendarat, slow motion)
 * - sampleFighter: interpolasi dengan easing per segmen (smooth / snap / whip / in / inout / linear)
 * Tidak menyentuh DOM, sehingga juga dipakai server.js untuk validasi nama jurus.
 */
(function () {
  'use strict';
  const SM = window.SM;
  const P = SM.POSES;
  const W = (b, c) => Object.assign({}, b, c);
  const swap = (p) => ({ torso: p.torso, head: p.head, uaL: p.uaR, faL: p.faR, uaR: p.uaL, faR: p.faL, thL: p.thR, shL: p.shR, thR: p.thL, shR: p.shL });

  // Kuda-kuda dasar: lengan belakang (L) di depan wajah, lengan depan (R) jaga dagu.
  const GUARD = { torso: -78, head: -80, uaL: 40, faL: -60, uaR: 70, faR: -95, thL: 62, shL: 95, thR: 112, shR: 120 };
  const LEGS = { thL: 62, shL: 95, thR: 112, shR: 120 };

  const LIB = (SM.FIGHT_LIB = {
    // --- sikap ---
    guard: { pose: GUARD, desc: 'fighting stance, fists up' },
    guard_low: { pose: W(GUARD, { torso: -74, thL: 52, shL: 102, thR: 120, shR: 132 }), desc: 'lower bouncing stance (alternate with guard for bounce)' },
    stand: { pose: P.STAND, desc: 'relaxed standing' },
    crouch: { pose: P.CROUCH, desc: 'deep squat' },
    taunt: { pose: W(P.STAND, { torso: -92, head: -95, uaR: 15, faR: -55, uaL: 100, faL: 95 }), desc: 'come-here gesture, near hand forward' },
    victory: { pose: W(P.STAND, { head: -100, uaR: -95, faR: -100, uaL: 100, faL: 70 }), desc: 'fist raised in victory' },
    // --- pukulan ---
    jab: { pose: W(GUARD, { torso: -74, head: -78, uaL: -4, faL: -3 }), desc: 'far/lead arm straight punch (strike limb handL)' },
    cross_wind: { pose: W(GUARD, { torso: -84, uaR: 95, faR: -70, thR: 115, shR: 125 }), desc: 'load rear hand for cross' },
    cross: { pose: W(GUARD, { torso: -66, head: -72, uaL: 62, faL: -92, uaR: -6, faR: -4, thL: 56, shL: 100, thR: 120, shR: 112 }), desc: 'near/rear arm straight punch, body rotated in (strike limb handR)' },
    hook: { pose: W(GUARD, { torso: -70, head: -74, uaR: 2, faR: -62, uaL: 60, faL: -95 }), desc: 'near arm bent hook to the head (strike limb handR)' },
    uppercut_wind: { pose: { torso: -58, head: -68, uaL: 45, faL: -70, uaR: 112, faR: 60, thL: 40, shL: 112, thR: 112, shR: 140 }, desc: 'dip low, near fist down by the hip' },
    uppercut: { pose: { torso: -96, head: -102, uaL: 55, faL: -80, uaR: -58, faR: -98, thL: 74, shL: 86, thR: 106, shR: 112 }, desc: 'rising punch upward (strike limb handR)' },
    elbow: { pose: W(GUARD, { torso: -68, uaR: -8, faR: 172, uaL: 60, faL: -95 }), desc: 'near elbow strike forward (strike limb elbowR)' },
    double_punch: { pose: W(GUARD, { torso: -70, uaL: -2, faL: -2, uaR: 4, faR: 4, thL: 55, shL: 100 }), desc: 'both fists forward' },
    // --- tendangan ---
    knee: { pose: { torso: -84, head: -84, uaL: 30, faL: 80, uaR: 40, faR: 85, thL: 96, shL: 93, thR: -42, shR: 78 }, desc: 'near knee strike up (strike limb kneeR)' },
    kick_chamber: { pose: { torso: -95, head: -90, uaL: 45, faL: -70, uaR: 80, faR: -90, thL: 96, shL: 93, thR: -5, shR: 112 }, desc: 'near knee lifted, ready to kick' },
    front_kick: { pose: { torso: -106, head: -96, uaL: 45, faL: -70, uaR: 95, faR: -60, thL: 98, shL: 94, thR: -10, shR: -8 }, desc: 'straight kick to body (strike limb footR)' },
    side_kick: { pose: { torso: -128, head: -112, uaL: 130, faL: 160, uaR: 60, faR: -40, thL: 102, shL: 95, thR: -12, shR: -12 }, desc: 'powerful side kick, body leaning back (strike limb footR)' },
    high_kick: { pose: { torso: -140, head: -116, uaL: 160, faL: 170, uaR: 60, faR: -40, thL: 104, shL: 97, thR: -55, shR: -50 }, desc: 'roundhouse kick to the head (strike limb footR)' },
    axe_up: { pose: { torso: -110, head: -100, uaL: 150, faL: 160, uaR: 40, faR: -60, thL: 100, shL: 95, thR: -100, shR: -95 }, desc: 'leg raised straight up for axe kick' },
    axe_down: { pose: { torso: -70, head: -74, uaL: 60, faL: -70, uaR: 70, faR: -90, thL: 100, shL: 100, thR: 25, shR: 45 }, desc: 'axe kick slamming down (strike limb footR)' },
    sweep: { pose: { torso: -48, head: -58, uaL: 98, faL: 94, uaR: 60, faR: -40, thL: -24, shL: 112, thR: 8, shR: 6 }, desc: 'low crouch, near leg sweeps along the floor (strike limb footR)' },
    flying_kick: { pose: { torso: -122, head: -108, uaL: 160, faL: 170, uaR: 140, faR: 150, thL: 58, shL: 150, thR: -6, shR: -6 }, desc: 'airborne flying kick, use with h 40-90 (strike limb footR)' },
    spin_kick: { pose: W(swap({ torso: -128, head: -112, uaL: 130, faL: 160, uaR: 60, faR: -40, thL: 102, shL: 95, thR: -12, shR: -12 }), { torso: -132 }), desc: 'spinning back kick with far leg (strike limb footL); precede with a beat using face reversed briefly' },
    // --- bertahan ---
    block_high: { pose: W(GUARD, { torso: -86, head: -84, uaL: -8, faL: -100, uaR: 2, faR: -112 }), desc: 'forearms raised in front of face' },
    block_mid: { pose: W(GUARD, { torso: -80, uaL: 30, faL: -95, uaR: 42, faR: -100 }), desc: 'forearms vertical in front of chest' },
    dodge_back: { pose: { torso: -122, head: -118, uaL: 30, faL: -70, uaR: 55, faR: -85, thL: 68, shL: 78, thR: 100, shR: 132 }, desc: 'lean far back to evade' },
    duck: { pose: { torso: -38, head: -50, uaL: 20, faL: -60, uaR: 45, faR: -80, thL: -12, shL: 118, thR: 40, shR: 158 }, desc: 'duck under a strike' },
    // --- terkena ---
    hit_head: { pose: { torso: -102, head: -142, uaL: 140, faL: 170, uaR: 118, faR: 150, thL: 70, shL: 82, thR: 102, shR: 108 }, desc: 'head snapped back by a hit' },
    hit_body: { pose: { torso: -36, head: -12, uaL: 82, faL: 2, uaR: 72, faR: -8, thL: 82, shL: 112, thR: 110, shR: 122 }, desc: 'doubled over from a body hit' },
    stagger: { pose: { torso: -100, head: -104, uaL: 140, faL: 152, uaR: 40, faR: 30, thL: 80, shL: 76, thR: 115, shR: 120 }, desc: 'off balance, stumbling' },
    launched: { pose: { torso: -152, head: -166, uaL: -40, faL: -20, uaR: -60, faR: -30, thL: 40, shL: 70, thR: 62, shR: 92 }, desc: 'blasted backward through the air (use h > 0 and dx negative)' },
    fall_back: { pose: { torso: -178, head: -182, uaL: -95, faL: -70, uaR: -120, faR: -100, thL: 10, shL: 30, thR: 24, shR: 50 }, desc: 'falling flat on the back (airborne, nearly horizontal)' },
    lying: { pose: { torso: 180, head: 182, uaL: 168, faL: 176, uaR: 150, faR: 162, thL: 2, shL: 4, thR: -30, shR: 32 }, desc: 'knocked down lying on the back' },
    kneel: { pose: { torso: -80, head: -84, uaL: 95, faL: 90, uaR: 40, faR: 80, thL: 8, shL: 95, thR: 95, shR: 178 }, desc: 'one knee on the floor, getting up' },
    // --- bergerak ---
    dash: { pose: { torso: -42, head: -52, uaL: 150, faL: 160, uaR: 140, faR: 150, thL: 38, shL: 122, thR: 132, shR: 162 }, desc: 'fast lunge forward, arms trailing (use dx 40-120)' },
    run_a: { pose: P.RUN_A, desc: 'running stride' },
    run_b: { pose: swap(P.RUN_A), desc: 'running stride, other leg' },
    jump_crouch: { pose: P.HALF, desc: 'crouch to jump, arms back' },
    jump_air: { pose: P.JUMP_AIR, desc: 'rising in the air, arms up' },
    tuck: { pose: P.TUCK, desc: 'tucked ball in the air (rotate it for flips)' },
    fall: { pose: P.FALL, desc: 'descending, legs ready to land' },
    land: { pose: P.LAND, desc: 'landing crouch' },
    walk_a: { pose: P.WALK_A, desc: 'walking step' },
    walk_b: { pose: swap(P.WALK_A), desc: 'walking step, other leg' },
  });

  SM.FIGHT_LIB_TEXT = () => Object.entries(LIB).map(([k, v]) => `${k}: ${v.desc}`).join('\n');

  const D2R = Math.PI / 180;
  const num = (v, d) => (Number.isFinite(+v) ? +v : d);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // spec: {name, angles:{...}, rotate, mirror}  (atau string nama)
  SM.resolvePose = function (spec, prevAbs) {
    if (typeof spec === 'string') spec = { name: spec };
    spec = spec || {};
    let abs = Object.assign({}, spec.name && LIB[spec.name] ? LIB[spec.name].pose : prevAbs || GUARD);
    if (spec.angles && typeof spec.angles === 'object') {
      for (const k of SM.ANGLE_KEYS) if (Number.isFinite(+spec.angles[k])) abs[k] = +spec.angles[k];
    }
    if (spec.mirror) abs = swap(abs);
    const r = num(spec.rotate, 0);
    if (r) for (const k of SM.ANGLE_KEYS) abs[k] += r;
    return abs;
  };

  const HITSTOP = [0, 0.045, 0.075, 0.12];

  function partPoint(s, part) {
    const B = SM.BONES;
    switch (part) {
      case 'head': return { x: s.head.x, y: s.head.y, r: B.headR };
      case 'hip': return { x: s.hip.x, y: s.hip.y, r: 3 };
      case 'legs': return { x: (s.kneeL.x + s.kneeR.x) / 2, y: (s.kneeL.y + s.kneeR.y) / 2, r: 3 };
      default: return { x: s.hip.x + (s.neck.x - s.hip.x) * 0.68, y: s.hip.y + (s.neck.y - s.hip.y) * 0.68, r: 3 }; // chest
    }
  }
  const LIMBS = ['handL', 'handR', 'footL', 'footR', 'elbowL', 'elbowR', 'kneeL', 'kneeR', 'head'];

  /**
   * Koreografi -> scene.
   * ch = { fighters:[{id,x,face,pose}], beats:[{t, ease, slowmo, moves:[{fighter,pose,dx,x,h,face,ease}], fx:[...]}] }
   * startA = pose relatif dari editor untuk petarung pertama (opsional).
   */
  SM.buildScene = function (ch, startA) {
    const fds = (Array.isArray(ch.fighters) && ch.fighters.length ? ch.fighters : [{ id: 'A' }]).slice(0, 4);
    const idx = {};
    const fighters = fds.map((fd, i) => {
      const id = String(fd.id || String.fromCharCode(65 + i));
      idx[id] = i;
      if (fd.name) idx[String(fd.name).toLowerCase()] = i;
      return { id, name: fd.name || id, style: i, keys: [] };
    });
    // keadaan awal
    let cur = fds.map((fd, i) => {
      const rel = i === 0 && startA ? SM.clonePose(startA) : SM.fromAbs(SM.resolvePose(fd.pose || 'guard'));
      const face = fd.face === -1 || fd.face === 1 ? fd.face : i % 2 ? -1 : 1;
      return { rel, abs: SM.toAbs(rel), x: num(fd.x, i * 120), h: 0, f: face };
    });

    const init = cur; // keadaan awal (sebelum beat pertama)

    // 1) beat -> keadaan per petarung
    const beats = [];
    for (const bt of (ch.beats || []).slice(0, 240)) {
      const next = cur.map((c) => Object.assign({}, c));
      const ease = typeof bt.ease === 'string' ? bt.ease : 'smooth';
      const eases = next.map(() => ease);
      for (const mv of Array.isArray(bt.moves) ? bt.moves : []) {
        const i = idx[mv.fighter] != null ? idx[mv.fighter] : idx[String(mv.fighter || '').toLowerCase()];
        if (i == null) continue;
        const c = next[i];
        if (mv.face === 1 || mv.face === -1) c.f = mv.face;
        if (mv.pose) {
          c.abs = SM.resolvePose(mv.pose, cur[i].abs);
          const rel = SM.fromAbs(c.abs);
          rel.torso = cur[i].rel.torso + SM.norm(rel.torso - cur[i].rel.torso);
          c.rel = rel;
        }
        if (Number.isFinite(+mv.x)) c.x = +mv.x;
        else c.x += clamp(num(mv.dx, 0), -400, 400) * c.f;
        c.h = clamp(num(mv.h, 0), 0, 600);
        if (typeof mv.ease === 'string') eases[i] = mv.ease;
      }
      beats.push({
        t: clamp(num(bt.t, 0.2), 0.02, 4) / clamp(num(bt.slowmo, 1), 0.1, 1),
        eases, st: next,
        fx: (Array.isArray(bt.fx) ? bt.fx : []).slice(0, 6),
        label: bt.label || '',
      });
      cur = next;
    }

    // 2) penyelaras kontak: geser penyerang agar tangan/kakinya benar-benar mengenai sasaran
    const place = (c) => SM.solve(c.rel, c.x, -SM.lowest(c.rel) - c.h, c.f);
    const hitsAt = beats.map(() => []);
    beats.forEach((b, j) => {
      for (const fx of b.fx) {
        if (fx.type !== 'hit') continue;
        const a = idx[fx.by] != null ? idx[fx.by] : 0;
        const t = idx[fx.on] != null ? idx[fx.on] : (a === 0 ? 1 : 0);
        if (t >= fighters.length || a === t) { hitsAt[j].push({ fx, a, pos: null }); continue; }
        const limb = LIMBS.includes(fx.limb) ? fx.limb : 'handR';
        const sa = place(b.st[a]), sb = place(b.st[t]);
        const P0 = sa[limb];
        let part = fx.part;
        if (!['head', 'chest', 'hip', 'legs'].includes(part)) {
          part = ['head', 'chest', 'hip', 'legs'].reduce((best, p) =>
            Math.abs(partPoint(sb, p).y - P0.y) < Math.abs(partPoint(sb, best).y - P0.y) ? p : best, 'head');
        }
        const Q = partPoint(sb, part);
        const toward = Math.sign(P0.x - Q.x) || -b.st[a].f;
        const surfaceX = Q.x + toward * Q.r;
        const shift = surfaceX - P0.x;
        if (Math.abs(shift) <= 120) for (let k = j; k < beats.length; k++) beats[k].st[a].x += shift;
        hitsAt[j].push({ fx, a, t, pos: { x: surfaceX, y: (P0.y + Q.y) / 2 } });
      }
    });

    // 3) waktu, hit-stop, efek
    const fx = [];
    let time = 0;
    const pushKeys = (states, eases, tm) => states.forEach((c, i) => fighters[i].keys.push({
      time: tm, pose: c.rel, x: c.x, h: c.h, f: c.f, ease: eases ? eases[i] : 'linear',
    }));
    pushKeys(init, null, 0);

    beats.forEach((b, j) => {
      time += b.t;
      pushKeys(b.st, b.eases, time);
      let stop = 0;
      for (const fxi of b.fx) {
        const power = clamp(Math.round(num(fxi.power, 2)), 1, 3);
        if (fxi.type === 'shake') fx.push({ type: 'shake', time, power });
        else if (fxi.type === 'flash') fx.push({ type: 'flash', time, power });
        else if (['dash', 'charge', 'burst', 'slam'].includes(fxi.type)) {
          const i = idx[fxi.by] != null ? idx[fxi.by] : idx[fxi.on] != null ? idx[fxi.on] : 0;
          fx.push({ type: fxi.type, time, fighter: i, power });
        } else if (fxi.type === 'dust') {
          const i = idx[fxi.on] != null ? idx[fxi.on] : idx[fxi.by] != null ? idx[fxi.by] : 0;
          fx.push({ type: 'dust', time, x: b.st[i].x, power });
        }
      }
      for (const h of hitsAt[j]) {
        const power = clamp(Math.round(num(h.fx.power, 2)), 1, 3);
        if (h.pos) fx.push({ type: 'hit', time, x: h.pos.x, y: h.pos.y, power, by: h.a, on: h.t, limb: h.fx.limb || 'handR', seed: j * 7 + 3 });
        fx.push({ type: 'shake', time, power });
        if (power >= 3) fx.push({ type: 'flash', time, power });
        stop = Math.max(stop, HITSTOP[power]);
      }
      if (stop > 0) {
        time += stop;
        pushKeys(b.st, b.st.map(() => 'linear'), time);
      }
    });

    // debu otomatis saat mendarat
    fighters.forEach((F) => {
      for (let i = 1; i < F.keys.length; i++) {
        if (F.keys[i - 1].h > 12 && F.keys[i].h === 0) fx.push({ type: 'dust', time: F.keys[i].time, x: F.keys[i].x, power: F.keys[i - 1].h > 60 ? 2 : 1 });
      }
    });
    fx.sort((a, b) => a.time - b.time);
    return { fighters, fx, duration: time, beats: beats.length };
  };

  // Animasi agen lokal (1 petarung) -> scene.
  SM.sceneFromAnim = function (anim) {
    const keys = anim.keys.map((k) => ({ time: k.time, pose: k.pose, x: k.x, h: k.h, f: k.f, ease: 'inout', air: true }));
    const fx = [];
    for (let i = 1; i < keys.length; i++) {
      if (keys[i - 1].h > 12 && keys[i].h === 0) fx.push({ type: 'dust', time: keys[i].time, x: keys[i].x, power: keys[i - 1].h > 60 ? 2 : 1 });
    }
    return { fighters: [{ id: 'A', name: 'A', style: 0, keys }], fx, duration: anim.duration, beats: keys.length - 1 };
  };

  // ---------- interpolasi ----------
  const EASE = {
    linear: (k) => k,
    inout: (k) => 0.5 - 0.5 * Math.cos(Math.PI * k),
    in: (k) => k * k * k,
    snap: (k) => 1 - Math.pow(1 - k, 4),
    whip: (k) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); },
    hold: (k) => (k < 1 ? 0 : 1),
  };
  SM.EASES = Object.keys(EASE).concat('smooth');

  function seg(keys, i, k, get, ease) {
    const A = keys[i - 1], B = keys[i];
    const a = get(A), b = get(B);
    if (ease !== 'smooth') return a + (b - a) * (EASE[ease] || EASE.inout)(k);
    // Hermite (Catmull-Rom tidak seragam) agar gerak mengalir tanpa berhenti di tiap key
    const span = B.time - A.time;
    const P0 = keys[i - 2], P3 = keys[i + 1];
    let ma = P0 && B.time > P0.time ? (b - get(P0)) / (B.time - P0.time) : 0;
    let mb = P3 && P3.time > A.time ? (get(P3) - a) / (P3.time - A.time) : 0;
    const d = b - a;
    if (d === 0 || ma * d < 0) ma = 0;           // cegah lonjakan berlawanan arah
    if (d === 0 || mb * d < 0) mb = 0;
    const k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * a + (k3 - 2 * k2 + k) * span * ma + (-2 * k3 + 3 * k2) * b + (k3 - k2) * span * mb;
  }

  SM.sampleFighter = function (F, t) {
    const ks = F.keys;
    const at = (k) => ({ pose: k.pose, x: k.x, h: k.h, f: k.f });
    if (ks.length === 1 || t <= ks[0].time) return at(ks[0]);
    if (t >= ks[ks.length - 1].time) return at(ks[ks.length - 1]);
    let i = 1;
    while (i < ks.length - 1 && ks[i].time < t) i++;
    const A = ks[i - 1], B = ks[i];
    const span = B.time - A.time;
    const k = span > 0 ? clamp((t - A.time) / span, 0, 1) : 1;
    const ease = B.ease || 'inout';
    const pose = {};
    for (const key of SM.ANGLE_KEYS) pose[key] = seg(ks, i, k, (q) => q.pose[key], ease);
    const airborne = A.h > 0 || B.h > 0;
    const x = airborne ? A.x + (B.x - A.x) * k : seg(ks, i, k, (q) => q.x, ease === 'smooth' ? 'smooth' : ease);
    let h = A.h;
    if (B.h > A.h) h = A.h + (B.h - A.h) * (1 - (1 - k) * (1 - k));
    else if (B.h < A.h) h = A.h + (B.h - A.h) * k * k;
    const f = A.f + (B.f - A.f) * EASE.inout(k);
    return { pose, x, h, f };
  };

  SM.placeFighter = (fr) => SM.solve(fr.pose, fr.x, -SM.lowest(fr.pose) - fr.h, fr.f);
  SM._D2R = D2R;
})();
