#!/usr/bin/env node
/* Jembatan lokal: menyajikan aplikasi + meneruskan prompt ke CLI agen yang sudah login di PC ini.
 *   Claude Code (`claude`)  -> menyusun gerakan (keyframe)
 *   Antigravity (`agy`)     -> menggambar pose awal dari teks
 * Tanpa API key & tanpa dependensi. Hanya bisa diakses dari komputer ini (127.0.0.1).
 *
 * Jalankan:  node server.js     lalu buka  http://127.0.0.1:5173
 */
'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const PORT = +process.env.PORT || 5173;
const HOST = '127.0.0.1';
const ROOT = __dirname;
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'sonnet';
const AGY_MODEL = process.env.AGY_MODEL || '';
const TIMEOUT_MS = 180000;
// Folder kerja kosong untuk agen, supaya mereka tidak melihat file apa pun.
const WORKDIR = fs.mkdtempSync(path.join(os.tmpdir(), 'stickman-agent-'));

const ANGLES = ['torso', 'head', 'uaL', 'faL', 'uaR', 'faR', 'thL', 'shL', 'thR', 'shR'];
const poseSchema = {
  type: 'object',
  properties: Object.fromEntries(ANGLES.map((k) => [k, { type: 'number' }])),
  required: ANGLES,
};

const RIG = `
STICKMAN RIG (2D, side view, character faces RIGHT / moves right).
All angles are ABSOLUTE directions in degrees on screen: 0 = forward (right), 90 = straight down,
-90 = straight up, 180 or -180 = backward (left). Positive = clockwise on screen.
Bones: torso 58 (from hip up to neck), head radius 13 on a neck of 8, upper arm 32, forearm 30, thigh 42, shin 44.
Pose fields (each is the absolute direction of that bone):
  torso: hip -> neck   (upright = -90, leaning forward = toward 0, leaning back = toward -180)
  head : neck -> head center (usually close to torso)
  uaL/uaR: shoulder(neck) -> elbow;  faL/faR: elbow -> hand
  thL/thR: hip -> knee;              shL/shR: knee -> foot
L = far side limb (behind, away from camera), R = near side limb.
Knees bend so the foot goes BACK relative to the thigh (shin angle > thigh angle when standing);
elbows bend so the hand goes FORWARD/UP (forearm angle < upper-arm angle).
Reference poses:
  standing  {"torso":-90,"head":-90,"uaL":96,"faL":92,"uaR":84,"faR":78,"thL":94,"shL":92,"thR":86,"shR":88}
  deep squat{"torso":-68,"head":-75,"uaL":72,"faL":62,"uaR":66,"faR":52,"thL":-10,"shL":112,"thR":-18,"shR":108}
  jump prep {"torso":-62,"head":-70,"uaL":150,"faL":160,"uaR":145,"faR":155,"thL":32,"shL":122,"thR":26,"shR":118}
  in the air, arms up {"torso":-86,"head":-86,"uaL":-62,"faL":-70,"uaR":-48,"faR":-55,"thL":96,"shL":100,"thR":88,"shR":95}
  frog crouch, hands on floor {"torso":-35,"head":-45,"uaL":78,"faL":96,"uaR":72,"faR":94,"thL":-8,"shL":112,"thR":-14,"shR":110}
  tucked ball {"torso":-90,"head":-75,"uaL":-10,"faL":40,"uaR":-15,"faR":35,"thL":-60,"shL":95,"thR":-55,"shR":100}
  plank {"torso":-26,"head":-15,"uaL":90,"faL":90,"uaR":88,"faR":88,"thL":154,"shL":154,"thR":155,"shR":155}
  walking contact {"torso":-87,"head":-88,"uaL":65,"faL":45,"uaR":118,"faR":108,"thL":112,"shL":118,"thR":68,"shR":78}
To rotate the WHOLE body (e.g. a flip) add the same offset to every angle. Backflip = offsets -90,-180,-270,-360
over successive keys; frontflip = +90,+180,+270,+360. Never change torso by more than 170 degrees between two keys.
`;

