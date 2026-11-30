const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./data.js');
const { createGame } = require('./engine.js');

const { CFG } = D;
const C = { x: CFG.CENTER, y: CFG.CENTER };

function newGame() {
  const events = [];
  const g = createGame({ rng: () => 0.5, onEvent: (t, p) => events.push([t, p]) });
  return { g, events };
}

// 引擎按真实帧步进（单帧 dt 上限 0.05），测试统一用 60fps 小步长推进
function wait(g, sec) {
  const steps = Math.ceil(sec * 60);
  for (let i = 0; i < steps; i++) g.tick(1 / 60);
}

function start(g, id) {
  g.startLevel(id || 1);
  g.begin();
  assert.equal(g.state.phase, 'playing');
}

function makeEnemy(type, x, y, id) {
  const def = CFG[type.toUpperCase()];
  return {
    id: id || 900 + Math.floor(Math.random() * 1000), type,
    x, y, hp: def.hp, maxHp: def.hp, speed: def.speed,
    radius: def.radius, attackT: 0, walkPhase: 0
  };
}

// 注入敌人并清空刷兵队列，隔离战斗测试
function inject(g, list) {
  g.state.spawnQueue = [];
  list.forEach(e => g.state.enemies.push(e));
}

// 全部塔转为手动火炮，排除机枪自动火力干扰
function allCannon(g) {
  g.state.towers.forEach(t => { t.weapon = 'cannon'; });
}

// 只保留指定序号塔为机枪，其余转为火炮
function onlyGun(g, ...ids) {
  g.state.towers.forEach((t, i) => { t.weapon = ids.includes(i) ? 'gun' : 'cannon'; });
}

test('开局为 ready，4 座塔满血围成一圈，默认全机枪且选中 0 号塔', () => {
  const { g } = newGame();
  g.startLevel(1);
  assert.equal(g.state.phase, 'ready');
  assert.equal(g.state.towers.length, 4);
  assert.ok(g.state.towers.every(t => t.alive && t.hp === CFG.TOWER_HP && t.weapon === 'gun'));
  assert.equal(g.state.selectedId, 0);
  const lv = D.LEVELS[0];
  assert.equal(g.state.spawnQueue.length, lv.soldiers + lv.tanks + lv.bosses);
  const d0 = Math.hypot(g.state.towers[0].x - C.x, g.state.towers[0].y - C.y);
  assert.ok(Math.abs(d0 - CFG.TOWER_DIST) < 0.001);
});

test('每过一关增加 2 座塔（4→20），沿环等角分布且塔环随数量外扩', () => {
  const { g } = newGame();
  let prevR = 0;
  for (let lv = 1; lv <= 9; lv++) {
    g.startLevel(lv);
    const n = 4 + (lv - 1) * 2;
    assert.equal(g.state.towers.length, n);
    assert.equal(D.towerCount(lv), n);
    const rs = g.state.towers.map(t => Math.hypot(t.x - C.x, t.y - C.y));
    const r = rs[0];
    assert.ok(rs.every(v => Math.abs(v - r) < 0.001)); // 同环
    assert.ok(r > prevR);                                // 环半径逐关增大
    prevR = r;
    // 相邻塔夹角相等
    const angles = g.state.towers.map(t => Math.atan2(t.y - C.y, t.x - C.x)).sort((a, b) => a - b);
    const gap = angles[1] - angles[0];
    assert.ok(Math.abs(gap - Math.PI * 2 / n) < 0.001);
  }
  assert.equal(g.state.towers.length, 20);
});

test('敌人按时间分批刷出而不是一次性出现', () => {
  const { g } = newGame();
  start(g, 2);
  allCannon(g); // 关闭机枪自动火力，只观察刷兵节奏
  wait(g, 0.6);
  assert.equal(g.state.enemies.length, 0);
  wait(g, 0.5); // t≈1.1，第一名士兵出场
  assert.equal(g.state.enemies.length, 1);
  wait(g, 1.2); // t≈2.3，第二名士兵（at=2.2）出场
  assert.equal(g.state.enemies.length, 2);
});

test('无机枪防守时士兵最终侵入阵地判负，且士兵全程不攻击防御塔', () => {
  const { g } = newGame();
  start(g, 1);
  allCannon(g); // 手动火炮不会自动开火
  wait(g, 20);
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'lose');
  assert.equal(g.state.reason, 'breach');
  assert.ok(g.state.towers.every(t => t.hp === CFG.TOWER_HP));
});

test('机枪塔自动锁定射程内士兵射击，3 发消灭一个 30 血士兵', () => {
  const { g } = newGame();
  start(g, 1);
  const upper = g.state.towers[0];
  const e = makeEnemy('soldier', upper.x, upper.y - 178);
  inject(g, [e]);
  wait(g, 1.5); // 自动射击无需点击
  assert.equal(g.state.enemies.length, 0);
  assert.equal(g.state.kills.soldier, 1);
});

