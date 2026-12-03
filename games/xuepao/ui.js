(function () {
  'use strict';

  const D = window.XPData;
  const E = window.XPEngine;
  const Save = window.XPSave;
  const Sfx = window.XPSfx;
  const CFG = D.CFG;
  const WORLD_W = CFG.WORLD_W;
  const WORLD_H = CFG.WORLD_H;

  const STEP = 1 / 60;
  const MAX_STEPS = 5;
  const $ = (id) => document.getElementById(id);
  const dom = {
    board: $('board'), overlay: $('overlay'), ovTitle: $('ov-title'), ovBody: $('ov-body'), ovActions: $('ov-actions'),
    level: $('hud-level'), score: $('hud-score'), cabin: $('hud-cabin'), remain: $('hud-remain'),
    weapons: {
      snowball: $('w-snowball'), flame: $('w-flame'), bomb: $('w-bomb')
    },
    toast: $('toast'), btnPause: $('btn-pause'), btnMute: $('btn-mute')
  };

  let save = Save.load(window.localStorage);
  let game = E.createGame({ rng: Math.random, onEvent });
  let levelId = 1;
  let panel = null;
  let paused = false;
  let inMenu = true;
  let firing = false;
  let toastTimer = 0;

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = window.XPRender.create(dom.board);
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
    toastTimer = setTimeout(() => dom.toast.classList.remove('show'), 1700);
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

  function findAnimal(id) { return game.state.animals.find(a => a.id === id); }
  function fx(p) { renderer.addEffect(p); }

  function burst(x, y, color, n, power) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (power || 120) * (0.4 + Math.random() * 0.8);
      fx({ kind: 'dot', x, y, r: 2.5 + Math.random() * 3, color, max: 0.55,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
    }
  }

  // ---------------- 引擎事件 → 音效与粒子 ----------------
  function onEvent(type, d) {
    if (type === 'fire') {
      if (d.weapon === 'snowball') Sfx.snow();
      else Sfx.bombToss();
      fx({ kind: 'ring', x: d.x, y: d.y, r: 22, color: '#fde68a', max: 0.25 });
    } else if (type === 'flame') {
      Sfx.flame();
      fx({ kind: 'jet', x0: d.x0, y0: d.y0, x: d.x, y: d.y, max: 0.32 });
    } else if (type === 'explode') {
      Sfx.explode();
      fx({ kind: 'ring', x: d.x, y: d.y, r: d.r, color: '#fb923c', max: 0.6 });
      fx({ kind: 'ring', x: d.x, y: d.y, r: d.r * 0.6, color: '#fde047', max: 0.5 });
      burst(d.x, d.y, '#f97316', 16, 200);
      burst(d.x, d.y, '#fde047', 10, 150);
    } else if (type === 'hit') {
      Sfx.hit();
      fx({ kind: 'ring', x: d.x, y: d.y, r: 24, color: '#e2e8f0', max: 0.28 });
    } else if (type === 'burn') {
      Sfx.burn();
      fx({ kind: 'dot', x: d.x, y: d.y - 10, r: 3, color: '#fbbf24', max: 0.4, vy: -50 });
    } else if (type === 'kill') {
      Sfx.kill();
      fx({ kind: 'text', x: d.x, y: d.y - 16, text: `+${d.reward}`, color: '#fbbf24', size: 18, max: 0.85 });
      burst(d.x, d.y, d.type === 'yeti' ? '#a78bfa' : '#e2e8f0', d.type === 'yeti' ? 18 : 7, 120);
    } else if (type === 'summon') {
      Sfx.summon();
      toast('❄️ 雪怪召唤了援兵，优先集火 Boss！');
    } else if (type === 'crash') {
      Sfx.crash();
      fx({ kind: 'ring', x: CFG.CABIN.x + 10, y: CFG.CABIN.y, r: 72, color: '#ef4444', max: 0.5 });
      toast(`🏚️ 木屋被撞！剩余 ${d.hp} 血`);
    } else if (type === 'weaponSwitch') {
      syncWeaponUi();
    } else if (type === 'result') {
      setTimeout(() => showResult(d), 650);
    }
  }

  // ---------------- 菜单与关卡流程 ----------------
  function showHome() {
    inMenu = true; paused = false; panel = 'home';

    const guide = el('div', 'controls-guide');
    [['🎯 自动瞄准', '点击或按住画面即开火，火炮自动锁定距离最近的动物'],
     ['☃️ 三种弹药', '雪球速射远射 / 火焰喷射短程高伤留火 / 炸弹大范围爆炸留火，数字键 1/2/3 切换'],
     ['🔥 火区', '两种火焰留下的火场持续灼烧 5 秒，堵在动物冲锋路线上效果最好'],
     ['🏚️ 守住木屋', '动物越过火炮就撞木屋，10 血扣完失败；第 5 关起雪怪 Boss 会召唤援兵']].forEach(([k, v]) => {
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

    openOverlay('❄️ 雪原炮击', [
      el('p', 'ov-text', '白雪覆盖的林地前，操作木屋旁的加农炮阻击冲锋的动物群。点击即向最近目标开火，灵活切换三种弹药，撑过 7 关越来越猛的雪潮。'),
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
    inMenu = false; paused = false; firing = false;
    closeOverlay();
    renderer.resize();
    syncWeaponUi();
    showBrief();
  }

  function showBrief() {
    panel = 'brief';
    inMenu = true;
    const lv = D.LEVELS[levelId - 1];
    const note = levelId === 1
      ? el('p', 'ov-sub', '新手提示：按住鼠标/手指就能连发雪球，炮管会自动转向最近的野兔。')
      : levelId === 3
        ? el('p', 'ov-sub', '本关出现厚血野猪：切火焰喷射贴近了烧，火区会持续磨血。')
        : levelId >= 5
          ? el('p', 'ov-sub', '雪怪 Boss 登场：血厚、移速很慢，但会频繁召唤援兵。火焰炸弹留给扎堆的敌群和 Boss。')
          : el('p', 'ov-sub', '雪狐速度很快，提前开火别让它们贴身；数字键 1/2/3 随时切换弹药。');
    openOverlay(`第 ${levelId} 关`, [
      el('p', 'ov-sub', `来袭构成：${D.levelBrief(lv)}（共 ${D.levelTotal(lv)} 只）`),
      note
    ], [
      { label: '开始守卫', primary: true, onClick: () => { game.begin(); inMenu = false; closeOverlay(); } }
    ]);
  }

  function showResult(d) {
    panel = 'result';
    inMenu = true;
    firing = false;
    const s = game.state;
    const body = [];
    if (d.result === 'win') {
      Sfx.win();
      save = Save.recordWin(save, levelId, D.LEVELS.length, s.score);
      Save.save(window.localStorage, save);
      body.push(el('p', 'result-title', '❄️ 雪潮被击退！'));
      body.push(el('p', 'ov-sub',
        `本关得分 ${s.score}　|　木屋被撞 ${s.misses} 次　|　历史最高 ${save.best}`));
      const isLast = levelId >= D.LEVELS.length;
      if (isLast) body.push(el('p', 'ov-text', '🎉 七关全部守住，木屋在暴雪中安然无恙！'));
      openOverlay('守卫成功', body, [
        ...(!isLast ? [{ label: '下一关', primary: true, onClick: () => startLevel(levelId + 1) }]
          : [{ label: '再玩一次', primary: true, onClick: () => startLevel(1) }]),
        { label: '回主菜单', onClick: showHome }
      ]);
    } else {
      Sfx.lose();
      body.push(el('p', 'result-title lose', '🏚️ 木屋被撞塌了！'));
      body.push(el('p', 'ov-sub', '提示：用火焰喷射和炸弹在冲锋路线上铺火区，雪怪一出场就集火别让它铺开援兵。'));
      openOverlay('守卫失败', body, [
        { label: '再试一次', primary: true, onClick: retry },
        { label: '回主菜单', onClick: showHome }
      ]);
    }
  }

  function retry() {
    game.retry();
    inMenu = false; paused = false; firing = false;
    closeOverlay();
    syncWeaponUi();
    showBrief();
  }

  function togglePause() {
    if (inMenu || game.state.phase !== 'playing') return;
    paused = !paused;
    firing = false;
    if (!paused) { closeOverlay(); return; }
    panel = 'pause';
    openOverlay('已暂停', [el('p', 'ov-text', '雪原守卫暂停中')], [
      { label: '继续', primary: true, onClick: togglePause },
      { label: '重新开始', onClick: retry },
      { label: '回主菜单', onClick: showHome }
    ]);
  }

  // ---------------- 武器栏与输入 ----------------
  function syncWeaponUi() {
    for (const id of D.WEAPON_ORDER) {
      dom.weapons[id].classList.toggle('active', game.state.weapon === id);
    }
  }

  for (const id of D.WEAPON_ORDER) {
    dom.weapons[id].addEventListener('click', () => {
      Sfx.unlock(); Sfx.click();
      game.selectWeapon(id);
    });
  }

  function tryFire() {
    if (game.state.phase !== 'playing' || paused) return;
    game.fire();
  }

  dom.board.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    Sfx.unlock();
    if (game.state.phase !== 'playing' || paused) return;
    firing = true;
    tryFire();
  });
  window.addEventListener('pointerup', () => { firing = false; });
  dom.board.addEventListener('pointercancel', () => { firing = false; });
  // 兼容老式鼠标事件（构建引导与部分触摸浏览器）
  dom.board.addEventListener('mousedown', (ev) => {
    ev.preventDefault();
    Sfx.unlock();
    if (game.state.phase === 'playing' && !paused) { firing = true; tryFire(); }
  });
  window.addEventListener('mouseup', () => { firing = false; });

  document.addEventListener('keydown', (ev) => {
    if (ev.code === 'KeyP' || ev.code === 'Escape') { togglePause(); return; }
    if (game.state.phase !== 'playing' || paused) return;
    if (ev.code === 'Digit1') game.selectWeapon('snowball');
    else if (ev.code === 'Digit2') game.selectWeapon('flame');
    else if (ev.code === 'Digit3') game.selectWeapon('bomb');
    else if (ev.code === 'Space') { ev.preventDefault(); firing = true; tryFire(); }
  });
  document.addEventListener('keyup', (ev) => {
    if (ev.code === 'Space') firing = false;
  });

  dom.btnPause.addEventListener('click', togglePause);
  dom.btnMute.addEventListener('click', toggleMute);
  document.addEventListener('visibilitychange', () => {
    firing = false;
    if (document.hidden && game.state.phase === 'playing' && !paused) togglePause();
  });
  window.addEventListener('resize', () => renderer.resize());

  // ---------------- HUD ----------------
  function updateHud() {
    const s = game.state;
    dom.level.textContent = `第 ${s.level} 关`;
    dom.score.textContent = `⭐ ${s.score}`;
    dom.cabin.textContent = `🏚️ ${Math.max(0, s.cabinHp)}`;
    dom.cabin.classList.toggle('warn', s.cabinHp <= 3);
    dom.remain.textContent = s.phase === 'playing' ? `🐾 剩余 ${game.animalsRemaining()}` : '准备中';
    for (const id of D.WEAPON_ORDER) {
      const w = D.WEAPONS[id];
      const ratio = s.cdLeft > 0 ? Math.min(1, s.cdLeft / w.cooldown) : 0;
      const mask = dom.weapons[id].querySelector('.w-cd');
      mask.style.transform = `scaleY(${ratio})`;
      dom.weapons[id].classList.toggle('cooling', ratio > 0);
    }
  }

  // ---------------- 主循环（固定步长累加器） ----------------
  let last = 0, acc = 0;
  function frame(now) {
    const real = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    const frozen = inMenu || paused;
    if (!frozen) {
      if (firing) tryFire();
      acc += real;
      let steps = 0;
      while (acc >= STEP && steps < MAX_STEPS) {
        game.tick(STEP);
        acc -= STEP; steps += 1;
      }
      if (steps >= MAX_STEPS) acc = 0;
      if (game.state.phase === 'done') { inMenu = true; firing = false; }
    }
    updateHud();
    renderer.draw(game.state, now / 1000, frozen ? 0 : real);
    requestAnimationFrame(frame);
  }

  showHome();
  renderer.resize();
  requestAnimationFrame(frame);
})();
