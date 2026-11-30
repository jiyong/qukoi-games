(function () {
  'use strict';

  const D = window.ZDData;
  const E = window.ZDEngine;
  const Save = window.ZDSave;
  const Sfx = window.ZDSfx;
  const WORLD = D.CFG.WORLD;

  const STEP = 1 / 60;
  const MAX_STEPS = 5;
  const $ = (id) => document.getElementById(id);
  const dom = {
    board: $('board'), overlay: $('overlay'), ovTitle: $('ov-title'), ovBody: $('ov-body'), ovActions: $('ov-actions'),
    level: $('hud-level'), enemies: $('hud-enemies'), towerBadge: $('hud-towers'), toast: $('toast'),
    wGun: $('w-gun'), wCannon: $('w-cannon'), wUlt: $('w-ult'),
    cannonCd: $('cannon-cd'), ultCd: $('ult-cd'),
    btnPause: $('btn-pause'), btnMute: $('btn-mute')
  };

  let save = Save.load(window.localStorage);
  let game = E.createGame({ onEvent });
  let levelId = 1;
  let panel = null;
  let paused = false;
  let inMenu = true;
  let pointer = { x: WORLD / 2, y: 120 };
  let toastTimer = 0;

  const renderer = window.ZDRender.create(dom.board);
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
    toastTimer = setTimeout(() => dom.toast.classList.remove('show'), 1500);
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

  // ---------------- 事件 ----------------
  function onEvent(type, d) {
    if (type === 'gunFire') Sfx.gun();
    else if (type === 'cannonFire') Sfx.cannon();
    else if (type === 'blast') Sfx.blast();
    else if (type === 'ult') Sfx.ult();
    else if (type === 'towerHit') Sfx.towerHit();
    else if (type === 'towerDown') { Sfx.towerDown(); toast('防御塔被摧毁！10 秒后重建'); }
    else if (type === 'towerUp') Sfx.towerUp();
    else if (type === 'spawn') Sfx.spawn();
    else if (type === 'noCannon') toast('还没有火炮塔：点一座塔再按 2 改造');
    else if (type === 'kill' && d.type === 'boss') toast('💥 Boss 被绝技轰杀！');
    else if (type === 'result') setTimeout(() => showResult(d), 900);
  }

  // ---------------- 菜单与关卡 ----------------
  function showHome() {
    inMenu = true;
    paused = false;
    panel = 'home';
    game.startLevel(1);

    const guide = el('div', 'controls-guide');
    [['点炮塔 / Q', '选中一座防御塔，每座塔都能单独配武器'],
     ['1 / 2', '选中塔切机枪（自动锁敌连射）或火炮（点空地手动轰炸）'],
     ['3 / 空格', '绝技全屏清场，冷却 45 秒，Boss 只能靠它'],
     ['🏰', '每过一关增加 2 座塔；敌人摸到中心立即失败，塔被拆 10 秒复活']].forEach(([k, v]) => {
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

    openOverlay('🏰 阵地保卫战', [
      el('p', 'ov-text', '敌人从四面八方向中心阵地涌来！给每座塔单独配好机枪或火炮，守住 9 波进攻。'),
      guide, grid
    ], [
      { label: `开始第 ${save.unlocked} 关`, primary: true, onClick: () => startLevel(save.unlocked) },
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
    game = E.createGame({ onEvent });
    game.startLevel(id);
    inMenu = false;
    paused = false;
    refreshWeaponButtons();
    renderer.resize();
    showBrief();
  }

  function showBrief() {
    panel = 'brief';
    const lv = D.LEVELS[levelId - 1];
    const tips = [
      el('p', 'ov-sub', `本关敌情：${D.levelBrief(lv)}　|　防御塔 ×${D.towerCount(lv.id)}`),
      el('p', 'ov-sub', lv.id < 3 ? '机枪塔会自动锁敌射击；点炮塔按 2 可改造成火炮。'
        : lv.bosses ? 'Boss 血厚甲硬，普通攻击几乎无效，留好绝技！'
        : '战车免疫机枪，至少改造一座火炮塔，点空地手动轰炸。')
    ];
    openOverlay(`第 ${levelId} 关`, tips, [
      { label: '开始防守', primary: true, onClick: () => { game.begin(); closeOverlay(); } }
    ]);
  }

  function showResult(d) {
    panel = 'result';
    inMenu = true;
    const body = [];
    if (d.result === 'win') {
      Sfx.win();
      save = Save.recordWin(save, levelId, D.LEVELS.length);
      Save.save(window.localStorage, save);
      body.push(el('p', 'result-title', '✅ 阵地守住了！'));
      body.push(el('p', 'ov-sub', `击杀：士兵 ${game.state.kills.soldier} · 战车 ${game.state.kills.tank} · Boss ${game.state.kills.boss}`));
      const isLast = levelId >= D.LEVELS.length;
      if (isLast) body.push(el('p', 'ov-text', '🎉 九关全部守住，你是最强指挥官！'));
      openOverlay('防守成功', body, [
        ...(!isLast ? [{ label: '下一关', primary: true, onClick: () => startLevel(levelId + 1) }]
          : [{ label: '再玩一次', primary: true, onClick: retry }]),
        { label: '回主菜单', onClick: showHome }
      ]);
    } else {
      Sfx.lose();
      body.push(el('p', 'result-title lose', '💥 阵地被突破了！'));
      body.push(el('p', 'ov-sub', '提示：多改造几座火炮塔对付战车，绝技留给 Boss，留意哪面敌人最多就选中那面的塔重点布防。'));
      openOverlay('防守失败', body, [
        { label: '再试一次', primary: true, onClick: retry },
        { label: '回主菜单', onClick: showHome }
      ]);
    }
  }

  function retry() {
    game.retry();
    inMenu = false;
    paused = false;
    refreshWeaponButtons();
    closeOverlay();
    showBrief();
  }

  function togglePause() {
    if (!game || game.state.phase !== 'playing') return;
    paused = !paused;
    if (!paused) { closeOverlay(); return; }
    panel = 'pause';
    openOverlay('已暂停', [el('p', 'ov-text', '战斗暂停中')], [
      { label: '继续战斗', primary: true, onClick: togglePause },
      { label: '重新开始', onClick: retry },
      { label: '回主菜单', onClick: showHome }
    ]);
  }

  // ---------------- 武器：作用于当前选中的塔 ----------------
  function refreshWeaponButtons() {
    const t = game.selectedTower();
    const w = t ? t.weapon : 'gun';
    dom.wGun.classList.toggle('selected', w === 'gun');
    dom.wCannon.classList.toggle('selected', w === 'cannon');
  }

  function selectWeapon(w) {
    if (game.state.phase !== 'playing') return;
    if (game.setWeapon(w)) {
      Sfx.click();
      refreshWeaponButtons();
    }
  }
  dom.wGun.addEventListener('click', () => { Sfx.unlock(); selectWeapon('gun'); });
  dom.wCannon.addEventListener('click', () => { Sfx.unlock(); selectWeapon('cannon'); });
  dom.wUlt.addEventListener('click', () => { Sfx.unlock(); game.fireUlt(); });

  // 场上是否有可立即开炮的火炮塔
  function cannonReady(s) {
    return s.towers.some(t => t.alive && t.weapon === 'cannon' && t.cannonCd <= 0);
  }

  // ---------------- 指针输入 ----------------
  function toWorld(ev) {
    const r = dom.board.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) / r.width * WORLD,
      y: (ev.clientY - r.top) / r.height * WORLD
    };
  }

  dom.board.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    Sfx.unlock();
    if (game.state.phase !== 'playing') return;
    const p = toWorld(ev);
    pointer = p;
    // 先判定是否点中防御塔：点中 = 选中该塔单独配武器
    const t = game.towerAt(p.x, p.y);
    if (t) {
      game.selectTower(t.id);
      Sfx.click();
      refreshWeaponButtons();
      return;
    }
    // 点空地：由火炮塔手动开炮（机枪塔全自动，无需点击）
    game.fireAt(p.x, p.y);
    refreshWeaponButtons();
  });
  dom.board.addEventListener('pointermove', (ev) => {
    pointer = toWorld(ev);
  });
  dom.board.addEventListener('pointerleave', () => { renderer.setAim(0, 0, false); });

  document.addEventListener('keydown', (ev) => {
    if (ev.code === 'Digit1') selectWeapon('gun');
    else if (ev.code === 'Digit2') selectWeapon('cannon');
    else if (ev.code === 'KeyQ') {
      const t = game.cycleTower();
      if (t) { Sfx.click(); refreshWeaponButtons(); }
    }
    else if (ev.code === 'Digit3' || ev.code === 'Space') { ev.preventDefault(); Sfx.unlock(); game.fireUlt(); }
    else if (ev.code === 'KeyP' || ev.code === 'Escape') togglePause();
  });

  dom.btnPause.addEventListener('click', togglePause);
  dom.btnMute.addEventListener('click', toggleMute);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state.phase === 'playing' && !paused) togglePause();
  });
  window.addEventListener('resize', () => renderer.resize());

  // ---------------- 每帧 HUD ----------------
  function updateHud() {
    const s = game.state;
    dom.level.textContent = `第 ${s.level} 关`;
    if (s.phase === 'playing') dom.enemies.textContent = `剩余敌人 ${game.enemiesRemaining()}`;
    else dom.enemies.textContent = s.phase === 'done' ? '—' : '准备中';

    // 防御塔存活数（每座塔的血量环直接画在画布上）
    const alive = s.towers.filter(t => t.alive).length;
    dom.towerBadge.textContent = `🛡 塔 ${alive}/${s.towers.length}`;
    dom.towerBadge.classList.toggle('warn', alive < s.towers.length);

    // 武器按钮跟随选中塔的形态；火炮冷却遮罩显示选中塔的独立冷却
    const sel = game.selectedTower();
    dom.wGun.classList.toggle('selected', !!sel && sel.weapon === 'gun');
    dom.wCannon.classList.toggle('selected', !!sel && sel.weapon === 'cannon');
    const cannonP = s.phase === 'playing' && sel && sel.weapon === 'cannon'
      ? sel.cannonCd / D.CFG.CANNON.cooldown : 0;
    dom.cannonCd.style.height = (cannonP * 100) + '%';
    const ultP = s.phase === 'playing' ? s.ultCd / D.CFG.ULT.cooldown : 0;
    dom.ultCd.style.height = (ultP * 100) + '%';
    dom.wUlt.classList.toggle('ready', s.phase === 'playing' && s.ultCd <= 0);
    dom.wCannon.classList.toggle('ready', s.phase === 'playing' && cannonReady(s));

    renderer.setAim(pointer.x, pointer.y, true, cannonReady(s));
  }

  // ---------------- 主循环 ----------------
  let last = 0, acc = 0;
  function frame(now) {
    const real = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    if (game && !paused && !inMenu) {
      acc += real;
      let steps = 0;
      // 机枪塔在引擎内自动开火，主循环只需固定步长推进
      while (acc >= STEP && steps < MAX_STEPS) {
        game.tick(STEP);
        acc -= STEP;
        steps++;
      }
      if (steps >= MAX_STEPS) acc = 0;
    }
    if (game) {
      updateHud();
      renderer.draw(game.state, now / 1000);
    }
    requestAnimationFrame(frame);
  }

  showHome();
  refreshWeaponButtons();
  renderer.resize();
  requestAnimationFrame(frame);
})();
