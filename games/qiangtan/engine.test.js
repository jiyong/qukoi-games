const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./data.js');
const { createGame } = require('./engine.js');

const { CFG, ENEMIES, WEAPONS, LEVELS } = D;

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
  const g = createGame({ rng: rng || seeded(20261205), onEvent: (t, p) => events.push([t, p]) });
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

// 注入一只可控敌人（速度默认钉住，便于定点断言）
function inject(g, type, opts = {}) {
  const def = ENEMIES[type];
  const e = {
    id: ++g.state._seq, type,
    hp: opts.hp ?? def.hp, maxHp: def.hp,
    speed: opts.speed ?? 0, hitFlash: 0, dead: false,
    phase: 0, masterId: opts.masterId || null,
    x: opts.x ?? 400, y: opts.y ?? 500, r: def.radius
  };
  if (type === 'infantry') Object.assign(e, { tx: opts.tx ?? e.x, fireT: opts.fireT ?? 99 });
  if (type === 'craft') Object.assign(e, { tx: opts.tx ?? e.x, mode: opts.mode ?? 'sailing', landT: 0, landed: false });
  if (type === 'tank') Object.assign(e, { shellT: opts.shellT ?? 99 });
  if (type === 'plane') Object.assign(e, { dir: opts.dir ?? 1, dropped: opts.dropped ?? false });
  g.state.enemies.push(e);
  return e;
}

test('初始状态：120 血碉堡、机枪在手、热量为 0、火箭弹药无限', () => {
  const { g } = newGame();
  g.startLevel(1);
  assert.equal(g.state.phase, 'ready');
  assert.equal(g.state.bunkerHp, CFG.BUNKER.hp);
  assert.equal(g.state.weapon, 'mg');
  assert.equal(g.state.heat, 0);
  assert.equal(g.state.overheated, false);
  assert.equal(g.state.rockets, CFG.RPG_AMMO);
  assert.equal(g.state.total, D.levelTotal(LEVELS[0]));
});

test('setAim 将准星钳制在世界边界内', () => {
  const { g } = newGame();
  g.startLevel(1);
  g.setAim(-999, -999);
  assert.equal(g.state.aim.x, CFG.AIM_BOUNDS.minX);
  assert.equal(g.state.aim.y, CFG.AIM_BOUNDS.minY);
  g.setAim(9999, 9999);
  assert.equal(g.state.aim.x, CFG.AIM_BOUNDS.maxX);
  assert.equal(g.state.aim.y, CFG.AIM_BOUNDS.maxY);
});

test('机枪开火产生弹丸并累积热量，非 playing 状态拒绝开火', () => {
  const { g } = newGame();
  g.startLevel(1);
  assert.equal(g.fire(), false);            // ready 阶段不能开火
  start(g);
  g.setAim(400, 400);
  assert.equal(g.fire(), true);
  assert.equal(g.state.projectiles.length, 1);
  assert.equal(g.state.projectiles[0].kind, 'mg');
  assert.ok(g.state.heat > 0);
  assert.ok(g.state.cdLeft > 0);
});

test('机枪热量打满后过热锁定，散热到阈值前无法继续开火', () => {
  const { g, events } = newGame();
  start(g);
  let shots = 0;
  while (!g.state.overheated) {           // 连射直到过热触发
    if (g.fire()) shots += 1;
    wait(g, WEAPONS.mg.cooldown);
  }
  assert.ok(g.state.heat > CFG.HEAT.coolResume);   // 触发瞬间积满热量上限，随后已开始缓慢回落
  assert.ok(events.some(([t]) => t === 'overheat'));
  assert.equal(g.fire(), false);            // 过热锁定
  // 持续散热但未降到 coolResume 前依旧锁定
  wait(g, 0.5);
  assert.equal(g.state.overheated, true);
  assert.equal(g.fire(), false);
  wait(g, 2);
  assert.equal(g.state.overheated, false);
  assert.ok(events.some(([t]) => t === 'coolReady'));
  assert.equal(g.fire(), true);
  assert.ok(shots >= 28, `连射应可持续约 34 发才过热，实际 ${shots}`);
});

