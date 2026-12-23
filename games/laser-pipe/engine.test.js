/* 激光接水管：核心规则单元测试 */
const assert = require('assert');
const D = require('./data');
const Save = require('./save');
const Engine = require('./engine');
const { DIR, CELL_TYPES, getPorts, LEVELS } = D;

// 1. 配置完整性
assert.strictEqual(LEVELS.length, 30, '必须包含30个关卡');
assert.strictEqual(Save.LEVEL_COUNT, 30);
assert.ok(getPorts('straight', 0).includes(DIR.UP));
assert.strictEqual(getPorts('straight', 1).join(','), [DIR.RIGHT, DIR.LEFT].sort().join(','));
assert.strictEqual(getPorts('elbow', 0).length, 2);
assert.strictEqual(getPorts('cross', 0).length, 4);
assert.ok(CELL_TYPES.elbow.rotatable);
assert.ok(!CELL_TYPES.wall.rotatable);
assert.ok(!CELL_TYPES.sourceR.rotatable);

// 2. 状态初始化与旋转
const state = Engine.createState(1, 1);
assert.strictEqual(state.steps, 0);
assert.strictEqual(state.hasWon, false);
// 找一个可旋转格子
let rotCell = null;
for(let y=0;y<state.size;y++)for(let x=0;x<state.size;x++){
  if(Engine.canRotate(state,x,y)){ rotCell={x,y}; break; }
}
assert.ok(rotCell, '第一关必须存在可旋转格子');
const oldRot = state.grid[rotCell.y][rotCell.x].r;
assert.ok(Engine.rotateCell(state, rotCell.x, rotCell.y));
assert.strictEqual(state.steps, 1);
assert.strictEqual(state.grid[rotCell.y][rotCell.x].r, (oldRot+1)%4);

// 3. 撤销与重置
assert.ok(Engine.undo(state));
assert.strictEqual(state.steps, 0);
assert.strictEqual(state.grid[rotCell.y][rotCell.x].r, oldRot);
Engine.rotateCell(state, rotCell.x, rotCell.y);
Engine.resetLevel(state);
assert.strictEqual(state.steps, 0);
assert.strictEqual(state.history.length, 0);

// 4. 存档逻辑
const save0 = Save.sanitize({});
assert.strictEqual(save0.unlocked, 1);
const save1 = Save.recordWin(save0, 1, 3);
assert.strictEqual(save1.unlocked, 2);
assert.strictEqual(save1.stars[1], 3);
const finalSave = Save.recordWin({unlocked:30, stars:{}, muted:false}, 30, 2);
assert.strictEqual(finalSave.unlocked, 30, '最终关不越界');

// 5. 光线追踪可运行无死循环
const traceResult = Engine.traceLasers(state);
assert.ok(Array.isArray(traceResult.paths));
assert.ok(traceResult.activatedTargets instanceof Object);

// 6. 所有关卡都包含光源和终点
LEVELS.forEach((lv, idx) => {
  let sourceCount = 0, targetCount = 0;
  lv.grid.forEach(row => row.forEach(cell => {
    if (CELL_TYPES[cell.t] && CELL_TYPES[cell.t].isSource) sourceCount++;
    if (CELL_TYPES[cell.t] && CELL_TYPES[cell.t].isTarget) targetCount++;
  }));
  assert.ok(sourceCount >=1, `第${idx+1}关必须至少有一个光源`);
  assert.ok(targetCount >=1, `第${idx+1}关必须至少有一个终点`);
});

// 7. 每关必须可解，且三星=理论最短步数、二星阈值可达（防止出现无法通关的死关或不可达星级）
const { createSolver } = require('./solver');
const solver = createSolver({
  DIR_DX: D.DIR_DX, DIR_DY: D.DIR_DY, OPPOSITE: D.OPPOSITE,
  CELL_TYPES: D.CELL_TYPES, getPorts: D.getPorts
});
LEVELS.forEach((lv, idx) => {
  const min = solver.shortest(lv.size, lv.grid);
  assert.notStrictEqual(min, null, `第${idx + 1}关必须存在通关解`);
  assert.strictEqual(min, lv.star3, `第${idx + 1}关三星阈值必须等于理论最短步数`);
  assert.ok(lv.star2 > lv.star3, `第${idx + 1}关二星阈值必须高于三星`);
});
assert.ok(solver.shortest(LEVELS[0].size, LEVELS[0].grid) >= 2, '第一关为教学关，至少需要2步操作');

console.log('✅ 激光接水管核心规则测试全部通过');
