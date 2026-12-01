const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./data.js');
const { createGame } = require('./engine.js');

const { CFG, BIRDS } = D;

function newGame(rng) {
  const events = [];
  const g = createGame({ rng: rng || (() => 0.5), onEvent: (t, p) => events.push([t, 0]) });
  return { g, events };
}

function wait(g, sec) {
  const steps = Math.ceil(0 + sec * 60);
  for (let i = 0; i < steps; i++) g.tick(1 / 60);
}

function start(g, id, profile) {
  g.startLevel(id || 1, profile || { coins: 0, inventory: [] });
  g.begin();
  assert.equal(g.state.phase, 'playing');
}

function makeBird(type, x, y, mode) {
  const def = BIRDS[type];
  return {
    id: Math.floor(Math.random() * 1e9), type,
    x, y, cruiseY: y, dir: 1, mode: mode || 'cruising',
    dvx: 0, dvy: 0,
    hp: def.hp, maxHp: def.hp, speed: def.speed, radius: def.radius,
    stunT: 0, flinchT: 0, phase: 0
  };
}

function inject(g, list, mode) {
  g.state.queue = [];
  // 默认注入静止靶（俯冲姿态但速度为 0，悬停在空中），巡航/俯冲行为测试另行构造
  for (const [type, x, y] of list) {
    const b = makeBird(type, x || 360, y || 300, mode || 'diving');
    b.dvx = 0; b.dvy = 0;
    g.state.birds.push(b);
  }
}

// 从发射台向目标点射并等弹丸回收
function fireAt(g, tx, ty) {
  assert.equal(g.fire(tx, ty), true);
  for (let i = 0; i < 6 * 60 && g.state.shot; i++) g.tick(1 / 60);
}

test('第 1 关开局：拨款到账、基地满血、刷鸟队列与关卡配置一致', () => {
  const { g } = newGame();
  g.startLevel(1, { coins: 0, inventory: [] });
  assert.equal(g.state.phase, 'ready');
  assert.equal(g.state.coins, D.LEVELS[0].budget);
  assert.equal(g.state.baseHp, CFG.BASE.hp);
  assert.equal(g.state.inventory.length, 0);
  assert.equal(g.state.queue.length, 10);
  assert.equal(g.state.turrets.length, 0);
});

test('方块买一次永久拥有：未解锁/已拥有/金币不足均拒绝，首购自动装填', () => {
  const { g } = newGame();
  start(g, 1);
  assert.equal(g.buyBlock('stone'), false);        // 未解锁
  assert.equal(g.buyBlock('wood'), true);
  assert.equal(g.state.activeType, 'wood');        // 首购自动选手持
  assert.equal(g.buyBlock('wood'), false);         // 已拥有不能再买
  assert.equal(g.state.inventory.length, 1);
  g.state.coins = 10;
  assert.equal(g.buyBlock('wood'), false);         // 已拥有，重复购买拒绝
  // 跨关带入并发放新拨款后，L2 解锁石块，余额充足可买
  g.startLevel(2, g.toProfile());
  g.begin();
  assert.equal(g.state.coins, 10 + D.LEVELS[1].budget);
  assert.equal(g.buyBlock('stone'), true);
  g.state.coins = 0;
  assert.equal(g.buyBlock('stone'), false);        // 金币不足
});

test('方块升级花费金币并提升伤害，满级后不可再升', () => {
  const { g } = newGame();
  start(g, 1);
  g.buyBlock('wood');
  const item = g.state.inventory[0];
  assert.equal(item.level, 1);
  assert.equal(g.upgradeBlock('wood'), true);
  assert.equal(item.level, 2);
  assert.ok(D.blockStats('wood', 2).damage > D.blockStats('wood', 1).damage);
  g.state.coins = 999;
  assert.equal(g.upgradeBlock('wood'), true);
  assert.equal(item.level, 3);
  assert.equal(g.upgradeBlock('wood'), false);
});

