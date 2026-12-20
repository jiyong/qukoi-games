/* 保护军营：核心规则基础单元测试（Node 环境可直接运行） */
const assert = require('assert');
const D = require('./data');
const Save = require('./save');
const Engine = require('./engine');

const { UNITS, ENEMIES, LEVELS, CONFIG } = D;

// 1. 基础配置完整性
assert.strictEqual(LEVELS.length, 8, '必须包含8个关卡');
assert.strictEqual(D.UNIT_ORDER.length, 8, '必须包含8种我方单位');
assert.strictEqual(Object.keys(ENEMIES).length, 8, '必须包含8种敌人');
assert.strictEqual(CONFIG.ROWS, 5);
assert.strictEqual(CONFIG.COLS, 5);

// 2. 单位费用与硬约束
assert.strictEqual(UNITS.mg.cost, 50);
assert.strictEqual(UNITS.trench.cost, 100);
assert.strictEqual(UNITS.mine.cost, 25);
assert.strictEqual(UNITS.atkGun.cost, 125);
assert.strictEqual(UNITS.aaGun.cost, 100);
assert.strictEqual(UNITS.infantry.cost, 150);
assert.strictEqual(UNITS.tank.cost, 200);
assert.strictEqual(UNITS.laser.cost, 300);
assert.strictEqual(UNITS.mg.antiArmor, 0, '普通机枪无反装甲能力');
assert.strictEqual(UNITS.aaGun.antiAir, true, '高射机枪可对空');
assert.strictEqual(UNITS.aaGun.antiArmor, 0, '高射机枪不对地');
assert.strictEqual(UNITS.laser.pierce, true, '激光炮为贯穿伤害');
assert.strictEqual(UNITS.trench.frontOnly, true, '战壕只能放在前排');
assert.strictEqual(UNITS.infantry.count, 5, '步兵一次放置5人');

// 3. 敌人硬约束
assert.strictEqual(ENEMIES.etank.armor, 1, '坦克为满装甲，免疫普通机枪');
assert.strictEqual(ENEMIES.plane.air, true, '飞行器为空中单位');
assert.strictEqual(ENEMIES.elite.hp, 1500, '精英战士1500血，正好接激光3发');
assert.strictEqual(UNITS.laser.dmg * 3, ENEMIES.elite.hp, '激光3发击杀精英');

// 4. 存档逻辑
const saveData = Save.sanitize({});
assert.strictEqual(saveData.unlocked, 1);
assert.strictEqual(saveData.muted, false);
const winSave = Save.recordWin(saveData, 1);
assert.strictEqual(winSave.unlocked, 2, '首关通关后解锁第2关');
const finalSave = Save.recordWin({unlocked:8, muted:false}, 8);
assert.strictEqual(finalSave.unlocked, 8, '最终关通关后不越界');

// 5. 引擎初始化
const state = Engine.createState(1);
assert.strictEqual(state.state, 'ready');
Engine.loadLevel(state, 1);
assert.strictEqual(state.gold, LEVELS[0].startGold);
assert.strictEqual(state.grid.length, 5);
assert.strictEqual(state.grid[0].length, 5);

console.log('✅ 保护军营核心规则测试全部通过');
