// 军棋翻棋 - 标准陆军棋棋盘逻辑层
// 棋盘：每方6行×5列=30个位置，双方共60个位置
// 铁路线(粗线)、公路线(细线+斜线)、行营(安全区)、大本营(军旗位)
'use strict';

// === 棋子定义 ===
const PIECES = {
  FLAG:      { rank: 0,  name: '军旗', count: 1 },
  COMMANDER: { rank: 9,  name: '司令', count: 1 },
  CORPS:     { rank: 8,  name: '军长', count: 1 },
  DIVISION:  { rank: 7,  name: '师长', count: 2 },
  BRIGADE:   { rank: 6,  name: '旅长', count: 2 },
  REGIMENT:  { rank: 5,  name: '团长', count: 2 },
  BATTALION: { rank: 4,  name: '营长', count: 2 },
  COMPANY:   { rank: 3,  name: '连长', count: 3 },
  PLATOON:   { rank: 2,  name: '排长', count: 3 },
  ENGINEER:  { rank: 1,  name: '工兵', count: 3 },
  BOMB:      { rank: -1, name: '炸弹', count: 2 },
  MINE:      { rank: -2, name: '地雷', count: 3 },
};

function armyPieces() {
  const list = [];
  for (const [key, def] of Object.entries(PIECES)) {
    for (let i = 0; i < def.count; i++) {
      list.push({ type: key, rank: def.rank, name: def.name });
    }
  }
  return list; // 25 pieces per side
}

const RED = 'red';
const BLUE = 'blue';

// === 标准陆军棋棋盘拓扑 ===
// 坐标系：row 0-12, col 0-4
// row 0-5: 蓝方（上），row 6: 前线分隔，row 7-12: 红方（下）
// 节点类型：station(兵站), camp(行营), base(大本营)
//
// 蓝方布局 (row 0-5, 从上到下):
//   row 0: 兵 大 兵 大 兵    (大本营在col1,col3)
//   row 1: 兵 兵 兵 兵 兵
//   row 2: 兵 营 兵 营 兵    (行营在col1,col3)
//   row 3: 兵 兵 营 兵 兵    (行营在col2)
//   row 4: 兵 营 兵 营 兵    (行营在col1,col3)
//   row 5: 兵 兵 兵 兵 兵    (前线)
//
// 红方布局 (row 7-12, 从上到下，镜像):
//   row 7:  兵 兵 兵 兵 兵   (前线)
//   row 8:  兵 营 兵 营 兵
//   row 9:  兵 兵 营 兵 兵
//   row 10: 兵 营 兵 营 兵
//   row 11: 兵 兵 兵 兵 兵
//   row 12: 兵 大 兵 大 兵

const ROWS = 13; // 0-12
const COLS = 5;  // 0-4

function nodeKey(r, c) { return r * COLS + c; }

