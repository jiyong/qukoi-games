/* 抢滩登陆战：数据与配置层（无 DOM 依赖，Node / 浏览器通用） */
(function (root) {
  'use strict';

  const CFG = {
    WORLD_W: 720,
    WORLD_H: 820,
    HORIZON_Y: 300,          // 海平线：上方天空、下方海面
    SEA_Y: 356,              // 海岸线，登陆艇在此开门放兵
    BEACH_Y: 372,            // 滩头敌人生成线
    FRONT_Y: 762,            // 步兵推进到阵地前沿的停止线
    TANK_STOP_Y: 690,        // 坦克炮火阵地停止线
    MUZZLE: { x: 360, y: 838 }, // 玩家火力点（画布底缘中央的工事枪架）
    AIM_BOUNDS: { minX: 24, maxX: 696, minY: 92, maxY: 778 },
    BUNKER: { hp: 120 },
    // 机枪热量：连发积热，打满强制冷却，降到 coolResume 才能再开火
    // 上限 120：持续连射约 2.4s（34 发）才过热（旧版约 1.8s）；卡壳恢复约 1.4s，与旧版接近
    HEAT: { max: 120, perShot: 7, coolRate: 50, coolResume: 48, startOver: 0 },
    RPG_AMMO: Infinity,       // 火箭筒弹药无限，关卡开始重置为 Infinity
    INTERCEPT_REWARD: 5,      // 击落敌弹/炮弹/炸弹的得分
    ENEMY_SHOT: { bulletSpeed: 330, shellSpeed: 268, bombSpeed: 300 }
  };

  // 透视缩放：越靠近阵地（y 越大）实体越大
  function scaleAt(y) {
    if (y <= CFG.HORIZON_Y) return 0.62;
    const k = (y - CFG.HORIZON_Y) / (CFG.FRONT_Y - CFG.HORIZON_Y);
    return 0.62 + Math.max(0, Math.min(1, k)) * 0.46;
  }

  // 四类敌军：步兵冲锋射击、登陆艇运兵、坦克厚甲开炮、飞机凌空投弹
  // armorMg：机枪对该单位的伤害系数（装甲单位机枪效率低，需用火箭）
  const ENEMIES = {
    infantry: {
      id: 'infantry', name: '步兵', tier: 1,
      hp: 42, speed: 66, radius: 15, reward: 15,
      fireEvery: 2.4, bulletDamage: 2, armorMg: 1,
      color: '#3f6212', edge: '#1a2e05'
    },
    craft: {
      id: 'craft', name: '登陆艇', tier: 2,
      hp: 150, speed: 44, radius: 34, reward: 100,
      carry: 4,                // 靠岸后放出的步兵数
      armorMg: 0.5,
      color: '#57534e', edge: '#1c1917'
    },
    tank: {
      id: 'tank', name: '坦克', tier: 3,
      hp: 300, speed: 34, radius: 30, reward: 120,
      shellEvery: 3.8, shellDamage: 12, armorMg: 0.25,
      color: '#4d5334', edge: '#1c1917'
    },
    plane: {
      id: 'plane', name: '战机', tier: 4,
      hp: 62, speed: 192, radius: 20, reward: 80,
      bombs: 1, bombDamage: 16, armorMg: 1,
      color: '#6b7280', edge: '#111827'
    }
  };

  // 两种武器：机枪无限弹药但会过热；火箭筒同样弹药无限、靠 0.9s 装填节奏限制射速，高伤范围爆炸克制装甲与集群
  const WEAPONS = {
    mg: {
      id: 'mg', name: '重机枪', key: '1',
      cooldown: 0.07,
      kind: 'bullet',
      damage: 14, projSpeed: 920, projRadius: 5,
      spread: 0.035,           // 连发散布角（弧度）
      range: 1000,
      color: '#fde68a'
    },
    rpg: {
      id: 'rpg', name: '火箭筒', key: '2',
      cooldown: 0.9,
      kind: 'rocket',
      damage: 150, projSpeed: 580, projRadius: 9,
      blastRadius: 74,
      range: 1000,
      color: '#ef4444'
    }
  };
  const WEAPON_ORDER = ['mg', 'rpg'];

  // 7 关波次：总数递增、节奏收紧、整体提速；第 3 关起坦克与战机加入，末关饱和进攻
  const LEVELS = [
    { id: 1, speedMul: 1.00, gap: [1.5, 2.4], mix: { infantry: 8,  craft: 0, tank: 0, plane: 0 } },
    { id: 2, speedMul: 1.05, gap: [1.4, 2.2], mix: { infantry: 12, craft: 1, tank: 0, plane: 0 } },
    { id: 3, speedMul: 1.10, gap: [1.3, 2.0], mix: { infantry: 12, craft: 1, tank: 2, plane: 1 } },
    { id: 4, speedMul: 1.16, gap: [1.2, 1.9], mix: { infantry: 16, craft: 2, tank: 3, plane: 2 } },
    { id: 5, speedMul: 1.22, gap: [1.1, 1.75], mix: { infantry: 18, craft: 2, tank: 4, plane: 3 } },
    { id: 6, speedMul: 1.27, gap: [0.95, 1.6], mix: { infantry: 20, craft: 3, tank: 5, plane: 4 } },
    { id: 7, speedMul: 1.33, gap: [0.95, 1.5], mix: { infantry: 20, craft: 3, tank: 6, plane: 5 } }
  ];

  function levelTotal(lv) {
    return lv.mix.infantry + lv.mix.craft + lv.mix.tank + lv.mix.plane;
  }

  function levelBrief(lv) {
    const names = { infantry: '步兵', craft: '登陆艇', tank: '坦克', plane: '战机' };
    const parts = [];
    for (const t of ['infantry', 'craft', 'tank', 'plane']) {
      if (lv.mix[t]) parts.push(`${names[t]} ×${lv.mix[t]}`);
    }
    return parts.join('　');
  }

  const api = {
    CFG, ENEMIES, WEAPONS, WEAPON_ORDER, LEVELS,
    scaleAt, levelTotal, levelBrief
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.QTData = api;
})(typeof window !== 'undefined' ? window : globalThis);
