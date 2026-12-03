/* 路障拦截车：数据与配置层（无 DOM 依赖，Node / 浏览器通用） */
(function (root) {
  'use strict';

  const CFG = {
    WORLD_W: 720,
    WORLD_H: 820,
    LANES: 5,
    ROAD: { top: 110, laneH: 120 },          // 五条横向车道，底部到 710
    BARRIER_X: 500,                          // 路障初始横坐标（出生/重置位置）
    BARRIER: {
      w: 30, h: 58,                          // 路障体积
      moveSpeed: 1200,                       // 全屏自由移动跟随速度（px/s）
      hitsPerBlast: 6,                       // 每承受 6 次撞击触发一次爆炸
      blastLanes: 3,                         // 爆炸覆盖相邻 3 条车道
      blastsToVanish: 2,                     // 两次爆炸后路障消失
      goneTime: 2                            // 消失后 2 秒满血恢复
    },
    BUILDING: { x: 668, w: 52, hp: 10 },     // 楼房左缘与血量：漏网车辆撞楼扣 1
    SPAWN: { x: -44, firstAt: 1.2 },          // 每条车道同一时刻只允许一辆存活车
    TRUCK_STOP: 0.5                          // 重型车每次受击顿停秒数
  };

  // 第 i 条车道（0 在上）的中心纵坐标
  function laneCenterY(i) {
    return CFG.ROAD.top + (i + 0.5) * CFG.ROAD.laneH;
  }

  // 由指针纵坐标反推车道索引（爆炸中心车道仍按车道归属计算）
  function laneFromY(y) {
    const idx = Math.floor((y - CFG.ROAD.top) / CFG.ROAD.laneH);
    return Math.max(0, Math.min(CFG.LANES - 1, idx));
  }

  // 道路底部纵坐标
  const ROAD_BOTTOM = CFG.ROAD.top + CFG.ROAD.laneH * CFG.LANES;

  // 路障可在整个游戏画面内自由移动（含绿化带与楼前），仅保留自身半体积的画面边距
  function clampBarrier(x, y) {
    const b = CFG.BARRIER;
    const cx = Math.max(b.w / 2, Math.min(CFG.WORLD_W - b.w / 2, x));
    const cy = Math.max(b.h / 2, Math.min(CFG.WORLD_H - b.h / 2, y));
    return { x: cx, y: cy };
  }

  // 三种车辆：轿车一撞即毁；快车速度快；重型车要撞 3 下
  const VEHICLES = {
    car: {
      id: 'car', name: '轿车', hp: 1, speedMul: 1,
      w: 72, h: 46, reward: 10,
      color: '#3b82f6', dark: '#1e40af', glass: '#bfdbfe'
    },
    sport: {
      id: 'sport', name: '快车', hp: 1, speedMul: 1.45,
      w: 64, h: 40, reward: 15,
      color: '#f97316', dark: '#c2410c', glass: '#fed7aa'
    },
    truck: {
      id: 'truck', name: '重型车', hp: 3, speedMul: 0.7,
      w: 88, h: 58, reward: 30,
      color: '#65a30d', dark: '#3f6212', glass: '#d9f99d'
    }
  };

  // 6 关：车辆总数与车速逐关递增，密度保持休闲；L2 出快车，L3 出重型车
  const LEVELS = [
    { id: 1, total: 12, mix: { car: 12, sport: 0, truck: 0 }, speed: [90, 120], gap: [1.6, 2.4] },
    { id: 2, total: 14, mix: { car: 12, sport: 2, truck: 0 }, speed: [110, 145], gap: [1.4, 2.2] },
    { id: 3, total: 16, mix: { car: 12, sport: 2, truck: 2 }, speed: [130, 170], gap: [1.2, 2.0] },
    { id: 4, total: 18, mix: { car: 12, sport: 4, truck: 2 }, speed: [150, 195], gap: [1.0, 1.8] },
    { id: 5, total: 20, mix: { car: 12, sport: 5, truck: 3 }, speed: [170, 220], gap: [0.9, 1.6] },
    { id: 6, total: 24, mix: { car: 14, sport: 6, truck: 4 }, speed: [190, 245], gap: [0.8, 1.5] }
  ];

  function levelBrief(lv) {
    const parts = [`轿车 ×${lv.mix.car}`];
    if (lv.mix.sport) parts.push(`快车 ×${lv.mix.sport}`);
    if (lv.mix.truck) parts.push(`重型车 ×${lv.mix.truck}`);
    return parts.join('　');
  }

  // 爆炸覆盖的车道索引：以当前道为中心相邻三条，边缘车道取靠内的三条
  function blastLanes(lane) {
    let lo = lane - 1, hi = lane + 1;
    if (lo < 0) { lo = 0; hi = CFG.BARRIER.blastLanes - 1; }
    if (hi > CFG.LANES - 1) { hi = CFG.LANES - 1; lo = hi - (CFG.BARRIER.blastLanes - 1); }
    const out = [];
    for (let i = lo; i <= hi; i++) out.push(i);
    return out;
  }

  const api = {
    CFG, VEHICLES, LEVELS,
    laneCenterY, laneFromY, blastLanes, levelBrief,
    ROAD_BOTTOM, clampBarrier
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LZData = api;
})(typeof window !== 'undefined' ? window : globalThis);
