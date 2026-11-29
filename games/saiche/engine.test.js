const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./data.js');
const { createGame } = require('./engine.js');

const { CFG } = D;

// 确定性随机源
function fakeRng(v) {
  let seq = 0;
  const vals = Array.isArray(v) ? v : null;
  return function () {
    if (vals) return vals[seq++ % vals.length];
    return typeof v === 'function' ? v(seq++) : v;
  };
}

function newGame(rngValue = 0.5) {
  const events = [];
  const g = createGame({ rng: fakeRng(rngValue), onEvent: (t, p) => events.push([t, p]) });
  return { g, events };
}

// 推进到比赛开始
function startRace(g, carNo, level) {
  g.startLevel(level || 1, 1);
  g.chooseCar(carNo || 1);
  assert.equal(g.state.phase, 'countdown');
  g.tick(CFG.COUNTDOWN_TIME + 0.01, {});
  assert.equal(g.state.phase, 'racing');
}

test('初始状态为选车阶段，倒计时 20 秒', () => {
  const { g } = newGame();
  g.startLevel(1, 1);
  assert.equal(g.state.phase, 'select');
  assert.equal(g.state.selectTimer, CFG.SELECT_TIME);
  assert.equal(g.state.level, 1);
  assert.equal(g.state.cars.length, 0);
});

test('20 秒未选车，首关默认 1 号车；之后关卡沿用上关选择', () => {
  const { g } = newGame();
  g.startLevel(1, 1);
  g.tick(CFG.SELECT_TIME + 0.1, {});
  assert.equal(g.state.phase, 'countdown');
  assert.equal(g.state.selectedCar, 1);

  g.startLevel(2, 7);
  g.tick(CFG.SELECT_TIME + 0.1, {});
  assert.equal(g.state.selectedCar, 7);
});

test('手动选车后进入发车倒计时，场上共 10 辆车且玩家被正确标记', () => {
  const { g } = newGame();
  startRace(g, 3);
  assert.equal(g.state.cars.length, 10);
  assert.equal(g.player.no, 3);
  assert.equal(g.state.cars.filter(c => c.isPlayer).length, 1);
  // 玩家固定第二排首位发车
  assert.equal(g.player.y, -(CFG.CAR_H + 24));
});

test('非法车辆编号被忽略', () => {
  const { g } = newGame();
  g.startLevel(1, 1);
  g.chooseCar(0);
  g.chooseCar(11);
  assert.equal(g.state.phase, 'select');
  g.chooseCar(5);
  assert.equal(g.state.selectedCar, 5);
});

test('发车倒计时结束前车辆保持静止', () => {
  const { g } = newGame();
  g.startLevel(1, 1);
  g.chooseCar(1);
  g.tick(2, {});
  assert.equal(g.state.phase, 'countdown');
  assert.equal(g.player.speed, 0);
  assert.equal(g.player.y, -(CFG.CAR_H + 24));
});

test('车辆只能向前，速度不会为负', () => {
  const { g } = newGame();
  startRace(g, 1);
  for (let i = 0; i < 30; i++) g.tick(0.1, {});
  assert.ok(g.player.speed >= 0);
  assert.ok(g.player.y < 0 || g.player.y >= -(CFG.CAR_H + 24));
});

test('横向移动受道路边界约束', () => {
  const { g } = newGame();
  startRace(g, 1);
  for (let i = 0; i < 200; i++) g.tick(0.05, { right: true });
  const max = CFG.ROAD_WIDTH / 2 - CFG.CAR_W / 2 - 2;
  assert.ok(g.player.x <= max + 0.001);
});

test('与邻道车辆并行时变道被挡住', () => {
  const { g } = newGame();
  startRace(g, 1);
  const blocker = g.state.cars.find(c => !c.isPlayer && Math.abs(c.x - (g.player.x + CFG.LANE_WIDTH)) < 1);
  assert.ok(blocker);
  blocker.x = D.laneCenter(g.player.lane + 1);
  blocker.y = g.player.y; // 完全并行
  for (let i = 0; i < 10; i++) g.tick(0.1, { right: true });
  // 持续向右也无法切入并行车辆所在车道，被挡在碰撞盒外
  assert.ok(g.player.x < blocker.x);
  assert.ok(Math.abs(g.player.x - blocker.x) >= CFG.CAR_W * 0.92 - 0.5);
});

test('同车道追上前车会被迫跟车，无法穿越', () => {
  const { g } = newGame();
  startRace(g, 1);
  const leader = g.state.cars.find(c => !c.isPlayer && Math.abs(c.x - g.player.x) < 1 && c.y > g.player.y);
  assert.ok(leader);
  for (let i = 0; i < 120; i++) g.tick(0.1, {});
  assert.ok(g.player.y <= leader.y - CFG.CAR_H - CFG.FOLLOW_GAP + 0.5);
});

test('氮气加速持续 5 秒后进入 15 秒冷却，冷却中无法再次释放', () => {
  const { g } = newGame();
  startRace(g, 1);
  g.tick(0.1, { boost: true });
  assert.equal(g.player.boost.active, true);
  assert.equal(g.player.boost.t, CFG.BOOST_DURATION);

  for (let i = 0; i < 55; i++) g.tick(0.1, { boost: true }); // 5.5 秒，确保持续期结束
  assert.equal(g.player.boost.active, false);
  assert.ok(g.player.boost.cooldown > CFG.BOOST_COOLDOWN - 1);

  g.tick(0.1, { boost: true });
  assert.equal(g.player.boost.active, false);

  for (let i = 0; i < 160; i++) g.tick(0.1, { boost: false }); // 冷却走完
  assert.equal(g.player.boost.cooldown, 0);
  g.tick(0.1, { boost: true });
  assert.equal(g.player.boost.active, true);
});

