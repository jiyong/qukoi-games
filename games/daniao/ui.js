(function () {
  'use strict';

  const D = window.DNData;
  const E = window.DNEngine;
  const Save = window.DNSave;
  const Sfx = window.DNSfx;
  const CFG = D.CFG;
  const WORLD = CFG.WORLD;
  const LAUNCH = CFG.LAUNCH;

  const STEP = 1 / 60;
  const MAX_STEPS = 5;
  const $ = (id) => document.getElementById(id);
  const dom = {
    board: $('board'), overlay: $('overlay'), ovTitle: $('ov-title'), ovBody: $('ov-body'), ovActions: $('ov-actions'),
    level: $('hud-level'), coins: $('hud-coins'), base: $('hud-base'), remain: $('hud-remain'),
    dock: $('dock'), toast: $('toast'),
    btnShop: $('btn-shop'), btnPause: $('btn-pause'), btnMute: $('btn-mute')
  };

  const ICON = { wood: '🪵', stone: '🪨', iron: '⚙️', steel: '🔩', crystal: '💎' };
  const TRAIT_TEXT = {
    light: '轻便·装填冷却更短', heavy: '重击·满级带溅射', stun: '击晕·让鸟停顿',
    pierce: '穿透·一发穿多鸟', crit: '暴击·双倍伤害'
  };
  const PLACE_REASON = {
    coins: '金币不够，再打几只鸟攒一攒',
    zone: '迷你炮只能放在下方草地区域',
    gap: '离其他迷你炮太近了',
    base: '不能挡住营地',
    cap: '本关迷你炮已达上限（6 座）',
    notMaxLevel: '该方块升到满级后才能部署迷你炮'
  };

  let save = Save.load(window.localStorage, D);
  let game = E.createGame({ rng: Math.random, onEvent });
  let levelId = 1;
  let panel = null;
  let paused = false;
  let shopOpen = false;
  let inMenu = true;
  let placingType = null;
  let hover = null;
  let toastTimer = 0;

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = window.DNRender.create(dom.board);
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

  function findBird(id) { return game.state.birds.find(b => b.id === id); }
  function fx(p) { renderer.addEffect(p); }

  // ---------------- 引擎事件 → 音效与粒子 ----------------
  function onEvent(type, d) {
    if (type === 'buy') Sfx.buy();
    else if (type === 'upgrade') Sfx.upgrade();
    else if (type === 'place') {
      Sfx.place();
      fx({ kind: 'ring', x: d.x, y: d.y, r: 30, color: '#4ade80', max: 0.5 });
    }
    else if (type === 'fire') Sfx.launch();
    else if (type === 'turretFire') Sfx.turret();
    else if (type === 'dive') {
      Sfx.dive();
      const b = findBird(d.id);
      if (b) fx({ kind: 'ring', x: b.x, y: b.y, r: b.radius + 10, color: '#fb923c', max: 0.55 });
    }
    else if (type === 'hit') {
      Sfx.hit();
      const b = findBird(d.id);
      if (b) fx({ kind: 'ring', x: b.x, y: b.y, r: b.radius + 8, color: d.splash ? '#fca5a5' : '#fef08a', max: 0.3 });
    }
    else if (type === 'crit') {
      Sfx.crit();
      const b = findBird(d.id);
      if (b) fx({ kind: 'text', x: b.x, y: b.y - 18, text: '暴击!', color: '#fde047', size: 22, max: 0.7 });
    }
    else if (type === 'stun') {
      Sfx.stun();
      const b = findBird(d.id);
      if (b) fx({ kind: 'star', x: b.x, y: b.y - b.radius - 6, r: 7, color: '#fde047', max: 0.8 });
    }
    else if (type === 'kill') {
      Sfx.kill();
      const b = findBird(d.id);
      const pos = b || { x: WORLD / 2, y: 200 };
      fx({ kind: 'text', x: pos.x, y: pos.y - 10, text: `+${d.reward}`, color: '#fbbf24', size: 18, max: 0.8 });
      for (let i = 0; i < 6; i++) {
        fx({
          kind: 'dot', x: pos.x, y: pos.y, r: 4,
          color: '#fde68a', max: 0.5,
          vx: (Math.random() - 0.5) * 120, vy: -40 - Math.random() * 80
        });
      }
    }
    else if (type === 'breach') {
      Sfx.breach();
      fx({ kind: 'ring', x: CFG.BASE.x, y: CFG.BASE.y, r: 70, color: '#ef4444', max: 0.5 });
      toast('⚠️ 有鸟冲进营地，基地受损！');
    }
    else if (type === 'result') setTimeout(() => showResult(d), 700);
  }

  // ---------------- 菜单与关卡流程 ----------------
  function showHome() {
    inMenu = true; paused = false; shopOpen = false; placingType = null;
    panel = 'home';
    renderer.setReticle({ visible: false });
    renderer.setPlacement({ visible: false });
    dom.board.classList.remove('placing');

    const guide = el('div', 'controls-guide');
    [['点击射击', '鼠标/手指点哪里，方块就直线飞到哪里，弹丸自动装填、永不消失'],
     ['🛒 方块', '每类方块买一次永久拥有，之后只用金币升级伤害与特性'],
     ['迷你炮', '方块升满 3 级后可在草地部署迷你炮，自动锁敌直射，每关限 6 座'],
     ['🏰 营地', '鸟在高空巡航后俯冲突袭，漏防撞营地扣血，清空鸟群即过关']].forEach(([k, v]) => {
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

    openOverlay('🪨 方块打鸟', [
      el('p', 'ov-text', '点击战场指挥方块直飞目标，击落高空巡航、俯冲营地的鸟群！5 关递进，解锁木、石、铁、钢、晶钻五类方块。'),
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
    if (shopOpen) renderShop();
  }

  function startLevel(id) {
    levelId = id;
    game = E.createGame({ rng: Math.random, onEvent });
    game.startLevel(id, { coins: save.coins, inventory: save.inventory });
    inMenu = false; paused = false; shopOpen = false; placingType = null;
    dockSig = '';
    dom.board.classList.remove('placing');
    closeOverlay();
    renderer.resize();
    showBrief();
  }

  function showBrief() {
    panel = 'brief';
    const lv = D.LEVELS[levelId - 1];
    const unlockNote = levelId > 1
      ? el('p', 'ov-sub', `本关新解锁：${ICON[D.BLOCKS[levelId - 1].id]} ${D.BLOCKS[levelId - 1].name}（${TRAIT_TEXT[D.BLOCKS[levelId - 1].trait]}）`)
      : el('p', 'ov-sub', '初始没有方块，先用拨款买一个木块，再点击战场射击。');
    openOverlay(`第 ${levelId} 关`, [
      el('p', 'ov-sub', `来袭鸟群：${D.levelBrief(lv)}`),
      el('p', 'ov-sub', `本关拨款 🪙 ${lv.budget}（金币与方块跨关保留，当前持有 🪙 ${save.coins}）`),
      unlockNote
    ], [
      {
        label: '开始布阵', primary: true, onClick: () => {
          game.begin(); closeOverlay(); openShop(true);
        }
      }
    ]);
  }

  function showResult(d) {
    panel = 'result';
    inMenu = true; shopOpen = false; placingType = null;
    const body = [];
    if (d.result === 'win') {
      Sfx.win();
      const profile = game.toProfile();
      save = Save.recordWin(save, levelId, D.LEVELS.length, profile);
      Save.save(window.localStorage, save);
      body.push(el('p', 'result-title', '🎯 鸟群全部击落！'));
      body.push(el('p', 'ov-sub',
        `击杀：麻雀 ${game.state.kills.sparrow} · 喜鹊 ${game.state.kills.magpie} · 鹰 ${game.state.kills.eagle}　|　剩余营地血量 ${game.state.baseHp}`));
      body.push(el('p', 'ov-sub', `结余金币 🪙 ${game.state.coins} 已带入下一关`));
      const isLast = levelId >= D.LEVELS.length;
      if (isLast) body.push(el('p', 'ov-text', '🎉 五关通关，鹰王也被你打下来了！'));
      openOverlay('过关成功', body, [
        ...(!isLast ? [{ label: '下一关', primary: true, onClick: () => startLevel(levelId + 1) }]
          : [{ label: '再玩一次', primary: true, onClick: () => startLevel(1) }]),
        { label: '回主菜单', onClick: showHome }
      ]);
    } else {
      Sfx.lose();
      body.push(el('p', 'result-title lose', '💥 营地被鸟群冲破了！'));
      body.push(el('p', 'ov-sub', '提示：在鸟巡航俯冲前就点射拦截，升级方块提升伤害，满级后多部署几座迷你炮帮忙防守。'));
      openOverlay('防守失败', body, [
        { label: '再试一次', primary: true, onClick: retry },
        { label: '回主菜单', onClick: showHome }
      ]);
    }
  }

  function retry() {
    game.retry();
    inMenu = false; paused = false; shopOpen = false; placingType = null;
    dockSig = '';
    dom.board.classList.remove('placing');
    renderer.setPlacement({ visible: false });
    closeOverlay();
    showBrief();
  }

  function cancelPlacing() {
    if (!placingType) return;
    placingType = null;
    dom.board.classList.remove('placing');
    renderer.setPlacement({ visible: false });
    toast('已取消部署');
  }

  function togglePause() {
    if (inMenu || shopOpen || game.state.phase !== 'playing') return;
    paused = !paused;
    if (!paused) { closeOverlay(); return; }
    placingType = null;
    dom.board.classList.remove('placing');
    renderer.setPlacement({ visible: false });
    panel = 'pause';
    openOverlay('已暂停', [el('p', 'ov-text', '战斗暂停中')], [
      { label: '继续', primary: true, onClick: togglePause },
      { label: '重新开始', onClick: retry },
      { label: '回主菜单', onClick: showHome }
    ]);
  }

  // ---------------- 商店：购买 / 升级 / 部署 三态 ----------------
  function blockStatsLine(stats) {
    const p = el('p', 'shop-stats');
    p.innerHTML = `伤害 <b>${stats.damage}</b>　特性：${TRAIT_TEXT[stats.trait]}`;
    return p;
  }

  function openShop(first) {
    if (game.state.phase !== 'playing' && !first) return;
    shopOpen = true;
    panel = 'shop';
    renderShop();
  }

  function startPlace(type) {
    placingType = type;
    shopOpen = false;
    closeOverlay();
    dom.board.classList.add('placing');
    toast('点击草地放置迷你炮，右键或 Esc 取消');
    if (hover) paintPlacement(hover);
  }

  function renderShop() {
    const s = game.state;
    const section = el('div', 'shop-section');
    section.append(el('h3', 'shop-h', '方块补给（买一次永久拥有，不会损毁）'));
    for (const def of D.BLOCKS.filter(b => b.unlock <= levelId)) {
      const owned = s.inventory.find(i => i.type === def.id);
      const stats = D.blockStats(def.id, owned ? owned.level : 1);
      const row = el('div', 'shop-row');
      const info = el('div', 'shop-info');
      info.append(el('span', 'shop-name',
        `${ICON[def.id]} ${def.name}${owned ? ` Lv.${owned.level}` : ''}`), blockStatsLine(stats));
      const btn = el('button', 'btn shop-btn');
      btn.type = 'button';

      if (!owned) {
        btn.textContent = `🪙 ${def.price} 购买`;
        btn.disabled = s.coins < def.price;
        btn.addEventListener('click', () => {
          Sfx.unlock();
          if (game.buyBlock(def.id)) { Sfx.buy(); renderShop(); renderDock(); }
          else toast('金币不足');
        });
      } else if (owned.level < D.MAX_LEVEL) {
        btn.textContent = `🪙 ${stats.upgradeCost} 升至 Lv.${owned.level + 1}`;
        btn.disabled = s.coins < stats.upgradeCost;
        btn.addEventListener('click', () => {
          Sfx.unlock();
          if (game.upgradeBlock(def.id)) { Sfx.upgrade(); renderShop(); renderDock(); }
          else toast('金币不足');
        });
      } else {
        btn.textContent = `🪙 ${def.turretPrice} 部署迷你炮`;
        btn.disabled = s.coins < def.turretPrice || s.turrets.length >= CFG.TURRET.maxPerLevel;
        btn.addEventListener('click', () => {
          Sfx.unlock(); Sfx.click();
          if (s.turrets.length >= CFG.TURRET.maxPerLevel) { toast('本关迷你炮已达上限'); return; }
          if (s.coins < def.turretPrice) { toast('金币不足'); return; }
          startPlace(def.id);
        });
      }
      row.append(info, btn);
      section.append(row);
    }

    const turretLine = el('p', 'ov-sub',
      `本关迷你炮：${s.turrets.length}/${CFG.TURRET.maxPerLevel}（仅本关有效，不随关卡保留）`);
    const coinsLine = el('p', 'ov-sub', `当前金币：🪙 ${s.coins}`);
    openOverlay(`🛒 补给商店（第 ${levelId} 关）`, [coinsLine, turretLine, section], [
      { label: '关闭并出战', primary: true, onClick: closeShop }
    ]);
  }

  function closeShop() {
    shopOpen = false;
    closeOverlay();
  }

  dom.btnShop.addEventListener('click', () => { Sfx.unlock(); openShop(); });

  // ---------------- 已拥有方块条（切换手持类型） ----------------
  let dockSig = '';
  function renderDock() {
    const s = game.state;
    const sig = JSON.stringify({
      ph: s.phase, f: !!s.shot, a: s.activeType,
      inv: s.inventory.map(i => [i.type, i.level])
    });
    if (sig === dockSig) return;
    dockSig = sig;
    dom.dock.replaceChildren();
    const ordered = D.BLOCKS.filter(b => s.inventory.some(i => i.type === b.id));
    ordered.forEach((def, idx) => {
      const item = s.inventory.find(i => i.type === def.id);
      const btn = el('button', 'dock-btn');
      btn.type = 'button';
      btn.disabled = !!s.shot || s.phase !== 'playing';
      if (s.activeType === def.id) btn.classList.add('selected');
      btn.innerHTML =
        `<span class="dock-icon">${ICON[def.id]}</span>` +
        `<span class="dock-meta"><b>${def.name}</b><small>Lv.${item.level}${s.shot && s.activeType === def.id ? ' · 装填中' : ''}</small></span>` +
        `<span class="dock-key">${idx + 1}</span>`;
      btn.addEventListener('click', () => {
        Sfx.unlock(); Sfx.click();
        game.selectBlock(def.id);
        renderDock();
      });
      dom.dock.append(btn);
    });
    if (!ordered.length) {
      dom.dock.append(el('span', 'dock-empty', '还没有方块，点右上 🛒 商店买一个'));
    }
  }

  // ---------------- 鼠标点射与地面放置 ----------------
  function toWorld(ev) {
    const r = dom.board.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) / r.width * WORLD,
      y: (ev.clientY - r.top) / r.height * WORLD
    };
  }

  function paintReticle(p) {
    const s = game.state;
    const visible = s.phase === 'playing' && !s.shot && !!s.activeType && !placingType;
    renderer.setReticle({ visible, from: { x: LAUNCH.x, y: LAUNCH.y - 20 }, to: p });
  }

  function paintPlacement(p) {
    if (!placingType) { renderer.setPlacement({ visible: false }); return; }
    const check = game.canPlace(placingType, p.x, p.y);
    renderer.setPlacement({ visible: true, x: p.x, y: p.y, ok: check.ok });
  }

  dom.board.addEventListener('pointermove', (ev) => {
    const p = toWorld(ev);
    hover = p;
    if (placingType) paintPlacement(p);
    else if (!shopOpen && !paused) paintReticle(p);
  });

  dom.board.addEventListener('pointerleave', () => {
    hover = null;
    renderer.setReticle({ visible: false });
    renderer.setPlacement({ visible: false });
  });

  dom.board.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    Sfx.unlock();
    const s = game.state;
    if (s.phase !== 'playing' || shopOpen || paused) return;
    const p = toWorld(ev);

    if (placingType) {
      const check = game.canPlace(placingType, p.x, p.y);
      if (!check.ok) { toast(PLACE_REASON[check.reason] || '这里不能放置'); return; }
      const type = placingType;
      if (game.placeTurret(type, p.x, p.y)) {
        placingType = null;
        dom.board.classList.remove('placing');
        renderer.setPlacement({ visible: false });
        renderShopDataRefresh();
      }
      return;
    }

    if (!s.activeType) { toast('先去商店买一个方块'); return; }
    game.fire(p.x, p.y);   // 冷却中/在飞时引擎静默拒绝，避免高频提示
  });

  // 部署后若商店关着无需重建；保留函数便于后续扩展刷新 HUD 之外的状态
  function renderShopDataRefresh() { renderDock(); }

  dom.board.addEventListener('contextmenu', (ev) => {
    if (placingType) { ev.preventDefault(); cancelPlacing(); }
  });

  // ---------------- 键盘 ----------------
  document.addEventListener('keydown', (ev) => {
    if (ev.code === 'Escape' && placingType) { cancelPlacing(); return; }
    if (ev.code === 'KeyP' || ev.code === 'Escape') togglePause();
    else if (ev.code === 'KeyB') { if (!shopOpen) openShop(); else closeShop(); }
    else if (/^Digit[1-9]$/.test(ev.code)) {
      const n = Number(ev.code.slice(5)) - 1;
      const ordered = D.BLOCKS.filter(b => game.state.inventory.some(i => i.type === b.id));
      const def = ordered[n];
      if (def) { game.selectBlock(def.id); renderDock(); }
    }
  });

  dom.btnPause.addEventListener('click', togglePause);
  dom.btnMute.addEventListener('click', toggleMute);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state.phase === 'playing' && !paused && !shopOpen) togglePause();
  });
  window.addEventListener('resize', () => renderer.resize());

  // ---------------- HUD ----------------
  function updateHud() {
    const s = game.state;
    dom.level.textContent = `第 ${s.level} 关`;
    dom.coins.textContent = `🪙 ${s.coins}`;
    dom.base.textContent = `🏰 ${Math.max(0, Math.round(s.baseHp))}`;
    dom.base.classList.toggle('warn', s.baseHp <= 30);
    if (s.phase === 'playing') dom.remain.textContent = `🐦 剩余 ${game.birdsRemaining()}`;
    else dom.remain.textContent = s.phase === 'done' ? '—' : '准备中';
    dom.btnShop.disabled = s.phase !== 'playing';
  }

  // ---------------- 主循环 ----------------
  let last = 0, acc = 0;
  function frame(now) {
    const real = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    const frozen = inMenu || paused || shopOpen;
    if (!frozen) {
      acc += real;
      let steps = 0;
      while (acc >= STEP && steps < MAX_STEPS) {
        game.tick(STEP);
        acc -= STEP; steps += 1;
      }
      if (steps >= MAX_STEPS) acc = 0;
      if (game.state.phase === 'done') {
        inMenu = true;
        renderer.setReticle({ visible: false });
        renderer.setPlacement({ visible: false });
      }
    }
    updateHud();
    renderDock();
    if (hover && !shopOpen && !paused) {
      if (placingType) paintPlacement(hover);
      else paintReticle(hover);
    }
    renderer.draw(game.state, now / 1000, frozen ? 0 : real);
    requestAnimationFrame(frame);
  }

  showHome();
  renderer.resize();
  requestAnimationFrame(frame);
})();
