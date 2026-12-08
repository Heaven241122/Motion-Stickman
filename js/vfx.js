/* Mesin VFX Pertarungan Anime ("DUAR-DUAR!") — deterministik untuk putar langsung, slow-mo, scrub, & rekam video.
 * Menggunakan palet warna dasar: Hitam (#111318), Putih (#ffffff), Merah (#e63946), Biru (#2563eb), Kuning (#facc15).
 *
 * Bekerja otomatis dari kinematika animasi (kecepatan tinju/kaki, pendaratan keras, dash)
 * SEKALIGUS mendukung tag `fx` eksplisit dari Claude atau agen lokal:
 *   keyframe.fx = { type: 'punch'|'kick'|'heavy'|'slam'|'dash'|'charge'|'burst', power: 0..1.2, limb: 'handR'|... }
 */
(function () {
  'use strict';
  const SM = (window.SM = window.SM || {});
  const TAU = Math.PI * 2;

  // Warna dasar murni
  const C = {
    BLACK: '#111318',
    WHITE: '#ffffff',
    RED: '#e63946',
    BLUE: '#2563eb',
    YELLOW: '#facc15',
  };

  // PRNG deterministik ringan (Mulberry32) agar percikan & retakan konsisten di scrub/slow-mo.
  function rng(seed) {
    let a = (seed | 0) + 0x6d2b79f5;
    return function () {
      a = Math.imul(a ^ (a >>> 15), a | 1);
      a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
      return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  // Hitung kecepatan semua ujung tubuh & pinggul pada waktu t.
  SM.sampleVelocity = function (anim, t) {
    if (!anim || anim.duration <= 0) {
      return { hip: { x: 0, y: 0 }, handR: 0, handL: 0, footR: 0, footL: 0, vec: {} };
    }
    const dt = 0.022;
    const t0 = Math.max(0, t - dt);
    const t1 = Math.min(anim.duration, t + dt * 0.25);
    const span = t1 - t0;
    if (span < 1e-4) {
      return { hip: { x: 0, y: 0 }, handR: 0, handL: 0, footR: 0, footL: 0, vec: {} };
    }
    const s0 = SM.place(SM.sample(anim, t0));
    const s1 = SM.place(SM.sample(anim, t1));
    const vec = {};
    const out = { hip: { x: (s1.hip.x - s0.hip.x) / span, y: (s1.hip.y - s0.hip.y) / span }, vec };
    for (const k of ['handR', 'handL', 'footR', 'footL']) {
      const vx = (s1[k].x - s0[k].x) / span;
      const vy = (s1[k].y - s0[k].y) / span;
      vec[k] = { x: vx, y: vy };
      out[k] = Math.hypot(vx, vy);
    }
    return out;
  };

  function resolveLimbPoint(s, type, limb) {
    if (limb === 'ground' || type === 'slam') return { x: s.hip.x, y: 0 };
    if (limb && s[limb]) return { x: s[limb].x, y: s[limb].y };
    if (type === 'kick') return { x: s.footR.x, y: s.footR.y };
    if (type === 'punch' || type === 'heavy') return { x: s.handR.x, y: s.handR.y };
    if (type === 'dash') return { x: s.hip.x, y: -12 };
    return { x: s.hip.x, y: s.hip.y - 20 };
  }

  // Analisis seluruh animasi sekali saat dimuat -> daftar event VFX + hitstop.
  SM.analyzeCombat = function (anim) {
    const events = [];
    if (!anim || !anim.keys || anim.duration <= 0) return { events, hitstops: [] };

    const addEvent = (ev) => {
      ev.seed = Math.floor(ev.t * 10000) ^ (events.length * 2654435761);
      ev.power = clamp(ev.power == null ? 0.8 : ev.power, 0.25, 1.25);
      events.push(ev);
    };

    // 1. Ambil event eksplisit dari keyframe (tag `fx` dari Claude atau agen lokal)
    for (const k of anim.keys) {
      if (!k.fx || !k.fx.type) continue;
      const t = k.time;
      const fr = SM.sample(anim, t);
      const s = SM.place(fr);
      const vel = SM.sampleVelocity(anim, Math.max(0, t - 0.01));
      const type = String(k.fx.type).toLowerCase();
      const limb = k.fx.limb || (type === 'kick' ? 'footR' : type === 'slam' ? 'ground' : type === 'punch' || type === 'heavy' ? 'handR' : 'hip');
      const pt = resolveLimbPoint(s, type, limb);
      const lv = vel.vec[limb] || vel.hip;
      const vx = Math.abs(lv.x) + Math.abs(lv.y) > 20 ? lv.x : (fr.f >= 0 ? 400 : -400);
      const vy = Math.abs(lv.x) + Math.abs(lv.y) > 20 ? lv.y : (type === 'slam' ? 500 : -40);
      const power = k.fx.power != null ? +k.fx.power : (type === 'heavy' || type === 'slam' || type === 'burst' ? 1.05 : 0.78);
      const hitstop = (type === 'heavy' || type === 'burst' || (type === 'slam' && power >= 0.72)) ? 0.075 * clamp(power, 0.7, 1.2)
        : (type === 'punch' || type === 'kick') ? 0.042 * clamp(power, 0.6, 1.1) : 0;
      addEvent({ t, type, power, x: pt.x, y: pt.y, vx, vy, limb, explicit: true, hitstop });
    }

    const hasNearby = (t, type, limb, win = 0.16) => events.some((e) =>
      Math.abs(e.t - t) < win && (e.type === type || (limb && e.limb === limb) || (type === 'slam' && e.type === 'slam'))
    );

    // 2. Deteksi kinematika otomatis (bila Claude / lokal tidak memasang tag `fx`)
    const step = 1 / 60;
    const N = Math.max(2, Math.ceil(anim.duration / step));
    const samples = [];
    for (let i = 0; i <= N; i++) {
      const t = Math.min(anim.duration, i * step);
      const fr = SM.sample(anim, t);
      const s = SM.place(fr);
      samples.push({ t, fr, s });
    }

    const limbs = ['handR', 'handL', 'footR', 'footL'];
    const speeds = { handR: [], handL: [], footR: [], footL: [], hipX: [] };
    const vecs = { handR: [], handL: [], footR: [], footL: [] };

    for (let i = 0; i < samples.length; i++) {
      const a = samples[Math.max(0, i - 1)];
      const b = samples[Math.min(samples.length - 1, i + 1)];
      const dt = Math.max(1e-4, b.t - a.t);
      const hipVx = (b.s.hip.x - a.s.hip.x) / dt;
      const hipVy = (b.s.hip.y - a.s.hip.y) / dt;
      speeds.hipX.push(hipVx);
      for (const l of limbs) {
        const vx = (b.s[l].x - a.s[l].x) / dt;
        const vy = (b.s[l].y - a.s[l].y) / dt;
        // Kecepatan relatif terhadap badan agar lompat/salto tidak salah terdeteksi sebagai pukulan
        const rvx = vx - hipVx;
        const rvy = vy - hipVy;
        vecs[l].push({ x: vx, y: vy });
        speeds[l].push(Math.hypot(rvx, rvy));
      }
    }

    // 2a. Deteksi pukulan & tendangan cepat (kecepatan relatif ujung tangan/kaki + snap)
    for (const l of limbs) {
      const isFoot = l.startsWith('foot');
      const thresh = isFoot ? 640 : 560;
      let lastT = -1;
      for (let i = 2; i < samples.length - 2; i++) {
        const sp = speeds[l][i];
        if (sp < thresh) continue;
        if (sp >= speeds[l][i - 1] && sp > speeds[l][i + 1]) {
          // Cari titik snap (tepat saat anggota gerak mulai melambat / mengunci serangan)
          const idx = Math.min(samples.length - 1, i + 2);
          const t = samples[idx].t;
          if (t - lastT < 0.22) continue;
          const type = sp > 1020 ? 'heavy' : (isFoot ? 'kick' : 'punch');
          if (hasNearby(t, type, l, 0.22) || hasNearby(t, 'heavy', null, 0.22) || hasNearby(t, 'slam', null, 0.2)) continue;
          const pt = samples[idx].s[l];
          const v = vecs[l][i];
          const power = clamp((sp - thresh) / 520 + 0.55, 0.5, 1.15);
          const hitstop = type === 'heavy' ? 0.068 : 0.032;
          addEvent({ t, type, power, x: pt.x, y: pt.y, vx: v.x, vy: v.y, limb: l, hitstop });
          lastT = t;
        }
      }
    }

    // 2b. Deteksi pendaratan keras dari udara (slam / shockwave lantai)
    let peakH = 0;
    let lastSlam = -1;
    for (let i = 1; i < samples.length; i++) {
      const hPrev = samples[i - 1].fr.h;
      const hCur = samples[i].fr.h;
      if (hCur > peakH) peakH = hCur;
      if (hPrev > 2 && hCur <= 1.5 && peakH >= 48) {
        const t = samples[i].t;
        if (t - lastSlam > 0.24 && !hasNearby(t, 'slam', 'ground', 0.24)) {
          const power = clamp(peakH / 110, 0.45, 1.15);
          addEvent({
            t, type: 'slam', power,
            x: samples[i].s.hip.x, y: 0,
            vx: speeds.hipX[i] || 0, vy: 520,
            limb: 'ground',
            hitstop: power > 0.85 ? 0.06 : 0,
          });
          lastSlam = t;
        }
        peakH = 0;
      } else if (hCur <= 1 && hPrev <= 1) {
        peakH = 0;
      }
    }

    // 2c. Deteksi dash / tolakan cepat
    let lastDash = -1;
    for (let i = 2; i < samples.length - 1; i++) {
      const vx = Math.abs(speeds.hipX[i]);
      const prevVx = Math.abs(speeds.hipX[i - 2]);
      if (vx > 290 && vx - prevVx > 160 && samples[i].t - lastDash > 0.35) {
        const t = samples[i].t;
        if (!hasNearby(t, 'dash', null, 0.25)) {
          addEvent({
            t, type: 'dash', power: clamp(vx / 480, 0.55, 1.05),
            x: samples[i].s.hip.x, y: Math.min(0, samples[i].s.hip.y + 60),
            vx: speeds.hipX[i], vy: 0, limb: 'hip', hitstop: 0,
          });
          lastDash = t;
        }
      }
    }

    events.sort((a, b) => a.t - b.t);

    // Kumpulkan jadwal hitstop (gabungkan yang terlalu berdekatan)
    const hitstops = [];
    for (const ev of events) {
      if (!ev.hitstop || ev.hitstop <= 0.01) continue;
      if (hitstops.length && Math.abs(ev.t - hitstops[hitstops.length - 1].t) < 0.09) {
        hitstops[hitstops.length - 1].dur = Math.max(hitstops[hitstops.length - 1].dur, ev.hitstop);
      } else {
        hitstops.push({ t: ev.t, dur: ev.hitstop });
      }
    }

    return { events, hitstops };
  };

  // Hitung keadaan efek pada waktu t (shake, zoom, impact frame, hotLimbs, kecepatan).
  SM.computeCombatState = function (anim, combat, t, opts = {}) {
    const fxOn = opts.fx !== false;
    const impactOn = opts.impactFrames !== false;
    const vel = SM.sampleVelocity(anim, t);
    const hotLimbs = {
      handR: clamp((vel.handR - 420) / 520, 0, 1),
      handL: clamp((vel.handL - 420) / 520, 0, 1),
      footR: clamp((vel.footR - 460) / 520, 0, 1),
      footL: clamp((vel.footL - 460) / 520, 0, 1),
    };

    let shakeX = 0, shakeY = 0, shakeRot = 0;
    let zoom = 1;
    let impactFrame = null;
    let speedIntensity = clamp((Math.hypot(vel.hip.x, vel.hip.y) - 210) / 360, 0, 0.85);
    let activeFocus = null;

    if (fxOn && combat && combat.events) {
      for (const ev of combat.events) {
        const dt = t - ev.t;
        if (dt < -0.02 || dt > 0.65) continue;

        // Impact Frame sakuga (hitam-putih / merah kontras ultra singkat!) hanya untuk hantaman berat
        if (impactOn && dt >= 0 && (ev.type === 'heavy' || ev.type === 'burst' || (ev.type === 'slam' && ev.power >= 0.78) || (ev.power >= 0.95 && (ev.type === 'punch' || ev.type === 'kick')))) {
          const ifDur = ev.type === 'burst' || ev.power >= 1.0 ? 0.062 : 0.044;
          if (dt <= ifDur) {
            const phase = dt / ifDur;
            const mode = phase < 0.5 ? 'bw' : 'red';
            impactFrame = { mode, strength: 1 - phase * 0.4, event: ev };
          }
        }

        // Camera shake teredam
        if (dt >= 0) {
          const dur = (ev.type === 'heavy' || ev.type === 'slam' || ev.type === 'burst') ? 0.34 : ev.type === 'dash' ? 0.16 : 0.22;
          if (dt < dur) {
            const decay = Math.pow(1 - dt / dur, 1.8);
            const mag = (ev.type === 'heavy' || ev.type === 'slam' || ev.type === 'burst' ? 14 : ev.type === 'dash' ? 5 : 8.5) * ev.power * decay;
            const f1 = 68 + (ev.seed % 17);
            const f2 = 83 + (ev.seed % 13);
            const dirBoostY = ev.type === 'slam' ? 1.45 : 1;
            shakeX += Math.sin(dt * f1 + ev.seed) * mag;
            shakeY += Math.cos(dt * f2 + ev.seed * 0.7) * mag * dirBoostY;
            shakeRot += Math.sin(dt * 54 + ev.seed) * 0.012 * ev.power * decay;
          }

          // Dynamic Zoom Punch saat benturan keras
          if ((ev.type === 'heavy' || ev.type === 'slam' || ev.type === 'burst') && dt < 0.28) {
            const p = dt / 0.28;
            const bump = p < 0.18 ? (p / 0.18) : (1 - (p - 0.18) / 0.82);
            zoom = Math.max(zoom, 1 + 0.095 * ev.power * bump);
            speedIntensity = Math.max(speedIntensity, (1 - p) * ev.power);
            activeFocus = { x: ev.x, y: ev.y, power: (1 - p) * ev.power };
          } else if ((ev.type === 'punch' || ev.type === 'kick') && dt < 0.16) {
            const p = dt / 0.16;
            zoom = Math.max(zoom, 1 + 0.04 * ev.power * (1 - p));
            speedIntensity = Math.max(speedIntensity, (1 - p) * 0.65 * ev.power);
          } else if (ev.type === 'dash' && dt < 0.22) {
            speedIntensity = Math.max(speedIntensity, (1 - dt / 0.22) * 0.9 * ev.power);
          } else if (ev.type === 'charge' && dt < 0.5) {
            const pulse = Math.sin(dt * 45) * 2.2 * ev.power;
            shakeX += pulse;
            speedIntensity = Math.max(speedIntensity, 0.55 * ev.power);
          }
        }
      }
    }

    return {
      vel, hotLimbs, impactFrame, activeFocus,
      shake: { x: shakeX, y: shakeY, rot: shakeRot },
      zoom,
      speedIntensity: clamp(speedIntensity, 0, 1),
    };
  };

  // ---------- 1. Motion Smear Arcs (jejak sabetan melengkung anime pada tangan & kaki) ----------
  SM.drawSmears = function (ctx, anim, t, theme, impactFrame) {
    if (!anim || t <= 0.01) return;
    const steps = 8;
    const span = 0.105;
    const limbs = [
      { tip: 'handR', mid: 'elbowR', color: C.RED, core: C.WHITE },
      { tip: 'handL', mid: 'elbowL', color: C.BLUE, core: C.WHITE },
      { tip: 'footR', mid: 'kneeR', color: C.RED, core: C.YELLOW },
      { tip: 'footL', mid: 'kneeL', color: C.BLUE, core: C.WHITE },
    ];

    const poses = [];
    for (let i = 0; i <= steps; i++) {
      const tt = Math.max(0, t - (i / steps) * span);
      poses.push(SM.place(SM.sample(anim, tt)));
    }

    ctx.save();
    for (const lb of limbs) {
      let totalDist = 0;
      for (let i = 0; i < steps; i++) {
        totalDist += Math.hypot(poses[i][lb.tip].x - poses[i + 1][lb.tip].x, poses[i][lb.tip].y - poses[i + 1][lb.tip].y);
      }
      const avgSpeed = totalDist / span;
      if (avgSpeed < 340) continue;

      const intensity = clamp((avgSpeed - 340) / 580, 0, 1);
      const outer = [];
      const inner = [];
      for (let i = 0; i <= steps; i++) {
        const tip = poses[i][lb.tip];
        const mid = poses[i][lb.mid];
        const frac = 1 - i / steps; // 1 di ujung terbaru, 0 di ekor
        const taper = Math.pow(frac, 0.75) * (0.36 + intensity * 0.42);
        outer.push(tip);
        inner.push({
          x: tip.x + (mid.x - tip.x) * taper,
          y: tip.y + (mid.y - tip.y) * taper,
        });
      }

      // Lapis luar (warna dasar Merah / Biru atau Putih saat impact frame)
      ctx.beginPath();
      ctx.moveTo(outer[0].x, outer[0].y);
      for (let i = 1; i < outer.length; i++) ctx.lineTo(outer[i].x, outer[i].y);
      for (let i = inner.length - 1; i >= 0; i--) ctx.lineTo(inner[i].x, inner[i].y);
      ctx.closePath();
      ctx.fillStyle = impactFrame ? (impactFrame.mode === 'bw' ? C.WHITE : C.BLACK) : lb.color;
      ctx.globalAlpha = 0.25 + intensity * 0.58;
      ctx.fill();

      // Garis tepi tajam anime di sisi terluar sabetan
      ctx.beginPath();
      ctx.moveTo(outer[0].x, outer[0].y);
      for (let i = 1; i < outer.length; i++) ctx.lineTo(outer[i].x, outer[i].y);
      ctx.strokeStyle = impactFrame ? C.WHITE : lb.core;
      ctx.lineWidth = 2.2 + intensity * 2.4;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.5 + intensity * 0.45;
      ctx.stroke();
    }
    ctx.restore();
  };

  // ---------- 2. VFX Belakang Karakter (Retakan tanah, Aura Charge, Kerucut Angin Dash) ----------
  SM.drawWorldVFXBack = function (ctx, combat, t, theme, impactFrame) {
    if (!combat || !combat.events) return;
    ctx.save();
    for (const ev of combat.events) {
      const dt = t - ev.t;
      if (dt < 0) continue;

      // Retakan lantai permanen sebentar saat slam
      if (ev.type === 'slam' && dt < 1.35) {
        const p = dt / 1.35;
        const fade = p < 0.65 ? 1 : (1 - (p - 0.65) / 0.35);
        const grow = clamp(dt / 0.08, 0.25, 1);
        const r = rng(ev.seed + 11);
        const span = (48 + ev.power * 52) * grow;

        ctx.save();
        ctx.globalAlpha = fade * 0.9;
        // Kawah retak hitam di lantai
        ctx.fillStyle = impactFrame ? C.WHITE : C.BLACK;
        ctx.beginPath();
        ctx.ellipse(ev.x, 2, span * 0.55, 4.5 * ev.power, 0, 0, TAU);
        ctx.fill();

        // Garis retakan zig-zag menyebar
        ctx.strokeStyle = impactFrame ? C.WHITE : C.BLACK;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'miter';
        const branches = 5 + Math.floor(ev.power * 4);
        for (let b = 0; b < branches; b++) {
          const dir = (b % 2 === 0 ? 1 : -1) * (0.35 + r() * 0.85);
          const len = (24 + r() * 58) * ev.power * grow;
          ctx.lineWidth = (2.6 - (b / branches) * 1.4);
          ctx.beginPath();
          let cx = ev.x + (r() - 0.5) * 14;
          let cy = 1;
          ctx.moveTo(cx, cy);
          const segs = 3;
          for (let s = 1; s <= segs; s++) {
            cx += dir * (len / segs);
            cy += (2 + r() * 8) * (s === 1 ? 1.2 : 0.7);
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // Aura charge (kumpul tenaga)
      if (ev.type === 'charge' && dt < 0.65) {
        const p = dt / 0.65;
        const fade = Math.sin(p * Math.PI);
        const r = rng(ev.seed + 23);
        ctx.save();
        ctx.globalAlpha = fade * 0.85;
        // Cincin tekanan tanah
        for (let i = 0; i < 2; i++) {
          const phase = ((dt * 3.5 + i * 0.5) % 1);
          ctx.strokeStyle = i === 0 ? C.YELLOW : C.RED;
          ctx.lineWidth = 3 * (1 - phase);
          ctx.beginPath();
          ctx.ellipse(ev.x, 0, 18 + phase * 62 * ev.power, 4 + phase * 11, 0, 0, TAU);
          ctx.stroke();
        }
        // Garis aura api/energi menjulang ke atas
        for (let i = 0; i < 10; i++) {
          const ox = (r() - 0.5) * 66 * ev.power;
          const h = (45 + r() * 85) * ev.power;
          const rise = ((dt * 5 + r()) % 1) * 35;
          ctx.strokeStyle = i % 3 === 0 ? C.YELLOW : i % 3 === 1 ? C.RED : C.BLUE;
          ctx.lineWidth = 2.2 + r() * 2.4;
          ctx.beginPath();
          ctx.moveTo(ev.x + ox, 0 - rise);
          ctx.lineTo(ev.x + ox * 0.75, -h - rise);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Kerucut angin & kepulan debu tolakan saat dash
      if (ev.type === 'dash' && dt < 0.34) {
        const p = dt / 0.34;
        const fade = 1 - p;
        const dir = ev.vx >= 0 ? 1 : -1;
        ctx.save();
        ctx.globalAlpha = fade * 0.85;
        // Garis angin horizontal tajam
        for (let i = 0; i < 6; i++) {
          const yy = -12 - i * 16;
          const len = (45 + (i % 3) * 28) * ev.power * (0.6 + p * 0.7);
          const ox = ev.x - dir * (10 + p * 45 + (i % 2) * 16);
          ctx.strokeStyle = i % 2 === 0 ? C.BLUE : C.BLACK;
          ctx.lineWidth = 2.6 * fade;
          ctx.beginPath();
          ctx.moveTo(ox, yy);
          ctx.lineTo(ox - dir * len, yy);
          ctx.stroke();
        }
        // Kepulan debu pijakan di lantai
        for (let i = 0; i < 4; i++) {
          const rad = (7 + i * 3.5) * ev.power * (0.7 + p * 0.9);
          const dx = ev.x - dir * (8 + i * 14 + p * 30);
          const dy = -rad * 0.55 - p * 8;
          ctx.fillStyle = i % 2 === 0 ? C.WHITE : '#cbd5e1';
          ctx.strokeStyle = C.BLACK;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(dx, dy, rad, 0, TAU);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    ctx.restore();
  };

  // Helper: gambar bintang ledakan manga ("DUAR!" starburst)
  function drawStarburst(ctx, x, y, outerR, innerR, spikes, rot, fill, stroke, strokeW) {
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const isOuter = i % 2 === 0;
      const a = rot + (i * Math.PI) / spikes;
      const jitter = isOuter ? (i % 4 === 0 ? 1.18 : 0.86) : 1;
      const rr = (isOuter ? outerR : innerR) * jitter;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke && strokeW > 0) { ctx.strokeStyle = stroke; ctx.lineWidth = strokeW; ctx.stroke(); }
  }

  // Helper: gambar kilatan silang 4-ujung anime (cross glint)
  function drawCrossGlint(ctx, x, y, len, thick, rot, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.quadraticCurveTo(0, -thick, len, 0);
      ctx.quadraticCurveTo(0, thick, -len, 0);
      ctx.closePath();
      ctx.fill();
      ctx.rotate(Math.PI / 2);
    }
    ctx.restore();
  }

  // ---------- 3. VFX Depan Karakter (Ledakan DUAR, Shockwave Ring, Percikan, Debu, Batu) ----------
  SM.drawWorldVFXFront = function (ctx, combat, t, theme, impactFrame) {
    if (!combat || !combat.events) return;
    ctx.save();

    for (const ev of combat.events) {
      const dt = t - ev.t;
      if (dt < 0) continue;
      if (ev.type === 'charge' || ev.type === 'dash') continue;

      const isHeavy = ev.type === 'heavy' || ev.type === 'slam' || ev.type === 'burst';
      const dur = isHeavy ? 0.46 : 0.3;
      if (dt > dur) continue;

      const p = dt / dur;
      const easeOut = 1 - Math.pow(1 - p, 3);
      const fade = 1 - Math.pow(p, 1.5);
      const ang = Math.atan2(ev.vy || 0, ev.vx || 1);
      const r = rng(ev.seed + 97);

      // A. Shockwave Rings (gelombang kejut mengembang)
      ctx.save();
      ctx.translate(ev.x, ev.y);
      const ringScale = (isHeavy ? 88 : 54) * ev.power;
      if (ev.type === 'slam') {
        // Gelombang kejut mendatar di atas lantai
        const rx = 16 + easeOut * ringScale * 1.45;
        const ry = 5 + easeOut * ringScale * 0.24;
        ctx.globalAlpha = fade * 0.92;
        ctx.strokeStyle = impactFrame ? C.WHITE : C.RED;
        ctx.lineWidth = (7.5 * ev.power) * (1 - p * 0.78);
        ctx.beginPath();
        ctx.ellipse(0, -2, rx, ry, 0, 0, TAU);
        ctx.stroke();

        ctx.strokeStyle = C.YELLOW;
        ctx.lineWidth = (3.2 * ev.power) * (1 - p * 0.7);
        ctx.beginPath();
        ctx.ellipse(0, -2, rx * 0.78, ry * 0.75, 0, 0, TAU);
        ctx.stroke();
      } else {
        // Gelombang kejut elips tegak lurus arah pukulan/tendangan
        ctx.rotate(ang);
        const major = 14 + easeOut * ringScale;
        const minor = ev.type === 'burst' ? major : major * 0.36;
        ctx.globalAlpha = fade * 0.95;
        ctx.strokeStyle = impactFrame ? C.WHITE : (ev.type === 'kick' ? C.BLUE : C.RED);
        ctx.lineWidth = (isHeavy ? 7 : 4.8) * ev.power * (1 - p * 0.75);
        ctx.beginPath();
        ctx.ellipse(easeOut * 14, 0, minor, major, 0, 0, TAU);
        ctx.stroke();

        // Ring kedua cepat (Kuning / Putih)
        if (isHeavy || ev.power > 0.75) {
          const major2 = 10 + easeOut * ringScale * 1.32;
          const minor2 = ev.type === 'burst' ? major2 : major2 * 0.28;
          ctx.strokeStyle = impactFrame ? C.BLACK : C.YELLOW;
          ctx.lineWidth = 2.8 * (1 - p);
          ctx.beginPath();
          ctx.ellipse(easeOut * 22, 0, minor2, major2, 0, 0, TAU);
          ctx.stroke();
        }
      }
      ctx.restore();

      // B. Starburst "DUAR!" + Kilatan Inti Putih (fase awal benturan 0..0.48)
      if (p < 0.55) {
        const sp = p / 0.55;
        const burstGrow = Math.sin(Math.min(1, sp * 1.6) * (Math.PI / 2));
        const burstFade = 1 - Math.pow(sp, 1.8);
        const outerR = (isHeavy ? 62 : 36) * ev.power * (0.45 + burstGrow * 0.8);
        const innerR = outerR * (0.28 + sp * 0.14);
        const spikes = isHeavy ? 11 : 7;
        const rot = ang + (ev.seed % 7) * 0.4;

        ctx.save();
        ctx.globalAlpha = burstFade;
        // Lapis luar Merah / Hitam kontras
        drawStarburst(
          ctx, ev.x, ev.y, outerR, innerR, spikes, rot,
          impactFrame ? (impactFrame.mode === 'bw' ? C.WHITE : C.RED) : C.RED,
          C.BLACK, isHeavy ? 2.4 : 1.6
        );
        // Lapis tengah Kuning menyala
        drawStarburst(ctx, ev.x, ev.y, outerR * 0.68, innerR * 0.65, spikes, rot + 0.18, C.YELLOW, null, 0);
        // Inti Putih murni
        drawStarburst(ctx, ev.x, ev.y, outerR * 0.38, innerR * 0.36, spikes, rot, C.WHITE, null, 0);

        // Kilatan silang 4-ujung besar saat pukulan/slam berat
        if (isHeavy) {
          drawCrossGlint(ctx, ev.x, ev.y, outerR * 1.75, 4.5 * burstFade, ang * 0.35, C.WHITE);
        }
        ctx.restore();
      }

      // C. Garis Ray Ledakan Radial (tajam seperti tinta komik)
      if (p < 0.7) {
        const rp = p / 0.7;
        const rayCount = isHeavy ? 14 : 8;
        ctx.save();
        ctx.globalAlpha = (1 - rp) * 0.9;
        ctx.lineCap = 'round';
        for (let i = 0; i < rayCount; i++) {
          const a = (i / rayCount) * TAU + (r() - 0.5) * 0.35;
          const d0 = (14 + rp * 48) * ev.power;
          const d1 = d0 + (18 + r() * 44) * ev.power * (1 - rp * 0.5);
          ctx.strokeStyle = i % 3 === 0 ? C.BLACK : i % 3 === 1 ? C.YELLOW : C.RED;
          if (impactFrame) ctx.strokeStyle = i % 2 === 0 ? C.WHITE : C.BLACK;
          ctx.lineWidth = (isHeavy ? 3.2 : 2.2) * (1 - rp * 0.6);
          ctx.beginPath();
          ctx.moveTo(ev.x + Math.cos(a) * d0, ev.y + Math.sin(a) * d0);
          ctx.lineTo(ev.x + Math.cos(a) * d1, ev.y + Math.sin(a) * d1);
          ctx.stroke();
        }
        ctx.restore();
      }

      // D. Percikan Energi & Serpihan Batu / Debu Terbang
      const sparkCount = isHeavy ? 16 : 9;
      ctx.save();
      for (let i = 0; i < sparkCount; i++) {
        let a;
        if (ev.type === 'slam') {
          // Menyembur ke atas dan ke samping dari lantai
          a = -Math.PI * (0.08 + r() * 0.84);
        } else {
          // Semburan terarah mengikuti arah hantaman + sebagian menyebar
          const spread = (r() - 0.5) * (isHeavy ? 2.4 : 1.7);
          a = ang + spread;
        }
        const spd = (120 + r() * 340) * ev.power;
        const gravity = ev.type === 'slam' ? 560 : 280;
        const px = ev.x + Math.cos(a) * spd * dt;
        const py = ev.y + Math.sin(a) * spd * dt + 0.5 * gravity * dt * dt;
        if (ev.type === 'slam' && py > 2) continue;

        const vxNow = Math.cos(a) * spd;
        const vyNow = Math.sin(a) * spd + gravity * dt;
        const vLen = Math.hypot(vxNow, vyNow) || 1;
        const tail = (8 + r() * 14) * fade * ev.power;

        ctx.globalAlpha = fade;
        if (ev.type === 'slam' && i % 3 === 0) {
          // Serpihan batu kotak/segitiga tegas bergaya anime
          const sz = (3.5 + r() * 4.5) * ev.power * (1 - p * 0.35);
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(dt * 12 * (i % 2 ? 1 : -1) + i);
          ctx.fillStyle = impactFrame ? C.WHITE : C.BLACK;
          ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz * 0.8);
          ctx.restore();
        } else {
          // Percikan kecepatan tajam (Merah, Kuning, Putih, Biru)
          ctx.strokeStyle = impactFrame ? C.WHITE : (i % 4 === 0 ? C.YELLOW : i % 4 === 1 ? C.RED : i % 4 === 2 ? C.WHITE : C.BLUE);
          ctx.lineWidth = (2.4 + (i % 2)) * fade;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - (vxNow / vLen) * tail, py - (vyNow / vLen) * tail);
          ctx.stroke();
        }
      }
      ctx.restore();

      // E. Awan Debu Bergaya Komik saat Slam
      if (ev.type === 'slam') {
        ctx.save();
        for (let i = 0; i < 8; i++) {
          const side = i % 2 === 0 ? 1 : -1;
          const dist = (14 + (i * 11) + easeOut * (65 + r() * 45)) * ev.power;
          const rad = (7 + r() * 11) * ev.power * (0.55 + easeOut * 0.75);
          const dx = ev.x + side * dist;
          const dy = -rad * 0.55 - easeOut * (14 + r() * 16);
          ctx.globalAlpha = fade * 0.88;
          ctx.fillStyle = impactFrame ? C.BLACK : C.WHITE;
          ctx.strokeStyle = impactFrame ? C.WHITE : C.BLACK;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(dx, dy, rad, 0, TAU);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    ctx.restore();
  };

  // ---------- 4. VFX Layar (Manga Focus Speedlines & Impact Frame Overlay) ----------
  SM.drawScreenVFX = function (ctx, W, H, state, t) {
    if (!state) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const imp = state.impactFrame;
    const speed = state.speedIntensity || 0;

    // Manga radial focus lines (集中線) di sekeliling tepi layar saat benturan / kecepatan tinggi
    if (imp || speed > 0.22) {
      const intensity = imp ? 1.0 : speed;
      const cx = W * 0.5;
      const cy = H * 0.48;
      const maxR = Math.hypot(W, H) * 0.62;
      const count = imp ? 52 : Math.floor(20 + intensity * 26);
      const stepPhase = Math.floor(t * 24);
      const r = rng(stepPhase * 9973 + 42);

      ctx.fillStyle = imp ? (imp.mode === 'bw' ? C.WHITE : C.BLACK) : C.BLACK;
      ctx.globalAlpha = imp ? 0.85 : intensity * 0.42;

      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + (r() - 0.5) * 0.08;
        const innerDist = Math.min(W, H) * (imp ? (0.28 + r() * 0.14) : (0.37 + r() * 0.16));
        const halfW = (0.008 + r() * 0.016) * (imp ? 1.4 : intensity);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * innerDist, cy + Math.sin(a) * innerDist);
        ctx.lineTo(cx + Math.cos(a - halfW) * maxR, cy + Math.sin(a - halfW) * maxR);
        ctx.lineTo(cx + Math.cos(a + halfW) * maxR, cy + Math.sin(a + halfW) * maxR);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Garis kecepatan horizontal saat bergerak / dash kencang
    const vx = Math.abs(state.vel ? state.vel.hip.x : 0);
    if (vx > 230 && !imp) {
      const ratio = clamp((vx - 230) / 300, 0, 1);
      const r = rng(Math.floor(t * 30) * 131 + 7);
      ctx.strokeStyle = C.BLACK;
      ctx.globalAlpha = ratio * 0.35;
      for (let i = 0; i < 12; i++) {
        const y = (i < 6 ? r() * H * 0.28 : H * 0.72 + r() * H * 0.24);
        const x = r() * W;
        const len = 70 + r() * 180 * ratio;
        ctx.lineWidth = 1.4 + r() * 1.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len, y);
        ctx.stroke();
      }
    }

    // Bingkai kilatan merah/putih tipis saat Impact Frame
    if (imp) {
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = imp.mode === 'bw' ? C.RED : C.WHITE;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, W - 10, H - 10);
    }

    ctx.restore();
  };
})();
