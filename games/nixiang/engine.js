/* 逆向推箱子：纯逻辑引擎（无 DOM 依赖）。
 * 玩家可走、可推木箱，抓住身后箱子后退即可“拉箱”；铁箱只能拉。
 * 箱子上传送带出口即离场，全部离场获胜；裂纹砖在箱子离开后塌陷，单向门携箱禁行。 */
(function (root) {
  'use strict';

  const D = typeof module !== 'undefined' && module.exports ? require('./data.js') : root.NXData;
  const { TILE, GATE_DIR, parseMap, starsFor } = D;
  const DIR_NAME = { '0,-1': 'up', '0,1': 'down', '-1,0': 'left', '1,0': 'right' };

  function createGame(options) {
    const opts = options || {};
    const emit = typeof opts.onEvent === 'function' ? opts.onEvent : () => {};

    const state = {
      phase: 'ready',          // ready | playing | done
      level: 1,
      w: 0, h: 0,
      tiles: [],
      dynWalls: [],            // 裂纹塌陷后形成的新墙，存 "x,y"
      player: { x: 0, y: 0, dir: 'down' },
      boxes: [],
      totalBoxes: 0,
      steps: 0,
      history: [],
      result: null,
      stars: 0,
      par: 0
    };

    let wallSet = new Set();

    function key(x, y) { return `${x},${y}`; }
    function tileAt(x, y) {
      if (x < 0 || y < 0 || x >= state.w || y >= state.h) return TILE.WALL;
      return state.tiles[y][x];
    }
    function boxAt(x, y) { return state.boxes.find(b => b.x === x && b.y === y); }
    function isWall(x, y) {
      if (x < 0 || y < 0 || x >= state.w || y >= state.h) return true;
      return tileAt(x, y) === TILE.WALL || wallSet.has(key(x, y));
    }
    function gateOf(x, y) {
      const t = tileAt(x, y);
      return GATE_DIR[t] ? { tile: t, dx: GATE_DIR[t][0], dy: GATE_DIR[t][1] } : null;
    }
    function buttonPressed() {
      return state.boxes.some(b => b.kind === 'blue' && tileAt(b.x, b.y) === TILE.BUTTON);
    }
    // 大门：按钮被蓝箱压住、或门格当前正被实体占用时开启
    function doorOpen(x, y) {
      if (tileAt(x, y) !== TILE.DOOR) return true;
      if (buttonPressed()) return true;
      if (state.player.x === x && state.player.y === y) return true;
      return state.boxes.some(b => b.x === x && b.y === y);
    }

    function snapshot() {
      return {
        px: state.player.x, py: state.player.y, pdir: state.player.dir,
        boxes: state.boxes.map(b => ({ id: b.id, x: b.x, y: b.y, kind: b.kind })),
        walls: [...wallSet],
        steps: state.steps
      };
    }
    function restore(s) {
      state.player.x = s.px; state.player.y = s.py; state.player.dir = s.pdir;
      state.boxes = s.boxes.map(b => ({ ...b }));
      wallSet = new Set(s.walls);
      state.dynWalls = [...wallSet];
      state.steps = s.steps;
    }

    function startLevel(id) {
      const cfg = D.LEVELS.find(l => l.id === id);
      if (!cfg) throw new Error(`关卡不存在: ${id}`);
      const map = parseMap(cfg.map);
      state.phase = 'ready';
      state.level = id;
      state.w = map.w; state.h = map.h;
      state.tiles = map.tiles;
      state.player = { ...map.player, dir: 'down' };
      state.boxes = map.boxes.map(b => ({ ...b }));
      state.totalBoxes = map.boxes.length;
      state.steps = 0;
      state.history = [];
      state.result = null;
      state.stars = 0;
      state.par = cfg.par;
      wallSet = new Set();
      state.dynWalls = [];
      return state;
    }

    function begin() {
      if (state.phase === 'ready') state.phase = 'playing';
    }

    function retry() {
      const id = state.level;
      startLevel(id);
      begin();
    }

    // 实体（玩家或箱子）能否进入某格；carrying 表示本次移动是否带着箱子
    function blockedFor(x, y, dx, dy, carrying) {
      if (isWall(x, y)) return true;
      if (!doorOpen(x, y)) return true;
      const gate = gateOf(x, y);
      if (gate) {
        if (carrying) return true;                       // 携箱（推或拉）一律不许上单向门
        if (gate.dx !== dx || gate.dy !== dy) return true; // 空手只能顺箭头方向通过
      }
      return false;
    }

    // 箱子离开裂纹砖后，该格塌陷为坑
    function leaveCrack(oldX, oldY) {
      if (tileAt(oldX, oldY) === TILE.CRACK && !wallSet.has(key(oldX, oldY))) {
        wallSet.add(key(oldX, oldY));
        state.dynWalls = [...wallSet];
        emit('crack', { x: oldX, y: oldY });
      }
    }

    function boxReachesExit(box) {
      if (tileAt(box.x, box.y) !== TILE.EXIT) return;
      state.boxes = state.boxes.filter(b => b.id !== box.id);
      emit('exit', { id: box.id, x: box.x, y: box.y, remain: state.boxes.length });
    }

    function finishWin() {
      // 普通箱子全部传送带离场即胜；蓝箱是电源箱，最终压在按钮 K 上即视为归位
      const done = state.boxes.length > 0 &&
        state.boxes.every(b => b.kind === 'blue' && tileAt(b.x, b.y) === TILE.BUTTON);
      if (state.boxes.length === 0 || done) {
        state.phase = 'done';
        state.result = 'win';
        state.stars = starsFor(state.steps, state.par);
        emit('win', { steps: state.steps, stars: state.stars, par: state.par });
      }
    }

    // dx/dy 为移动方向；grabbing 表示当前按住抓取键
    function move(dx, dy, grabbing) {
      if (state.phase !== 'playing') return false;
      const p = state.player;
      p.dir = DIR_NAME[`${dx},${dy}`] || p.dir;
      const nx = p.x + dx, ny = p.y + dy;
      const behind = boxAt(p.x - dx, p.y - dy);
      const front = boxAt(nx, ny);

      // 1. 抓着身后箱子一起后退（拉箱）
      if (grabbing && behind) {
        // 玩家前路：墙体/大门/单向门（携箱禁行）/其他箱子
        if (blockedFor(nx, ny, dx, dy, true) || front) return deny('pullBlocked');
        // 箱子将进入玩家原位：若玩家正站在单向门格上，等于携箱过门，拒绝
        if (gateOf(p.x, p.y)) return deny('pullGate');

        state.history.push(snapshot());
        const box = behind;
        const oldBX = box.x, oldBY = box.y;
        p.x = nx; p.y = ny;
        box.x = oldBX + dx; box.y = oldBY + dy;   // 等价于移到玩家旧位置
        state.steps += 1;
        leaveCrack(oldBX, oldBY);
        emit('pull', { id: box.id, x: box.x, y: box.y });
        boxReachesExit(box);
        finishWin();
        return true;
      }

      // 2. 前方有箱子：推（铁箱不可推）
      if (front) {
        if (front.kind === 'iron') return deny('ironPush');
        const bx = nx + dx, by = ny + dy;
        if (isWall(bx, by) || boxAt(bx, by) || !doorOpen(bx, by)) return deny('pushBlocked');
        // 推箱路径上玩家格或箱子格任一是单向门都禁止携箱通过
        if (gateOf(nx, ny) || gateOf(bx, by)) return deny('pushGate');
        if (blockedFor(nx, ny, dx, dy, false)) return deny('pushBlocked');

        state.history.push(snapshot());
        const oldBX = front.x, oldBY = front.y;
        front.x = bx; front.y = by;
        p.x = nx; p.y = ny;
        state.steps += 1;
        leaveCrack(oldBX, oldBY);
        emit('push', { id: front.id, x: front.x, y: front.y });
        boxReachesExit(front);
        finishWin();
        return true;
      }

      // 3. 空手普通移动
      if (blockedFor(nx, ny, dx, dy, false)) return deny('walkBlocked');
      state.history.push(snapshot());
      p.x = nx; p.y = ny;
      state.steps += 1;
      emit('walk', { x: nx, y: ny });
      return true;
    }

    function deny(reason) {
      emit('denied', { reason });
      return false;
    }

    function undo() {
      if (state.phase !== 'playing' || state.history.length === 0) return false;
      restore(state.history.pop());
      emit('undo', { steps: state.steps });
      return true;
    }

    function canUndo() {
      return state.phase === 'playing' && state.history.length > 0;
    }

    // 求解器/测试用：同关卡内导出可序列化快照并原样恢复（深拷贝隔离，UI 不使用）
    function exportState() {
      return {
        px: state.player.x, py: state.player.y, dir: state.player.dir,
        boxes: state.boxes.map(b => ({ ...b })),
        walls: [...wallSet], steps: state.steps,
        phase: state.phase, result: state.result
      };
    }
    function importState(snap) {
      state.player.x = snap.px; state.player.y = snap.py; state.player.dir = snap.dir;
      state.boxes = snap.boxes.map(b => ({ ...b }));
      wallSet = new Set(snap.walls);
      state.dynWalls = [...wallSet];
      state.steps = snap.steps;
      state.phase = snap.phase;
      state.result = snap.result;
      state.history = [];
    }

    return {
      state, startLevel, begin, retry, move, undo, canUndo,
      exportState, importState
    };
  }

  const api = { createGame };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NXEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
