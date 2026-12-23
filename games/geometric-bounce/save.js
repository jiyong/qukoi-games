/* 几何弹球：localStorage 最高分与静音设置 */
(function (root) {
  'use strict';

  const KEY = 'geometric-bounce:v1';

  function intOr(v, fallback) {
    return Number.isInteger(v) && v >= 0 ? v : fallback;
  }

  function sanitize(raw) {
    return {
      bestScore: intOr(raw && raw.bestScore, 0),
      bestRound: intOr(raw && raw.bestRound, 0),
      muted: !!(raw && raw.muted === true)
    };
  }

  function load(storage) {
    try { return sanitize(JSON.parse(storage.getItem(KEY))); }
    catch { return sanitize(null); }
  }

  function save(storage, data) {
    try { storage.setItem(KEY, JSON.stringify(sanitize(data))); return true; }
    catch { return false; }
  }

  // 结算后更新纪录，返回新数据与破纪录标记
  function recordResult(data, result) {
    const next = sanitize(data);
    const isRecord = result.score > next.bestScore || result.round > next.bestRound;
    next.bestScore = Math.max(next.bestScore, result.score);
    next.bestRound = Math.max(next.bestRound, result.round);
    return { data: next, isRecord };
  }

  const api = { KEY, sanitize, load, save, recordResult };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GBSave = api;
})(typeof window !== 'undefined' ? window : globalThis);
