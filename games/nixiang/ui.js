(function () {
  'use strict';

  const D = window.NXData;
  const E = window.NXEngine;
  const Save = window.NXSave;
  const Sfx = window.NXSfx;
  const $ = (id) => document.getElementById(id);

  const dom = {
    board: $('board'), boardWrap: $('board-wrap'), overlay: $('overlay'),
    ovTitle: $('ov-title'), ovBody: $('ov-body'), ovActions: $('ov-actions'),
    level: $('hud-level'), name: $('hud-name'), steps: $('hud-steps'), par: $('hud-par'),
    toast: $('toast'), btnPause: $('btn-pause'), btnMute: $('btn-mute'), btnFlip: $('btn-flip'),
    grab: $('btn-grab'), touchZone: document.querySelector('.touch-zone')
  };

  let save = Save.load(window.localStorage);
  let game = null;
  let levelId = 1;
  let inMenu = true;
  let grabbing = false;
  let toastTimer = 0;
  let repeatTimer = 0;

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = window.NXRender.create(dom.board);
  renderer.setReduced(reducedMotion);
  Sfx.setMuted(save.muted);
  dom.btnMute.textContent = save.muted ? '🔇' : '🔊';
  document.body.classList.toggle('lefthand', !!save.lefthand);
  dom.btnFlip.classList.toggle('flip-on', !!save.lefthand);

  const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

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
  function closeOverlay() { dom.overlay.classList.remove('show'); }

  // ---------------- 引擎事件 ----------------
  function onEvent(type, d) {
    if (type === 'walk') Sfx.step();
    else if (type === 'push') Sfx.push();
    else if (type === 'pull') {
      const box = game.state.boxes.find(b => b.id === d.id);
      (box && box.kind === 'iron') ? Sfx.iron() : Sfx.pull();
    } else if (type === 'exit') { Sfx.exit(); renderer.addExit(d.x, d.y); }
    else if (type === 'crack') { Sfx.crack(); renderer.addCrack(d.x, d.y); }
    else if (type === 'denied') Sfx.denied();
    else if (type === 'undo') Sfx.undo();
    else if (type === 'win') setTimeout(showResult, 600);
  }

  // ---------------- 菜单与流程 ----------------
  function showHome() {
    inMenu = true;
    const guide = el('div', 'controls-guide');
    [['🕹️ 方向键', '键盘只支持方向键移动（不支持 WASD）；手机用屏幕方向键或滑动'],
     ['✊ 空格 / 抓', '按住抓取贴在身后的箱子，再按方向把它倒拉出来'],
     ['↩︎ Z 撤销', '无限撤销，走错随时一步步退回'],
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
        el('span', 'level-name', open ? lv.name : '未解锁'),
        el('span', 'level-stars', open ? '★'.repeat(star) + '☆'.repeat(3 - star) : '')
      );
      if (open) card.addEventListener('click', () => startLevel(lv.id));
      grid.append(card);
    }

    openOverlay('📦 逆向推箱子', [
      el('p', 'ov-text', '箱子一开始就卡在仓库死角里。绕到箱子正面、抓住拉环倒退着把它拖出来，送上绿色传送带即运走。铁箱推不动只能拉，小心单向门和一踩就塌的裂纹砖。'),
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
    game = E.createGame({ onEvent });
    game.startLevel(id);
    game.begin();
    inMenu = false;
    grabbing = false;
    dom.grab.classList.remove('active');
    renderer.clearFx();
    closeOverlay();
    const s = game.state;
    dom.boardWrap.style.aspectRatio = `${s.w} / ${s.h}`;
    renderer.resize();
    toast(s.par ? `第 ${id} 关 · ${D.LEVELS[id - 1].name}` : '');
  }

  function showResult() {
    if (!game || game.state.level !== levelId) return;
    inMenu = true;
    const s = game.state;
    Sfx.win();
    save = Save.recordWin(save, levelId, s.stars);
    Save.save(window.localStorage, save);
    const isLast = levelId >= D.LEVELS.length;
    const body = [
      el('p', 'result-title', '🎉 全部运走了！'),
      el('div', 'result-stars', '★'.repeat(s.stars) + '☆'.repeat(3 - s.stars)),
      el('p', 'ov-sub', `用时 ${s.steps} 步　三星线 ${s.par} 步`)
    ];
    if (isLast) body.push(el('p', 'ov-text', '十关全部通关，仓库总管非你莫属！'));
    openOverlay('通关', body, [
      ...(!isLast
        ? [{ label: '下一关', primary: true, onClick: () => startLevel(levelId + 1) }]
        : [{ label: '再玩一次', primary: true, onClick: () => startLevel(1) }]),
      { label: '重玩本关', onClick: () => startLevel(levelId) },
      { label: '回主菜单', onClick: showHome }
    ]);
  }

  function doReset() {
    if (!game || game.state.phase !== 'playing') return;
    game.retry();
    renderer.clearFx();
    closeOverlay();
    inMenu = false;
    toast('已重置本关');
  }

  function togglePause() {
    if (inMenu || !game || game.state.phase !== 'playing') return;
    inMenu = true;
    openOverlay('已暂停', [el('p', 'ov-text', '休息一下，箱子都还在原地等你。')], [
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

  function toggleFlip() {
    save.lefthand = !save.lefthand;
    document.body.classList.toggle('lefthand', save.lefthand);
    dom.btnFlip.classList.toggle('flip-on', save.lefthand);
    Save.save(window.localStorage, save);
    toast(save.lefthand ? '已换为左手方向键' : '已换为右手方向键');
  }

  // ---------------- 动作 ----------------
  function doMove(name) {
    const v = DIRV[name];
    if (!v || !game || inMenu || game.state.phase !== 'playing') return;
    game.move(v[0], v[1], grabbing);
  }

  // 键盘：仅方向键，明确不绑定 WASD
  document.addEventListener('keydown', (ev) => {
    if (ev.code === 'KeyP' || ev.code === 'Escape') { togglePause(); return; }
    if (ev.code === 'KeyZ') { if (!inMenu && game) game.undo(); return; }
    if (ev.code === 'KeyR') { doReset(); return; }
    if (ev.code === 'Space') { ev.preventDefault(); grabbing = true; dom.grab.classList.add('active'); return; }
    const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
    const name = map[ev.code];
    if (name) { ev.preventDefault(); if (!ev.repeat) doMove(name); }
  });
  document.addEventListener('keyup', (ev) => {
    if (ev.code === 'Space') { grabbing = false; dom.grab.classList.remove('active'); }
  });

  // 触屏方向键：点按走一步，长按连续走
  document.querySelectorAll('.dpad .t-btn').forEach((btn) => {
    const name = btn.dataset.dir;
    const start = (ev) => {
      ev.preventDefault();
      Sfx.unlock();
      doMove(name);
      clearInterval(repeatTimer);
      repeatTimer = setInterval(() => doMove(name), 200);
    };
    const stop = () => clearInterval(repeatTimer);
    btn.addEventListener('pointerdown', start);
    btn.addEventListener('pointerup', stop);
    btn.addEventListener('pointercancel', stop);
    btn.addEventListener('pointerleave', stop);
  });

  // 抓取键：按住
  dom.grab.addEventListener('pointerdown', (ev) => {
    ev.preventDefault(); Sfx.unlock();
    grabbing = true; dom.grab.classList.add('active');
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) =>
    dom.grab.addEventListener(t, () => { grabbing = false; dom.grab.classList.remove('active'); }));

  $('btn-undo-t').addEventListener('pointerdown', (ev) => { ev.preventDefault(); Sfx.unlock(); if (game) game.undo(); });
  $('btn-reset-t').addEventListener('pointerdown', (ev) => { ev.preventDefault(); Sfx.unlock(); doReset(); });

  // 棋盘滑动兜底
  let touchStart = null;
  dom.board.addEventListener('touchstart', (ev) => {
    Sfx.unlock();
    const t = ev.touches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  dom.board.addEventListener('touchend', (ev) => {
    if (!touchStart) return;
    const t = ev.changedTouches[0];
    const dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    doMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  }, { passive: true });

  dom.btnPause.addEventListener('click', togglePause);
  dom.btnMute.addEventListener('click', toggleMute);
  dom.btnFlip.addEventListener('click', toggleFlip);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { grabbing = false; dom.grab.classList.remove('active'); clearInterval(repeatTimer); }
  });
  window.addEventListener('resize', () => renderer.resize());

  function updateHud() {
    if (!game) return;
    const s = game.state;
    const cfg = D.LEVELS[s.level - 1];
    dom.level.textContent = `第 ${s.level} 关`;
    dom.name.textContent = cfg.name;
    dom.steps.textContent = `步数 ${s.steps}`;
    dom.par.textContent = `三星 ≤${s.par}`;
  }

  let last = 0;
  function frame(now) {
    const time = now / 1000;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (game) {
      updateHud();
      renderer.draw(game.state, time, grabbing, inMenu ? 0 : dt);
    }
    requestAnimationFrame(frame);
  }

  showHome();
  renderer.resize();
  requestAnimationFrame(frame);
})();
