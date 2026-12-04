// DashGeo online levels: a Cloudflare Worker with a D1 database.
// No secrets live in this file. They are set in Cloudflare (see README.md in this folder):
//   IP_SALT      random text, used to scramble visitors' addresses
//   ADMIN_TOKEN  random text: the owner's key (delete any level, add and remove moderators)

// every object the game can draw and play
const OBJECT_IDS = new Set([
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 32, 33,
  35, 36, 39, 40, 41, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 56, 57, 58, 59, 60, 61, 62, 65, 66, 67, 68, 69,
  70, 71, 72, 73, 74, 75, 76, 77, 78, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97,
  98, 99, 101, 103, 106, 107, 110, 111, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126,
  127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148,
  149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 161, 162, 163, 164, 165, 166, 167, 169, 170, 171, 172,
  173, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 190, 191, 192, 193, 194, 197,
  198, 199, 200, 201, 202, 203, 205, 206, 207, 208, 209, 210, 211, 212, 213, 216, 217, 218, 222, 223, 224, 225,
  226, 227, 228, 229, 231, 233, 234, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 246, 248, 249, 250, 255,
  256, 257, 258, 259, 260, 264, 265, 266, 267, 269, 270, 271, 272, 273, 274, 281, 282, 286, 287, 299, 309, 311,
  315, 321, 323, 324, 325, 326, 327, 328, 329, 337, 343, 345, 355, 358, 366, 367, 368, 375, 376, 377, 378, 393,
  394, 395, 396, 397, 398, 399, 405, 409, 410, 411, 413, 446, 447, 448, 449, 450, 451, 452, 453, 454, 455, 457,
  458, 459, 460, 461, 462, 464, 466, 467, 468, 469, 470, 471, 472, 473, 474, 475, 476, 477, 478, 479, 480, 481,
  482, 483, 484, 485, 487, 488, 490, 491, 492, 493, 494, 496, 498, 499, 503, 504, 506, 507, 508, 509, 510, 513,
  514, 515, 516, 517, 518, 519, 523, 524, 525, 526, 527, 528, 533, 534, 536, 542, 543, 545, 549, 551, 552, 554,
  641, 642, 643, 644, 645, 647, 648, 650, 651, 653, 656, 658, 659, 660, 665, 666, 667, 668, 669, 670, 671, 672,
  673, 674, 675, 676, 683, 687, 688, 689, 690, 691, 692, 697, 703, 704, 707, 713, 715, 719, 720, 721, 722, 723,
  730, 731, 732, 733, 734, 737, 738, 740, 741
]);
const MAX_BODY = 200000;
const MAX_OBJECTS = 4000;
const PAGE_SIZE = 12;
const HIDE_AFTER_REPORTS = 10;

class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    // other sites are refused, but may read why, so the game can explain it (no data is shared)
    if (origin && !allowed.includes(origin)) return reply({ error: 'This website is not allowed.', notAllowed: true }, 403, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, X-Level-Key, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, DELETE' });
    const cors = origin ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, DELETE',
      'Access-Control-Allow-Headers': 'Content-Type, X-Level-Key, Authorization',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    } : {};
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      // says which setting is wrong, never what it contains
      const wrong = !env.DB ? 'DB is missing' : !env.IP_SALT ? 'IP_SALT is missing' : env.IP_SALT.length < 16 ? 'IP_SALT is too short' : '';
      if (wrong) throw new Problem(500, `The server is not set up yet: ${wrong}.`);
      return reply(await route(request, env), 200, cors);
    } catch (error) {
      if (error instanceof Problem) return reply({ error: error.message }, error.status, cors);
      console.error(error); // only visible to the owner in Cloudflare's logs
      return reply({ error: 'Something went wrong on the server.' }, 500, cors);
    }
  }
};

function reply(data, status, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...headers }
  });
}

async function route(request, env) {
  const url = new URL(request.url), method = request.method;
  if (url.pathname === '/levels') {
    if (method === 'GET') return listLevels(url, env);
    if (method === 'POST') return publish(request, env);
  }
  const match = url.pathname.match(/^\/levels\/(\d{1,9})(?:\/(play|like|report))?$/);
  if (match) {
    const id = Number(match[1]), action = match[2];
    if (!action && method === 'GET') return readLevel(id, env);
    if (!action && method === 'DELETE') return removeLevel(id, request, env);
    if (action && method === 'POST') return vote(id, action, request, env);
  }
  const rename = url.pathname.match(/^\/levels\/(\d{1,9})\/author$/);
  if (rename && method === 'POST') return renameAuthor(Number(rename[1]), request, env);
  const staffReply = await routeStaff(url, method, request, env) || await routeHardList(url, method, request, env);
  if (staffReply) return staffReply;
  throw new Problem(404, 'Not found.');
}

