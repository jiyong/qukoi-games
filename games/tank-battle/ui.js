(function () {
  'use strict';

  const D = window.TBData;
  const E = window.TBEngine;
  const Save = window.TBSave;
  const Sfx = window.TBSfx;
  const $ = (id) => document.getElementById(id);

  const dom = {
    stage: document.querySelector('.stage'),
    board: $('board'), boardWrap: $('board-wrap'), overlay: $('overlay'),
    ovTitle: $('ov-title'), ovBody: $('ov-body'), ovActions: $('ov-actions'),
    level: $('hud-level'), name: $('hud-name'), hp: $('hud-hp'), power: $('hud-power'),
    remain: $('hud-remain'), ultFill: $('ult-fill'), ultMeter: $('ult-meter'),
    ultBtn: $('btn-ult-t'), fireBtn: $('btn-fire-t'),
    toast: $('toast'), btnPause: $('btn-pause'), btnMute: $('btn-mute'), btnFlip: $('btn-flip')
  };

  let save = Save.load(window.localStorage);
  let game = E.createGame({ rng: Math.random, onEvent });
  let levelId = 1;
  let inMenu = true;
  let toastTimer = 0;
  const dirStack = [];

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = window.TBRender.create(dom.board);
  renderer.setReduced(reducedMotion);
  Sfx.setMuted(save.muted);
  dom.btnMute.textContent = save.muted ? '🔇' : '🔊';
  document.body.classList.toggle('lefthand', !!save.lefthand);
  dom.btnFlip.classList.toggle('flip-on', !!save.lefthand);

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
    dom.ovActions.replaceChildren(...(actions || []).map(({ label, onClick, primary }) => {
      const b = el('button', primary ? 'btn btn-primary' : 'btn', label);
      b.type = 'button';
      b.addEventListener('click', () => { Sfx.unlock(); Sfx.click(); onClick(); });
      return b;
    }));
    dom.overlay.classList.add('show');
  }
  function closeOverlay() { dom.overlay.classList.remove('show'); }

  // ---------------- 引擎事件 → 音效与粒子 ----------------
  function onEvent(type, d) {
    const fx = (p) => renderer.addEffect(p);
    const burst = (x, y, color, n, p) => renderer.burst(x, y, color, n, p);
    if (type === 'fire') {
      if (d.laser) Sfx.laser(); else Sfx.fire();
      fx({ kind: 'ring', x: d.x, y: d.y, r: 12, color: d.laser ? '#67e8f9' : '#fde047', max: 0.16 });
    } else if (type === 'enemyFire') {
      Sfx.enemyFire();
    } else if (type === 'explode') {
      Sfx.explode();
      fx({ kind: 'ring', x: d.x, y: d.y, r: d.r, color: '#fb923c', max: 0.55 });
      burst(d.x, d.y, '#f97316', 12, 180);
      burst(d.x, d.y, '#fde047', 7, 130);
    } else if (type === 'hit') {
      Sfx.hit();
      fx({ kind: 'ring', x: d.x, y: d.y, r: 15, color: '#e7e5e4', max: 0.2 });
    } else if (type === 'kill') {
      Sfx.explode();
      fx({ kind: 'text', x: d.x, y: d.y - 12, text: `+${d.reward}`, color: '#fbbf24', size: d.boss ? 22 : 14, max: 0.9 });
      burst(d.x, d.y, '#d6d3d1', d.boss ? 22 : 7, d.boss ? 200 : 110);
    } else if (type === 'hurt') {
      Sfx.hurt();
    } else if (type === 'tileHit') {
      Sfx.brick();
      burst(d.x * 48 + 24, d.y * 48 + 24, '#c2410c', 9, 130);
    } else if (type === 'steelBreak') {
      Sfx.steel();
      burst(d.x * 48 + 24, d.y * 48 + 24, '#cbd5e1', 8, 120);
    } else if (type === 'shieldBlock') {
      Sfx.steel();
      toast('基地护盾挡下一击');
    } else if (type === 'drop') {
      // 道具落地轻提示
    } else if (type === 'powerup') {
      if (d.kind === 'power') { Sfx.power(); toast(`主炮升级 L${d.power}`); }
      else if (d.kind === 'shield') { Sfx.shield(); toast('基地护盾 15 秒'); }
      else if (d.kind === 'emp') { Sfx.emp(); toast('EMP 生效，敌军定身 6 秒'); }
      else if (d.kind === 'nuke') { Sfx.ult(); toast('☢ 核爆清场！'); }
    } else if (type === 'heal') {
      Sfx.pickup();
    } else if (type === 'ult') {
      Sfx.ult();
      toast('💥 全屏轰炸！');
    } else if (type === 'laserWarn') {
      Sfx.laserWarn();
      toast('⚠ 激光蓄力，离开十字线！');
    } else if (type === 'laserFire') {
      Sfx.laserFire();
    } else if (type === 'buff') {
      Sfx.power();
    } else if (type === 'result') {
      window.setTimeout(() => showResult(d), 600);
    }
  }

  // ---------------- 菜单与流程 ----------------
  function showHome() {
    inMenu = true;
    const guide = el('div', 'controls-guide');
    [['🕹️ 方向键', '右手方向键或左下方向盘移动，炮口始终朝向行进方向（不支持 WASD）'],
     ['🔥 Z / 空格连发', '左手按 Z（或空格）、触屏按右下开火键连发，双发、T 型、穿甲激光逐级解锁'],
     ['💥 X / Enter 大招', '击毁敌坦积攒能量，满 100 按 X（或 Enter）释放全屏轰炸；触屏点左下大招键'],
     ['🛡️ 保卫鹰徽', '装甲耗尽或基地被毁即失败，砖墙可拆、钢板只有穿甲弹能破']].forEach(([k, v]) => {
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
        el('span', 'level-stars', open ? '★'.repeat(star) + '☆'.repeat(3 - star) : ''),
        el('span', 'level-boss', open && lv.boss ? 'Boss 战' : '')
      );
      if (open) card.addEventListener('click', () => startLevel(lv.id, true));
      grid.append(card);
    }

    openOverlay('🚜 坦克大作战', [
      el('p', 'ov-text', '经典俯视角坦克巷战。突进、卡位、拆墙、闪避，在红砖钢板与草丛冰原之间击溃六类敌坦与双 Boss，守护身后的鹰徽基地。通关可在三张强化卡中三选一，打造你的钢铁洪流。'),
      el('p', 'ov-sub', `已解锁 ${save.unlocked} / ${D.LEVELS.length} 关`),
      guide, grid
    ], [
      { label: save.unlocked > 1 ? `继续第 ${save.unlocked} 关` : '开始第 1 关', primary: true,
        onClick: () => startLevel(Math.min(save.unlocked, D.LEVELS.length), true) },
      { label: save.muted ? '🔇 取消静音' : '🔊 静音', onClick: toggleMute }
    ]);
  }

  function startLevel(id, fromMenu) {
    levelId = id;
    if (id === 1 && fromMenu) {
      game = E.createGame({ rng: Math.random, onEvent });
      game.startRun();
    } else {
      game.startLevel(id);
    }
    inMenu = true;
    dirStack.length = 0;
    game.setFiring(false);
    renderer.clearFx();
    closeOverlay();
    layoutBoard();
    renderer.resize();
    showBrief();
  }

  function showBrief() {
    inMenu = true;
    const lv = D.LEVELS[levelId - 1];
    const tips = {
      1: '新手提示：砖墙要两发才能打通，跟着掩体推进，别让敌人绕到基地侧面。',
      2: '草丛会遮挡双方视线，藏在草里伏击，但敌人也会隐身接近。',
      3: '钢板普通炮弹打不碎，绕开它们推进；水域挡坦克却挡不住炮弹。',
      4: 'Boss 双管巨无霸正面装甲免疫，绕到侧后攻击，小心它召唤的侦察吉普坦。',
      5: '冰面松开方向键也会打滑，提前减速；红桶子弹一打就炸，可借它清场。',
      6: '自爆工兵车冲到身边就殉爆，优先点杀，别被堵在水洼边。',
      7: '精英坦克火力凶猛，利用钢板隔弹，攒好大招再硬冲。',
      8: '末日堡垒四向激光有 1.5 秒预警虚线，立刻离开十字线，再集火核心。'
    };
    openOverlay(`第 ${levelId} 关 · ${lv.title}`, [
      el('p', 'ov-sub', `本关敌军 ${lv.queue.length} 辆${lv.boss ? ' + Boss' : ''}，同屏最多 ${lv.maxActive} 辆`),
      el('p', 'ov-sub', tips[levelId])
    ], [
      { label: '出击', primary: true, onClick: () => { game.begin(); inMenu = false; closeOverlay(); } }
    ]);
  }

  function showResult(d) {
    inMenu = true;
    game.setFiring(false);
    const s = game.state;
    const isLast = levelId >= D.LEVELS.length;

    if (d.result === 'win') {
      Sfx.win();
      const stars = Save.starsFor(s.player.hp, s.player.maxHp);
      save = Save.recordWin(save, levelId, stars);
      Save.save(window.localStorage, save);

      // 中间关：先三选一 Buff
      if (s.buffChoices.length === 3) {
        const body = [
          el('p', 'result-title', '🎖️ 阵地拿下！'),
          el('div', 'result-stars', '★'.repeat(stars) + '☆'.repeat(3 - stars)),
          el('p', 'ov-sub', `得分 ${s.score}　|　残余装甲 ${s.player.hp}/${s.player.maxHp}　|　选择一张战场强化`)
        ];
        const grid = el('div', 'buff-grid');
        s.buffChoices.forEach((id) => {
          const def = D.BUFFS.find(b => b.id === id);
          const card = el('button', 'buff-card');
          card.type = 'button';
          const icon = { rapid: '⚡', armor: '🛡', heal: '❤', turbo: '🔩', shell: '💢', power: '🔥' }[id] || '⭐';
          card.append(el('span', 'buff-icon', icon),
            el('span', 'buff-name', def.name),
            el('span', 'buff-desc', def.desc));
          card.addEventListener('click', () => {
            Sfx.unlock(); Sfx.power();
            game.chooseBuff(id);
            showResultActionsWin(stars, isLast);
          });
          grid.append(card);
        });
        body.push(grid);
        openOverlay('关卡通关', body, []);
        return;
      }
      showResultActionsWin(stars, isLast);
    } else {
      Sfx.lose();
      const reason = d.reason === 'baseDown' ? '鹰徽基地被摧毁了！' : '你的坦克被击毁了！';
      openOverlay('守卫失败', [
        el('p', 'result-title lose', `💥 ${reason}`),
        el('p', 'ov-sub', '提示：利用砖墙卡位、优先点杀自爆车与迫击炮，大招别舍不得用。')
      ], [
        { label: '再试一次', primary: true, onClick: retry },
        { label: '回主菜单', onClick: showHome }
      ]);
    }
  }

  function showResultActionsWin(stars, isLast) {
    const s = game.state;
    const body = [
      el('p', 'result-title', '🎖️ 阵地拿下！'),
      el('div', 'result-stars', '★'.repeat(stars) + '☆'.repeat(3 - stars)),
      el('p', 'ov-sub', `得分 ${s.score}　|　残余装甲 ${s.player.hp}/${s.player.maxHp}`)
    ];
    if (isLast) body.push(el('p', 'ov-text', '🎉 八关连战告捷，末日堡垒化为废铁，鹰徽不倒！'));
    openOverlay('关卡通关', body, [
      ...(!isLast
        ? [{ label: '下一关', primary: true, onClick: () => startLevel(levelId + 1, false) }]
        : [{ label: '再玩一次', primary: true, onClick: () => startLevel(1, true) }]),
      { label: '重玩本关', onClick: retry },
      { label: '回主菜单', onClick: showHome }
    ]);
  }

  function retry() {
    game.retryLevel();
    inMenu = true;
    dirStack.length = 0;
    game.setFiring(false);
    renderer.clearFx();
    closeOverlay();
    showBrief();
  }

  function togglePause() {
    if (inMenu || !game || game.state.phase !== 'playing') return;
    inMenu = true;
    game.pause();
    openOverlay('已暂停', [el('p', 'ov-text', '战场暂停，呼吸口新鲜空气再上。')], [
      { label: '继续', primary: true, onClick: () => { game.resume(); inMenu = false; closeOverlay(); } },
      { label: '重新开始', onClick: retry },
      { label: '回主菜单', onClick: showHome }
    ]);
  }

  function toggleMute() {
    save.muted = !save.muted;
    Sfx.setMuted(save.muted);
    Save.save(window.localStorage, save);
    dom.btnMute.textContent = save.muted ? '🔇' : '🔊';
    if (inMenu && dom.overlay.classList.contains('show')) showHome();
  }

  function toggleFlip() {
    save.lefthand = !save.lefthand;
    document.body.classList.toggle('lefthand', save.lefthand);
    dom.btnFlip.classList.toggle('flip-on', save.lefthand);
    Save.save(window.localStorage, save);
    toast(save.lefthand ? '已换为左手布局' : '已换为右手布局');
  }

  function doUlt() {
    Sfx.unlock();
    if (game.state.phase === 'playing' && game.ult()) { /* 事件负责音效 */ }
    else Sfx.denied();
  }

  // ---------------- 键盘 ----------------
  const KEY_DIR = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  document.addEventListener('keydown', (ev) => {
    if (ev.code === 'KeyP' || ev.code === 'Escape') { togglePause(); return; }
    if (ev.code === 'KeyR') { retry(); return; }
    if (!game || game.state.phase !== 'playing' || inMenu) return;
    if (ev.code === 'Space' || ev.code === 'KeyZ') { ev.preventDefault(); Sfx.unlock(); game.setFiring(true); return; }
    if (ev.code === 'Enter' || ev.code === 'KeyX') { ev.preventDefault(); doUlt(); return; }
    const name = KEY_DIR[ev.code];
    if (name) {
      ev.preventDefault();
      Sfx.unlock();
      const i = dirStack.indexOf(name);
      if (i >= 0) dirStack.splice(i, 1);
      dirStack.push(name);
      game.setMove(name);
    }
  });
  document.addEventListener('keyup', (ev) => {
    if (ev.code === 'Space' || ev.code === 'KeyZ') game.setFiring(false);
    const name = KEY_DIR[ev.code];
    if (name) {
      const i = dirStack.indexOf(name);
      if (i >= 0) dirStack.splice(i, 1);
      if (dirStack.length) game.setMove(dirStack[dirStack.length - 1]);
      else game.clearMove();
    }
  });

  // ---------------- 触屏 ----------------
  document.querySelectorAll('.dpad .t-btn').forEach((btn) => {
    const name = btn.dataset.dir;
    const press = (ev) => {
      ev.preventDefault(); Sfx.unlock();
      btn.classList.add('pressed');
      if (!dirStack.includes(name)) dirStack.push(name);
      game.setMove(name);
    };
    const release = () => {
      btn.classList.remove('pressed');
      const i = dirStack.indexOf(name);
      if (i >= 0) dirStack.splice(i, 1);
      if (dirStack.length) game.setMove(dirStack[dirStack.length - 1]);
      else game.clearMove();
    };
    btn.addEventListener('pointerdown', press);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => btn.addEventListener(t, release));
  });

  dom.fireBtn.addEventListener('pointerdown', (ev) => {
    ev.preventDefault(); Sfx.unlock();
    dom.fireBtn.classList.add('pressed');
    game.setFiring(true);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t =>
    dom.fireBtn.addEventListener(t, () => {
      dom.fireBtn.classList.remove('pressed');
      game.setFiring(false);
    }));
  dom.ultBtn.addEventListener('pointerdown', (ev) => { ev.preventDefault(); doUlt(); });

  dom.btnPause.addEventListener('click', togglePause);
  dom.btnMute.addEventListener('click', toggleMute);
  dom.btnFlip.addEventListener('click', toggleFlip);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      game.setFiring(false);
      dirStack.length = 0;
      game.clearMove();
      if (game.state.phase === 'playing') togglePause();
    }
  });
  window.addEventListener('resize', () => { layoutBoard(); renderer.resize(); });

  // ---------------- 正方棋盘布局（JS 精算，避免 aspect-ratio 留白） ----------------
  function layoutBoard() {
    const st = dom.stage;
    const narrow = window.innerWidth <= 480;
    const pad = narrow ? 8 : 16;
    const gap = narrow ? 8 : 10;
    const touch = dom.touchZone || document.querySelector('.touch-zone');
    const touchShown = window.matchMedia('(hover: none), (max-width: 760px)').matches;
    const touchH = touchShown ? touch.getBoundingClientRect().height + gap : 0;
    const availW = st.clientWidth - pad * 2;
    const availH = st.clientHeight - pad * 2 - touchH;
    const size = Math.max(200, Math.floor(Math.min(availW, availH)));
    dom.boardWrap.style.width = `${size}px`;
    dom.boardWrap.style.height = `${size}px`;
  }

  // ---------------- HUD ----------------
  function updateHud() {
    if (!game || !game.state.player) return;
    const s = game.state;
    const lv = D.LEVELS[s.level - 1];
    dom.level.textContent = `第 ${s.level} 关`;
    dom.name.textContent = lv.title;
    dom.hp.textContent = `装甲 ${Math.max(0, s.player.hp)}/${s.player.maxHp}`;
    dom.hp.classList.toggle('warn', s.player.hp <= 2);
    dom.power.textContent = `火力 L${s.player.power}`;
    dom.remain.textContent = s.phase === 'playing' ? `残敌 ${game.enemiesRemaining()}` : '准备中';
    dom.ultFill.style.width = `${s.ultCharge}%`;
    dom.ultMeter.classList.toggle('full', s.ultCharge >= 100);
    dom.ultBtn.classList.toggle('ready', s.ultCharge >= 100);
  }

  // ---------------- 主循环（固定步长累加器） ----------------
  const STEP = 1 / 60;
  const MAX_STEPS = 5;
  let last = 0, acc = 0, lastLayoutW = 0;
  function frame(now) {
    const real = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    if (dom.stage.clientWidth !== lastLayoutW) { lastLayoutW = dom.stage.clientWidth; layoutBoard(); }
    if (!inMenu) {
      acc += real;
      let steps = 0;
      while (acc >= STEP && steps < MAX_STEPS) {
        game.tick(STEP);
        acc -= STEP; steps += 1;
      }
      if (steps >= MAX_STEPS) acc = 0;
      if (game.state.phase === 'done') { inMenu = true; game.setFiring(false); dirStack.length = 0; }
    }
    updateHud();
    renderer.draw(game.state, now / 1000, inMenu ? 0 : real);
    requestAnimationFrame(frame);
  }

  showHome();
  layoutBoard();
  renderer.resize();
  requestAnimationFrame(frame);
})();
