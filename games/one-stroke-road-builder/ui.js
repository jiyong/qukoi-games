(function () {
  'use strict';

  const D = window.OSData;
  const E = window.OSEngine;
  const Save = window.OSSave;
  const Sfx = window.OSSfx;
  const CELL = window.OSRender.CELL;
  const $ = (id) => document.getElementById(id);

  const dom = {
    board: $('board'), boardWrap: $('board-wrap'), overlay: $('overlay'),
    ovTitle: $('ov-title'), ovBody: $('ov-body'), ovActions: $('ov-actions'),
    level: $('hud-level'), name: $('hud-name'), progress: $('hud-progress'),
    fuel: $('hud-fuel'), toast: $('toast'),
    btnPause: $('btn-pause'), btnMute: $('btn-mute'),
    btnHint: $('btn-hint'), btnUndo: $('btn-undo'), btnReset: $('btn-reset')
  };

  let save = Save.load(window.localStorage);
  let state = null;
  let levelId = 1;
  let inMenu = true;
  let dragging = false;
  let lastPointerCell = null;
  let toastTimer = 0;
  let resultTimer = 0;

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = window.OSRender.create(dom.board);
  renderer.setReduced(reducedMotion);
  Sfx.setMuted(save.muted);
  dom.btnMute.textContent = save.muted ? '🔇' : '🔊';

  const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const DENY_TEXT = {
    wall: '这里过不去', used: '这段路已经压过啦', dir: '只能顺着箭头方向开',
    fuel: '油量不够了，撤销几步或去加油站', bridge: '这层桥面已经压过了'
  };

  // 按关卡宽高比与舞台实测空间，精确给定棋盘像素尺寸（contain，无黑边）
  let lastBox = '';
  function layoutBoard() {
    if (!state) return;
    const stageEl = dom.boardWrap.parentElement;
    const toolbarEl = document.querySelector('.toolbar');
    const availW = stageEl.clientWidth - 16; // stage 两侧 padding
    const availH = stageEl.clientHeight - 16 - toolbarEl.offsetHeight - 12;
    if (availW <= 0 || availH <= 0) return;
    const cssW = Math.floor(Math.min(availW, availH * (state.w / state.h)));
    const cssH = Math.floor(cssW * state.h / state.w);
    const box = Math.round(cssW) + 'x' + Math.round(cssH);
    if (box === lastBox) return;
    lastBox = box;
    dom.boardWrap.style.width = cssW + 'px';
    dom.boardWrap.style.height = cssH + 'px';
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function toast(msg) {
    dom.toast.textContent = msg;
    dom.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.remove('show'), 1600);
  }

  function openOverlay(title, body, actions) {
    dom.ovTitle.textContent = title;
    dom.ovBody.replaceChildren(...body);
    dom.ovActions.replaceChildren(...actions.map(({ label, onClick, primary }) => {
      const b = el('button', primary ? 'btn btn-primary' : 'btn', label);
      b.type = 'button';
      b.addEventListener('click', () => { Sfx.unlock(); Sfx.click(); onClick(); });
      return b;
    }));
    dom.overlay.classList.add('show');
  }
  function closeOverlay() { dom.overlay.classList.remove('show'); }

  // ---------------- 菜单与流程 ----------------
  function showHome() {
    inMenu = true;
    clearTimeout(resultTimer);
    const guide = el('div', 'controls-guide');
    [['👆 按住滑动', '按住屏幕或鼠标，从基地出发一口气铺完全部路面'],
     ['↩︎ 往回划 / Z', '退回上一格自动撤销铺路，不用点重置'],
     ['💡 H 提示', '高亮接下来 3 步路线，每关限 2 次，用了影响三星'],
     ['🔄 R 重置', '本关立即重新开始']].forEach(([k, v]) => {
      const row = el('div', 'guide-row');
      row.append(el('kbd', 'guide-key', k), el('span', 'guide-desc', v));
      guide.append(row);
    });

    const grid = el('div', 'level-grid');
    for (const lv of D.LEVELS) {
      const open = lv.id <= save.unlocked;
      const star = save.stars[lv.id] || 0;
      const card = el('button', 'level-card');
      card.type = 'button';
      card.disabled = !open;
      card.append(
        el('span', 'level-no', open ? String(lv.id) : '🔒'),
        el('span', 'level-name', open ? lv.title : '未解锁'),
        el('span', 'level-stars', open ? '★'.repeat(star) + '☆'.repeat(3 - star) : '')
      );
      if (open) card.addEventListener('click', () => startLevel(lv.id));
      grid.append(card);
    }

    openOverlay('🛣️ 一笔画修路工', [
      el('p', 'ov-text', '驾驶压路机，把所有破损泥地一次性铺成柏油路并抵达通车大门。新铺的路不能压第二遍，往回滑即可悔步。小心单行道、立交桥和有限的油量！'),
      el('p', 'ov-sub', `已解锁 ${save.unlocked} / ${D.LEVELS.length} 关`),
      guide, grid
    ], [
      { label: save.unlocked > 1 ? `继续第 ${save.unlocked} 关` : '开始第 1 关', primary: true,
        onClick: () => startLevel(Math.min(save.unlocked, D.LEVELS.length)) },
      { label: save.muted ? '🔇 取消静音' : '🔊 静音', onClick: toggleMute }
    ]);
  }

  function startLevel(id) {
    levelId = id;
    state = E.createState(D.LEVELS[id - 1]);
    inMenu = false;
    dragging = false;
    lastPointerCell = null;
    clearTimeout(resultTimer);
    renderer.clearFx();
    closeOverlay();
    layoutBoard();
    renderer.resize();
    toast(`第 ${id} 关 · ${D.LEVELS[id - 1].title}`);
  }

  function showResult() {
    if (!state || state.status !== 'win') return;
    inMenu = true;
    const stars = E.starsFor(state);
    save = Save.recordWin(save, levelId, stars);
    Save.save(window.localStorage, save);
    const isLast = levelId >= D.LEVELS.length;
    const body = [
      el('p', 'result-title', '🎉 全线通车！'),
      el('div', 'result-stars', '★'.repeat(stars) + '☆'.repeat(3 - stars)),
      el('p', 'ov-sub', `共压 ${state.moves} 格　提示 ${state.hintsUsed} 次　重置 ${state.resets} 次`)
    ];
    if (isLast) body.push(el('p', 'ov-text', '十关全部竣工，金牌修路工非你莫属！'));
    openOverlay('通关', body, [
      ...(!isLast
        ? [{ label: '下一关', primary: true, onClick: () => startLevel(levelId + 1) }]
        : [{ label: '再玩一次', primary: true, onClick: () => startLevel(1) }]),
      { label: '重玩本关', onClick: () => startLevel(levelId) },
      { label: '回主菜单', onClick: showHome }
    ]);
  }

  function doReset() {
    if (!state || state.status !== 'play') return;
    E.reset(state);
    renderer.clearFx();
    closeOverlay();
    inMenu = false;
    toast('已重置本关');
  }

  function doUndo() {
    if (!state || state.status !== 'play') return;
    if (E.undo(state)) Sfx.undo();
  }

  function doHint() {
    if (!state || state.status !== 'play') return;
    const cfg = D.LEVELS[levelId - 1];
    if (state.hintsUsed >= cfg.hint) { toast('本关提示次数已用完'); Sfx.denied(); return; }
    const hint = E.useHint(state, 3);
    if (!hint) { toast('当前局面已无解，撤销几步再试试'); Sfx.denied(); return; }
    Sfx.hint();
  }

  function togglePause() {
    if (inMenu || !state || state.status !== 'play') return;
    inMenu = true;
    openOverlay('已暂停', [el('p', 'ov-text', '休息一下，工地帮你封着呢。')], [
      { label: '继续', primary: true, onClick: () => { inMenu = false; closeOverlay(); } },
      { label: '重新开始', onClick: () => { inMenu = false; doReset(); } },
      { label: '回主菜单', onClick: showHome }
    ]);
  }

  function toggleMute() {
    save.muted = !save.muted;
    Sfx.setMuted(save.muted);
    Save.save(window.localStorage, save);
    dom.btnMute.textContent = save.muted ? '🔇' : '🔊';
  }

  // ---------------- 走车 ----------------
  function applyEnter(x, y) {
    if (!state || inMenu || state.status !== 'play') return;
    const before = state.moves;
    const target = state.cells[y] && state.cells[y][x];
    const r = E.enter(state, x, y);
    if (r.undo) { Sfx.undo(); return; }
    if (!r.ok) {
      if (r.reason !== 'far') Sfx.denied();
      if (r.reason === 'fuel') toast(DENY_TEXT.fuel);
      else if (r.reason === 'dir') toast(DENY_TEXT.dir);
      return;
    }
    if (target && target.ch === 'G' && state.fuel === state.fuelMax && state.moves > before) Sfx.fuel();
    else if (target && target.ch === '2') Sfx.pave2(state.moves);
    else Sfx.pave(state.moves);
    renderer.addPave(x, y, target && target.ch === '2' ? 'pave2' : 'pave');
    if (state.status === 'win') {
      Sfx.win();
      renderer.addTraffic();
      clearTimeout(resultTimer);
      resultTimer = setTimeout(showResult, reducedMotion ? 300 : 1000);
    }
  }

  function moveDir(name) {
    const v = DIRV[name];
    if (!v) return;
    applyEnter(state.pos.x + v[0], state.pos.y + v[1]);
  }

  // 键盘：方向键走车，Z 撤销 / R 重置 / H 提示 / P 暂停
  document.addEventListener('keydown', (ev) => {
    if (ev.code === 'KeyP' || ev.code === 'Escape') { togglePause(); return; }
    if (ev.code === 'KeyZ') { doUndo(); return; }
    if (ev.code === 'KeyR') { doReset(); return; }
    if (ev.code === 'KeyH') { doHint(); return; }
    const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
    if (map[ev.code]) { ev.preventDefault(); if (!ev.repeat) moveDir(map[ev.code]); }
  });

  // 指针坐标 -> 格坐标（与 render 的居中缩放算法保持一致）
  function cellFromEvent(ev) {
    const rect = dom.board.getBoundingClientRect();
    const LW = state.w * CELL, LH = state.h * CELL;
    const scale = Math.min(rect.width / LW, rect.height / LH);
    const ox = (rect.width - LW * scale) / 2;
    const oy = (rect.height - LH * scale) / 2;
    const gx = Math.floor(((ev.clientX - rect.left) - ox) / (scale * CELL));
    const gy = Math.floor(((ev.clientY - rect.top) - oy) / (scale * CELL));
    if (gx < 0 || gy < 0 || gx >= state.w || gy >= state.h) return null;
    return { x: gx, y: gy };
  }

  dom.board.addEventListener('pointerdown', (ev) => {
    if (!state || inMenu || state.status !== 'play') return;
    ev.preventDefault();
    Sfx.unlock();
    dragging = true;
    dom.board.setPointerCapture && dom.board.setPointerCapture(ev.pointerId);
    const c = cellFromEvent(ev);
    lastPointerCell = c;
    if (c) applyEnter(c.x, c.y);
  });
  dom.board.addEventListener('pointermove', (ev) => {
    if (!dragging || !state || state.status !== 'play') return;
    ev.preventDefault();
    const c = cellFromEvent(ev);
    if (!c) return;
    if (!lastPointerCell || lastPointerCell.x !== c.x || lastPointerCell.y !== c.y) {
      lastPointerCell = c;
      applyEnter(c.x, c.y);
    }
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) =>
    dom.board.addEventListener(t, () => { dragging = false; lastPointerCell = null; }));

  // 底部功能键
  dom.btnUndo.addEventListener('pointerdown', (ev) => { ev.preventDefault(); Sfx.unlock(); doUndo(); });
  dom.btnReset.addEventListener('pointerdown', (ev) => { ev.preventDefault(); Sfx.unlock(); doReset(); });
  dom.btnHint.addEventListener('pointerdown', (ev) => { ev.preventDefault(); Sfx.unlock(); doHint(); });
  dom.btnPause.addEventListener('click', togglePause);
  dom.btnMute.addEventListener('click', toggleMute);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) dragging = false;
  });
  window.addEventListener('resize', () => { lastBox = ''; layoutBoard(); renderer.resize(); });

  function updateHud() {
    if (!state) return;
    const cfg = D.LEVELS[levelId - 1];
    dom.level.textContent = `第 ${levelId} 关`;
    dom.name.textContent = cfg.title;
    const done = state.totalWork - state.workLeft;
    dom.progress.textContent = `进度 ${done} / ${state.totalWork}`;
    if (state.fuelMax === Infinity) {
      dom.fuel.textContent = '油量 ∞';
      dom.fuel.classList.remove('low');
    } else {
      dom.fuel.textContent = `油量 ${state.fuel} / ${state.fuelMax}`;
      dom.fuel.classList.toggle('low', state.fuel <= 4);
    }
    const left = Math.max(0, cfg.hint - state.hintsUsed);
    dom.btnHint.textContent = `💡 提示 ${left}`;
  }

  let last = 0;
  function frame(now) {
    const time = now / 1000;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (state) {
      layoutBoard();
      updateHud();
      renderer.draw(state, time, inMenu ? 0 : dt);
    }
    requestAnimationFrame(frame);
  }

  showHome();
  renderer.resize();
  requestAnimationFrame(frame);
})();