test('前 3 关无路面道具，第 4 关开始生成', () => {
  for (const lv of [1, 2, 3]) {
    const g1 = newGame().g;
    g1.startLevel(lv, 1);
    g1.chooseCar(1);
    assert.equal(g1.state.pickups.length, 0);
  }
  const g4 = newGame().g;
  g4.startLevel(4, 1);
  g4.chooseCar(1);
  assert.ok(g4.state.pickups.length > 0);
  assert.ok(g4.state.pickups.every(p => p.type === 'fast' || p.type === 'slow'));
});

test('压上加速带后获得 10 秒加速效果', () => {
  const { g } = newGame();
  startRace(g, 1, 4);
  g.state.cars.forEach(c => { if (!c.isPlayer) c.y = -4000; });
  g.state.pickups = [{
    id: 999, y: g.player.y + 60, lane: g.player.lane,
    x: g.player.x, type: 'fast', taken: false
  }];
  for (let i = 0; i < 20; i++) g.tick(0.1, {});
  assert.equal(g.player.effect.type, 'fast');
  assert.ok(g.player.effect.t >= 8 && g.player.effect.t <= CFG.PICKUP_DURATION);
});

test('减速带产生减速效果，第 9 关护盾可自动抵消一次', () => {
  const g8 = newGame().g;
  startRace(g8, 1, 8);
  g8.state.cars.forEach(c => { if (!c.isPlayer) c.y = -4000; });
  g8.state.pickups = [{ id: 1, y: g8.player.y + 60, lane: g8.player.lane, x: g8.player.x, type: 'slow', taken: false }];
  for (let i = 0; i < 20; i++) g8.tick(0.1, {});
  assert.equal(g8.player.effect.type, 'slow');

  const g9 = newGame().g;
  startRace(g9, 1, 9);
  assert.equal(g9.state.params.slowShield, 1);
  g9.state.cars.forEach(c => { if (!c.isPlayer) c.y = -4000; });
  g9.state.pickups = [{ id: 2, y: g9.player.y + 60, lane: g9.player.lane, x: g9.player.x, type: 'slow', taken: false }];
  for (let i = 0; i < 20; i++) g9.tick(0.1, {});
  assert.equal(g9.player.effect.type, null);
  assert.equal(g9.state.params.slowShield, 0);
});

test('玩家率先冲线获得第 1 名并判胜', () => {
  const { g } = newGame();
  startRace(g, 1);
  g.player.y = CFG.TRACK_LENGTH - 20;
  g.tick(0.5, {});
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'win');
  assert.equal(g.state.resultRank, 1);
  assert.equal(g.player.finished, true);
});

test('AI 率先冲线则玩家判负', () => {
  const { g } = newGame();
  startRace(g, 1);
  const ai = g.state.cars.find(c => !c.isPlayer);
  ai.y = CFG.TRACK_LENGTH - 20;
  g.tick(0.5, {});
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'lose');
  assert.ok(g.state.resultRank > 1);
});

test('结算后比赛状态冻结', () => {
  const { g } = newGame();
  startRace(g, 1);
  g.player.y = CFG.TRACK_LENGTH - 20;
  g.tick(0.5, {});
  const t = g.state.raceTime;
  g.tick(2, {});
  assert.equal(g.state.raceTime, t);
});

test('retry 可用同一辆车重新开始本关', () => {
  const { g } = newGame();
  startRace(g, 6);
  g.player.y = CFG.TRACK_LENGTH - 20;
  g.tick(0.5, {});
  assert.equal(g.state.phase, 'done');
  g.retry();
  assert.equal(g.state.phase, 'countdown');
  assert.equal(g.state.selectedCar, 6);
  assert.equal(g.state.result, null);
  assert.equal(g.player.finished, false);
});

test('实时名次按赛程进度排列', () => {
  const { g } = newGame();
  startRace(g, 2);
  g.player.y = 1500;
  const ranks = g.rankings();
  const me = ranks.find(r => r.isPlayer);
  assert.equal(me.rank, 1);
  assert.equal(ranks.length, 10);
});

test('10 关强化参数逐级解锁且均为非攻击类', () => {
  const p1 = D.upgradeParams(1);
  assert.equal(p1.boostMul, CFG.BOOST_MUL);
  assert.equal(p1.boostDuration, 5);
  assert.equal(p1.boostCooldown, 15);
  assert.equal(p1.startDash, false);

  const p10 = D.upgradeParams(10);
  assert.equal(p10.boostMul, 1.6);
  assert.equal(p10.boostDuration, 7);
  assert.equal(p10.boostCooldown, 11);
  assert.equal(p10.startDash, true);
  assert.equal(p10.slowShield, 1);
  assert.equal(D.UPGRADES.length, 10);
});

test('关卡全场速度与 AI 竞争力逐关递增', () => {
  for (let i = 1; i < D.LEVELS.length; i++) {
    assert.ok(D.LEVELS[i].speedMul > D.LEVELS[i - 1].speedMul);
    assert.ok(D.LEVELS[i].aiMul > D.LEVELS[i - 1].aiMul);
    assert.ok(D.LEVELS[i].aiSmart > D.LEVELS[i - 1].aiSmart);
  }
});