function buildBoardGraph() {
  const nodes = [];
  
  function addNode(r, c, type, owner) {
    const idx = nodeKey(r, c);
    while (nodes.length <= idx) nodes.push(null);
    nodes[idx] = { idx, row: r, col: c, type, owner };
  }
  
  // 蓝方 (row 0-5)
  // row 0
  addNode(0, 0, 'station', BLUE);
  addNode(0, 1, 'base', BLUE);
  addNode(0, 2, 'station', BLUE);
  addNode(0, 3, 'base', BLUE);
  addNode(0, 4, 'station', BLUE);
  // row 1
  for (let c = 0; c < 5; c++) addNode(1, c, 'station', BLUE);
  // row 2
  addNode(2, 0, 'station', BLUE);
  addNode(2, 1, 'camp', BLUE);
  addNode(2, 2, 'station', BLUE);
  addNode(2, 3, 'camp', BLUE);
  addNode(2, 4, 'station', BLUE);
  // row 3
  addNode(3, 0, 'station', BLUE);
  addNode(3, 1, 'station', BLUE);
  addNode(3, 2, 'camp', BLUE);
  addNode(3, 3, 'station', BLUE);
  addNode(3, 4, 'station', BLUE);
  // row 4
  addNode(4, 0, 'station', BLUE);
  addNode(4, 1, 'camp', BLUE);
  addNode(4, 2, 'station', BLUE);
  addNode(4, 3, 'camp', BLUE);
  addNode(4, 4, 'station', BLUE);
  // row 5 (前线)
  for (let c = 0; c < 5; c++) addNode(5, c, 'station', BLUE);
  
  // row 6: 前线分隔带 - 不放棋子，但作为铁路连接点
  // 实际上前线没有棋子位置，只是视觉分隔
  // 但我们不需要row 6的节点，铁路直接连接row5和row7
  
  // 红方 (row 7-12)
  // row 7 (前线)
  for (let c = 0; c < 5; c++) addNode(7, c, 'station', RED);
  // row 8
  addNode(8, 0, 'station', RED);
  addNode(8, 1, 'camp', RED);
  addNode(8, 2, 'station', RED);
  addNode(8, 3, 'camp', RED);
  addNode(8, 4, 'station', RED);
  // row 9
  addNode(9, 0, 'station', RED);
  addNode(9, 1, 'station', RED);
  addNode(9, 2, 'camp', RED);
  addNode(9, 3, 'station', RED);
  addNode(9, 4, 'station', RED);
  // row 10
  addNode(10, 0, 'station', RED);
  addNode(10, 1, 'camp', RED);
  addNode(10, 2, 'station', RED);
  addNode(10, 3, 'camp', RED);
  addNode(10, 4, 'station', RED);
  // row 11
  for (let c = 0; c < 5; c++) addNode(11, c, 'station', RED);
  // row 12
  addNode(12, 0, 'station', RED);
  addNode(12, 1, 'base', RED);
  addNode(12, 2, 'station', RED);
  addNode(12, 3, 'base', RED);
  addNode(12, 4, 'station', RED);
  
  // 过滤掉null（row 6没有节点）
  const validNodes = nodes.filter(n => n !== null);
  // 重新映射索引
  const idxMap = new Map();
  validNodes.forEach((n, newIdx) => {
    idxMap.set(n.idx, newIdx);
    n.idx = newIdx;
  });
  
  const NODE_COUNT = validNodes.length; // 60
  
  // === 构建边 ===
  const edges = [];
  const edgeSet = new Set();
  
  function addEdge(r1, c1, r2, c2, type) {
    const oldA = nodeKey(r1, c1);
    const oldB = nodeKey(r2, c2);
    if (!idxMap.has(oldA) || !idxMap.has(oldB)) return;
    const a = idxMap.get(oldA);
    const b = idxMap.get(oldB);
    const key = Math.min(a, b) + ',' + Math.max(a, b);
    if (edgeSet.has(key)) {
      // 升级已有边为rail
      const existing = edges.find(e => 
        (Math.min(e.from, e.to) + ',' + Math.max(e.from, e.to)) === key);
      if (existing && type === 'rail') existing.type = 'rail';
      return;
    }
    edgeSet.add(key);
    edges.push({ from: a, to: b, type });
  }
  
  // --- 横向公路（每行内相邻列）---
  for (const r of [0,1,2,3,4,5,7,8,9,10,11,12]) {
    for (let c = 0; c < 4; c++) {
      addEdge(r, c, r, c + 1, 'road');
    }
  }
  
  // --- 纵向公路 ---
  // col 0 和 col 4: 全程纵连（也是铁路）
  for (const r of [0,1,2,3,4]) {
    addEdge(r, 0, r + 1, 0, 'road');
    addEdge(r, 4, r + 1, 4, 'road');
  }
  // row5 → row7 (跳过row6前线)
  addEdge(5, 0, 7, 0, 'road');
  addEdge(5, 4, 7, 4, 'road');
  for (const r of [7,8,9,10,11]) {
    addEdge(r, 0, r + 1, 0, 'road');
    addEdge(r, 4, r + 1, 4, 'road');
  }
  
  // col 1, 2, 3: 区域内纵连
  // 蓝方
  for (const r of [0,1,2,3,4]) {
    addEdge(r, 1, r + 1, 1, 'road');
    addEdge(r, 2, r + 1, 2, 'road');
    addEdge(r, 3, r + 1, 3, 'road');
  }
  // row5 → row7
  addEdge(5, 1, 7, 1, 'road');
  addEdge(5, 2, 7, 2, 'road');
  addEdge(5, 3, 7, 3, 'road');
  // 红方
  for (const r of [7,8,9,10,11]) {
    addEdge(r, 1, r + 1, 1, 'road');
    addEdge(r, 2, r + 1, 2, 'road');
    addEdge(r, 3, r + 1, 3, 'road');
  }
  
  // --- 行营斜线连接 ---
  // 每个行营与四个对角方向的兵站相连
  const campPositions = [
    [2,1],[2,3],[3,2],[4,1],[4,3],  // 蓝方5个行营
    [8,1],[8,3],[9,2],[10,1],[10,3], // 红方5个行营
  ];
  for (const [cr, cc] of campPositions) {
    addEdge(cr, cc, cr - 1, cc - 1, 'road');
    addEdge(cr, cc, cr - 1, cc + 1, 'road');
    addEdge(cr, cc, cr + 1, cc - 1, 'road');
    addEdge(cr, cc, cr + 1, cc + 1, 'road');
  }
  
  // --- 铁路线 ---
  // 外圈铁路：col0, col4 全程 + row0, row12 横向 + row5, row7 横向(前线)
  // col0 纵向
  for (const r of [0,1,2,3,4]) {
    upgradeEdge(r, 0, r + 1, 0);
  }
  upgradeEdge(5, 0, 7, 0);
  for (const r of [7,8,9,10,11]) {
    upgradeEdge(r, 0, r + 1, 0);
  }
  // col4 纵向
  for (const r of [0,1,2,3,4]) {
    upgradeEdge(r, 4, r + 1, 4);
  }
  upgradeEdge(5, 4, 7, 4);
  for (const r of [7,8,9,10,11]) {
    upgradeEdge(r, 4, r + 1, 4);
  }
  // row0 横向
  for (let c = 0; c < 4; c++) upgradeEdge(0, c, 0, c + 1);
  // row12 横向
  for (let c = 0; c < 4; c++) upgradeEdge(12, c, 12, c + 1);
  // row5 横向 (前线)
  for (let c = 0; c < 4; c++) upgradeEdge(5, c, 5, c + 1);
  // row7 横向 (前线)
  for (let c = 0; c < 4; c++) upgradeEdge(7, c, 7, c + 1);
  
  function upgradeEdge(r1, c1, r2, c2) {
    const oldA = nodeKey(r1, c1);
    const oldB = nodeKey(r2, c2);
    if (!idxMap.has(oldA) || !idxMap.has(oldB)) return;
    const a = idxMap.get(oldA);
    const b = idxMap.get(oldB);
    const key = Math.min(a, b) + ',' + Math.max(a, b);
    const existing = edges.find(e => 
      (Math.min(e.from, e.to) + ',' + Math.max(e.from, e.to)) === key);
    if (existing) existing.type = 'rail';
  }
  
  // 构建邻接表
  const adjacency = Array.from({ length: NODE_COUNT }, () => []);
  for (const e of edges) {
    adjacency[e.from].push({ to: e.to, type: e.type });
    adjacency[e.to].push({ to: e.from, type: e.type });
  }
  
  return { nodes: validNodes, adjacency, edges, NODE_COUNT };
}

