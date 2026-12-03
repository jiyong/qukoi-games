/* 雪原炮击：数据与配置层（无 DOM 依赖，Node / 浏览器通用） */
(function (root) {
  'use strict';

  const CFG = {
    WORLD_W: 720,
    WORLD_H: 820,
    // 木屋在最左侧，加农炮固定在木屋前方（动物来向一侧）
    CABIN: { x: 46, y: 410, w: 78, h: 104, hp: 10 },
    CANNON: { x: 132, y: 410, r: 26, recoilTime: 0.09 },
    // 动物出生点与五条奔跑行迹带
    SPAWN: { x: 760, firstAt: 1.0, margin: 36 },
    TRACKS: { top: 156, bottom: 700, count: 5 },
    FIRE_TTL: 5,                            // 两种火焰留下的火区均 5 秒后消失
    BURN_EVENT_GAP: 0.25                    // 同一只动物持续灼烧时事件/飘字的最小间隔
  };

  function trackCenterY(i) {
    const step = (CFG.TRACKS.bottom - CFG.TRACKS.top) / CFG.TRACKS.count;
    return CFG.TRACKS.top + step * (i + 0.5);
  }

  // 四种动物：野兔脆皮、雪狐高速、野猪厚血、雪怪 Boss 会召唤
  const ANIMALS = {
    rabbit: {
      id: 'rabbit', name: '野兔', tier: 1, hp: 40, speed: 80, radius: 18,
      reward: 10, cabinDamage: 1, color: '#e5e7eb', edge: '#94a3b8'
    },
    fox: {
      id: 'fox', name: '雪狐', tier: 2, hp: 34, speed: 130, radius: 16,
      reward: 15, cabinDamage: 1, color: '#f97316', edge: '#9a3412'
    },
    boar: {
      id: 'boar', name: '野猪', tier: 3, hp: 135, speed: 62, radius: 25,
      reward: 30, cabinDamage: 1, color: '#57534e', edge: '#292524'
    },
    yeti: {
      id: 'yeti', name: '雪怪', tier: 4, hp: 880, speed: 46, radius: 42,
      reward: 160, cabinDamage: 1,
      summonEvery: 2.2, summonCap: 3,       // 移速很慢、血厚；每隔 2.2s 召唤，场上自己的召唤物上限 3
      summonPool: ['rabbit', 'fox'],
      color: '#dbeafe', edge: '#3b82f6'
    }
  };

  // 三种火炮：雪球无填装长射程速射；火焰喷射短程高伤并留火；火焰炸弹大范围 AOE 并留火
  const WEAPONS = {
    snowball: {
      id: 'snowball', name: '雪球', key: '1',
      cooldown: 0.14,          // 仅做防连点节流，等同无填装
      kind: 'bullet',
      damage: 16, projSpeed: 780, projRadius: 9, range: 900,
      color: '#f8fafc', edge: '#93c5fd'
    },
    flame: {
      id: 'flame', name: '火焰喷射', key: '2',
      cooldown: 0.55,
      kind: 'stream',
      damage: 48, range: 268,
      fireRadius: 48, fireDps: 28,
      color: '#f97316'
    },
    bomb: {
      id: 'bomb', name: '火焰炸弹', key: '3',
      cooldown: 1.5,           // 大范围 AOE + 留火，短冷却保持火力压制
      kind: 'lob',
      damage: 72, projSpeed: 460, projRadius: 11,
      blastRadius: 96,
      fireRadius: 80, fireDps: 32,
      color: '#1f2937'
    }
  };
  const WEAPON_ORDER = ['snowball', 'flame', 'bomb'];

  // 7 关：数量逐关递增、整体速度逐关加快；第 5 关起雪怪 Boss 登场，末关 Boss 最多
  const LEVELS = [
    { id: 1, speedMul: 1.00, gap: [1.3, 2.0], mix: { rabbit: 10, fox: 0, boar: 0, yeti: 0 } },
    { id: 2, speedMul: 1.05, gap: [1.2, 1.9], mix: { rabbit: 12, fox: 2, boar: 0, yeti: 0 } },
    { id: 3, speedMul: 1.10, gap: [1.1, 1.8], mix: { rabbit: 12, fox: 2, boar: 3, yeti: 0 } },
    { id: 4, speedMul: 1.16, gap: [1.0, 1.7], mix: { rabbit: 12, fox: 5, boar: 4, yeti: 0 } },
    { id: 5, speedMul: 1.22, gap: [0.9, 1.6], mix: { rabbit: 12, fox: 6, boar: 5, yeti: 1 } },
    { id: 6, speedMul: 1.27, gap: [0.85, 1.5], mix: { rabbit: 14, fox: 8, boar: 6, yeti: 2 } },
    { id: 7, speedMul: 1.33, gap: [0.75, 1.35], mix: { rabbit: 16, fox: 10, boar: 8, yeti: 3 } }
  ];

  function levelTotal(lv) {
    return lv.mix.rabbit + lv.mix.fox + lv.mix.boar + lv.mix.yeti;
  }

  function levelBrief(lv) {
    const names = { rabbit: '野兔', fox: '雪狐', boar: '野猪', yeti: '雪怪 Boss' };
    const parts = [];
    for (const t of ['rabbit', 'fox', 'boar', 'yeti']) {
      if (lv.mix[t]) parts.push(`${names[t]} ×${lv.mix[t]}`);
    }
    return parts.join('　');
  }

  const api = {
    CFG, ANIMALS, WEAPONS, WEAPON_ORDER, LEVELS,
    trackCenterY, levelTotal, levelBrief
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XPData = api;
})(typeof window !== 'undefined' ? window : globalThis);
