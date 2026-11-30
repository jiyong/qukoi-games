/* 阵地保卫战：localStorage 关卡解锁进度 */
(function (root) {
  'use strict';

  const KEY = 'zhendibaoweizhan:v1';

  function sanitize(raw) {
    const unlocked = Number.isInteger(raw && raw.unlocked) ? Math.min(9, Math.max(1, raw.unlocked)) : 1;
    return { unlocked, muted: !!(raw && raw.muted === true) };
  }

  function load(storage) {
    try { return sanitize(JSON.parse(storage.getItem(KEY))); }
    catch { return sanitize(null); }
  }

  function save(storage, data) {
    try { storage.setItem(KEY, JSON.stringify(data)); return true; }
    catch { return false; }
  }

  function recordWin(data, level, levelCount) {
    return Object.assign({}, data, { unlocked: Math.max(data.unlocked, Math.min(levelCount, level + 1)) });
  }

  const api = { KEY, sanitize, load, save, recordWin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ZDSave = api;
})(typeof window !== 'undefined' ? window : globalThis);
