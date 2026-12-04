// DashGeo online levels: a Cloudflare Worker with a D1 database.
// No secrets live in this file. They are set in Cloudflare (see README.md in this folder):
//   IP_SALT      random text, used to scramble visitors' addresses
//   ADMIN_TOKEN  random text, lets the owner delete any level

const OBJECT_IDS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 35, 36, 39, 40, 45, 46, 47, 67, 84, 140, 141,
  15, 16, 17, 18, 19, 20, 21, 41, 48, 49, 50, 51, 53, 54, 61, 62, 65, 66, 68, 69, 70, 71, 72, 73, 74, 75, 83, 94, 103, 110]);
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
    if (origin && !allowed.includes(origin)) return reply({ error: 'This website is not allowed.' }, 403);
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
  awarded: ['AND likes >= 3', 'id DESC']
};

async function listLevels(url, env) {
  const wanted = url.searchParams.get('sort');
  const [only, sort] = Object.hasOwn(SORTS, wanted) ? SORTS[wanted] : SORTS.new;
  const byAuthor = url.searchParams.get('by') === 'author';
  const page = Math.min(500, Math.max(0, Math.floor(Number(url.searchParams.get('page')) || 0)));
  const search = (url.searchParams.get('q') || '').trim().slice(0, 30);
  const like = '%' + search.replace(/[\\%_]/g, c => '\\' + c) + '%';
  const { results } = await env.DB.prepare(
    `SELECT id, name, author, song, objects, plays, likes, created FROM levels
     WHERE hidden = 0 AND ${byAuthor ? "author LIKE ?1 ESCAPE '\\' AND ?2 = ?2" : "(name LIKE ?1 ESCAPE '\\' OR author LIKE ?1 ESCAPE '\\' OR CAST(id AS TEXT) = ?2)"} ${only}
     ORDER BY ${sort} LIMIT ?3 OFFSET ?4`
  ).bind(like, search, PAGE_SIZE + 1, page * PAGE_SIZE, ...(only.includes('?5') ? [now() - 604800] : [])).all();
  return { levels: results.slice(0, PAGE_SIZE), more: results.length > PAGE_SIZE };
}

async function readLevel(id, env) {
  const row = await env.DB.prepare('SELECT id, name, author, plays, likes, created, data FROM levels WHERE id = ?1 AND hidden = 0').bind(id).first();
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
  const admin = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const isOwner = env.ADMIN_TOKEN && env.ADMIN_TOKEN.length >= 16 && admin && await sha256(admin) === await sha256(env.ADMIN_TOKEN);
  const key = request.headers.get('X-Level-Key') || '';
  const done = isOwner
    ? await env.DB.prepare('DELETE FROM levels WHERE id = ?1 RETURNING id').bind(id).first()
    : await env.DB.prepare('DELETE FROM levels WHERE id = ?1 AND key_hash = ?2 RETURNING id').bind(id, await sha256(key)).first();
  if (!done) throw new Problem(403, 'You cannot delete this level.');
  await env.DB.prepare('DELETE FROM votes WHERE level_id = ?1').bind(id).run();
  return { ok: true };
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
