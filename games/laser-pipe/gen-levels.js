/*
 * 激光接水管：关卡逆向生成器（开发期 node 运行一次，将确定可解的关卡写死进 data.js）
 * 流程：随机自避游走生成光源->终点路径 -> 反推管道正确朝向并打乱初始角度
 *      -> 用 solver.js 光路回溯实测“真实最短步数”（直管180°等价按端口导通计）
 *      -> 仅接受最短步数落入目标难度区间的关卡，据此写死 star3/star2，保证可达且难度递增
 */
const fs = require('fs');
const path = require('path');
const { createSolver } = require('./solver');

const DIR = { UP: 0, RIGHT: 1, DOWN: 2, LEFT: 3 };
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const OPP = [2, 3, 0, 1];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const BASE_PORTS = { straight: [DIR.UP, DIR.DOWN], elbow: [DIR.UP, DIR.RIGHT] };
function getPorts(type, r) {
  return BASE_PORTS[type].map(d => (d + r) % 4);
}
function solveRotation(type, needSet) {
  const need = needSet.slice().sort((a, b) => a - b).join(',');
  for (let r = 0; r < 4; r++) {
    if (getPorts(type, r).slice().sort((a, b) => a - b).join(',') === need) return r;
  }
  throw new Error('无法求解朝向 ' + type);
}

// solver 需要的组件表（与 data.header 保持一致的关键属性）
const CELL_TYPES = {
  empty: { id: 'empty', rotatable: false },
  wall: { id: 'wall', rotatable: false },
  sourceR: { id: 'sourceR', rotatable: false, isSource: true, color: 'red' },
  sourceB: { id: 'sourceB', rotatable: false, isSource: true, color: 'blue' },
  targetR: { id: 'targetR', rotatable: false, isTarget: true, color: 'red' },
  targetB: { id: 'targetB', rotatable: false, isTarget: true, color: 'blue' },
  targetP: { id: 'targetP', rotatable: false, isTarget: true, color: 'purple' },
  straight: { id: 'straight', rotatable: true },
  elbow: { id: 'elbow', rotatable: true }
};
const solver = createSolver({ DIR_DX: DX, DIR_DY: DY, OPPOSITE: OPP, CELL_TYPES, getPorts });

function findPath(size, sx, sy, firstDir, tx, ty, rng, minLen, maxLen, blocked = null, bounds = null) {
  const xMin = bounds ? bounds.xMin : 0, xMax = bounds ? bounds.xMax : size - 1;
  const yMin = bounds ? bounds.yMin : 0, yMax = bounds ? bounds.yMax : size - 1;
  const visited = Array.from({ length: size }, () => Array(size).fill(false));
  visited[sy][sx] = true;
  const pathPts = [[sx, sy]];
  let firstUsed = false;
  function dfs(x, y) {
    if (x === tx && y === ty && pathPts.length >= minLen && pathPts.length <= maxLen) return true;
    if (pathPts.length >= maxLen) return false;
    let dirs = shuffle([0, 1, 2, 3], rng);
    if (!firstUsed) dirs = [firstDir];
    for (const d of dirs) {
      const nx = x + DX[d], ny = y + DY[d];
      if (nx < xMin || ny < yMin || nx > xMax || ny > yMax) continue;
      if (visited[ny][nx]) continue;
      if (blocked && blocked[ny][nx]) continue;
      const remain = maxLen - pathPts.length;
      if (Math.abs(nx - tx) + Math.abs(ny - ty) > remain) continue;
      if (!firstUsed && d !== firstDir) continue;
      firstUsed = true;
      visited[ny][nx] = true;
      pathPts.push([nx, ny]);
      if (dfs(nx, ny)) return true;
      pathPts.pop();
      visited[ny][nx] = false;
    }
    return false;
  }
  return dfs(sx, sy) ? pathPts : null;
}

function directionOf(a, b) {
  if (b[0] - a[0] === 1) return DIR.RIGHT;
  if (b[0] - a[0] === -1) return DIR.LEFT;
  if (b[1] - a[1] === 1) return DIR.DOWN;
  return DIR.UP;
}

