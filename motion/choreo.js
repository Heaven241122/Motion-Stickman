/* Koreografi pertarungan untuk Claude: wilayah Claude (motion).
 * Berisi system prompt, JSON schema, dan pembersih/validasi jawaban.
 * Dipakai server.js untuk endpoint /api/choreo.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Muat rig + pustaka jurus dari kode browser yang sama (satu sumber kebenaran).
const sandbox = { Math, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const f of ['skeleton.js', 'motions.js', 'fight.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
}
const SM = sandbox.SM;
const ANGLES = SM.ANGLE_KEYS.slice();
const POSE_NAMES = Object.keys(SM.FIGHT_LIB);
const EASES = ['snap', 'whip', 'in', 'smooth', 'inout', 'linear'];
const FX_TYPES = ['hit', 'shake', 'flash', 'dust', 'dash', 'charge', 'burst', 'slam'];
const LIMBS = ['handL', 'handR', 'footL', 'footR', 'elbowL', 'elbowR', 'kneeL', 'kneeR', 'head'];
const PARTS = ['head', 'chest', 'hip', 'legs'];

const RIG = `RIG (side view). Angles are ABSOLUTE screen directions in degrees for a fighter FACING RIGHT:
0 = forward, 90 = down, -90 = up, 180 = backward. Bones: torso 58 (hip->neck), head r13, upper arm 32, forearm 30,
thigh 42, shin 44. Fields: torso (hip->neck, upright -90), head, uaL/uaR (shoulder->elbow), faL/faR (elbow->hand),
thL/thR (hip->knee), shL/shR (knee->foot). L = far limb, R = near limb. Knees bend so the foot goes back; elbows bend so
the hand comes forward/up. The app mirrors everything for a fighter facing left, so ALWAYS think "facing right".`;

const SYSTEM = `You are the fight choreographer and motion director of a stickman fight animation app.
Target look: the fast, fluid, hard-hitting stickman fight animations popular on YouTube. Readable silhouettes,
explosive strikes, real reactions, constant motion. Output ONLY the JSON object required by the schema.

WORLD: side view, floor at y = 0, x grows to the right; a fighter's x is its hip. face = 1 (looks right) or -1 (looks left).
"Forward" always means the way the fighter faces: dx > 0 moves forward, dx < 0 moves backward (knockback, retreat).

${RIG}

POSE LIBRARY. Use "pose": {"name": "..."}; optionally "angles" to override single joints, "rotate" to spin the whole
body (flips), "mirror": true to swap near/far limbs (other hand / switch stance):
${SM.FIGHT_LIB_TEXT()}

TIMELINE = "beats". Each beat has: t (seconds to reach the new state), ease, optional slowmo (0.2-1), "moves" for the
fighters that change, and optional fx. A fighter not listed holds still (same pose, place, height), so in a fight list
BOTH fighters in almost every beat.
- move.dx: forward distance during this beat. move.x: absolute x instead of dx. move.h: height above the floor at the
  END of the beat (0 = grounded). Give h on every beat while airborne; the app makes rising decelerate and falling accelerate.
- ease: "snap" = explosive start, decelerates into the pose (strikes, reactions); "whip" = snap with a little overshoot
  (kicks, big punches); "in" = accelerating (wind-ups, falling); "smooth" = flowing through the key without stopping
  (footwork, recoveries, chained moves); "inout"; "linear". move.ease overrides the beat ease for one fighter.
- fx hit: {"type":"hit","by":"A","on":"B","limb":"handR|handL|footR|footL|elbowR|kneeR|head","part":"head|chest|hip|legs","power":1|2|3}
  Put it on the beat where the strike reaches full extension (the contact moment). The app moves the attacker so the
  fist/foot exactly touches the target, freezes both for a hit-stop, and draws the impact (power 3 also flashes the screen).
- other fx: {"type":"dash","by":id} {"type":"charge","by":id} {"type":"burst","by":id} {"type":"slam","by":id}
  {"type":"shake","power":n} {"type":"dust","on":id}. Landings from a jump get dust automatically.

CHOREOGRAPHY RULES (this is what makes it look like a real stickman fight video):
1. Timing contrast. Wind-up 0.08-0.16 s (ease "in") -> strike 0.04-0.08 s ("snap"/"whip") with the hit fx -> reaction of
   the target in that SAME beat (it snaps into hit_head / hit_body / launched) -> recovery 0.15-0.35 s ("smooth").
   Strikes are never slow. Fast exchanges, then short breathers (0.3-0.6 s of guard bouncing).
2. The defender is never a statue. During every strike beat the other fighter blocks, dodges (dodge_back, duck), counters,
   or gets hit. Light hit: dx -10..-35. Heavy hit: launched with h 30-90 and dx -60..-170, then fall_back (h lower),
   then lying (h 0), later kneel -> guard to get up.
3. Spacing (hip to hip): punches 70-95, kicks 95-125, high/side kick 110-135. Close the distance with dx on the wind-up
   or with a dash. The app fixes exact contact, but keep spacing roughly right so nobody slides far.
4. Flow and variety: chain combos of 2-5 strikes (jab, cross, hook, uppercut, knee, kicks), blocks, dodges, counters,
   at least one aerial attack (jump_crouch -> flying_kick with h 50-90, or a flip), a knockdown and a get-up. Alternate
   who has the upper hand. Every strike uses the matching limb in the hit fx (jab = handL, cross/hook/uppercut = handR,
   most kicks = footR, spin_kick = footL, knee = kneeR, elbow = elbowR).
5. Life. Idle fighters bounce: alternate guard and guard_low every 0.2-0.3 s with "smooth". Step in/out with small dx.
6. Drama. One or two climactic beats use slowmo 0.25-0.4 and power 3. Charge/burst fx before a finisher if it fits.
7. Flips: while airborne use tuck with rotate -90, -180, -270, -360 on consecutive beats (backflip) or +90..+360
   (front flip); never more than 150 degrees of rotation change in one beat.
8. Fighters face each other unless one jumps over the other or turns around (then set face). After passing each other,
   turn them to face again.
9. Length: a fight is 8-15 s (60-160 beats) unless the user says otherwise; a single move 1.5-5 s. Max 220 beats.
   Respect counts and lengths the user gives.
10. One character requested -> use only fighter A. Fighter A starts from the user's drawn START POSE at x 0 facing
   right; put B at x 110 facing left unless the user says otherwise. Up to 4 fighters.
11. Impossible actions (energy blasts, teleport, flying) -> approximate with poses, h, dx and charge/burst/dash fx.
"title": short Indonesian title. "plan": 3-8 short Indonesian lines summarizing the choreography.

EXAMPLE (format only, a fight needs many more beats):
{"title":"Jab-cross dibalas tendangan","plan":["A membuka dengan jab-cross","B menangkis lalu membalas tendangan samping"],
"fighters":[{"id":"A","x":0,"face":1},{"id":"B","x":110,"face":-1,"pose":"guard"}],
"beats":[
{"t":0.22,"ease":"smooth","moves":[{"fighter":"A","pose":{"name":"guard"}},{"fighter":"B","pose":{"name":"guard_low"}}]},
{"t":0.1,"ease":"in","moves":[{"fighter":"A","pose":{"name":"guard_low"},"dx":12}]},
{"t":0.06,"ease":"snap","moves":[{"fighter":"A","pose":{"name":"jab"},"dx":8},{"fighter":"B","pose":{"name":"hit_head"},"dx":-14}],
 "fx":[{"type":"hit","by":"A","on":"B","limb":"handL","part":"head","power":1}]},
{"t":0.07,"ease":"whip","moves":[{"fighter":"A","pose":{"name":"cross"},"dx":6},{"fighter":"B","pose":{"name":"block_high"},"dx":-8}],
 "fx":[{"type":"hit","by":"A","on":"B","limb":"handR","part":"head","power":1}]},
{"t":0.12,"ease":"in","moves":[{"fighter":"A","pose":{"name":"guard"},"dx":-6},{"fighter":"B","pose":{"name":"kick_chamber"}}]},
{"t":0.07,"ease":"whip","moves":[{"fighter":"B","pose":{"name":"side_kick"},"dx":10},{"fighter":"A","pose":{"name":"hit_body"},"dx":-30}],
 "fx":[{"type":"hit","by":"B","on":"A","limb":"footR","part":"chest","power":2}]}
]}`;

const poseSpecSchema = {
  type: 'object',
  properties: {
    name: { type: 'string', enum: POSE_NAMES },
    angles: { type: 'object', properties: Object.fromEntries(ANGLES.map((k) => [k, { type: 'number' }])) },
    rotate: { type: 'number' },
    mirror: { type: 'boolean' },
  },
};

const SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    plan: { type: 'array', items: { type: 'string' } },
    fighters: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' }, name: { type: 'string' }, x: { type: 'number' },
          face: { type: 'number' }, pose: { type: 'string', enum: POSE_NAMES },
        },
        required: ['id'],
      },
    },
    beats: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          t: { type: 'number' },
          ease: { type: 'string', enum: EASES },
          slowmo: { type: 'number' },
          label: { type: 'string' },
          moves: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                fighter: { type: 'string' }, pose: poseSpecSchema, dx: { type: 'number' }, x: { type: 'number' },
                h: { type: 'number' }, face: { type: 'number' }, ease: { type: 'string', enum: EASES },
              },
              required: ['fighter'],
            },
          },
          fx: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                type: { type: 'string', enum: FX_TYPES }, by: { type: 'string' }, on: { type: 'string' },
                limb: { type: 'string', enum: LIMBS }, part: { type: 'string', enum: PARTS }, power: { type: 'number' },
              },
              required: ['type'],
            },
          },
        },
        required: ['t', 'moves'],
      },
    },
  },
  required: ['title', 'plan', 'fighters', 'beats'],
};

// ---------- validasi ----------
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi, d) => (isNum(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d);
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const pick = (v, list) => (list.includes(v) ? v : undefined);

function cleanPoseSpec(p) {
  if (typeof p === 'string') p = { name: p };
  if (!p || typeof p !== 'object') return undefined;
  const o = {};
  if (POSE_NAMES.includes(p.name)) o.name = p.name;
  if (p.angles && typeof p.angles === 'object') {
    const a = {};
    for (const k of ANGLES) if (isNum(+p.angles[k]) && p.angles[k] !== null) a[k] = Math.max(-720, Math.min(720, +p.angles[k]));
    if (Object.keys(a).length) o.angles = a;
  }
  if (isNum(+p.rotate) && p.rotate) o.rotate = Math.max(-1080, Math.min(1080, +p.rotate));
  if (p.mirror === true) o.mirror = true;
  return Object.keys(o).length ? o : undefined;
}

function clean(data) {
  if (!data || typeof data !== 'object') throw new Error('Jawaban koreografi kosong.');
  const fighters = (Array.isArray(data.fighters) ? data.fighters : []).slice(0, 4).map((f, i) => ({
    id: str(f.id || String.fromCharCode(65 + i), 24),
    name: f.name ? str(f.name, 40) : undefined,
    x: clamp(f.x, -2000, 2000, i * 110),
    face: f.face === -1 || f.face === 1 ? f.face : i % 2 ? -1 : 1,
    pose: pick(f.pose, POSE_NAMES),
  }));
  if (!fighters.length) fighters.push({ id: 'A', x: 0, face: 1 });
  const ids = new Set(fighters.map((f) => f.id));
  const beats = (Array.isArray(data.beats) ? data.beats : []).slice(0, 220).map((b) => ({
    t: clamp(b.t, 0.02, 4, 0.2),
    ease: pick(b.ease, EASES) || 'smooth',
    slowmo: clamp(b.slowmo, 0.1, 1, 1),
    label: b.label ? str(b.label, 60) : undefined,
    moves: (Array.isArray(b.moves) ? b.moves : []).slice(0, 4).filter((m) => m && ids.has(String(m.fighter))).map((m) => ({
      fighter: String(m.fighter),
      pose: cleanPoseSpec(m.pose),
      dx: clamp(m.dx, -400, 400, 0),
      x: isNum(m.x) ? clamp(m.x, -3000, 3000, 0) : undefined,
      h: clamp(m.h, 0, 600, 0),
      face: m.face === -1 || m.face === 1 ? m.face : undefined,
      ease: pick(m.ease, EASES),
    })),
    fx: (Array.isArray(b.fx) ? b.fx : []).slice(0, 6).filter((f) => f && FX_TYPES.includes(f.type)).map((f) => ({
      type: f.type,
      by: ids.has(String(f.by)) ? String(f.by) : undefined,
      on: ids.has(String(f.on)) ? String(f.on) : undefined,
      limb: pick(f.limb, LIMBS),
      part: pick(f.part, PARTS),
      power: clamp(f.power, 1, 3, 2),
    })),
  }));
  if (!beats.length) throw new Error('Claude tidak menghasilkan beat gerakan.');
  return {
    title: str(data.title, 80),
    plan: (Array.isArray(data.plan) ? data.plan : []).slice(0, 8).map((s) => str(s, 200)),
    fighters,
    beats,
  };
}

function userMessage(prompt, startAbs) {
  return `START POSE of fighter A (absolute degrees): ${JSON.stringify(startAbs || SM.FIGHT_LIB.guard.pose)}\n\nREQUEST: ${prompt}`;
}

module.exports = { SYSTEM, SCHEMA, clean, userMessage, SM };