test('没有方块不能射击；在飞弹回收后方块仍保留（不消耗）且可再射', () => {
  const { g } = newGame();
  start(g, 1);
  assert.equal(g.fire(360, 200), false);
  g.buyBlock('wood');
  fireAt(g, 360, 200);
  assert.equal(g.state.shot, null);
  assert.equal(g.state.inventory.length, 1);       // 方块还在
  assert.equal(g.fire(360, 200), true);            // 可再次射击
  assert.equal(g.fire(300, 200), false);           // 单发在场时拒绝连射
  wait(g, 1);
  assert.equal(g.state.shot, null);
});

test('点击的目标点就是弹丸到达方向：弹丸经过目标点后才回收', () => {
  const { g } = newGame();
  start(g, 1);
  g.buyBlock('wood');
  g.fire(200, 300);
  const s = g.state.shot;
  // 速度方向严格指向点击点
  const L = CFG.LAUNCH;
  const ang = Math.atan2(s.vy, s.vx);
  const expect = Math.atan2(300 - L.y, 200 - L.x);
  assert.ok(Math.abs(ang - expect) < 1e-9);
  wait(g, 0.15);
  assert.ok(g.state.shot);                         // 尚未飞到，仍在场
  assert.ok(g.state.shot.x < L.x);                 // 朝左上方走
  wait(g, 1);
  assert.equal(g.state.shot, null);                // 越过目标+overshoot 后回收
});

test('同阶木块撞麻雀不能秒杀，麻雀残血存活', () => {
  const { g } = newGame();
  start(g, 1);
  g.buyBlock('wood');
  inject(g, [['sparrow', 360, 300]]);
  const bird = g.state.birds[0];
  fireAt(g, 360, 300);
  assert.ok(bird.hp > 0);
  assert.equal(Math.round(bird.hp), BIRDS.sparrow.hp - D.blockStats('wood', 1).damage);
});

test('高阶石块一击秒杀麻雀', () => {
  const { g } = newGame();
  start(g, 2);
  g.buyBlock('stone');
  inject(g, [['sparrow', 360, 300]]);
  fireAt(g, 360, 300);
  g.tick(1 / 60);
  assert.equal(g.state.kills.sparrow, 1);
  assert.equal(g.state.birds.length, 0);
});

test('低阶木块打喜鹊伤害大幅衰减', () => {
  const { g } = newGame();
  start(g, 3);
  g.buyBlock('wood');
  inject(g, [['magpie', 360, 300]]);
  const bird = g.state.birds[0];
  fireAt(g, 360, 300);
  const expected = BIRDS.magpie.hp - D.blockStats('wood', 1).damage * D.damageFactor(1, 2);
  assert.ok(Math.abs(bird.hp - expected) < 0.01);
  assert.ok(bird.hp > BIRDS.magpie.hp * 0.9);
});

test('Boss 鹰单次受击有上限，满级晶钻块也无法一发秒杀', () => {
  const { g } = newGame();
  start(g, 5);
  g.state.coins = 9999;
  g.buyBlock('crystal');
  g.upgradeBlock('crystal');
  g.upgradeBlock('crystal');
  inject(g, [['eagle', 360, 320]]);
  const eagle = g.state.birds[0];
  fireAt(g, 360, 320);
  assert.ok(eagle.hp > 0);
  assert.equal(Math.round(eagle.hp), BIRDS.eagle.hp - CFG.BOSS_DAMAGE_CAP);
});

test('非穿透弹命中一只鸟后立即回收；方块依旧保留', () => {
  const { g } = newGame();
  start(g, 1);
  g.buyBlock('wood');
  inject(g, [['sparrow', 360, 300]]);
  g.fire(360, 300);
  for (let i = 0; i < 6 * 60 && g.state.shot; i++) g.tick(1 / 60);
  assert.equal(g.state.shot, null);
  assert.equal(g.state.inventory.length, 1);
});

test('钢块穿透可一次射击连续击中两只鸟', () => {
  const { g } = newGame();
  start(g, 4);
  g.state.coins = 9999;
  g.buyBlock('steel');
  g.upgradeBlock('steel');                        // Lv.2 获得 1 次穿透
  inject(g, [['sparrow', 360, 400], ['sparrow', 360, 300]]);
  fireAt(g, 360, 200);
  g.tick(1 / 60);                                  // 等当帧死亡的鸟被过滤
  const touched = g.state.kills.sparrow + g.state.birds.length;
  assert.equal(touched, 2);
});

