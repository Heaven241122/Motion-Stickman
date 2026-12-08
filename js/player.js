/* Pemutar animasi tempur anime (panel kanan): panggung arena, kamera dinamis, hitstop, & VFX DUAR-DUAR. */
(function () {
  'use strict';
  const SM = window.SM;

  SM.Player = function (canvas, opts = {}) {
    const ctx = canvas.getContext('2d');
    const S = canvas.height / 370;
    const GROUND = canvas.height * 0.83;
    const viewW = canvas.width / S;
    const st = {
      anim: null, combat: null, time: 0, playing: false, speed: 1, loop: true,
      trail: true, fx: true, impactFrames: true, headband: true, theme: 'ink',
      camX: 0, camY: 0, empty: true, recording: false, onEnd: null,
      hitstopLeft: 0, lastHitstopIdx: -1,
    };

    function cameraTarget(x) {
      const a = st.anim;
      if (a.maxX - a.minX < viewW * 0.58) return (a.minX + a.maxX) / 2;
      const m = viewW * 0.3;
      return Math.min(a.maxX - m, Math.max(a.minX + m, x));
    }

    function drawStageBackground(W, H, camX, impactFrame) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (impactFrame) {
        ctx.fillStyle = impactFrame.mode === 'bw' ? '#111318' : '#e63946';
        ctx.fillRect(0, 0, W, H);
        return;
      }

      // Langit arena bergaya manga (warna dasar bersih: putih -> abu terang)
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.75, '#f4f6f9');
      g.addColorStop(1, '#e5e9f0');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // Siluet pilar arena / dojo paralaks halus (memberi rasa kecepatan saat dash & bertarung)
      const pShift = -(camX * S * 0.22);
      const spacing = 190;
      const startX = ((pShift % spacing) + spacing) % spacing - spacing;
      ctx.save();
      ctx.fillStyle = 'rgba(17, 19, 24, 0.045)';
      for (let x = startX; x < W + spacing; x += spacing) {
        ctx.fillRect(x, 0, 26, GROUND + 10);
        ctx.fillRect(x - 8, GROUND - 155, 42, 10);
      }
      // Garis horizon tipis
      ctx.strokeStyle = 'rgba(17, 19, 24, 0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, GROUND - 115);
      ctx.lineTo(W, GROUND - 115);
      ctx.stroke();
      ctx.restore();
    }

    function draw(dt) {
      const W = canvas.width, H = canvas.height;
      if (!st.anim) {
        drawStageBackground(W, H, 0, null);
        return;
      }

      const t = Math.min(st.time, st.anim.duration);
      const fr = SM.sample(st.anim, t);
      const target = cameraTarget(fr.x);
      if (dt == null || Math.abs(target - st.camX) > viewW) st.camX = target;
      else st.camX += (target - st.camX) * Math.min(1, dt * 7);

      // Kamera naik bila badan keluar dari atas layar (lompatan tinggi / tendangan udara)
      const s = SM.place(fr);
      const top = Math.min(s.head.y - SM.BONES.headR, s.handL.y, s.handR.y, s.footL.y, s.footR.y);
      const needY = Math.max(0, -top - (GROUND / S - 24));
      if (dt == null) st.camY = needY;
      else st.camY += (needY - st.camY) * Math.min(1, dt * (needY > st.camY ? 16 : 5));

      const combatState = SM.computeCombatState
        ? SM.computeCombatState(st.anim, st.combat, t, { fx: st.fx, impactFrames: st.impactFrames })
        : { vel: { hip: { x: 0, y: 0 } }, hotLimbs: null, impactFrame: null, shake: { x: 0, y: 0, rot: 0 }, zoom: 1, speedIntensity: 0 };

      const imp = combatState.impactFrame;
      drawStageBackground(W, H, st.camX, imp);

      // Transformasi kamera dunia + Camera Shake + Dynamic Zoom Punch
      ctx.save();
      const zoom = st.fx ? combatState.zoom : 1;
      const sx = st.fx ? combatState.shake.x : 0;
      const sy = st.fx ? combatState.shake.y : 0;
      const srot = st.fx ? combatState.shake.rot : 0;

      ctx.translate(W / 2 + sx, H * 0.58 + sy);
      if (srot) ctx.rotate(srot);
      if (zoom !== 1) ctx.scale(zoom, zoom);
      ctx.translate(-W / 2, -H * 0.58);
      ctx.transform(S, 0, 0, S, W / 2 - st.camX * S, GROUND + st.camY * S);

      // Lantai arena tegas (tinta hitam + penanda jarak)
      const left = st.camX - viewW / 2 - 140;
      const right = st.camX + viewW / 2 + 140;
      if (imp) {
        ctx.fillStyle = imp.mode === 'bw' ? '#1f2430' : '#111318';
        ctx.fillRect(left, 0, right - left, H / S + 420);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3 / S;
        ctx.beginPath(); ctx.moveTo(left, 0); ctx.lineTo(right, 0); ctx.stroke();
      } else {
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(left, 0, right - left, H / S + 420);
        // Garis lantai utama tebal bergaya tinta
        ctx.strokeStyle = '#111318';
        ctx.lineWidth = 3 / S;
        ctx.beginPath(); ctx.moveTo(left, 0); ctx.lineTo(right, 0); ctx.stroke();
        // Penanda jarak miring
        ctx.lineWidth = 1.2 / S;
        ctx.strokeStyle = '#9ca3af';
        for (let tx = Math.floor(left / 48) * 48; tx < right; tx += 48) {
          ctx.beginPath(); ctx.moveTo(tx, 3); ctx.lineTo(tx - 12, 24); ctx.stroke();
        }
      }

      // Bayangan pijakan dinamis
      if (!imp) {
        const lift = Math.max(0, fr.h);
        const rx = 38 / (1 + lift / 95);
        const ry = 5.5 / (1 + lift / 95);
        ctx.fillStyle = 'rgba(17, 19, 24, 0.22)';
        ctx.beginPath();
        ctx.ellipse(s.hip.x, 1.5, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const theme = SM.THEMES[st.theme] || SM.THEMES.ink;

      // 1. VFX Belakang Karakter (retakan lantai, aura charge, angin dash)
      if (st.fx && SM.drawWorldVFXBack) {
        SM.drawWorldVFXBack(ctx, st.combat, t, theme, imp);
      }

      // 2. Jejak Gerak Afterimage (Zanzoken) bergaya anime
      if (st.trail && t > 0 && !imp) {
        for (let i = 4; i >= 1; i--) {
          const tt = t - i * 0.055;
          if (tt < 0) continue;
          const ghostColor = i % 2 === 1 ? theme.accent : theme.secondary;
          SM.drawFigure(ctx, SM.place(SM.sample(st.anim, tt)), {
            combat: true,
            silhouette: ghostColor,
            alpha: 0.065 * (5 - i),
            width: 5.2,
            headband: false,
          });
        }
      }

      // 3. Motion Smear Arcs (sabetan melengkung tangan & kaki cepat)
      if (st.fx && SM.drawSmears) {
        SM.drawSmears(ctx, st.anim, t, theme, imp);
      }

      // 4. Karakter Utama Stickman Tempur
      SM.drawFigure(ctx, s, {
        combat: true,
        theme: st.theme,
        width: 6.4,
        headband: st.headband,
        vel: combatState.vel.hip,
        time: t,
        facing: fr.f,
        hotLimbs: st.fx ? combatState.hotLimbs : null,
        silhouette: imp ? (imp.mode === 'bw' ? '#ffffff' : '#111318') : null,
        headbandSil: imp ? (imp.mode === 'bw' ? '#e63946' : '#ffffff') : null,
      });

      // 5. VFX Depan Karakter (Starburst DUAR, Shockwave Ring, Percikan, Batu, Debu)
      if (st.fx && SM.drawWorldVFXFront) {
        SM.drawWorldVFXFront(ctx, st.combat, t, theme, imp);
      }

      ctx.restore();

      // 6. VFX Layar Penuh (Speedlines Manga 集中線 & Kilatan Bingkai Impact)
      if (st.fx && SM.drawScreenVFX) {
        SM.drawScreenVFX(ctx, W, H, combatState, t);
      }

      // Pesan awal bila belum ada gerakan
      if (st.empty) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = 'rgba(17, 19, 24, 0.84)';
        const bw = Math.min(W - 40, 470 * S);
        const bh = 34 * S;
        const bx = (W - bw) / 2;
        const by = 16 * S;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, 8 * S) : ctx.rect(bx, by, bw, bh);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `600 ${Math.round(13.5 * S)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Tulis perintah pertarungan di kolom tengah, lalu klik ⚡ Buat gerakan', W / 2, by + bh / 2);
      }
    }

    let last = performance.now();
    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (st.playing && st.anim) {
        if (st.fx && st.impactFrames && st.hitstopLeft > 0) {
          // Hitstop: tahan sejenak tepat di frame benturan agar hantaman terasa berat!
          st.hitstopLeft = Math.max(0, st.hitstopLeft - dt);
        } else {
          const prevT = st.time;
          st.time += dt * st.speed;

          // Cek apakah baru melewati momen hitstop
          if (st.fx && st.impactFrames && st.combat && st.combat.hitstops.length) {
            const list = st.combat.hitstops;
            for (let i = st.lastHitstopIdx + 1; i < list.length; i++) {
              if (list[i].t > prevT && list[i].t <= st.time) {
                st.time = list[i].t;
                st.hitstopLeft = list[i].dur / Math.max(0.5, st.speed);
                st.lastHitstopIdx = i;
                break;
              }
            }
          }

          const end = st.anim.duration;
          if (st.time >= end) {
            if (st.loop && !st.recording) {
              if (st.time >= end + 0.7) {
                st.time = 0;
                st.lastHitstopIdx = -1;
                st.hitstopLeft = 0;
              }
            } else {
              st.time = end;
              st.playing = false;
              st.hitstopLeft = 0;
              const cb = st.onEnd;
              st.onEnd = null;
              if (cb) setTimeout(cb, 400);
            }
          }
        }
      }
      draw(dt);
      opts.onTick && opts.onTick(api);
      requestAnimationFrame(tick);
    }

    const api = {
      state: st,
      setAnim(anim, { empty = false, autoplay = true } = {}) {
        st.anim = anim;
        st.combat = SM.analyzeCombat ? SM.analyzeCombat(anim) : { events: [], hitstops: [] };
        st.empty = empty;
        st.time = 0;
        st.hitstopLeft = 0;
        st.lastHitstopIdx = -1;
        st.camX = cameraTarget(0);
        st.playing = autoplay && anim.duration > 0;
      },
      play() {
        if (!st.anim || !st.anim.duration) return;
        if (st.time >= st.anim.duration) {
          st.time = 0;
          st.lastHitstopIdx = -1;
          st.hitstopLeft = 0;
        }
        st.playing = true;
      },
      pause() { st.playing = false; st.hitstopLeft = 0; },
      toggle() { st.playing ? api.pause() : api.play(); },
      seek(t) {
        st.time = Math.max(0, Math.min(st.anim ? st.anim.duration : 0, t));
        st.hitstopLeft = 0;
        st.lastHitstopIdx = -1;
        if (st.combat && st.combat.hitstops) {
          for (let i = 0; i < st.combat.hitstops.length; i++) {
            if (st.combat.hitstops[i].t <= st.time) st.lastHitstopIdx = i;
          }
        }
      },
      frame() { return st.anim ? SM.sample(st.anim, Math.min(st.time, st.anim.duration)) : null; },
      // Rekam video WebM memakai fitur bawaan browser (termasuk seluruh efek anime!).
      record(done) {
        if (!st.anim || !st.anim.duration || st.recording) return false;
        if (!canvas.captureStream || typeof MediaRecorder === 'undefined') return false;
        const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
          .find((t) => MediaRecorder.isTypeSupported(t));
        const rec = new MediaRecorder(canvas.captureStream(30), mime ? { mimeType: mime, videoBitsPerSecond: 5e6 } : undefined);
        const chunks = [];
        rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        rec.onstop = () => done(new Blob(chunks, { type: 'video/webm' }));
        st.recording = true;
        st.time = 0;
        st.hitstopLeft = 0;
        st.lastHitstopIdx = -1;
        st.camX = cameraTarget(0);
        st.playing = true;
        st.onEnd = () => { rec.stop(); st.recording = false; };
        rec.start();
        return true;
      },
    };
    requestAnimationFrame(tick);
    return api;
  };
})();
