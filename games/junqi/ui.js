// 军棋翻棋 - UI 层（标准陆军棋棋盘）
'use strict';

(function() {
  const boardWrapper = document.getElementById('board-wrapper');
  const turnEl = document.getElementById('turn');
  const toastEl = document.getElementById('toast');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovBody = document.getElementById('ov-body');
  const ovBtn = document.getElementById('ov-btn');
  const diffSelect = document.getElementById('difficulty');
  const newGameBtn = document.getElementById('new-game');
  const passBtn = document.getElementById('pass-btn');

  let game = null;
  let ai = null;
  let playerColor = 'red';
  let aiThinking = false;
  let selectedIdx = null;
  let currentDifficulty = 'normal';

  const PIECE_DISPLAY = {
    FLAG: '旗', COMMANDER: '司', CORPS: '军', DIVISION: '师',
    BRIGADE: '旅', REGIMENT: '团', BATTALION: '营', COMPANY: '连',
    PLATOON: '排', ENGINEER: '工', BOMB: '炸', MINE: '雷',
  };

  // === 棋盘坐标计算 ===
  // 60个节点分布在 row 0-5 (蓝方) 和 row 7-12 (红方)
  // col 0-4, 共5列
  // 视觉布局：将row映射到y%, col映射到x%
  function nodePosition(node) {
    const colPct = 10 + node.col * 20; // 10%, 30%, 50%, 70%, 90%
    let rowPct;
    if (node.row <= 5) {
      // 蓝方 row 0-5 → y 2% - 46%
      rowPct = 2 + node.row * 8.8;
    } else {
      // 红方 row 7-12 → y 54% - 98%
      rowPct = 54 + (node.row - 7) * 8.8;
    }
    return { x: colPct, y: rowPct };
  }

  // === 创建SVG棋盘线 ===
  function createBoardSVG() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'board-svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');

    const graph = BOARD_GRAPH;

    // 画边
    for (const edge of graph.edges) {
      const fromNode = graph.nodes[edge.from];
      const toNode = graph.nodes[edge.to];
      const from = nodePosition(fromNode);
      const to = nodePosition(toNode);

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', from.x);
      line.setAttribute('y1', from.y);
      line.setAttribute('x2', to.x);
      line.setAttribute('y2', to.y);

      if (edge.type === 'rail') {
        line.setAttribute('stroke', '#c0392b');
        line.setAttribute('stroke-width', '0.8');
        line.setAttribute('stroke-dasharray', 'none');
      } else {
        line.setAttribute('stroke', '#c0392b');
        line.setAttribute('stroke-width', '0.4');
      }
      svg.appendChild(line);
    }

    // 画前线分隔标记
    const frontLineY = 50;
    const fl = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    fl.setAttribute('x1', '5'); fl.setAttribute('y1', frontLineY);
    fl.setAttribute('x2', '95'); fl.setAttribute('y2', frontLineY);
    fl.setAttribute('stroke', '#c0392b');
    fl.setAttribute('stroke-width', '0.6');
    fl.setAttribute('stroke-dasharray', '2,1');
    svg.appendChild(fl);

    // 前线文字
    const ft = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    ft.setAttribute('x', '50'); ft.setAttribute('y', frontLineY - 1);
    ft.setAttribute('text-anchor', 'middle');
    ft.setAttribute('font-size', '2.5');
    ft.setAttribute('fill', '#c0392b');
    ft.textContent = '前 线';
    svg.appendChild(ft);

    return svg;
  }

  // === 创建棋子DOM ===
  function createPieceElements() {
    const piecesLayer = document.getElementById('board-pieces');
    piecesLayer.innerHTML = '';

    const graph = BOARD_GRAPH;

    // 先放行营和大本营的视觉标记
    for (const node of graph.nodes) {
      if (node.type === 'camp') {
        const pos = nodePosition(node);
        const marker = document.createElement('div');
        marker.className = 'camp-marker';
        marker.style.left = pos.x + '%';
        marker.style.top = pos.y + '%';
        piecesLayer.appendChild(marker);
      } else if (node.type === 'base') {
        const pos = nodePosition(node);
        const marker = document.createElement('div');
        marker.className = 'base-marker';
        marker.style.left = pos.x + '%';
        marker.style.top = pos.y + '%';
        piecesLayer.appendChild(marker);
      }
    }

    // 放棋子节点
    for (let i = 0; i < graph.NODE_COUNT; i++) {
      const node = graph.nodes[i];
      const pos = nodePosition(node);
      const el = document.createElement('button');
      el.className = 'node empty';
      el.type = 'button';
      el.style.left = pos.x + '%';
      el.style.top = pos.y + '%';
      el.dataset.idx = i;
      el.setAttribute('aria-label', '空位');
      el.addEventListener('click', () => handleCellClick(i));
      piecesLayer.appendChild(el);
    }
  }

  // === 渲染棋盘状态 ===
  function renderBoard() {
    const state = game.getState();
    const piecesLayer = document.getElementById('board-pieces');
    // 棋子节点从 camp/base markers 之后开始
    const graph = BOARD_GRAPH;
    const markerCount = graph.nodes.filter(n => n.type === 'camp' || n.type === 'base').length;
    const nodeEls = piecesLayer.querySelectorAll('.node');

    for (let i = 0; i < graph.NODE_COUNT; i++) {
      const cellData = state.board[i];
      const el = nodeEls[i];
      if (!el) continue;

      el.className = 'node';
      el.innerHTML = '';

      if (!cellData) {
        el.classList.add('empty');
        el.setAttribute('aria-label', '空位');
        continue;
      }

      if (!cellData.faceUp) {
        el.classList.add('face-down');
        el.setAttribute('aria-label', '未翻开');
      } else {
        el.classList.add('face-up');
        el.classList.add('owner-' + cellData.owner);
        const span = document.createElement('span');
        span.className = 'piece-name';
        span.textContent = PIECE_DISPLAY[cellData.piece.type] || '?';
        el.appendChild(span);
        el.setAttribute('aria-label',
          (cellData.owner === 'red' ? '红' : '蓝') + '方' + cellData.piece.name);
      }

      if (i === selectedIdx) el.classList.add('selected');

      // 可移动/攻击提示
      if (selectedIdx !== null && state.turn === playerColor) {
        const nbrs = getNeighbors(selectedIdx);
        const selectedCell = state.board[selectedIdx];
        const isEngineer = selectedCell && selectedCell.piece && selectedCell.piece.type === 'ENGINEER';
        const railTargets = isEngineer ? getRailReachable(selectedIdx) : [];
        
        if (nbrs.includes(i)) {
          if (!cellData) {
            el.classList.add('valid-move');
          } else if (cellData.faceUp && cellData.owner !== playerColor) {
            el.classList.add('valid-attack');
          }
        }
        
        // 工兵铁路飞额外高亮
        if (isEngineer) {
          const railHit = railTargets.find(r => r.idx === i);
          if (railHit && !nbrs.includes(i)) {
            el.classList.add(railHit.type === 'move' ? 'valid-move' : 'valid-attack');
          }
        }
      }
      if (selectedIdx !== null && !cellData && state.turn === playerColor) {
        const nbrs = getNeighbors(selectedIdx);
        if (nbrs.includes(i)) el.classList.add('valid-move');
        // 工兵铁路飞空位
        const selectedCell2 = state.board[selectedIdx];
        if (selectedCell2 && selectedCell2.piece && selectedCell2.piece.type === 'ENGINEER') {
          const railTargets2 = getRailReachable(selectedIdx);
          if (railTargets2.some(r => r.idx === i && r.type === 'move')) {
            el.classList.add('valid-move');
          }
        }
      }
    }
  }

  function getNeighbors(idx) {
    return BOARD_GRAPH.adjacency[idx].map(e => e.to);
  }

  // 工兵铁路可达位置（用于UI高亮提示）
  function getRailReachable(fromIdx) {
    if (!game || !game.railReachable) return [];
    return game.railReachable(fromIdx);
  }

  // === 点击处理 ===
  function handleCellClick(idx) {
    if (aiThinking) return;
    if (game.getState().status !== 'playing') return;
    if (game.getState().turn !== playerColor) return;

    const state = game.getState();
    const cellData = state.board[idx];

    // 1. 翻棋
    if (cellData && !cellData.faceUp) {
      const result = game.flip(idx);
      if (result.ok) {
        animateFlip(idx);
        selectedIdx = null;
        renderBoard();
        updateTurnDisplay();
        if (game.getState().status === 'playing' && game.getState().turn !== playerColor) {
          scheduleAITurn();
        }
      }
      return;
    }

    // 2. 移动到空格
    if (selectedIdx !== null && !cellData) {
      const nbrs = getNeighbors(selectedIdx);
      const selectedCell = state.board[selectedIdx];
      const isEngineer = selectedCell && selectedCell.piece && selectedCell.piece.type === 'ENGINEER';
      const railTargets = isEngineer ? getRailReachable(selectedIdx) : [];
      const isRailMove = railTargets.some(r => r.idx === idx && r.type === 'move');
      
      if (nbrs.includes(idx) || isRailMove) {
        const result = game.move(idx);
        if (result.ok) {
          selectedIdx = null;
          renderBoard();
          updateTurnDisplay();
          if (game.getState().status === 'playing' && game.getState().turn !== playerColor) {
            scheduleAITurn();
          }
        } else {
          showToast(getErrorMessage(result.reason));
        }
      } else {
        selectedIdx = null;
        renderBoard();
      }
      return;
    }

    // 3. 攻击
    if (selectedIdx !== null && cellData && cellData.faceUp && cellData.owner !== playerColor) {
      const nbrs = getNeighbors(selectedIdx);
      const selectedCell = state.board[selectedIdx];
      const isEngineer = selectedCell && selectedCell.piece && selectedCell.piece.type === 'ENGINEER';
      const railTargets = isEngineer ? getRailReachable(selectedIdx) : [];
      const isRailAttack = railTargets.some(r => r.idx === idx && r.type === 'attack');
      
      if (nbrs.includes(idx) || isRailAttack) {
        const result = game.attack(idx);
        if (result.ok) {
          animateCombat(selectedIdx, idx, result.combatResult);
          selectedIdx = null;
          setTimeout(() => {
            renderBoard();
            updateTurnDisplay();
            if (game.getState().status === 'playing' && game.getState().turn !== playerColor) {
              scheduleAITurn();
            }
          }, 350);
        } else {
          showToast(getErrorMessage(result.reason));
        }
      }
      return;
    }

    // 4. 选中己方棋子
    if (cellData && cellData.faceUp && cellData.owner === playerColor) {
      if (cellData.piece.type === 'MINE' || cellData.piece.type === 'FLAG' || cellData.piece.type === 'BOMB') {
        showToast(cellData.piece.name + '不能移动');
        return;
      }
      selectedIdx = (selectedIdx === idx) ? null : idx;
      renderBoard();
      return;
    }

    // 5. 取消选择
    selectedIdx = null;
    renderBoard();
  }

  // === AI ===
  function scheduleAITurn() {
    aiThinking = true;
    showToast('对方思考中...');
    setTimeout(doAITurn, 500);
  }

  function doAITurn() {
    if (game.getState().status !== 'playing') { aiThinking = false; return; }

    currentDifficulty = diffSelect ? diffSelect.value : 'normal';
    ai = createAI(currentDifficulty);

    const action = ai.chooseAction(game);
    if (!action) { aiThinking = false; return; }

    switch (action.type) {
      case 'flip':
        game.flip(action.idx);
        animateFlip(action.idx);
        break;
      case 'move':
        game.select(action.from);
        game.move(action.to);
        break;
      case 'attack':
        game.select(action.from);
        const r = game.attack(action.to);
        if (r.ok) animateCombat(action.from, action.to, r.combatResult);
        break;
      case 'pass':
        game.pass();
        showToast('对方跳过回合');
        break;
    }

    aiThinking = false;
    setTimeout(() => {
      renderBoard();
      updateTurnDisplay();
      if (game.getState().status === 'playing' && game.getState().turn !== playerColor) {
        scheduleAITurn();
      }
    }, action.type === 'attack' ? 350 : 100);
  }

  // === 动画 ===
  function animateFlip(idx) {
    const el = getNodeEl(idx);
    if (el) {
      el.classList.add('flipping');
      setTimeout(() => el.classList.remove('flipping'), 400);
    }
  }

  function animateCombat(fromIdx, toIdx, result) {
    const fromEl = getNodeEl(fromIdx);
    const toEl = getNodeEl(toIdx);
    if (result === 'attacker_wins') {
      if (fromEl) fromEl.classList.add('combat-win');
      if (toEl) toEl.classList.add('combat-lose');
    } else if (result === 'defender_wins') {
      if (fromEl) fromEl.classList.add('combat-lose');
      if (toEl) toEl.classList.add('combat-win');
    } else {
      if (fromEl) fromEl.classList.add('combat-draw');
      if (toEl) toEl.classList.add('combat-draw');
    }
  }

  function getNodeEl(idx) {
    const piecesLayer = document.getElementById('board-pieces');
    const nodes = piecesLayer.querySelectorAll('.node');
    return nodes[idx] || null;
  }

  // === UI更新 ===
  function updateTurnDisplay() {
    const state = game.getState();
    if (state.status === 'ended') {
      turnEl.textContent = '游戏结束';
      turnEl.className = 'turn-indicator';
      return;
    }
    const isRed = state.turn === 'red';
    turnEl.textContent = isRed ? '红方回合' : '蓝方回合';
    turnEl.className = 'turn-indicator ' + (isRed ? 'turn-red' : 'turn-blue');
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastEl._timer);
    toastEl._timer = setTimeout(() => toastEl.classList.remove('show'), 2000);
  }

  function getErrorMessage(reason) {
    const msgs = {
      mine_cannot_move: '地雷不能移动',
      flag_cannot_move: '军旗不能移动',
      bomb_cannot_move: '炸弹不能移动',
      not_adjacent: '只能移动到相邻位置',
      not_reachable: '工兵才能沿铁路飞',
      not_your_piece: '不是你的棋子',
      target_not_face_up: '不能攻击未翻开的棋子',
      friendly_fire: '不能攻击己方棋子',
      camp_safe_zone: '行营是安全区，不能攻击',
      base_safe_zone: '大本营是安全区，不能攻击',
    };
    return msgs[reason] || '无效操作';
  }

  function showGameOver(winner) {
    let title, body;
    if (winner === playerColor) {
      title = '🎉 你赢了！';
      body = '恭喜你取得胜利！';
    } else if (winner === null) {
      title = '🤝 平局';
      body = '势均力敌，再来一局？';
    } else {
      title = '😞 你输了';
      body = '别灰心，再试一次！';
    }
    ovTitle.textContent = title;
    ovBody.innerHTML = '<p>' + body + '</p>';
    ovBtn.textContent = '再来一局';
    overlay.hidden = false;
    ovBtn.focus();
  }

  function handlePass() {
    if (aiThinking) return;
    if (game.getState().status !== 'playing') return;
    if (game.getState().turn !== playerColor) return;
    game.pass();
    selectedIdx = null;
    renderBoard();
    updateTurnDisplay();
    if (game.getState().status === 'playing' && game.getState().turn !== playerColor) {
      scheduleAITurn();
    }
  }

  function initGame() {
    game = createGame({ onEvent: handleEvent });
    currentDifficulty = diffSelect ? diffSelect.value : 'normal';
    ai = createAI(currentDifficulty);
    game.init();
    selectedIdx = null;
    aiThinking = false;
    renderBoard();
    updateTurnDisplay();
    if (game.getState().turn !== playerColor) scheduleAITurn();
  }

  function handleEvent(type, data) {
    switch (type) {
      case 'flip':
        showToast((data.owner === 'red' ? '红' : '蓝') + '方翻开 ' + data.piece.name);
        break;
      case 'combat':
        const msgs = {
          attacker_wins: data.attacker.name + ' 吃掉 ' + data.target.name,
          defender_wins: data.attacker.name + ' 被 ' + data.target.name + ' 反杀',
          both_die: data.attacker.name + ' 与 ' + data.target.name + ' 同归于尽',
        };
        showToast(msgs[data.type] || '战斗');
        break;
      case 'flag_captured':
        showToast('🚩 ' + (data.capturer === 'red' ? '红' : '蓝') + '方扛旗！');
        break;
      case 'game_over':
        setTimeout(() => showGameOver(data.winner), 500);
        break;
    }
  }

  // === 事件绑定 ===
  ovBtn.addEventListener('click', () => { overlay.hidden = true; initGame(); });
  if (newGameBtn) {
    newGameBtn.addEventListener('click', () => {
      if (game && game.getState().status === 'playing' && !confirm('确定要重新开始吗？')) return;
      initGame();
    });
  }
  if (passBtn) passBtn.addEventListener('click', handlePass);
  if (diffSelect) diffSelect.addEventListener('change', () => { currentDifficulty = diffSelect.value; });

  // === 启动 ===
  // 创建SVG棋盘线
  const svgEl = createBoardSVG();
  boardWrapper.insertBefore(svgEl, boardWrapper.firstChild);

  // 创建棋子DOM
  createPieceElements();

  // 显示开始界面
  ovTitle.textContent = '军棋翻棋';
  ovBody.innerHTML =
    '<ul class="rules">' +
    '<li><span class="chip chip-red">红方</span>你先手，翻棋、移动、战斗</li>' +
    '<li><span class="chip chip-gold">胜利</span>工兵扛对方军旗或消灭全部可动棋子</li>' +
    '<li><span class="chip chip-blue">战斗</span>大吃小，同级同归，炸弹同归</li>' +
    '<li><span class="chip chip-gold">工兵</span>挖地雷、扛军旗、铁路飞</li>' +
    '<li><span class="chip chip-blue">行营</span>安全区，里面棋子不能被攻击</li>' +
    '<li><span class="chip chip-red">不动</span>地雷、军旗、炸弹不能移动</li>' +
    '</ul>';
  ovBtn.textContent = '开始游戏';
  overlay.hidden = false;
})();
