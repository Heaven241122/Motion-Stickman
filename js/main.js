/* Menyambungkan editor (kiri) -> agen (tengah) -> pemutar (kanan). */
(function () {
  'use strict';
  const SM = window.SM;
  const $ = (id) => document.getElementById(id);
  const STORE = 'stickman-studio.v1';

  const EXAMPLES = [
    'lompat kodok 3 kali',
    'berdiri lalu jalan lalu melambai',
    'salto belakang',
    'tendang lalu pukul 3 kali',
    'push up 3 kali',
    'lari jauh, lompat tinggi, hore',
    'joget pelan',
    'jalan ke kiri lalu balik badan dan lompat kodok',
  ];

  // ---------- simpan / muat ----------
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) { saved = {}; }
  const save = () => {
    try { localStorage.setItem(STORE, JSON.stringify({ pose: editor.getPose(), prompt: $('prompt').value })); } catch (e) { /* abaikan */ }
  };

  const params = new URLSearchParams(location.search);
  const presetById = (id) => SM.PRESETS.find((p) => p.id === id);
  let startPose = SM.fromAbs(SM.POSES.CROUCH);
  if (params.get('pose') && presetById(params.get('pose'))) startPose = SM.fromAbs(presetById(params.get('pose')).abs);
  else if (saved.pose && SM.ANGLE_KEYS.every((k) => Number.isFinite(saved.pose[k]))) startPose = saved.pose;

  // ---------- komponen ----------
  let plan = null;
  const editor = SM.Editor($('editor'), {
    pose: startPose,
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

  // Susun ulang animasi dari pose awal + rencana terakhir.
  function rebuild(autoplay = true) {
    const steps = plan ? plan.steps : [];
    player.setAnim(SM.compile(editor.getPose(), steps), { empty: !steps.length, autoplay });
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
      }, i * 110));
    });
  }
  const escHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function runAgent() {
    const prompt = $('prompt').value.trim();
    save();
    if (!prompt) {
      writeLog(['<span class="warn">Tulis dulu perintahnya, misalnya “lompat kodok 3 kali”.</span>']);
      return;
    }
    const result = SM.plan(prompt);
    const lines = ['<div class="head">🧠 Memahami perintah…</div>'];
    lines.push('<span class="muted">Mulai dari pose yang kamu gambar di kiri.</span>');
    result.info.forEach((t) => lines.push(`<span class="muted">${escHtml(t)}</span>`));
    if (!result.steps.length) {
      result.unknown.forEach((u) => lines.push(`<span class="warn">✗ Belum paham: “${escHtml(u)}”</span>`));
      lines.push('<span class="warn">Tidak ada gerakan yang kukenali. Buka “Gerakan yang dipahami agen” di bawah untuk daftar kata kuncinya.</span>');
      writeLog(lines);
      return;
    }
    plan = result;
    const anim = SM.compile(editor.getPose(), plan.steps);
    lines.push('<div class="head">📋 Rencana gerakan:</div>' +
      '<ol>' + plan.steps.map((s, i) => {
        const sp = anim.spans[i];
        return `<li>${escHtml(SM.describeStep(s))} <span class="muted">· ${(sp.end - sp.start).toFixed(1)} d</span></li>`;
      }).join('') + '</ol>');
    result.unknown.forEach((u) => lines.push(`<span class="warn">⚠ Dilewati, belum paham: “${escHtml(u)}”</span>`));
    lines.push(`<span class="ok">✓ ${anim.keys.length} keyframe disusun · total ${anim.duration.toFixed(1)} detik. Memutar…</span>`);
    writeLog(lines);
    player.setAnim(anim, { autoplay: true });
  }

  // ---------- UI ----------
  const preset = $('preset');
  preset.innerHTML = '<option value="">— pilih —</option>' + SM.PRESETS.map((p) => `<option value="${p.id}">${p.label}</option>`).join('');
  preset.addEventListener('change', () => {
    const p = presetById(preset.value);
    if (p) editor.setPose(SM.fromAbs(p.abs));
    preset.value = '';
  });
  $('btn-mirror').addEventListener('click', () => editor.mirror());
  $('btn-undo').addEventListener('click', () => editor.undo());

  $('chips').innerHTML = EXAMPLES.map((e) => `<button type="button">${escHtml(e)}</button>`).join('');
  $('chips').addEventListener('click', (e) => {
    if (e.target.tagName !== 'BUTTON') return;
    $('prompt').value = e.target.textContent;
    runAgent();
  });
  $('btn-go').addEventListener('click', runAgent);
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
  $('loop').addEventListener('change', () => { player.state.loop = $('loop').checked; });
  $('trail').addEventListener('change', () => { player.state.trail = $('trail').checked; });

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
      download(blob, 'stickman-animasi.webm');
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
      app: 'Stickman Motion Studio',
      prompt: $('prompt').value,
      note: 'Sudut dalam derajat, relatif (lihat js/skeleton.js). x = maju, h = tinggi lompatan, f = arah hadap.',
      steps: plan.steps.map((s) => ({ motion: s.motion, count: s.opts.count, notes: s.notes })),
      duration: +st.anim.duration.toFixed(3),
      keyframes: st.anim.keys.map((k) => ({ time: +k.time.toFixed(3), x: +k.x.toFixed(1), h: +k.h.toFixed(1), f: k.f, pose: deg(k.pose) })),
    };
    download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'stickman-animasi.json');
  });

  document.addEventListener('keydown', (e) => {
    const typing = /^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); editor.undo(); }
    else if (e.code === 'Space' && !typing) { e.preventDefault(); player.toggle(); }
  });

  // ---------- mulai ----------
  $('prompt').value = params.get('prompt') || saved.prompt || '';
  rebuild(false);
  if (params.get('prompt')) {
    runAgent();
    if (params.has('t')) { player.pause(); player.seek(+params.get('t')); }
  }
})();