test('晶钻块暴击触发时伤害翻倍（注入确定性 RNG）', () => {
  const { g, events } = newGame(() => 0.1);
  start(g, 5);
  g.state.coins = 9999;
  g.buyBlock('crystal');
  g.upgradeBlock('crystal');
  inject(g, [['sparrow', 360, 300]]);
  fireAt(g, 360, 300);
  assert.ok(events.some(([t]) => t === 'crit'));
  assert.equal(g.state.kills.sparrow, 1);
});

test('铁块概率击晕喜鹊，眩晕期间鸟停在原地', () => {
  const { g } = newGame(() => 0.1);
  start(g, 3);
  g.state.coins = 9999;
  g.buyBlock('iron');
  g.upgradeBlock('iron');
  inject(g, [['magpie', 360, 300]]);
  const bird = g.state.birds[0];
  bird.hp = 999;
  fireAt(g, 360, 300);
  assert.ok(bird.stunT > 0);
  const xBefore = bird.x, yBefore = bird.y;
  wait(g, 0.3);
  assert.equal(bird.x, xBefore);
  assert.equal(bird.y, yBefore);
});

test('新生鸟从屏幕侧方高空巡航，不会一直往低处飞', () => {
  const { g } = newGame(() => 0.5);               // 从右侧入场，巡航高度 206
  start(g, 1);
  wait(g, 2.2);                                   // 首只鸟 at=1s 出生
  assert.equal(g.state.birds.length, 1);
  const b = g.state.birds[0];
  assert.equal(b.mode, 'cruising');
  assert.ok(b.x > CFG.WORLD / 2);                 // 还在右侧平飞
  assert.ok(b.y < 320);                           // 保持高空
  const y1 = b.y;
  wait(g, 0.5);
  assert.ok(Math.abs(b.y - y1) < 40);             // 仅有小幅飘移，不持续下降
  assert.ok(b.x < CFG.WORLD + 34);                // 向左移动
});

test('鸟飞抵营地上空后进入俯冲模式', () => {
  const { g } = newGame();
  start(g, 1);
  inject(g, [['sparrow', CFG.BASE.x - 1, 240]], 'cruising');
  const b = g.state.birds[0];
  wait(g, 0.1);
  assert.equal(b.mode, 'diving');
  assert.ok(b.dvy > 0);                           // 俯冲方向压向营地
});

test('俯冲的鸟撞到基地扣血并消失，基地血量归零判负', () => {
  const { g } = newGame();
  start(g, 1);
  inject(g, [['sparrow', 360, 636]], 'diving');
  g.state.birds[0].dvx = 0;
  g.state.birds[0].dvy = 60;
  wait(g, 1);
  assert.equal(g.state.baseHp, CFG.BASE.hp - BIRDS.sparrow.baseDamage);
  assert.equal(g.state.birds.length, 0);

  inject(g, [['sparrow', 360, 636]], 'diving');
  g.state.birds[0].dvx = 0;
  g.state.birds[0].dvy = 60;
  g.state.baseHp = 4;
  wait(g, 1);
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'lose');
  assert.equal(g.state.reason, 'baseDown');
});

test('迷你炮：未满级不可部署，满级后受金币/区域/间距/数量上限约束', () => {
  const { g } = newGame();
  start(g, 5);
  assert.equal(g.canPlace('wood', 120, 660).reason, 'notMaxLevel');
  g.state.coins = 9999;
  g.buyBlock('crystal');
  g.upgradeBlock('crystal');
  g.upgradeBlock('crystal');                      // 晶钻块满级
  assert.equal(g.canPlace('crystal', 360, 650).reason, 'base');   // 与基地重叠
  assert.equal(g.canPlace('crystal', 360, 300).reason, 'zone');   // 不在地面放置区
  assert.equal(g.placeTurret('crystal', 120, 660), true);
  assert.equal(g.canPlace('crystal', 130, 660).reason, 'gap');    // 离炮塔太近
  g.state.coins = 0;
  assert.equal(g.canPlace('crystal', 300, 660).reason, 'coins');
  g.state.coins = 9999;
  const spots = [[60, 686], [200, 686], [268, 686], [460, 686], [540, 686]];
  for (const [x, y] of spots) assert.equal(g.placeTurret('crystal', x, y), true);
  assert.equal(g.state.turrets.length, CFG.TURRET.maxPerLevel); // 首座+5=6 达上限
  assert.equal(g.canPlace('crystal', 620, 686).reason, 'cap');
});