const MOTION_SYSTEM = `You are the anime combat motion director (Claude) collaborating with Antigravity's anime VFX renderer in Stickman Motion Studio.
You turn the user's request (often in Indonesian) into powerful, high-impact keyframes. Output ONLY the JSON object required by the schema.
${RIG}
KEYFRAME SEMANTICS
- The animation starts from the user's drawn START POSE (given). Your first keyframe is the first new pose.
- t  = seconds to move from the previous key to this key (typically 0.05-0.6).
- h  = height of the body above the floor at this key (0 = touching floor). The app automatically puts the lowest
       body point on the floor, then lifts it by h. Use h for jumps/flying (peak 40-160, higher for flying).
- dx = distance moved forward (right) during this segment; negative = backward. A walking step is ~25, a combat dash ~100.
- Between keys the app eases angles smoothly; rising h decelerates, falling h accelerates (natural arcs).
- fx (OPTIONAL) = trigger Antigravity's anime VFX ("DUAR!" shockwaves, impact frames, camera shake, hitstop, cracks, speedlines) on this keyframe:
    { "type": "punch"|"kick"|"heavy"|"slam"|"dash"|"charge"|"burst", "power": 0.3..1.2, "limb": "handR"|"handL"|"footR"|"footL"|"head"|"hip"|"ground" }
  Use "heavy"/"slam"/"burst" on climactic hits so the renderer fires anime B&W/Red impact frames and hitstop!
GOOD HIGH-DAMAGE ANIME COMBAT ANIMATION
- Sell weight & damage with anime timing: deep anticipation/wind-up (0.18-0.30s) -> explosive snap strike (0.05-0.09s, with large torso lean & forward dx) -> brief impact hold (0.08-0.14s repeating the strike pose) -> sharp follow-through & combat stance recovery.
- Lean the torso aggressively into punches/kicks/dashes; pull the opposite arm back for torque.
- Keep it physically grounded: feet on floor unless airborne, natural joint bends.
- Repeat cycles for counts ("3 kali" = 3 times). Typical total length 1.5-8 s, max 120 keys.
- If the request is impossible for a real person (flying, teleporting, meteor kick), animate it boldly with poses, h, dx, and fx.
- "plan": 2-6 short steps in Indonesian describing what you animate.`;

const FX_TYPES = ['punch', 'kick', 'heavy', 'slam', 'dash', 'charge', 'burst'];
const FX_LIMBS = ['handR', 'handL', 'footR', 'footL', 'head', 'hip', 'ground'];
const fxSchema = {
  type: 'object',
  properties: {
    type: { type: 'string', enum: FX_TYPES },
    power: { type: 'number' },
    limb: { type: 'string', enum: FX_LIMBS },
  },
  required: ['type'],
};

const motionSchema = {
  type: 'object',
  properties: {
    plan: { type: 'array', items: { type: 'string' } },
    keyframes: {
      type: 'array',
      items: {
        type: 'object',
        properties: { label: { type: 'string' }, t: { type: 'number' }, h: { type: 'number' }, dx: { type: 'number' }, pose: poseSchema, fx: fxSchema },
        required: ['t', 'h', 'dx', 'pose'],
      },
    },
  },
  required: ['plan', 'keyframes'],
};

const POSE_SYSTEM = `You draw dynamic stickman combat & action poses for an anime animation studio. Turn the user's description (often Indonesian)
into ONE expressive, silhouette-clear static pose. Output ONLY the JSON object required by the schema. Do not use any tools.
${RIG}
Make the pose balanced, anatomically natural, and dynamic (strong line of action for martial arts/action stances). "note" = one short Indonesian sentence describing the pose.`;

const poseOutSchema = {
  type: 'object',
  properties: { note: { type: 'string' }, pose: poseSchema },
  required: ['note', 'pose'],
};

// ---------- menjalankan CLI ----------
function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: WORKDIR, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => { child.kill('SIGTERM'); reject(new Error('Agen terlalu lama menjawab (batas 3 menit).')); }, TIMEOUT_MS);
    child.stdout.on('data', (d) => { out += d; if (out.length > 5e6) child.kill('SIGTERM'); });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => { clearTimeout(timer); reject(new Error(`Tidak bisa menjalankan "${cmd}": ${e.message}`)); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 && !out) return reject(new Error(`"${cmd}" keluar dengan kode ${code}: ${err.trim().slice(0, 400)}`));
      resolve(out);
    });
  });
}

