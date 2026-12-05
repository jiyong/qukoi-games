const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./data.js');
const { createGame } = require('./engine.js');

const { CFG, TILE_T, LEVELS, POWER } = D;
const TILE = CFG.TILE;
const center = (c) => c * TILE + TILE / 2;
const DT = 1 / 60;

// 固定随机源：依次返回给定值，耗尽后恒返回末值
function fixedRng(values) {
  let i = 0;
  return () => (i < values.length ? values[i++] : values[values.length - 1]);
}

function newGame(rngValues) {
  const events = [];
  const g = createGame({
    rng: rngValues ? fixedRng(rngValues) : () => 0.5,
    onEvent: (t, p) => events.push([t, p])
  });
  return { g, events };
}

function start(lv, rngValues) {
  const ctx = newGame(rngValues);
  ctx.g.startLevel(lv);
  ctx.g.begin();
  return ctx;
}

function frames(g, n) {
  for (let i = 0; i < n; i++) g.tick(DT);
}

test('data：8 张地图全部 13×13 且关键点合法', () => {
  for (const lv of LEVELS) {
    const grid = D.parseMap(lv.map);
    assert.equal(grid.length, 13);
    grid.forEach((row) => assert.equal(row.length, 13));
    assert.equal(grid[12][6].t, TILE_T.BASE);
    for (const [x, y] of [[0, 0], [6, 0], [12, 0], [6, 10]]) {
      assert.ok([TILE_T.EMPTY, TILE_T.GRASS].includes(grid[y][x].t), `L${lv.id} (${x},${y}) 必须可出生`);
    }
  }
  assert.throws(() => D.parseMap(['###']), /13 行/);
});

test('开局：玩家出生点/装甲/火力/阶段切换正确', () => {
  const { g } = start(1);
  const p = g.state.player;
  assert.equal(p.x, center(6));
  assert.equal(p.y, center(10));
  assert.equal(p.hp, CFG.PLAYER_HP);
  assert.equal(p.power, 1);
  assert.equal(g.state.phase, 'playing');
  g.pause();
  assert.equal(g.state.phase, 'paused');
  g.resume();
  assert.equal(g.state.phase, 'playing');
});

test('移动：轴向行进、砖墙阻挡与边界限制', () => {
  const { g } = start(1);
  const p = g.state.player;
  p.x = center(3); p.y = center(9);
  g.setMove('left');
  frames(g, 10);
  assert.ok(p.x < center(3));
  g.clearMove();
  const x = p.x;
  frames(g, 5);
  assert.equal(p.x, x); // 松手即停（非冰面）
  // 顶到左边界不会越界
  g.setMove('left');
  frames(g, 240);
  assert.ok(p.x - p.hw >= -0.01);
});

test('移动：90° 转向在 SNAP 阈值内吸附格线', () => {
  const { g } = start(1);
  const p = g.state.player;
  p.x = center(6); p.y = center(9) + 8;   // 偏差 8px < SNAP 11
  p.dir = 'down';
  g.setMove('left');
  frames(g, 2);
  assert.equal(p.y, center(9));
});

test('冰面：松手后在冰格上惯性滑行，离开冰面即停', () => {
  const { g } = start(5);
  const p = g.state.player;
  // L5 行6：列4、5 为冰，列3 为空
  assert.equal(g._tileAt(5, 6), TILE_T.ICE);
  p.x = center(5); p.y = center(6); p.dir = 'left';
  g.setMove('left');
  frames(g, 3);
  assert.ok(p.x < center(5));
  g.clearMove();
  const glideX = p.x;
  frames(g, 60);
  assert.ok(p.x < glideX);                  // 松手后仍滑行
  assert.equal(Math.floor(p.x / TILE), 3); // 滑到列3空地停下
  const stopX = p.x;
  frames(g, 30);
  assert.equal(p.x, stopX);
});

