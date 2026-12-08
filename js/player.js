/* Pemutar animasi (panel kanan). */
(function () {
  'use strict';
  const SM = window.SM;

  SM.Player = function (canvas, opts = {}) {
    const ctx = canvas.getContext('2d');
    const S = canvas.height / 370;
    const GROUND = canvas.height * 0.84;
    const viewW = canvas.width / S;
    const st = {
      anim: null, time: 0, playing: false, speed: 1, loop: true, trail: true,
      camX: 0, camY: 0, empty: true, recording: false, onEnd: null,
    };

    function cameraTarget(x) {
      const a = st.anim;
      if (a.maxX - a.minX < viewW * 0.6) return (a.minX + a.maxX) / 2;
      const m = viewW * 0.32;
      return Math.min(a.maxX - m, Math.max(a.minX + m, x));
    }

    function draw(dt) {
      const W = canvas.width, H = canvas.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#fdfcf9');
      g.addColorStop(1, '#f1ede4');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      if (!st.anim) return;

      const fr = SM.sample(st.anim, st.time);
      const target = cameraTarget(fr.x);
      if (dt == null || Math.abs(target - st.camX) > viewW) st.camX = target;
      else st.camX += (target - st.camX) * Math.min(1, dt * 6);

      // kamera naik bila badan keluar dari atas layar (lompatan tinggi)
      const s = SM.place(fr);
      const top = Math.min(s.head.y - SM.BONES.headR, s.handL.y, s.handR.y, s.footL.y, s.footR.y);
      const needY = Math.max(0, -top - (GROUND / S - 18));
      if (dt == null) st.camY = needY;
      else st.camY += (needY - st.camY) * Math.min(1, dt * (needY > st.camY ? 14 : 4));
      ctx.setTransform(S, 0, 0, S, W / 2 - st.camX * S, GROUND + st.camY * S);
      // lantai + penanda jarak
      const left = st.camX - viewW / 2 - 60, right = st.camX + viewW / 2 + 60;
      ctx.fillStyle = '#e6e0d3';
      ctx.fillRect(left, 0, right - left, H / S + 400);
      ctx.strokeStyle = '#9b927f';
      ctx.lineWidth = 2 / S;
      ctx.beginPath(); ctx.moveTo(left, 0); ctx.lineTo(right, 0); ctx.stroke();
      ctx.lineWidth = 1 / S;
      ctx.strokeStyle = '#c7bea9';
      for (let tx = Math.floor(left / 40) * 40; tx < right; tx += 40) {
        ctx.beginPath(); ctx.moveTo(tx, 3); ctx.lineTo(tx - 10, 22); ctx.stroke();
      }

      // bayangan
      const lift = Math.max(0, fr.h);
      ctx.fillStyle = 'rgba(60,50,30,0.18)';
      ctx.beginPath();
      ctx.ellipse(s.hip.x, 1, 34 / (1 + lift / 90), 5 / (1 + lift / 90), 0, 0, Math.PI * 2);
      ctx.fill();

      if (st.trail && st.time > 0) {
        for (let i = 4; i >= 1; i--) {
          const tt = st.time - i * 0.07;
          if (tt < 0) continue;
          SM.drawFigure(ctx, SM.place(SM.sample(st.anim, tt)), {
            near: '#f08c3a', far: '#f08c3a', alpha: 0.07 * (5 - i), width: 4, headFill: 'rgba(255,255,255,0)',
          });
        }
      }
      SM.drawFigure(ctx, s, { near: '#1f2430', far: '#8a909c', width: 5 });

      if (st.empty) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = 'rgba(31,36,48,0.55)';
        ctx.font = `${Math.round(15 * S)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('Tulis perintah di kolom tengah, lalu klik ✨ Buat gerakan', W / 2, 34 * S);
      }
    }

    let last = performance.now();
    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (st.playing && st.anim) {
        st.time += dt * st.speed;
        const end = st.anim.duration;
        if (st.time >= end) {
          if (st.loop && !st.recording) {
            if (st.time >= end + 0.7) st.time = 0; // tahan pose akhir sebentar
          } else {
            st.time = end;
            st.playing = false;
            const cb = st.onEnd;
            st.onEnd = null;
            if (cb) setTimeout(cb, 400);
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
        st.empty = empty;
        st.time = 0;
        st.camX = cameraTarget(0);
        st.playing = autoplay && anim.duration > 0;
      },
      play() {
        if (!st.anim || !st.anim.duration) return;
        if (st.time >= st.anim.duration) st.time = 0;
        st.playing = true;
      },
      pause() { st.playing = false; },
      toggle() { st.playing ? api.pause() : api.play(); },
      seek(t) { st.time = Math.max(0, Math.min(st.anim ? st.anim.duration : 0, t)); },
      frame() { return st.anim ? SM.sample(st.anim, Math.min(st.time, st.anim.duration)) : null; },
      // Rekam video WebM memakai fitur bawaan browser.
      record(done) {
        if (!st.anim || !st.anim.duration || st.recording) return false;
        if (!canvas.captureStream || typeof MediaRecorder === 'undefined') return false;
        const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
          .find((t) => MediaRecorder.isTypeSupported(t));
        const rec = new MediaRecorder(canvas.captureStream(30), mime ? { mimeType: mime, videoBitsPerSecond: 4e6 } : undefined);
        const chunks = [];
        rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        rec.onstop = () => done(new Blob(chunks, { type: 'video/webm' }));
        st.recording = true;
        st.time = 0;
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