function parseJsonLoose(s) {
  if (s && typeof s === 'object') return s;
  if (typeof s !== 'string') return null;
  try { return JSON.parse(s); } catch (e) { /* lanjut */ }
  const m = s.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch (e) { /* gagal */ } }
  return null;
}

async function askClaude(system, user, schema) {
  const out = await run('claude', [
    '-p', user,
    '--system-prompt', system,
    '--tools', '',               // tanpa alat: tidak bisa baca/tulis file atau menjalankan perintah
    '--strict-mcp-config',       // tanpa server MCP
    '--setting-sources', '',
    '--no-session-persistence',
    '--output-format', 'json',
    '--json-schema', JSON.stringify(schema),
    '--model', CLAUDE_MODEL,
  ]);
  const env = parseJsonLoose(out);
  if (!env) throw new Error('Jawaban Claude tidak bisa dibaca.');
  if (env.is_error) throw new Error(`Claude: ${String(env.result || 'error').slice(0, 300)}`);
  const data = parseJsonLoose(env.structured_output) || parseJsonLoose(env.result);
  if (!data) throw new Error('Claude tidak mengembalikan JSON yang valid.');
  return data;
}

async function askAgy(system, user, schema) {
  const args = [
    '--sandbox',
    '--disable-slash-commands',
    '--output-format', 'json',
    '--json-schema', JSON.stringify(schema),
  ];
  if (AGY_MODEL) args.push('--model', AGY_MODEL);
  args.push(`-p=${system}\n\nUSER REQUEST:\n${user}`);
  const out = await run('agy', args);
  const env = parseJsonLoose(out);
  if (!env) throw new Error('Jawaban agy tidak bisa dibaca.');
  if (env.status && env.status !== 'SUCCESS') throw new Error(`agy: status ${env.status}`);
  const data = parseJsonLoose(env.structured_output) || parseJsonLoose(env.response);
  if (!data) throw new Error('agy tidak mengembalikan JSON yang valid.');
  return data;
}

// ---------- validasi ----------
const num = (v, lo, hi, def) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : def);
function cleanPose(p) {
  if (!p || typeof p !== 'object') return null;
  const o = {};
  for (const k of ANGLES) {
    if (!Number.isFinite(+p[k])) return null;
    o[k] = Math.max(-1080, Math.min(1080, +p[k]));
  }
  return o;
}
function cleanFx(fx) {
  if (!fx || typeof fx !== 'object') return null;
  const type = String(fx.type || '').toLowerCase();
  if (!FX_TYPES.includes(type)) return null;
  const out = { type, power: num(fx.power, 0.25, 1.25, 0.85) };
  if (fx.limb && FX_LIMBS.includes(String(fx.limb))) out.limb = String(fx.limb);
  return out;
}
function cleanPrompt(s) {
  return String(s || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, 1000);
}

// ---------- endpoint ----------
const busy = { motion: false, pose: false };

async function handleMotion(body) {
  const prompt = cleanPrompt(body.prompt);
  const start = cleanPose(body.start);
  if (!prompt) throw new Error('Prompt kosong.');
  const user = `START POSE: ${JSON.stringify(start || {})}\n\nREQUEST: ${prompt}`;
  const data = await askClaude(MOTION_SYSTEM, user, motionSchema);
  const keys = (Array.isArray(data.keyframes) ? data.keyframes : []).slice(0, 120).map((k) => ({
    label: String(k.label || '').slice(0, 60),
    t: num(k.t, 0.03, 5, 0.3),
    h: num(k.h, 0, 600, 0),
    dx: num(k.dx, -400, 400, 0),
    pose: cleanPose(k.pose),
    fx: cleanFx(k.fx),
  })).filter((k) => k.pose);
  if (!keys.length) throw new Error('Claude tidak menghasilkan keyframe yang valid.');
  const plan = (Array.isArray(data.plan) ? data.plan : []).slice(0, 8).map((s) => String(s).slice(0, 200));
  return { agent: 'claude', model: CLAUDE_MODEL, plan, keyframes: keys };
}

