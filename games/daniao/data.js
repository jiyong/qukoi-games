/* 方块打鸟：数据与配置层（无 DOM 依赖，Node / 浏览器通用） */
(function (root) {
  'use strict';

  const CFG = {
    WORLD: 720,              // 正方形逻辑世界边长
    BASE: { x: 360, y: 650, r: 44, hp: 100 },
    // 手持方块：从地面发射台直线飞向鼠标点击点
    LAUNCH: {
      x: 360, y: 622,        // 发射台位置
      speed: 1080,           // 手持弹直线速度
      cooldown: 0.25,        // 发射冷却（秒），与“单发在场”共同约束节奏
      overshoot: 90          // 越过目标点后继续滑行的距离，随后回收
    },
    // 迷你发射炮：方块满级后可部署在地面，自动锁敌直射
    TURRET: {
      maxPerLevel: 6,
      zone: { x1: 46, x2: 674, y1: 600, y2: 692 },  // 允许放置的地面区域
      minGap: 48,            // 炮塔之间、炮塔与基地的最小间距
      range: 400,
      cooldown: 0.85,
      bulletSpeed: 780,
      damageMul: 0.6,        // 炮塔弹伤害相对满级方块的比例
      radius: 9,
      ttl: 2.4               // 炮塔弹最长存活时间，兜底回收
    },
    // 鸟：高空巡航，飞抵营地上空后俯冲
    BIRD: {
      cruiseMin: 112,
      cruiseMax: 300,
      diveSpeedMul: 1.65,    // 俯冲相对平飞的速度倍率
      spawnMargin: 34        // 侧方入场距屏幕外的留白
    },
    RESTITUTION_NOTE: '点射玩法无反弹，非穿透弹命中即回收',
    BOSS_DAMAGE_CAP: 120,    // 鹰（Boss）单次受击上限，任何方块都无法一发秒杀
    SHOP_KEEP: true          // 金币与方块跨关保留
  };

  // 五类方块：第 1 关只有木块，之后每过一关解锁一类；每类各有 3 个等级
  // 方块买一次永久拥有、不会损毁；满级后可在本关部署同材质迷你炮
  // trait: light 轻便速射 / heavy 重击 / stun 击晕 / pierce 穿透 / crit 暴击
  const BLOCKS = [
    {
      id: 'wood', name: '木块', tier: 1, unlock: 1, price: 40, turretPrice: 90,
      damage: 10, radius: 15, color: '#b45309', edge: '#78350f', trait: 'light',
      upgrades: [
        { cost: 32, damageMul: 1.35, cooldownMul: 0.9 },
        { cost: 56, damageMul: 1.75, cooldownMul: 0.8, radiusBonus: 3 }
      ]
    },
    {
      id: 'stone', name: '石块', tier: 2, unlock: 2, price: 80, turretPrice: 170,
      damage: 16, radius: 16, color: '#64748b', edge: '#334155', trait: 'heavy',
      upgrades: [
        { cost: 64, damageMul: 1.35, dmgBonus: 0.25 },
        { cost: 110, damageMul: 1.75, dmgBonus: 0.25, splash: { r: 46, factor: 0.5 } }
      ]
    },
    {
      id: 'iron', name: '铁块', tier: 3, unlock: 3, price: 140, turretPrice: 280,
      damage: 24, radius: 17, color: '#3b4f7a', edge: '#1e293b', trait: 'stun',
      upgrades: [
        { cost: 110, damageMul: 1.35, stun: { chance: 0.15, time: 1 } },
        { cost: 190, damageMul: 1.75, stun: { chance: 0.3, time: 1.2 } }
      ]
    },
    {
      id: 'steel', name: '钢块', tier: 4, unlock: 4, price: 220, turretPrice: 420,
      damage: 34, radius: 17, color: '#0e7490', edge: '#155e75', trait: 'pierce',
      upgrades: [
        { cost: 170, damageMul: 1.35, pierce: 1 },
        { cost: 280, damageMul: 1.75, pierce: 2 }
      ]
    },
    {
      id: 'crystal', name: '晶钻块', tier: 5, unlock: 5, price: 320, turretPrice: 620,
      damage: 48, radius: 18, color: '#7c3aed', edge: '#4c1d95', trait: 'crit',
      upgrades: [
        { cost: 250, damageMul: 1.35, crit: { chance: 0.2, mul: 2 } },
        { cost: 400, damageMul: 1.75, crit: { chance: 0.35, mul: 2 }, splash: { r: 60, factor: 0.5 } }
      ]
    }
  ];

  const BLOCK_MAP = Object.fromEntries(BLOCKS.map(b => [b.id, b]));
  const MAX_LEVEL = 3;

  // 计算某类方块在指定等级（1-3）下的实际数值
  function blockStats(id, level) {
    const b = BLOCK_MAP[id];
    const lv = Math.max(1, Math.min(MAX_LEVEL, level || 1));
    const stats = {
      id, name: b.name, tier: b.tier, trait: b.trait,
      level: lv, price: b.price, turretPrice: b.turretPrice,
      damage: b.damage, radius: b.radius,
      cooldownMul: 1, dmgBonus: 0, pierce: 0,
      stunChance: 0, stunTime: 0, critChance: 0, critMul: 1,
      splash: null, upgradeCost: lv < MAX_LEVEL ? b.upgrades[lv - 1].cost : 0
    };
    for (let i = 0; i < lv - 1; i++) {
      const u = b.upgrades[i];
      stats.damage = Math.round(b.damage * u.damageMul);
      if (u.radiusBonus) stats.radius = b.radius + u.radiusBonus;
      if (u.cooldownMul) stats.cooldownMul = u.cooldownMul;
      if (u.dmgBonus) stats.dmgBonus = u.dmgBonus;
      if (u.pierce) stats.pierce = u.pierce;
      if (u.stun) { stats.stunChance = u.stun.chance; stats.stunTime = u.stun.time; }
      if (u.crit) { stats.critChance = u.crit.chance; stats.critMul = u.crit.mul; }
      if (u.splash) stats.splash = u.splash;
    }
    return stats;
  }

  // 三种鸟：麻雀（低阶）、喜鹊（中阶）、鹰（Boss）
  // waveAmp/Freq 仅用于高空巡航时的小幅上下飘移
  const BIRDS = {
    sparrow: {
      id: 'sparrow', name: '麻雀', tier: 1, hp: 20, speed: 46, radius: 14,
      baseDamage: 8, reward: 6, waveAmp: 22, waveFreq: 1.8,
      color: '#a16207', belly: '#fde68a'
    },
    magpie: {
      id: 'magpie', name: '喜鹊', tier: 2, hp: 55, speed: 62, radius: 17,
      baseDamage: 12, reward: 14, waveAmp: 15, waveFreq: 2.4,
      color: '#1f2937', belly: '#e5e7eb'
    },
    eagle: {
      id: 'eagle', name: '鹰', tier: 3, hp: 900, speed: 38, radius: 34,
      baseDamage: 35, reward: 120, waveAmp: 0, waveFreq: 0,
      color: '#7f1d1d', belly: '#fca5a5'
    }
  };

  // 阶位差决定伤害系数：高阶打低阶可一击秒杀，低阶打高阶只能磨血
  function damageFactor(blockTier, birdTier) {
    const diff = blockTier - birdTier;
    if (diff >= 1) return 2;
    if (diff === 0) return 1;
    if (diff === -1) return 0.35;
    return 0.15;
  }

  // 5 关：拨款逐关增加，鸟群数量递增，新方块按关解锁；鹰仅在第 5 关作为 Boss
  const LEVELS = [
    { id: 1, budget: 120, birds: { sparrow: 10, magpie: 0, eagle: 0 }, sparrowGap: 1.7, magpieGap: 2.4 },
    { id: 2, budget: 160, birds: { sparrow: 16, magpie: 0, eagle: 0 }, sparrowGap: 1.5, magpieGap: 2.4 },
    { id: 3, budget: 220, birds: { sparrow: 14, magpie: 4, eagle: 0 }, sparrowGap: 1.4, magpieGap: 2.6 },
    { id: 4, budget: 300, birds: { sparrow: 18, magpie: 8, eagle: 0 }, sparrowGap: 1.25, magpieGap: 2.3 },
    { id: 5, budget: 400, birds: { sparrow: 20, magpie: 10, eagle: 1 }, sparrowGap: 1.15, magpieGap: 2.1 }
  ];

  function levelBrief(lv) {
    const parts = [`麻雀 ×${lv.birds.sparrow}`];
    if (lv.birds.magpie) parts.push(`喜鹊 ×${lv.birds.magpie}`);
    if (lv.birds.eagle) parts.push(`鹰 Boss ×${lv.birds.eagle}`);
    return parts.join('　');
  }

  // 本关已解锁的方块 id
  function unlockedBlocks(levelId) {
    return BLOCKS.filter(b => b.unlock <= levelId).map(b => b.id);
  }

  const api = {
    CFG, BLOCKS, BLOCK_MAP, MAX_LEVEL, blockStats,
    BIRDS, damageFactor, LEVELS, levelBrief, unlockedBlocks
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DNData = api;
})(typeof window !== 'undefined' ? window : globalThis);
