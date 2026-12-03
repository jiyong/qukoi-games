const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./data.js');
const { createGame } = require('./engine.js');

const { CFG, ANIMALS, WEAPONS, LEVELS } = D;

// 确定性伪随机（LCG）
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function newGame(rng) {
  const events = [];
  const g = createGame({ rng: rng || seeded(20261203), onEvent: (t, p) => events.push([t, p]) });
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

// 注入一只可控动物
function inject(g, type, opts = {}) {
  const def = ANIMALS[type];
  const a = {
    id: ++g.state._seq, type, masterId: opts.masterId || null,
    track: opts.track ?? 1,
    x: opts.x ?? 400, y: opts.y ?? D.trackCenterY(1),
    hp: opts.hp ?? def.hp, maxHp: def.hp,
    speed: opts.speed ?? 0, radius: def.radius,
    summonT: opts.summonT ?? (type === 'yeti' ? def.summonEvery : 0),
    burnEventT: 0, hitFlash: 0, dead: false, phase: 0
  };
  g.state.animals.push(a);
  return a;
}

test('第 1 关开局：木屋满血、默认雪球、时间表数量与配置一致', () => {
  const { g } = newGame();
  g.startLevel(1);
  assert.equal(g.state.phase, 'ready');
  assert.equal(g.state.cabinHp, 10);
  assert.equal(g.state.weapon, 'snowball');
  assert.equal(g.state.schedule.length, 10);
  assert.equal(g.state.total, 10);
  assert.equal(g.state.score, 0);
});

test('ready 阶段 tick 不推进时间、不出怪', () => {
  const { g } = newGame();
  g.startLevel(1);
  wait(g, 3);
  assert.equal(g.state.time, 0);
  assert.equal(g.state.animals.length, 0);
});

test('雪球开火生成弹丸并进入冷却，冷却内无法连射', () => {
  const { g } = newGame();
  start(g);
  assert.equal(g.fire(), true);
  assert.equal(g.state.projectiles.length, 1);
  assert.equal(g.state.projectiles[0].kind, 'snowball');
  assert.ok(g.state.cdLeft > 0);
  assert.equal(g.fire(), false);
  wait(g, WEAPONS.snowball.cooldown + 0.02);
  assert.equal(g.fire(), true);
});

test('武器切换：合法 id 生效，非法 id 拒绝', () => {
  const { g } = newGame();
  start(g);
  assert.equal(g.selectWeapon('bomb'), true);
  assert.equal(g.state.weapon, 'bomb');
  assert.equal(g.selectWeapon('nope'), false);
  assert.equal(g.state.weapon, 'bomb');
});

test('自动瞄准：炮管转向距离最近的动物', () => {
  const { g } = newGame();
  start(g);
  inject(g, 'rabbit', { x: 500, y: 200 });
  inject(g, 'fox', { x: 300, y: 410 });
  wait(g, 0.05);
  const near = g.nearestAnimal();
  assert.equal(near.type, 'fox');
  assert.ok(Math.abs(g.state.aimAngle) < 0.01); // 狐狸与炮同高，角度接近 0
});

test('雪球命中：野兔 3 发击杀并结算分数', () => {
  const { g, events } = newGame();
  start(g);
  const a = inject(g, 'rabbit', { x: 260, y: CFG.CANNON.y, speed: 0 });
  for (let n = 0; n < 3 && !a.dead; n++) {
    g.selectWeapon('snowball');
    g.fire();
    wait(g, 0.3);
  }
  assert.equal(a.dead, true);
  assert.equal(g.state.kills.rabbit, 1);
  assert.equal(g.state.score, ANIMALS.rabbit.reward);
  assert.ok(events.some(([t]) => t === 'kill'));
});

test('雪球落空：飞完最大射程后回收，不产生击杀', () => {
  const { g } = newGame();
  start(g);
  g.fire();
  assert.equal(g.state.projectiles.length, 1);
  wait(g, WEAPONS.snowball.range / WEAPONS.snowball.projSpeed + 0.1);
  assert.equal(g.state.projectiles.length, 0);
  assert.equal(g.state.kills.rabbit, 0);
});

test('火焰喷射：射程内直接造成高伤并留下 5 秒火区', () => {
  const { g } = newGame();
  start(g);
  const a = inject(g, 'boar', { x: CFG.CANNON.x + 180, y: CFG.CANNON.y, speed: 0 });
  const hpBefore = a.hp;
  g.selectWeapon('flame');
  assert.equal(g.fire(), true);
  assert.equal(a.hp, hpBefore - WEAPONS.flame.damage);
  assert.equal(g.state.fires.length, 1);
  assert.equal(g.state.fires[0].ttl, CFG.FIRE_TTL);
  assert.equal(g.fire(), false); // 喷射有冷却
});

test('火焰喷射超出射程：不直接命中，火区落在最大射程处', () => {
  const { g } = newGame();
  start(g);
  const a = inject(g, 'rabbit', { x: 650, y: CFG.CANNON.y, speed: 0 });
  g.selectWeapon('flame');
  g.fire();
  assert.equal(a.hp, ANIMALS.rabbit.hp); // 未直接受伤
  const f = g.state.fires[0];
  // 火区从炮口（炮管长 34）起算最大射程，无目标时炮管水平向右
  assert.ok(Math.abs(f.x - (CFG.CANNON.x + 34 + WEAPONS.flame.range)) < 2, `f.x=${f.x}`);
});

test('火区持续灼烧：站在火中持续掉血，5 秒后火区自动消失', () => {
  const { g } = newGame();
  start(g);
  const a = inject(g, 'boar', { x: 300, y: 300, speed: 0 });
  g.selectWeapon('flame');
  // 强制火区正好压在动物身上
  g.fire();
  const f = g.state.fires[0];
  f.x = a.x; f.y = a.y;
  const hp0 = a.hp;
  wait(g, 1);
  assert.ok(a.hp < hp0, `燃烧应掉血，hp=${a.hp}`);
  assert.ok(a.hp > hp0 - WEAPONS.flame.fireDps * 1.1);
  wait(g, CFG.FIRE_TTL);
  assert.equal(g.state.fires.length, 0);
});

test('火焰炸弹：落地范围爆炸伤及多只动物并留下大火区', () => {
  const { g, events } = newGame();
  start(g);
  const a1 = inject(g, 'rabbit', { x: 320, y: 400, speed: 0 });
  const a2 = inject(g, 'fox', { x: 340, y: 430, speed: 0 });
  g.selectWeapon('bomb');
  assert.equal(g.fire(), true);
  assert.equal(g.state.projectiles[0].kind, 'bomb');
  assert.ok(g.state.cdLeft > WEAPONS.bomb.cooldown - 0.05); // 开火即进入满冷却
  wait(g, 1); // 飞行 + 爆炸
  assert.ok(events.some(([t]) => t === 'explode'));
  assert.equal(g.state.fires.length, 1);
  assert.ok(g.state.fires[0].r >= WEAPONS.bomb.fireRadius);
  assert.ok(a1.hp < ANIMALS.rabbit.hp);
  assert.ok(a2.hp < ANIMALS.fox.hp);
});

test('动物越过加农炮即撞木屋扣血，累计 10 次失败', () => {
  const { g } = newGame();
  start(g);
  for (let i = 0; i < 10; i++) {
    inject(g, 'rabbit', { x: CFG.CANNON.x + 5, y: CFG.CANNON.y, speed: 0 });
    g.tick(1 / 60);
    if (g.state.phase === 'done') break;
  }
  assert.equal(g.state.cabinHp, 0);
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'lose');
  assert.equal(g.state.reason, 'cabinDown');
});

