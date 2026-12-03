const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./data.js');
const { createGame } = require('./engine.js');

const { CFG, VEHICLES } = D;

// 确定性伪随机（LCG），保证关卡仿真可复现
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function newGame(rng) {
  const events = [];
  const g = createGame({ rng: rng || seeded(20261202), onEvent: (t, p) => events.push([t, p]) });
  return { g, events };
}

function wait(g, sec) {
  for (let i = 0; i < Math.ceil(sec * 60); i++) g.tick(1 / 60);
}

function start(g, id) {
  g.startLevel(id || 1);
  g.begin();
  assert.equal(g.state.phase, 'playing');
}

// 注入一辆可控车，默认静止在路障防线上（车道 2）
function inject(g, type, opts = {}) {
  const v = VEHICLES[type];
  const lane = opts.lane ?? 2;
  const car = {
    id: ++g.state._seq, type, lane,
    x: opts.x ?? CFG.BARRIER_X,
    y: D.laneCenterY(lane),
    hp: opts.hp ?? v.hp, maxHp: v.hp,
    speed: opts.speed ?? 0, w: v.w, h: v.h,
    stopT: 0, engaged: false, dead: false, phase: 0
  };
  g.state.cars.push(car);
  return car;
}

// 制造一次接触撞击；再把车拉到远处一帧完成脱离，使下一次接触可重新结算
function hitOnce(g, car) {
  car.x = CFG.BARRIER_X;
  car.engaged = false;
  car.stopT = 0;
  g.tick(1 / 60);
  car.x = 120;
  car.engaged = false;
  g.tick(1 / 60);
}

test('第 1 关开局：楼房满血、路障居中完好、车队时间表与配置一致', () => {
  const { g } = newGame();
  g.startLevel(1);
  assert.equal(g.state.phase, 'ready');
  assert.equal(g.state.buildingHp, 10);
  assert.equal(g.state.barrier.lane, 2);
  assert.equal(g.state.barrier.mode, 'normal');
  assert.equal(g.state.schedule.length, 12);
  assert.equal(g.state.score, 0);
});

test('ready 阶段 tick 不推进时间、不出车', () => {
  const { g } = newGame();
  g.startLevel(1);
  wait(g, 2);
  assert.equal(g.state.time, 0);
  assert.equal(g.state.cars.length, 0);
});

test('路障全屏移动：指针目标平滑跟随，超出路面自动钳制并同步车道', () => {
  const { g } = newGame();
  start(g);
  const b = g.state.barrier;
  const step = CFG.BARRIER.moveSpeed / 60;           // 每帧位移上限
  g.setPointer(9999, 9999);
  g.tick(1 / 60);
  // 单帧无法到达，沿右上方向逼近而非瞬移
  assert.ok(b.x > CFG.BARRIER_X && b.y > D.laneCenterY(2));
  for (let i = 0; i < 120; i++) g.tick(1 / 60);
  const maxX = CFG.WORLD_W - CFG.BARRIER.w / 2;
  const maxY = CFG.WORLD_H - CFG.BARRIER.h / 2;
  assert.ok(Math.abs(b.x - maxX) < 0.01, `x=${b.x}`);
  assert.ok(Math.abs(b.y - maxY) < 0.01, `y=${b.y}`);
  assert.equal(b.lane, 4);

  g.setPointer(-999, -999);
  for (let i = 0; i < 120; i++) g.tick(1 / 60);
  assert.equal(b.x, CFG.BARRIER.w / 2);
  assert.equal(b.y, CFG.BARRIER.h / 2);
  assert.equal(b.lane, 0);
  assert.ok(step > 0);
});

test('键盘按住四向移动，斜向不归一加速，松键后停在当前位置', () => {
  const { g } = newGame();
  start(g);
  const b = g.state.barrier;
  const x0 = b.x, y0 = b.y;
  g.setKey('right', true);
  g.tick(1 / 60);
  assert.ok(Math.abs((b.x - x0) - CFG.BARRIER.moveSpeed / 60) < 1e-6);
  assert.equal(b.y, y0);
  g.setKey('right', false);
  const frozenX = b.x;
  g.tick(1 / 60);
  assert.equal(b.x, frozenX);                            // 松键不回拉
  g.setKey('up', true); g.setKey('left', true);
  g.tick(1 / 60);
  const expect = CFG.BARRIER.moveSpeed / 60 / Math.SQRT2;
  assert.ok(Math.abs((frozenX - b.x) - expect) < 1e-6);
  assert.ok(Math.abs((b.y - y0) + expect) < 1e-6);
  g.clearKeys();
  assert.equal(b.keys.up || b.keys.left, false);
});

