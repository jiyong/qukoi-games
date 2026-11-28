(function () {
  'use strict';

  const D = window.NTData;
  const E = window.NTEngine;
  const Save = window.NTSave;
  const Sfx = window.NTSfx;

  const STEP = 1 / 60;
  const MAX_STEPS = 5;
  const $ = (id) => document.getElementById(id);
  const dom = {
    hp: $('hp'), maxHp: $('max-hp'), score: $('score'), levelName: $('level-name'),
    animalName: $('animal-name'), skillBar: $('skill-bar'),
    toast: $('toast'), overlay: $('overlay'), ovTitle: $('ov-title'),
    ovBody: $('ov-body'), ovActions: $('ov-actions'), canvas: $('board'),
    shieldIndicator: $('shield-indicator'),
  };

  let save = Save.load(window.localStorage, D.LEVELS.length);
  let level = D.LEVELS[0];
  let game = null;
  let paused = true;
  let lastHud = '';
  let toastTimer = 0;
  let guideShownFor = new Set();

  const renderer = window.NTRender.create(dom.canvas);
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
    if (type === 'reveal') { Sfx.reveal(); toast(`${D.CROPS[d.crop.type].name}出现了！`); }
    else if (type === 'kill') { Sfx.kill(); toast(`消灭${D.CROPS[d.crop.type].name} +${d.score}`); }
    else if (type === 'damage') { Sfx.damage(); toast(`受到${d.damage}点伤害！`); }
    else if (type === 'shieldBlock') { Sfx.shieldBlock(); }
    else if (type === 'skill') { Sfx.skill(); toast(`${d.desc}！`); }
    else if (type === 'win') setTimeout(() => showResult(true), 600);
    else if (type === 'lose') setTimeout(() => showResult(false), 600);
  }

  function openOverlay(title, body, actions) {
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

  function showLevels() {
    paused = true;
    const grid = el('div', 'level-grid');
    for (const lv of D.LEVELS) {
      const open = Save.isUnlocked(save, lv.id);
      const card = el('button', 'level-card');
      card.type = 'button'; card.disabled = !open;
      card.append(el('span', 'level-no', String(lv.id)), el('span', 'level-name', lv.name));
      if (open) {
        const stars = save.best[lv.id] || 0;
        card.append(el('span', 'level-stars', '★'.repeat(stars) + '☆'.repeat(3 - stars)));
      } else {
        card.append(el('span', 'level-stars', '🔒'));
      }
      card.addEventListener('click', () => { Sfx.unlock(); startLevel(lv); });
      grid.append(card);
    }
    // Controls guide
    const guide = el('div', 'controls-guide');
    const rows = [
      ['↑↓←→ 方向键', '移动动物'],
      ['空格（长按）', '🛡️ 开启护盾'],
      ...D.LEVEL_SKILLS.slice(1).map((sk, i) => [D.SKILLS[sk].key, `${D.SKILLS[sk].name}（第${i + 2}关解锁）`]),
    ];
    for (const [key, desc] of rows) {
      const row = el('div', 'guide-row');
      row.append(el('kbd', 'guide-key', key), el('span', 'guide-desc', desc));
      guide.append(row);
    }
    const total = el('p', 'ov-sub', `已获得 ${Save.totalStars(save)} / ${D.LEVELS.length * 3} 星`);
    openOverlay('🌾 农田大作战', [el('p', 'ov-text', '操控小动物，绕过障碍物找到躲藏的农作物，触碰消灭它们！'), guide, grid, total], []);
  }

  function startLevel(lv, skipGuide) {
    level = lv;
    game = E.createEngine(lv, { onEvent });
    renderer.resize();
    lastHud = '';
    closeOverlay();

    if (!skipGuide && !guideShownFor.has(lv.id)) {
      guideShownFor.add(lv.id);
      paused = true;
      // Show level intro with skills info
      const body = [el('p', 'ov-text', lv.desc || '')];
      const animal = game.state.player.animal;
      body.push(el('p', 'ov-sub', `本关操控：${animal.emoji} ${animal.name}`));
      // List available skills
      const skillList = el('div', 'skill-list');
      for (const [name, sk] of Object.entries(game.state.skills)) {
        const item = el('div', 'skill-item');
        item.append(el('kbd', 'guide-key', sk.key), el('span', 'guide-desc', `${sk.name} - ${sk.desc}`));
        skillList.append(item);
      }
      body.push(skillList);
      const newSkill = D.LEVEL_SKILLS[lv.id - 1];
      if (newSkill && lv.id > 1) {
        body.push(el('p', 'ov-new-skill', `🆕 新技能解锁：${D.SKILLS[newSkill].name}（${D.SKILLS[newSkill].key}）`));
      }
      const newCrop = D.LEVEL_CROPS[lv.id - 1];
      if (newCrop) {
        body.push(el('p', 'ov-new-skill', `🆕 新农作物：${D.CROPS[newCrop].name}`));
      }
      openOverlay(`第${lv.id}关 · ${lv.name}`, body, [
        { label: '出发！', primary: true, onClick: () => { paused = false; closeOverlay(); toast(`第${lv.id}关 · ${lv.name}`); } },
      ]);
    } else {
      paused = false;
      toast(`第${lv.id}关 · ${lv.name}`);
    }
  }

  function showResult(won) {
    paused = true;
    const next = D.LEVELS.find(l => l.id === level.id + 1);
    if (!won) {
      Sfx.lose();
      openOverlay('失败了...', [el('p', 'ov-text', '农作物太强了，换个策略再试试！')], [
        { label: '再试一次', primary: true, onClick: () => startLevel(level, true) },
        { label: '选择关卡', onClick: showLevels },
      ]);
      return;
    }
    Sfx.win();
    const stars = game.state.player.hp >= game.state.player.maxHp ? 3 : game.state.player.hp >= game.state.player.maxHp * 0.5 ? 2 : 1;
    save = Save.record(save, level.id, stars);
    Save.save(window.localStorage, save);
    const body = [
      el('p', 'big-stars', '★'.repeat(stars) + '☆'.repeat(3 - stars)),
      el('p', 'ov-text', `得分: ${game.state.score} · 剩余生命: ${game.state.player.hp}/${game.state.player.maxHp}`),
    ];
    if (!next) body.push(el('p', 'ov-sub', '🎉 全部通关！农田安全了！'));
    openOverlay('胜利！', body, [
      ...(next ? [{ label: '下一关', primary: true, onClick: () => startLevel(next, false) }] : []),
      { label: '再玩一次', primary: !next, onClick: () => startLevel(level, true) },
      { label: '选择关卡', onClick: showLevels },
    ]);
  }

  // Input: arrow keys only for movement, space hold for shield
  const keys = {};
  document.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    keys[ev.code] = true;
    if (!game || paused) return;
    const overlayOpen = dom.overlay.classList.contains('show');
    if (overlayOpen) return;
    // Skill keys
    const skillKeys = { KeyJ: 'stomp', KeyK: 'dash', KeyL: 'heal', KeyU: 'roar', KeyO: 'spin', KeyT: 'throw', KeyR: 'ultimate' };
    if (skillKeys[ev.code]) {
      const result = game.useSkill(skillKeys[ev.code]);
      if (!result.ok) toast(result.reason === 'cooldown' ? '技能冷却中...' : '无法使用');
    }
  });

  document.addEventListener('keyup', (ev) => {
    keys[ev.code] = false;
  });

  function updateInput() {
    if (!game || paused) return;
    let dx = 0, dy = 0;
    if (keys['ArrowLeft']) dx -= 1;
    if (keys['ArrowRight']) dx += 1;
    if (keys['ArrowUp']) dy -= 1;
    if (keys['ArrowDown']) dy += 1;
    if (dx || dy) game.movePlayer(dx, dy);
    // Shield: hold space
    game.setShield(!!keys['Space']);
  }

  function updateHud() {
    if (!game) return;
    const s = game.state;
    const key = [s.player.hp, s.score, s.player.shieldHeld, s.player.animal.id,
      ...Object.entries(s.skills).map(([k, v]) => `${k}:${v.cooldownLeft.toFixed(1)}`)].join('|');
    if (key === lastHud) return;
    lastHud = key;
    dom.hp.textContent = s.player.hp;
    dom.maxHp.textContent = s.player.maxHp;
    dom.score.textContent = s.score;
    dom.levelName.textContent = `${level.name}`;
    dom.animalName.textContent = `${s.player.animal.emoji} ${s.player.animal.name}`;
    dom.shieldIndicator.classList.toggle('active', s.player.shieldHeld);
    // Update skill bar
    dom.skillBar.replaceChildren();
    for (const [name, sk] of Object.entries(s.skills)) {
      if (name === 'shield') continue; // shield shown separately
      const item = el('div', 'skill-cd');
      const ready = sk.cooldownLeft <= 0;
      item.classList.toggle('ready', ready);
      item.textContent = ready ? `${sk.key} ${sk.name}` : `${sk.key} ${sk.cooldownLeft.toFixed(1)}s`;
      item.title = sk.desc;
      dom.skillBar.append(item);
    }
  }

  let last = 0, acc = 0;
  function frame(now) {
    const real = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    if (game) {
      if (!paused) {
        acc += real;
        let steps = 0;
        while (acc >= STEP && steps < MAX_STEPS) {
          updateInput();
          game.tick(STEP);
          acc -= STEP;
          steps++;
        }
        if (steps >= MAX_STEPS) acc = 0;
      }
      updateHud();
      renderer.draw(game.state, now / 1000);
    }
    requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden && !paused) { paused = true; } });
  window.addEventListener('resize', () => { if (game) renderer.resize(); });

  // Init
  game = E.createEngine(D.LEVELS[0], { onEvent: () => {} });
  renderer.resize();
  showLevels();
  requestAnimationFrame(frame);
})();
