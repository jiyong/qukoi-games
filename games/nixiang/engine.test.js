const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./data.js');
const { createGame } = require('./engine.js');

const { TILE, parseMap, starsFor, LEVELS } = D;
const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

function newGame() {
  const events = [];
  const g = createGame({ onEvent: (t, p) => events.push([t, p]) });
  return { g, events };
}

// 把临时小地图注入关卡表，返回清理函数；先预检地图，避免解析失败造成残留
function withLevel(rows) {
  parseMap(rows);
  const cfg = { id: 999, name: '测试关', par: 99, hint: '', map: rows };
  LEVELS.push(cfg);
  return () => { const i = LEVELS.findIndex(l => l.id === 999); if (i >= 0) LEVELS.splice(i, 1); };
}

function start(rows) {
  const cleanup = typeof rows === 'number' ? null : withLevel(rows);
  const { g, events } = newGame();
  g.startLevel(typeof rows === 'number' ? rows : 999);
  g.begin();
  return { g, events, cleanup };
}

// 沿一串 [dx,dy,grab] 动作走，全部必须成功
function walk(g, moves) {
  for (const [dx, dy, grab = false] of moves) assert.equal(g.move(dx, dy, grab), true);
}

test('parseMap：等宽/缺玩家/缺箱子/缺出口/非法字符均抛错', () => {
  assert.throws(() => parseMap(['###', '##']), /长度必须一致/);
  assert.throws(() => parseMap(['#####', '#..B#', '#####']), /玩家起点/);
  assert.throws(() => parseMap(['#####', '#P..#', '#####']), /至少需要一个箱子/);
  assert.throws(() => parseMap(['#####', '#P.B#', '#####']), /出口 E/);
  assert.throws(() => parseMap(['#####', '#P?E#', '#####']), /未知地图字符/);
});

test('初始状态：ready -> playing，步数为 0，箱子与玩家就位', () => {
  const { g } = start(1);
  assert.equal(g.state.phase, 'playing');
  assert.equal(g.state.steps, 0);
  assert.equal(g.state.totalBoxes, 1);
  assert.equal(g.state.boxes[0].kind, 'wood');
  assert.equal(g.state.history.length, 0);
});

test('空手移动：坐标更新、计步、朝向记录，撞墙返回 false', () => {
  const t = start([
    '########',
    '#....EB#',
    '#......#',
    '#......#',
    '#P.....#',
    '########'
  ]);
  const g = t.g;
  assert.equal(g.move(1, 0, false), true);
  assert.deepEqual([g.state.player.x, g.state.player.y], [2, 4]);
  assert.equal(g.state.steps, 1);
  assert.equal(g.state.player.dir, 'right');
  assert.equal(g.move(0, 1, false), false); // 底墙
  assert.equal(g.state.steps, 1);           // 被拒不计步
  t.cleanup();
});

test('拉箱：抓住身后箱子后退，玩家与箱子同向各移一格', () => {
  const t = start([
    '########',
    '#......#',
    '#.B....#',
    '#......#',
    '#P....E#',
    '########'
  ]);
  walk(t.g, [[1, 0], [1, 0], [0, -1], [0, -1]]); // 绕到箱子右侧 (3,2)
  assert.equal(t.g.move(1, 0, true), true);       // 抓着右退
  assert.deepEqual([t.g.state.player.x, t.g.state.player.y], [4, 2]);
  assert.deepEqual([t.g.state.boxes[0].x, t.g.state.boxes[0].y], [3, 2]);
  t.cleanup();
});

test('推木箱：玩家在箱后正面前推，箱子与玩家各进一格', () => {
  const t = start([
    '########',
    '#......#',
    '#.B....#',
    '#......#',
    '#P....E#',
    '########'
  ]);
  walk(t.g, [[0, -1], [0, -1]]);                 // 绕到木箱左侧 (1,2)
  assert.equal(t.g.move(1, 0, false), true);
  assert.deepEqual([t.g.state.boxes[0].x, t.g.state.boxes[0].y], [3, 2]);
  assert.deepEqual([t.g.state.player.x, t.g.state.player.y], [2, 2]);
  t.cleanup();
});

