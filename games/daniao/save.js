/* 方块打鸟：localStorage 进度存档（解锁关卡、金币、永久方块、静音） */
(function (root) {
  'use strict';

  const KEY = 'daniao:v1';
  const LEVEL_COUNT = 5;
  const MAX_LEVEL = 3;

  function sanitize(raw, D) {
    const unlocked = Number.isInteger(raw && raw.unlocked)
      ? Math.min(LEVEL_COUNT, Math.max(1, raw.unlocked)) : 1;
    const muted = !!(raw && raw.muted === true);
    const coins = Number.isFinite(raw && raw.coins) && raw.coins >= 0 ? Math.floor(raw.coins) : 0;
    const inventory = [];
    const seen = new Set();
    const list = Array.isArray(raw && raw.inventory) ? raw.inventory : [];
    for (const it of list) {
      const def = D && D.BLOCK_MAP[it && it.type];
      if (!def || seen.has(it.type)) continue;          // 每类方块仅一条永久记录
      seen.add(it.type);
      const level = Number.isInteger(it.level) ? Math.min(MAX_LEVEL, Math.max(1, it.level)) : 1;
      // 旧版本的 durability 等字段直接丢弃：方块不再消耗
      inventory.push({ type: it.type, level });
    }
    return { unlocked, muted, coins, inventory };
  }

  function load(storage, D) {
    try { return sanitize(JSON.parse(storage.getItem(KEY)), D); }
    catch { return sanitize(null, D); }
  }

  function save(storage, data) {
    try { storage.setItem(KEY, JSON.stringify(data)); return true; }
    catch { return false; }
  }

  // 胜利后：解锁下一关，并把关卡内积累的金币与永久方块写回
  function recordWin(data, level, levelCount, profile) {
    return Object.assign({}, data, profile || {}, {
      unlocked: Math.max(data.unlocked, Math.min(levelCount, level + 1))
    });
  }

  const api = { KEY, LEVEL_COUNT, sanitize, load, save, recordWin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DNSave = api;
})(typeof window !== 'undefined' ? window : globalThis);
