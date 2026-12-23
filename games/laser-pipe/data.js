/* 激光接水管：组件、方向与关卡配置（关卡由 gen-levels.js 逆向生成，保证全部可解） */
(function (root) {
  'use strict';

  // 方向：0上 1右 2下 3左（顺时针）
  const DIR = {
    UP: 0, RIGHT: 1, DOWN: 2, LEFT: 3
  };
  const DIR_DX = [0, 1, 0, -1];
  const DIR_DY = [-1, 0, 1, 0];
  const OPPOSITE = [2, 3, 0, 1];

  // 组件基础接口（rotation=0时）
  const CELL_TYPES = {
    empty: { id: 'empty', name: '空地', rotatable: false, ports: [] },
    wall: { id: 'wall', name: '阻挡墙', rotatable: false, ports: [] },
    sourceR: { id: 'sourceR', name: '红色光源', rotatable: false, isSource: true, color: 'red' },
    sourceB: { id: 'sourceB', name: '蓝色光源', rotatable: false, isSource: true, color: 'blue' },
    targetR: { id: 'targetR', name: '红宝石', rotatable: false, isTarget: true, color: 'red' },
    targetB: { id: 'targetB', name: '蓝宝石', rotatable: false, isTarget: true, color: 'blue' },
    targetP: { id: 'targetP', name: '紫宝石', rotatable: false, isTarget: true, color: 'purple' },
    straight: { id: 'straight', name: '直管', rotatable: true, basePorts: [DIR.UP, DIR.DOWN] },
    elbow: { id: 'elbow', name: '直角弯管', rotatable: true, basePorts: [DIR.UP, DIR.RIGHT] },
    cross: { id: 'cross', name: '十字管', rotatable: false, basePorts: [DIR.UP, DIR.RIGHT, DIR.DOWN, DIR.LEFT] },
    tee: { id: 'tee', name: '三通管', rotatable: true, basePorts: [DIR.UP, DIR.RIGHT, DIR.LEFT] },
    prism: { id: 'prism', name: '混色棱镜', rotatable: true, basePorts: [DIR.UP, DIR.RIGHT], mix: true }
  };

  // 计算指定旋转角度下的实际接口方向
  function getPorts(type, rotation = 0) {
    const def = CELL_TYPES[type];
    if (!def.basePorts) return def.ports || [];
    const r = ((rotation % 4) + 4) % 4;
    return def.basePorts.map(d => (d + r) % 4);
  }

  // 单元：{t:类型, r:旋转0-3, d:固定朝向(光源/终点)}
  function c(t, r = 0, d = null) { return { t, r, d }; }
  const E = () => c('empty');
  const W = () => c('wall');

  // 30个确定可解的手工/逆向生成关卡（运行时不再随机）
  const LEVELS = [
    // 第1关 最短2步
    {
      size: 6, star3: 2, star2: 3,
      grid: [
      [E(), E(), E(), E(), E(), E()],
      [E(), E(), E(), E(), E(), E()],
      [E(), c('sourceR',0,1), c('elbow',2), E(), E(), E()],
      [E(), E(), c('elbow',3), c('straight',1), c('elbow',1), E()],
      [E(), E(), E(), E(), c('targetR'), E()],
      [E(), E(), E(), E(), E(), E()]
    ]
    },
    // 第2关 最短4步
    {
      size: 6, star3: 4, star2: 6,
      grid: [
      [E(), E(), E(), E(), E(), E()],
      [c('sourceR',0,2), E(), E(), E(), E(), E()],
      [c('elbow',3), c('elbow',0), E(), E(), E(), E()],
      [E(), c('elbow',3), c('elbow',2), E(), E(), E()],
      [E(), E(), c('straight',0), E(), E(), E()],
      [E(), E(), c('targetR'), E(), E(), E()]
    ]
    },
    // 第3关 最短6步
    {
      size: 6, star3: 6, star2: 9,
      grid: [
      [E(), E(), E(), E(), E(), E()],
      [E(), E(), E(), c('sourceR',0,1), c('elbow',0), E()],
      [E(), E(), E(), E(), c('straight',3), E()],
      [E(), E(), E(), c('elbow',3), c('elbow',3), E()],
      [E(), E(), c('targetR'), c('elbow',2), E(), E()],
      [E(), E(), E(), E(), E(), E()]
    ]
    },
    // 第4关 最短8步
    {
      size: 6, star3: 8, star2: 12,
      grid: [
      [E(), E(), E(), c('sourceR',0,2), E(), E()],
      [E(), E(), E(), c('elbow',2), c('elbow',1), E()],
      [E(), E(), E(), E(), c('straight',2), E()],
      [E(), E(), c('elbow',0), c('straight',0), c('elbow',1), E()],
      [E(), E(), c('straight',3), E(), E(), E()],
      [E(), E(), c('targetR'), E(), E(), E()]
    ]
    },
    // 第5关 最短8步
    {
      size: 6, star3: 8, star2: 12,
      grid: [
      [E(), c('sourceR',0,2), E(), E(), E(), E()],
      [c('elbow',3), c('elbow',2), E(), E(), E(), E()],
      [c('straight',0), E(), E(), E(), E(), E()],
      [c('elbow',2), c('straight',3), c('straight',0), c('straight',0), c('straight',0), c('targetR')],
      [E(), E(), E(), E(), E(), E()],
      [E(), E(), E(), E(), E(), E()]
    ]
    },
    // 第6关 最短9步
    {
      size: 6, star3: 9, star2: 14,
      grid: [
      [c('sourceR',0,1), c('straight',0), c('elbow',1), E(), E(), E()],
      [E(), E(), c('straight',3), E(), E(), E()],
      [E(), E(), c('elbow',3), c('straight',0), c('straight',0), c('elbow',1)],
      [E(), E(), E(), E(), E(), c('straight',3)],
      [E(), E(), E(), E(), E(), c('straight',3)],
      [E(), E(), E(), E(), E(), c('targetR')]
    ]
    },
    // 第7关 最短11步
    {
      size: 6, star3: 11, star2: 17,
      grid: [
      [E(), E(), c('sourceR',0,1), c('straight',0), c('elbow',0), E()],
      [E(), E(), E(), E(), c('straight',3), E()],
      [E(), E(), E(), c('elbow',0), c('elbow',2), E()],
      [E(), E(), c('elbow',0), c('elbow',1), E(), E()],
      [E(), E(), c('straight',3), E(), E(), E()],
      [E(), c('targetR'), c('elbow',2), E(), E(), E()]
    ]
    },
    // 第8关 最短11步
    {
      size: 6, star3: 11, star2: 17,
      grid: [
      [E(), E(), E(), c('elbow',0), c('sourceR',0,3), E()],
      [E(), E(), E(), c('elbow',2), c('elbow',0), E()],
      [E(), E(), c('elbow',2), c('straight',3), c('elbow',2), E()],
      [E(), c('elbow',0), c('elbow',2), E(), E(), E()],
      [E(), c('straight',2), E(), E(), E(), E()],
      [E(), c('targetR'), E(), E(), E(), E()]
    ]
    },
    // 第9关 最短14步
    {
      size: 6, star3: 14, star2: 21,
      grid: [
      [c('sourceR',0,1), c('straight',0), c('elbow',1), E(), E(), E()],
      [E(), c('elbow',3), c('elbow',2), E(), E(), E()],
      [E(), c('elbow',2), c('straight',1), c('elbow',1), E(), E()],
      [E(), E(), E(), c('elbow',2), c('elbow',3), E()],
      [E(), E(), E(), E(), c('straight',3), E()],
      [E(), E(), E(), E(), c('targetR'), E()]
    ]
    },
    // 第10关 最短13步
    {
      size: 6, star3: 13, star2: 20,
      grid: [
      [E(), E(), E(), E(), E(), c('targetR')],
      [E(), E(), E(), E(), E(), c('straight',2)],
      [E(), E(), E(), c('elbow',0), c('elbow',1), c('straight',3)],
      [E(), E(), c('elbow',3), c('elbow',2), c('elbow',2), c('elbow',2)],
      [E(), E(), c('straight',3), E(), E(), E()],
      [c('sourceR',0,1), c('straight',0), c('elbow',1), E(), E(), E()]
    ]
    },
    // 第11关 最短14步
    {
      size: 6, star3: 14, star2: 21,
      grid: [
      [c('sourceR',0,1), c('straight',3), c('elbow',0), E(), E(), E()],
      [E(), c('elbow',3), c('elbow',1), E(), W(), E()],
      [E(), c('straight',3), E(), E(), E(), E()],
      [E(), c('straight',2), E(), E(), E(), W()],
      [c('elbow',0), c('elbow',2), E(), E(), E(), E()],
      [c('elbow',2), c('straight',0), c('straight',0), c('straight',0), c('straight',3), c('targetR')]
    ]
    },
    // 第12关 最短16步
    {
      size: 6, star3: 16, star2: 24,
      grid: [
      [c('sourceR',0,1), c('straight',0), c('straight',0), c('elbow',0), c('elbow',0), c('elbow',1)],
      [E(), E(), E(), c('elbow',3), c('elbow',1), c('straight',2)],
      [E(), E(), E(), E(), c('elbow',0), c('elbow',1)],
      [W(), W(), E(), E(), c('straight',2), E()],
      [E(), E(), E(), E(), c('elbow',2), c('elbow',0)],
      [E(), E(), E(), E(), E(), c('targetR')]
    ]
    },
    // 第13关 最短16步
    {
      size: 6, star3: 16, star2: 24,
      grid: [
      [c('sourceR',0,1), c('elbow',0), E(), E(), E(), E()],
      [E(), c('elbow',3), c('straight',0), c('straight',0), c('straight',0), c('elbow',1)],
      [E(), E(), E(), c('elbow',3), c('straight',0), c('elbow',2)],
      [W(), E(), E(), c('elbow',2), c('elbow',1), E()],
      [E(), E(), E(), E(), c('elbow',3), c('elbow',1)],
      [E(), W(), E(), E(), E(), c('targetR')]
    ]
    },
    // 第14关 最短18步
    {
      size: 6, star3: 18, star2: 27,
      grid: [
      [c('sourceR',0,1), c('elbow',1), E(), W(), E(), W()],
      [c('elbow',0), c('elbow',2), E(), W(), E(), E()],
      [c('elbow',2), c('elbow',1), E(), E(), E(), E()],
      [E(), c('straight',3), E(), c('elbow',0), c('elbow',0), E()],
      [E(), c('elbow',1), c('straight',2), c('elbow',2), c('elbow',2), c('elbow',1)],
      [E(), E(), E(), E(), E(), c('targetR')]
    ]
    },
    // 第15关 最短19步
    {
      size: 6, star3: 19, star2: 29,
      grid: [
      [c('sourceR',0,1), c('elbow',0), E(), c('elbow',0), c('straight',0), c('elbow',1)],
      [c('elbow',0), c('elbow',2), c('elbow',3), c('elbow',1), E(), c('straight',3)],
      [c('elbow',3), c('straight',0), c('elbow',1), E(), E(), c('straight',3)],
      [E(), E(), E(), W(), E(), c('straight',3)],
      [E(), W(), W(), E(), E(), c('straight',3)],
      [E(), E(), E(), E(), E(), c('targetR')]
    ]
    },
    // 第16关 最短19步
    {
      size: 6, star3: 19, star2: 29,
      grid: [
      [c('sourceR',0,1), c('elbow',1), c('elbow',3), c('elbow',0), E(), E()],
      [E(), c('elbow',3), c('elbow',1), c('elbow',3), c('straight',0), c('elbow',1)],
      [E(), E(), E(), E(), c('elbow',0), c('elbow',2)],
      [E(), W(), W(), E(), c('straight',3), E()],
      [W(), E(), E(), c('elbow',0), c('elbow',1), E()],
      [E(), E(), E(), c('elbow',3), c('straight',0), c('targetR')]
    ]
    },
    // 第17关 最短21步
    {
      size: 6, star3: 21, star2: 32,
      grid: [
      [c('sourceR',0,1), c('elbow',1), E(), E(), W(), E()],
      [E(), c('elbow',3), c('elbow',1), E(), W(), E()],
      [c('elbow',0), c('straight',3), c('elbow',2), E(), W(), W()],
      [c('elbow',1), c('elbow',1), E(), E(), E(), E()],
      [E(), c('straight',3), c('elbow',3), c('straight',0), c('elbow',0), E()],
      [E(), c('elbow',2), c('elbow',1), E(), c('elbow',2), c('targetR')]
    ]
    },
    // 第18关 最短23步
    {
      size: 6, star3: 23, star2: 35,
      grid: [
      [c('sourceR',0,1), c('straight',2), c('elbow',0), c('elbow',3), c('elbow',0), E()],
      [E(), E(), c('straight',2), c('straight',3), c('elbow',2), c('elbow',0)],
      [E(), E(), c('elbow',2), c('elbow',1), c('elbow',0), c('elbow',1)],
      [W(), W(), E(), E(), c('elbow',2), c('elbow',1)],
      [E(), E(), E(), W(), E(), c('straight',3)],
      [E(), E(), W(), E(), E(), c('targetR')]
    ]
    },
    // 第19关 最短23步
    {
      size: 6, star3: 23, star2: 35,
      grid: [
      [c('sourceR',0,1), c('straight',0), c('straight',0), c('elbow',3), E(), W()],
      [E(), c('elbow',0), c('straight',0), c('elbow',2), E(), W()],
      [E(), c('elbow',2), c('straight',0), c('elbow',0), E(), E()],
      [W(), E(), E(), c('straight',3), c('elbow',3), c('elbow',1)],
      [E(), E(), E(), c('straight',1), c('straight',3), c('straight',3)],
      [W(), E(), E(), c('elbow',3), c('elbow',1), c('targetR')]
    ]
    },
    // 第20关 最短23步
    {
      size: 6, star3: 23, star2: 35,
      grid: [
      [c('sourceR',0,1), c('elbow',0), E(), c('elbow',0), c('elbow',1), E()],
      [E(), c('elbow',3), c('straight',0), c('elbow',1), c('straight',3), E()],
      [W(), E(), c('elbow',3), c('straight',3), c('elbow',2), E()],
      [W(), E(), c('straight',2), E(), E(), W()],
      [W(), E(), c('straight',3), c('elbow',3), c('elbow',0), E()],
      [W(), E(), c('elbow',2), c('elbow',1), c('elbow',2), c('targetR')]
    ]
    },
    // 第21关 最短19步
    {
      size: 8, star3: 19, star2: 29, dualColor: true,
      grid: [
      [c('sourceR',0,1), c('elbow',1), E(), E(), E(), E(), E(), c('sourceB',0,2)],
      [E(), c('elbow',3), c('straight',0), c('elbow',1), E(), E(), E(), c('straight',2)],
      [E(), E(), c('elbow',1), c('elbow',2), E(), E(), c('elbow',0), c('elbow',2)],
      [E(), E(), c('straight',3), E(), c('elbow',3), c('straight',3), c('elbow',1), E()],
      [E(), E(), c('straight',3), E(), c('straight',3), E(), E(), E()],
      [E(), E(), c('straight',3), E(), c('elbow',3), c('elbow',1), E(), E()],
      [E(), E(), c('straight',3), E(), E(), c('straight',3), E(), E()],
      [E(), E(), c('targetR'), E(), E(), c('targetB'), E(), E()]
    ]
    },
    // 第22关 最短21步
    {
      size: 8, star3: 21, star2: 32, dualColor: true,
      grid: [
      [c('sourceR',0,1), c('elbow',1), E(), E(), E(), E(), E(), c('sourceB',0,2)],
      [E(), c('straight',3), E(), E(), E(), E(), c('elbow',3), c('elbow',1)],
      [E(), c('straight',3), E(), E(), E(), E(), c('straight',0), E()],
      [E(), c('elbow',2), c('elbow',2), E(), c('elbow',0), c('straight',3), c('elbow',1), E()],
      [E(), c('elbow',3), c('elbow',2), E(), c('elbow',3), c('elbow',1), E(), E()],
      [E(), c('elbow',0), c('elbow',0), E(), E(), c('straight',3), E(), E()],
      [E(), E(), c('straight',2), E(), E(), c('straight',3), E(), E()],
      [E(), E(), c('targetR'), E(), E(), c('targetB'), E(), E()]
    ]
    },
    // 第23关 最短23步
    {
      size: 8, star3: 23, star2: 35, dualColor: true,
      grid: [
      [c('sourceR',0,1), c('elbow',0), E(), E(), c('elbow',0), c('straight',0), c('elbow',1), c('sourceB',0,2)],
      [E(), c('straight',3), E(), E(), c('straight',2), E(), c('elbow',1), c('elbow',2)],
      [c('elbow',0), c('elbow',2), E(), E(), c('elbow',2), c('elbow',1), E(), E()],
      [c('straight',3), E(), E(), E(), E(), c('straight',0), E(), E()],
      [c('straight',3), E(), E(), E(), E(), c('straight',2), E(), E()],
      [c('straight',3), E(), E(), E(), E(), c('straight',3), E(), E()],
      [c('elbow',3), c('straight',3), c('straight',1), c('elbow',0), E(), c('straight',2), E(), E()],
      [E(), E(), c('targetR'), c('elbow',2), E(), c('targetB'), E(), E()]
    ]
    },
    // 第24关 最短25步
    {
      size: 8, star3: 25, star2: 38, dualColor: true,
      grid: [
      [c('sourceR',0,1), c('straight',3), c('elbow',0), E(), E(), E(), E(), c('sourceB',0,2)],
      [E(), E(), c('straight',3), E(), E(), E(), E(), c('straight',2)],
      [E(), E(), c('straight',3), E(), E(), c('elbow',0), c('straight',0), c('elbow',2)],
      [E(), E(), c('elbow',3), c('elbow',1), E(), c('elbow',3), c('elbow',1), E()],
      [E(), E(), c('elbow',3), c('elbow',1), E(), E(), c('elbow',3), c('elbow',0)],
      [E(), E(), c('straight',2), E(), E(), E(), E(), c('straight',2)],
      [E(), E(), c('elbow',0), c('elbow',0), E(), c('elbow',0), c('straight',2), c('elbow',2)],
      [E(), E(), c('targetR'), c('elbow',1), E(), c('targetB'), E(), E()]
    ]
    },
    // 第25关 最短29步
    {
      size: 8, star3: 29, star2: 44, dualColor: true,
      grid: [
      [c('sourceR',0,1), c('elbow',1), E(), E(), E(), E(), E(), c('sourceB',0,2)],
      [c('elbow',0), c('elbow',1), E(), E(), E(), E(), E(), c('straight',3)],
      [c('elbow',1), c('elbow',0), E(), E(), E(), E(), E(), c('straight',1)],
      [E(), c('elbow',2), c('straight',3), c('elbow',1), E(), E(), E(), c('straight',3)],
      [E(), E(), E(), c('straight',1), c('elbow',0), c('elbow',1), E(), c('straight',3)],
      [E(), E(), E(), c('straight',3), c('straight',3), c('elbow',2), c('straight',3), c('elbow',1)],
      [E(), E(), E(), c('straight',1), c('elbow',3), c('elbow',1), E(), E()],
      [E(), E(), c('targetR'), c('elbow',2), E(), c('targetB'), E(), E()]
    ]
    },
    // 第26关 最短30步
    {
      size: 8, star3: 30, star2: 45, dualColor: true,
      grid: [
      [c('sourceR',0,1), c('straight',3), c('straight',0), c('elbow',0), E(), E(), E(), c('sourceB',0,2)],
      [E(), c('elbow',0), c('straight',0), c('elbow',2), E(), c('elbow',3), c('straight',0), c('elbow',1)],
      [E(), c('straight',3), E(), E(), E(), c('straight',3), E(), E()],
      [E(), c('straight',3), E(), E(), E(), c('straight',2), E(), E()],
      [E(), c('straight',3), E(), E(), E(), c('elbow',2), c('elbow',1), E()],
      [E(), c('straight',3), E(), E(), E(), c('elbow',0), c('elbow',2), E()],
      [E(), c('elbow',0), c('elbow',0), E(), c('elbow',2), c('elbow',1), E(), E()],
      [E(), E(), c('targetR'), E(), c('elbow',2), c('targetB'), E(), E()]
    ]
    },
    // 第27关 最短34步
    {
      size: 8, star3: 34, star2: 51, dualColor: true,
      grid: [
      [c('sourceR',0,1), c('elbow',1), E(), E(), c('elbow',0), c('straight',0), c('elbow',0), c('sourceB',0,2)],
      [E(), c('elbow',3), c('straight',3), c('elbow',0), c('straight',3), E(), c('straight',3), c('straight',3)],
      [E(), E(), c('elbow',0), c('elbow',1), c('straight',2), E(), c('elbow',2), c('elbow',1)],
      [E(), c('elbow',0), c('elbow',2), E(), c('straight',1), E(), E(), E()],
      [E(), c('elbow',2), c('straight',0), c('elbow',1), c('straight',3), E(), E(), E()],
      [E(), E(), E(), c('straight',3), c('elbow',2), c('elbow',1), E(), E()],
      [E(), E(), c('elbow',0), c('elbow',1), E(), c('straight',3), E(), E()],
      [E(), E(), c('targetR'), E(), E(), c('targetB'), E(), E()]
    ]
    },
    // 第28关 最短35步
    {
      size: 8, star3: 35, star2: 53, dualColor: true,
      grid: [
      [c('sourceR',0,1), c('elbow',0), E(), E(), E(), E(), E(), c('sourceB',0,2)],
      [E(), c('elbow',2), c('elbow',1), E(), E(), E(), c('elbow',0), c('elbow',1)],
      [E(), E(), c('straight',3), E(), c('elbow',0), c('elbow',1), c('straight',3), E()],
      [E(), E(), c('elbow',3), c('elbow',0), c('straight',3), c('elbow',2), c('elbow',1), E()],
      [E(), E(), E(), c('straight',2), c('elbow',2), c('elbow',1), E(), E()],
      [E(), E(), E(), c('straight',2), E(), c('elbow',3), c('elbow',0), E()],
      [c('elbow',0), c('straight',0), c('straight',0), c('elbow',2), E(), E(), c('straight',3), E()],
      [c('elbow',2), c('straight',0), c('targetR'), E(), E(), c('targetB'), c('elbow',2), E()]
    ]
    },
    // 第29关 最短38步
    {
      size: 8, star3: 38, star2: 57, dualColor: true,
      grid: [
      [c('sourceR',0,1), c('elbow',1), c('elbow',3), c('elbow',0), E(), E(), E(), c('sourceB',0,2)],
      [E(), c('elbow',3), c('elbow',1), c('straight',3), E(), E(), E(), c('straight',3)],
      [E(), E(), E(), c('straight',3), c('elbow',3), c('straight',0), c('straight',3), c('elbow',1)],
      [E(), E(), E(), c('straight',3), c('elbow',2), c('straight',0), c('elbow',0), E()],
      [E(), c('elbow',3), c('straight',0), c('elbow',2), E(), E(), c('elbow',3), c('elbow',0)],
      [E(), c('elbow',3), c('elbow',1), E(), E(), E(), c('elbow',3), c('elbow',1)],
      [E(), E(), c('straight',2), E(), E(), E(), c('straight',3), E()],
      [E(), E(), c('targetR'), E(), E(), c('targetB'), c('elbow',1), E()]
    ]
    },
    // 第30关 最短38步
    {
      size: 8, star3: 38, star2: 57, dualColor: true,
      grid: [
      [c('sourceR',0,1), c('elbow',0), E(), E(), E(), E(), E(), c('sourceB',0,2)],
      [c('elbow',3), c('elbow',1), E(), E(), c('elbow',3), c('straight',0), c('elbow',1), c('straight',2)],
      [c('straight',3), c('elbow',2), c('straight',0), c('elbow',1), c('elbow',3), c('elbow',0), c('elbow',3), c('elbow',3)],
      [c('elbow',3), c('elbow',1), c('elbow',3), c('elbow',1), c('elbow',2), c('elbow',1), E(), E()],
      [E(), E(), c('straight',2), E(), c('elbow',3), c('elbow',0), E(), E()],
      [E(), E(), c('straight',2), E(), E(), c('straight',3), E(), E()],
      [E(), E(), c('straight',3), E(), E(), c('straight',3), E(), E()],
      [E(), E(), c('targetR'), E(), E(), c('targetB'), E(), E()]
    ]
    }
  ];

  const api = { DIR, DIR_DX, DIR_DY, OPPOSITE, CELL_TYPES, getPorts, LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LPData = api;
})(typeof window !== 'undefined' ? window : globalThis);
