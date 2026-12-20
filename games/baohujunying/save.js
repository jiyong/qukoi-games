/* 保护军营：localStorage 本地存档（解锁关卡、静音设置） */
(function (root) {
  'use strict';

  const KEY = 'baohujunying:v1';
  const LEVEL_COUNT = 8;

  function sanitize(raw) {
    const unlocked = Number.isInteger(raw && raw.unlocked)
      ? Math.min(LEVEL_COUNT, Math.max(1, raw.unlocked)) : 1;
    const muted = !!(raw && raw.muted === true);
    return { unlocked, muted };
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

  function recordWin(data, level) {
    return {
      unlocked: Math.max(data.unlocked, Math.min(LEVEL_COUNT, level + 1)),
      muted: !!data.muted
    };
  }

  const api = { KEY, LEVEL_COUNT, sanitize, load, save, recordWin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BHJYSave = api;
})(typeof window !== 'undefined' ? window : globalThis);