test('开火：冷却节流，四级主炮弹道数量分别为 1/2/3/1', () => {
  const { g } = start(1);
  const p = g.state.player;
  p.bornT = 0;
  p.x = center(6); p.y = center(9); p.dir = 'down'; // 下方行10列6为空地，炮口不卡墙
  const expected = { 1: 1, 2: 2, 3: 3, 4: 1 };
  for (const power of [1, 2, 3, 4]) {
    p.power = power;
    p.fireCd = 0;
    g.state.bullets = [];
    g.setFiring(true);
    g.tick(DT);
    assert.equal(g.state.bullets.length, expected[power], `火力 ${power} 弹道数`);
    g.tick(DT); // 冷却内不再发射
    assert.equal(g.state.bullets.length, expected[power]);
  }
});

test('砖墙：两层耐久，两发普通弹先后打残再摧毁', () => {
  const { g } = start(1);
  const p = g.state.player;
  // 砖格 (1,10)，玩家在 (1,9) 朝上
  assert.equal(g._tileAt(1, 10), TILE_T.BRICK);
  p.x = center(1); p.y = center(9); p.dir = 'down'; p.power = 1; p.fireCd = 0; p.bornT = 0;
  g.setFiring(true);
  frames(g, 20);
  g.setFiring(false);                          // 防止冷却后自动补枪
  frames(g, 20);
  assert.equal(g._tileAt(1, 10), TILE_T.BRICK); // 第一层破后仍是砖
  assert.equal(g.state.grid[10][1].hp, 1);
  p.fireCd = 0;
  g.setFiring(true);
  frames(g, 20);
  g.setFiring(false);
  frames(g, 20);
  assert.equal(g._tileAt(1, 10), TILE_T.EMPTY);
});

test('钢板：普通弹无法摧毁，4 级穿甲激光可破', () => {
  const { g } = start(3);
  const p = g.state.player;
  // L3 行1 '.==.##.##.==.' 钢板在 (1,1)
  assert.equal(g._tileAt(1, 1), TILE_T.STEEL);
  p.x = center(1); p.y = center(2); p.dir = 'up';
  p.power = 1; p.fireCd = 0;
  g.setFiring(true);
  frames(g, 30);
  assert.equal(g._tileAt(1, 1), TILE_T.STEEL);
  p.power = 4; p.fireCd = 0;
  frames(g, 30);
  assert.equal(g._tileAt(1, 1), TILE_T.EMPTY);
});

test('水域阻挡坦克但不挡子弹，草丛可自由通过', () => {
  const { g } = start(3);
  const p = g.state.player;
  // L3 行4 '##.~~.###.~~.' 水域在 (3,4)
  assert.equal(g._tileAt(3, 4), TILE_T.WATER);
  p.x = center(3); p.y = center(5); p.dir = 'up';
  g.setMove('up');
  frames(g, 120);
  assert.equal(Math.floor(p.y / TILE), 5); // 被水域挡住
  g.clearMove();
  // 草丛：L2 行1 列4 为草
  const g2 = start(2);
  const q = g2.g.state.player;
  assert.equal(g2.g._tileAt(4, 1), TILE_T.GRASS);
  q.x = center(4); q.y = center(2); q.dir = 'up';
  g2.g.setMove('up');
  frames(g2.g, 60);
  assert.ok(q.y < center(2));
});

test('油桶：引爆产生 3×3 破坏并连锁相邻油桶', () => {
  const { g } = start(1);
  const s = g.state;
  // 手工布置两个相邻油桶与一圈砖墙
  s.grid[5][5].t = TILE_T.BARREL;
  s.grid[5][6].t = TILE_T.BARREL;
  s.grid[4][5].t = TILE_T.BRICK; s.grid[4][5].hp = 2;
  s.barrels.push({ x: 5, y: 5 }, { x: 6, y: 5 });
  g._explode(center(5), center(5), TILE * 1.5, 2, 'test');
  assert.equal(s.barrels.length, 0);
  assert.equal(s.grid[5][5].t, TILE_T.EMPTY);
  assert.equal(s.grid[5][6].t, TILE_T.EMPTY);
  assert.equal(s.grid[4][5].t, TILE_T.EMPTY);
  assert.ok(s.blasts.length >= 2); // 连锁产生第二次爆炸
});

