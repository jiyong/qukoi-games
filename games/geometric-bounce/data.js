/* 几何弹球：数据与配置层（无 DOM 依赖，Node / 浏览器通用） */
(function (root) {
  'use strict';

  const CFG = {
    // 竖版逻辑世界
    W: 420,
    H: 720,
    COLS: 7,
    CELL: 56,                 // 420 / 7，整格边长
    TOP: 26,                  // 网格距画布顶部留白

    // 几何图形
    BLOCK_SIZE: 46,           // 图形外接尺寸（略小于格子）
    BLOCK_HALF: 23,
    ITEM_R: 20,               // 道具圆牌碰撞半径
    SHAPES: ['square', 'triangle', 'circle'],

    // 小球与发射
    BALL_R: 7,
    BALL_SPEED: 520,          // 恒定速率，反弹只改方向
    FIRE_GAP: 0.12,           // 多球依次发射间隔（秒）
    INIT_BALLS: 1,
    MAX_AIM_DEG: 70,          // 相对垂直向上的最大瞄准角
    MIN_VY_RATIO: 0.16,       // 反弹后垂直速度分量下限，防止小球水平横飞不落
    BALL_LIFE_CAP: 14,        // 单球最长存活秒数，超时强制导向回收线

    // 发射器与警戒线
    LAUNCH_X: 210,
    LAUNCH_Y: 676,
    DANGER_Y: 636,            // 图形底边越过此线即失败
    COLLECT_Y: 700,           // 小球越过此线且向下运动即回收

    // 生成规则
    MAX_BLOCKS: 5,            // 每行图形上限（7 列至少留 2 个空列）
    HP_RAND: 0.5,             // 血量随机幅度：(0.6 + 0.5*rng) * 回合
    HP_BASE: 0.6,
    ITEM_SPAWN: 0.6,          // 非保底回合刷新道具概率
    EARLY_BALL_ROUNDS: 2,     // 前若干回合保底刷“+1 球”
    ITEM_WEIGHTS: { ball: 0.7, laser: 0.15, bomb: 0.15 },
    BOMB_RADIUS: 1,           // 炸弹清除 |dc|、|dr| <= 1 的 3×3 范围

    // 计分
    SCORE_HIT: 1,
    SCORE_BREAK: 10,
    SCORE_ITEM: 20,

    // 特效寿命（秒）
    HIT_FLASH: 0.12,
    PARTICLE_LIFE: 0.55,
    BEAM_LIFE: 0.45,
    BLAST_LIFE: 0.45,
    FLOAT_LIFE: 0.8,
    SHAKE_TIME: 0.3
  };

  // 三类几何图形配色（霓虹风）
  const SHAPE_STYLE = {
    square: { main: '#22d3ee', glow: '#67e8f9', dark: '#0e7490', name: '方块' },
    triangle: { main: '#e879f9', glow: '#f0abfc', dark: '#a21caf', name: '三角' },
    circle: { main: '#fbbf24', glow: '#fde68a', dark: '#b45309', name: '圆形' }
  };

  const ITEM_STYLE = {
    ball: { main: '#4ade80', glow: '#bbf7d0', icon: '+1', name: '加球' },
    laser: { main: '#f87171', glow: '#fecaca', icon: '⚡', name: '激光' },
    bomb: { main: '#94a3b8', glow: '#e2e8f0', icon: '✺', name: '炸弹' }
  };

  // 图形中心坐标由行列派生
  function cellCenter(col, row) {
    return {
      x: col * CFG.CELL + CFG.CELL / 2,
      y: CFG.TOP + CFG.CELL / 2 + row * CFG.CELL
    };
  }

  // 无尽血量公式：随回合数线性增长并带随机浮动
  function computeHp(round, rng) {
    const r = Number.isFinite(rng) ? rng : 0.5;
    return Math.max(1, Math.round((CFG.HP_BASE + CFG.HP_RAND * r) * round));
  }

  // 每回合新行图形数：R1=1、R2=2、R3=2、R4=3……上限 5
  function rowBlockCount(round) {
    return Math.min(CFG.MAX_BLOCKS, 1 + Math.floor(round / 2));
  }

  const api = { CFG, SHAPE_STYLE, ITEM_STYLE, cellCenter, computeHp, rowBlockCount };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GBData = api;
})(typeof window !== 'undefined' ? window : globalThis);
