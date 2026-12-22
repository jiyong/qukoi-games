/* 激光接水管：localStorage 存档（解锁关卡、三星记录、静音） */
(function (root) {
  'use strict';

  const KEY = 'laser-pipe:v1';
  const LEVEL_COUNT = 30;

  function sanitize(raw) {
    const unlocked = Number.isInteger(raw && raw.unlocked)
      ? Math.min(LEVEL_COUNT, Math.max(1, raw.unlocked)) : 1;
    const stars = {};
    const src = raw && typeof raw.stars === 'object' && raw.stars ? raw.stars : {};
    for (let i = 1; i <= LEVEL_COUNT; i++) {
      const n = src[i] ?? src[String(i)];
      if (Number.isInteger(n) && n >= 1 && n <= 3) stars[i] = n;
    }
    const muted = !!(raw && raw.muted === true);
    return { unlocked, stars, muted };
  }

  function load(storage) {
    try { return sanitize(JSON.parse(storage.getItem(KEY))); }
    catch { return sanitize(null); }
  }

  function save(storage, data) {
    try {
      storage.setItem(KEY, JSON.stringify(sanitize(data)));
      return true;
    } catch { return false; }
  }

  function recordWin(data, level, starCount) {
    const next = {
      unlocked: Math.max(data.unlocked, Math.min(LEVEL_COUNT, level + 1)),
      stars: Object.assign({}, data.stars),
      muted: !!data.muted
    };
    next.stars[level] = Math.max(next.stars[level] || 0, starCount);
    return next;
  }

  const api = { KEY, LEVEL_COUNT, sanitize, load, save, recordWin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LPSave = api;
})(typeof window !== 'undefined' ? window : globalThis);