test('路障可移动到其他车道正面拦车：二维 AABB 碰撞不依赖同车道', () => {
  const { g } = newGame();
  start(g);
  const car = inject(g, 'car', { lane: 0, x: 300, speed: 0 });
  g.setPointer(300, D.laneCenterY(0));
  for (let i = 0; i < 120 && !car.dead; i++) g.tick(1 / 60);
  assert.equal(car.dead, true);
  assert.equal(g.state.barrier.hitCount, 1);
  assert.equal(g.state.score, 10);
});

test('轿车撞到路障即刻损毁、加 10 分，并累计一次撞击', () => {
  const { g, events } = newGame();
  start(g);
  inject(g, 'car');
  g.tick(1 / 60);
  assert.equal(g.state.cars.length, 0);
  assert.equal(g.state.score, 10);
  assert.equal(g.state.kills.car, 1);
  assert.equal(g.state.barrier.hitCount, 1);
  assert.ok(events.some(([t]) => t === 'kill'));
});

test('持续接触只结算一次：顿停期内撞击数不连涨、车辆无法越过', () => {
  const { g } = newGame();
  start(g);
  const car = inject(g, 'truck', { speed: 200 });
  for (let i = 0; i < 18; i++) g.tick(1 / 60);   // 0.3 秒，仍在 0.5 秒顿停期内
  assert.equal(g.state.barrier.hitCount, 1);
  assert.equal(car.hp, 2);
  const limit = CFG.BARRIER_X - CFG.BARRIER.w / 2 - car.w / 2;
  assert.ok(car.x <= limit + 0.001);
});

test('重型车顿停结束后原地重新冲撞：不挪开路障也能连撞三下将其打爆', () => {
  const { g } = newGame();
  start(g);
  const truck = inject(g, 'truck', { speed: 160 });
  for (let i = 0; i < 60 * 3 && !truck.dead; i++) g.tick(1 / 60);
  assert.equal(truck.dead, true);
  assert.equal(g.state.score, 30);
  assert.equal(g.state.kills.truck, 1);
});

test('快车拦截分值为 15', () => {
  const { g } = newGame();
  start(g);
  inject(g, 'sport');
  g.tick(1 / 60);
  assert.equal(g.state.score, 15);
  assert.equal(g.state.kills.sport, 1);
});

test('重型车需撞击 3 次才毁：前两次存活并顿停，第三次加 30 分', () => {
  const { g } = newGame();
  start(g);
  const truck = inject(g, 'truck');
  hitOnce(g, truck);
  assert.equal(truck.dead, false);
  assert.equal(truck.hp, 2);
  assert.ok(truck.stopT > 0);
  assert.equal(g.state.barrier.hitCount, 1);
  hitOnce(g, truck);
  assert.equal(truck.hp, 1);
  assert.equal(g.state.barrier.hitCount, 2);
  hitOnce(g, truck);
  assert.equal(truck.dead, true);
  assert.equal(g.state.score, 30);
  assert.equal(g.state.kills.truck, 1);
  assert.equal(g.state.barrier.hitCount, 3);
});

test('第 6 次撞击触发爆炸：相邻三车道小车全毁、隔一道的车无恙，路障进入破损态', () => {
  const { g } = newGame();
  start(g);
  for (let i = 0; i < 5; i++) {
    const c = inject(g, 'car');
    hitOnce(g, c);
  }
  assert.equal(g.state.barrier.hitCount, 5);
  inject(g, 'sport', { lane: 1 });
  inject(g, 'sport', { lane: 3 });
  inject(g, 'car', { lane: 0 });
  const trigger = inject(g, 'car', { lane: 2 });
  g.tick(1 / 60);

  assert.equal(trigger.dead, true);
  assert.equal(g.state.barrier.mode, 'broken');
  assert.equal(g.state.barrier.blasts, 1);
  assert.equal(g.state.barrier.hitCount, 0);
  const alive = g.state.cars;
  assert.equal(alive.length, 1);
  assert.equal(alive[0].lane, 0);
  // 6 辆轿车 60 分 + 2 辆快车 30 分
  assert.equal(g.state.score, 90);
});

