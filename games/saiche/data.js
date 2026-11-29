/* 赛车风云：数据与配置层（无 DOM 依赖，Node / 浏览器通用） */
(function (root) {
  'use strict';

  const CFG = {
    LANES: 5,
    LANE_WIDTH: 96,
    ROAD_WIDTH: 480,            // LANES * LANE_WIDTH
    CAR_W: 54,
    CAR_H: 92,
    TRACK_LENGTH: 9000,         // 单关赛程（逻辑单位）
    SELECT_TIME: 20,            // 选车倒计时（秒）
    COUNTDOWN_TIME: 3.2,        // 3-2-1-GO 发车倒计时
    BASE_SPEED: 300,            // 基准极速（逻辑单位/秒）
    AI_SPREAD: 0.03,            // AI 车辆个体速度波动 ±3%
    FOLLOW_GAP: 14,             // 同车道跟车间距
    LANE_CHANGE_V: 300,         // 基础变道横移速度
    // 氮气
    BOOST_DURATION: 5,
    BOOST_COOLDOWN: 15,
    BOOST_MUL: 1.45,
    // 路面道具
    PICKUP_DURATION: 10,        // 加/减速效果持续秒数
    FAST_MUL: 1.3,
    SLOW_MUL: 0.65,
    PICKUP_FIRST_Y: 1100,       // 第一组道具出现位置
    PICKUP_SLOW_RATIO: 0.45,    // 道具中减速带占比
  };

  // 车道中心横坐标，道路中心为 0
  function laneCenter(lane) {
    return (lane - (CFG.LANES - 1) / 2) * CFG.LANE_WIDTH;
  }

  // 10 辆可选车辆：极速 / 加速 / 操控各有小幅长短，整体差距不超过 ±3%
  const CARS = [
    { no: 1, name: '赤焰', color: '#ef4444', accent: '#fecaca', top: 1.000, accel: 1.00, handling: 1.00 },
    { no: 2, name: '碧蓝', color: '#3b82f6', accent: '#bfdbfe', top: 1.012, accel: 0.985, handling: 0.99 },
    { no: 3, name: '金辉', color: '#f59e0b', accent: '#fde68a', top: 0.992, accel: 1.025, handling: 0.98 },
    { no: 4, name: '翠风', color: '#22c55e', accent: '#bbf7d0', top: 1.006, accel: 0.994, handling: 1.02 },
    { no: 5, name: '紫影', color: '#8b5cf6', accent: '#ddd6fe', top: 1.024, accel: 0.972, handling: 0.97 },
    { no: 6, name: '银弧', color: '#94a3b8', accent: '#e2e8f0', top: 0.985, accel: 1.008, handling: 1.03 },
    { no: 7, name: '橙光', color: '#f97316', accent: '#fed7aa', top: 1.018, accel: 1.00, handling: 0.985 },
    { no: 8, name: '青雷', color: '#06b6d4', accent: '#a5f3fc', top: 1.000, accel: 1.018, handling: 1.01 },
    { no: 9, name: '粉霞', color: '#ec4899', accent: '#fbcfe8', top: 0.994, accel: 1.005, handling: 1.025 },
    { no: 10, name: '墨玉', color: '#334155', accent: '#cbd5e1', top: 1.030, accel: 0.965, handling: 0.96 }
  ];

  // 10 关配置：全场逐关提速，AI 更强更聪明，第 4 关起出现路面道具
  const LEVELS = [
    { id: 1, speedMul: 1.000, aiMul: 0.972, aiSmart: 0.25, pickups: false },
    { id: 2, speedMul: 1.022, aiMul: 0.980, aiSmart: 0.30, pickups: false },
    { id: 3, speedMul: 1.045, aiMul: 0.988, aiSmart: 0.36, pickups: false },
    { id: 4, speedMul: 1.068, aiMul: 0.996, aiSmart: 0.42, pickups: true, gap: 950 },
    { id: 5, speedMul: 1.092, aiMul: 1.004, aiSmart: 0.48, pickups: true, gap: 900 },
    { id: 6, speedMul: 1.116, aiMul: 1.012, aiSmart: 0.55, pickups: true, gap: 850 },
    { id: 7, speedMul: 1.140, aiMul: 1.020, aiSmart: 0.62, pickups: true, gap: 800 },
    { id: 8, speedMul: 1.165, aiMul: 1.027, aiSmart: 0.69, pickups: true, gap: 780 },
    { id: 9, speedMul: 1.190, aiMul: 1.033, aiSmart: 0.76, pickups: true, gap: 740 },
    { id: 10, speedMul: 1.215, aiMul: 1.040, aiSmart: 0.84, pickups: true, gap: 700 }
  ];

  // 通关奖励（通过第 k 关后，第 k+1 关生效），全部为提速/防护类被动强化，无攻击技能
  const UPGRADES = [
    null,
    { title: '氮气强化Ⅰ', desc: '氮气加速功率提升至 1.52 倍' },
    { title: '冷却优化Ⅰ', desc: '氮气冷却时间缩短为 13 秒' },
    { title: '氮气续航Ⅰ', desc: '氮气持续时间延长为 6 秒' },
    { title: '防滑轮胎', desc: '减速带造成的减速效果减半' },
    { title: '冷却优化Ⅱ', desc: '氮气冷却时间缩短为 11 秒' },
    { title: '起步冲刺', desc: '发车瞬间获得 2 秒加速' },
    { title: '氮气续航Ⅱ', desc: '氮气持续时间延长为 7 秒' },
    { title: '减速护盾', desc: '每局首次压上减速带自动抵消' },
    { title: '氮气强化Ⅱ', desc: '氮气加速功率提升至 1.60 倍' }
  ];

  // 根据当前关卡号计算玩家车辆的氮气/防护参数
  function upgradeParams(level) {
    const p = {
      boostMul: CFG.BOOST_MUL,
      boostDuration: CFG.BOOST_DURATION,
      boostCooldown: CFG.BOOST_COOLDOWN,
      slowMul: CFG.SLOW_MUL,
      startDash: false,
      slowShield: 0
    };
    if (level >= 2) p.boostMul = 1.52;
    if (level >= 3) p.boostCooldown = 13;
    if (level >= 4) p.boostDuration = 6;
    if (level >= 5) p.slowMul = 0.82;
    if (level >= 6) p.boostCooldown = 11;
    if (level >= 7) p.startDash = true;
    if (level >= 8) p.boostDuration = 7;
    if (level >= 9) p.slowShield = 1;
    if (level >= 10) p.boostMul = 1.60;
    return p;
  }

  const api = { CFG, laneCenter, CARS, LEVELS, UPGRADES, upgradeParams };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SCData = api;
})(typeof window !== 'undefined' ? window : globalThis);
