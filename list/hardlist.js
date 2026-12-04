// The Hard List page. Everything from the server is shown as plain text, never as HTML.
(() => {
const SERVER = (typeof DASHGEO_SERVER === 'string' ? DASHGEO_SERVER : '').replace(/\/+$/, '');
const FACES = ['00', '01', '02', '03', '04', '05', '06', 'auto'], FACE_NAMES = ['NA', 'Easy', 'Normal', 'Hard', 'Harder', 'Insane', 'Demon', 'Auto'];
const TABS = { top10: [1, 10], top50: [1, 50], extended: [51, 100], legacy: [101, Infinity], all: [1, Infinity] };
const $ = id => document.getElementById(id);
const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const plain = (s, n) => String(s == null ? '' : s).replace(/[^ -~]/g, '').slice(0, n);
let levels = [], tab = 'top50', me = null, toastTimer;

function say(text) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3000); }
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f);
    else if (k in e) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

// ---- server ----
const key = () => { try { return sessionStorage.getItem('dashgeo-staff') || ''; } catch { return ''; } };
async function api(path, method = 'GET', data, staff = false) {
  if (!SERVER) throw Error('The server is not connected.');
  const headers = {};
  if (staff) headers.Authorization = 'Bearer ' + key();
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15000);
  try {
    const r = await fetch(SERVER + path, { method, headers, body: data === undefined ? undefined : JSON.stringify(data), credentials: 'omit', referrerPolicy: 'no-referrer', signal: stop.signal });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 401) signOut(true);
      throw Object.assign(Error(plain(body.error, 120) || 'The server did not answer.'), { known: true });
    }
    return body;
  } catch (e) { throw e.known ? e : Error('Could not reach the server.'); } finally { clearTimeout(timer); }
}

async function load() {
  try {
    const d = await api('/hardlist');
    levels = (Array.isArray(d.levels) ? d.levels : []).filter(l => l && whole(l.id, 1, 999999999));
    show();
  } catch (e) { $('list').replaceChildren(el('li', { class: 'note' }, e.message)); }
}

// ---- the list ----
function show() {
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === tab));
  const [from, to] = TABS[tab], q = $('find').value.trim().toLowerCase();
  const rows = levels.map((l, i) => [l, i + 1]).filter(([l, rank]) => rank >= from && rank <= to &&
    (!q || plain(l.name, 24).toLowerCase().includes(q) || plain(l.author, 16).toLowerCase().includes(q) || String(l.id) === q));
  if (!rows.length) {
    $('list').replaceChildren(el('li', { class: 'empty' }, levels.length ? 'No levels here.' : 'The list is empty for now.'));
    return;
  }
  $('list').replaceChildren(...rows.map(([l, rank]) => card(l, rank)));
}

function card(l, rank) {
  const d = whole(l.difficulty, 0, 7) ? l.difficulty : 0, stars = whole(l.stars, 1, 10) ? l.stars : 0;
  const face = el('img', { class: 'face', src: `../main/assets/online/d${FACES[d]}.png`, alt: FACE_NAMES[d] });
  const meta = el('div', { class: 'meta' },
    el('span', {}, 'ID ' + l.id),
    ...stars ? [el('span', {}, el('img', { src: '../main/assets/online/s-star.png', alt: '' }), stars + (stars === 1 ? ' star' : ' stars'))] : [],
    el('span', {}, el('img', { src: '../main/assets/online/s-down.png', alt: '' }), Math.max(0, Number(l.plays) || 0) + ' plays'),
    el('span', {}, el('img', { src: '../main/assets/online/s-like.png', alt: '' }), Math.max(0, Number(l.likes) || 0) + ' likes'));
  const side = el('div', { class: 'side' });
  side.append(el('button', { class: 'btn cyan small out', type: 'button', on: { click: () => copyId(l.id) } }, 'Copy ID'));
  if (typeof l.video === 'string' && /^[A-Za-z0-9_-]{11}$/.test(l.video)) {
    side.append(el('a', { class: 'btn small out', href: 'https://www.youtube.com/watch?v=' + l.video, target: '_blank', rel: 'noopener noreferrer', style: 'text-align:center;text-decoration:none' }, 'Watch'));
  }
  if (me) side.append(staffTools(l, rank));
  const li = el('li', { class: 'card' + (rank <= 3 ? ' top' + rank : '') },
    el('div', { class: 'rank out', 'aria-label': 'Rank ' + rank }, '#' + rank), face,
    el('div', { class: 'info' }, el('div', { class: 'name out' }, plain(l.name, 24)), el('div', { class: 'by out' }, 'by ' + plain(l.author, 16)), meta), side);
  return li;
}

