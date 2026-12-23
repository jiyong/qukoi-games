const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./data.js');
const E = require('./engine.js');

const { CFG } = D;

// 确定性伪随机（线性同余），避免随机用例抖动
function makeRng(seed) {
  let s = seed || 1234567;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function newGame(seed) {
  const events = [];
  const g = E.createGame({ rng: makeRng(seed), onEvent: (t, p) => events.push([t, p]) });
  return { g, events };
}

function frames(g, n) {
  for (let i = 0; i < n; i++) g.tick(1 / 60);
}

// 从发射器指向目标的瞄准角
function aimAt(g, x, y) {
  g.setAimAngle(Math.atan2(y - CFG.LAUNCH_Y, x - CFG.LAUNCH_X));
}

function clearField(g) {
  g.state.blocks = [];
  g.state.items = [];
}

// ---------------- 纯数值与几何 ----------------

test('血量公式随回合线性增长并受随机值影响', () => {
  assert.equal(D.computeHp(1, 0), 1);
  assert.equal(D.computeHp(1, 1), 1);
  assert.equal(D.computeHp(10, 0), 6);
  assert.equal(D.computeHp(10, 1), 11);
  assert.ok(D.computeHp(100, 0) >= 1);
});

test('每回合图形数递增且不超过上限、至少留两列空位', () => {
  const seq = [1, 2, 2, 3, 3, 4, 4, 5, 5];
  seq.forEach((expect, i) => assert.equal(D.rowBlockCount(i + 1), expect));
  for (let r = 1; r <= 50; r++) {
    assert.ok(D.rowBlockCount(r) <= CFG.MAX_BLOCKS);
    assert.ok(CFG.COLS - D.rowBlockCount(r) >= 2);
  }
});

test('镜面反射：垂直向上撞顶后方向反转', () => {
  const r = E.reflect(0, -1, 0, -1);
  assert.equal(Math.abs(r.vx) < 1e-9, true);
  assert.equal(Math.abs(r.vy - 1) < 1e-9, true);
});

test('近水平速度被赋予最小垂直分量且总速率恒定', () => {
  const r = E.ensureMinVy(CFG.BALL_SPEED, 0);
  assert.ok(Math.abs(r.vy) >= 0.15 * CFG.BALL_SPEED);
  assert.ok(Math.abs(Math.hypot(r.vx, r.vy) - CFG.BALL_SPEED) < 1e-6);
});

test('圆与正方形碰撞法线：正上方命中法线朝上', () => {
  const r = E.circleVsRect(0, -29, 7, 0, 0, 23);
  assert.equal(r.hit, true);
  assert.equal(r.ny < 0, true);
  assert.equal(Math.abs(r.nx) < 1e-9, true);
  assert.equal(E.circleVsRect(0, -60, 7, 0, 0, 23).hit, false);
});

test('圆与圆碰撞判定', () => {
  assert.equal(E.circleVsCircle(0, 25, 7, 0, 0, 23).hit, true);
  assert.equal(E.circleVsCircle(0, 40, 7, 0, 0, 23).hit, false);
});

test('圆与三角形：外侧命中、内部穿透与朝外法线', () => {
  const verts = E.triVerts(0, 0);
  const outside = E.circleVsTri(0, -24, 7, verts);
  assert.equal(outside.hit, true);
  assert.equal(outside.ny < 0, true);
  assert.equal(E.circleVsTri(0, -40, 7, verts).hit, false);
  const inside = E.circleVsTri(0, 0, 7, verts);
  assert.equal(inside.hit, true);
  assert.equal(inside.inside, true);
});

// ---------------- 状态机与回合 ----------------

test('开局即生成第一行，处于瞄准阶段且初始 1 球', () => {
  const { g } = newGame();
  assert.equal(g.state.phase, 'aiming');
  assert.equal(g.state.round, 1);
  assert.equal(g.state.ballCount, 1);
  assert.equal(g.state.blocks.length, D.rowBlockCount(1));
  const cols = g.state.blocks.map((b) => b.col);
  assert.equal(new Set(cols).size, cols.length);
  assert.ok(cols.every((c) => c >= 0 && c < CFG.COLS));
});

test('发射后进入射击阶段，全部小球依次入列', () => {
  const { g } = newGame();
  clearField(g);
  g.injectBlock(0, 5, 99);
  g.setAimAngle(-Math.PI / 2);
  assert.equal(g.launch(), true);
  assert.equal(g.state.phase, 'shooting');
  assert.equal(g.state.fired, 1);
  assert.equal(g.state.pending, 0);
});

test('瞄准角被钳制在向上扇形内', () => {
  const { g } = newGame();
  g.setAimPoint(CFG.LAUNCH_X, CFG.LAUNCH_Y + 200); // 直指正下方
  const diff = Math.abs(g.state.aimAngle + Math.PI / 2);
  assert.ok(diff <= CFG.MAX_AIM_DEG * Math.PI / 180 + 1e-9);
});

test('小球撞顶墙反弹为向下运动', () => {
  const { g } = newGame();
  clearField(g);
  g.state.phase = 'shooting';
  g.state.fired = 1;
  g.state.balls.push({ x: CFG.LAUNCH_X, y: 300, vx: 0, vy: -CFG.BALL_SPEED, active: true, life: 0 });
  frames(g, 60);
  const ball = g.state.balls[0];
  assert.ok(ball.vy > 0);
});

test('撞击图形减 1 血并按原路反弹，血未尽不消除', () => {
  const { g } = newGame(11);
  clearField(g);
  const b = g.injectBlock(3, 1, 3, 'square');
  aimAt(g, b.x, b.y);
  g.launch();
  frames(g, 150);
  assert.equal(b.hp, 2);
  assert.equal(g.state.blocks.includes(b), true);
});

test('血量归零消除并结算 1 次撞击 + 10 分消除分', () => {
  const { g } = newGame(23);
  clearField(g);
  const b = g.injectBlock(3, 1, 1, 'circle');
  aimAt(g, b.x, b.y);
  g.launch();
  frames(g, 240);
  assert.equal(g.state.blocks.includes(b), false);
  assert.equal(g.state.score, CFG.SCORE_HIT + CFG.SCORE_BREAK);
});

test('三角形图形同样可被撞击消除', () => {
  const { g } = newGame(31);
  clearField(g);
  const b = g.injectBlock(3, 1, 1, 'triangle');
  aimAt(g, b.x, b.y);
  g.launch();
  frames(g, 240);
  assert.equal(g.state.blocks.includes(b), false);
});

test('全部小球回收后回合结算：旧图形下移一行、回合 +1', () => {
  const { g } = newGame(41);
  clearField(g);
  const b = g.injectBlock(0, 5, 99);
  const oldY = b.y;
  g.setAimAngle(-Math.PI / 2);
  g.launch();
  frames(g, 360);
  assert.equal(g.state.phase, 'aiming');
  assert.equal(g.state.round, 2);
  assert.equal(b.row, 6);
  assert.ok(b.y > oldY);
  assert.equal(g.state.blocks.filter((x) => x.row === 0).length, D.rowBlockCount(2));
});

test('图形底边越过警戒线时游戏结束', () => {
  const { g } = newGame(51);
  clearField(g);
  g.injectBlock(3, 9, 99); // 下移后进入 row 10，底边越过 DANGER_Y
  g.settle();
  assert.equal(g.state.phase, 'gameover');
  assert.equal(g.state.result.round, 2);
});

test('道具随队下移但触底不判负', () => {
  const { g } = newGame(61);
  clearField(g);
  const it = g.injectItem('ball', 3, 9);
  g.settle();
  assert.equal(g.state.phase, 'aiming');
  assert.equal(it.row, 10);
});

test('+1 球道具：击中后永久加球，下回合发射数增加', () => {
  const { g } = newGame(71);
  clearField(g);
  const it = g.injectItem('ball', 3, 1);
  aimAt(g, it.x, it.y);
  g.launch();
  frames(g, 360);
  assert.equal(g.state.items.includes(it), false);
  assert.equal(g.state.ballCount, 2);
  assert.equal(g.state.phase, 'aiming');
  g.setAimAngle(-Math.PI / 2);
  g.launch();
  assert.equal(g.state.ballCount, 2);
  assert.equal(g.state.pending, 1); // 首球已发，余 1 球待发
});

test('激光道具：清除同行同列的十字图形', () => {
  const { g, events } = newGame(81);
  clearField(g);
  g.injectItem('laser', 3, 3);
  g.injectBlock(3, 1, 1);   // 同列（道具上方，不挡来路）
  g.injectBlock(5, 3, 1);   // 同行
  const survivor = g.injectBlock(0, 0, 1);
  aimAt(g, D.cellCenter(3, 3).x, D.cellCenter(3, 3).y);
  g.launch();
  frames(g, 240);
  // 结算会在 row 0 生成新行，只校验道具触发前已存在图形的残留情况
  const oldBlocks = g.state.blocks.filter((b) => b.row > 0);
  assert.equal(oldBlocks.length, 1);
  assert.equal(oldBlocks[0], survivor);
  assert.ok(events.some(([t]) => t === 'laser'));
});

test('炸弹道具：仅清除 3×3 范围内图形', () => {
  const { g, events } = newGame(91);
  clearField(g);
  g.injectItem('bomb', 3, 3);
  g.injectBlock(2, 3, 1);   // 相邻，清除
  g.injectBlock(4, 4, 1);   // 对角，清除
  const far1 = g.injectBlock(5, 3, 1); // 横向距离 2，保留
  const far2 = g.injectBlock(3, 1, 1); // 纵向距离 2，保留
  aimAt(g, D.cellCenter(3, 3).x, D.cellCenter(3, 3).y);
  g.launch();
  frames(g, 240);
  const oldBlocks = g.state.blocks.filter((b) => b.row > 0);
  assert.equal(oldBlocks.length, 2);
  assert.ok(oldBlocks.includes(far1));
  assert.ok(oldBlocks.includes(far2));
  assert.ok(events.some(([t]) => t === 'bomb'));
});

test('restart 完整重置局内状态', () => {
  const { g } = newGame(101);
  g.state.score = 500;
  g.state.ballCount = 9;
  g.state.round = 8;
  g.restart();
  assert.equal(g.state.score, 0);
  assert.equal(g.state.ballCount, 1);
  assert.equal(g.state.round, 1);
  assert.equal(g.state.phase, 'aiming');
  assert.equal(g.state.blocks.length >= 1, true);
});

test('连续推进 8 个回合：行列始终合法且每行图形不超限', () => {
  const { g } = newGame(202);
  for (let r = 1; r <= 8; r++) {
    const row0 = g.state.blocks.filter((b) => b.row === 0);
    assert.equal(row0.length, D.rowBlockCount(r));
    assert.ok(row0.every((b) => b.col >= 0 && b.col < CFG.COLS));
    g.settle();
    if (g.state.phase === 'gameover') break;
  }
  // 最早的图形 8 次下移后位于 row 8，底边仍在警戒线上方
  assert.equal(g.state.round, 9);
  assert.equal(g.state.phase, 'aiming');
});

test('再推进至 row 10 时图形触底结束（共 10 次结算）', () => {
  const { g } = newGame(202);
  for (let r = 0; r < 10; r++) g.settle();
  assert.equal(g.state.phase, 'gameover');
});