test('机枪塔受独立射速节流，且对战车伤害极低', () => {
  const { g, events } = newGame();
  start(g, 1);
  onlyGun(g, 0); // 只有上塔自动射击，避免多塔干扰计数
  const upper = g.state.towers[0];
  const tank = makeEnemy('tank', upper.x, upper.y - 230); // 塔攻击射程外，战车保持推进
  inject(g, [tank]);
  wait(g, 2);
  const hits = events.filter(([type, p]) => type === 'hit' && p.source === 'gun').length;
  assert.ok(hits >= 12 && hits <= 17, `2 秒单塔命中数应在 12~17，实际 ${hits}`); // 0.12s 节流
  const expected = CFG.GUN.damage * CFG.GUN.tankFactor * hits;
  assert.ok(Math.abs(tank.hp - (CFG.TANK.hp - expected)) < 0.01);
  assert.ok(tank.hp > CFG.TANK.hp * 0.94); // 几乎打不动
});

test('射程内没有敌人时，机枪塔不会产生子弹', () => {
  const { g } = newGame();
  start(g, 1);
  wait(g, 0.5);
  assert.equal(g.state.bullets.length, 0);
});

test('每座塔的武器形态独立配置，互不影响', () => {
  const { g } = newGame();
  g.startLevel(1);
  g.setWeapon('cannon'); // 改的是选中的 0 号塔
  assert.equal(g.state.towers[0].weapon, 'cannon');
  assert.ok(g.state.towers.slice(1).every(t => t.weapon === 'gun'));
  assert.equal(g.selectTower(2), true);
  g.setWeapon('cannon');
  assert.equal(g.state.towers[2].weapon, 'cannon');
  assert.equal(g.state.towers[1].weapon, 'gun');
  assert.equal(g.state.selectedId, 2);
});

test('火炮由选中火炮塔手动发射，范围伤害可秒杀士兵、重伤战车，冷却独立计算', () => {
  const { g, events } = newGame();
  start(g, 3);
  // 场上没有火炮塔时点击无效并提示
  assert.equal(g.fireAt(C.x, C.y - 250), false);
  assert.ok(events.some(([type]) => type === 'noCannon'));
  assert.equal(g.state.shells.length, 0);

  const s1 = makeEnemy('soldier', C.x + 30, C.y - 250);
  const s2 = makeEnemy('soldier', C.x - 30, C.y - 250);
  const tank = makeEnemy('tank', C.x, C.y - 230);
  inject(g, [s1, s2, tank]);

  allCannon(g);         // 其余塔不自动开火，伤害只来自这发炮弹
  g.setWeapon('cannon'); // 0 号塔（正上方）转火炮
  const upper = g.state.towers[0];
  assert.equal(g.fireAt(C.x, C.y - 250), true);
  assert.equal(g.fireAt(C.x, C.y - 250), false); // 该塔冷却中
  assert.ok(Math.abs(upper.cannonCd - CFG.CANNON.cooldown) < 0.01);
  assert.equal(g.state.shells[0].sx, upper.x);  // 炮弹从炮塔位置发出

  wait(g, 1.2);
  assert.equal(g.state.kills.soldier, 2);
  assert.equal(tank.hp, CFG.TANK.hp - CFG.CANNON.damage);
  assert.equal(g.state.blasts.length, 0);
});

test('选中塔无法开炮时自动改用其他就绪火炮塔', () => {
  const { g } = newGame();
  start(g, 1);
  inject(g, [makeEnemy('soldier', C.x, C.y - 200)]);
  g.selectTower(1);
  g.setWeapon('cannon');      // 1 号塔是火炮且为选中塔
  g.selectTower(0);           // 切回 0 号机枪塔
  assert.equal(g.fireAt(C.x, C.y - 200), true);
  assert.equal(g.state.selectedId, 1); // 发射后选中状态切到实际开火的塔
});

test('战车在射程内停下攻击防御塔，塔被摧毁后 10 秒复活，武器配置保留', () => {
  const { g } = newGame();
  start(g, 3);
  allCannon(g);
  const upper = g.state.towers[0]; // 正上方塔
  const tank = makeEnemy('tank', upper.x, upper.y - 200); // 只够得到上塔
  inject(g, [tank]);

  wait(g, 1); // 首帧立即攻击一次，0.9 秒时第二次，共掉血 2 次
  assert.equal(upper.hp, CFG.TOWER_HP - CFG.TANK.attackDamage * 2);
  const tankYBefore = tank.y;
  wait(g, 0.5);
  assert.equal(tank.y, tankYBefore); // 拆塔时不移动

  wait(g, 14); // 打穿上塔（约 13.4 秒）
  assert.equal(upper.alive, false);
  assert.equal(upper.weapon, 'cannon');

  // 在复活的那一帧立即校验：满血复活，复活耗时 10 秒，武器不变
  let respawned = false;
  for (let i = 0; i < 12 * 60; i++) {
    g.tick(1 / 60);
    if (upper.alive) {
      respawned = true;
      assert.equal(upper.hp, CFG.TOWER_HP);
      assert.equal(upper.weapon, 'cannon');
      break;
    }
  }
  assert.ok(respawned);
  assert.equal(g.state.result, null);
});