test('爆炸直接秒杀波及车道内的重型车，无需补刀', () => {
  const { g } = newGame();
  start(g);
  for (let i = 0; i < 5; i++) hitOnce(g, inject(g, 'car'));
  const truck = inject(g, 'truck', { lane: 1 });
  hitOnce(g, inject(g, 'car', { lane: 2 }));
  assert.equal(truck.dead, true);
  assert.equal(g.state.kills.truck, 1);
  // 5 辆铺垫轿车 50 + 触发轿车 10 + 重型车 30
  assert.equal(g.state.score, 90);
});

test('触发爆炸的重型车不会被 AOE 二次伤害', () => {
  const { g } = newGame();
  start(g);
  for (let i = 0; i < 5; i++) hitOnce(g, inject(g, 'car'));
  const truck = inject(g, 'truck', { lane: 2 });
  g.tick(1 / 60);
  assert.equal(truck.hp, 2);     // strike 扣 1，爆炸排除自身
  assert.equal(truck.dead, false);
});

test('累计两次爆炸后路障消失 2 秒，期间车辆可穿过防线', () => {
  const { g, events } = newGame();
  start(g);
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 6; i++) hitOnce(g, inject(g, 'car'));
  }
  assert.equal(g.state.barrier.mode, 'gone');
  assert.ok(Math.abs(g.state.barrier.goneT - CFG.BARRIER.goneTime) < 0.05);
  assert.ok(events.some(([t]) => t === 'barrierGone'));

  const runner = inject(g, 'car', { x: 470, speed: 300 });
  wait(g, 0.25);
  assert.equal(runner.dead, false);
  assert.ok(runner.x > CFG.BARRIER_X);
  assert.equal(runner.engaged, false);
});

test('消失 2 秒后路障满血恢复，爆炸计数清零', () => {
  const { g, events } = newGame();
  start(g);
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 6; i++) hitOnce(g, inject(g, 'car'));
  }
  assert.equal(g.state.barrier.mode, 'gone');
  wait(g, 2.1);
  assert.equal(g.state.barrier.mode, 'normal');
  assert.equal(g.state.barrier.blasts, 0);
  assert.equal(g.state.barrier.hitCount, 0);
  assert.ok(events.some(([t]) => t === 'barrierBack'));
});

test('消失期间仍可预选位置，恢复时在指定坐标就位', () => {
  const { g } = newGame();
  start(g);
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 6; i++) hitOnce(g, inject(g, 'car'));
  }
  g.setPointer(220, D.laneCenterY(0));
  wait(g, 2.1);
  assert.equal(g.state.barrier.mode, 'normal');
  assert.ok(Math.abs(g.state.barrier.x - 220) < 0.01);
  assert.ok(Math.abs(g.state.barrier.y - D.laneCenterY(0)) < 0.01);
  assert.equal(g.state.barrier.lane, 0);
});

test('漏网车辆撞上楼房：扣 1 血、计一次漏网、车辆消失', () => {
  const { g, events } = newGame();
  start(g);
  g.state.schedule = [];                         // 隔离自然出车，只验证撞楼规则
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 6; i++) hitOnce(g, inject(g, 'car'));
  }
  wait(g, 2.1);                                  // 等路障恢复后再制造消失场景
  g.state.barrier.mode = 'gone';
  g.state.barrier.goneT = 5;
  inject(g, 'car', { x: 600, speed: 700 });
  wait(g, 0.4);
  assert.equal(g.state.cars.length, 0);
  assert.equal(g.state.buildingHp, 9);
  assert.equal(g.state.misses, 1);
  assert.ok(events.some(([t]) => t === 'crash'));
});

test('楼房被撞 10 次后关卡失败', () => {
  const { g } = newGame();
  start(g);
  g.state.barrier.mode = 'gone';
  g.state.barrier.goneT = 999;
  for (let i = 0; i < 10; i++) {
    inject(g, 'car', { x: 600, speed: 900 });
    wait(g, 0.25);
  }
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'lose');
  assert.equal(g.state.reason, 'buildingDown');
  assert.equal(g.state.buildingHp, 0);
});

test('全部车辆处理完且楼房未塌即过关', () => {
  const { g } = newGame();
  start(g);
  g.state.schedule = [];
  g.state.spawned = 12;
  g.state.cars = [];
  g.tick(1 / 60);
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'win');
});

test('retry 重置本关全部状态', () => {
  const { g } = newGame();
  start(g);
  g.state.barrier.mode = 'gone';
  g.state.buildingHp = 7;
  g.state.score = 120;
  g.retry();
  assert.equal(g.state.phase, 'ready');
  assert.equal(g.state.buildingHp, 10);
  assert.equal(g.state.score, 0);
  assert.equal(g.state.barrier.mode, 'normal');
  assert.equal(g.state.schedule.length, 12);
  assert.equal(g.state.cars.length, 0);
});