// ---- reading ----
// name: [which levels, in which order]; these fixed words are the only ones that reach the database
const SORTS = {
  new: ['', 'id DESC'],
  plays: ['', 'plays DESC, id DESC'],
  likes: ['', 'likes DESC, id DESC'],
  trending: ['AND created > ?5', 'plays + likes * 3 DESC, id DESC'],
  magic: ['AND objects >= 500', 'id DESC'],
  awarded: ['AND stars > 0', 'rated DESC, id DESC'],
  featured: ['AND featured = 1', 'rated DESC, id DESC'],
  sent: ['AND id IN (SELECT level_id FROM sends)', 'id DESC']
};

async function listLevels(url, env) {
  const wanted = url.searchParams.get('sort');
  const [only, sort] = Object.hasOwn(SORTS, wanted) ? SORTS[wanted] : SORTS.new;
  const byAuthor = url.searchParams.get('by') === 'author';
  const page = Math.min(500, Math.max(0, Math.floor(Number(url.searchParams.get('page')) || 0)));
  const search = (url.searchParams.get('q') || '').trim().slice(0, 30);
  const like = '%' + search.replace(/[\\%_]/g, c => '\\' + c) + '%';
  const { results } = await env.DB.prepare(
    `SELECT id, name, author, song, objects, plays, likes, created, difficulty, stars, featured FROM levels
     WHERE hidden = 0 AND ${byAuthor ? "author LIKE ?1 ESCAPE '\\' AND ?2 = ?2" : "(name LIKE ?1 ESCAPE '\\' OR author LIKE ?1 ESCAPE '\\' OR CAST(id AS TEXT) = ?2)"} ${only}
     ORDER BY ${sort} LIMIT ?3 OFFSET ?4`
  ).bind(like, search, PAGE_SIZE + 1, page * PAGE_SIZE, ...(only.includes('?5') ? [now() - 604800] : [])).all();
  return { levels: results.slice(0, PAGE_SIZE), more: results.length > PAGE_SIZE };
}

async function readLevel(id, env) {
  const row = await env.DB.prepare('SELECT id, name, author, plays, likes, created, difficulty, stars, featured, EXISTS (SELECT 1 FROM sends WHERE level_id = levels.id) AS sent, data FROM levels WHERE id = ?1 AND hidden = 0').bind(id).first();
  if (!row) throw new Problem(404, 'This level does not exist.');
  const { data, ...info } = row;
  return { ...info, level: JSON.parse(data) };
}

// ---- publishing ----
async function publish(request, env) {
  await limit(request, env, 'publish', 5, 3600);
  await limit(request, env, 'publish-day', 20, 86400);
  const body = await readJSON(request);
  const name = cleanText(body.name, 'level name', 2, 24);
  const author = cleanText(body.author, 'player name', 2, 16);
  const level = cleanLevel(body.level);
  const key = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
  const row = await env.DB.prepare(
    'INSERT INTO levels (name, author, song, objects, data, key_hash, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) RETURNING id'
  ).bind(name, author, level.song, level.objects.length, JSON.stringify(level), await sha256(key), now()).first();
  // the key is only ever sent here; the database keeps a one-way fingerprint of it
  return { id: row.id, key };
}