async function handlePose(body) {
  const prompt = cleanPrompt(body.prompt);
  if (!prompt) throw new Error('Deskripsi pose kosong.');
  const cur = cleanPose(body.current);
  const user = `${cur ? 'CURRENT POSE (for reference): ' + JSON.stringify(cur) + '\n' : ''}DRAW THIS POSE: ${prompt}`;
  const data = await askAgy(POSE_SYSTEM, user, poseOutSchema);
  const pose = cleanPose(data.pose);
  if (!pose) throw new Error('agy tidak menghasilkan pose yang valid.');
  return { agent: 'agy', note: String(data.note || '').slice(0, 200), pose };
}

function which(cmd) {
  return (process.env.PATH || '').split(path.delimiter).some((d) => {
    try { fs.accessSync(path.join(d, cmd), fs.constants.X_OK); return true; } catch (e) { return false; }
  });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; media-src blob:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'",
};

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, Object.assign({ 'Content-Type': type, 'Cache-Control': 'no-store' }, SECURITY_HEADERS));
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  // Tolak permintaan dari situs lain / nama host asing (perlindungan DNS rebinding & CSRF).
  const okHost = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
  if (!okHost.has(req.headers.host)) return send(res, 403, { error: 'Host tidak diizinkan.' });
  const origin = req.headers.origin;
  if (origin && !okHost.has(origin.replace(/^https?:\/\//, ''))) return send(res, 403, { error: 'Origin tidak diizinkan.' });

  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === '/api/status' && req.method === 'GET') {
    return send(res, 200, { claude: which('claude'), agy: which('agy'), claudeModel: CLAUDE_MODEL });
  }

  if ((url.pathname === '/api/motion' || url.pathname === '/api/pose') && req.method === 'POST') {
    if (!(req.headers['content-type'] || '').startsWith('application/json')) return send(res, 415, { error: 'Harus JSON.' });
    const kind = url.pathname === '/api/motion' ? 'motion' : 'pose';
    if (busy[kind]) return send(res, 429, { error: 'Agen masih mengerjakan permintaan sebelumnya.' });
    let raw = '';
    req.on('data', (d) => { raw += d; if (raw.length > 64 * 1024) req.destroy(); });
    req.on('end', async () => {
      let body;
      try { body = JSON.parse(raw); } catch (e) { return send(res, 400, { error: 'JSON tidak valid.' }); }
      busy[kind] = true;
      const t0 = Date.now();
      try {
        const result = kind === 'motion' ? await handleMotion(body) : await handlePose(body);
        result.seconds = +((Date.now() - t0) / 1000).toFixed(1);
        console.log(`[${kind}] ok ${result.seconds}s  "${cleanPrompt(body.prompt).slice(0, 60)}"`);
        send(res, 200, result);
      } catch (e) {
        console.log(`[${kind}] gagal: ${e.message}`);
        send(res, 502, { error: e.message });
      } finally {
        busy[kind] = false;
      }
    });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Metode tidak didukung.' });
  // file statis (hanya di dalam folder proyek)
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep) || /(^|[\\/])\./.test(path.relative(ROOT, file)) || file === __filename) {
    return send(res, 404, 'Tidak ditemukan', 'text/plain; charset=utf-8');
  }
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Tidak ditemukan', 'text/plain; charset=utf-8');
    send(res, 200, buf, MIME[path.extname(file)] || 'application/octet-stream');
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Stickman Motion Studio: http://${HOST}:${PORT}`);
  console.log(`  claude: ${which('claude') ? 'siap (model ' + CLAUDE_MODEL + ')' : 'TIDAK ditemukan'}   agy: ${which('agy') ? 'siap' : 'TIDAK ditemukan'}`);
  console.log('  Tekan Ctrl+C untuk berhenti.');
});
const cleanup = () => { try { fs.rmSync(WORKDIR, { recursive: true, force: true }); } catch (e) { /* abaikan */ } process.exit(0); };
process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
