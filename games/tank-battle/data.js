/* 坦克大作战：数据与配置层（无 DOM 依赖，Node / 浏览器通用） */
(function (root) {
  'use strict';

  const CFG = {
    COLS: 13, ROWS: 13,
    TILE: 48,
    WORLD: 13 * 48,            // 624 逻辑像素正方战场
    TANK: 42,                  // 坦克碰撞框略小于格
    PLAYER_SPEED: 132,
    PLAYER_HP: 5,
    BASE: { x: 6, y: 12 },     // 鹰徽基地格
    PLAYER_SPAWN: { x: 6, y: 10 },
    ENEMY_SPAWNS: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 12, y: 0 }],
    SNAP: 11,                  // 转角吸附像素阈值
    BULLET_SPEED: 260,
    PICKUP_DROP: 0.32,         // 普通敌人掉落道具概率
    SHIELD_SEC: 15,            // 基地加固时长
    EMP_SEC: 6,                // 电磁脉冲定身时长
    RESPAWN_GAP: [0.9, 1.6]    // 出兵间隔秒
  };

  // 地形字符：. 空地 # 红砖(两层) = 钢板 " 草丛 ~ 水域 I 冰面 E 油桶 H 基地
  const TILE_T = {
    EMPTY: '.', BRICK: '#', STEEL: '=', GRASS: '"', WATER: '~',
    ICE: 'I', BARREL: 'E', BASE: 'H'
  };
  const BLOCK_TANK = new Set([TILE_T.BRICK, TILE_T.STEEL, TILE_T.WATER, TILE_T.BASE]);
  const DIRS = {
    up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 }
  };
  const DIR_ORDER = ['up', 'left', 'down', 'right'];

  // 敌方兵种：hp 血量、speed 像素/秒、fire 开火间隔、dmg 敌弹伤害、reward 分数
  const ENEMIES = {
    scout:  { id: 'scout',  name: '侦察吉普坦', hp: 1, speed: 100, fire: 1.7, dmg: 1, score: 100, color: '#84cc16' },
    normal: { id: 'normal', name: '主战坦克',   hp: 2, speed: 64,  fire: 2.1, dmg: 1, score: 150, color: '#a16207' },
    heavy:  { id: 'heavy',  name: '重甲猛犸',   hp: 5, speed: 44,  fire: 2.6, dmg: 1, score: 300, color: '#6b7280' },
    mortar: { id: 'mortar', name: '迫击炮坦',   hp: 3, speed: 52,  fire: 3.0, dmg: 2, score: 260, color: '#7c3aed' },
    bomber: { id: 'bomber', name: '自爆工兵车', hp: 1, speed: 92,  fire: 0,   dmg: 2, score: 220, color: '#dc2626' },
    elite:  { id: 'elite',  name: '精英坦克',   hp: 4, speed: 72,  fire: 1.5, dmg: 1, score: 350, color: '#0891b2' }
  };

  // 主炮 4 级：1 单发 / 2 双连 / 3 T 型三向 / 4 穿甲激光
  // offsets：相对炮轴的横向偏移（格）；sides：垂直副炮数量；pierce 穿透；breakSteel 可碎钢
  const POWER = {
    1: { cd: 0.42, dmg: 1, offsets: [0], sides: 0, pierce: false, breakSteel: false, speed: CFG.BULLET_SPEED, color: '#fde68a' },
    2: { cd: 0.40, dmg: 1, offsets: [-0.26, 0.26], sides: 0, pierce: false, breakSteel: false, speed: 280, color: '#fcd34d' },
    3: { cd: 0.44, dmg: 1, offsets: [0], sides: 2, pierce: false, breakSteel: false, speed: 280, color: '#fb923c' },
    4: { cd: 0.58, dmg: 2, offsets: [0], sides: 0, pierce: true, breakSteel: true, speed: 420, color: '#22d3ee', laser: true }
  };

  // 过关三选一强化卡池（纯数值，避免召唤实体）
  const BUFFS = [
    { id: 'rapid',  name: '快速装填', desc: '主炮冷却 -18%', apply: (m) => { m.fireRateMul *= 0.82; } },
    { id: 'armor',  name: '复合装甲', desc: '坦克最大装甲 +1 并回满', apply: (m) => { m.maxHpBonus += 1; } },
    { id: 'heal',   name: '吸血弹头', desc: '每击毁 3 辆敌坦回复 1 点装甲', apply: (m) => { m.killHeal = true; } },
    { id: 'turbo',  name: '履带强化', desc: '移动速度 +12%', apply: (m) => { m.moveMul *= 1.12; } },
    { id: 'shell',  name: '重型弹药', desc: '普通炮弹伤害 +1', apply: (m) => { m.dmgBonus += 1; } },
    { id: 'power',  name: '预装火力', desc: '进关主炮等级 +1（上限 4）', apply: (m) => { m.startPower += 1; } }
  ];

  const LEVELS = [
    {
      id: 1, title: '前哨突围', maxActive: 3,
      queue: ['scout', 'scout', 'normal', 'normal', 'normal', 'normal'],
      boss: null,
      map: [
        '.............',
        '.##.##.##.##.',
        '.##.##.##.##.',
        '.............',
        '#.##.#####.##',
        '#.##.....##.#',
        '#....###....#',
        '#.##.....##.#',
        '#.##.#####.##',
        '.............',
        '.##.#...#.##.',
        '.....###.....',
        '.....#H#.....'
      ]
    },
    {
      id: 2, title: '草丛接敌', maxActive: 3,
      queue: ['scout', 'scout', 'scout', 'normal', 'normal', 'normal', 'normal', 'normal'],
      boss: null,
      map: [
        '.............',
        '.##.""".##...',
        '.##.""".##...',
        '.............',
        '"##.###.#####',
        '##.........##',
        '....####.....',
        '##.........##',
        '"##.###.#####',
        '.............',
        '.##.##.##.##.',
        '.....###.....',
        '.....#H#.....'
      ]
    },
    {
      id: 3, title: '钢铁防线', maxActive: 4,
      queue: ['normal', 'normal', 'normal', 'normal', 'heavy', 'heavy', 'scout', 'scout'],
      boss: null,
      map: [
        '.............',
        '.==.##.##.==.',
        '.==.##.##.==.',
        '.............',
        '##.~~.###.~~.',
        '##.~~.....~~.',
        '.....===.....',
        '##.~~.....~~.',
        '##.~~.###.~~.',
        '.............',
        '.##.==.==.##.',
        '.....###.....',
        '.....#H#.....'
      ]
    },
    {
      id: 4, title: '双管巨无霸', maxActive: 4,
      queue: ['scout', 'scout', 'normal', 'normal'],
      boss: 'twin',
      map: [
        '.............',
        '.#.........#.',
        '.#.........#.',
        '.....#.#.....',
        '##...#.#...##',
        '##.........##',
        '....####.....',
        '##.........##',
        '##...#.#...##',
        '.....#.#.....',
        '.#.........#.',
        '.....###.....',
        '.....#H#.....'
      ]
    },
    {
      id: 5, title: '极地冰原', maxActive: 4,
      queue: ['scout', 'scout', 'scout', 'scout', 'bomber', 'bomber', 'bomber', 'normal', 'normal', 'normal'],
      boss: null,
      map: [
        '.............',
        '.II.II.II.II.',
        '.II.II.II.II.',
        '.............',
        '##.###E###.##',
        '##.........##',
        '....II.II....',
        '##....E....##',
        '##.###.###.##',
        '.............',
        '.II.II.II.II.',
        '.....###.....',
        '.....#H#.....'
      ]
    },
    {
      id: 6, title: '自爆狂潮', maxActive: 5,
      queue: ['bomber', 'bomber', 'bomber', 'bomber', 'heavy', 'heavy', 'mortar', 'mortar', 'normal', 'normal'],
      boss: null,
      map: [
        '.............',
        '.##.""".##...',
        '.##.""".##...',
        '.............',
        '##.~~.E.~~.##',
        '##.~~...~~.##',
        '.....""".....',
        '##.~~...~~.##',
        '##.~~.E.~~.##',
        '.............',
        '.##.""..##...',
        '.....###.....',
        '.....#H#.....'
      ]
    },
    {
      id: 7, title: '精英围城', maxActive: 5,
      queue: ['scout', 'scout', 'elite', 'elite', 'heavy', 'heavy', 'mortar', 'mortar', 'bomber', 'bomber'],
      boss: null,
      map: [
        '.............',
        '.==.###.==...',
        '.==.#.#.==...',
        '.............',
        '##.==#.#.==##',
        '##.........##',
        '.===.###.===.',
        '##.........##',
        '##.==.#.==.##',
        '.............',
        '.==....#==...',
        '.....###.....',
        '.....#H#.....'
      ]
    },
    {
      id: 8, title: '末日堡垒', maxActive: 5,
      queue: ['elite', 'elite', 'heavy', 'mortar', 'mortar', 'scout', 'scout', 'elite'],
      boss: 'fortress',
      map: [
        '.............',
        '.##.......##.',
        '.##.......##.',
        '......#......',
        '"".===.###.""',
        '"".........""',
        '~~~~.###.~~~~',
        '"".........""',
        '""==.....==""',
        '.............',
        '.==....#==...',
        '.....###.....',
        '.....#H#.....'
      ]
    }
  ];

  function parseMap(rows) {
    if (rows.length !== CFG.ROWS) throw new Error('地图必须为 13 行');
    const grid = [];
    rows.forEach((line, y) => {
      if (line.length !== CFG.COLS) throw new Error(`第 ${y + 1} 行必须为 13 字符，实际 ${line.length}`);
      const row = [];
      for (let x = 0; x < CFG.COLS; x++) {
        const ch = line[x];
        if (!Object.values(TILE_T).includes(ch)) throw new Error(`非法地图字符 ${ch}`);
        // 砖墙带两层耐久；钢板无限（4 级炮直接移除）；油桶为可爆实体另行生成
        if (ch === TILE_T.BRICK) row.push({ t: ch, hp: 2 });
        else row.push({ t: ch, hp: ch === TILE_T.BRICK ? 2 : 0 });
      }
      grid.push(row);
    });
    return grid;
  }

  const TBData = { CFG, TILE_T, BLOCK_TANK, DIRS, DIR_ORDER, ENEMIES, POWER, BUFFS, LEVELS, parseMap };
  if (typeof module !== 'undefined' && module.exports) module.exports = TBData;
  else root.TBData = TBData;
})(typeof window !== 'undefined' ? window : globalThis);