// 依据路径铺管并随机打乱可转管初始角度；不在此计算步数（统一交给 solver 实测）
function buildGrid(size, paths, rng, opts = {}) {
  const grid = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => ({ t: 'empty', r: 0, d: null })));
  const pathCells = new Set();
  paths.forEach(pt => pt.forEach(([x, y]) => pathCells.add(x + ',' + y)));

  paths.forEach((p, pi) => {
    const isBlue = paths.length === 2 && pi === 1;
    const [hx, hy] = p[0];
    grid[hy][hx] = { t: isBlue ? 'sourceB' : 'sourceR', r: 0, d: directionOf(p[0], p[1]) };
    const [tx, ty] = p[p.length - 1];
    grid[ty][tx] = { t: isBlue ? 'targetB' : 'targetR', r: 0, d: null };
    for (let i = 1; i < p.length - 1; i++) {
      const [px, py] = p[i];
      const inDir = directionOf(p[i - 1], p[i]);
      const outDir = directionOf(p[i], p[i + 1]);
      const type = inDir === outDir ? 'straight' : 'elbow';
      const rStar = solveRotation(type, [OPP[inDir], outDir]);
      let r0;
      if (rng() < (opts.zeroChance || 0)) {
        r0 = rStar;
      } else {
        const k = rng() < 0.62 ? 1 : rng() < 0.95 ? 2 : 3;
        r0 = (rStar - k + 4) % 4;
      }
      grid[py][px] = { t: type, r: r0, d: null };
    }
  });

  if (opts.walls) {
    const near = new Set();
    pathCells.forEach(key => {
      const [x, y] = key.split(',').map(Number);
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d], ny = y + DY[d];
        if (nx >= 0 && ny >= 0 && nx < size && ny < size) near.add(nx + ',' + ny);
      }
    });
    const cand = [];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const key = x + ',' + y;
      if (grid[y][x].t === 'empty' && !pathCells.has(key) && !near.has(key)) cand.push([x, y]);
    }
    shuffle(cand, rng).slice(0, opts.walls).forEach(([x, y]) => { grid[y][x] = { t: 'wall', r: 0, d: null }; });
  }
  return grid;
}

const rng = mulberry32(20261223);
const levels = [];
function accept(size, grid, dual, lo, hi) {
  const m = solver.shortest(size, grid);
  if (m !== null && m >= lo && m <= hi) {
    levels.push({ size, star3: m, star2: m + Math.max(1, Math.ceil(m * 0.5)), dualColor: dual, grid, minSteps: m });
    return true;
  }
  return false;
}

// 各关目标最短步数区间（严格非递减）
const R1 = [[2, 3], [3, 4], [4, 6], [6, 8], [8, 10], [9, 11], [10, 12], [11, 13], [12, 14], [13, 16]];
const R2 = [[12, 14], [14, 16], [16, 18], [17, 19], [18, 20], [19, 21], [20, 22], [21, 23], [22, 24], [23, 26]];
const R3 = [[15, 19], [19, 22], [22, 25], [25, 28], [28, 31], [30, 34], [32, 36], [34, 38], [36, 40], [38, 43]];

const layouts1 = [
  { s: [1, 2], fd: DIR.RIGHT, t: [4, 4], min: 5, max: 6, zero: 0.5 },
  { s: [0, 1], fd: DIR.DOWN, t: [2, 5], min: 6, max: 7, zero: 0.4 },
  { s: [3, 1], fd: DIR.RIGHT, t: [2, 4], min: 6, max: 8, zero: 0.32 },
  { s: [3, 0], fd: DIR.DOWN, t: [2, 5], min: 7, max: 9, zero: 0.26 },
  { s: [1, 0], fd: DIR.DOWN, t: [5, 3], min: 8, max: 10, zero: 0.2 },
  { s: [0, 0], fd: DIR.RIGHT, t: [5, 5], min: 9, max: 11, zero: 0.16 },
  { s: [2, 0], fd: DIR.RIGHT, t: [1, 5], min: 9, max: 12, zero: 0.12 },
  { s: [4, 0], fd: DIR.LEFT, t: [1, 5], min: 10, max: 12, zero: 0.08 },
  { s: [0, 0], fd: DIR.RIGHT, t: [4, 5], min: 11, max: 13, zero: 0.04 },
  { s: [0, 5], fd: DIR.RIGHT, t: [5, 0], min: 12, max: 14, zero: 0 }
];

