/* 保护军营：数值与关卡配置 */
(function (root) {
  'use strict';

  const CONFIG = {
    CANVAS_W: 900,
    CANVAS_H: 700,
    HUD_H: 50,
    BATTLE_W: 750,
    CARD_W: 150,
    ROWS: 5,
    COLS: 5,
    CELL_W: 150,
    CELL_H: 120,
    CAMP_Y: 650,
    RULESET_VERSION: 'protect-camp-v1.1'
  };

  const UNITS = {
    mg: {
      key: 'mg', name: '机枪', cost: 50, unlockLevel: 1, type: 'fixed',
      hp: 200, dmg: 20, atkInterval: 0.5, range: 3,
      antiAir: false, antiArmor: 0, color: '#4a7c59', sound: 'mgShot',
      desc: '基础对地，无法打坦克'
    },
    trench: {
      key: 'trench', name: '战壕', cost: 100, unlockLevel: 2, type: 'block',
      hp: 800, dmg: 0, atkInterval: 0, range: 0,
      antiAir: false, antiArmor: 0, color: '#6b5b44', frontOnly: true,
      desc: '前排阻挡冲锋兵'
    },
    mine: {
      key: 'mine', name: '反坦克地雷', cost: 25, unlockLevel: 3, type: 'mine',
      hp: 99999, dmg: 300, atkInterval: 0, range: 0,
      antiAir: false, antiArmor: 999, color: '#8b0000',
      desc: '坦克压中即死，一次性'
    },
    atkGun: {
      key: 'atkGun', name: '反坦克炮', cost: 125, unlockLevel: 4, type: 'fixed',
      hp: 250, dmg: 120, atkInterval: 2, range: 5,
      antiAir: false, antiArmor: 1, color: '#556b2f', sound: 'cannonShot',
      desc: '反装甲主力，全路线攻击'
    },
    aaGun: {
      key: 'aaGun', name: '高射机枪', cost: 100, unlockLevel: 5, type: 'fixed',
      hp: 200, dmg: 25, atkInterval: 0.25, range: 99,
      antiAir: true, antiArmor: 0, color: '#4682b4', sound: 'mgShot',
      desc: '仅可攻击空中单位'
    },
    infantry: {
      key: 'infantry', name: '步兵小队(5人)', cost: 150, unlockLevel: 6, type: 'mobile',
      hp: 100, count: 5, dmg: 15, atkInterval: 1, range: 1,
      antiAir: false, antiArmor: 0.2, color: '#8b7355', sound: 'rifleShot',
      desc: '跨路线巡逻，机动支援'
    },
    tank: {
      key: 'tank', name: '我方坦克', cost: 200, unlockLevel: 7, type: 'mobile',
      hp: 600, count: 1, dmg: 80, atkInterval: 2, range: 2,
      antiAir: false, antiArmor: 1, color: '#2f4f4f', sound: 'cannonShot',
      desc: '高血量机动装甲'
    },
    laser: {
      key: 'laser', name: '激光炮', cost: 300, unlockLevel: 8, type: 'fixed',
      hp: 300, dmg: 500, atkInterval: 2, range: 5,
      antiAir: false, antiArmor: 1, color: '#dc143c', pierce: true, sound: 'laserShot',
      desc: '直线贯穿高伤害'
    }
  };

  const UNIT_ORDER = ['mg', 'trench', 'mine', 'atkGun', 'aaGun', 'infantry', 'tank', 'laser'];

  const ENEMIES = {
    infantry: {
      key: 'infantry', name: '步兵', hp: 100, speed: 30, dmg: 10, atkInterval: 1,
      reward: 10, armor: 0, air: false, color: '#704214', stopDist: 35
    },
    storm: {
      key: 'storm', name: '冲锋兵', hp: 80, speed: 85, dmg: 15, atkInterval: 1,
      reward: 15, armor: 0, air: false, color: '#a0522d', stopDist: 35, blockByTrench: true
    },
    etank: {
      key: 'etank', name: '敌方坦克', hp: 600, speed: 15, dmg: 80, atkInterval: 2,
      reward: 80, armor: 1, air: false, color: '#36454f', stopDist: 50
    },
    gunner: {
      key: 'gunner', name: '机枪手', hp: 120, speed: 30, dmg: 15, atkInterval: 1 / 3,
      reward: 25, armor: 0, air: false, color: '#8b4513', stopDist: 180, stopEarly: true
    },
    plane: {
      key: 'plane', name: '飞行器', hp: 150, speed: 40, dmg: 0, atkInterval: 0,
      reward: 30, armor: 0, air: true, color: '#696969', stopDist: 0
    },
    vehicle: {
      key: 'vehicle', name: '装甲战车', hp: 400, speed: 25, dmg: 20, atkInterval: 0.5,
      reward: 60, armor: 0.5, air: false, color: '#555555', stopDist: 50
    },
    howitzer: {
      key: 'howitzer', name: '榴弹炮', hp: 150, speed: 20, dmg: 100, atkInterval: 3,
      reward: 70, armor: 0, air: false, color: '#4a3728', stopDist: 200, stopEarly: true, globalAtk: true
    },
    elite: {
      key: 'elite', name: '全能装甲战士', hp: 1500, speed: 24, dmg: 50, atkInterval: 1,
      reward: 100, armor: 0.9, air: false, color: '#800020', stopDist: 35
    }
  };

  const LEVELS = [
    { startGold: 200, waves: [
      [['infantry', 3, 2]],
      [['infantry', 4, 1.8]],
      [['infantry', 5, 1.5]]
    ]},
    { startGold: 250, waves: [
      [['infantry', 4, 1.5]],
      [['infantry', 3, 1.5], ['storm', 2, 2]],
      [['storm', 4, 1.2]],
      [['infantry', 5, 1.2], ['storm', 3, 1.5]]
    ]},
    { startGold: 300, waves: [
      [['infantry', 4, 1.5]],
      [['etank', 1, 3], ['infantry', 3, 2]],
      [['storm', 3, 1.2], ['etank', 1, 3]],
      [['etank', 2, 4], ['infantry', 5, 1.5]]
    ]},
    { startGold: 350, waves: [
      [['infantry', 5, 1.2], ['gunner', 2, 3]],
      [['storm', 4, 1.2], ['gunner', 2, 3]],
      [['etank', 1, 3], ['gunner', 3, 2.5]],
      [['etank', 2, 4], ['gunner', 3, 2], ['infantry', 4, 1.5]],
      [['storm', 5, 1], ['gunner', 2, 3]]
    ]},
    { startGold: 400, waves: [
      [['infantry', 4, 1.5], ['plane', 2, 3]],
      [['plane', 4, 2]],
      [['storm', 3, 1.2], ['plane', 3, 2.5]],
      [['etank', 1, 3], ['plane', 3, 2.5]],
      [['plane', 5, 1.8], ['gunner', 2, 3]]
    ]},
    { startGold: 450, waves: [
      [['infantry', 5, 1.2], ['vehicle', 1, 4]],
      [['storm', 4, 1.2], ['vehicle', 1, 4]],
      [['vehicle', 2, 3.5], ['gunner', 2, 3]],
      [['etank', 1, 3], ['vehicle', 2, 3.5]],
      [['infantry', 6, 1], ['vehicle', 2, 3], ['plane', 2, 3]],
      [['storm', 5, 1], ['vehicle', 2, 3]]
    ]},
    { startGold: 500, waves: [
      [['infantry', 5, 1.2], ['howitzer', 1, 4]],
      [['howitzer', 1, 4], ['storm', 4, 1.2]],
      [['vehicle', 2, 3.5], ['howitzer', 1, 4]],
      [['etank', 2, 4], ['howitzer', 1, 4]],
      [['howitzer', 2, 4], ['plane', 3, 2.5]],
      [['vehicle', 2, 3], ['howitzer', 2, 4], ['storm', 5, 1]]
    ]},
    { startGold: 600, waves: [
      [['infantry', 6, 1], ['storm', 4, 1.2]],
      [['etank', 2, 3.5], ['gunner', 3, 2.5], ['plane', 3, 2.5]],
      [['vehicle', 3, 3], ['howitzer', 1, 4]],
      [['elite', 2, 3], ['infantry', 5, 1.5]],
      [['plane', 5, 1.8]],
      [['etank', 3, 3], ['vehicle', 3, 3], ['howitzer', 2, 4]],
      [['elite', 3, 2.5], ['storm', 6, 1]],
      [['elite', 5, 2], ['etank', 2, 4], ['howitzer', 2, 4], ['plane', 4, 2]]
    ]}
  ];

  const api = { CONFIG, UNITS, UNIT_ORDER, ENEMIES, LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BHJYData = api;
})(typeof window !== 'undefined' ? window : globalThis);
