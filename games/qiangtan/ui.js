(function () {
  'use strict';

  const D = window.QTData;
  const E = window.QTEngine;
  const Save = window.QTSave;
  const Sfx = window.QTSfx;
  const CFG = D.CFG;
  const WORLD_W = CFG.WORLD_W;
  const WORLD_H = CFG.WORLD_H;

  const STEP = 1 / 60;
  const MAX_STEPS = 5;
  const $ = (id) => document.getElementById(id);
  const dom = {
    board: $('board'), overlay: $('overlay'), ovTitle: $('ov-title'), ovBody: $('ov-body'), ovActions: $('ov-actions'),
    level: $('hud-level'), score: $('hud-score'), bunker: $('hud-bunker'), remain: $('hud-remain'),
    weapons: { mg: $('w-mg'), rpg: $('w-rpg') },
    heatFill: $('heat-fill'), heatText: $('heat-text'),
    rpgCount: $('rpg-count'),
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
  const renderer = window.QTRender.create(dom.board);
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

  function fx(p) { renderer.addEffect(p); }
  function burst(x, y, color, n, power) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (power || 120) * (0.4 + Math.random() * 0.8);
      fx({ kind: 'dot', x, y, r: 2.2 + Math.random() * 3, color, max: 0.55,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
    }
  }

  // ---------------- 引擎事件 → 音效与粒子 ----------------
  function onEvent(type, d) {
    if (type === 'mgFire') {
      Sfx.mg();
      fx({ kind: 'ring', x: d.x, y: d.y, r: 14, color: '#fde68a', max: 0.18 });
    } else if (type === 'rpgFire') {
      Sfx.rpg();
      fx({ kind: 'ring', x: d.x, y: d.y, r: 22, color: '#fb923c', max: 0.28 });
    } else if (type === 'explode') {
      Sfx.explode();
      fx({ kind: 'ring', x: d.x, y: d.y, r: d.r, color: '#fb923c', max: 0.6 });
      fx({ kind: 'ring', x: d.x, y: d.y, r: d.r * 0.55, color: '#fde047', max: 0.45 });
      burst(d.x, d.y, '#f97316', 14, 190);
      burst(d.x, d.y, '#fde047', 8, 140);
    } else if (type === 'hit') {
      Sfx.hit();
      fx({ kind: 'ring', x: d.x, y: d.y, r: 16, color: '#e7e5e4', max: 0.22 });
    } else if (type === 'kill') {
      Sfx.kill();
      const big = d.type === 'tank' || d.type === 'craft';
      fx({ kind: 'text', x: d.x, y: d.y - 14, text: `+${d.reward}`, color: '#fbbf24', size: big ? 20 : 15, max: 0.85 });
      burst(d.x, d.y, '#d6d3d1', big ? 16 : 6, big ? 180 : 110);
    } else if (type === 'intercept') {
      Sfx.intercept();
      fx({ kind: 'ring', x: d.x, y: d.y, r: 20, color: '#5eead4', max: 0.3 });
      fx({ kind: 'text', x: d.x, y: d.y - 8, text: `+${CFG.INTERCEPT_REWARD}`, color: '#5eead4', size: 13, max: 0.6 });
    } else if (type === 'enemyFire') {
      Sfx.enemyFire();
    } else if (type === 'bunkerHit') {
      Sfx.bunkerHit();
      fx({ kind: 'ring', x: d.x, y: WORLD_H - 18, r: 60, color: '#ef4444', max: 0.5 });
      toast(d.hp <= 0 ? '💥 碉堡被摧毁！' : `💥 碉堡受击！剩余 ${d.hp} 血`);
    } else if (type === 'overheat') {
      Sfx.overheat();
      toast('🔥 机枪过热卡壳，松手降温！');
    } else if (type === 'craftLand') {
      Sfx.craftLand();
      toast('⚓ 登陆艇靠岸，步兵冲滩了！');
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
    [['🎯 手动瞄准', '移动鼠标或手指控制准星，按住即可连续开火'],
     ['🔫 重机枪', '无限弹药、射速快，但持续射击会过热卡壳，需松手降温'],
     ['🚀 火箭筒', '弹药无限、0.9 秒装填一发，高伤范围爆炸，专克坦克与登陆艇，数字键 2 切换'],
     ['🛡️ 守住碉堡', '碉堡 120 血；飞来的子弹炮弹都能凌空击爆，扣完即失败']].forEach(([k, v]) => {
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
        el('span', 'level-name', open ? `第 ${lv.id} 波` : '未解锁'),
        el('span', 'level-brief', open ? D.levelBrief(lv) : ''));
      if (open) card.addEventListener('click', () => startLevel(lv.id));
      grid.append(card);
    }

    openOverlay('💥 抢滩登陆战', [
      el('p', 'ov-text', '黎明时分，敌军舰队逼近海滩。操纵碉堡里的重机枪与火箭筒，拦击冲滩步兵、登陆艇、坦克与凌空战机，守住阵地连过 7 波进攻。'),
      el('p', 'ov-sub', `历史最高分：${save.best}`),
      guide, grid
    ], [
      { label: save.unlocked > 1 ? `继续第 ${save.unlocked} 波` : '开始第 1 波', primary: true, onClick: () => startLevel(Math.min(save.unlocked, D.LEVELS.length)) },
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
      ? el('p', 'ov-sub', '新手提示：移动鼠标瞄准、按住左键连发；注意机枪热量条，打满会卡壳，松手即可快速降温。')
      : levelId < 3
        ? el('p', 'ov-sub', '登陆艇会靠岸放下步兵，优先在海上击沉它，可以一石四鸟。')
        : levelId < 5
          ? el('p', 'ov-sub', '坦克厚甲机枪难啃、战机会凌空投弹：按 2 切火箭筒，两发一辆坦克，也能凌空打爆炸弹。')
          : el('p', 'ov-sub', '饱和进攻：火箭优先招呼坦克与扎堆敌群，敌弹成群时朝弹群开火箭凌空引爆，步兵贴近了再用机枪清扫。');
    openOverlay(`第 ${levelId} 波`, [
      el('p', 'ov-sub', `来袭构成：${D.levelBrief(lv)}（共 ${D.levelTotal(lv)} 个目标，不含登陆艇载兵）`),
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
      body.push(el('p', 'result-title', '🎖️ 滩头守住了！'));
      body.push(el('p', 'ov-sub',
        `本关得分 ${s.score}　|　凌空击爆 ${s.intercepts} 枚　|　战机逃逸 ${s.escaped} 架　|　历史最高 ${save.best}`));
      body.push(el('p', 'ov-sub',
        `击毁：步兵 ${s.kills.infantry} · 登陆艇 ${s.kills.craft} · 坦克 ${s.kills.tank} · 战机 ${s.kills.plane}`));
      const isLast = levelId >= D.LEVELS.length;
      if (isLast) body.push(el('p', 'ov-text', '🎉 七波进攻全部击退，阵地固若金汤！'));
      openOverlay('守卫成功', body, [
        ...(!isLast ? [{ label: '下一波', primary: true, onClick: () => startLevel(levelId + 1) }]
          : [{ label: '再玩一次', primary: true, onClick: () => startLevel(1) }]),
        { label: '回主菜单', onClick: showHome }
      ]);
    } else {
      Sfx.lose();
      body.push(el('p', 'result-title lose', '💥 碉堡被摧毁！'));
      body.push(el('p', 'ov-sub', '提示：优先击爆飞来的炮弹与炸弹，火箭筒留给坦克和扎堆的敌群。'));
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
    openOverlay('已暂停', [el('p', 'ov-text', '滩头守卫暂停中')], [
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

  function toWorld(ev) {
    const r = dom.board.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) / r.width * WORLD_W,
      y: (ev.clientY - r.top) / r.height * WORLD_H
    };
  }

  function aimAt(ev) {
    const p = toWorld(ev);
    game.setAim(p.x, p.y);
  }

  function tryFire() {
    if (game.state.phase !== 'playing' || paused) return;
    game.fire();
  }

  dom.board.addEventListener('pointermove', aimAt);
  dom.board.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    Sfx.unlock();
    aimAt(ev);
    if (game.state.phase !== 'playing' || paused) return;
    firing = true;
    tryFire();
  });
  window.addEventListener('pointerup', () => { firing = false; });
  dom.board.addEventListener('pointercancel', () => { firing = false; });
  // 老式鼠标事件兜底
  dom.board.addEventListener('mousemove', aimAt);
  dom.board.addEventListener('mousedown', (ev) => {
    ev.preventDefault();
    Sfx.unlock();
    aimAt(ev);
    if (game.state.phase === 'playing' && !paused) { firing = true; tryFire(); }
  });
  window.addEventListener('mouseup', () => { firing = false; });
  // 触摸拖动时也持续更新瞄准
  dom.board.addEventListener('touchmove', (ev) => {
    if (ev.touches[0]) aimAt(ev.touches[0]);
  }, { passive: true });

  document.addEventListener('keydown', (ev) => {
    if (ev.code === 'KeyP' || ev.code === 'Escape') { togglePause(); return; }
    if (game.state.phase !== 'playing' || paused) return;
    if (ev.code === 'Digit1') game.selectWeapon('mg');
    else if (ev.code === 'Digit2') game.selectWeapon('rpg');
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
    dom.level.textContent = `第 ${s.level} 波`;
    dom.score.textContent = `⭐ ${s.score}`;
    dom.bunker.textContent = `🛡️ ${Math.max(0, s.bunkerHp)}`;
    dom.bunker.classList.toggle('warn', s.bunkerHp <= s.maxBunkerHp * 0.3);
    dom.remain.textContent = s.phase === 'playing' ? `🎯 剩余 ${game.enemiesRemaining()}` : '准备中';

    const ratio = s.heat / CFG.HEAT.max;
    dom.heatFill.style.width = `${Math.round(ratio * 100)}%`;
    dom.heatFill.classList.toggle('hot', s.overheated);
    dom.heatText.textContent = s.overheated ? '过热！' : '热量';
    dom.weapons.mg.classList.toggle('overheated', s.overheated);

    const infiniteRpg = !Number.isFinite(s.rockets);
    dom.rpgCount.textContent = infiniteRpg ? '无限' : `×${s.rockets}`;
    dom.weapons.rpg.classList.toggle('empty', !infiniteRpg && s.rockets <= 0);
    const w = D.WEAPONS.rpg;
    const cdRatio = s.weapon === 'rpg' && s.cdLeft > 0 ? Math.min(1, s.cdLeft / w.cooldown) : 0;
    dom.weapons.rpg.querySelector('.w-cd').style.transform = `scaleY(${cdRatio})`;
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
