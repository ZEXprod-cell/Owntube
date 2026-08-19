const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Всё лежит в backend/.data — не трогать руками, это база пользователей
// и секретный ключ подписи JWT. Добавь .data/ в .gitignore.
const DATA_DIR = path.join(__dirname, '..', '.data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SECRET_FILE = path.join(DATA_DIR, 'jwt_secret.txt');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function loadUsers() {
  try {
    if (fs.existsSync(USERS_FILE)) return JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8'));
  } catch (e) {
    console.warn('[auth] не удалось прочитать users.json:', e.message);
  }
  return {};
}

function saveUsers(users) {
  // ИСПРАВЛЕНИЕ (аудит безопасности): раньше писали прямо в users.json —
  // при падении процесса/потере питания ровно в момент записи файл мог
  // остаться битым (обрезанным), теряя всех зарегистрированных
  // пользователей и их лайки разом. Пишем во временный файл и атомарно
  // переименовываем — на одной файловой системе rename() не оставляет
  // "промежуточного" состояния.
  const tmpFile = USERS_FILE + '.tmp';
  fs.writeFileSync(tmpFile, JSON.stringify(users, null, 2), 'utf-8');
  fs.renameSync(tmpFile, USERS_FILE);
}

// ✅ Больше НЕ нужно вручную копировать один и тот же токен в config.js и
// в app.js — секрет генерируется один раз при первом запуске и хранится в
// файле, переживает перезапуски. Именно рассинхрон двух copy-paste копий
// был причиной повторяющихся 401 выше.
function getJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  try {
    if (fs.existsSync(SECRET_FILE)) return fs.readFileSync(SECRET_FILE, 'utf-8').trim();
  } catch {}
  const secret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(SECRET_FILE, secret, 'utf-8');
  console.log('[auth] Сгенерирован новый JWT-секрет → backend/.data/jwt_secret.txt');
  return secret;
}

// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: helpers для пользователей и лайков-по-аккаунту.
// Причина: раньше нигде не было единого способа найти пользователя
// по логину (регистр буквенный не нормализовался) и не было вообще
// никакого хранилища лайков на сервере — "нравится" жили только в
// localStorage/IndexedDB браузера (см. frontend/js/app.js,
// TRACK_LIKES_KEY). Из-за этого лайки терялись при заходе с другого
// браузера/устройства под тем же аккаунтом. Теперь лайки хранятся
// прямо в записи пользователя в users.json — переживают смену
// браузера, привязаны к логину, а не к конкретному фронтенду.
// ══════════════════════════════════════════════════════════════
function normUsername(u) {
  return String(u || '').trim().toLowerCase();
}

function getLikes(username) {
  const users = loadUsers();
  const u = users[normUsername(username)];
  return (u && u.likes) ? u.likes : { video: {}, music: {} };
}

// state: 1 (нравится), -1 (не нравится), 0 (снять отметку)
function setLike(username, type, id, state) {
  if (type !== 'video' && type !== 'music') return null;
  const users = loadUsers();
  const key = normUsername(username);
  const u = users[key];
  if (!u) return null;
  if (!u.likes) u.likes = { video: {}, music: {} };
  if (!u.likes[type]) u.likes[type] = {};
  if (!state) delete u.likes[type][id];
  else u.likes[type][id] = state;
  saveUsers(users);
  return u.likes;
}

// ══════════════════════════════════════════════════════════════
// ДОБАВЛЕНО: плейлисты, привязанные к аккаунту — тот же принцип, что и
// лайки выше: хранятся прямо в записи пользователя, переживают смену
// браузера/устройства.
// ══════════════════════════════════════════════════════════════
function getPlaylists(username) {
  const users = loadUsers();
  const u = users[normUsername(username)];
  return (u && u.playlists) ? u.playlists : {};
}

function createPlaylist(username, name) {
  const users = loadUsers();
  const key = normUsername(username);
  const u = users[key];
  if (!u) return null;
  if (!u.playlists) u.playlists = {};
  const id = crypto.randomUUID();
  u.playlists[id] = { id, name: String(name || 'Без названия').slice(0, 100), trackIds: [], createdAt: Date.now() };
  saveUsers(users);
  return u.playlists[id];
}

function deletePlaylist(username, playlistId) {
  const users = loadUsers();
  const key = normUsername(username);
  const u = users[key];
  if (!u || !u.playlists || !u.playlists[playlistId]) return false;
  delete u.playlists[playlistId];
  saveUsers(users);
  return true;
}

function renamePlaylist(username, playlistId, name) {
  const users = loadUsers();
  const key = normUsername(username);
  const u = users[key];
  if (!u || !u.playlists || !u.playlists[playlistId]) return null;
  u.playlists[playlistId].name = String(name || '').slice(0, 100) || u.playlists[playlistId].name;
  saveUsers(users);
  return u.playlists[playlistId];
}

// action: 'add' | 'remove' | 'reorder'
function updatePlaylistTracks(username, playlistId, action, trackId, trackIds) {
  const users = loadUsers();
  const key = normUsername(username);
  const u = users[key];
  if (!u || !u.playlists || !u.playlists[playlistId]) return null;
  const pl = u.playlists[playlistId];
  if (action === 'add') {
    if (!pl.trackIds.includes(trackId)) pl.trackIds.push(trackId);
  } else if (action === 'remove') {
    pl.trackIds = pl.trackIds.filter(id => id !== trackId);
  } else if (action === 'reorder' && Array.isArray(trackIds)) {
    // Разрешаем переставлять только те id, что уже реально в плейлисте —
    // так с клиента нельзя подменить список произвольными id.
    const existing = new Set(pl.trackIds);
    const filtered = trackIds.filter(id => existing.has(id));
    if (filtered.length === pl.trackIds.length) pl.trackIds = filtered;
  }
  saveUsers(users);
  return pl;
}

module.exports = {
  loadUsers, saveUsers, getJwtSecret, normUsername, getLikes, setLike,
  getPlaylists, createPlaylist, deletePlaylist, renamePlaylist, updatePlaylistTracks,
};