test('铁箱：正面推返回 ironPush，绕到侧面抓拉可以拖动', () => {
  const t = start([
    '########',
    '#......#',
    '#.H....#',
    '#......#',
    '#P....E#',
    '########'
  ]);
  walk(t.g, [[0, -1], [0, -1]]);                 // 到铁箱左侧 (1,2)
  assert.equal(t.g.move(1, 0, false), false);
  assert.ok(t.events.some(([e, p]) => e === 'denied' && p.reason === 'ironPush'));
  // 绕到铁箱右侧 (3,2)
  walk(t.g, [[0, 1], [0, 1], [1, 0], [1, 0], [0, -1], [0, -1]]);
  assert.deepEqual([t.g.state.player.x, t.g.state.player.y], [3, 2]);
  assert.equal(t.g.move(1, 0, true), true);
  assert.equal(t.g.state.boxes[0].x, 3);
  t.cleanup();
});

test('单向门：空手顺箭头通过、逆行拒绝、携箱禁止通过', () => {
  const t = start([
    '########',
    '#P....E#',
    '#...v..#',
    '#B.....#',
    '########'
  ]);
  walk(t.g, [[1, 0], [1, 0], [1, 0]]);          // 到门上方 (4,1)
  assert.equal(t.g.move(0, 1, false), true);     // 顺 v 下穿过门到 (4,2)
  assert.equal(t.g.move(0, 1, false), true);     // 继续离开门到 (4,3)
  assert.equal(t.g.move(0, -1, false), false);   // 逆行重新进入门格被拒
  t.cleanup();

  const c = start([
    '#########',
    '#.......#',
    '#..B....#',
    '#..v...E#',
    '#P......#',
    '#########'
  ]);
  walk(c.g, [[0, -1], [0, -1], [0, -1], [1, 0], [1, 0]]); // 到木箱上方 (3,1)
  assert.equal(c.g.move(0, 1, false), false);     // 推箱压向门格被拒
  assert.ok(c.events.some(([e, p]) => e === 'denied' && String(p.reason).includes('Gate')));
  c.cleanup();
});

test('裂纹砖：空手走过不塌，箱子离开后塌陷为墙并封路', () => {
  const t = start([
    '########',
    '#......#',
    '#.B....#',
    '#.X....#',
    '#P....E#',
    '########'
  ]);
  // 空手踩上裂纹格再退回，地板不塌
  walk(t.g, [[1, 0], [0, -1], [0, 1]]);          // (1,4)->(2,4)->(2,3)X->(2,4)
  assert.equal(t.events.filter(([e]) => e === 'crack').length, 0);
  // 绕到木箱上方 (2,1)
  walk(t.g, [[-1, 0], [0, -1], [0, -1], [0, -1], [1, 0]]);
  assert.equal(t.g.move(0, 1, false), true);     // 推箱到裂纹格 (2,3)
  assert.equal(t.g.move(0, 1, false), true);     // 再推离到 (2,4)，裂纹塌陷
  assert.ok(t.events.some(([e]) => e === 'crack'));
  assert.ok(t.g.state.dynWalls.includes('2,3'));
  walk(t.g, [[0, -1]]);                          // 玩家先让到 (2,2)
  assert.equal(t.g.move(0, 1, false), false);    // 无法再踏回塌陷格 (2,3)
  t.cleanup();
});

test('蓝箱压按钮开门：门初始关闭，蓝箱归位按钮后大门放行并获胜', () => {
  const map = [
    '#########',
    '#......E#',
    '#.K..D..#',
    '#.b.....#',
    '#P......#',
    '#########'
  ];
  // 先验证大门关闭时无法从下方通过
  const probe = start(map);
  walk(probe.g, [[1, 0], [1, 0], [1, 0], [1, 0], [0, -1]]); // 到大门下方 (5,3)
  assert.equal(probe.g.move(0, -1, false), false);           // 门未开，上不去
  probe.cleanup();
  // 蓝箱推上按钮即归位获胜
  const t = start(map);
  walk(t.g, [[1, 0]]);                            // 到蓝箱正下方 (2,4)
  assert.equal(t.g.move(0, -1, false), true);     // 蓝箱推到 K(2,2)
  assert.equal(t.g.state.tiles[2][2], TILE.BUTTON);
  assert.equal(t.g.state.phase, 'done');
  assert.equal(t.g.state.result, 'win');
  t.cleanup();
});

