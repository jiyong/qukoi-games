/* 激光接水管：核心解谜引擎（纯逻辑无DOM） */
(function (root) {
  'use strict';
  const D = (typeof module !== 'undefined' && module.exports) ? require('./data') : root.LPData;
  const { DIR, DIR_DX, DIR_DY, OPPOSITE, CELL_TYPES, getPorts, LEVELS } = D;

  function cloneGrid(grid) {
    return grid.map(row => row.map(cell => ({ t: cell.t, r: cell.r, d: cell.d })));
  }

  function createState(levelIdx, unlocked) {
    const level = LEVELS[levelIdx - 1];
    return {
      level: levelIdx,
      size: level.size,
      initialGrid: cloneGrid(level.grid),
      grid: cloneGrid(level.grid),
      steps: 0,
      history: [],
      unlocked: unlocked || 1,
      laserPaths: [],
      activatedTargets: {},
      hasWon: false,
      lastStars: 0
    };
  }

  function loadLevel(state, levelIdx) {
    const fresh = createState(levelIdx, state.unlocked);
    Object.keys(state).forEach(k => delete state[k]);
    Object.assign(state, fresh);
    return state;
  }

  function canRotate(state, x, y) {
    if (x < 0 || y < 0 || x >= state.size || y >= state.size) return false;
    const cell = state.grid[y][x];
    return !!CELL_TYPES[cell.t] && CELL_TYPES[cell.t].rotatable;
  }

  function rotateCell(state, x, y) {
    if (!canRotate(state, x, y) || state.hasWon) return false;
    state.history.push(cloneGrid(state.grid));
    const cell = state.grid[y][x];
    cell.r = (cell.r + 1) % 4;
    state.steps++;
    traceLasers(state);
    checkWin(state);
    return true;
  }

  function undo(state) {
    if (state.history.length === 0 || state.hasWon) return false;
    state.grid = state.history.pop();
    state.steps = Math.max(0, state.steps - 1);
    traceLasers(state);
    state.hasWon = false;
    return true;
  }

  function resetLevel(state) {
    state.grid = cloneGrid(state.initialGrid);
    state.steps = 0;
    state.history = [];
    state.hasWon = false;
    traceLasers(state);
    return true;
  }

  // 光线追踪：返回路径段与激活终点
  function traceLasers(state) {
    const paths = [];
    const activated = {};
    const visited = new Set();
    const queue = [];
    const size = state.size;

    // 初始化所有光源
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const cell = state.grid[y][x];
        const def = CELL_TYPES[cell.t];
        if (def.isSource) {
          const dir = cell.d;
          queue.push({ x, y, outDir: dir, color: def.color, fromX: x, fromY: y });
        }
      }
    }

    while (queue.length) {
      const beam = queue.shift();
      const nx = beam.x + DIR_DX[beam.outDir];
      const ny = beam.y + DIR_DY[beam.outDir];
      // 出界
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) {
        paths.push({ x1: beam.x, y1: beam.y, x2: beam.x + DIR_DX[beam.outDir], y2: beam.y + DIR_DY[beam.outDir], color: beam.color });
        continue;
      }
      const nextCell = state.grid[ny][nx];
      const nextDef = CELL_TYPES[nextCell.t];
      const entryDir = OPPOSITE[beam.outDir];
      const visitKey = `${nx},${ny},${beam.outDir},${beam.color}`;

      // 墙/空地：光截止
      if (nextDef.id === 'empty' || nextDef.id === 'wall') {
        paths.push({ x1: beam.x, y1: beam.y, x2: nx, y2: ny, color: beam.color, blocked: true });
        continue;
      }
      if (visited.has(visitKey)) continue;
      visited.add(visitKey);

      // 终点判定
      if (nextDef.isTarget) {
        let ok = false;
        if (nextDef.color === beam.color) ok = true;
        // 紫终点接受混合紫光
        if (nextDef.color === 'purple' && beam.color === 'purple') ok = true;
        if (ok) activated[`${nx},${ny}`] = beam.color;
        paths.push({ x1: beam.x, y1: beam.y, x2: nx, y2: ny, color: beam.color });
        continue;
      }

      // 管道：检查入射接口
      const ports = getPorts(nextCell.t, nextCell.r);
      if (!ports.includes(entryDir)) {
        paths.push({ x1: beam.x, y1: beam.y, x2: nx, y2: ny, color: beam.color, blocked: true });
        continue;
      }

      paths.push({ x1: beam.x, y1: beam.y, x2: nx, y2: ny, color: beam.color });

      // 找所有出口（除入射口），十字/三通多出口分光
      const exits = ports.filter(p => p !== entryDir);
      let outColor = beam.color;
      // 棱镜混色：如果该棱镜已经有另一色光经过，混合为紫色
      if (nextDef.mix) {
        const hasOther = visited.has(`${nx},${ny},${beam.outDir},${beam.color === 'red' ? 'blue' : 'red'}`);
        if (hasOther || beam.color === 'purple') outColor = 'purple';
      }

      exits.forEach(outDir => {
        queue.push({ x: nx, y: ny, outDir, color: outColor, fromX: nx, fromY: ny });
      });
    }

    state.laserPaths = paths;
    state.activatedTargets = activated;
    return { paths, activatedTargets: activated };
  }

  function checkWin(state) {
    const size = state.size;
    let totalTargets = 0;
    let hitTargets = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const def = CELL_TYPES[state.grid[y][x].t];
        if (def.isTarget) {
          totalTargets++;
          if (state.activatedTargets[`${x},${y}`]) hitTargets++;
        }
      }
    }
    state.hasWon = totalTargets > 0 && hitTargets === totalTargets;
    if (state.hasWon) {
      const conf = LEVELS[state.level - 1];
      if (state.steps <= conf.star3) state.lastStars = 3;
      else if (state.steps <= conf.star2) state.lastStars = 2;
      else state.lastStars = 1;
    }
    return state.hasWon;
  }

  function getStars(state) {
    if (!state.hasWon) return 0;
    return state.lastStars;
  }

  const api = {
    createState, loadLevel, canRotate, rotateCell, undo, resetLevel,
    traceLasers, checkWin, getStars, cloneGrid
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LPEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
