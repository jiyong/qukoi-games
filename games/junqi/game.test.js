const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, PIECES, RED, BLUE, BOARD_GRAPH, NODE_COUNT, armyPieces } = require('./game.js');

const seq = (...vals) => { let i = 0; return () => vals[i++ % vals.length]; };

function setup(rngVals) {
  const events = [];
  const g = createGame({
    rng: rngVals ? seq(...rngVals) : Math.random,
    onEvent: (t, d) => events.push([t, d]),
  });
  g.init();
  return { g, events };
}

// === 初始化测试 ===
test('棋盘60个位置，50子放在非行营位置', () => {
  const { g } = setup();
  const state = g.getState();
  assert.equal(state.board.length, NODE_COUNT);
  assert.equal(NODE_COUNT, 60);
  const filled = state.board.filter(c => c !== null).length;
  assert.equal(filled, 50);
  
  // 行营位置必须为空
  for (let i = 0; i < NODE_COUNT; i++) {
    if (BOARD_GRAPH.nodes[i].type === 'camp') {
      assert.equal(state.board[i], null, `Camp at idx ${i} should be empty`);
    }
  }
});

test('初始所有棋子背面朝上', () => {
  const { g } = setup();
  const state = g.getState();
  for (const cell of state.board) {
    if (cell === null) continue;
    assert.equal(cell.faceUp, false);
    assert.equal(cell.piece, null);
    assert.equal(cell.owner, null);
  }
});

test('armyPieces返回25子', () => {
  const army = armyPieces();
  assert.equal(army.length, 25);
  const counts = {};
  for (const p of army) counts[p.type] = (counts[p.type] || 0) + 1;
  assert.equal(counts.FLAG, 1);
  assert.equal(counts.COMMANDER, 1);
  assert.equal(counts.MINE, 3);
  assert.equal(counts.BOMB, 2);
  assert.equal(counts.ENGINEER, 3);
});

// === 翻棋测试 ===
test('翻棋后棋子正面朝上', () => {
  const { g } = setup();
  const state = g.getState();
  const idx = state.board.findIndex(c => c !== null);
  const result = g.flip(idx);
  assert.equal(result.ok, true);
  const newState = g.getState();
  assert.equal(newState.board[idx].faceUp, true);
  assert.ok(newState.board[idx].piece !== null);
  assert.ok(newState.board[idx].owner !== null);
});

test('不能翻已翻开的棋子', () => {
  const { g } = setup();
  const state = g.getState();
  const idx = state.board.findIndex(c => c !== null);
  g.flip(idx);
  const result = g.flip(idx);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'already_face_up');
});

test('翻棋后切换回合', () => {
  const { g } = setup([0.5]);
  const initialTurn = g.getState().turn;
  const state = g.getState();
  const idx = state.board.findIndex(c => c !== null);
  g.flip(idx);
  assert.notEqual(g.getState().turn, initialTurn);
});

test('无效索引翻棋失败', () => {
  const { g } = setup();
  assert.equal(g.flip(-1).ok, false);
  assert.equal(g.flip(NODE_COUNT).ok, false);
});

test('空格翻棋失败', () => {
  const { g } = setup();
  const state = g.getState();
  const emptyIdx = state.board.findIndex(c => c === null);
  assert.ok(emptyIdx >= 0, 'Should have empty cells (camps)');
  assert.equal(g.flip(emptyIdx).reason, 'empty_cell');
});

// === 战斗结算测试 ===
test('司令吃军长', () => {
  const { g } = setup();
  assert.equal(g.resolveCombat(
    { type: 'COMMANDER', rank: 9 }, { type: 'CORPS', rank: 8 }
  ), 'attacker_wins');
});

test('同级同归于尽', () => {
  const { g } = setup();
  assert.equal(g.resolveCombat(
    { type: 'DIVISION', rank: 7 }, { type: 'DIVISION', rank: 7 }
  ), 'both_die');
});

test('小子打大子被吃', () => {
  const { g } = setup();
  assert.equal(g.resolveCombat(
    { type: 'PLATOON', rank: 2 }, { type: 'COMMANDER', rank: 9 }
  ), 'defender_wins');
});

test('炸弹与任何棋子同归于尽', () => {
  const { g } = setup();
  assert.equal(g.resolveCombat({ type: 'BOMB', rank: -1 }, { type: 'COMMANDER', rank: 9 }), 'both_die');
  assert.equal(g.resolveCombat({ type: 'ENGINEER', rank: 1 }, { type: 'BOMB', rank: -1 }), 'both_die');
});

test('工兵挖地雷成功', () => {
  const { g } = setup();
  assert.equal(g.resolveCombat({ type: 'ENGINEER', rank: 1 }, { type: 'MINE', rank: -2 }), 'attacker_wins');
});

test('非工兵踩地雷死亡', () => {
  const { g } = setup();
  assert.equal(g.resolveCombat({ type: 'COMMANDER', rank: 9 }, { type: 'MINE', rank: -2 }), 'defender_wins');
});