async function readJSON(request) {
  if (Number(request.headers.get('Content-Length')) > MAX_BODY) throw new Problem(413, 'This level is too big.');
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Problem(413, 'This level is too big.');
  let body;
  try { body = JSON.parse(text); } catch { throw new Problem(400, 'The level could not be read.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Problem(400, 'The level could not be read.');
  return body;
}

function cleanText(value, what, min, max) {
  const text = typeof value === 'string' ? value.replace(/[^A-Za-z0-9 !?.,'\-+]/g, '').replace(/\s+/g, ' ').trim() : '';
  if (text.length < min || text.length > max) throw new Problem(400, `The ${what} must have ${min} to ${max} letters or numbers.`);
  return text;
}

// Rebuilds the level from scratch, so nothing unexpected can be stored
function cleanLevel(level) {
  const bad = message => { throw new Problem(400, message || 'This level is not valid.'); };
  if (!level || typeof level !== 'object') bad();
  if (typeof level.song !== 'string' || !/^[A-Za-z0-9]{1,30}$/.test(level.song)) bad('Choose a song.');
  const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max ? v : bad();
  const color = c => Array.isArray(c) && c.length === 3 ? c.map(v => whole(v, 0, 255)) : bad();
  if (!Array.isArray(level.objects) || !level.objects.length) bad('The level is empty.');
  if (level.objects.length > MAX_OBJECTS) bad(`A level can have at most ${MAX_OBJECTS} objects.`);
  const objects = level.objects.map(o => {
    if (!Array.isArray(o) || o.length !== 6 || !OBJECT_IDS.has(o[0])) bad();
    if (![0, 90, 180, 270].includes(o[5])) bad();
    return [o[0], whole(o[1], 0, 60000), whole(o[2], 0, 1500), whole(o[3], 0, 1), whole(o[4], 0, 1), o[5]];
  });
  const set = level.set && typeof level.set === 'object' ? level.set : {};
  const white = [255, 255, 255];
  return {
    v: 1, song: level.song, sky: color(level.sky), ground: color(level.ground),
    set: {
      speed: set.speed === undefined ? 1 : whole(set.speed, 0, 4),
      mode: ['cube', 'ship', 'ball', 'ufo', 'wave'].includes(set.mode) ? set.mode : 'cube',
      bg: /^([2-9]|[1-4][0-9]|5[0-9])$/.test(set.bg) ? set.bg : '',
      gr: /^([2-9]|1[0-9]|2[0-2])$/.test(set.gr) ? set.gr : '',
      mini: set.mini === true, flip: set.flip === true, dual: set.dual === true, mirror: set.mirror === true,
      line: color(set.line || white), obj: color(set.obj || white)
    },
    objects
  };
}

// ---- deleting ----
async function removeLevel(id, request, env) {
  await limit(request, env, 'delete', 30, 3600);
  // with an Authorization header this is the owner, checked like every staff key
  const owner = request.headers.get('Authorization') ? await staff(request, env, true) : null;
  const isOwner = Boolean(owner);
  const key = request.headers.get('X-Level-Key') || '';
  const done = isOwner
    ? await env.DB.prepare('DELETE FROM levels WHERE id = ?1 RETURNING id').bind(id).first()
    : await env.DB.prepare('DELETE FROM levels WHERE id = ?1 AND key_hash = ?2 RETURNING id').bind(id, await sha256(key)).first();
  if (!done) throw new Problem(403, 'You cannot delete this level.');
  await env.DB.prepare('DELETE FROM votes WHERE level_id = ?1').bind(id).run();
  await env.DB.prepare('DELETE FROM picks WHERE level_id = ?1').bind(id).run();
  await env.DB.prepare('DELETE FROM sends WHERE level_id = ?1').bind(id).run();
  await env.DB.prepare('DELETE FROM hardlist WHERE level_id = ?1').bind(id).run();
  if (owner) await logAction(env, owner, 'delete', id);
  return { ok: true };
}

// ---- the player changed their name: only the holder of a level's key can rename its author ----
async function renameAuthor(id, request, env) {
  await limit(request, env, 'rename', 100, 3600);
  const body = await readJSON(request);
  const author = cleanText(body.author, 'player name', 2, 16);
  const key = request.headers.get('X-Level-Key') || '';
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Problem(403, 'You cannot change this level.');
  const row = await env.DB.prepare('UPDATE levels SET author = ?3 WHERE id = ?1 AND key_hash = ?2 RETURNING id').bind(id, await sha256(key), author).first();
  if (!row) throw new Problem(403, 'You cannot change this level.');
  return { ok: true, author };
}

// ---- plays, likes and reports: each visitor counts once per level ----
async function vote(id, kind, request, env) {
  await limit(request, env, kind, kind === 'play' ? 300 : 60, 3600);
  const level = await env.DB.prepare('SELECT id FROM levels WHERE id = ?1 AND hidden = 0').bind(id).first();
  if (!level) throw new Problem(404, 'This level does not exist.');
  // the level is part of the scrambled text, so a visitor cannot be followed from level to level
  const who = await scramble(env, address(request) + '|' + id);
  const added = await env.DB.prepare('INSERT OR IGNORE INTO votes (level_id, who, kind) VALUES (?1, ?2, ?3) RETURNING kind').bind(id, who, kind).first();
  if (added) {
    if (kind === 'play') await env.DB.prepare('UPDATE levels SET plays = plays + 1 WHERE id = ?1').bind(id).run();
    if (kind === 'like') await env.DB.prepare('UPDATE levels SET likes = likes + 1 WHERE id = ?1').bind(id).run();
    if (kind === 'report') await env.DB.prepare('UPDATE levels SET reports = reports + 1, hidden = CASE WHEN reports + 1 >= ?2 THEN 1 ELSE hidden END WHERE id = ?1').bind(id, HIDE_AFTER_REPORTS).run();
  }
  return { ok: true, counted: Boolean(added) };
}

// ---- helpers ----
const now = () => Math.floor(Date.now() / 1000);
const address = request => request.headers.get('CF-Connecting-IP') || 'unknown';
const hex = buffer => [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async text => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

async function scramble(env, text) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.IP_SALT), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)));
}

