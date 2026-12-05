const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./data.js');
const E = require('./engine.js');

const { LEVELS } = D;

function lv(id) { return LEVELS.find((l) => l.id === id); }

test('关卡解析：尺寸、起点终点与总工作量', () => {
  const s = E.createState(lv(1));
  assert.equal(s.w, 5);
  assert.equal(s.h, 5);
  assert.deepEqual(s.start, { x: 0, y: 0 });
  assert.deepEqual(s.end, { x: 4, y: 4 });
  assert.ok(s.totalWork > 0);
  assert.equal(s.workLeft, s.totalWork);
  assert.equal(s.status, 'play');
});

test('基础移动：驶入泥地扣耐久与油量无限', () => {
  const s = E.createState(lv(1));
  assert.equal(s.fuel, Infinity);
  const r = E.enter(s, 1, 0);
  assert.equal(r.ok, true);
  assert.equal(s.cells[0][1].dur, 0);
  assert.equal(s.workLeft, s.totalWork - 1);
  assert.equal(s.moves, 1);
  assert.deepEqual(s.pos, { x: 1, y: 0 });
});

test('障碍格与非相邻格拒绝进入', () => {
  const s = E.createState(lv(1));
  assert.equal(E.enter(s, 0, 1).reason, 'wall');
  assert.equal(E.enter(s, 2, 0).reason, 'far');
  assert.equal(s.moves, 0);
});

test('已铺好的普通格不能二次碾压（回退格走撤销，其他已用格拒绝）', () => {
  const s = E.createState(lv(1));
  E.enter(s, 1, 0);
  const back = E.enter(s, 0, 0); // 回到上一格：触发撤销而非二次碾压
  assert.equal(back.undo, true);
  assert.equal(s.cells[0][1].dur, 1);
  assert.equal(s.path.length, 1);
  // 构造分支局面：当前 (2,0)，邻格 (1,0) 已铺好且不是倒数第二格 => used
  s.pos = { x: 2, y: 0 };
  s.path = [{ x: 0, y: 0 }, { x: 2, y: 0 }];
  s.cells[0][1].dur = 0;
  assert.equal(E.probe(s, 1, 0), 'used');
});

test('撤销恢复耐久、路径与步数', () => {
  const s = E.createState(lv(1));
  E.enter(s, 1, 0);
  E.enter(s, 2, 0);
  assert.equal(E.undo(s), true);
  assert.equal(s.cells[0][2].dur, 1);
  assert.equal(s.moves, 1);
  assert.deepEqual(s.pos, { x: 1, y: 0 });
  assert.equal(E.undo(s), true);
  assert.equal(E.undo(s), false); // 已到起点
});

test('水泥格需压两次，重置后耐久完整恢复', () => {
  const s = E.createState(lv(3));
  const c = s.cells[2][2];
  assert.equal(c.ch, '2');
  assert.equal(c.dur, 2);
  c.dur = 0;
  E.reset(s);
  assert.equal(s.cells[2][2].dur, 2);
  assert.equal(s.resets, 1);
  assert.equal(s.path.length, 1);
});

test('单向格只接受顺箭头方向驶入', () => {
  const s = E.createState(lv(5));
  // R 格位于 (2,2)，只能从其左侧 (1,2) 向右驶入
  const rcell = s.cells[2][2];
  assert.deepEqual(rcell.dir, [1, 0]);
  // 从 (3,2) 向左驶入应被拒绝（先把位置挪到右侧邻格做纯判定）
  s.pos = { x: 3, y: 2 };
  assert.equal(E.probe(s, 2, 2), 'dir');
  // 顺向则放行（该格耐久为 1）
  s.pos = { x: 1, y: 2 };
  assert.equal(E.probe(s, 2, 2), null);
});

test('立交桥横向纵向各可走一次，同层重复拒绝', () => {
  const s = E.createState(lv(7));
  const b = s.cells[2][2];
  assert.equal(b.ch, 'B');
  assert.deepEqual([b.h, b.v], [1, 1]);
  // 横向进入消耗 h
  s.pos = { x: 1, y: 2 };
  assert.equal(E.probe(s, 2, 2), null);
  E.enter(s, 2, 2);
  assert.deepEqual([b.h, b.v], [0, 1]);
  // 继续横向离开后，若再想横向回来同层已占用
  E.enter(s, 3, 2);
  assert.equal(E.probe(s, 2, 2), 'used');
  // 纵向仍可使用（probe 返回 null 表示放行）
  s.pos = { x: 2, y: 1 };
  assert.equal(E.probe(s, 2, 2), null);
});

test('油量：每格耗油，加油站首次驶入补满，油耗尽禁行', () => {
  const s = E.createState(lv(9));
  assert.equal(s.fuel, 17);
  // 沿蛇形走到加油站 G(0,1) 共 7 步
  const route = [[1, 0], [2, 0], [3, 0], [3, 1], [2, 1], [1, 1]];
  for (const [x, y] of route) E.enter(s, x, y);
  assert.equal(s.fuel, 11);
  E.enter(s, 0, 1); // 到达加油站补满
  assert.equal(s.fuel, 17);
  // 人为耗尽油量后禁止前进
  s.fuel = 0;
  assert.equal(E.probe(s, 0, 2), 'fuel');
  // 撤销不受油量限制
  assert.equal(E.undo(s), true);
});

test('提示基于副本求解，不改变真实局面，且计数+1', () => {
  const s = E.createState(lv(1));
  const before = s.moves;
  const hint = E.useHint(s, 3);
  assert.ok(Array.isArray(hint));
  assert.equal(hint.length, 3);
  assert.equal(s.moves, before);
  assert.equal(s.status, 'play');
  assert.equal(s.hintsUsed, 1);
  assert.equal(s.hintCells.length, 3);
});

test('星级：无提示无重置三星，逐项降级', () => {
  const s = E.createState(lv(1));
  assert.equal(E.starsFor(s), 3);
  s.hintsUsed = 1;
  assert.equal(E.starsFor(s), 2);
  s.resets = 1;
  assert.equal(E.starsFor(s), 1);
});

test('全部 10 关均可求解且满足胜利条件', () => {
  for (const level of LEVELS) {
    const s = E.createState(level);
    const route = E.solve(s);
    assert.ok(route, `第 ${level.id} 关应存在解`);
    // 真实地按解走一遍，确认终局胜利
    const play = E.createState(level);
    for (const p of route.slice(1)) {
      const r = E.enter(play, p.x, p.y);
      assert.equal(r.ok, true, `第 ${level.id} 关解路径移动失败`);
    }
    assert.equal(play.status, 'win', `第 ${level.id} 关走完解应胜利`);
    assert.equal(play.workLeft, 0);
    if (play.end) assert.deepEqual(play.pos, play.end);
  }
});

test('求解路线长度不超过总工作量+1（含起点）', () => {
  for (const level of LEVELS) {
    const s = E.createState(level);
    const route = E.solve(s);
    assert.ok(route.length <= s.totalWork + 1, `第 ${level.id} 关路线异常`);
    assert.ok(route.length >= 2);
  }
});
