(function () {
  'use strict';

  const D = window.YayaData;
  const E = window.YayaEngine;
  const M = window.YayaMap;
  const Save = window.YayaSave;
  const { el } = window.YayaMenu;
  const Sfx = window.Sfx;

  const STEP = 1 / 60;
  const MAX_STEPS = 5;
  const SHAKE_TIME = 0.35;
  const $ = (id) => document.getElementById(id);
  const dom = {
    gold: $('gold'), hp: $('hp'), wave: $('wave'), waves: $('waves'), start: $('start'), countdown: $('countdown'),
    speed: $('speed'), pause: $('pause'), mute: $('mute'), stage: $('stage'), canvas: $('board'), menu: $('menu'),
    toast: $('toast'), overlay: $('overlay'), ovTitle: $('ov-title'), ovBody: $('ov-body'), ovActions: $('ov-actions'),
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let save = Save.load(window.localStorage, D.LEVELS.length);
  let level = D.LEVELS[0];
  let game = null;
  let paused = true;
  let speed = 1;
  let shake = 0;
  let hover = null;
  let lastHud = '';
  let toastTimer = 0;

  const renderer = window.YayaRender.create(dom.canvas, { reducedMotion });
  const menu = window.YayaMenu.create(dom.menu, dom.stage, 12, 8, {
    build: (type, cell) => tryBuild(type, cell),
    upgrade: (t) => act(game.upgrade(t.id), () => Sfx.upgrade()),
    sell: (t) => act(game.sell(t.id), () => Sfx.sell()),
  });

  Sfx.setMuted(save.muted);

  function toast(msg) {
    dom.toast.textContent = msg;
    dom.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.remove('show'), 1400);
  }

  const REASONS = {
    gold: '金币不够', blocked: '这里不能建造', max: '已经满级啦', over: '本关已结束',
    not_versus: '仅对战模式可用', not_placeable: '无法放置该虫子',
    need_more_bugs: '需要先放置更多强力虫子才能召唤Boss',
  };

  function act(result, onOk) {
    if (result.ok) {
      onOk();
      menu.close();
    } else {
      Sfx.deny();
      toast(REASONS[result.reason] || '操作失败');
    }
    return result;
  }

  function tryBuild(type, cell) {
    if (paused) return toast('暂停中无法建造');
    act(game.build(type, cell.c, cell.r), () => Sfx.build());
  }

  function onEvent(type, d) {
    if (type === 'fire') Sfx.fire(d.tower.type);
    else if (type === 'kill') {
      Sfx.kill();
      renderer.burst(d.enemy.x, d.enemy.y, '#9be36b');
      renderer.text(d.enemy.x, d.enemy.y - 0.3, `+${d.gold}`);
    } else if (type === 'blast') Sfx.blast();
    else if (type === 'bite') {
      Sfx.bite();
      shake = SHAKE_TIME;
      renderer.burst(game.state.map.goal.c + 0.5, game.state.map.goal.r + 0.5, '#4fb66b', 10);
    } else if (type === 'clear') {
      Sfx.clear();
      renderer.burst(d.obstacle.x, d.obstacle.y, '#c7cbcf', 14);
      renderer.text(d.obstacle.x, d.obstacle.y, `+${d.gold}`);
      if (d.tower) toast(`发现了一座${D.TOWERS[d.tower.type].name}！`);
    } else if (type === 'wave') {
      Sfx.wave();
      toast(d.wave === d.total ? '最后一波！' : `第 ${d.wave} 波来了`);
    } else if (type === 'cleared') {
      toast(`第 ${d.wave} 波已清空，抓紧布防`);
    } else if (type === 'dash') {
      Sfx.dash();
      toast('甲虫王发怒了！');
    } else if (type === 'goldGen') {
      // Sunflower gold generation - subtle sound handled in audio
    } else if (type === 'summon') {
      Sfx.wave();
      toast(`${D.ENEMIES[d.boss.type].name}召唤了${D.ENEMIES[d.type].name}！`);
    } else if (type === 'placeBug') {
      Sfx.placeBug();
      const name = D.ENEMIES[d.type].name;
      toast(`放置了${name}！`);
      updateVersusPanel();
    } else if (type === 'penalty') {
      Sfx.penalty();
      shake = SHAKE_TIME;
      const name = D.TOWERS[d.tower.type].name;
      toast(`⚠️ 惩罚！${name}被摧毁了！`);
      renderer.burst(d.tower.x, d.tower.y, '#ff6b5a', 12);
    } else if (type === 'win') setTimeout(() => showResult(true), 600);
    else if (type === 'lose') setTimeout(() => showResult(false), 600);
  }

  function openOverlay(title, body, actions, kind = 'info') {
    dom.ovTitle.dataset.kind = kind;
    dom.ovTitle.textContent = title;
    dom.ovBody.replaceChildren(...body);
    dom.ovActions.replaceChildren(...actions.map(({ label, onClick, primary }) => {
      const b = el('button', primary ? 'btn btn-primary' : 'btn', label);
      b.type = 'button';
      b.addEventListener('click', () => {
        Sfx.unlock();
        onClick();
      });
      return b;
    }));
    dom.overlay.classList.add('show');
    const first = dom.overlay.querySelector('.btn-primary, .level-card:not([disabled]), .btn');
    if (first) first.focus();
  }

  function closeOverlay() {
    dom.overlay.classList.remove('show');
  }

  const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

  function showLevels() {
    paused = true;
    menu.close();
    const grid = el('div', 'level-grid');
    for (const lv of D.LEVELS) {
      const open = Save.isUnlocked(save, lv.id);
      const card = el('button', 'level-card');
      card.type = 'button';
      card.disabled = !open;
      card.append(el('span', 'level-no', String(lv.id)), el('span', 'level-name', lv.name),
        el('span', 'level-stars', open ? starText(save.best[lv.id] || 0) : '未解锁'));
      card.setAttribute('aria-label', `第 ${lv.id} 关 ${lv.name}${open ? '' : '，未解锁'}`);
      card.addEventListener('click', () => {
        Sfx.unlock();
        startLevel(lv);
      });
      grid.append(card);
    }
    const intro = el('p', 'ov-text', '害虫要来啃芽芽了！在小路边种下防御塔，撑过所有波次。');
    const total = el('p', 'ov-sub', `已获得 ${Save.totalStars(save)} / ${D.LEVELS.length * 3} 星`);
    openOverlay('芽芽保卫战', [intro, grid, total], []);
  }

  let versusPanel = null;
  let versusSelectedBug = null; // Currently selected bug type to place

  function createVersusPanel() {
    if (versusPanel) versusPanel.remove();
    if (!level.placeableBugs) return;
    versusPanel = el('div', 'versus-panel');
    const title = el('div', 'versus-title', '🐛 选择虫子');
    versusPanel.append(title);
    const hint = el('div', 'versus-hint', '选中后点击道路放置');
    hint.id = 'versus-hint';
    versusPanel.append(hint);
    const grid = el('div', 'versus-grid');
    for (const bug of level.placeableBugs) {
      const def = D.ENEMIES[bug.type];
      const btn = el('button', 'versus-btn');
      btn.type = 'button';
      btn.dataset.type = bug.type;
      const icon = el('span', 'versus-icon', def.boss ? '👑' : '🐛');
      const name = el('span', 'versus-name', def.name);
      const stats = el('span', 'versus-stats', `HP${def.hp}`);
      btn.append(icon, name, stats);
      btn.title = `${def.name} - HP:${def.hp} 速度:${def.speed}`;
      btn.addEventListener('click', () => {
        Sfx.unlock();
        selectVersusBug(bug.type, btn);
      });
      grid.append(btn);
    }
    versusPanel.append(grid);
    const info = el('div', 'versus-info');
    info.id = 'versus-info';
    versusPanel.append(info);
    dom.stage.append(versusPanel);
    updateVersusPanel();
  }

  function selectVersusBug(type, btn) {
    // Toggle selection
    const prevBtn = versusPanel?.querySelector('.versus-btn.selected');
    if (prevBtn) prevBtn.classList.remove('selected');
    if (versusSelectedBug === type) {
      versusSelectedBug = null;
      const hint = document.getElementById('versus-hint');
      if (hint) hint.textContent = '选中后点击道路放置';
      return;
    }
    // Check boss requirement
    const def = D.ENEMIES[type];
    if (def.boss && game.state.versusStrongBugCount < (level.minStrongBugsBeforeBoss || 5)) {
      toast(REASONS.need_more_bugs);
      Sfx.deny();
      return;
    }
    versusSelectedBug = type;
    if (btn) btn.classList.add('selected');
    const hint = document.getElementById('versus-hint');
    if (hint) hint.textContent = `👆 点击道路放置${def.name}`;
    // Pause game when selecting a bug
    if (!paused) {
      paused = true;
      toast('已暂停 - 请点击道路放置虫子');
    }
  }

  function updateVersusPanel() {
    if (!versusPanel || !game) return;
    const s = game.state;
    const info = document.getElementById('versus-info');
    if (!info) return;
    // Update button disabled states (only boss requirement, no gold check)
    const btns = versusPanel.querySelectorAll('.versus-btn');
    for (const btn of btns) {
      const type = btn.dataset.type;
      const def = D.ENEMIES[type];
      const bossReady = !def.boss || s.versusStrongBugCount >= (level.minStrongBugsBeforeBoss || 5);
      btn.disabled = !bossReady;
      if (def.boss && !bossReady) {
        btn.title = `${def.name} - 需要再放置${(level.minStrongBugsBeforeBoss || 5) - s.versusStrongBugCount}只强力虫子`;
      } else {
        btn.title = `${def.name} - HP:${def.hp} 速度:${def.speed}`;
      }
    }
    // Update info text
    const penaltyLeft = Math.max(0, Math.ceil((level.penaltyInterval || 20) - s.versusPenaltyTimer));
    const strongNeeded = Math.max(0, (level.minStrongBugsBeforeBoss || 5) - s.versusStrongBugCount);
    let text = `已放虫: ${s.versusBugsPlaced} | 强力虫: ${s.versusStrongBugCount}`;
    if (strongNeeded > 0) text += ` | 还需${strongNeeded}只强力虫才能放Boss`;
    if (s.versusBossPlaced) {
      const surviveLeft = Math.max(0, Math.ceil((level.winAfterBossTime || 30) - (s.time - s.versusBossTime)));
      text = `🏆 Boss已放置！坚守${surviveLeft}秒即可胜利`;
    } else {
      text += ` | ⚠️ ${penaltyLeft}秒后惩罚`;
    }
    info.textContent = text;
  }

  function removeVersusPanel() {
    if (versusPanel) {
      versusPanel.remove();
      versusPanel = null;
    }
  }

  function startLevel(lv) {
    level = lv;
    game = E.createEngine(lv, { onEvent });
    renderer.setMap(game.state.map);
    menu.close();
    hover = null;
    shake = 0;
    lastHud = '';
    paused = false;
    closeOverlay();
    removeVersusPanel();
    if (lv.mode === 'versus') {
      createVersusPanel();
      toast(`第 ${lv.id} 关 · ${lv.name} (对战模式)`);
    } else {
      toast(`第 ${lv.id} 关 · ${lv.name}`);
    }
  }

  function showPause() {
    if (!game || game.state.status === 'won' || game.state.status === 'lost') return;
    paused = true;
    menu.close();
    openOverlay('暂停中', [el('p', 'ov-text', `第 ${level.id} 关 · ${level.name}`)], [
      { label: '继续', primary: true, onClick: resume },
      { label: '重新开始', onClick: () => startLevel(level) },
      { label: '选择关卡', onClick: showLevels },
    ], 'pause');
  }

  function resume() {
    paused = false;
    closeOverlay();
  }

  function showResult(won) {
    paused = true;
    menu.close();
    const next = D.LEVELS.find((l) => l.id === level.id + 1);
    if (!won) {
      Sfx.lose();
      openOverlay('芽芽被啃光了', [el('p', 'ov-text', '换个布局再试一次吧。')], [
        { label: '再试一次', primary: true, onClick: () => startLevel(level) },
        { label: '选择关卡', onClick: showLevels },
      ]);
      return;
    }
    Sfx.win();
    const stars = game.state.stars;
    save = Save.record(save, level.id, stars);
    Save.save(window.localStorage, save);
    const body = [el('p', 'big-stars', starText(stars)), el('p', 'ov-text', `芽芽还剩 ${game.state.hp} 点生命`)];
    if (!next) body.push(el('p', 'ov-sub', '全部关卡已通关，菜园安全啦！'));
    openOverlay('守住啦！', body, [
      ...(next ? [{ label: '下一关', primary: true, onClick: () => startLevel(next) }] : []),
      { label: '再玩一次', primary: !next, onClick: () => startLevel(level) },
      { label: '选择关卡', onClick: showLevels },
    ]);
  }

  function toCell(ev) {
    const rect = dom.canvas.getBoundingClientRect();
    const map = game.state.map;
    const x = ((ev.clientX - rect.left) / rect.width) * map.cols;
    const y = ((ev.clientY - rect.top) / rect.height) * map.rows;
    return { x, y, c: Math.floor(x), r: Math.floor(y) };
  }

  function onBoardClick(ev) {
    if (!game || dom.overlay.classList.contains('show')) return;
    Sfx.unlock();

    // Versus mode: place selected bug on the road
    if (versusSelectedBug && game.isVersus()) {
      const p = toCell(ev);
      // Find nearest point on path
      const pathDist = nearestPathDist(p.x, p.y);
      if (pathDist !== null) {
        const result = game.placeBug(versusSelectedBug, pathDist);
        if (result.ok) {
          Sfx.placeBug();
          const def = D.ENEMIES[versusSelectedBug];
          toast(`放置了${def.name}！`);
          renderer.burst(p.x, p.y, '#ff9f43', 8);
          // Deselect and resume
          versusSelectedBug = null;
          const prevBtn = versusPanel?.querySelector('.versus-btn.selected');
          if (prevBtn) prevBtn.classList.remove('selected');
          const hint = document.getElementById('versus-hint');
          if (hint) hint.textContent = '选中后点击道路放置';
          paused = false;
          updateVersusPanel();
        } else {
          Sfx.deny();
          toast(REASONS[result.reason] || '放置失败');
        }
      } else {
        toast('请点击道路上的位置');
        Sfx.deny();
      }
      return;
    }

    if (menu.mode) {
      menu.close();
      return;
    }
    const p = toCell(ev);
    const tower = game.towerAt(p.c, p.r);
    if (tower) {
      menu.openTower(tower, game.upgradeCost(tower), game.sellValue(tower));
      return;
    }
    const target = game.enemyNear(p.x, p.y, 0.55) || game.obstacleAt(p.c, p.r);
    if (target) {
      const f = game.setFocus(target);
      toast(f ? '集火目标已标记' : '已取消集火');
      return;
    }
    if (game.canBuildAt(p.c, p.r)) menu.openBuild(p.c, p.r);
  }

  // Find the nearest distance along the path for a given world coordinate
  function nearestPathDist(x, y) {
    if (!game) return null;
    const path = game.state.path;
    let bestD = null;
    let bestDist = Infinity;
    // Sample path at fine intervals
    for (let d = 0; d <= path.length; d += 0.25) {
      const p = M.pointAt(path, d);
      const dist = Math.hypot(p.x - x, p.y - y);
      if (dist < bestDist) {
        bestDist = dist;
        bestD = d;
      }
    }
    // Only accept clicks reasonably close to the path (within ~1 cell)
    return bestDist <= 1.0 ? bestD : null;
  }

  function onKey(ev) {
    if (ev.repeat || !game) return;
    const overlayOpen = dom.overlay.classList.contains('show');
    if (ev.key === 'Escape') {
      if (menu.mode) menu.close();
      else if (overlayOpen && dom.ovTitle.dataset.kind === 'pause') resume();
      else if (!overlayOpen) showPause();
      return;
    }
    if (overlayOpen) return;
    if (ev.code === 'Space') {
      ev.preventDefault();
      showPause();
    } else if (ev.key === 'f' || ev.key === 'F') toggleSpeed();
    else if (menu.mode === 'build' && /^[1-5]$/.test(ev.key)) tryBuild(D.TOWER_ORDER[Number(ev.key) - 1], menu.cell);
  }

  function toggleSpeed() {
    speed = speed === 1 ? 2 : 1;
    dom.speed.textContent = `${speed}×`;
    dom.speed.setAttribute('aria-pressed', String(speed === 2));
  }

  function toggleMute() {
    Sfx.unlock();
    save = { ...save, muted: !save.muted };
    Sfx.setMuted(save.muted);
    Save.save(window.localStorage, save);
    dom.mute.setAttribute('aria-pressed', String(save.muted));
  }

  function updateHud() {
    const s = game.state;
    const isVs = s.mode === 'versus';
    const prep = s.status === 'prep';
    const left = Math.max(0, Math.ceil(s.nextWaveAt - s.time));
    const key = [s.gold, s.hp, s.wave, s.totalWaves, prep, left, s.versusBugsPlaced, s.versusPenaltyTimer].join('|');
    if (key === lastHud) return;
    lastHud = key;
    dom.gold.textContent = s.gold;
    dom.hp.textContent = s.hp;
    if (isVs) {
      dom.wave.textContent = 'VS';
      dom.waves.textContent = '';
      dom.start.hidden = true;
      dom.countdown.textContent = '';
    } else {
      dom.wave.textContent = s.wave;
      dom.waves.textContent = s.totalWaves;
      dom.start.hidden = !prep;
      dom.countdown.textContent = prep ? `${left}s` : '';
    }
    dom.hp.closest('.stat').classList.toggle('low', s.hp <= 4);
    // Update versus panel buttons
    if (isVs) updateVersusPanel();
  }

  let last = 0;
  let acc = 0;
  function frame(now) {
    const real = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    if (game) {
      if (!paused) {
        acc += real * speed;
        let steps = 0;
        while (acc >= STEP && steps < MAX_STEPS * speed) {
          game.tick(STEP);
          acc -= STEP;
          steps++;
        }
        if (steps >= MAX_STEPS * speed) acc = 0;
        renderer.update(real);
        shake = Math.max(0, shake - real);
      }
      updateHud();
      menu.refresh(game.state.gold, paused);
      const view = { cell: menu.mode === 'build' ? menu.cell : hover, shake: shake / SHAKE_TIME, rangeOf: menu.tower };
      if (view.cell) view.cellOk = game.canBuildAt(view.cell.c, view.cell.r);
      renderer.draw(game.state, view, now / 1000);
    }
    requestAnimationFrame(frame);
  }

  dom.canvas.addEventListener('click', onBoardClick);
  dom.canvas.addEventListener('pointermove', (ev) => {
    if (!game || ev.pointerType !== 'mouse') return;
    const p = toCell(ev);
    // In versus mode with bug selected, show crosshair cursor on path
    if (versusSelectedBug && game.isVersus()) {
      const pathDist = nearestPathDist(p.x, p.y);
      dom.canvas.style.cursor = pathDist !== null ? 'crosshair' : 'not-allowed';
      hover = null;
      return;
    }
    hover = game.canBuildAt(p.c, p.r) ? { c: p.c, r: p.r } : null;
    dom.canvas.style.cursor = hover || game.towerAt(p.c, p.r) || game.obstacleAt(p.c, p.r) ? 'pointer' : 'default';
  });
  dom.canvas.addEventListener('pointerleave', () => { hover = null; });
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !paused) showPause();
  });
  window.addEventListener('resize', () => {
    renderer.resize();
    menu.close();
    if (versusPanel) updateVersusPanel();
  });
  dom.start.addEventListener('click', () => {
    Sfx.unlock();
    const bonus = game.startNow();
    if (bonus > 0) toast(`提前开战 +${bonus} 金币`);
  });
  dom.speed.addEventListener('click', toggleSpeed);
  dom.pause.addEventListener('click', showPause);
  dom.mute.addEventListener('click', toggleMute);
  dom.mute.setAttribute('aria-pressed', String(save.muted));

  game = E.createEngine(level, { onEvent: () => {} });
  renderer.setMap(game.state.map);
  showLevels();
  requestAnimationFrame(frame);
})();