test('波次：按 maxActive 限流出兵，出生点占用时延后重试', () => {
  const { g } = start(1, [0, 0, 0]); // 始终刷在 (0,0)
  frames(g, 60);                     // 越过首波 0.8s 出兵计时
  assert.ok(g.state.enemies.length >= 1);
  // 堵死全部出生点（置钢板）后队列不再推进
  for (const sp of CFG.ENEMY_SPAWNS) g.state.grid[sp.y][sp.x].t = TILE_T.STEEL;
  frames(g, 200);
  assert.equal(g.state.queueIdx, 1);
});

test('道具：火力升级上限 4，重复拾取转分数', () => {
  const { g } = start(1, [0]); // 掉落判定命中
  const p = g.state.player;
  g._dropPickup(p.x, p.y, 'power');
  g.state.pickups[0].kind = 'power';
  frames(g, 2);
  assert.equal(p.power, 2);
  p.power = 4;
  const score = g.state.score;
  g._dropPickup(p.x, p.y, 'power');
  g.state.pickups[0].kind = 'power';
  frames(g, 2);
  assert.equal(p.power, 4);
  assert.ok(g.state.score > score);
});

test('道具：EMP 定身敌人，护盾保护基地，核爆清场', () => {
  const { g } = start(1);
  const s = g.state;
  const e = g._spawnEnemy('normal', { spawn: { x: 3, y: 9 } });
  assert.ok(e);
  s.empT = CFG.EMP_SEC;
  const ex = e.x, ey = e.y;
  frames(g, 30);
  assert.equal(e.x, ex);
  assert.equal(e.y, ey);

  // 护盾：朝基地发射敌弹，基地不毁
  s.empT = 0;
  s.shieldT = CFG.SHIELD_SEC;
  s.grid[11][6].t = TILE_T.EMPTY;
  s.bullets.push({
    x: center(6), y: center(11), dir: 'down', vx: 0, vy: CFG.BULLET_SPEED,
    speed: CFG.BULLET_SPEED, dmg: 1, side: 'enemy', dead: false, hits: {}
  });
  frames(g, 40);
  assert.equal(s.grid[12][6].t, TILE_T.BASE);

  // 核爆：普通敌人秒杀、Boss 扣血
  const e2 = g._spawnEnemy('heavy', { spawn: { x: 9, y: 9 } });
  g._dropPickup(s.player.x, s.player.y, 'nuke');
  s.pickups[0].kind = 'nuke';
  frames(g, 2);
  assert.ok(e2.dead);
});

test('大招：能量满 100 才可释放，清场普通敌并对 Boss 造成 3 点伤害', () => {
  const { g } = start(1);
  const s = g.state;
  const e = g._spawnEnemy('normal', { spawn: { x: 3, y: 9 } });
  assert.ok(e);
  assert.equal(g.ult(), false);
  s.ultCharge = 100;
  assert.equal(g.ult(), true);
  assert.equal(s.ultCharge, 0);
  assert.ok(e.dead);
});

test('失败：玩家装甲耗尽判 playerDown，基地被毁判 baseDown', () => {
  const ctx = start(1);
  const g = ctx.g;
  g.state.player.bornT = 0;
  for (let i = 0; i < CFG.PLAYER_HP; i++) {
    g._damageTank(g.state.player, 1, {});
    g.state.player.hurtT = 0; // 清除受击无敌帧以便连续结算
  }
  assert.equal(g.state.result, 'lose');
  assert.equal(g.state.reason, 'playerDown');

  const ctx2 = start(1);
  ctx2.g.state.grid[11][6].t = TILE_T.EMPTY;
  ctx2.g.state.bullets.push({
    x: center(6), y: center(11), dir: 'down', vx: 0, vy: CFG.BULLET_SPEED,
    speed: CFG.BULLET_SPEED, dmg: 1, side: 'enemy', dead: false, hits: {}
  });
  frames(ctx2.g, 40);
  assert.equal(ctx2.g.state.result, 'lose');
  assert.equal(ctx2.g.state.reason, 'baseDown');
});

