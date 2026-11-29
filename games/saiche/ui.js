(function () {
  'use strict';

  const D = window.SCData;
  const E = window.SCEngine;
  const Save = window.SCSave;
  const Sfx = window.SCSfx;

  const STEP = 1 / 60;
  const MAX_STEPS = 5;
  const $ = (id) => document.getElementById(id);
  const dom = {
    board: $('board'), overlay: $('overlay'), ovTitle: $('ov-title'), ovBody: $('ov-body'), ovActions: $('ov-actions'),
    level: $('hud-level'), rank: $('hud-rank'), speed: $('hud-speed'),
    progressFill: $('progress-fill'), boostFill: $('boost-fill'), boostLabel: $('boost-label'), boostHud: $('boost-hud'),
    effectHud: $('effect-hud'), countdownBig: $('countdown-big'), toast: $('toast'),
    rankDots: $('rank-dots'), btnPause: $('btn-pause'), btnMute: $('btn-mute')
  };

  let save = Save.load(window.localStorage);
  let game = E.createGame({ onEvent });
  let levelId = 1;
  let panel = null;               // home | select | pause | result | null
  let paused = false;
  let inMenu = true;
  let lastCountSec = 0;
  let dotMap = new Map();
  let toastTimer = 0;
  const keys = { left: false, right: false, boost: false };

  const renderer = window.SCRender.create(dom.board);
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
    if (type === 'selectTimeout') toast(`超时，默认 ${d.carNo} 号车`);
    else if (type === 'carChosen') {
      save.lastCar = d.carNo;
      Save.save(window.localStorage, save);
      lastCountSec = 0;
    } else if (type === 'raceStart') {
      Sfx.go();
      dom.countdownBig.textContent = 'GO!';
      dom.countdownBig.hidden = false;
      dom.countdownBig.classList.add('go');
      setTimeout(() => { dom.countdownBig.hidden = true; dom.countdownBig.classList.remove('go'); }, 700);
    } else if (type === 'boost') Sfx.boost();
    else if (type === 'pickup') {
      if (d.type === 'fast') { Sfx.fast(); toast('🟢 加速带！提速 10 秒'); }
      else { Sfx.slow(); toast('🔴 减速带！减速 10 秒'); }
    } else if (type === 'blocked') Sfx.blocked();
    else if (type === 'shield') { Sfx.shield(); toast('🛡️ 护盾抵消了减速带'); }
    else if (type === 'result') setTimeout(() => showResult(d), 900);
  }

  // ---------------- 主菜单 ----------------
  function showHome() {
    inMenu = true;
    paused = false;
    panel = 'home';
    const guide = el('div', 'controls-guide');
    [['← →', '左右变道（不能后退，并行车辆会挡住你）'],
     ['空格', '氮气加速 5 秒，冷却 15 秒'],
     ['🏁', '第一个冲过终点才能进入下一关']].forEach(([k, v]) => {
      const row = el('div', 'guide-row');
      row.append(el('kbd', 'guide-key', k), el('span', 'guide-desc', v));
      guide.append(row);
    });

    const grid = el('div', 'level-grid');
    for (const lv of D.LEVELS) {
      const open = lv.id <= save.unlocked;
      const card = el('button', 'level-card' + (save.cleared[lv.id] ? ' cleared' : ''));
      card.type = 'button';
      card.disabled = !open;
      card.append(el('span', 'level-no', open ? String(lv.id) : '🔒'),
                  el('span', 'level-name', open ? `第 ${lv.id} 关` : '未解锁'),
                  el('span', 'level-flag', save.cleared[lv.id] ? '🏆 已夺冠' : ''));
      if (open) card.addEventListener('click', () => startLevel(lv.id));
      grid.append(card);
    }

    const body = [
      el('p', 'ov-text', '10 辆赛车、10 关角逐。选好心仪座驾，在弯道与车流中抢占第一个冲线的位置！'),
      guide, grid
    ];
    openOverlay('🏎️ 赛车风云', body, [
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

  // ---------------- 选车 ----------------
  function statPct(v) {
    return Math.max(45, Math.min(100, Math.round((v - 0.95) / 0.09 * 100)));
  }

  function showSelect() {
    panel = 'select';
    const tip = el('p', 'ov-sub', `20 秒内未选择，默认使用 ${save.lastCar} 号车`);
    const timerWrap = el('div', 'select-timer');
    const timerFill = el('div', 'select-timer-fill');
    timerWrap.append(timerFill);

    const grid = el('div', 'car-grid');
    D.CARS.forEach((c) => {
      const card = el('button', 'car-card' + (c.no === save.lastCar ? ' selected' : ''));
      card.type = 'button';
      card.dataset.no = c.no;
      const thumb = el('span', 'car-thumb');
      thumb.style.background = c.color;
      thumb.textContent = c.no;
      const name = el('span', 'car-name', `${c.no}号 ${c.name}`);
      const stats = el('span', 'car-stats');
      [['极速', c.top], ['加速', c.accel], ['操控', c.handling]].forEach(([label, v]) => {
        const line = el('span', 'stat-line');
        line.append(el('i', 'stat-label', label), (() => {
          const bar = el('i', 'stat-bar');
          bar.append(el('i', 'stat-bar-fill'));
          bar.firstChild.style.width = statPct(v) + '%';
          return bar;
        })());
        stats.append(line);
      });
      card.append(thumb, name, stats);
      card.addEventListener('click', () => game.chooseCar(c.no));
      grid.append(card);
    });

    openOverlay(`第 ${levelId} 关 · 选择你的赛车`, [tip, timerWrap, grid], [
      { label: `直接使用 ${save.lastCar} 号车`, primary: true, onClick: () => game.chooseCar(save.lastCar) }
    ]);
  }

  // ---------------- 结算与暂停 ----------------
  function showResult(d) {
    panel = 'result';
    inMenu = true;
    const body = [];
    if (d.result === 'win') {
      save = Save.recordWin(save, levelId);
      Save.save(window.localStorage, save);
      body.push(el('p', 'result-rank', `🏆 第 ${d.rank} 名冲线！用时 ${game.state.raceTime.toFixed(1)} 秒`));
      const up = D.UPGRADES[levelId];
      if (up) {
        const reward = el('div', 'reward-card');
        reward.append(el('strong', null, '🆕 通关奖励：' + up.title), el('span', null, up.desc));
        body.push(reward);
      }
      if (levelId >= 10) body.push(el('p', 'ov-text', '🎉 恭喜包揽十关冠军，你就是车神！'));
      openOverlay(d.rank === 1 ? '夺冠！' : '完赛', body, [
        ...(levelId < 10 ? [{ label: '下一关', primary: true, onClick: () => startLevel(levelId + 1) }] :
          [{ label: '再玩一次', primary: true, onClick: retryRace }]),
        { label: '回主菜单', onClick: showHome }
      ]);
    } else {
      body.push(el('p', 'result-rank', `本次第 ${d.rank} 名，冠军已被对手抢走`));
      body.push(el('p', 'ov-sub', '提示：抓住氮气时机，利用加速带、避开减速带，卡住内线超车。'));
      openOverlay('与冠军失之交臂', body, [
        { label: '再试一次', primary: true, onClick: retryRace },
        { label: '回主菜单', onClick: showHome }
      ]);
    }
  }

  function retryRace() {
    game.retry();
    inMenu = false;
    paused = false;
    lastCountSec = 0;
    closeOverlay();
  }

  function startLevel(id) {
    levelId = id;
    game = E.createGame({ onEvent });
    game.startLevel(id, save.lastCar || 1);
    inMenu = false;
    paused = false;
    dotMap = new Map();
    renderer.resize();
    showSelect();
  }

  function togglePause() {
    if (!game || game.state.phase !== 'racing') return;
    paused = !paused;
    if (!paused) { closeOverlay(); return; }
    panel = 'pause';
    openOverlay('已暂停', [el('p', 'ov-text', '比赛暂停中')], [
      { label: '继续比赛', primary: true, onClick: togglePause },
      { label: '重新开始', onClick: retryRace },
      { label: '回主菜单', onClick: showHome }
    ]);
  }

  // ---------------- HUD ----------------
  function collectInput() {
    return { left: keys.left, right: keys.right, boost: keys.boost };
  }

  function ensureDots() {
    if (dotMap.size) return;
    game.state.cars.forEach((c) => {
      const dot = el('span', 'rank-dot' + (c.isPlayer ? ' me' : ''));
      dot.style.background = c.color;
      dot.textContent = c.isPlayer ? '你' : c.no;
      dom.rankDots.append(dot);
      dotMap.set(c.no, dot);
    });
  }

  function updateHud() {
    const s = game.state;
    dom.level.textContent = `第 ${s.level} 关`;
    if (!game.player) return;
    const p = game.player;
    ensureDots();

    if (s.phase === 'select' && panel === 'select') {
      const fill = dom.ovBody.querySelector('.select-timer-fill');
      if (fill) fill.style.width = (s.selectTimer / D.CFG.SELECT_TIME * 100) + '%';
    }
    if (panel === 'select' && s.phase !== 'select') closeOverlay();

    // 发车倒计时
    if (s.phase === 'countdown') {
      const sec = Math.ceil(s.countdown - 0.2);
      dom.countdownBig.hidden = false;
      dom.countdownBig.classList.remove('go');
      dom.countdownBig.textContent = sec > 0 ? String(sec) : '';
      if (sec !== lastCountSec && sec > 0) { Sfx.tick(); lastCountSec = sec; }
    } else if (s.phase === 'racing') {
      dom.countdownBig.hidden = true;
    }

    const rank = game.currentRankOf(p);
    dom.rank.textContent = `名次 ${rank}/10`;
    dom.speed.textContent = Math.round(p.speed * 0.72) + ' km/h';
    dom.progressFill.style.width = Math.min(100, p.y / D.CFG.TRACK_LENGTH * 100) + '%';

    // 氮气状态
    dom.boostHud.classList.toggle('on', p.boost.active);
    if (p.boost.active) {
      dom.boostFill.style.width = (p.boost.t / s.params.boostDuration * 100) + '%';
      dom.boostLabel.textContent = '氮气喷射中';
    } else if (p.boost.cooldown > 0) {
      dom.boostFill.style.width = ((1 - p.boost.cooldown / s.params.boostCooldown) * 100) + '%';
      dom.boostLabel.textContent = `冷却 ${p.boost.cooldown.toFixed(1)}s`;
    } else {
      dom.boostFill.style.width = '100%';
      dom.boostLabel.textContent = '氮气就绪';
    }

    // 效果状态
    const fx = [];
    if (p.effect.type === 'fast') fx.push(`🟢 加速 ${p.effect.t.toFixed(0)}s`);
    if (p.effect.type === 'slow') fx.push(`🔴 减速 ${p.effect.t.toFixed(0)}s`);
    if (p.dashT > 0) fx.push(`⚡ 起步冲刺 ${p.dashT.toFixed(0)}s`);
    dom.effectHud.textContent = fx.join('　');

    // 迷你排名
    game.rankings().forEach(r => {
      const dot = dotMap.get(r.no);
      if (dot) dot.style.top = ((1 - r.progress) * 100) + '%';
    });
  }

  // ---------------- 输入 ----------------
  document.addEventListener('keydown', (ev) => {
    if (ev.code === 'ArrowLeft') { keys.left = true; ev.preventDefault(); }
    else if (ev.code === 'ArrowRight') { keys.right = true; ev.preventDefault(); }
    else if (ev.code === 'Space') { keys.boost = true; ev.preventDefault(); }
    else if (ev.code === 'KeyP' || ev.code === 'Escape') togglePause();
  });
  document.addEventListener('keyup', (ev) => {
    if (ev.code === 'ArrowLeft') keys.left = false;
    else if (ev.code === 'ArrowRight') keys.right = false;
    else if (ev.code === 'Space') keys.boost = false;
  });

  function bindHold(id, key) {
    const node = $(id);
    const on = (ev) => { ev.preventDefault(); Sfx.unlock(); keys[key] = true; };
    const off = (ev) => { ev.preventDefault(); keys[key] = false; };
    node.addEventListener('pointerdown', on);
    node.addEventListener('pointerup', off);
    node.addEventListener('pointerleave', off);
    node.addEventListener('pointercancel', off);
  }
  bindHold('touch-left', 'left');
  bindHold('touch-right', 'right');
  bindHold('touch-boost', 'boost');

  dom.btnPause.addEventListener('click', togglePause);
  dom.btnMute.addEventListener('click', toggleMute);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game && game.state.phase === 'racing' && !paused) togglePause();
  });
  window.addEventListener('resize', () => renderer.resize());

  // ---------------- 主循环 ----------------
  let last = 0, acc = 0;
  function frame(now) {
    const real = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    if (game && !paused && !inMenu) {
      acc += real;
      let steps = 0;
      while (acc >= STEP && steps < MAX_STEPS) {
        game.tick(STEP, collectInput());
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
  renderer.resize();
  requestAnimationFrame(frame);
})();
