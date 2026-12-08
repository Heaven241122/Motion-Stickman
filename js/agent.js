/* Agen gerak: memahami prompt (Indonesia / Inggris) dan menyusun rencana gerakan.
 * Berjalan sepenuhnya di browser — tanpa server, tanpa API key, tanpa biaya.
 */
(function () {
  'use strict';
  const SM = window.SM;

  const NUM = {
    satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10,
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  };
  const NUM_WORDS = Object.keys(NUM).join('|');
  const COUNT_UNIT = '(?:x|×|kali|times|langkah|steps?|reps?|repetisi|putaran)';

  const FILLER = new Set((
    'karakter ini itu buat bikin buatkan tolong dong ya yang untuk gerak gerakan bergerak geraknya coba ' +
    'stickman stikman stick man orang dia saya aku kamu mau ingin pengen jadi lah sambil dengan secara ' +
    'sedikit agak sangat banget lebih sekali kali posisi pose dari awal terakhir akhir habis setelah lagi ' +
    'make the a an to it do please character him her then and with some little very more lalu kemudian terus'
  ).split(' '));

  const SPLIT = /\s*(?:,|;|\n|(?<!\d)\.(?!\d)|\b(?:lalu|kemudian|terus|setelah itu|habis itu|selanjutnya|lanjut|abis itu|and then|then|after that|dan|and)\b)\s*/;

  // Kata kunci gerakan -> regex dengan batas kata.
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const KW = [];
  for (const m of SM.MOTIONS) {
    for (const kw of m.keywords) KW.push({ m, kw, re: new RegExp('(^|[^a-z])(' + esc(kw) + ')(?=[^a-z]|$)', 'g') });
  }

  function readMods(seg) {
    const o = { count: null, speed: 1, height: 1, dist: 1, dir: 1, facing: 0, far: false, seconds: null };
    const notes = [];
    let m;
    if ((m = seg.match(/(\d+(?:[.,]\d+)?)\s*(?:detik|dtk|sec|secs|seconds?|s)\b/))) {
      o.seconds = Math.min(10, Math.max(0.2, parseFloat(m[1].replace(',', '.'))));
    }
    if ((m = seg.match(new RegExp('(\\d+)\\s*' + COUNT_UNIT + '(?=[^a-z]|$)')))) o.count = +m[1];
    else if ((m = seg.match(new RegExp('\\b(' + NUM_WORDS + ')\\s*' + COUNT_UNIT + '\\b')))) o.count = NUM[m[1]];
    else if (/\b(sekali|once)\b/.test(seg)) o.count = 1;
    else if (/\btwice\b/.test(seg)) o.count = 2;
    else if (/\b(berkali-kali|beberapa kali|berulang-ulang|berulang|repeatedly)\b/.test(seg)) o.count = 3;
    else if (!o.seconds && (m = seg.match(/(?:^|\s)(\d+)(?=\s|$)/))) o.count = +m[1];
    if (o.count != null) o.count = Math.min(12, Math.max(1, o.count));
    o.stepsWord = /\b(langkah|steps?)\b/.test(seg);

    if (/sangat cepat|cepat sekali|cepat banget|super cepat|very fast/.test(seg)) { o.speed = 2; notes.push('sangat cepat'); }
    else if (/slow ?mo(tion)?|gerak lambat|sangat (lambat|pelan)/.test(seg)) { o.speed = 0.35; notes.push('slow motion'); }
    else if (/\b(cepat|kencang|ngebut|fast|quick|quickly)\b/.test(seg)) { o.speed = 1.6; notes.push('cepat'); }
    else if (/\b(lambat|pelan|pelan-pelan|perlahan|santai|slow|slowly)\b/.test(seg)) { o.speed = 0.6; notes.push('pelan'); }

    if (/sangat tinggi|tinggi sekali|tinggi banget|very high/.test(seg)) { o.height = 1.7; notes.push('sangat tinggi'); }
    else if (/\b(tinggi|high|higher)\b/.test(seg)) { o.height = 1.35; notes.push('tinggi'); }
    else if (/\b(rendah|kecil|low|small)\b/.test(seg)) { o.height = 0.65; notes.push('rendah'); }

    if (/sangat jauh|jauh sekali|jauh banget|very far/.test(seg)) { o.dist = 2; o.far = true; notes.push('sangat jauh'); }
    else if (/\b(jauh|far|panjang|long)\b/.test(seg)) { o.dist = 1.5; o.far = true; notes.push('jauh'); }
    else if (/\b(dekat|pendek|short)\b/.test(seg)) { o.dist = 0.6; notes.push('pendek'); }

    if (/\b(mundur|backward|backwards)\b/.test(seg)) { o.dir = -1; notes.push('mundur'); }
    if (/\b(ke kiri|hadap kiri|arah kiri|to the left|left)\b/.test(seg)) { o.facing = -1; notes.push('ke kiri'); }
    else if (/\b(ke kanan|hadap kanan|arah kanan|to the right|right)\b/.test(seg)) { o.facing = 1; notes.push('ke kanan'); }
    return { o, notes };
  }

  function findMotions(seg) {
    const hits = [];
    for (const k of KW) {
      k.re.lastIndex = 0;
      let m;
      while ((m = k.re.exec(seg))) {
        const start = m.index + m[1].length;
        hits.push({ start, end: start + m[2].length, m: k.m, kw: k.kw });
      }
    }
    hits.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
    const out = [];
    let lastEnd = -1;
    for (const h of hits) {
      if (h.start < lastEnd) continue;
      // "dari jongkok", "from squat" = menjelaskan pose awal, bukan perintah gerak
      const before = seg.slice(Math.max(0, h.start - 20), h.start);
      h.isStart = /\b(dari|from)\s+((posisi|pose|keadaan)\s+)?$/.test(before);
      out.push(h);
      lastEnd = h.end;
    }
    return out;
  }

  function leftovers(seg, hits) {
    let s = seg;
    for (const h of hits.slice().reverse()) s = s.slice(0, h.start) + ' ' + s.slice(h.end);
    return s
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w && !FILLER.has(w) && !/^\d/.test(w) && !NUM[w] &&
        !/^(cepat|kencang|ngebut|lambat|pelan|perlahan|santai|tinggi|rendah|jauh|dekat|pendek|panjang|mundur|kiri|kanan|detik|dtk|kali|langkah|x)$/.test(w));
  }

  /** Rencanakan gerakan dari prompt. */
  SM.plan = function (prompt) {
    const text = (prompt || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const steps = [];
    const unknown = [];
    const info = [];
    if (!text) return { steps, unknown, info };
    for (const seg of text.split(SPLIT).filter((s) => s && s.trim())) {
      const hits = findMotions(seg);
      const { o, notes } = readMods(seg);
      // buang gerakan sama yang berurutan dalam satu potongan ("jalan 5 langkah")
      const actions = hits.filter((h, i, arr) => !h.isStart && !(i > 0 && arr[i - 1].m === h.m && !arr[i - 1].isStart));
      for (const h of hits) if (h.isStart) info.push(`"${h.kw}" kubaca sebagai pose awal, jadi aku pakai gambar pose kamu.`);
      if (!actions.length) {
        const rest = leftovers(seg, hits);
        if (rest.length && !hits.length) unknown.push(seg.trim());
        continue;
      }
      for (const h of actions) {
        const opts = Object.assign({}, o);
        let count = o.count == null ? h.m.defCount : o.count;
        if (h.m.id === 'walk' && o.stepsWord && o.count != null) count = Math.max(1, Math.ceil(o.count / 2));
        opts.count = count;
        steps.push({ motion: h.m.id, label: h.m.label, opts, notes, text: seg.trim() });
      }
    }
    return { steps, unknown, info };
  };

  SM.describeStep = function (st) {
    const m = SM.MOTION_BY_ID[st.motion];
    let s = m.label;
    if (st.motion === 'wait') s += ` ${st.opts.seconds || 1} detik`;
    else if (st.opts.count > 1) s += ` ×${st.opts.count}`;
    if (st.notes.length) s += ` (${st.notes.join(', ')})`;
    return s;
  };
})();