test('出口传送带：木箱到达即移除，全部离场获胜并发放星级', () => {
  const t = start([
    '########',
    '#......#',
    '#.B.E..#',
    '#......#',
    '#P.....#',
    '########'
  ]);
  walk(t.g, [[0, -1], [0, -1]]);                 // 绕到木箱左侧 (1,2)
  assert.equal(t.g.move(1, 0, false), true);     // 推到 (3,2)
  assert.equal(t.g.move(1, 0, false), true);     // 推上传送带 E
  assert.equal(t.g.state.boxes.length, 0);
  assert.ok(t.events.some(([e]) => e === 'exit'));
  assert.equal(t.g.state.phase, 'done');
  assert.equal(t.g.state.result, 'win');
  assert.equal(t.g.state.stars, 3);
  t.cleanup();
});

test('撤销与重置：逐步回退坐标和步数，终局禁用撤销，retry 一切归位', () => {
  const { g } = start(1);
  g.move(0, -1, false);
  g.move(1, 0, true);
  const steps2 = g.state.steps;
  assert.equal(g.undo(), true);
  assert.equal(g.state.steps, steps2 - 1);
  g.undo();
  assert.deepEqual([g.state.player.x, g.state.player.y], [1, 5]);
  assert.equal(g.state.steps, 0);
  assert.equal(g.undo(), false);                 // 无历史可撤
  g.retry();
  assert.equal(g.state.phase, 'playing');
  assert.equal(g.state.steps, 0);
  assert.equal(g.state.boxes[0].x, 2);
});

test('starsFor：par 内三星，缓冲带二星，更远一星', () => {
  assert.equal(starsFor(10, 10), 3);
  assert.equal(starsFor(14, 10), 2);             // 10 + max(4,3) = 14
  assert.equal(starsFor(15, 10), 1);
  assert.equal(starsFor(20, 20), 3);
  assert.equal(starsFor(26, 20), 2);             // 20 + max(4,6) = 26
  assert.equal(starsFor(27, 20), 1);
});

// BFS 求解器：8 动作枚举，验证每关有解且最短步数等于 par（三星线）
function solve(cfg) {
  const g = createGame({});
  g.startLevel(cfg.id);
  g.begin();
  const keyOf = (s) => s.px + ',' + s.py + '|' +
    s.boxes.map(b => b.kind[0] + b.x + ',' + b.y).sort().join(';') + '|' +
    [...s.walls].sort().join(';');
  const NODE_LIMIT = 500000;
  const startSnap = g.exportState();
  const q = [{ s: startSnap, n: 0 }];
  const seen = new Set([keyOf(startSnap)]);
  let head = 0;
  while (head < q.length) {
    const node = q[head++];
    if (head > NODE_LIMIT) return { ok: false, reason: '节点超限' };
    if (node.s.phase === 'done' && node.s.result === 'win') return { ok: true, steps: node.n };
    g.importState(node.s);
    for (const [dx, dy] of DIRS) {
      for (const grab of [false, true]) {
        g.importState(node.s);
        if (!g.move(dx, dy, grab)) continue;
        const ns = g.exportState();
        const k = keyOf(ns);
        if (!seen.has(k)) { seen.add(k); q.push({ s: ns, n: node.n + 1 }); }
      }
    }
  }
  return { ok: false, reason: '穷尽无解' };
}

test('BFS：10 关全部可解，且最短通关步数恰好等于配置的 par', () => {
  const official = LEVELS.filter(l => l.id >= 1 && l.id <= 10);
  assert.equal(official.length, 10);
  for (const cfg of official) {
    const r = solve(cfg);
    assert.equal(r.ok, true, `第 ${cfg.id} 关《${cfg.name}》应可解（${r.reason || ''}）`);
    assert.equal(r.steps, cfg.par, `第 ${cfg.id} 关 par=${cfg.par} 与最短步 ${r.steps} 不一致`);
  }
});

test('关卡递进：四类机关均有关卡覆盖', () => {
  const all = LEVELS.flatMap(l => l.map).join('');
  assert.ok(all.includes('v') || all.includes('^'), '单向门');
  assert.ok(all.includes('X'), '裂纹砖');
  assert.ok(all.includes('H'), '铁箱');
  assert.ok(all.includes('b') && all.includes('K') && all.includes('D'), '蓝箱按钮大门');
});
