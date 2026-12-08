/* Editor pose (panel kiri): seret titik sendi untuk membentuk pose awal. */
(function () {
  'use strict';
  const SM = window.SM;

  const NEAR = '#f08c3a';   // sisi depan
  const FAR = '#4f86e8';    // sisi belakang
  const BODY = '#2b2f3a';

  // sendi yang bisa diseret -> [nama sudut, titik pangkal, dasar sudut]
  const HANDLES = {
    neck: 'torso', head: 'head',
    elbowL: 'uaL', handL: 'faL', elbowR: 'uaR', handR: 'faR',
    kneeL: 'thL', footL: 'shL', kneeR: 'thR', footR: 'shR',
  };

  SM.Editor = function (canvas, opts = {}) {
    const ctx = canvas.getContext('2d');
    const S = canvas.width / 270;               // skala dunia -> piksel
    const O = { x: canvas.width / 2, y: canvas.height * 0.5 };
    let pose = SM.normalizePose(opts.pose || SM.fromAbs(SM.POSES.STAND));
    let drag = null, hover = null;
    const undo = [];

    const toWorld = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) * (canvas.width / r.width) - O.x) / S,
        y: ((e.clientY - r.top) * (canvas.height / r.height) - O.y) / S,
      };
    };

    function pick(p) {
      const s = SM.solve(pose);
      let best = null, bd = 18 / S;
      for (const name in HANDLES) {
        const d = Math.hypot(s[name].x - p.x, s[name].y - p.y);
        // utamakan sendi depan bila bertumpuk
        const bias = name.endsWith('R') ? 0.9 : 1;
        if (d * bias < bd) { bd = d * bias; best = name; }
      }
      return best;
    }

    function apply(name, p) {
      const s = SM.solve(pose);
      const ang = (o) => Math.atan2(p.y - o.y, p.x - o.x);
      const down = pose.torso + Math.PI;
      const W = SM.WIN, w = SM.wrap;
      switch (name) {
        case 'neck': pose.torso = w(ang(s.hip), W.torso); break;
        case 'head': pose.head = w(ang(s.neck) - pose.torso, W.head); break;
        case 'elbowL': pose.uaL = w(ang(s.neck) - down, W.uaL); break;
        case 'elbowR': pose.uaR = w(ang(s.neck) - down, W.uaR); break;
        case 'handL': pose.faL = w(ang(s.elbowL) - s.abs.uaL, W.faL); break;
        case 'handR': pose.faR = w(ang(s.elbowR) - s.abs.uaR, W.faR); break;
        case 'kneeL': pose.thL = w(ang(s.hip) - down, W.thL); break;
        case 'kneeR': pose.thR = w(ang(s.hip) - down, W.thR); break;
        case 'footL': pose.shL = w(ang(s.kneeL) - s.abs.thL, W.shL); break;
        case 'footR': pose.shR = w(ang(s.kneeR) - s.abs.thR, W.shR); break;
      }
    }

    function draw() {
      const Wd = canvas.width, H = canvas.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, Wd, H);
      // grid
      ctx.strokeStyle = '#eef0f4';
      ctx.lineWidth = 1;
      for (let gx = O.x % (20 * S); gx < Wd; gx += 20 * S) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
      for (let gy = O.y % (20 * S); gy < H; gy += 20 * S) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(Wd, gy); ctx.stroke(); }

      ctx.setTransform(S, 0, 0, S, O.x, O.y);
      // lantai otomatis
      const fy = SM.lowest(pose);
      ctx.setLineDash([6 / S, 5 / S]);
      ctx.strokeStyle = '#b9bfca';
      ctx.lineWidth = 1.5 / S;
      ctx.beginPath(); ctx.moveTo(-200, fy); ctx.lineTo(200, fy); ctx.stroke();
      ctx.setLineDash([]);

      const s = SM.solve(pose);
      SM.drawFigure(ctx, s, { near: NEAR, far: FAR, body: BODY, width: 5 });

      for (const name in HANDLES) {
        const pt = s[name];
        const on = name === hover || name === drag;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, (on ? 7.5 : 5.5) / S * 1.6, 0, Math.PI * 2);
        ctx.fillStyle = on ? '#fff7d6' : '#ffffff';
        ctx.fill();
        ctx.lineWidth = 2 / S * 1.4;
        ctx.strokeStyle = name.endsWith('L') ? FAR : name.endsWith('R') ? NEAR : BODY;
        ctx.stroke();
      }
      // pinggul (titik pusat, tetap)
      ctx.beginPath();
      ctx.arc(0, 0, 3.5 / S * 1.6, 0, Math.PI * 2);
      ctx.fillStyle = BODY;
      ctx.fill();
    }

    const changed = () => { draw(); opts.onChange && opts.onChange(api.getPose()); };

    canvas.addEventListener('pointerdown', (e) => {
      const p = toWorld(e);
      const name = pick(p);
      if (!name) return;
      undo.push(SM.clonePose(pose));
      if (undo.length > 50) undo.shift();
      drag = name;
      canvas.setPointerCapture(e.pointerId);
      apply(name, p);
      draw();
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = toWorld(e);
      if (drag) { apply(drag, p); draw(); return; }
      const h = pick(p);
      if (h !== hover) { hover = h; canvas.style.cursor = h ? 'grab' : 'default'; draw(); }
    });
    const end = () => { if (drag) { drag = null; changed(); } };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => { if (!drag && hover) { hover = null; draw(); } });

    const api = {
      getPose: () => SM.clonePose(pose),
      setPose(p, record = true) {
        if (record) undo.push(SM.clonePose(pose));
        pose = SM.normalizePose(p);
        changed();
      },
      mirror() { api.setPose(SM.mirrorPose(pose)); },
      undo() { if (undo.length) { pose = undo.pop(); changed(); } },
      draw,
    };
    draw();
    return api;
  };
})();