async function limit(request, env, action, max, seconds) {
  const who = await scramble(env, address(request) + '|' + new Date().toISOString().slice(0, 10));
  const { count } = await env.DB.prepare('SELECT COUNT(*) AS count FROM hits WHERE who = ?1 AND action = ?2 AND at > ?3').bind(who, action, now() - seconds).first();
  if (count >= max) throw new Problem(429, 'Too many tries. Please wait a while.');
  await env.DB.prepare('INSERT INTO hits (who, action, at) VALUES (?1, ?2, ?3)').bind(who, action, now()).run();
  if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM hits WHERE at < ?1').bind(now() - 172800).run();
}

// ---- staff: the owner (ADMIN_TOKEN) and moderators (keys the owner makes) ----
// Keys are never stored: only their SHA-256 fingerprints. Wrong keys are counted per scrambled address.
const PICKS = ['daily', 'weekly', 'event'];
const MAX_MODS = 50;

function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function staff(request, env, ownerOnly = false) {
  const who = await scramble(env, address(request) + '|staff');
  const { count } = await env.DB.prepare("SELECT COUNT(*) AS count FROM hits WHERE who = ?1 AND action = 'staff-fail' AND at > ?2").bind(who, now() - 3600).first();
  if (count >= 10) throw new Problem(429, 'Too many wrong keys. Please wait an hour.');
  const match = (request.headers.get('Authorization') || '').match(/^Bearer ([A-Za-z0-9_\-.~+/=]{16,200})$/);
  let person = null;
  if (match) {
    const hash = await sha256(match[1]);
    if (env.ADMIN_TOKEN && env.ADMIN_TOKEN.length >= 16 && same(hash, await sha256(env.ADMIN_TOKEN))) person = { role: 'owner', name: 'Owner' };
    else {
      const row = await env.DB.prepare('SELECT id, name FROM mods WHERE key_hash = ?1 AND active = 1').bind(hash).first();
      if (row) person = { role: 'mod', name: row.name };
    }
  }
  if (!person) {
    await env.DB.prepare("INSERT INTO hits (who, action, at) VALUES (?1, 'staff-fail', ?2)").bind(who, now()).run();
    throw new Problem(401, 'This key is not right.');
  }
  if (ownerOnly && person.role !== 'owner') throw new Problem(403, 'Only the owner can do this.');
  await limit(request, env, 'staff', 600, 3600);
  return person;
}

