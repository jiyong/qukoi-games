/* 逆向推箱子：localStorage 进度存档（解锁关卡、每关三星记录、静音、左右手习惯） */
(function (root) {
  'use strict';

  const KEY = 'nixiang:v1';
  const LEVEL_COUNT = 10;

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
    const lefthand = !!(raw && raw.lefthand === true);
    return { unlocked, stars, muted, lefthand };
  }

  function load(storage) {
    try { return sanitize(JSON.parse(storage.getItem(KEY))); }
    catch { return sanitize(null); }
  }

  function save(storage, data) {
    try { storage.setItem(KEY, JSON.stringify(data)); return true; }
    catch { return false; }
  }

  // 过关后：解锁下一关，并保留每关历史最高星
  function recordWin(data, level, stars) {
    const next = {
      unlocked: Math.max(data.unlocked, Math.min(LEVEL_COUNT, level + 1)),
      stars: Object.assign({}, data.stars),
      muted: !!data.muted,
      lefthand: !!data.lefthand
    };
    next.stars[level] = Math.max(next.stars[level] || 0, stars);
    return next;
  }

  const api = { KEY, LEVEL_COUNT, sanitize, load, save, recordWin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NXSave = api;
})(typeof window !== 'undefined' ? window : globalThis);
