/* 坦克大作战：localStorage 进度存档（解锁关卡、每关三星、静音、左右手布局） */
(function (root) {
  'use strict';

  const KEY = 'tb:v1';
  const LEVEL_COUNT = 8;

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

  // 通关评级：装甲未损三星、半甲以上两星、其余一星
  function starsFor(hp, maxHp) {
    if (hp >= maxHp) return 3;
    if (hp >= Math.ceil(maxHp / 2)) return 2;
    return 1;
  }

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

  const api = { KEY, LEVEL_COUNT, sanitize, load, save, starsFor, recordWin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TBSave = api;
})(typeof window !== 'undefined' ? window : globalThis);