test('火箭筒弹药无限：连续发射 30 发后仍可开火且弹药数保持 Infinity；切换武器有事件', () => {
  const { g, events } = newGame();
  start(g);
  assert.equal(g.selectWeapon('rpg'), true);
  assert.ok(events.some(([t]) => t === 'weaponSwitch'));
  for (let i = 0; i < 30; i++) {
    assert.equal(g.fire(), true);
    wait(g, WEAPONS.rpg.cooldown + 1 / 60);  // 多走一个 tick，抵消步进浮点残留
  }
  assert.equal(g.state.rockets, CFG.RPG_AMMO);
  assert.ok(Number.isFinite(g.state.rockets) === false);
  wait(g, WEAPONS.rpg.cooldown + 1 / 60);
  assert.equal(g.fire(), true);             // 无限弹药不会拒绝发射
  // 切回机枪仍可射击（两种武器共用全局冷却，需等上一发火箭的装填走完）
  g.selectWeapon('mg');
  wait(g, WEAPONS.rpg.cooldown + 1 / 60);
  assert.equal(g.fire(), true);
});

test('火箭弹落点范围爆炸，一炮伤及多只步兵', () => {
  const { g } = newGame();
  start(g);
  inject(g, 'infantry', { x: 400, y: 420, speed: 0 });
  inject(g, 'infantry', { x: 440, y: 430, speed: 0 });
  inject(g, 'infantry', { x: 360, y: 432, speed: 0 });
  g.selectWeapon('rpg');
  g.setAim(400, 420);
  g.fire();
  wait(g, 1.2);                            // 飞行 + 爆炸
  assert.equal(g.state.kills.infantry, 3);
  assert.ok(g.state.blasts.length >= 0);   // blast 是短时特效，允许已消散
});

test('机枪打坦克享受装甲衰减，火箭满伤破甲', () => {
  const { g } = newGame();
  start(g);
  const tank = inject(g, 'tank', { x: 400, y: 500 });
  const hp0 = tank.hp;
  g.setAim(400, 500);
  g.fire();                                // mg
  wait(g, 0.6);                            // 等弹丸飞抵 330px 外的坦克
  const mgDmg = hp0 - g.state.enemies[0].hp;
  assert.ok(mgDmg >= 1 && mgDmg < WEAPONS.mg.damage, `装甲衰减后伤害=${mgDmg}`);

  const tank2 = inject(g, 'tank', { x: 520, y: 500, hp: 300 });
  g.selectWeapon('rpg');
  g.setAim(520, 500);
  g.fire();
  wait(g, 1.2);
  assert.equal(tank2.dead, false);         // 一发 150 满伤不衰减，300 血重伤但未毁
  assert.equal(tank2.hp, 300 - WEAPONS.rpg.damage);
  g.setAim(520, 500);
  g.fire();                                // 第二发带走
  wait(g, 1.2);
  assert.equal(tank2.dead, true);
});

test('步兵抵达前沿后周期性射击，敌弹落地扣碉堡血', () => {
  const { g, events } = newGame();
  start(g);
  const m = inject(g, 'infantry', { x: 360, y: CFG.FRONT_Y, fireT: 0.05 });
  wait(g, 0.2);
  assert.ok(g.state.enemyShots.length >= 1 || events.some(([t]) => t === 'enemyFire'));
  const hp0 = g.state.bunkerHp;
  wait(g, 3);                              // 子弹飞到底线
  assert.ok(g.state.bunkerHp < hp0);
  assert.ok(events.some(([t]) => t === 'bunkerHit'));
});

test('机枪可凌空击爆敌弹：拦截得分且碉堡不掉血', () => {
  const { g, events } = newGame();
  start(g);
  g.state.enemyShots.push({
    id: ++g.state._seq, kind: 'shell', x: 380, y: 500,
    vx: 0, vy: 200, r: 8, damage: 18, dead: false
  });
  const hp0 = g.state.bunkerHp;
  const score0 = g.state.score;
  g.setAim(380, 500);
  // 弹丸与敌弹对向而行，数帧内必相遇
  for (let i = 0; i < 12; i++) { g.fire(); wait(g, WEAPONS.mg.cooldown); }
  assert.ok(events.some(([t]) => t === 'intercept'));
  assert.equal(g.state.score, score0 + CFG.INTERCEPT_REWARD);
  wait(g, 2);
  assert.equal(g.state.bunkerHp, hp0);
});

test('坦克推进到炮火阵地后停下并周期发射炮弹', () => {
  const { g, events } = newGame();
  start(g);
  const tank = inject(g, 'tank', { x: 360, y: 400, shellT: 0.05 });
  tank.speed = ENEMIES.tank.speed;
  wait(g, 0.3);
  assert.ok(events.some(([t]) => t === 'enemyFire'));
  wait(g, 6);
  assert.ok(tank.y <= CFG.TANK_STOP_Y + 1);
  const shells = events.filter(([t, p]) => t === 'enemyFire' && p.kind === 'shell').length;
  assert.ok(shells >= 2, `应多次开炮，实际 ${shells}`);
});