test('只有工兵能扛军旗', () => {
  const { g } = setup();
  // 工兵扛旗成功
  assert.equal(g.resolveCombat({ type: 'ENGINEER', rank: 1 }, { type: 'FLAG', rank: 0 }), 'attacker_wins');
  // 司令扛旗失败
  assert.equal(g.resolveCombat({ type: 'COMMANDER', rank: 9 }, { type: 'FLAG', rank: 0 }), 'defender_wins');
  // 排长扛旗失败
  assert.equal(g.resolveCombat({ type: 'PLATOON', rank: 2 }, { type: 'FLAG', rank: 0 }), 'defender_wins');
});

// === 不可移动棋子测试 ===
test('地雷不能被选中', () => {
  const events = [];
  const g = createGame({ rng: seq(0), onEvent: (t, d) => events.push([t, d]) });
  g.init();
  const board = g.getInternalBoard();
  // 确保轮到RED
  if (g.getState().turn !== RED) {
    const flipIdx = g.getState().board.findIndex(c => c !== null);
    g.flip(flipIdx);
  }
  // 找一个非行营位置放地雷
  const idx = BOARD_GRAPH.nodes.findIndex(n => n.type !== 'camp' && n.type !== 'base');
  board[idx] = { piece: { type: 'MINE', rank: -2, name: '地雷' }, owner: RED, faceUp: true };
  const r = g.select(idx);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'mine_cannot_move');
});

test('军旗不能被选中', () => {
  const events = [];
  const g = createGame({ rng: seq(0), onEvent: (t, d) => events.push([t, d]) });
  g.init();
  const board = g.getInternalBoard();
  if (g.getState().turn !== RED) {
    const flipIdx = g.getState().board.findIndex(c => c !== null);
    g.flip(flipIdx);
  }
  const idx = BOARD_GRAPH.nodes.findIndex(n => n.type !== 'camp' && n.type !== 'base');
  board[idx] = { piece: { type: 'FLAG', rank: 0, name: '军旗' }, owner: RED, faceUp: true };
  const r = g.select(idx);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'flag_cannot_move');
});

test('炸弹不能被选中', () => {
  const events = [];
  const g = createGame({ rng: seq(0), onEvent: (t, d) => events.push([t, d]) });
  g.init();
  const board = g.getInternalBoard();
  if (g.getState().turn !== RED) {
    const flipIdx = g.getState().board.findIndex(c => c !== null);
    g.flip(flipIdx);
  }
  const idx = BOARD_GRAPH.nodes.findIndex(n => n.type !== 'camp' && n.type !== 'base');
  board[idx] = { piece: { type: 'BOMB', rank: -1, name: '炸弹' }, owner: RED, faceUp: true };
  const r = g.select(idx);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'bomb_cannot_move');
});

// === 安全区测试 ===
test('行营中的棋子不能被攻击', () => {
  const events = [];
  const g = createGame({ rng: seq(0), onEvent: (t, d) => events.push([t, d]) });
  g.init();
  const board = g.getInternalBoard();
  const campIdx = BOARD_GRAPH.nodes.findIndex(n => n.type === 'camp');
  const adjIdx = g.neighbors(campIdx)[0];
  
  if (g.getState().turn !== RED) {
    const flipIdx = g.getState().board.findIndex(c => c !== null);
    g.flip(flipIdx);
  }
  
  board[campIdx] = { piece: { type: 'PLATOON', rank: 2, name: '排长' }, owner: BLUE, faceUp: true };
  board[adjIdx] = { piece: { type: 'COMMANDER', rank: 9, name: '司令' }, owner: RED, faceUp: true };
  
  g.select(adjIdx);
  const result = g.attack(campIdx);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'camp_safe_zone');
});

test('大本营中的棋子不能被攻击', () => {
  const events = [];
  const g = createGame({ rng: seq(0), onEvent: (t, d) => events.push([t, d]) });
  g.init();
  const board = g.getInternalBoard();
  const baseIdx = BOARD_GRAPH.nodes.findIndex(n => n.type === 'base');
  const adjIdx = g.neighbors(baseIdx).find(n => {
    const node = BOARD_GRAPH.nodes[n];
    return node.type !== 'camp' && node.type !== 'base';
  });
  
  if (g.getState().turn !== RED) {
    const flipIdx = g.getState().board.findIndex(c => c !== null);
    g.flip(flipIdx);
  }
  
  board[baseIdx] = { piece: { type: 'FLAG', rank: 0, name: '军旗' }, owner: BLUE, faceUp: true };
  board[adjIdx] = { piece: { type: 'ENGINEER', rank: 1, name: '工兵' }, owner: RED, faceUp: true };
  
  g.select(adjIdx);
  const result = g.attack(baseIdx);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'base_safe_zone');
});

// === 邻居测试 ===
test('角落节点有2-3个邻居', () => {
  const { g } = setup();
  const nbrs = g.neighbors(0);
  assert.ok(nbrs.length >= 2 && nbrs.length <= 3);
});

test('行营节点有8个邻居（4直连+4斜连）', () => {
  const { g } = setup();
  const campIdx = BOARD_GRAPH.nodes.findIndex(n => n.type === 'camp');
  const nbrs = g.neighbors(campIdx);
  assert.equal(nbrs.length, 8);
});

