(function () {
  'use strict';

  const D = window.CDData;
  const E = window.CDEngine;
  const Save = window.CDSave;
  const Sfx = window.CDSfx;

  const STEP = 1 / 60;
  const MAX_STEPS = 5;
  const $ = (id) => document.getElementById(id);
  const dom = {
    gold: $('gold'), coreHp: $('core-hp'), wave: $('wave'), waves: $('waves'),
    start: $('start'), countdown: $('countdown'), speed: $('speed'), pause: $('pause'),
    mute: $('mute'), canvas: $('board'), toast: $('toast'),
    overlay: $('overlay'), ovTitle: $('ov-title'), ovBody: $('ov-body'), ovActions: $('ov-actions'),
    playerHp: $('player-hp'), score: $('score'),
    cdMissile: $('cd-missile'), cdShield: $('cd-shield'), cdTransform: $('cd-transform'),
    formLabel: $('form-label'),
  };

  let save = Save.load(window.localStorage, D.LEVELS.length);
  let level = D.LEVELS[0];
  let game = null;
  let paused = true;
  let speed = 1;
  let lastHud = '';
  let toastTimer = 0;

  const renderer = window.CDRender.create(dom.canvas);
  Sfx.setMuted(save.muted);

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

  function onEvent(type, d) {
    if (type === 'fire') Sfx.fire(d.form);
    else if (type === 'kill') { Sfx.kill(); toast(`+${d.score}分`); }
    else if (type === 'hit') { Sfx.hit(); toast(`受到${d.damage}点伤害！`); }
    else if (type === 'coreHit') { Sfx.coreHit(); toast(`⚠️ 核心受损！剩余${d.hp}`); }
    else if (type === 'transform') { Sfx.transform(); toast(`变形为${D.FORMS[d.to].name}！`); }
    else if (type === 'ability') {
      if (d.name === 'missile') Sfx.missile();
      else if (d.name === 'shield') Sfx.shield();
      toast(`释放${D.ABILITIES[d.name].name}！`);
    }
    else if (type === 'phase2') { Sfx.phase2(); toast('⚠️ Boss进入狂暴状态！'); }
    else if (type === 'wave') { Sfx.wave(); toast(d.wave === d.total ? '最后一波！' : `第${d.wave}波来袭`); }
    else if (type === 'cleared') toast(`第${d.wave}波已清除`);
    else if (type === 'win') setTimeout(() => showResult(true), 600);
    else if (type === 'lose') setTimeout(() => showResult(false), 600);
  }

  function openOverlay(title, body, actions, kind) {
    dom.ovTitle.dataset.kind = kind || 'info';
    dom.ovTitle.textContent = title;
    dom.ovBody.replaceChildren(...body);
    dom.ovActions.replaceChildren(...actions.map(({ label, onClick, primary }) => {
      const b = el('button', primary ? 'btn btn-primary' : 'btn', label);
      b.type = 'button';
      b.addEventListener('click', () => { Sfx.unlock(); onClick(); });
      return b;
    }));
    dom.overlay.classList.add('show');
  }

  function closeOverlay() { dom.overlay.classList.remove('show'); }
  const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

  function showLevels() {
    paused = true;
    const grid = el('div', 'level-grid');
    for (const lv of D.LEVELS) {
      const open = Save.isUnlocked(save, lv.id);
      const card = el('button', 'level-card');
      card.type = 'button';
      card.disabled = !open;
      card.append(el('span', 'level-no', String(lv.id)), el('span', 'level-name', lv.name),
        el('span', 'level-stars', open ? starText(save.best[lv.id] || 0) : '未解锁'));
      card.addEventListener('click', () => { Sfx.unlock(); startLevel(lv); });
      grid.append(card);
    }
    const intro = el('p', 'ov-text', '霸天虎正在进攻！操控汽车人战士，切换形态抵御入侵。');
    // Controls guide table
    const guide = el('div', 'controls-guide');
    const rows = [
      ['WASD / 方向键', '移动机体'],
      ['J / 空格', '🔫 开枪射击'],
      ['K', '🔄 变形（机器人↔载具）'],
      ['U', '🚀 追踪导弹（范围伤害）'],
      ['I', '🛡️ 能量护盾（短暂无敌）'],
      ['F', '⏩ 切换倍速'],
      ['Esc', '⏸ 暂停'],
    ];
    for (const [key, desc] of rows) {
      const row = el('div', 'guide-row');
      row.append(el('kbd', 'guide-key', key), el('span', 'guide-desc', desc));
      guide.append(row);
    }
    const total = el('p', 'ov-sub', `已获得 ${Save.totalStars(save)} / ${D.LEVELS.length * 3} 星`);
    openOverlay('赛博坦防线', [intro, guide, grid, total], []);
  }

  let guideShownFor = new Set(); // track which levels have shown the guide

  function startLevel(lv, skipGuide) {
    level = lv;
    game = E.createEngine(lv, { onEvent });
    renderer.resize(E.FIELD_W, E.FIELD_H);
    lastHud = '';
    closeOverlay();

    // Show controls guide overlay before starting (once per level per session)
    if (!skipGuide && !guideShownFor.has(lv.id)) {
      guideShownFor.add(lv.id);
      paused = true;
      const guide = el('div', 'controls-guide');
      const rows = [
        ['WASD / 方向键', '移动机体'],
        ['J / 空格', '🔫 开枪射击'],
        ['K', '🔄 变形（机器人↔载具）'],
        ['U', '🚀 追踪导弹'],
        ['I', '🛡️ 能量护盾'],
      ];
      for (const [key, desc] of rows) {
        const row = el('div', 'guide-row');
        row.append(el('kbd', 'guide-key', key), el('span', 'guide-desc', desc));
        guide.append(row);
      }
      const desc = el('p', 'ov-text', lv.desc || '');
      openOverlay(`第${lv.id}关 · ${lv.name}`, [desc, guide], [
        { label: '开始战斗！', primary: true, onClick: () => { paused = false; closeOverlay(); toast(`第${lv.id}关 · ${lv.name}`); } },
      ]);
    } else {
      paused = false;
      toast(`第${lv.id}关 · ${lv.name}`);
    }
  }

  function showPause() {
    if (!game || game.state.status === 'won' || game.state.status === 'lost') return;
    paused = true;
    openOverlay('暂停中', [el('p', 'ov-text', `第${level.id}关 · ${level.name}`)], [
      { label: '继续', primary: true, onClick: resume },
      { label: '重新开始', onClick: () => startLevel(level, true) },
      { label: '选择关卡', onClick: showLevels },
    ], 'pause');
  }

  function resume() { paused = false; closeOverlay(); }

  function showResult(won) {
    paused = true;
    const next = D.LEVELS.find((l) => l.id === level.id + 1);
    if (!won) {
      Sfx.lose();
      openOverlay('防线失守', [el('p', 'ov-text', '赛博坦的能量核心被摧毁了...')], [
        { label: '再试一次', primary: true, onClick: () => startLevel(level, true) },
        { label: '选择关卡', onClick: showLevels },
      ]);
      return;
    }
    Sfx.win();
    const stars = game.state.stars;
    save = Save.record(save, level.id, stars);
    Save.save(window.localStorage, save);
    const body = [
      el('p', 'big-stars', starText(stars)),
      el('p', 'ov-text', `得分: ${game.state.score} · 核心剩余: ${game.state.coreHp}/${E.CORE_HP}`),
    ];
    if (!next) body.push(el('p', 'ov-sub', '全部关卡通关！赛博坦安全了！'));
    openOverlay('胜利！', body, [
      ...(next ? [{ label: '下一关', primary: true, onClick: () => startLevel(next, false) }] : []),
      { label: '再玩一次', primary: !next, onClick: () => startLevel(level, true) },
      { label: '选择关卡', onClick: showLevels },
    ]);
  }

  // Input handling
  const keys = {};
  function updateInput(dt) {
    if (!game || paused) return;
    const moveSpeed = D.FORMS[game.state.player.form].speed * dt * 2;
    let dx = 0, dy = 0;
    if (keys['ArrowLeft'] || keys['KeyA']) dx -= moveSpeed;
    if (keys['ArrowRight'] || keys['KeyD']) dx += moveSpeed;
    if (keys['ArrowUp'] || keys['KeyW']) dy -= moveSpeed;
    if (keys['ArrowDown'] || keys['KeyS']) dy += moveSpeed;
    if (dx || dy) game.movePlayer(dx, dy);
  }

  document.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    keys[ev.code] = true;
    if (!game) return;
    const overlayOpen = dom.overlay.classList.contains('show');
    if (ev.key === 'Escape') {
      if (overlayOpen && dom.ovTitle.dataset.kind === 'pause') resume();
      else if (!overlayOpen) showPause();
      return;
    }
    if (overlayOpen) return;
    if (ev.code === 'Space' || ev.code === 'KeyJ') { ev.preventDefault(); game.fire(); }
    else if (ev.code === 'KeyK') game.transform();
    else if (ev.code === 'KeyU') game.useAbility('missile');
    else if (ev.code === 'KeyI') game.useAbility('shield');
    else if (ev.code === 'KeyF') toggleSpeed();
  });

  document.addEventListener('keyup', (ev) => { keys[ev.code] = false; });

  function toggleSpeed() {
    speed = speed === 1 ? 2 : 1;
    dom.speed.textContent = `${speed}×`;
  }

  function toggleMute() {
    Sfx.unlock();
    save = { ...save, muted: !save.muted };
    Sfx.setMuted(save.muted);
    Save.save(window.localStorage, save);
    dom.mute.setAttribute('aria-pressed', String(save.muted));
  }

  function updateHud() {
    if (!game) return;
    const s = game.state;
    const prep = s.status === 'prep';
    const left = Math.max(0, Math.ceil(s.nextWaveAt - s.time));
    const key = [s.gold, s.coreHp, s.wave, s.totalWaves, prep, left, s.score, s.player.hp, s.player.form,
      s.player.cooldowns.missile.toFixed(1), s.player.cooldowns.shield.toFixed(1), s.player.cooldowns.transform.toFixed(1)].join('|');
    if (key === lastHud) return;
    lastHud = key;
    dom.gold.textContent = s.gold;
    dom.coreHp.textContent = s.coreHp;
    dom.wave.textContent = s.wave;
    dom.waves.textContent = s.totalWaves;
    dom.score.textContent = s.score;
    dom.playerHp.textContent = Math.ceil(s.player.hp);
    dom.formLabel.textContent = D.FORMS[s.player.form].name;
    dom.start.hidden = !prep;
    dom.countdown.textContent = prep ? `${left}s` : '';
    // Cooldown indicators
    dom.cdMissile.textContent = s.player.cooldowns.missile > 0 ? s.player.cooldowns.missile.toFixed(1) : '就绪';
    dom.cdShield.textContent = s.player.cooldowns.shield > 0 ? s.player.cooldowns.shield.toFixed(1) : '就绪';
    dom.cdTransform.textContent = s.player.cooldowns.transform > 0 ? s.player.cooldowns.transform.toFixed(1) : '就绪';
    dom.cdMissile.classList.toggle('ready', s.player.cooldowns.missile <= 0);
    dom.cdShield.classList.toggle('ready', s.player.cooldowns.shield <= 0);
    dom.cdTransform.classList.toggle('ready', s.player.cooldowns.transform <= 0);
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
          updateInput(STEP);
          game.tick(STEP);
          acc -= STEP;
          steps++;
        }
        if (steps >= MAX_STEPS * speed) acc = 0;
      }
      updateHud();
      renderer.draw(game.state, now / 1000);
    }
    requestAnimationFrame(frame);
  }

  dom.start.addEventListener('click', () => { Sfx.unlock(); const b = game.startNow(); if (b > 0) toast(`提前开战 +${b}金币`); });
  dom.speed.addEventListener('click', toggleSpeed);
  dom.pause.addEventListener('click', showPause);
  dom.mute.addEventListener('click', toggleMute);
  dom.mute.setAttribute('aria-pressed', String(save.muted));
  document.addEventListener('visibilitychange', () => { if (document.hidden && !paused) showPause(); });
  window.addEventListener('resize', () => { if (game) renderer.resize(E.FIELD_W, E.FIELD_H); });

  // Init
  game = E.createEngine(D.LEVELS[0], { onEvent: () => {} });
  renderer.resize(E.FIELD_W, E.FIELD_H);
  showLevels();
  requestAnimationFrame(frame);
})();
