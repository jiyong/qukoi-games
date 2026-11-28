(function (root) {
  'use strict';

  // Animals the player can control (randomly assigned each level)
  const ANIMALS = [
    { id: 'rabbit', name: '小兔', emoji: '🐰', speed: 3.5, color: '#f5e6d3' },
    { id: 'sheep', name: '小羊', emoji: '🐑', speed: 2.8, color: '#fff8f0' },
    { id: 'cow', name: '小牛', emoji: '🐮', speed: 2.2, color: '#f0e0d0' },
    { id: 'horse', name: '小马', emoji: '🐴', speed: 3.8, color: '#d4a574' },
    { id: 'goat', name: '山羊', emoji: '🐐', speed: 3.0, color: '#e8ddd0' },
    { id: 'deer', name: '小鹿', emoji: '🦌', speed: 4.0, color: '#c9a87c' },
  ];

  // Crops (enemies) - each level adds one more type
  const CROPS = {
    carrot:   { name: '胡萝卜', hp: 1, score: 10, damage: 1, attackRange: 1.2, color: '#ff8c42', leafColor: '#4caf50', size: 0.6 },
    cabbage:  { name: '白菜',   hp: 2, score: 15, damage: 1, attackRange: 1.0, color: '#a8d5a2', leafColor: '#2e7d32', size: 0.7 },
    tomato:   { name: '番茄',   hp: 2, score: 20, damage: 2, attackRange: 1.3, color: '#e63946', leafColor: '#388e3c', size: 0.65 },
    corn:     { name: '玉米',   hp: 3, score: 25, damage: 2, attackRange: 1.1, color: '#ffd23f', leafColor: '#558b2f', size: 0.8 },
    pumpkin:  { name: '南瓜',   hp: 4, score: 30, damage: 3, attackRange: 1.0, color: '#ff9800', leafColor: '#33691e', size: 0.9 },
    eggplant: { name: '茄子',   hp: 3, score: 25, damage: 2, attackRange: 1.4, color: '#7b1fa2', leafColor: '#4caf50', size: 0.75 },
    pepper:   { name: '辣椒',   hp: 3, score: 30, damage: 3, attackRange: 1.5, color: '#d32f2f', leafColor: '#2e7d32', size: 0.7 },
    king:     { name: '蔬菜王', hp: 50, score: 500, damage: 5, attackRange: 2.0, color: '#1b5e20', leafColor: '#ffd700', size: 1.8, boss: true },
  };

  // Skills unlocked per level (level index -> skill)
  const SKILLS = {
    shield:  { name: '护盾',   key: '空格', cooldown: 0, duration: 0, hold: true, desc: '长按空格开启护盾，抵挡伤害' },
    dash:    { name: '冲刺',   key: 'K', cooldown: 5,  duration: 0.3, desc: '快速冲刺一段距离' },
    stomp:   { name: '踩踏',   key: 'J', cooldown: 4,  radius: 2.0, damage: 2, desc: '范围踩踏伤害' },
    heal:    { name: '吃草',   key: 'L', cooldown: 10, amount: 3, desc: '恢复3点生命' },
    roar:    { name: '吼叫',   key: 'U', cooldown: 7,  radius: 3.0, stunTime: 2, desc: '震慑周围农作物' },
    spin:    { name: '旋转',   key: 'O', cooldown: 6,  radius: 1.8, damage: 3, desc: '旋转攻击周围' },
    throw:   { name: '投石',   key: 'T', cooldown: 3,  range: 5, damage: 5, desc: '远程投掷攻击' },
    ultimate:{ name: '终极技', key: 'R', cooldown: 15, range: 6, damage: 15, radius: 3, desc: '超强远程攻击' },
  };

  // Skill unlock order per level
  const LEVEL_SKILLS = ['shield', 'dash', 'stomp', 'heal', 'roar', 'spin', 'throw', 'ultimate'];

  // Crop unlock order per level
  const LEVEL_CROPS = ['carrot', 'cabbage', 'tomato', 'corn', 'pumpkin', 'eggplant', 'pepper', 'king'];

  // Obstacle types
  const OBSTACLES = {
    fence:  { name: '篱笆', w: 1, h: 1, color: '#8d6e63' },
    rock:   { name: '石头', w: 1, h: 1, color: '#9e9e9e' },
    bush:   { name: '灌木', w: 1, h: 1, color: '#4caf50' },
    log:    { name: '木头', w: 2, h: 1, color: '#795548' },
    hay:    { name: '草垛', w: 2, h: 2, color: '#ffc107' },
  };

  function makeLevel(id, name, cropTypes, obstacleCount, animalPool) {
    return {
      id, name,
      crops: cropTypes,
      obstacleCount,
      animals: animalPool || ANIMALS.map(a => a.id),
      playerHp: 5 + id, // HP increases with level
      skill: LEVEL_SKILLS[id - 1] || null,
    };
  }

  const LEVELS = [
    makeLevel(1, '菜园初探', ['carrot'], 6),
    makeLevel(2, '白菜田', ['carrot', 'cabbage'], 8),
    makeLevel(3, '番茄园', ['carrot', 'cabbage', 'tomato'], 10),
    makeLevel(4, '玉米地', ['carrot', 'cabbage', 'tomato', 'corn'], 12),
    makeLevel(5, '南瓜田', ['carrot', 'cabbage', 'tomato', 'corn', 'pumpkin'], 14),
    makeLevel(6, '茄子林', ['carrot', 'cabbage', 'tomato', 'corn', 'pumpkin', 'eggplant'], 16),
    makeLevel(7, '辣椒阵', ['carrot', 'cabbage', 'tomato', 'corn', 'pumpkin', 'eggplant', 'pepper'], 18),
    makeLevel(8, '蔬菜王之战', ['carrot', 'cabbage', 'tomato', 'corn', 'pumpkin', 'eggplant', 'pepper', 'king'], 12),
  ];

  const FIELD_W = 16;
  const FIELD_H = 10;
  const CELL = 48;

  const api = { ANIMALS, CROPS, SKILLS, LEVEL_SKILLS, LEVEL_CROPS, OBSTACLES, LEVELS, FIELD_W, FIELD_H, CELL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NTData = api;
})(typeof window !== 'undefined' ? window : globalThis);
