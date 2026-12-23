(function () {
  'use strict';

  const D = window.GBData;
  const E = window.GBEngine;
  const Save = window.GBSave;
  const Sfx = window.GBSfx;
  const CFG = D.CFG;

  const STEP = 1 / 60;
  const MAX_STEPS = 5;
  const $ = (id) => document.getElementById(id);
  const dom = {
    board: $('board'), overlay: $('overlay'), ovTitle: $('ov-title'), ovBody: $('ov-body'),
    ovActions: $('ov-actions'), hint: $('hint'), toast: $('toast'),
    round: $('hud-round'), balls: $('hud-balls'), score: $('hud-score'), best: $('hud-best'),
    btnPause: $('btn-pause'), btnMute: $('btn-mute'), btnHome: $('btn-home')
  };

  let save = Save.load(window.localStorage);
  let game = E.createGame({ onEvent });
  let panel = null;
  let paused = false;
  let inMenu = true;
  let dragging = false;
  let hintTimer = 0;
  let toastTimer = 0;

  const renderer = window.GBRender.create(dom.board);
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
    toastTimer = setTimeout(() => dom.toast.classList.remove('show'), 1400);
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

  function showHint() {
    clearTimeout(hintTimer);
    dom.hint.classList.add('show');
    hintTimer = setTimeout(() => dom.hint.classList.remove('show'), 3200);
  }

  // ---------------- 事件 ----------------
  function onEvent(type, d) {
    if (type === 'launch') Sfx.launch();
    else if (type === 'wall') Sfx.wall();
    else if (type === 'hit') Sfx.hit();
    else if (type === 'break' && !d.silent) Sfx.break();
    else if (type === 'pickup' && d.kind === 'ball') {
      Sfx.pickup();
      toast('绿牌 +1：小球数量永久增加');
    } else if (type === 'laser') {
      Sfx.laser();
      toast(`⚡ 激光十字清除 ${d.count} 个图形`);
    } else if (type === 'bomb') {
      Sfx.bomb();
      toast(`💣 炸弹爆破清除 ${d.count} 个图形`);
    } else if (type === 'turn') Sfx.turn();
    else if (type === 'over') {
      Sfx.over();
      setTimeout(showResult, 750);
    }
  }

  // ---------------- 菜单与流程 ----------------
  function showHome() {
    inMenu = true;
    paused = false;
    panel = 'home';

    const guide = el('div', 'guide');
    [
      ['🎯', '<b>拖动瞄准，松手发射</b><p>虚线会预测两次墙面反弹，小球恒速飞行、撞到图形数字减一</p>'],
      ['🟢', '<b>绿牌 +1 球</b><p>击中后永久增加每回合发射的小球数量，多多弹射</p>'],
      ['⚡', '<b>激光与炸弹</b><p>红牌触发横竖整排激光，灰牌炸掉周围 3×3 范围</p>'],
      ['🚧', '<b>警戒线</b><p>每回合图形整体下移一格，任意图形压过警戒线即游戏结束</p>']
    ].forEach(([icon, html]) => {
      const row = el('div', 'guide-row');
      row.append(el('span', 'guide-icon', icon));
      const box = el('div', '');
      box.innerHTML = html;
      row.append(box);
      guide.append(row);
    });

    openOverlay('🔷 几何弹球', [
      el('p', 'ov-sub', '物理弹射 × 数字消除，无尽街机挑战'),
      guide,
      el('p', 'ov-sub', `历史最高：${save.bestScore} 分　|　最远：第 ${save.bestRound} 回合`)
    ], [
      { label: '开始游戏', primary: true, onClick: startGame },
      { label: save.muted ? '🔇 取消静音' : '🔊 静音', onClick: toggleMute }
    ]);
  }

  function startGame() {
    game.restart();
    inMenu = false;
    paused = false;
    closeOverlay();
    renderer.resize();
    showHint();
  }

  function showResult() {
    if (game.state.phase !== 'gameover') return;
    inMenu = true;
    panel = 'result';
    const r = game.state.result;
    const rec = Save.recordResult(save, r);
    save = rec.data;
    Save.save(window.localStorage, save);

    const stats = el('div', 'ov-stats');
    const stat1 = el('div', 'ov-stat');
    stat1.append(el('b', '', String(r.round)), el('span', '', '坚持回合'));
    const stat2 = el('div', 'ov-stat');
    stat2.append(el('b', '', String(r.score)), el('span', '', '本局得分'));
    const stat3 = el('div', 'ov-stat');
    stat3.append(el('b', '', String(save.bestScore)), el('span', '', '历史最高'));
    stats.append(stat1, stat2, stat3);

    const body = [el('p', 'result-title', '图形压过警戒线！'), stats];
    if (rec.isRecord) body.push(el('p', 'ov-record', '🏆 刷新纪录！'));

    openOverlay('游戏结束', body, [
      { label: '再来一局', primary: true, onClick: startGame },
      { label: '回主菜单', onClick: showHome }
    ]);
  }

  function togglePause() {
    if (inMenu || (game.state.phase !== 'aiming' && game.state.phase !== 'shooting')) return;
    paused = !paused;
    if (!paused) { closeOverlay(); return; }
    panel = 'pause';
    openOverlay('已暂停', [el('p', 'ov-sub', '深呼吸，调整下一发角度')], [
      { label: '继续游戏', primary: true, onClick: togglePause },
      { label: '重新开始', onClick: startGame },
      { label: '回主菜单', onClick: showHome }
    ]);
  }

  function toggleMute() {
    save.muted = !save.muted;
    Sfx.setMuted(save.muted);
    Save.save(window.localStorage, save);
    dom.btnMute.textContent = save.muted ? '🔇' : '🔊';
    if (panel === 'home') showHome();
  }

  // ---------------- 指针输入 ----------------
  function toWorld(ev) {
    const r = dom.board.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) / r.width * CFG.W,
      y: (ev.clientY - r.top) / r.height * CFG.H
    };
  }

  dom.board.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    Sfx.unlock();
    if (paused || inMenu || game.state.phase !== 'aiming') return;
    dragging = true;
    dom.board.setPointerCapture && dom.board.setPointerCapture(ev.pointerId);
    const p = toWorld(ev);
    game.setAimPoint(p.x, p.y);
  });

  dom.board.addEventListener('pointermove', (ev) => {
    if (!dragging) return;
    const p = toWorld(ev);
    game.setAimPoint(p.x, p.y);
  });

  function release(ev) {
    if (!dragging) return;
    dragging = false;
    if (paused || inMenu || game.state.phase !== 'aiming') return;
    if (ev) ev.preventDefault();
    game.launch();
  }
  dom.board.addEventListener('pointerup', release);
  dom.board.addEventListener('pointercancel', () => { dragging = false; });

  document.addEventListener('keydown', (ev) => {
    if (ev.code === 'KeyP' || ev.code === 'Escape') togglePause();
    else if (ev.code === 'KeyM') toggleMute();
    else if (ev.code === 'KeyR' && !inMenu) startGame();
  });

  dom.btnPause.addEventListener('click', () => { Sfx.unlock(); togglePause(); });
  dom.btnMute.addEventListener('click', () => { Sfx.unlock(); toggleMute(); });
  dom.btnHome.addEventListener('click', () => { Sfx.unlock(); showHome(); });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !inMenu && !paused) togglePause();
  });
  window.addEventListener('resize', () => renderer.resize());

  // ---------------- HUD 与主循环 ----------------
  function updateHud() {
    const s = game.state;
    dom.round.textContent = `回合 ${s.round}`;
    dom.balls.textContent = `● ${s.ballCount}`;
    dom.score.textContent = `分数 ${s.score}`;
    dom.best.textContent = `最高 ${Math.max(save.bestScore, s.score)}`;
  }

  let last = 0, acc = 0;
  function frame(now) {
    const real = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    if (!paused && !inMenu) {
      acc += real;
      let steps = 0;
      while (acc >= STEP && steps < MAX_STEPS) {
        game.tick(STEP);
        acc -= STEP;
        steps++;
      }
      if (steps >= MAX_STEPS) acc = 0;
    }
    updateHud();
    renderer.draw(game.state, now / 1000);
    requestAnimationFrame(frame);
  }

  showHome();
  renderer.resize();
  requestAnimationFrame(frame);
})();