async function copyId(id) {
  try { await navigator.clipboard.writeText(String(id)); say('Level ID ' + id + ' copied.'); }
  catch { say('Level ID: ' + id); }
}

// ---- staff ----
function staffTools(l, rank) {
  let sure = 0;
  const move = to => () => place(l.id, to);
  const remove = el('button', { class: 'btn gray small out', type: 'button', on: { click: async () => {
    if (Date.now() > sure) { sure = Date.now() + 4000; remove.textContent = 'Sure?'; setTimeout(() => { remove.textContent = 'Remove'; }, 4000); return; }
    try { await api('/hardlist/' + l.id, 'DELETE', undefined, true); say('Removed from the list.'); load(); } catch (e) { say(e.message); }
  } } }, 'Remove');
  return el('div', { class: 'tools' },
    el('button', { class: 'btn small out', type: 'button', 'aria-label': 'Move up', disabled: rank === 1, on: { click: move(rank - 1) } }, 'Up'),
    el('button', { class: 'btn small out', type: 'button', 'aria-label': 'Move down', disabled: rank === levels.length, on: { click: move(rank + 1) } }, 'Down'),
    remove);
}

async function place(id, position, video) {
  const data = { id, position };
  if (video !== undefined) data.video = video;
  try { const r = await api('/hardlist', 'POST', data, true); say('Now at #' + r.position + '.'); await load(); return true; }
  catch (e) { say(e.message); return false; }
}

async function signIn() {
  const k = $('key').value.trim();
  if (k.length < 16) return say('This key is too short.');
  try { sessionStorage.setItem('dashgeo-staff', k); } catch { return say('This browser cannot keep the key.'); }
  $('key').value = '';
  await checkStaff(true);
}

async function checkStaff(loud) {
  if (!key()) return signOut(true);
  try {
    const r = await api('/staff/me', 'GET', undefined, true);
    me = { name: plain(r.name, 16), role: r.role === 'owner' ? 'owner' : 'mod' };
    $('who').textContent = `Signed in as ${me.name} (${me.role === 'owner' ? 'Owner' : 'Moderator'}).`;
    $('signedOut').hidden = true; $('signedIn').hidden = false;
    if (loud) say('Signed in.');
    show();
  } catch (e) { if (loud) say(e.message); }
}

function signOut(quiet) {
  try { sessionStorage.removeItem('dashgeo-staff'); } catch {}
  me = null;
  $('signedOut').hidden = false; $('signedIn').hidden = true;
  if (!quiet) say('Signed out.');
  show();
}

// ---- wiring ----
document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; show(); }));
$('find').addEventListener('input', show);
$('signIn').addEventListener('click', signIn);
$('key').addEventListener('keydown', e => { if (e.key === 'Enter') signIn(); });
$('signOut').addEventListener('click', () => signOut(false));
$('addBtn').addEventListener('click', async e => {
  const id = Number($('addId').value), pos = Number($('addPos').value || 1);
  if (!whole(id, 1, 999999999)) return say('Type the level ID.');
  if (!whole(pos, 1, 300)) return say('Position must be 1 to 300.');
  const b = e.currentTarget; b.disabled = true;
  const video = $('addVideo').value.trim();
  if (await place(id, pos, video || undefined)) { $('addId').value = ''; $('addPos').value = ''; $('addVideo').value = ''; }
  b.disabled = false;
});
show();
load();
if (key()) checkStaff(false);
})();
