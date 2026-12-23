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
  const LEVELS = __LEVELS_PLACEHOLDER__;

  const api = { DIR, DIR_DX, DIR_DY, OPPOSITE, CELL_TYPES, getPorts, LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LPData = api;
})(typeof window !== 'undefined' ? window : globalThis);