test('出车约束：自动玩家全程下任意时刻每条车道至多一辆存活车', () => {
  const g = createGame({ rng: seeded(77) });
  g.startLevel(6);
  g.begin();
  const seen = new Set();
  for (let i = 0; i < 60 * 120 && g.state.phase === 'playing'; i++) {
    let front = null;
    for (const c of g.state.cars) if (!front || c.x > front.x) front = c;
    if (front) g.setPointer(Math.min(front.x + 80, CFG.BUILDING.x - 60), front.y);
    g.tick(1 / 60);
    seen.clear();
    for (const c of g.state.cars) {
      assert.equal(seen.has(c.lane), false);
      seen.add(c.lane);
    }
  }
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'win');
  assert.equal(g.state.spawned, 24);
});

test('自动玩家仿真：第 1 关可零漏网全拦通关', () => {
  const g = createGame({ rng: seeded(99) });
  g.startLevel(1);
  g.begin();
  for (let i = 0; i < 60 * 90 && g.state.phase === 'playing'; i++) {
    let front = null;
    for (const c of g.state.cars) if (!front || c.x > front.x) front = c;
    if (front) g.setPointer(Math.min(front.x + 80, CFG.BUILDING.x - 60), front.y);
    g.tick(1 / 60);
  }
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'win');
  assert.equal(g.state.buildingHp, 10);
  assert.equal(g.state.misses, 0);
  assert.equal(g.state.kills.car, 12);
});

test('自动玩家仿真：第 6 关最高压力下仍可通关', () => {
  const g = createGame({ rng: seeded(2026) });
  g.startLevel(6);
  g.begin();
  for (let i = 0; i < 60 * 120 && g.state.phase === 'playing'; i++) {
    let front = null;
    for (const c of g.state.cars) if (!front || c.x > front.x) front = c;
    if (front) g.setPointer(Math.min(front.x + 80, CFG.BUILDING.x - 60), front.y);
    g.tick(1 / 60);
  }
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'win');
  assert.equal(g.state.spawned, 24);
  // 贪心仿真只会机械盯防最前车辆，真人可主动管理爆炸时机；留 5 血以上即判定压力可控
  assert.ok(g.state.buildingHp >= 5, `楼房剩余血量 ${g.state.buildingHp}`);
});

test('几何与爆炸车道工具函数', () => {
  assert.equal(D.laneCenterY(0), CFG.ROAD.top + CFG.ROAD.laneH / 2);
  assert.equal(D.laneFromY(D.laneCenterY(0)), 0);
  assert.equal(D.laneFromY(-999), 0);
  assert.equal(D.laneFromY(99999), 4);
  assert.deepEqual(D.blastLanes(0), [0, 1, 2]);
  assert.deepEqual(D.blastLanes(2), [1, 2, 3]);
  assert.deepEqual(D.blastLanes(4), [2, 3, 4]);
  // 全屏移动边界：整个画布四角钳制，仅留路障半体积边距
  const lo = D.clampBarrier(-999, -999);
  assert.equal(lo.x, CFG.BARRIER.w / 2);
  assert.equal(lo.y, CFG.BARRIER.h / 2);
  const hi = D.clampBarrier(9999, 9999);
  assert.equal(hi.x, CFG.WORLD_W - CFG.BARRIER.w / 2);
  assert.equal(hi.y, CFG.WORLD_H - CFG.BARRIER.h / 2);
  const mid = D.clampBarrier(300, 400);
  assert.deepEqual(mid, { x: 300, y: 400 });
});

test('6 关配置完整且难度单调递增', () => {
  assert.equal(D.LEVELS.length, 6);
  for (const lv of D.LEVELS) {
    const sum = lv.mix.car + lv.mix.sport + lv.mix.truck;
    assert.equal(sum, lv.total);
  }
  for (let i = 1; i < D.LEVELS.length; i++) {
    assert.ok(D.LEVELS[i].speed[1] >= D.LEVELS[i - 1].speed[1]);
    assert.ok(D.LEVELS[i].total >= D.LEVELS[i - 1].total);
  }
  assert.equal(D.LEVELS[1].mix.sport > 0, true);
  assert.equal(D.LEVELS[2].mix.truck > 0, true);
  assert.match(D.levelBrief(D.LEVELS[2]), /重型车/);
});
