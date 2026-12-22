/* Menyambungkan editor desain (kiri) -> agen gerak Claude/Lokal (tengah) -> arena tempur VFX (kanan). */
(function () {
  'use strict';
  const SM = window.SM;
  const $ = (id) => document.getElementById(id);
  const STORE = 'stickman-studio.v2';

  const EXAMPLES = [
    'kumpul tenaga lalu dash dan pukulan super',
    'pukul 3 kali lalu tendangan terbang',
    'salto belakang lalu hantam lantai',
    'dash cepat lalu pukul 4 kali, tendang',
    'lompat tinggi lalu hantam lantai',
    'lompat kodok 3 kali',
  ];

  // ---------- simpan / muat ----------
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) { saved = {}; }
  const save = () => {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        pose: editor.getPose(),
        prompt: $('prompt').value,
        brain: $('brain').value,
        theme: $('theme').value,
        fx: $('fx').checked,
        impact: $('impact').checked,
        headband: $('headband').checked,
        trail: $('trail').checked,
      }));
    } catch (e) { /* abaikan */ }
  };

  const params = new URLSearchParams(location.search);
  const presetById = (id) => SM.PRESETS.find((p) => p.id === id);
  let startPose = SM.fromAbs(SM.POSES.GUARD);
  if (params.get('pose') && presetById(params.get('pose'))) startPose = SM.fromAbs(presetById(params.get('pose')).abs);
  else if (saved.pose && SM.ANGLE_KEYS.every((k) => Number.isFinite(saved.pose[k]))) startPose = saved.pose;

  const initTheme = (saved.theme && SM.THEMES[saved.theme]) ? saved.theme : 'ink';
  const initHeadband = saved.headband !== undefined ? !!saved.headband : true;

  // ---------- komponen ----------
  let plan = null;
  const editor = SM.Editor($('editor'), {
    pose: startPose,
    theme: initTheme,
    headband: initHeadband,
    onChange: () => { save(); rebuild(); },
  });

  const player = SM.Player($('player'), {
    onTick: (p) => {
      const st = p.state;
      const d = st.anim ? st.anim.duration : 0;
      $('btn-play').textContent = st.playing ? '❚❚' : '▶';
      $('time').textContent = `${Math.min(st.time, d).toFixed(1)} / ${d.toFixed(1)} d`;
      if (!scrubbing) $('scrub').value = d ? Math.round((Math.min(st.time, d) / d) * 1000) : 0;
    },
  });

  function updateFxBadge() {
    const n = (player.state.combat && player.state.combat.events) ? player.state.combat.events.length : 0;
    $('fx-count').textContent = n ? `⚡ ${n} efek DUAR` : '0 benturan';
  }

  // Susun ulang animasi dari pose awal + rencana terakhir.
  function rebuild(autoplay = true) {
    const steps = plan ? plan.steps : [];
    player.setAnim(SM.compile(editor.getPose(), steps), { empty: !steps.length, autoplay });
    updateFxBadge();
  }

  // ---------- agen ----------
  const log = $('log');
  let logTimer = [];
  function writeLog(items) {
    logTimer.forEach(clearTimeout);
    logTimer = [];
    log.innerHTML = '';
    items.forEach((html, i) => {
      logTimer.push(setTimeout(() => {
        const div = document.createElement('div');
        div.className = 'line';
        div.innerHTML = html;
        log.appendChild(div);
      }, i * 95));
    });
  }
  const escHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- jembatan ke Claude & agy (server.js) ----------
  let bridge = false;
  let busy = false;
  async function postJSON(url, body) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 200000);
    try {
      const r = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal,
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `Server menjawab ${r.status}`);
      return data;
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('Waktu habis menunggu agen.');
      if (e instanceof TypeError) throw new Error('Server lokal tidak terhubung. Jalankan: node server.js');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  async function checkBridge() {
    const el = $('bridge-status');
    const goLocal = (info) => {
      bridge = false;
      el.className = 'hint';
      el.textContent = info;
      $('btn-draw').disabled = true;
      const brain = $('brain');
      const claudeOpt = brain.querySelector('option[value="claude"]');
      if (claudeOpt) claudeOpt.disabled = true;
      brain.value = 'local';
    };
    const isLocal = /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(location.hostname);
    if (location.protocol === 'file:' || !isLocal) {
      goLocal('Mode statis: gerakan disusun agen lokal di browser. Claude & agy hanya tersedia lewat server lokal.');
      return;
    }
    try {
      // Hanya server.js yang mengirim CSP ini; server statis biasa tidak pernah ditembak /api/status.
      const probe = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' });
      const csp = probe.headers.get('content-security-policy') || '';
      if (!probe.ok || !csp.includes("connect-src 'self'")) throw new Error('bukan server.js');
      const r = await fetch('/api/status');
      if (!r.ok) return goLocal('Mode statis: agen lokal aktif di browser. Claude & agy tidak tersedia tanpa server lokal.');
      const st = await r.json();
      bridge = !!(st.claude || st.agy);
      if (bridge) {
        el.className = 'hint ok';
        el.innerHTML = `Terhubung: ${st.claude ? `<span class="badge claude">Claude</span> (${escHtml(st.claudeModel)})` : ''} ${st.agy ? '<span class="badge agy">agy</span>' : ''}`;
        $('btn-draw').disabled = !st.agy;
        if (!st.agy) $('pose-status').textContent = 'agy tidak ditemukan di PC ini.';
        return;
      }
    } catch (e) { /* server.js tidak jalan */ }
    goLocal('Mode statis: agen lokal aktif di browser. Claude & agy tidak tersedia tanpa server lokal.');
  }

  function setBusy(on) {
    busy = on;
    $('btn-go').disabled = on;
    $('btn-go').textContent = on ? '⏳ Claude menyusun kombo…' : '⚡ Buat gerakan';
  }

  async function runClaude(prompt) {
    setBusy(true);
    const t0 = Date.now();
    writeLog([
      '<div class="head"><span class="badge claude">Claude</span> sedang menyusun gerakan berdamage…</div>',
      '<span class="muted"><span class="spin"></span>Biasanya 10–60 detik. Mulai dari pose kuda-kuda yang kamu gambar.</span>',
    ]);
    try {
      const r = await postJSON('/api/motion', { prompt, start: SM.toAbs(editor.getPose()) });
      plan = {
        source: 'claude',
        reply: r,
        steps: [{ keys: r.keyframes, label: 'Claude', notes: [], opts: { count: 1, speed: 1, height: 1, dist: 1, dir: 1, facing: 0 } }],
      };
      const anim = SM.compile(editor.getPose(), plan.steps);
      player.setAnim(anim, { autoplay: true });
      updateFxBadge();
      const fxTotal = player.state.combat ? player.state.combat.events.length : 0;
      const lines = ['<div class="head"><span class="badge claude">Claude</span> 📋 Rencana koreografi:</div>'];
      if (r.plan.length) lines.push('<ol>' + r.plan.map((p) => `<li>${escHtml(p)}</li>`).join('') + '</ol>');
      lines.push(`<span class="ok">✓ ${r.keyframes.length} keyframe · ⚡ ${fxTotal} efek benturan · ${anim.duration.toFixed(1)} d (${((Date.now() - t0) / 1000).toFixed(0)} d proses).</span>`);
      writeLog(lines);
    } catch (e) {
      writeLog([`<span class="warn">✗ ${escHtml(e.message)}</span>`, '<span class="muted">Coba lagi, atau ganti otak gerak ke “Lokal”.</span>']);
    } finally {
      setBusy(false);
    }
  }

  async function drawWithAgy() {
    const text = $('pose-prompt').value.trim();
    const el = $('pose-status');
    if (!text) { el.className = 'hint warn'; el.textContent = 'Tulis dulu pose yang mau digambar.'; return; }
    if (!bridge) { el.className = 'hint'; el.textContent = 'Mode statis: gambar pose dengan agy hanya tersedia lewat server lokal.'; return; }
    $('btn-draw').disabled = true;
    el.className = 'hint';
    el.innerHTML = '<span class="spin"></span>agy sedang menggambar pose tempur…';
    try {
      const r = await postJSON('/api/pose', { prompt: text, current: SM.toAbs(editor.getPose()) });
      editor.setPose(SM.fromAbs(r.pose));
      el.className = 'hint ok';
      el.textContent = `✓ ${r.note || 'Pose selesai digambar.'} (${r.seconds} d) · bisa dirapikan dengan menyeret sendi.`;
    } catch (e) {
      el.className = 'hint warn';
      el.textContent = `✗ ${e.message}`;
    } finally {
      $('btn-draw').disabled = false;
    }
  }

  let demoLoopOff = false; // demo mematikan "Ulang"; dikembalikan saat pengguna menjalankan perintah sendiri
  function runAgent(options = {}) {
    const autoplay = options.autoplay !== false;
    const demo = !!options.demo;
    const prompt = $('prompt').value.trim();
    if (!demo) save();
    if (busy) return;
    if (!demo && demoLoopOff) {
      demoLoopOff = false;
      $('loop').checked = true;
      player.state.loop = true;
    }
    if (!prompt) {
      writeLog(['<span class="warn">Tulis dulu perintahnya, misalnya “pukul 3 kali lalu tendangan terbang”.</span>']);
      return;
    }
    if ($('brain').value === 'claude' && bridge) { runClaude(prompt); return; }
    const result = SM.plan(prompt);
    const lines = [demo
      ? '<div class="head">🎬 Demo otomatis (agen lokal)…</div>'
      : '<div class="head">🧠 Menyusun kombo lokal…</div>'];
    lines.push('<span class="muted">Mulai dari pose kuda-kuda di kiri + mesin VFX anime aktif.</span>');
    result.info.forEach((t) => lines.push(`<span class="muted">${escHtml(t)}</span>`));
    if (!result.steps.length) {
      result.unknown.forEach((u) => lines.push(`<span class="warn">✗ Belum paham: “${escHtml(u)}”</span>`));
      lines.push('<span class="warn">Tidak ada gerakan yang kukenali. Buka “Gerakan yang dipahami agen lokal” di bawah untuk daftar kata kuncinya.</span>');
      writeLog(lines);
      return;
    }
    plan = result;
    const anim = SM.compile(editor.getPose(), plan.steps);
    if (demo) {
      $('loop').checked = false;
      player.state.loop = false;
      demoLoopOff = true;
    }
    player.setAnim(anim, { autoplay });
    updateFxBadge();
    const fxTotal = player.state.combat ? player.state.combat.events.length : 0;
    lines.push('<div class="head">📋 Rencana koreografi:</div>' +
      '<ol>' + plan.steps.map((s, i) => {
        const sp = anim.spans[i];
        return `<li>${escHtml(SM.describeStep(s))} <span class="muted">· ${(sp.end - sp.start).toFixed(1)} d</span></li>`;
      }).join('') + '</ol>');
    result.unknown.forEach((u) => lines.push(`<span class="warn">⚠ Dilewati, belum paham: “${escHtml(u)}”</span>`));
    lines.push(`<span class="ok">✓ ${anim.keys.length} keyframe · ⚡ ${fxTotal} efek benturan · total ${anim.duration.toFixed(1)} d. ${autoplay ? 'Memutar…' : 'Siap diputar.'}</span>`);
    writeLog(lines);
  }

  // ---------- UI ----------
  const preset = $('preset');
  preset.innerHTML = '<option value="">— pilih —</option>' + SM.PRESETS.map((p) => `<option value="${p.id}">${p.label}</option>`).join('');
  preset.addEventListener('change', () => {
    const p = presetById(preset.value);
    if (p) editor.setPose(SM.fromAbs(p.abs));
    preset.value = '';
  });

  const themeSel = $('theme');
  themeSel.innerHTML = Object.values(SM.THEMES).map((t) => `<option value="${t.id}">${t.label}</option>`).join('');
  themeSel.value = initTheme;
  player.state.theme = initTheme;
  themeSel.addEventListener('change', () => {
    player.state.theme = themeSel.value;
    editor.setTheme(themeSel.value);
    save();
  });

  $('btn-mirror').addEventListener('click', () => editor.mirror());
  $('btn-undo').addEventListener('click', () => editor.undo());

  $('chips').innerHTML = EXAMPLES.map((e) => `<button type="button">${escHtml(e)}</button>`).join('');
  $('chips').addEventListener('click', (e) => {
    if (e.target.tagName !== 'BUTTON') return;
    $('prompt').value = e.target.textContent;
    runAgent();
  });
  $('btn-go').addEventListener('click', () => runAgent());
  $('prompt').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); runAgent(); }
  });
  $('prompt').addEventListener('input', save);

  $('motion-list').innerHTML = SM.MOTIONS.map((m) =>
    `<li><b>${m.label}</b> — ${m.keywords.slice(0, 3).map(escHtml).join(', ')}</li>`).join('');

  $('btn-play').addEventListener('click', () => player.toggle());
  let scrubbing = false;
  $('scrub').addEventListener('input', () => {
    scrubbing = true;
    player.pause();
    const st = player.state;
    if (st.anim) player.seek((+$('scrub').value / 1000) * st.anim.duration);
  });
  $('scrub').addEventListener('change', () => { scrubbing = false; });
  $('speed').addEventListener('change', () => { player.state.speed = +$('speed').value; });
  $('loop').addEventListener('change', () => { demoLoopOff = false; player.state.loop = $('loop').checked; });

  $('fx').checked = saved.fx !== undefined ? !!saved.fx : true;
  $('impact').checked = saved.impact !== undefined ? !!saved.impact : true;
  $('headband').checked = initHeadband;
  $('trail').checked = saved.trail !== undefined ? !!saved.trail : true;

  player.state.fx = $('fx').checked;
  player.state.impactFrames = $('impact').checked;
  player.state.headband = $('headband').checked;
  player.state.trail = $('trail').checked;

  $('fx').addEventListener('change', () => { player.state.fx = $('fx').checked; save(); });
  $('impact').addEventListener('change', () => { player.state.impactFrames = $('impact').checked; save(); });
  $('headband').addEventListener('change', () => {
    player.state.headband = $('headband').checked;
    editor.setHeadband($('headband').checked);
    save();
  });
  $('trail').addEventListener('change', () => { player.state.trail = $('trail').checked; save(); });

  $('btn-grab').addEventListener('click', () => {
    const fr = player.frame();
    if (fr) editor.setPose(fr.pose);
  });

  const download = (blob, name) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  $('btn-video').addEventListener('click', () => {
    const btn = $('btn-video');
    const ok = player.record((blob) => {
      download(blob, 'stickman-combat.webm');
      btn.disabled = false;
      btn.textContent = '⏺ Rekam video';
    });
    if (ok) { btn.disabled = true; btn.textContent = '⏺ Merekam…'; }
    else if (!plan) writeLog(['<span class="warn">Buat gerakan dulu sebelum merekam video.</span>']);
  });

  $('btn-json').addEventListener('click', () => {
    const st = player.state;
    if (!st.anim || !plan) { writeLog(['<span class="warn">Belum ada animasi untuk disimpan.</span>']); return; }
    const deg = (p) => Object.fromEntries(SM.ANGLE_KEYS.map((k) => [k, +(p[k] * 180 / Math.PI).toFixed(2)]));
    const data = {
      app: 'Stickman Combat Studio',
      prompt: $('prompt').value,
      note: 'Sudut dalam derajat, relatif (lihat js/skeleton.js). x = maju, h = tinggi lompatan, f = arah hadap, fx = efek benturan anime.',
      agent: plan.source === 'claude' ? 'claude' : 'lokal',
      plan: plan.source === 'claude' ? plan.reply.plan : undefined,
      steps: plan.steps.map((s) => ({ motion: s.motion || 'claude', count: s.opts.count, notes: s.notes })),
      duration: +st.anim.duration.toFixed(3),
      keyframes: st.anim.keys.map((k) => ({
        time: +k.time.toFixed(3), x: +k.x.toFixed(1), h: +k.h.toFixed(1), f: k.f,
        pose: deg(k.pose), fx: k.fx || undefined,
      })),
    };
    download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'stickman-combat.json');
  });

  document.addEventListener('keydown', (e) => {
    const typing = /^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); editor.undo(); }
    else if (e.code === 'Space' && !typing) { e.preventDefault(); player.toggle(); }
  });

  $('btn-draw').addEventListener('click', drawWithAgy);
  $('pose-prompt').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); drawWithAgy(); } });
  $('brain').addEventListener('change', save);

  // ---------- mulai ----------
  if (saved.brain === 'local' || params.get('brain') === 'local') $('brain').value = 'local';
  $('prompt').value = params.get('prompt') || saved.prompt || '';
  checkBridge();
  rebuild(false);
  if (params.get('prompt')) {
    runAgent();
    if (params.has('t')) { player.pause(); player.seek(+params.get('t')); }
  } else if (!saved.prompt && !params.has('pose')) {
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('prompt').value = 'kumpul tenaga lalu dash dan pukulan super';
    runAgent({ autoplay: !reduceMotion, demo: true });
  }
})();