test('绝技全屏清除士兵与战车，冷却 45 秒', () => {
  const { g } = newGame();
  start(g, 5);
  inject(g, [
    makeEnemy('soldier', C.x, C.y - 200),
    makeEnemy('soldier', C.x + 180, C.y + 180),
    makeEnemy('tank', C.x - 200, C.y)
  ]);
  assert.equal(g.fireUlt(), true);
  wait(g, 1 / 60);
  assert.equal(g.state.enemies.length, 0);
  assert.equal(g.state.kills.soldier, 2);
  assert.equal(g.state.kills.tank, 1);
  assert.equal(g.state.flashes.length, 1);
  assert.equal(g.fireUlt(), false);
  assert.ok(Math.abs(g.state.ultCd - CFG.ULT.cooldown) < 0.05);
});

test('Boss 普通攻击只掉微量血，两发绝技才能击杀', () => {
  const { g } = newGame();
  start(g, 6);
  allCannon(g); // 排除机枪长时间磨血
  const upper = g.state.towers[0];
  const boss = makeEnemy('boss', upper.x, upper.y - 200); // 停下拆上塔，位置固定
  inject(g, [boss]);

  // 火炮对 Boss 伤害极低
  g.fireAt(boss.x, boss.y);
  wait(g, 1.2);
  assert.ok(boss.hp > CFG.BOSS.hp * 0.99);

  g.fireUlt();
  assert.ok(Math.abs(boss.hp - (CFG.BOSS.hp - CFG.ULT.bossDamage - CFG.CANNON.damage * CFG.CANNON.bossFactor)) < 10);

  // 熬过 45 秒冷却，期间持续修好上塔，把 Boss 牵制在原地
  for (let i = 0; i < 46 * 60; i++) {
    g.tick(1 / 60);
    upper.alive = true;
    upper.hp = CFG.TOWER_HP;
  }
  assert.equal(g.fireUlt(), true);
  wait(g, 1 / 60);
  assert.equal(g.state.kills.boss, 1);
  assert.equal(g.state.enemies.length, 0);
});

test('Boss 也会攻击防御塔', () => {
  const { g } = newGame();
  start(g, 6);
  allCannon(g);
  const upper = g.state.towers[0];
  const boss = makeEnemy('boss', upper.x, upper.y - 200);
  inject(g, [boss]);
  wait(g, 1.1);
  assert.ok(upper.hp < CFG.TOWER_HP);
});

test('清空全部敌人后判胜', () => {
  const { g } = newGame();
  start(g, 1);
  g.state.spawnQueue = [];
  g.state.enemies = [];
  g.tick(1 / 60);
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'win');
});

test('retry 重置本关全部状态', () => {
  const { g } = newGame();
  start(g, 1);
  wait(g, 5);
  g.retry();
  assert.equal(g.state.phase, 'ready');
  assert.equal(g.state.enemies.length, 0);
  assert.equal(g.state.ultCd, 0);
  assert.ok(g.state.towers.every(t => t.alive && t.hp === CFG.TOWER_HP));
  assert.equal(g.state.spawnQueue.length, D.LEVELS[0].soldiers);
});

test('进入下一关时同序号塔继承武器配置，新增塔默认机枪', () => {
  const { g } = newGame();
  g.startLevel(1);
  g.setWeapon('cannon');           // 0 号火炮
  g.selectTower(1);
  g.setWeapon('cannon');           // 1 号火炮
  g.startLevel(2);                 // 6 座塔
  assert.equal(g.state.towers[0].weapon, 'cannon');
  assert.equal(g.state.towers[1].weapon, 'cannon');
  assert.ok(g.state.towers.slice(2).every(t => t.weapon === 'gun'));
});

test('9 关敌人规模逐关递增，Boss 仅在第 6/8/9 关出场', () => {
  const total = lv => lv.soldiers + lv.tanks + lv.bosses;
  for (let i = 1; i < D.LEVELS.length; i++) {
    assert.ok(total(D.LEVELS[i]) >= total(D.LEVELS[i - 1]));
  }
  D.LEVELS.forEach(lv => {
    if ([6, 8, 9].includes(lv.id)) assert.ok(lv.bosses >= 1);
    else assert.equal(lv.bosses, 0);
  });
  assert.equal(D.LEVELS[1].tanks, 0); // 第 2 关还没有战车
  assert.ok(D.LEVELS[2].tanks > 0);  // 第 3 关起出现战车
});