async function logAction(env, person, action, levelId, detail) {
  await env.DB.prepare('INSERT INTO mod_log (at, who, role, action, level_id, detail) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(now(), person.name, person.role, action, levelId || null, String(detail || '').slice(0, 60)).run();
}

function number(value, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Problem(400, 'A value is not valid.');
  return value;
}

async function routeStaff(url, method, request, env) {
  const path = url.pathname;
  if (path === '/picks' && method === 'GET') return readPicks(env);
  if (path === '/picks' && method === 'POST') return setPick(request, env);
  if (path === '/staff/me' && method === 'GET') return staff(request, env);
  if (path === '/staff/hidden' && method === 'GET') {
    await staff(request, env);
    const { results } = await env.DB.prepare('SELECT id, name, author, reports, plays, likes FROM levels WHERE hidden = 1 ORDER BY reports DESC, id DESC LIMIT 50').all();
    return { levels: results };
  }
  if (path === '/staff/mods' && method === 'GET') {
    await staff(request, env, true);
    const { results } = await env.DB.prepare('SELECT id, name, added FROM mods WHERE active = 1 ORDER BY id').all();
    return { mods: results };
  }
  if (path === '/staff/mods' && method === 'POST') return addMod(request, env);
  const mod = path.match(/^\/staff\/mods\/(\d{1,9})$/);
  if (mod && method === 'DELETE') {
    const person = await staff(request, env, true);
    const row = await env.DB.prepare('UPDATE mods SET active = 0 WHERE id = ?1 AND active = 1 RETURNING name').bind(Number(mod[1])).first();
    if (!row) throw new Problem(404, 'This moderator does not exist.');
    await logAction(env, person, 'remove moderator', null, row.name);
    return { ok: true };
  }
  if (path === '/staff/log' && method === 'GET') {
    await staff(request, env, true);
    const { results } = await env.DB.prepare('SELECT at, who, role, action, level_id, detail FROM mod_log ORDER BY id DESC LIMIT 100').all();
    return { log: results };
  }
  const level = path.match(/^\/levels\/(\d{1,9})\/(rate|hide|send)$/);
  if (level && method === 'POST') {
    const id = Number(level[1]);
    return level[2] === 'rate' ? rateLevel(id, request, env) : level[2] === 'hide' ? hideLevel(id, request, env) : sendLevel(id, request, env);
  }
  return null;
}

async function addMod(request, env) {
  const person = await staff(request, env, true);
  const body = await readJSON(request);
  const name = cleanText(body.name, 'moderator name', 2, 16);
  const { count } = await env.DB.prepare('SELECT COUNT(*) AS count FROM mods WHERE active = 1').first();
  if (count >= MAX_MODS) throw new Problem(400, `There can be at most ${MAX_MODS} moderators.`);
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const key = 'dgm_' + btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const row = await env.DB.prepare('INSERT INTO mods (name, key_hash, added, active) VALUES (?1, ?2, ?3, 1) RETURNING id')
    .bind(name, await sha256(key), now()).first();
  await logAction(env, person, 'add moderator', null, name);
  // the key is shown this one time; only its fingerprint is kept
  return { id: row.id, name, key };
}

async function rateLevel(id, request, env) {
  const person = await staff(request, env);
  const body = await readJSON(request);
  const difficulty = number(body.difficulty, 0, 7), stars = number(body.stars, 0, 10), featured = body.featured === true ? 1 : 0;
  const row = await env.DB.prepare('UPDATE levels SET difficulty = ?2, stars = ?3, featured = ?4, rated = ?5 WHERE id = ?1 RETURNING id')
    .bind(id, difficulty, stars, featured, now()).first();
  if (!row) throw new Problem(404, 'This level does not exist.');
  await logAction(env, person, 'rate', id, `difficulty ${difficulty}, ${stars} stars${featured ? ', featured' : ''}`);
  return { ok: true };
}

async function hideLevel(id, request, env) {
  const person = await staff(request, env);
  const body = await readJSON(request);
  const hidden = body.hidden === true ? 1 : 0;
  const row = await env.DB.prepare('UPDATE levels SET hidden = ?2, reports = CASE WHEN ?2 = 0 THEN 0 ELSE reports END WHERE id = ?1 RETURNING id').bind(id, hidden).first();
  if (!row) throw new Problem(404, 'This level does not exist.');
  if (!hidden) await env.DB.prepare("DELETE FROM votes WHERE level_id = ?1 AND kind = 'report'").bind(id).run();
  else {
    await env.DB.prepare('DELETE FROM picks WHERE level_id = ?1').bind(id).run();
    await env.DB.prepare('DELETE FROM sends WHERE level_id = ?1').bind(id).run();
  }
  await logAction(env, person, hidden ? 'hide' : 'show again', id);
  return { ok: true };
}

// a moderator suggests a level for a rating; everyone can browse these with "Sent"
async function sendLevel(id, request, env) {
  const person = await staff(request, env);
  const body = await readJSON(request);
  if (body.sent === true) {
    const level = await env.DB.prepare('SELECT id FROM levels WHERE id = ?1 AND hidden = 0').bind(id).first();
    if (!level) throw new Problem(404, 'This level does not exist.');
    await env.DB.prepare('INSERT OR REPLACE INTO sends (level_id, who, at) VALUES (?1, ?2, ?3)').bind(id, person.name, now()).run();
  } else {
    await env.DB.prepare('DELETE FROM sends WHERE level_id = ?1').bind(id).run();
  }
  await logAction(env, person, body.sent === true ? 'send' : 'unsend', id);
  return { ok: true };
}

async function readPicks(env) {
  const { results } = await env.DB.prepare(
    `SELECT p.kind, l.id, l.name, l.author, l.song, l.objects, l.plays, l.likes, l.difficulty, l.stars, l.featured
     FROM picks p JOIN levels l ON l.id = p.level_id AND l.hidden = 0`).all();
  const out = { daily: null, weekly: null, event: null };
  for (const { kind, ...level } of results) if (PICKS.includes(kind)) out[kind] = level;
  return out;
}

async function setPick(request, env) {
  const person = await staff(request, env);
  const body = await readJSON(request);
  if (!PICKS.includes(body.kind)) throw new Problem(400, 'Choose daily, weekly or event.');
  const id = number(body.id, 0, 999999999);
  if (!id) {
    await env.DB.prepare('DELETE FROM picks WHERE kind = ?1').bind(body.kind).run();
  } else {
    const level = await env.DB.prepare('SELECT id FROM levels WHERE id = ?1 AND hidden = 0').bind(id).first();
    if (!level) throw new Problem(404, 'This level does not exist.');
    await env.DB.prepare('INSERT OR REPLACE INTO picks (kind, level_id, at, who) VALUES (?1, ?2, ?3, ?4)').bind(body.kind, id, now(), person.name).run();
  }
  await logAction(env, person, id ? 'set ' + body.kind : 'clear ' + body.kind, id);
  return { ok: true };
}

// ---- the Hard List: a ranked list of the hardest levels, kept by the staff ----
const LIST_MAX = 300;

async function routeHardList(url, method, request, env) {
  if (url.pathname === '/hardlist' && method === 'GET') return readHardList(env);
  if (url.pathname === '/hardlist' && method === 'POST') return placeOnList(request, env);
  const match = url.pathname.match(/^\/hardlist\/(\d{1,9})$/);
  if (match && method === 'DELETE') return removeFromList(Number(match[1]), request, env);
  return null;
}

async function readHardList(env) {
  const { results } = await env.DB.prepare(
    `SELECT h.position, h.video, l.id, l.name, l.author, l.difficulty, l.stars, l.plays, l.likes
     FROM hardlist h JOIN levels l ON l.id = h.level_id AND l.hidden = 0
     ORDER BY h.position, h.level_id`).all();
  return { levels: results };
}

// only a YouTube video id is kept, never a whole link
function videoId(value) {
  if (value === undefined || value === null || value === '') return null;
  const match = typeof value === 'string' && value.trim().match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[&?#].*)?$/);
  if (!match) throw new Problem(400, 'Use a YouTube link, or leave it empty.');
  return match[1];
}

async function listOrder(env) {
  const { results } = await env.DB.prepare('SELECT level_id FROM hardlist ORDER BY position, level_id').all();
  return results.map(r => r.level_id);
}

async function saveOrder(env, order) {
  for (let i = 0; i < order.length; i++) {
    await env.DB.prepare('UPDATE hardlist SET position = ?2 WHERE level_id = ?1').bind(order[i], i + 1).run();
  }
}

async function placeOnList(request, env) {
  const person = await staff(request, env);
  const body = await readJSON(request);
  const id = number(body.id, 1, 999999999);
  const level = await env.DB.prepare('SELECT id FROM levels WHERE id = ?1 AND hidden = 0').bind(id).first();
  if (!level) throw new Problem(404, 'This level does not exist.');
  const order = (await listOrder(env)).filter(x => x !== id);
  if (order.length >= LIST_MAX) throw new Problem(400, `The list can have at most ${LIST_MAX} levels.`);
  const position = Math.min(number(body.position, 1, LIST_MAX), order.length + 1);
  const existing = await env.DB.prepare('SELECT video FROM hardlist WHERE level_id = ?1').bind(id).first();
  const video = body.video === undefined ? (existing ? existing.video : null) : videoId(body.video);
  order.splice(position - 1, 0, id);
  await env.DB.prepare('INSERT OR REPLACE INTO hardlist (level_id, position, video, added, who) VALUES (?1, ?2, ?3, ?4, ?5)')
    .bind(id, position, video, now(), person.name).run();
  await saveOrder(env, order);
  await logAction(env, person, existing ? 'move on hard list' : 'add to hard list', id, '#' + position);
  return { ok: true, position };
}

async function removeFromList(id, request, env) {
  const person = await staff(request, env);
  const row = await env.DB.prepare('DELETE FROM hardlist WHERE level_id = ?1 RETURNING level_id').bind(id).first();
  if (!row) throw new Problem(404, 'This level is not on the list.');
  await saveOrder(env, await listOrder(env));
  await logAction(env, person, 'remove from hard list', id);
  return { ok: true };
}