test('雪怪 Boss 周期性召唤援兵，场上召唤物上限 3 只', () => {
  const { g } = newGame();
  start(g);
  // 预置本关出生时间表，避免关卡自身野兔干扰召唤专项断言
  for (const it of g.state.schedule) it.due = true;
  g.state.spawned = g.state.total;
  const boss = inject(g, 'yeti', { x: 420, y: 400, speed: 0, summonT: 0.01 });
  wait(g, 0.1);
  assert.equal(g.state.animals.filter(a => a.masterId === boss.id).length, 1);
  // 连续推进多个召唤周期；把援兵钉在 Boss 身边不让它们跑向木屋，以验证同屏上限
  for (let cycle = 0; cycle < 6; cycle++) {
    boss.summonT = 0.01;
    for (let f = 0; f < Math.ceil((ANIMALS.yeti.summonEvery + 0.1) * 60); f++) {
      g.tick(1 / 60);
      for (const a of g.state.animals) {
        if (a.masterId === boss.id) { a.x = 500; a.speed = 0; }
      }
    }
  }
  const minions = g.state.animals.filter(a => a.masterId === boss.id);
  assert.equal(minions.length, 3);
  assert.ok(['rabbit', 'fox'].includes(minions[0].type));
  // 召唤物不占 schedule 名额：spawned 始终等于本关 total，召唤计数单独累计
  assert.equal(g.state.spawned, g.state.total);
  assert.ok(g.state.summons >= 3);
});