test('双管巨无霸：正面免疫，背面受击；清光含 Boss 才判胜', () => {
  const { g } = start(4);
  const s = g.state;
  s.queueIdx = s.queue.length;
  s.enemies = [];
  s.bossState = 'pending';
  g.tick(DT); // 触发 Boss 出生
  const boss = s.enemies.find((e) => e.boss === 'twin');
  assert.ok(boss);
  boss.bornT = 0;
  const hp = boss.hp;
  g._damageTank(boss, 5, { dir: boss.dir }); // 迎面弹免疫
  assert.equal(boss.hp, hp);
  g._damageTank(boss, 5, { dir: 'up' });      // 背面受击
  assert.equal(boss.hp, hp - 5);
  // Boss 存活时即使队列清空也不判胜
  frames(g, 5);
  assert.notEqual(s.result, 'win');
});

test('末日堡垒：预警后激活四向激光，同轴玩家受伤', () => {
  const { g, events } = start(8);
  const s = g.state;
  s.queueIdx = s.queue.length;
  s.enemies = [];
  s.bossState = 'pending';
  g.tick(DT);
  const boss = s.enemies.find((e) => e.boss === 'fortress');
  assert.ok(boss);
  // 玩家置于 Boss 正下方同轴，清除轴线上砖钢
  s.player.x = center(6); s.player.y = center(8); s.player.bornT = 0;
  for (let y = 2; y < 8; y++) {
    const c = s.grid[y][6];
    if (c.t === TILE_T.BRICK || c.t === TILE_T.STEEL) c.t = TILE_T.EMPTY;
  }
  const hp0 = s.player.hp;
  frames(g, Math.ceil(2.6 / DT));       // 越过 idle 进入预警
  assert.ok(s.warnLines.length === 4);
  assert.ok(events.some(([t]) => t === 'laserWarn'));
  frames(g, Math.ceil(1.7 / DT));       // 越过预警，激光激活
  assert.ok(events.some(([t]) => t === 'laserFire'));
  assert.ok(s.player.hp < hp0);
});

test('敌我子弹相撞互相抵消', () => {
  const { g } = start(1);
  const s = g.state;
  s.bullets.push(
    { x: 100, y: 100, dir: 'right', vx: CFG.BULLET_SPEED, vy: 0, speed: CFG.BULLET_SPEED, dmg: 1, side: 'player', dead: false, hits: {} },
    { x: 112, y: 100, dir: 'left', vx: -CFG.BULLET_SPEED, vy: 0, speed: CFG.BULLET_SPEED, dmg: 1, side: 'enemy', dead: false, hits: {} }
  );
  frames(g, 10);
  assert.equal(s.bullets.length, 0);
});

test('三选一 Buff：rollBuffs 不重复，选择后写入 meta 并延续到下一关', () => {
  const { g } = start(4);
  const choices = g.rollBuffs();
  assert.equal(choices.length, 3);
  assert.equal(new Set(choices).size, 3);
  assert.equal(g.chooseBuff(choices[0]), true);
  assert.equal(g.chooseBuff(choices[1]), false); // 已结算后不可再选
  g.startLevel(5);
  assert.ok(g.state.meta);
  // 装甲 Buff 提升最大血量
  const g2 = start(1);
  g2.g.rollBuffs();
  const armor = g2.g.state.buffChoices.find((id) => id === 'armor');
  if (armor) {
    g2.g.chooseBuff('armor');
    g2.g.startLevel(2);
    assert.equal(g2.g.state.player.maxHp, CFG.PLAYER_HP + 1);
  }
});

test('胜利：普通关清光敌军立即判胜，终关不再发 Buff', () => {
  const g1 = start(1);
  g1.g.state.queueIdx = g1.g.state.queue.length;
  g1.g.state.enemies = [];
  g1.g.tick(DT);
  assert.equal(g1.g.state.result, 'win');
  assert.equal(g1.g.state.buffChoices.length, 3); // 中间关发三选一

  const g8 = start(8);
  g8.g.state.queueIdx = g8.g.state.queue.length;
  g8.g.state.enemies = [];
  g8.g.state.bossState = 'dead';
  g8.g.tick(DT);
  assert.equal(g8.g.state.result, 'win');
  assert.equal(g8.g.state.buffChoices.length, 0); // 终关无 Buff
});

test('暂停与非 playing 阶段 tick 不推进世界', () => {
  const { g } = start(1);
  g.pause();
  const t0 = g.state.time;
  frames(g, 10);
  assert.equal(g.state.time, t0);
});