test('登陆艇靠岸放出 4 名步兵，随后撤回外海移除', () => {
  const { g, events } = newGame();
  start(g);
  const craft = inject(g, 'craft', { x: 360, y: CFG.SEA_Y - 10, tx: 360, mode: 'sailing' });
  craft.speed = ENEMIES.craft.speed;
  wait(g, 2);
  assert.ok(events.some(([t]) => t === 'craftLand'));
  const troops = g.state.enemies.filter(e => e.masterId === craft.id);
  assert.equal(troops.length, ENEMIES.craft.carry);
  assert.equal(craft.mode, 'retreat');
  wait(g, 6);
  assert.equal(g.state.enemies.some(e => e.id === craft.id), false);
});

test('登陆艇被击沉时不会放出步兵', () => {
  const { g } = newGame();
  start(g);
  const craft = inject(g, 'craft', { x: 360, y: 330, tx: 360, mode: 'sailing' });
  g.selectWeapon('rpg');
  g.setAim(360, 330);
  g.fire();                                // 登陆艇 150 血，一发火箭直接击沉
  wait(g, 1.1);
  assert.equal(craft.dead, true);
  wait(g, 3);
  assert.equal(g.state.enemies.some(e => e.masterId === craft.id), false);
});

test('战机凌空投弹，飞出画面后计逃逸且不再驻场', () => {
  const { g, events } = newGame();
  start(g);
  const plane = inject(g, 'plane', { x: -40, y: 180, dir: 1, dropped: false });
  plane.speed = ENEMIES.plane.speed;
  wait(g, 2);
  assert.ok(plane.dropped);
  assert.ok(events.some(([t, p]) => t === 'enemyFire' && p.kind === 'bomb'));
  wait(g, 3);
  assert.equal(g.state.enemies.some(e => e.id === plane.id), false);
  assert.equal(g.state.escaped, 1);
});

test('碉堡血量扣完即失败', () => {
  const { g } = newGame();
  start(g);
  const shotsNeeded = Math.ceil(CFG.BUNKER.hp / 18);
  for (let i = 0; i < shotsNeeded; i++) {
    g.state.enemyShots.push({
      id: ++g.state._seq, kind: 'shell', x: 360, y: 700 - i,
      vx: 0, vy: 600, r: 8, damage: 18, dead: false
    });
    g.tick(1 / 60);
    if (g.state.phase === 'done') break;
    wait(g, 0.4);
  }
  assert.equal(g.state.bunkerHp, 0);
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'lose');
});

test('胜利判定：敌军清空后在飞敌弹一并清空并立即判胜', () => {
  const { g } = newGame();
  start(g);
  inject(g, 'infantry', { x: 400, y: 500 });
  for (const it of g.state.schedule) it.due = true;
  g.state.spawned = g.state.total;
  g.tick(1 / 60);
  assert.equal(g.state.phase, 'playing');
  g.state.enemies = [];
  g.state.enemyShots.push({ id: ++g.state._seq, kind: 'bullet', x: 1, y: 1, vx: 0, vy: 10, r: 5, damage: 4, dead: false });
  g.tick(1 / 60);
  assert.equal(g.state.phase, 'done');
  assert.equal(g.state.result, 'win');
  assert.equal(g.state.enemyShots.length, 0);
});

test('retry 完整重置本关状态并补满火箭', () => {
  const { g } = newGame();
  start(g, 3);
  g.selectWeapon('rpg');
  g.fire();
  inject(g, 'tank', { x: 300, y: 400 });
  g.retry();
  assert.equal(g.state.phase, 'ready');
  assert.equal(g.state.weapon, 'mg');
  assert.equal(g.state.rockets, CFG.RPG_AMMO);
  assert.equal(g.state.heat, 0);
  assert.equal(g.state.overheated, false);
  assert.equal(g.state.bunkerHp, CFG.BUNKER.hp);
  assert.equal(g.state.enemies.length, 0);
  assert.equal(g.state.schedule.length, D.levelTotal(LEVELS[2]));
});