const BOARD_GRAPH = buildBoardGraph();
const NODE_COUNT = BOARD_GRAPH.NODE_COUNT;

// === 工厂函数 ===
function createGame({ rng = Math.random, onEvent = () => {} } = {}) {
  let board = new Array(NODE_COUNT).fill(null);
  let turn = RED;
  let status = 'setup';
  let winner = null;
  let selectedIdx = null;
  let turnCount = 0;
  let consecutivePasses = 0;

  function init() {
    const redArmy = armyPieces().map(p => ({ ...p }));
    const blueArmy = armyPieces().map(p => ({ ...p }));
    
    const allPieces = [
      ...redArmy.map(p => ({ piece: p, owner: RED })),
      ...blueArmy.map(p => ({ piece: p, owner: BLUE })),
    ];
    shuffle(allPieces, rng);
    
    // 行营不放棋子（安全区，棋子移动进去后受保护）
    // 可放棋子的位置 = 所有非行营节点
    const placeable = [];
    for (let i = 0; i < NODE_COUNT; i++) {
      if (BOARD_GRAPH.nodes[i].type !== 'camp') placeable.push(i);
    }
    // 50个位置放50子（60 - 10行营 = 50，刚好！）
    shuffle(placeable, rng);
    
    board = new Array(NODE_COUNT).fill(null);
    for (let i = 0; i < allPieces.length; i++) {
      board[placeable[i]] = {
        piece: allPieces[i].piece,
        owner: allPieces[i].owner,
        faceUp: false,
      };
    }
    
    turn = rng() < 0.5 ? RED : BLUE;
    status = 'playing';
    winner = null;
    selectedIdx = null;
    turnCount = 0;
    consecutivePasses = 0;
    
    onEvent('init', { board: getBoardState(), turn });
    return getState();
  }

  function shuffle(arr, random) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  function neighbors(idx) {
    return BOARD_GRAPH.adjacency[idx].map(e => e.to);
  }

  // 工兵铁路飞：沿铁路线可达的所有空位或敌方棋子位置
  // BFS沿rail边搜索，跳过中间有棋子的节点（不能穿越）
  function railReachable(fromIdx) {
    const result = [];
    const visited = new Set([fromIdx]);
    const queue = [fromIdx];
    
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const edge of BOARD_GRAPH.adjacency[cur]) {
        if (edge.type !== 'rail') continue;
        if (visited.has(edge.to)) continue;
        visited.add(edge.to);
        
        const cell = board[edge.to];
        if (!cell) {
          // 空位可达，继续搜索
          result.push({ idx: edge.to, type: 'move' });
          queue.push(edge.to);
        } else if (cell.faceUp && cell.owner !== turn) {
          // 敌方已翻开棋子可达（攻击目标），但不继续穿越
          const tn = BOARD_GRAPH.nodes[edge.to];
          if (tn.type !== 'camp' && tn.type !== 'base') {
            result.push({ idx: edge.to, type: 'attack' });
          }
          // 不继续搜索（不能穿越有棋子的节点）
        } else {
          // 有棋子挡住（己方或未翻开），不继续
        }
      }
    }
    return result;
  }

  function edgeType(fromIdx, toIdx) {
    const edge = BOARD_GRAPH.adjacency[fromIdx].find(e => e.to === toIdx);
    return edge ? edge.type : null;
  }

  function flip(idx) {
    if (status !== 'playing') return { ok: false, reason: 'game_ended' };
    if (idx < 0 || idx >= NODE_COUNT) return { ok: false, reason: 'invalid_index' };
    const cell = board[idx];
    if (!cell) return { ok: false, reason: 'empty_cell' };
    if (cell.faceUp) return { ok: false, reason: 'already_face_up' };
    
    cell.faceUp = true;
    turnCount++;
    consecutivePasses = 0;
    
    onEvent('flip', { idx, piece: cell.piece, owner: cell.owner });
    endTurn();
    return { ok: true, state: getState() };
  }

  function select(idx) {
    if (status !== 'playing') return { ok: false, reason: 'game_ended' };
    if (idx < 0 || idx >= NODE_COUNT) return { ok: false, reason: 'invalid_index' };
    const cell = board[idx];
    if (!cell) return { ok: false, reason: 'empty_cell' };
    if (!cell.faceUp) return { ok: false, reason: 'not_face_up' };
    if (cell.owner !== turn) return { ok: false, reason: 'not_your_piece' };
    if (cell.piece.type === 'MINE') return { ok: false, reason: 'mine_cannot_move' };
    if (cell.piece.type === 'FLAG') return { ok: false, reason: 'flag_cannot_move' };
    if (cell.piece.type === 'BOMB') return { ok: false, reason: 'bomb_cannot_move' };
    
    selectedIdx = idx;
    onEvent('select', { idx, piece: cell.piece });
    return { ok: true };
  }

  function deselect() { selectedIdx = null; return { ok: true }; }

  function move(toIdx) {
    if (selectedIdx === null) return { ok: false, reason: 'no_selection' };
    if (status !== 'playing') return { ok: false, reason: 'game_ended' };
    if (toIdx < 0 || toIdx >= NODE_COUNT) return { ok: false, reason: 'invalid_index' };
    if (board[toIdx] !== null) return { ok: false, reason: 'target_not_empty' };
    
    const piece = board[selectedIdx].piece;
    const isEngineer = piece.type === 'ENGINEER';
    
    // 工兵可以沿铁路飞到远处空位
    if (isEngineer) {
      const reachable = railReachable(selectedIdx);
      const found = reachable.find(r => r.idx === toIdx && r.type === 'move');
      if (!found && !neighbors(selectedIdx).includes(toIdx)) {
        return { ok: false, reason: 'not_reachable' };
      }
    } else {
      if (!neighbors(selectedIdx).includes(toIdx)) return { ok: false, reason: 'not_adjacent' };
    }
    
    board[toIdx] = board[selectedIdx];
    board[selectedIdx] = null;
    selectedIdx = null;
    turnCount++;
    consecutivePasses = 0;
    
    onEvent('move', { from: selectedIdx, to: toIdx });
    endTurn();
    return { ok: true, state: getState() };
  }

  function attack(toIdx) {
    if (selectedIdx === null) return { ok: false, reason: 'no_selection' };
    if (status !== 'playing') return { ok: false, reason: 'game_ended' };
    if (toIdx < 0 || toIdx >= NODE_COUNT) return { ok: false, reason: 'invalid_index' };
    
    const attacker = board[selectedIdx];
    const target = board[toIdx];
    if (!attacker || !target) return { ok: false, reason: 'invalid_cells' };
    if (target.owner === attacker.owner) return { ok: false, reason: 'friendly_fire' };
    if (!target.faceUp) return { ok: false, reason: 'target_not_face_up' };
    
    const isEngineer = attacker.piece.type === 'ENGINEER';
    if (isEngineer) {
      // 工兵可以沿铁路飞攻击
      const reachable = railReachable(selectedIdx);
      const found = reachable.find(r => r.idx === toIdx && r.type === 'attack');
      if (!found && !neighbors(selectedIdx).includes(toIdx)) {
        return { ok: false, reason: 'not_reachable' };
      }
    } else {
      if (!neighbors(selectedIdx).includes(toIdx)) return { ok: false, reason: 'not_adjacent' };
    }
    
    // 行营和大本营中的棋子不能被攻击（安全区）
    const targetNode = BOARD_GRAPH.nodes[toIdx];
    if (targetNode.type === 'camp') return { ok: false, reason: 'camp_safe_zone' };
    if (targetNode.type === 'base') return { ok: false, reason: 'base_safe_zone' };
    
    const result = resolveCombat(attacker.piece, target.piece);
    turnCount++;
    consecutivePasses = 0;
    
    if (result === 'both_die') {
      board[selectedIdx] = null;
      board[toIdx] = null;
      onEvent('combat', { type: 'both_die', attacker: attacker.piece, target: target.piece });
    } else if (result === 'attacker_wins') {
      board[toIdx] = attacker;
      board[selectedIdx] = null;
      onEvent('combat', { type: 'attacker_wins', attacker: attacker.piece, target: target.piece });
      if (target.piece.type === 'FLAG') {
        onEvent('flag_captured', { capturer: attacker.owner });
      }
    } else {
      board[selectedIdx] = null;
      onEvent('combat', { type: 'defender_wins', attacker: attacker.piece, target: target.piece });
    }
    
    selectedIdx = null;
    checkWinCondition();
    if (status === 'playing') endTurn();
    
    return { ok: true, combatResult: result, state: getState() };
  }

  function resolveCombat(a, d) {
    if (a.type === 'BOMB' || d.type === 'BOMB') return 'both_die';
    if (a.type === 'ENGINEER' && d.type === 'MINE') return 'attacker_wins';
    if (d.type === 'MINE') return 'defender_wins';
    // 只有工兵能扛军旗
    if (d.type === 'FLAG') return a.type === 'ENGINEER' ? 'attacker_wins' : 'defender_wins';
    if (a.rank > d.rank) return 'attacker_wins';
    if (a.rank < d.rank) return 'defender_wins';
    return 'both_die';
  }

  function checkWinCondition() {
    const redAlive = board.filter(c => c && c.owner === RED).length;
    const blueAlive = board.filter(c => c && c.owner === BLUE).length;
    if (redAlive === 0) { endGame(BLUE); return; }
    if (blueAlive === 0) { endGame(RED); return; }
    
    const redFlag = board.some(c => c && c.owner === RED && c.piece.type === 'FLAG');
    const blueFlag = board.some(c => c && c.owner === BLUE && c.piece.type === 'FLAG');
    if (!redFlag) { endGame(BLUE); return; }
    if (!blueFlag) { endGame(RED); return; }
    
    const redMovable = board.filter(c => c && c.owner === RED &&
      c.piece.type !== 'MINE' && c.piece.type !== 'FLAG' && c.piece.type !== 'BOMB').length;
    const blueMovable = board.filter(c => c && c.owner === BLUE &&
      c.piece.type !== 'MINE' && c.piece.type !== 'FLAG' && c.piece.type !== 'BOMB').length;
    if (redMovable === 0) { endGame(BLUE); return; }
    if (blueMovable === 0) { endGame(RED); return; }
  }

  function endGame(w) {
    status = 'ended';
    winner = w;
    onEvent('game_over', { winner: w, turnCount });
  }

  function endTurn() {
    turn = turn === RED ? BLUE : RED;
    selectedIdx = null;
    onEvent('turn_change', { turn });
  }

  function pass() {
    if (status !== 'playing') return { ok: false, reason: 'game_ended' };
    consecutivePasses++;
    turnCount++;
    onEvent('pass', { player: turn, consecutivePasses });
    if (consecutivePasses >= 6) {
      const redScore = board.filter(c => c && c.owner === RED)
        .reduce((s, c) => s + Math.max(0, c.piece.rank), 0);
      const blueScore = board.filter(c => c && c.owner === BLUE)
        .reduce((s, c) => s + Math.max(0, c.piece.rank), 0);
      endGame(redScore > blueScore ? RED : blueScore > redScore ? BLUE : null);
      return { ok: true, state: getState() };
    }
    endTurn();
    return { ok: true, state: getState() };
  }

  function getActions() {
    if (status !== 'playing') return [];
    const actions = [];
    
    for (let i = 0; i < NODE_COUNT; i++) {
      const cell = board[i];
      if (cell && !cell.faceUp) actions.push({ type: 'flip', idx: i });
    }
    
    for (let i = 0; i < NODE_COUNT; i++) {
      const cell = board[i];
      if (!cell || !cell.faceUp || cell.owner !== turn) continue;
      if (cell.piece.type === 'MINE' || cell.piece.type === 'FLAG' || cell.piece.type === 'BOMB') continue;
      
      // 普通移动/攻击（相邻）
      for (const n of neighbors(i)) {
        const target = board[n];
        if (!target) {
          actions.push({ type: 'move', from: i, to: n });
        } else if (target.faceUp && target.owner !== turn) {
          const tn = BOARD_GRAPH.nodes[n];
          if (tn.type !== 'camp' && tn.type !== 'base') {
            actions.push({ type: 'attack', from: i, to: n });
          }
        }
      }
      
      // 工兵铁路飞（额外可达位置）
      if (cell.piece.type === 'ENGINEER') {
        const reachable = railReachable(i);
        for (const r of reachable) {
          // 避免重复（已在上面添加的相邻动作）
          const alreadyAdded = actions.some(a => 
            (a.type === r.type && a.from === i && a.to === r.idx));
          if (!alreadyAdded) {
            actions.push({ type: r.type, from: i, to: r.idx });
          }
        }
      }
    }
    
    if (actions.length === 0) actions.push({ type: 'pass' });
    return actions;
  }

  function getState() {
    return { board: getBoardState(), turn, status, winner, selectedIdx, turnCount };
  }

  function getBoardState() {
    return board.map((cell, idx) => {
      if (!cell) return null;
      return { idx, piece: cell.faceUp ? cell.piece : null, owner: cell.faceUp ? cell.owner : null, faceUp: cell.faceUp };
    });
  }

  function getInternalBoard() { return board; }

  return {
    init, flip, select, deselect, move, attack, pass,
    getActions, getState, getInternalBoard,
    resolveCombat, neighbors, edgeType, railReachable,
  };
}

if (typeof module !== 'undefined') {
  module.exports = { createGame, PIECES, RED, BLUE, BOARD_GRAPH, NODE_COUNT, armyPieces };
}