test('胜利判定：还有动物存活时不结算；动物清空后即使弹丸在飞也立即判胜', () => {
  const { g } = newGame();
  start(g);
  g.fire();
  inject(g, 'rabbit', { x: 500, y: 400, speed: 0 });
  for (const it of g.state.schedule) it.due = true;
  g.state.spawned = g.state.total;
  g.tick(1 / 60);
  assert.equal(g.state.phase, 'playing'); // 动物仍存活
  g.state.animals = [];
  g.fire();
  g.tick(1 / 60);
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'win');
  assert.equal(g.state.projectiles.length, 0);
});

test('7 关配置递进：数量递增、5-7 关有 Boss、末关 3 只雪怪', () => {
  const totals = LEVELS.map(D.levelTotal);
  for (let i = 1; i < totals.length; i++) assert.ok(totals[i] >= totals[i - 1]);
  assert.deepEqual(LEVELS.slice(0, 4).map(l => l.mix.yeti), [0, 0, 0, 0]);
  assert.deepEqual(LEVELS.slice(4).map(l => l.mix.yeti), [1, 2, 3]);
  assert.ok(LEVELS[6].mix.boar >= LEVELS[4].mix.boar);
  assert.ok(LEVELS[6].mix.fox >= LEVELS[4].mix.fox);
});

test('levelBrief 包含 Boss 文案', () => {
  assert.match(D.levelBrief(LEVELS[4]), /雪怪 Boss/);
  assert.doesNotMatch(D.levelBrief(LEVELS[0]), /Boss/);
});

test('retry 完整重置本关状态', () => {
  const { g } = newGame();
  start(g, 3);
  g.selectWeapon('bomb');
  g.fire();
  inject(g, 'rabbit', { x: 300 });
  g.retry();
  assert.equal(g.state.phase, 'ready');
  assert.equal(g.state.weapon, 'snowball');
  assert.equal(g.state.cabinHp, 10);
  assert.equal(g.state.animals.length, 0);
  assert.equal(g.state.projectiles.length, 0);
  assert.equal(g.state.fires.length, 0);
  assert.equal(g.state.schedule.length, D.levelTotal(LEVELS[2]));
});

test('无目标时雪球水平向右、炸弹落在正前方', () => {
  const { g } = newGame();
  start(g);
  g.fire();
  const ball = g.state.projectiles[0];
  assert.ok(ball.vx > 0 && Math.abs(ball.vy) < 1e-9);
  wait(g, 0.2);
  g.selectWeapon('bomb');
  wait(g, 0.2);
  g.fire();
  const bomb = g.state.projectiles.find(p => p.kind === 'bomb');
  assert.ok(bomb.tx > CFG.CANNON.x && Math.abs(bomb.ty - CFG.CANNON.y) < 1);
});

// ---------------- 确定性自动玩家：7 关 × 多种子平衡性仿真 ----------------
function autoPlay(seed, levelId) {
  const game = createGame({ rng: seeded(seed) });
  game.startLevel(levelId);
  game.begin();
  let decide = 0;
  const STEP = 1 / 60;
  for (let frame = 0; frame < 60 * 90; frame++) {
    decide -= STEP;
    if (decide <= 0 && game.state.cdLeft <= 0) {
      decide = 0.12;
      const s = game.state;
      const target = game.nearestAnimal();
      const clustered = s.animals.filter(a =>
        target && Math.hypot(a.x - target.x, a.y - target.y) < 130).length;
      if (target && (target.type === 'yeti' || clustered >= 3)) game.selectWeapon('bomb');
      else if (target && Math.hypot(target.x - CFG.CANNON.x, target.y - CFG.CANNON.y) <= 250) game.selectWeapon('flame');
      else game.selectWeapon('snowball');
      game.fire();
    }
    game.tick(STEP);
    if (game.state.phase === 'done') {
      return { result: game.state.result, cabinHp: game.state.cabinHp, score: game.state.score };
    }
  }
  return { result: 'timeout', cabinHp: game.state.cabinHp, score: game.state.score };
}

test('自动玩家仿真：7 关各 6 个种子全部守住木屋', () => {
  let worst = 10;
  for (let lv = 1; lv <= 7; lv++) {
    for (const seed of [11, 22, 33, 44, 55, 66]) {
      const r = autoPlay(seed * 1000 + lv, lv);
      assert.equal(r.result, 'win', `第 ${lv} 关 seed=${seed} 结果=${r.result} 剩血=${r.cabinHp}`);
      worst = Math.min(worst, r.cabinHp);
    }
  }
  assert.ok(worst >= 1);
});
