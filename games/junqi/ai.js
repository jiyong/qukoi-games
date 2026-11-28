// 军棋翻棋 - AI 模块
// 三档难度：easy / normal / hard
'use strict';

const DIFFICULTY = {
  EASY: 'easy',
  NORMAL: 'normal',
  HARD: 'hard',
};

// 棋子价值评估（用于AI决策）
const PIECE_VALUE = {
  FLAG: 100,
  COMMANDER: 90,
  CORPS: 80,
  DIVISION: 70,
  BRIGADE: 60,
  REGIMENT: 50,
  BATTALION: 40,
  COMPANY: 30,
  PLATOON: 20,
  ENGINEER: 25, // 工兵能挖雷，价值略高于排长
  BOMB: 85,     // 炸弹同归于尽，价值高
  MINE: 15,     // 地雷不能动但防御强
};

function createAI(difficulty = DIFFICULTY.NORMAL, { rng = Math.random } = {}) {
  // 选择最佳行动
  function chooseAction(game) {
    const actions = game.getActions();
    if (actions.length === 0) return null;
    if (actions.length === 1 && actions[0].type === 'pass') return actions[0];

    switch (difficulty) {
      case DIFFICULTY.EASY:
        return chooseEasy(actions, game);
      case DIFFICULTY.NORMAL:
        return chooseNormal(actions, game);
      case DIFFICULTY.HARD:
        return chooseHard(actions, game);
      default:
        return chooseNormal(actions, game);
    }
  }

  // === 简单难度：随机选择，偶尔犯错 ===
  function chooseEasy(actions, game) {
    // 30%概率随机翻棋（如果有的话）
    const flipActions = actions.filter(a => a.type === 'flip');
    if (flipActions.length > 0 && rng() < 0.3) {
      return flipActions[Math.floor(rng() * flipActions.length)];
    }
    // 否则随机选一个动作
    return actions[Math.floor(rng() * actions.length)];
  }

  // === 一般难度：基础评估，优先攻击弱子、保护强子 ===
  function chooseNormal(actions, game) {
    const scored = actions.map(action => ({
      action,
      score: evaluateAction(action, game),
    }));
    
    // 按分数排序，取前几个中随机选一个（增加变化）
    scored.sort((a, b) => b.score - a.score);
    const topN = Math.min(3, scored.length);
    const idx = Math.floor(rng() * topN);
    return scored[idx].action;
  }

  // === 困难难度：深度评估 + 记忆推断 ===
  function chooseHard(actions, game) {
    const state = game.getState();
    const board = state.board;
    const myColor = state.turn;
    
    const scored = actions.map(action => ({
      action,
      score: evaluateActionAdvanced(action, game, board, myColor),
    }));
    
    scored.sort((a, b) => b.score - a.score);
    
    // 困难模式更确定地选最优
    const topN = Math.min(2, scored.length);
    const idx = Math.floor(rng() * topN);
    return scored[idx].action;
  }

  // 基础动作评估
  function evaluateAction(action, game) {
    const state = game.getState();
    const board = state.board;
    const myColor = state.turn;
    
    switch (action.type) {
      case 'flip':
        return evaluateFlip(action, board, myColor);
      case 'move':
        return evaluateMove(action, board, myColor);
      case 'attack':
        return evaluateAttack(action, board, myColor);
      case 'pass':
        return -100;
      default:
        return 0;
    }
  }

  // 高级动作评估（考虑更多因素）
  function evaluateActionAdvanced(action, game, board, myColor) {
    let score = evaluateAction(action, game);
    
    // 额外考虑：位置安全性、周围威胁
    if (action.type === 'move') {
      score += evaluatePositionSafety(action.to, board, myColor) * 0.3;
    }
    
    // 考虑翻棋的风险收益
    if (action.type === 'flip') {
      // 统计未翻棋子中己方比例
      const faceDown = board.filter(c => c && !c.faceUp).length;
      const myRemaining = countMyPieces(board, myColor, false);
      const enemyRemaining = countMyPieces(board, myColor === 'red' ? 'blue' : 'red', false);
      // 如果己方未翻棋子多，翻棋更有利
      if (myRemaining > enemyRemaining) score += 5;
    }
    
    return score;
  }

  function evaluateFlip(action, board, myColor) {
    // 翻棋基础分：探索未知有价值
    let score = 10;
    
    // 周围有己方棋子时翻棋更安全
    const nbrs = getNeighbors(action.idx);
    const friendlyNearby = nbrs.filter(i => {
      const c = board[i];
      return c && c.faceUp && c.owner === myColor;
    }).length;
    score += friendlyNearby * 3;
    
    return score;
  }

  function evaluateMove(action, board, myColor) {
    const piece = board[action.from]?.piece;
    if (!piece) return 0;
    
    let score = 0;
    const myValue = PIECE_VALUE[piece.type] || 0;
    
    // 移动到更安全的位置
    const fromSafety = evaluatePositionSafety(action.from, board, myColor);
    const toSafety = evaluatePositionSafety(action.to, board, myColor);
    score += (toSafety - fromSafety) * 2;
    
    // 大子倾向于靠近敌方弱子
    // 小子倾向于远离敌方大子
    
    return score;
  }

  function evaluateAttack(action, board, myColor) {
    const attacker = board[action.from]?.piece;
    const target = board[action.to]?.piece;
    if (!attacker || !target) return 0;
    
    const myValue = PIECE_VALUE[attacker.type] || 0;
    const enemyValue = PIECE_VALUE[target.type] || 0;
    
    // 攻击军旗是最高优先级
    if (target.type === 'FLAG') return 1000;
    
    // 攻击地雷：只有工兵值得
    if (target.type === 'MINE') {
      return attacker.type === 'ENGINEER' ? 200 : -500;
    }
    
    // 炸弹攻击高价值目标划算
    if (attacker.type === 'BOMB') {
      return enemyValue >= 70 ? 300 : enemyValue >= 40 ? 100 : -50;
    }
    
    // 被攻击目标是炸弹 → 危险！
    if (target.type === 'BOMB') return -400;
    
    // 正常比较：我方rank > 敌方rank才攻击
    if (attacker.rank > target.rank) {
      return 100 + enemyValue - myValue * 0.3; // 吃掉对方有价值，损失风险小
    } else if (attacker.rank === target.rank) {
      // 同归于尽：如果我方价值低则划算
      return myValue < enemyValue ? 50 : myValue === enemyValue ? 0 : -30;
    } else {
      // 我方rank低 → 送死
      return -200 - myValue;
    }
  }

  function evaluatePositionSafety(idx, board, myColor) {
    const nbrs = getNeighbors(idx);
    let safety = 0;
    for (const n of nbrs) {
      const cell = board[n];
      if (!cell) continue;
      if (!cell.faceUp) {
        safety -= 2; // 未知威胁
        continue;
      }
      if (cell.owner === myColor) {
        safety += 3; // 友军保护
      } else {
        // 敌军威胁（简化：假设对方能吃我）
        safety -= 5;
      }
    }
    return safety;
  }

  function countMyPieces(board, color, faceUpOnly) {
    return board.filter(c => c && c.owner === color && (!faceUpOnly || c.faceUp)).length;
  }

  // 使用棋盘图的邻接表获取邻居（兼容浏览器和Node.js）
  function getNeighbors(idx) {
    // 在浏览器中 BOARD_GRAPH 是全局变量，在Node.js中通过require获取
    let graph;
    if (typeof BOARD_GRAPH !== 'undefined') {
      graph = BOARD_GRAPH;
    } else {
      try { graph = require('./game.js').BOARD_GRAPH; } catch(e) { return []; }
    }
    if (!graph || !graph.adjacency[idx]) return [];
    return graph.adjacency[idx].map(e => e.to);
  }

  return {
    chooseAction,
    DIFFICULTY,
  };
}

if (typeof module !== 'undefined') {
  module.exports = { createAI, DIFFICULTY, PIECE_VALUE };
}
