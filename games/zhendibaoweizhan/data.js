/* 阵地保卫战：数据与配置层（无 DOM 依赖，Node / 浏览器通用） */
(function (root) {
  'use strict';

  const CFG = {
    WORLD: 720,              // 正方形逻辑世界边长
    CENTER: 360,             // 阵地中心
    BASE_R: 60,              // 阵地半径：敌人触及即失败
    SPAWN_R: 400,            // 敌人出生半径（略小于半屏，从四边入场）
    TOWER_BASE_COUNT: 4,     // 第 1 关防御塔数量
    TOWER_PER_LEVEL: 2,      // 每过一关增加的塔数（第 9 关共 20 座）
    TOWER_DIST: 122,         // 第 1 关塔环半径
    TOWER_DIST_GROW: 2.5,    // 每多一座塔，塔环向外扩的距离
    TOWER_TOUCH_R: 34,       // 点选防御塔的命中半径（逻辑坐标）
    TOWER_HP: 120,
    TOWER_RESPAWN: 10,       // 被摧毁后复活秒数

    // ① 机枪：低伤高射速，自动锁定最近敌人，点击触发
    GUN: {
      damage: 12,
      interval: 0.12,        // 连续点击/按住的最小射击间隔
      bulletSpeed: 950,
      range: 460,
      tankFactor: 0.08,      // 对战车伤害系数（几乎打不动）
      bossFactor: 0.02       // 对 Boss 伤害系数（挠痒）
    },

    // ② 火炮：手动瞄准落点，范围爆炸
    CANNON: {
      cooldown: 2.5,
      damage: 72,
      radius: 96,            // 爆炸半径
      shellSpeed: 420,       // 炮弹飞行速度
      tankFactor: 1,
      bossFactor: 0.05
    },

    // ③ 绝技：一发全屏清场，超长冷却
    ULT: {
      cooldown: 45,
      readyAtStart: true,
      minionDamage: 9999,    // 士兵/战车直接清除
      bossDamage: 1000,      // 对 Boss 造成半血伤害，两发击杀
      flashTime: 0.6
    },

    SOLDIER: {
      hp: 30, speed: 52, radius: 13, damage: 0,
      color: '#65a30d', name: '士兵'
    },
    TANK: {
      hp: 260, speed: 30, radius: 21,
      attackRange: 215, attackDamage: 9, attackInterval: 0.9,
      color: '#475569', name: '战车'
    },
    BOSS: {
      hp: 2000, speed: 20, radius: 30,
      attackRange: 250, attackDamage: 20, attackInterval: 1,
      color: '#b91c1c', name: 'Boss'
    }
  };

  // 第 levelId 关的防御塔数量：4 起步，每关 +2
  function towerCount(levelId) {
    return CFG.TOWER_BASE_COUNT + (levelId - 1) * CFG.TOWER_PER_LEVEL;
  }

  // 防御塔沿阵地外圈均匀布塔，塔越多环越大，避免拥挤
  function towerPositions(levelId) {
    const n = towerCount(levelId);
    const r = CFG.TOWER_DIST + (n - CFG.TOWER_BASE_COUNT) * CFG.TOWER_DIST_GROW;
    const arr = [];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + i * Math.PI * 2 / n;
      arr.push({ x: CFG.CENTER + Math.cos(a) * r, y: CFG.CENTER + Math.sin(a) * r });
    }
    return arr;
  }

  // 9 关波次表：敌人分批慢慢刷出，数量逐关递增，Boss 在第 6/8/9 关出场
  const LEVELS = [
    { id: 1, soldiers: 8,  tanks: 0,  bosses: 0, soldierGap: 1.4, tankGap: 3.5 },
    { id: 2, soldiers: 14, tanks: 0,  bosses: 0, soldierGap: 1.2, tankGap: 3.5 },
    { id: 3, soldiers: 12, tanks: 2,  bosses: 0, soldierGap: 1.1, tankGap: 3.5 },
    { id: 4, soldiers: 18, tanks: 3,  bosses: 0, soldierGap: 1.0, tankGap: 3.2 },
    { id: 5, soldiers: 22, tanks: 5,  bosses: 0, soldierGap: 0.9, tankGap: 3.0 },
    { id: 6, soldiers: 22, tanks: 4,  bosses: 1, soldierGap: 0.9, tankGap: 3.0 },
    { id: 7, soldiers: 26, tanks: 6,  bosses: 0, soldierGap: 0.8, tankGap: 2.8 },
    { id: 8, soldiers: 30, tanks: 8,  bosses: 1, soldierGap: 0.75, tankGap: 2.6 },
    { id: 9, soldiers: 36, tanks: 10, bosses: 2, soldierGap: 0.7, tankGap: 2.4 }
  ];

  function levelBrief(lv) {
    const parts = [`士兵 ×${lv.soldiers}`];
    if (lv.tanks) parts.push(`战车 ×${lv.tanks}`);
    if (lv.bosses) parts.push(`Boss ×${lv.bosses}`);
    return parts.join('　');
  }

  const api = { CFG, towerCount, towerPositions, LEVELS, levelBrief };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ZDData = api;
})(typeof window !== 'undefined' ? window : globalThis);