test('迷你炮自动锁定射程内的鸟并直射击杀，炮塔弹与手持弹互不影响', () => {
  const { g } = newGame();
  start(g, 5);
  g.state.coins = 9999;
  g.buyBlock('crystal');
  g.upgradeBlock('crystal');
  g.upgradeBlock('crystal');
  assert.equal(g.placeTurret('crystal', 120, 660), true);
  inject(g, [['sparrow', 120, 470]]);             // 距炮塔 190，在射程 235 内
  assert.equal(g.state.shot, null);
  wait(g, 1.6);                                   // 首发射击 .85s 冷却 + 弹丸飞行
  assert.equal(g.state.kills.sparrow, 1);
  assert.equal(g.state.inventory.length, 1);      // 炮塔不消耗手持方块
});

test('retry 清空本关迷你炮与弹丸，跨关拥有的永久方块保留', () => {
  const { g } = newGame();
  // 晶钻块以跨关资产身份带入第 5 关
  g.startLevel(5, { coins: 0, inventory: [{ type: 'crystal', level: 3 }] });
  g.begin();
  g.state.coins = 9999;
  assert.equal(g.placeTurret('crystal', 120, 660), true);
  assert.equal(g.state.turrets.length, 1);
  g.retry();
  assert.equal(g.state.turrets.length, 0);
  assert.equal(g.state.turretShots.length, 0);
  assert.equal(g.state.shot, null);
  assert.equal(g.state.inventory.length, 1);      // 永久方块保留
  assert.equal(g.state.inventory[0].type, 'crystal');
  assert.equal(g.state.inventory[0].level, 3);
  assert.equal(g.state.coins, D.LEVELS[4].budget);
});

test('本关全部鸟都被处理完才判胜，中途撞基地的鸟不会触发误判', () => {
  const { g } = newGame();
  start(g, 1);
  g.state.queue = [];
  g.state.birds = [];
  g.tick(1 / 60);
  assert.equal(g.state.phase, 'playing');
  g.state.spawned = g.state.totalBirds;
  g.tick(1 / 60);
  assert.equal(g.state.result, 'win');
});

test('5 关鸟群规模逐关递增，方块按关解锁，鹰仅在第 5 关', () => {
  const total = lv => lv.birds.sparrow + lv.birds.magpie + lv.birds.eagle;
  for (let i = 1; i < D.LEVELS.length; i++) {
    assert.ok(total(D.LEVELS[i]) >= total(D.LEVELS[i - 1]));
  }
  assert.deepEqual(D.unlockedBlocks(1), ['wood']);
  assert.equal(D.unlockedBlocks(5).length, 5);
  assert.equal(D.LEVELS[4].birds.eagle, 1);
  assert.equal(D.LEVELS.slice(0, 4).every(lv => lv.birds.eagle === 0), true);
});

test('击杀麻雀获得金币奖励', () => {
  const { g } = newGame();
  start(g, 2);
  g.buyBlock('stone');                           // 160 - 80 = 80
  inject(g, [['sparrow', 360, 300]]);
  fireAt(g, 360, 300);
  assert.equal(g.state.coins, 80 + BIRDS.sparrow.reward);
  assert.equal(g.state.earned, BIRDS.sparrow.reward);
});

test('toProfile 只保留金币与永久方块（不含迷你炮），下一关继承并发放拨款', () => {
  const g1 = createGame({ rng: () => 0.5 });
  g1.startLevel(1, { coins: 0, inventory: [] });
  g1.buyBlock('wood');
  const profile = g1.toProfile();
  assert.deepEqual(profile.inventory, [{ type: 'wood', level: 1 }]);
  assert.equal(profile.coins, 80);

  const g2 = createGame({ rng: () => 0.5 });
  g2.startLevel(2, profile);
  assert.equal(g2.state.inventory.length, 1);
  assert.equal(g2.state.activeType, 'wood');
  assert.equal(g2.state.coins, 80 + D.LEVELS[1].budget);
  assert.equal(g2.state.turrets.length, 0);
});
