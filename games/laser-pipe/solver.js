/*
 * 通用光路最短步数求解器（纯逻辑、零外部依赖，helpers 由调用方注入）
 * 方法：沿真实光路回溯，遇到未确定的可转管时枚举“能让光入射”的朝向并按点击代价升序分支，
 *      分支限界求最少顺时针点击数；直管 180° 等价等情况按端口导通自动取最小代价。
 * helpers: { DIR_DX, DIR_DY, OPPOSITE, CELL_TYPES, getPorts }
 * 返回最短步数（初始即通返回 0），无解返回 null。
 */
function createSolver(H) {
  const { DIR_DX, DIR_DY, OPPOSITE, CELL_TYPES, getPorts } = H;

  function shortest(size, grid) {
    const rotIdx = {};
    const r0 = [];
    let ri = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (CELL_TYPES[grid[y][x].t].rotatable) { rotIdx[x + ',' + y] = ri; r0.push(grid[y][x].r); ri++; }
    }
    const chosen = new Array(ri).fill(-1);
    const sources = [], targets = [];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const def = CELL_TYPES[grid[y][x].t];
      if (def.isSource) sources.push({ x, y, d: grid[y][x].d, color: def.color });
      if (def.isTarget) targets.push({ x, y, color: def.color });
    }
    const totalT = targets.length;
    const hit = new Set();
    let best = Infinity;

    function nextSource(si, cost) {
      if (si + 1 >= sources.length) {
        if (hit.size === totalT) best = Math.min(best, cost);
        return;
      }
      const s = sources[si + 1];
      beam(s.x, s.y, s.d, s.color, cost, si + 1);
    }

    function beam(x, y, outDir, color, cost, si) {
      if (cost >= best) return;
      const nx = x + DIR_DX[outDir], ny = y + DIR_DY[outDir];
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) { nextSource(si, cost); return; }
      const cell = grid[ny][nx], def = CELL_TYPES[cell.t];
      if (def.id === 'empty' || def.id === 'wall') { nextSource(si, cost); return; }
      if (def.isTarget) {
        const matched = def.color === color || (def.color === 'purple' && color === 'purple');
        if (matched) hit.add(nx + ',' + ny);
        nextSource(si, cost);
        if (matched) hit.delete(nx + ',' + ny);
        return;
      }
      // 其余不可转组件（如光源本身）：光束截止，不再传播
      if (!def.rotatable) { nextSource(si, cost); return; }
      const entry = OPPOSITE[outDir];
      const id = rotIdx[nx + ',' + ny];
      if (chosen[id] !== -1) {
        const ports = getPorts(cell.t, chosen[id]);
        if (!ports.includes(entry)) return;
        ports.filter(p => p !== entry).forEach(ex => beam(nx, ny, ex, color, cost, si));
        return;
      }
      const cand = [];
      for (let r = 0; r < 4; r++) {
        if (getPorts(cell.t, r).includes(entry)) cand.push({ r, k: (r - r0[id] + 4) % 4 });
      }
      cand.sort((a, b) => a.k - b.k);
      for (const c of cand) {
        chosen[id] = c.r;
        const ports = getPorts(cell.t, c.r);
        ports.filter(p => p !== entry).forEach(ex => beam(nx, ny, ex, color, cost + c.k, si));
        chosen[id] = -1;
      }
    }

    const s0 = sources[0];
    if (!s0) return null;
    beam(s0.x, s0.y, s0.d, s0.color, 0, 0);
    return best === Infinity ? null : best;
  }

  return { shortest };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createSolver };