// 第一组
R1.forEach((range, i) => {
  const cfg = layouts1[i];
  let ok = false, tries = 0;
  while (!ok && tries++ < 3000) {
    const path = findPath(6, cfg.s[0], cfg.s[1], cfg.fd, cfg.t[0], cfg.t[1], rng, cfg.min, cfg.max);
    if (path) ok = accept(6, buildGrid(6, [path], rng, { zeroChance: cfg.zero }), false, range[0], range[1]);
  }
  if (!ok) throw new Error('第一组第' + (i + 1) + '关未能在区间内生成');
});
// 第二组（带安全墙）
R2.forEach((range, i) => {
  const walls = 2 + Math.floor(i / 3);
  const minLen = 11 + Math.floor(i / 2);
  let ok = false, tries = 0;
  while (!ok && tries++ < 4000) {
    const path = findPath(6, 0, 0, DIR.RIGHT, 5, 5, rng, minLen, minLen + 4);
    if (path) ok = accept(6, buildGrid(6, [path], rng, { zeroChance: 0, walls }), false, range[0], range[1]);
  }
  if (!ok) throw new Error('第二组第' + (i + 1) + '关未能在区间内生成');
});
// 第三组（8x8 红蓝双色，左右分区不相交）
R3.forEach((range, i) => {
  const minLen = 8 + Math.floor(i / 2);
  let ok = false, tries = 0;
  while (!ok && tries++ < 6000) {
    const red = findPath(8, 0, 0, DIR.RIGHT, 2, 7, rng, minLen, minLen + 5, null, { xMin: 0, xMax: 3, yMin: 0, yMax: 7 });
    if (!red) continue;
    const blue = findPath(8, 7, 0, DIR.DOWN, 5, 7, rng, minLen, minLen + 5, null, { xMin: 4, xMax: 7, yMin: 0, yMax: 7 });
    if (!blue) continue;
    ok = accept(8, buildGrid(8, [red, blue], rng, { zeroChance: i < 3 ? 0.15 : 0.04 }), true, range[0], range[1]);
  }
  if (!ok) throw new Error('第三组第' + (i + 1) + '关未能在区间内生成');
});

// 序列化
function cellCode(cell) {
  if (cell.t === 'empty') return 'E()';
  if (cell.t === 'wall') return 'W()';
  if (cell.t === 'sourceR' || cell.t === 'sourceB') return `c('${cell.t}',0,${cell.d})`;
  if (cell.t === 'targetR' || cell.t === 'targetB' || cell.t === 'targetP') return `c('${cell.t}')`;
  return `c('${cell.t}',${cell.r})`;
}
const gridCode = g => '[\n' + g.map(row => '      [' + row.map(cellCode).join(', ') + ']').join(',\n') + '\n    ]';
const literal = '[\n' + levels.map((lv, i) =>
  `    // 第${i + 1}关 最短${lv.minSteps}步\n    {\n      size: ${lv.size}, star3: ${lv.star3}, star2: ${lv.star2}${lv.dualColor ? ', dualColor: true' : ''},\n      grid: ${gridCode(lv.grid)}\n    }`
).join(',\n') + '\n  ]';

const header = fs.readFileSync(path.join(__dirname, 'data.header.js'), 'utf8');
fs.writeFileSync(path.join(__dirname, 'data.js'), header.replace('__LEVELS_PLACEHOLDER__', literal));

console.log('生成完成 ' + levels.length + ' 关（最短步数已经 solver 实测并落入目标区间）');
levels.forEach((lv, i) =>
  console.log(`第${String(i + 1).padStart(2)}关 size=${lv.size} 最短=${String(lv.minSteps).padStart(2)} star3=${lv.star3} star2=${lv.star2}${lv.dualColor ? ' 双色' : ''}`));
