/* 赛车风云：localStorage 通关进度 */
(function (root) {
  'use strict';

  const KEY = 'saiche:v1';

  function sanitize(raw) {
    const unlocked = Number.isInteger(raw && raw.unlocked) ? Math.min(10, Math.max(1, raw.unlocked)) : 1;
    const lastCar = Number.isInteger(raw && raw.lastCar) ? Math.min(10, Math.max(1, raw.lastCar)) : 1;
    const clearedSrc = raw && Array.isArray(raw.cleared) ? raw.cleared : [];
    const cleared = [];
    for (let i = 1; i <= 10; i++) cleared[i] = clearedSrc[i] === true;
    return { unlocked, lastCar, cleared, muted: !!(raw && raw.muted === true) };
  }

  function load(storage) {
    try { return sanitize(JSON.parse(storage.getItem(KEY))); }
    catch { return sanitize(null); }
  }

  function save(storage, data) {
    try { storage.setItem(KEY, JSON.stringify(data)); return true; }
    catch { return false; }
  }

  // 夺冠后解锁下一关
  function recordWin(data, level) {
    const next = Object.assign({}, data, { cleared: data.cleared.slice() });
    next.cleared[level] = true;
    next.unlocked = Math.max(data.unlocked, Math.min(10, level + 1));
    return next;
  }

  const api = { KEY, sanitize, load, save, recordWin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SCSave = api;
})(typeof window !== 'undefined' ? window : globalThis);