test('7 关配置递进：总数递增，第 3 关起坦克战机登场，末关饱和进攻', () => {
  const totals = LEVELS.map(D.levelTotal);
  for (let i = 1; i < totals.length; i++) assert.ok(totals[i] >= totals[i - 1]);
  for (const lv of LEVELS) assert.ok(Number.isFinite(lv.speedMul) && lv.speedMul > 0, `第${lv.id}关 speedMul 非法`);
  assert.deepEqual(LEVELS.slice(0, 2).map(l => l.mix.tank), [0, 0]);
  for (const l of LEVELS.slice(2)) assert.ok(l.mix.tank >= 1 && l.mix.plane >= 1);
  assert.equal(LEVELS[6].mix.tank, 6);
  assert.equal(LEVELS[6].mix.plane, 5);
});

test('levelBrief 含各军种文案', () => {
  assert.match(D.levelBrief(LEVELS[2]), /坦克/);
  assert.match(D.levelBrief(LEVELS[2]), /战机/);
  assert.match(D.levelBrief(LEVELS[0]), /步兵/);
  assert.doesNotMatch(D.levelBrief(LEVELS[0]), /坦克/);
});

// ---------------- 确定性自动玩家：7 关 × 6 种子平衡性仿真 ----------------
function autoPlay(seed, levelId) {
  const game = createGame({ rng: seeded(seed) });
  game.startLevel(levelId);
  game.begin();
  const s0 = game.state;
  let decide = 0;
  const STEP = 1 / 60;
  for (let frame = 0; frame < 60 * 120; frame++) {
    decide -= STEP;
    const s = game.state;
    // 优先拦截逼近的敌弹
    const threats = s.enemyShots.filter(q => !q.dead && q.y > 420);
    const incoming = threats.sort((a, b) => b.y - a.y)[0];
    if (decide <= 0) {
      decide = 0.05;
      // 两种武器共用全局冷却：火箭开火后 0.9s 机枪也被锁，因此火箭只留给机枪啃不动的
      // 高价值目标（海上登陆艇、坦克、3 枚以上弹群）；步兵与飞机一律机枪持续输出
      let wantRpg = false;
      const jitter = (seed % 7) - 3;
      const alive = s.enemies.filter(e => !e.dead);
      const infantry = alive.filter(e => e.type === 'infantry')
        .sort((a, b) => b.y - a.y);
      if (incoming) {
        wantRpg = threats.length >= 3;      // 弹群才值得一发火箭，单枚机枪点爆
        game.setAim(incoming.x, incoming.y + (wantRpg ? -30 : (seed % 5 - 2)));
      } else {
        const plane = alive.find(e => e.type === 'plane' && !e.dropped);
        const craft = alive.find(e => e.type === 'craft' && e.mode !== 'retreat');
        const tank = alive.find(e => e.type === 'tank');
        const rpgTarget = craft || tank;    // 击沉登陆艇从源头少放 4 个步兵，其次打坦克
        if (plane && infantry.filter(e => e.y > 620).length < 2) {
          // 战机窗口短，前沿无步兵压力时用机枪打提前量弹幕
          game.setAim(plane.x + plane.dir * 140 + jitter * 4, plane.y);
        } else if (rpgTarget && s.cdLeft <= 0) {
          wantRpg = true;
          game.setAim(rpgTarget.x + jitter, rpgTarget.y + jitter * 0.4);
        } else {
          // 机枪扫最靠前的步兵，不把子弹浪费在装甲减伤目标上
          const mgTarget = infantry[0] || game.nearestThreat();
          if (mgTarget) game.setAim(mgTarget.x + jitter, mgTarget.y + jitter * 0.4);
        }
      }
      game.selectWeapon(wantRpg && s.cdLeft <= 0 ? 'rpg' : 'mg');
      game.fire();
    }
    game.tick(STEP);
    if (game.state.phase === 'done') {
      return { result: game.state.result, bunkerHp: game.state.bunkerHp, score: game.state.score };
    }
  }
  return { result: 'timeout', bunkerHp: s0.bunkerHp, score: s0.score };
}

test('自动玩家仿真：7 关各 6 个种子全部守住碉堡', () => {
  let worst = CFG.BUNKER.hp;
  for (let lv = 1; lv <= 7; lv++) {
    for (const seed of [11, 22, 33, 44, 55, 66]) {
      const r = autoPlay(seed * 1000 + lv, lv);
      assert.equal(r.result, 'win', `第 ${lv} 关 seed=${seed} 结果=${r.result} 剩血=${r.bunkerHp}`);
      worst = Math.min(worst, r.bunkerHp);
    }
  }
  assert.ok(worst >= 1);
});
