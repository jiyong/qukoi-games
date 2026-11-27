(function (root) {
  'use strict';

  // Player forms: robot (melee + ranged) and vehicle (fast + ram)
  const FORMS = {
    robot: { name: '机器人形态', speed: 2.5, fireRate: 0.18, damage: 12, range: 6, hp: 100 },
    vehicle: { name: '载具形态', speed: 5.0, fireRate: 0.35, damage: 20, range: 4, hp: 100, ramDamage: 40 },
  };

  // Player abilities (cooldown-based)
  const ABILITIES = {
    missile: { name: '追踪导弹', cooldown: 8, damage: 80, count: 3, desc: '发射3枚追踪导弹' },
    shield: { name: '能量护盾', cooldown: 12, duration: 4, desc: '短暂无敌并反弹伤害' },
    transform: { name: '变形冲击', cooldown: 6, damage: 50, radius: 2.5, desc: '变形时产生范围伤害' },
  };

  // Enemy types
  const ENEMIES = {
    drone: { name: '侦察无人机', hp: 30, speed: 2.0, damage: 5, score: 10, weight: 1, flying: true, size: 0.6 },
    seeker: { name: '追猎者', hp: 50, speed: 3.0, damage: 8, score: 20, weight: 1.2, flying: true, size: 0.7 },
    trooper: { name: '霸天虎步兵', hp: 80, speed: 1.5, damage: 10, score: 25, weight: 1.5, size: 0.9 },
    tank: { name: '重型坦克', hp: 200, speed: 0.8, damage: 20, score: 50, weight: 3, armor: 0.4, size: 1.2 },
    jet: { name: '喷气战机', hp: 60, speed: 4.0, damage: 12, score: 30, weight: 1.5, flying: true, size: 0.8 },
    insecticon: { name: '机器昆虫', hp: 40, speed: 2.5, damage: 6, score: 15, weight: 1, group: 5, size: 0.5 },
    devasator: { name: '大力神', hp: 800, speed: 0.6, damage: 30, score: 200, weight: 8, boss: true, armor: 0.3, size: 2.0 },
    megatron: { name: '威震天', hp: 1500, speed: 1.0, damage: 40, score: 500, weight: 12, boss: true, armor: 0.2, size: 2.2, phase2: true },
  };

  // Wave builder
  const MIN_ENEMIES_PER_WAVE = 6;
  function makeWaves(n, pool, extra = {}) {
    const waves = [];
    const light = pool.filter((t) => ENEMIES[t].weight < 2);
    for (let i = 0; i < n; i++) {
      const base = Math.max(MIN_ENEMIES_PER_WAVE, 4 + Math.floor(i * 0.8));
      const gap = Math.max(0.6, 1.5 - i * 0.04);
      const group = (type, share, delay) => {
        const w = ENEMIES[type].weight;
        const count = Math.max(1, Math.round((base * share) / w));
        return [type, count, Math.round(gap * Math.sqrt(w) * 100) / 100, delay];
      };
      const pick = (k) => pool[k % pool.length];
      const wave = [group(i < 2 ? light[0] || pick(0) : pick(i), 1, 0)];
      if (i >= 3 && i % 2 === 0) wave.push(group(pick(i + 1), 0.5, 2));
      // Ensure minimum count
      let total = 0;
      for (const g of wave) total += g[1] * (ENEMIES[g[0]].group || 1);
      if (total < MIN_ENEMIES_PER_WAVE) {
        const filler = light.length > 0 ? light[0] : pool[0];
        wave.push([filler, MIN_ENEMIES_PER_WAVE - total, gap, 1]);
      }
      waves.push(wave.concat(extra[i + 1] || []));
    }
    return waves;
  }

  const LEVELS = [
    {
      id: 1, name: '方舟基地', gold: 300, rows: 6, cols: 16,
      desc: '保卫汽车人地球基地，抵御霸天虎先遣队。',
      waves: makeWaves(8, ['drone', 'trooper'], { 8: [['devasator', 1, 3, 4]] }),
    },
    {
      id: 2, name: '城市废墟', gold: 400, rows: 6, cols: 16,
      desc: '在被摧毁的城市中阻击霸天虎搜索队。',
      waves: makeWaves(10, ['drone', 'seeker', 'trooper'], { 10: [['devasator', 1, 3, 4]] }),
    },
    {
      id: 3, name: '能量矿脉', gold: 500, rows: 6, cols: 16,
      desc: '守护赛博坦地下能量矿脉不被掠夺。',
      waves: makeWaves(12, ['trooper', 'insecticon', 'jet'], { 12: [['devasator', 1, 3, 4]] }),
    },
    {
      id: 4, name: '太空桥', gold: 600, rows: 6, cols: 16,
      desc: '阻止霸天虎通过太空桥入侵赛博坦。',
      waves: makeWaves(14, ['seeker', 'jet', 'tank', 'insecticon'], { 14: [['devasator', 1, 2, 3]] }),
    },
    {
      id: 5, name: '铁堡要塞', gold: 700, rows: 6, cols: 16,
      desc: '在赛博坦最后的堡垒中迎战威震天。',
      waves: makeWaves(16, ['trooper', 'seeker', 'jet', 'tank', 'insecticon'], {
        10: [['devasator', 1, 3, 4]],
        16: [['megatron', 1, 5, 3]],
      }),
    },
  ];

  const api = { FORMS, ABILITIES, ENEMIES, LEVELS, makeWaves, MIN_ENEMIES_PER_WAVE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CDData = api;
})(typeof window !== 'undefined' ? window : globalThis);
