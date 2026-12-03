(function () {
  'use strict';

  const D = window.LZData;
  const E = window.LZEngine;
  const Save = window.LZSave;
  const Sfx = window.LZSfx;
  const CFG = D.CFG;
  const WORLD_W = CFG.WORLD_W;
  const WORLD_H = CFG.WORLD_H;

  const STEP = 1 / 60;
  const MAX_STEPS = 5;
  const $ = (id) => document.getElementById(id);
  const dom = {
    board: $('board'), overlay: $('overlay'), ovTitle: $('ov-title'), ovBody: $('ov-body'), ovActions: $('ov-actions'),
    level: $('hud-level'), score: $('hud-score'), building: $('hud-building'), remain: $('hud-remain'),
    toast: $('toast'), btnPause: $('btn-pause'), btnMute: $('btn-mute')
  };

  let save = Save.load(window.localStorage);
  let game = E.createGame({ rng: Math.random, onEvent });
  let levelId = 1;
  let panel = null;
  let paused = false;
  let inMenu = true;
  let toastTimer = 0;

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = window.LZRender.create(dom.board);
  renderer.setReduced(reducedMotion);
  Sfx.setMuted(save.muted);
  dom.btnMute.textContent = save.muted ? '🔇' : '🔊';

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
  function closeOverlay() { dom.overlay.classList.remove('show'); panel = null; }

  function findCar(id) { return game.state.cars.find(c => c.id === id); }
  function fx(p) { renderer.addEffect(p); }

  function burst(x, y, color, n, power) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (power || 120) * (0.4 + Math.random() * 0.8);
      fx({
        kind: 'dot', x, y, r: 3 + Math.random() * 3, color, max: 0.55,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp
      });
    }
  }

  // ---------------- 引擎事件 → 音效与粒子 ----------------
  function onEvent(type, d) {
    if (type === 'strike') {
      const car = findCar(d.id);
      if (d.type === 'truck') Sfx.truckHit(); else Sfx.strike();
      if (car) fx({ kind: 'ring', x: car.x, y: car.y, r: 30, color: '#fef08a', max: 0.3 });
    }
    else if (type === 'explode') {
      Sfx.explode();
      fx({ kind: 'ring', x: d.x, y: d.y, r: 90, color: '#fb923c', max: 0.6 });
      fx({ kind: 'ring', x: d.x, y: d.y, r: 60, color: '#fde047', max: 0.5 });
      burst(d.x, d.y, '#f97316', 14, 180);
      burst(d.x, d.y, '#fde047', 8, 140);
    }
    else if (type === 'barrierBroken') {
      toast('⚠️ 路障破损！再触发一次爆炸将短暂消失');
    }
    else if (type === 'barrierGone') {
      Sfx.warn();
      toast('💥 路障失效 2 秒，提前移动到最危急来车的前方');
    }
    else if (type === 'barrierBack') {
      Sfx.back();
      toast('路障已恢复');
    }
    else if (type === 'kill') {
      Sfx.kill();
      const car = findCar(d.id);
      const pos = car || { x: CFG.BARRIER_X, y: 200 };
      fx({ kind: 'text', x: pos.x, y: pos.y - 14, text: `+${d.reward}`, color: '#fbbf24', size: 18, max: 0.8 });
      burst(pos.x, pos.y, d.source === 'explode' ? '#fb923c' : '#9ca3af', 6, 100);
    }
    else if (type === 'crash') {
      Sfx.crash();
      fx({ kind: 'ring', x: CFG.BUILDING.x + 10, y: CFG.WORLD_H / 2, r: 70, color: '#ef4444', max: 0.5 });
      toast(`🏚️ 楼房被撞！剩余 ${d.hp} 血`);
    }
    else if (type === 'result') setTimeout(() => showResult(d), 650);
  }

  // ---------------- 菜单与关卡流程 ----------------
  function showHome() {
    inMenu = true; paused = false; panel = 'home';

    const guide = el('div', 'controls-guide');
    [['🚧 移动拦截', '鼠标或手指在画面内自由移动，路障全屏跟随，碰到车即拦下'],
     ['💥 撞击爆炸', '每承受 6 次撞击路障爆炸，相邻 3 条车道内的车辆全部清空（含重型车）'],
     ['🔧 破损恢复', '两次爆炸路障消失 2 秒（期间无法拦车），之后满血恢复'],
     ['🏢 守住楼房', '漏网车辆撞楼扣 1 血，10 血撞满即失败；重型车普通撞击要连撞 3 下']].forEach(([k, v]) => {
      const row = el('div', 'guide-row');
      row.append(el('kbd', 'guide-key', k), el('span', 'guide-desc', v));
      guide.append(row);
    });

    const grid = el('div', 'level-grid');
    for (const lv of D.LEVELS) {
      const open = lv.id <= save.unlocked;
      const card = el('button', 'level-card');
      card.type = 'button';
      card.disabled = !open;
      card.append(el('span', 'level-no', open ? String(lv.id) : '🔒'),
        el('span', 'level-name', open ? `第 ${lv.id} 关` : '未解锁'),
        el('span', 'level-brief', open ? D.levelBrief(lv) : ''));
      if (open) card.addEventListener('click', () => startLevel(lv.id));
      grid.append(card);
    }

    openOverlay('🚧 路障拦截车', [
      el('p', 'ov-text', '自由移动路障拦下冲往楼房的车流！善用每 6 击一次、能连重型车一起清空的三连道爆炸，扛过 6 关越来越快的车流。'),
      el('p', 'ov-sub', `历史最高分：${save.best}`),
      guide, grid
    ], [
      { label: save.unlocked > 1 ? `继续第 ${save.unlocked} 关` : '开始第 1 关', primary: true, onClick: () => startLevel(Math.min(save.unlocked, D.LEVELS.length)) },
      { label: save.muted ? '🔇 取消静音' : '🔊 静音', onClick: toggleMute }
    ]);
  }

  function toggleMute() {
    save.muted = !save.muted;
    Sfx.setMuted(save.muted);
    Save.save(window.localStorage, save);
    dom.btnMute.textContent = save.muted ? '🔇' : '🔊';
    if (panel === 'home') showHome();
  }

  function startLevel(id) {
    levelId = id;
    game = E.createGame({ rng: Math.random, onEvent });
    game.startLevel(id);
    inMenu = false; paused = false;
    closeOverlay();
    renderer.resize();
    showBrief();
  }

  function showBrief() {
    panel = 'brief';
    inMenu = true;
    const lv = D.LEVELS[levelId - 1];
    const note = levelId === 1
      ? el('p', 'ov-sub', '新手提示：移动鼠标（或手指）带路障在路面上自由拦截，重型车要顶住连撞 3 下。')
      : levelId === 2
        ? el('p', 'ov-sub', '本关出现快车：速度更快，提前移动到它前方，别等它到眼前。')
        : levelId === 3
          ? el('p', 'ov-sub', '本关出现重型车：普通撞击要撞 3 下才毁，但爆炸可以直接把它炸掉。')
          : el('p', 'ov-sub', '车流更密更快，留意路障顶部的 6 击进度灯，主动管理爆炸时机。');
    openOverlay(`第 ${levelId} 关`, [
      el('p', 'ov-sub', `来车构成：${D.levelBrief(lv)}（共 ${lv.total} 辆）`),
      el('p', 'ov-sub', `车速区间约 ${lv.speed[0]}–${lv.speed[1]}，快车更快、重型车更慢`),
      note
    ], [
      { label: '开始拦截', primary: true, onClick: () => { game.begin(); inMenu = false; closeOverlay(); } }
    ]);
  }

  function showResult(d) {
    panel = 'result';
    inMenu = true;
    const s = game.state;
    const body = [];
    if (d.result === 'win') {
      Sfx.win();
      save = Save.recordWin(save, levelId, D.LEVELS.length, s.score);
      Save.save(window.localStorage, save);
      body.push(el('p', 'result-title', '🚧 车流全部清空！'));
      body.push(el('p', 'ov-sub',
        `本关得分 ${s.score}　|　漏网撞楼 ${s.misses} 次　|　历史最高 ${save.best}`));
      const isLast = levelId >= D.LEVELS.length;
      if (isLast) body.push(el('p', 'ov-text', '🎉 六关全部守住，楼房安然无恙！'));
      openOverlay('拦截成功', body, [
        ...(!isLast ? [{ label: '下一关', primary: true, onClick: () => startLevel(levelId + 1) }]
          : [{ label: '再玩一次', primary: true, onClick: () => startLevel(1) }]),
        { label: '回主菜单', onClick: showHome }
      ]);
    } else {
      Sfx.lose();
      body.push(el('p', 'result-title lose', '🏚️ 楼房被撞塌了！'));
      body.push(el('p', 'ov-sub', '提示：路障消失的 2 秒提前移到最危急来车的前方；攒够 6 击的爆炸能直接炸掉重型车。'));
      openOverlay('拦截失败', body, [
        { label: '再试一次', primary: true, onClick: retry },
        { label: '回主菜单', onClick: showHome }
      ]);
    }
  }

  function retry() {
    game.retry();
    inMenu = false; paused = false;
    closeOverlay();
    showBrief();
  }

  function togglePause() {
    if (inMenu || game.state.phase !== 'playing') return;
    paused = !paused;
    game.clearKeys();
    if (!paused) { closeOverlay(); return; }
    panel = 'pause';
    openOverlay('已暂停', [el('p', 'ov-text', '拦截暂停中')], [
      { label: '继续', primary: true, onClick: togglePause },
      { label: '重新开始', onClick: retry },
      { label: '回主菜单', onClick: showHome }
    ]);
  }

  // ---------------- 指针与键盘输入 ----------------
  function toWorld(ev) {
    const r = dom.board.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) / r.width * WORLD_W,
      y: (ev.clientY - r.top) / r.height * WORLD_H
    };
  }

  const KEY_DIR = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right'
  };

  function pointerMove(ev) {
    const p = toWorld(ev);
    game.setPointer(p.x, p.y);
  }

  dom.board.addEventListener('pointermove', (ev) => {
    if (game.state.phase !== 'playing' || paused) return;
    pointerMove(ev);
  });
  dom.board.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    Sfx.unlock();
    if (game.state.phase !== 'playing' || paused) return;
    pointerMove(ev);
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.code === 'KeyP' || ev.code === 'Escape') { togglePause(); return; }
    if (game.state.phase !== 'playing' || paused) return;
    const dir = KEY_DIR[ev.code];
    if (dir) { ev.preventDefault(); game.setKey(dir, true); }
  });
  document.addEventListener('keyup', (ev) => {
    const dir = KEY_DIR[ev.code];
    if (dir) game.setKey(dir, false);
  });

  dom.btnPause.addEventListener('click', togglePause);
  dom.btnMute.addEventListener('click', toggleMute);
  document.addEventListener('visibilitychange', () => {
    game.clearKeys();
    if (document.hidden && game.state.phase === 'playing' && !paused) togglePause();
  });
  window.addEventListener('resize', () => renderer.resize());

  // ---------------- HUD ----------------
  function updateHud() {
    const s = game.state;
    dom.level.textContent = `第 ${s.level} 关`;
    dom.score.textContent = `⭐ ${s.score}`;
    dom.building.textContent = `🏢 ${Math.max(0, s.buildingHp)}`;
    dom.building.classList.toggle('warn', s.buildingHp <= 3);
    dom.remain.textContent = s.phase === 'playing' ? `🚗 剩余 ${game.carsRemaining()}` : '准备中';
  }

  // ---------------- 主循环（固定步长累加器） ----------------
  let last = 0, acc = 0;
  function frame(now) {
    const real = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    const frozen = inMenu || paused;
    if (!frozen) {
      acc += real;
      let steps = 0;
      while (acc >= STEP && steps < MAX_STEPS) {
        game.tick(STEP);
        acc -= STEP; steps += 1;
      }
      if (steps >= MAX_STEPS) acc = 0;
      if (game.state.phase === 'done') inMenu = true;
    }
    updateHud();
    renderer.draw(game.state, now / 1000, frozen ? 0 : real);
    requestAnimationFrame(frame);
  }

  showHome();
  renderer.resize();
  requestAnimationFrame(frame);
})();