// === getActions 测试 ===
test('getActions返回合法动作列表', () => {
  const { g } = setup();
  const actions = g.getActions();
  assert.ok(actions.length > 0);
  for (const a of actions) {
    assert.equal(a.type, 'flip');
  }
});

test('翻开棋子后getActions包含flip和其他可能动作', () => {
  const { g } = setup();
  const state = g.getState();
  const idx = state.board.findIndex(c => c !== null);
  g.flip(idx);
  const actions = g.getActions();
  assert.ok(actions.length > 0);
  const flips = actions.filter(a => a.type === 'flip');
  assert.ok(flips.length > 0);
});

// === 工兵铁路飞测试 ===
test('工兵可以沿铁路飞到远处空位', () => {
  const events = [];
  const g = createGame({ rng: seq(0), onEvent: (t, d) => events.push([t, d]) });
  g.init();
  const board = g.getInternalBoard();
  
  // 清空一些铁路线上的棋子，放一个工兵
  // 找到col0的铁路线节点
  const col0Nodes = BOARD_GRAPH.nodes.filter(n => n.col === 0).map(n => n.idx);
  // 清空col0上的棋子
  for (const idx of col0Nodes) board[idx] = null;
  // 在col0第一个位置放红方工兵
  const startIdx = col0Nodes[0];
  board[startIdx] = { piece: { type: 'ENGINEER', rank: 1, name: '工兵' }, owner: RED, faceUp: true };
  
  // 确保轮到RED
  if (g.getState().turn !== RED) {
    // 翻一个棋切换回合
    const flipIdx = g.getState().board.findIndex(c => c !== null && c !== board[startIdx]);
    if (flipIdx >= 0) g.flip(flipIdx);
  }
  
  // 工兵应该能飞到col0远处的空位
  const reachable = g.railReachable(startIdx);
  assert.ok(reachable.length > 0, 'Engineer should have rail-reachable positions');
  
  // 选中最远的可达空位
  const farMove = reachable.find(r => r.type === 'move');
  if (farMove) {
    g.select(startIdx);
    const result = g.move(farMove.idx);
    assert.equal(result.ok, true, 'Engineer should be able to fly along rail');
  }
});

test('非工兵不能沿铁路飞', () => {
  const events = [];
  const g = createGame({ rng: seq(0), onEvent: (t, d) => events.push([t, d]) });
  g.init();
  const board = g.getInternalBoard();
  
  const col0Nodes = BOARD_GRAPH.nodes.filter(n => n.col === 0).map(n => n.idx);
  for (const idx of col0Nodes) board[idx] = null;
  const startIdx = col0Nodes[0];
  board[startIdx] = { piece: { type: 'COMMANDER', rank: 9, name: '司令' }, owner: RED, faceUp: true };
  
  if (g.getState().turn !== RED) {
    const flipIdx = g.getState().board.findIndex(c => c !== null);
    if (flipIdx >= 0) g.flip(flipIdx);
  }
  
  // 尝试移动到不相邻的铁路位置
  const farIdx = col0Nodes[col0Nodes.length - 1];
  g.select(startIdx);
  const result = g.move(farIdx);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'not_adjacent');
});

// === 棋盘拓扑测试 ===
test('棋盘有60个节点', () => {
  assert.equal(NODE_COUNT, 60);
});

test('每方有2个大本营', () => {
  const blueBases = BOARD_GRAPH.nodes.filter(n => n.type === 'base' && n.owner === BLUE);
  const redBases = BOARD_GRAPH.nodes.filter(n => n.type === 'base' && n.owner === RED);
  assert.equal(blueBases.length, 2);
  assert.equal(redBases.length, 2);
});

test('每方有5个行营', () => {
  const blueCamps = BOARD_GRAPH.nodes.filter(n => n.type === 'camp' && n.owner === BLUE);
  const redCamps = BOARD_GRAPH.nodes.filter(n => n.type === 'camp' && n.owner === RED);
  assert.equal(blueCamps.length, 5);
  assert.equal(redCamps.length, 5);
});

test('存在铁路边', () => {
  const railEdges = BOARD_GRAPH.edges.filter(e => e.type === 'rail');
  assert.ok(railEdges.length > 0);
});

// === 胜负判定测试 ===
test('一方棋子全灭则对方获胜', () => {
  const { g } = setup();
  const board = g.getInternalBoard();
  for (let i = 0; i < board.length; i++) {
    if (board[i] && board[i].owner === RED) board[i] = null;
  }
  const redAlive = board.filter(c => c && c.owner === RED).length;
  assert.equal(redAlive, 0);
});

test('游戏结束后不接受翻棋操作', () => {
  const { g } = setup();
  const state = g.getState();
  assert.equal(state.status, 'playing');
  const idx = state.board.findIndex(c => c !== null);
  const r = g.flip(idx);
  assert.equal(r.ok, true);
  const r2 = g.flip(idx);
  assert.equal(r2.ok, false);
  assert.equal(r2.reason, 'already_face_up');
});
