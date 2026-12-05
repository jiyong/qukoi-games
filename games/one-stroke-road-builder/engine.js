/* 一笔画修路工：规则引擎 + DFS 求解器（无 DOM 依赖，Node / 浏览器通用） */
(function (root) {
  'use strict';

  const D = (typeof require === 'function') ? require('./data.js') : root.OSData;
  const { TILE, ONEWAY_DIR, DIRS } = D;

  function isWall(ch) { return ch === TILE.WALL; }
  function isBridge(ch) { return ch === TILE.BRIDGE; }
  function onewayDir(ch) { return Object.prototype.hasOwnProperty.call(ONEWAY_DIR, ch) ? ONEWAY_DIR[ch] : null; }

  // 解析关卡，建立可变异的格子状态
  function createState(level, carry) {
    const rows = level.rows;
    const h = rows.length;
    const w = rows[0].length;
    for (const r of rows) {
      if (r.length !== w) throw new Error('地图各行长度必须一致');
    }
    const cells = [];
    let start = null;
    let end = null;
    let totalWork = 0;
    for (let y = 0; y < h; y++) {
      const line = [];
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x];
        const c = { ch, x, y, dur: 0, h: 0, v: 0, dir: onewayDir(ch) };
        if (ch === TILE.START) { start = { x, y }; }
        else if (ch === TILE.END) { end = { x, y }; c.dur = 1; totalWork += 1; }
        else if (ch === TILE.MUD || ch === TILE.GAS) { c.dur = 1; totalWork += 1; }
        else if (ch === TILE.CONCRETE) { c.dur = 2; totalWork += 2; }
        else if (isBridge(ch)) { c.h = 1; c.v = 1; totalWork += 2; }
        else if (c.dir) { c.dur = 1; totalWork += 1; }
        line.push(c);
      }
      cells.push(line);
    }
    if (!start) throw new Error('关卡缺少起点 S');
    const fuelMax = level.fuel > 0 ? level.fuel : Infinity;
    const s = {
      level, w, h, cells, start, end,
      pos: { x: start.x, y: start.y },
      path: [{ x: start.x, y: start.y }],
      fuel: fuelMax, fuelMax,
      totalWork, workLeft: totalWork,
      status: 'play', moves: 0,
      hintsUsed: carry && carry.hintsUsed || 0,
      resets: carry && carry.resets || 0,
      hintCells: [],
      history: []
    };
    return s;
  }

  function inBounds(s, x, y) { return x >= 0 && y >= 0 && x < s.w && y < s.h; }
  function cellAt(s, x, y) { return inBounds(s, x, y) ? s.cells[y][x] : null; }

  function snapshot(s) {
    return {
      cells: s.cells.map((line) => line.map((c) => ({ dur: c.dur, h: c.h, v: c.v }))),
      fuel: s.fuel,
      pos: { x: s.pos.x, y: s.pos.y },
      pathLen: s.path.length,
      workLeft: s.workLeft,
      moves: s.moves
    };
  }
  function restore(s, snap) {
    s.cells.forEach((line, y) => line.forEach((c, x) => {
      const b = snap.cells[y][x];
      c.dur = b.dur; c.h = b.h; c.v = b.v;
    }));
    s.fuel = snap.fuel;
    s.pos = snap.pos;
    s.path.length = snap.pathLen;
    s.workLeft = snap.workLeft;
    s.moves = snap.moves;
    s.hintCells = [];
  }

  // 仅判定能否前进（不修改状态），返回 null 表示可进入，否则返回拒绝原因
  function probe(s, x, y) {
    if (s.status !== 'play') return 'done';
    if (!inBounds(s, x, y)) return 'wall';
    const dx = x - s.pos.x;
    const dy = y - s.pos.y;
    if (Math.abs(dx) + Math.abs(dy) !== 1) return 'far';
    const c = s.cells[y][x];
    if (c.ch === TILE.WALL) return 'wall';
    if (c.dir && (c.dir[0] !== dx || c.dir[1] !== dy)) return 'dir';
    if (isBridge(c.ch)) {
      if (dx !== 0) { if (c.h <= 0) return 'used'; }
      else if (c.v <= 0) return 'used';
    } else if (c.dur <= 0) {
      return 'used';
    }
    if (s.fuel <= 0) return 'fuel';
    return null;
  }

  function checkWin(s) {
    if (s.workLeft !== 0) return false;
    if (s.end && (s.pos.x !== s.end.x || s.pos.y !== s.end.y)) return false;
    s.status = 'win';
    return true;
  }

  // 纯前进一步（不操作撤销历史），调用方须先用 probe 放行
  function forward(s, x, y) {
    const dx = x - s.pos.x;
    const dy = y - s.pos.y;
    const c = s.cells[y][x];
    if (isBridge(c.ch)) {
      if (dx !== 0) c.h -= 1; else c.v -= 1;
      s.workLeft -= 1;
    } else {
      c.dur -= 1;
      s.workLeft -= 1;
    }
    s.fuel -= 1;
    if (c.ch === TILE.GAS && c.dur === 0) s.fuel = s.fuelMax; // 首次到站补满
    s.pos = { x, y };
    s.path.push({ x, y });
    s.moves += 1;
    s.hintCells = [];
  }

  // 尝试让压路机进入指定格；往回划到上一格自动撤销
  function enter(s, x, y) {
    if (s.status !== 'play') return { ok: false, reason: 'done' };
    if (!inBounds(s, x, y)) return { ok: false, reason: 'wall' };
    // 回退手感：进入倒数第二格 = 撤销一步
    if (s.path.length >= 2) {
      const prev = s.path[s.path.length - 2];
      if (prev.x === x && prev.y === y) {
        undo(s);
        return { ok: true, undo: true };
      }
    }
    const reason = probe(s, x, y);
    if (reason) return { ok: false, reason };
    s.history.push(snapshot(s));
    forward(s, x, y);
    checkWin(s);
    return { ok: true };
  }

  function undo(s) {
    if (s.status !== 'play' || s.history.length === 0) return false;
    restore(s, s.history.pop());
    return true;
  }

  function reset(s) {
    const carry = { hintsUsed: s.hintsUsed, resets: s.resets + 1 };
    const fresh = createState(s.level, carry);
    Object.keys(s).forEach((k) => { delete s[k]; });
    Object.assign(s, fresh);
    return s;
  }

  function starsFor(s) {
    let stars = 3;
    if (s.hintsUsed > 0) stars -= 1;
    if (s.resets > 0) stars -= 1;
    return Math.max(1, stars);
  }

  // ---------- DFS 求解器（同时用于离线验关与局内提示） ----------
  function encode(s) {
    let k = s.pos.x + ',' + s.pos.y + '|' + (s.fuel === Infinity ? 'i' : s.fuel) + '|';
    for (let y = 0; y < s.h; y++) {
      for (let x = 0; x < s.w; x++) {
        const c = s.cells[y][x];
        if (c.ch === TILE.WALL) continue;
        if (isBridge(c.ch)) k += x + ',' + y + '=' + c.h + c.v + ';';
        else k += x + ',' + y + '=' + c.dur + ';';
      }
    }
    return k;
  }

  // 深拷贝局面，求解器在副本上推演，绝不污染真实对局
  function cloneState(s) {
    const c = {
      level: s.level, w: s.w, h: s.h,
      cells: s.cells.map((line) => line.map((cell) => ({
        ch: cell.ch, x: cell.x, y: cell.y,
        dur: cell.dur, h: cell.h, v: cell.v,
        dir: cell.dir ? [cell.dir[0], cell.dir[1]] : null
      }))),
      start: { x: s.start.x, y: s.start.y },
      end: s.end ? { x: s.end.x, y: s.end.y } : null,
      pos: { x: s.pos.x, y: s.pos.y },
      path: s.path.map((p) => ({ x: p.x, y: p.y })),
      fuel: s.fuel, fuelMax: s.fuelMax,
      totalWork: s.totalWork, workLeft: s.workLeft,
      status: s.status, moves: s.moves,
      hintsUsed: s.hintsUsed, resets: s.resets,
      hintCells: [], history: []
    };
    return c;
  }

  function isWon(st) {
    if (st.workLeft !== 0) return false;
    if (st.end && (st.pos.x !== st.end.x || st.pos.y !== st.end.y)) return false;
    return true;
  }

  // 从给定状态出发求一条必胜路线，返回坐标数组（含当前格），无解返回 null
  function solve(origin, opts) {
    const state = cloneState(origin);
    const limit = (opts && opts.limit) || 300000;
    let nodes = 0;
    const seen = new Set();
    const route = [{ x: state.pos.x, y: state.pos.y }];

    function dfs() {
      if (++nodes > limit) return false;
      if (isWon(state)) { state.status = 'win'; return true; }
      const key = encode(state);
      if (seen.has(key)) return false;
      seen.add(key);
      const here = state.pos;
      const last = state.path[state.path.length - 2]; // 上一格
      for (const d of DIRS) {
        const nx = here.x + d[0];
        const ny = here.y + d[1];
        // 立即回头在真实操作中等同撤销，求解路线不得包含该走法
        if (last && last.x === nx && last.y === ny) continue;
        if (probe(state, nx, ny)) continue;
        const before = snapshot(state);
        forward(state, nx, ny); // 求解副本不走撤销历史
        route.push({ x: nx, y: ny });
        if (isWon(state) || dfs()) return true;
        route.pop();
        restore(state, before);
      }
      return false;
    }

    const ok = dfs();
    return ok ? route.slice() : null;
  }

  // 求解当前局面并把前 n 步写入 hintCells，消耗一次提示配额
  function useHint(s, n) {
    if (s.status !== 'play') return null;
    const route = solve(s);
    if (!route) return null;
    s.hintsUsed += 1;
    s.hintCells = route.slice(1, (n || 3) + 1);
    return s.hintCells;
  }

  const OSEngine = {
    createState, enter, undo, reset, probe, cellAt, solve, useHint,
    starsFor, checkWin, snapshot, restore
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = OSEngine;
  else root.OSEngine = OSEngine;
})(typeof window !== 'undefined' ? window : globalThis);
