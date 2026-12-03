/* 路障拦截车：localStorage 进度存档（解锁关卡、历史最高分、静音） */
(function (root) {
  'use strict';

  const KEY = 'luzhang:v1';
  const LEVEL_COUNT = 6;

  function sanitize(raw) {
    const unlocked = Number.isInteger(raw && raw.unlocked)
      ? Math.min(LEVEL_COUNT, Math.max(1, raw.unlocked)) : 1;
    const best = Number.isFinite(raw && raw.best) && raw.best >= 0
      ? Math.floor(raw.best) : 0;
    const muted = !!(raw && raw.muted === true);
    return { unlocked, best, muted };
  }

  function load(storage) {
    try { return sanitize(JSON.parse(storage.getItem(KEY))); }
    catch { return sanitize(null); }
  }

  function save(storage, data) {
    try { storage.setItem(KEY, JSON.stringify(data)); return true; }
    catch { return false; }
  }

  // 胜利后解锁下一关，并刷新历史最高分
  function recordWin(data, level, levelCount, score) {
    return {
      unlocked: Math.max(data.unlocked, Math.min(levelCount, level + 1)),
      best: Math.max(data.best || 0, score || 0),
      muted: !!data.muted
    };
  }

  const api = { KEY, LEVEL_COUNT, sanitize, load, save, recordWin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LZSave = api;
})(typeof window !== 'undefined' ? window : globalThis);
