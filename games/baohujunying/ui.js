/* 保护军营：UI交互与游戏启动入口 */
(function (root) {
  'use strict';
  const D = root.BHJYData;
  const Engine = root.BHJYEngine;
  const Render = root.BHJYRender;
  const Sfx = root.BHJYSfx;
  const Save = root.BHJYSave;
  const Scene = root.BHJYScene;
  const { CONFIG, UNITS, UNIT_ORDER } = D;

  document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('board');
    const ctx = canvas.getContext('2d');
    const hudLevel = document.getElementById('hud-level');
    const hudCoins = document.getElementById('hud-coins');
    const hudWave = document.getElementById('hud-wave');
    const btnWave = document.getElementById('btn-wave');
    const btnMute = document.getElementById('btn-mute');
    const cardDock = document.getElementById('card-dock');
    const overlay = document.getElementById('overlay');
    const ovTitle = document.getElementById('ov-title');
    const ovBody = document.getElementById('ov-body');
    const ovAction = document.getElementById('ov-action');
    const toast = document.getElementById('toast');

    const saved = Save.load(localStorage);
    Sfx.setMuted(saved.muted);
    btnMute.textContent = saved.muted ? '🔇' : '🔊';

    const state = Engine.createState(saved.unlocked);
    Engine.loadLevel(state, 1);
    let lastTime = 0;

    // 渲染卡牌栏
    function renderCards() {
      cardDock.innerHTML = '';
      UNIT_ORDER.forEach(key => {
        const conf = UNITS[key];
        const locked = conf.unlockLevel > state.unlockedLevel;
        const canAfford = state.gold >= conf.cost;
        const selected = state.selectedCard === key;
        const card = document.createElement('button');
        card.className = 'card' + (locked ? ' locked' : '') + (selected ? ' selected' : '') + (!canAfford && !locked ? ' poor' : '');
        card.disabled = locked || !canAfford;
        card.innerHTML = `
          <span class="card-color" style="background:${conf.color}"></span>
          <span class="card-name">${conf.name}</span>
          <span class="card-cost">${locked ? `第${conf.unlockLevel}关解锁` : `🪙 ${conf.cost}`}</span>
          <span class="card-desc">${conf.desc}</span>
        `;
        card.addEventListener('click', () => {
          Sfx.unlock();
          Sfx.click();
          state.selectedCard = state.selectedCard === key ? null : key;
          renderCards();
        });
        cardDock.appendChild(card);
      });
    }

    function updateHUD() {
      hudLevel.textContent = `第 ${state.level}/8 关`;
      hudCoins.textContent = `🪙 ${state.gold}`;
      hudWave.textContent = `波次 ${state.currentWave}/${state.totalWaves}`;
      btnWave.style.display = state.state === 'ready' && state.currentWave < state.totalWaves ? 'inline-flex' : 'none';
      btnMute.textContent = Sfx.isMuted() ? '🔇' : '🔊';
    }

    function showToast(text) {
      toast.textContent = text;
      toast.classList.add('show');
      clearTimeout(showToast._t);
      showToast._t = setTimeout(() => toast.classList.remove('show'), 1500);
    }

    function showOverlay() {
      const info = Scene.getOverlayContent(state.state, state.level, state.level >= 8);
      if (!info) {
        overlay.classList.remove('show');
        return;
      }
      overlay.classList.add('show');
      ovTitle.textContent = info.title;
      ovBody.textContent = info.body;
      ovAction.textContent = info.actionText;
    }

    // 画布点击
    canvas.addEventListener('click', e => {
      Sfx.unlock();
      if (state.state === 'win' || state.state === 'lose') return;
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);
      if (x >= CONFIG.BATTLE_W || y < CONFIG.HUD_H || y >= CONFIG.CAMP_Y) return;

      const col = Math.floor(x / CONFIG.CELL_W);
      const row = Math.floor((y - CONFIG.HUD_H) / CONFIG.CELL_H);
      const result = Engine.placeUnit(state, row, col);
      if (result.ok) {
        Sfx.place();
        renderCards();
      } else if (result.reason === 'front-only') {
        showToast('战壕只能放置在最上方前两排');
      } else if (result.reason === 'occupied') {
        showToast('该位置已有单位');
      } else if (result.reason === 'no-gold') {
        showToast('金币不足');
      }
    });

    btnWave.addEventListener('click', () => {
      Sfx.unlock();
      Sfx.click();
      if (Engine.startNextWave(state)) renderCards();
    });

    btnMute.addEventListener('click', () => {
      Sfx.unlock();
      const m = Sfx.toggleMuted ? Sfx.toggleMuted() : !Sfx.isMuted();
      Sfx.setMuted(m);
      btnMute.textContent = m ? '🔇' : '🔊';
      Save.save(localStorage, { unlocked: state.unlockedLevel, muted: m });
      Sfx.click();
    });

    ovAction.addEventListener('click', () => {
      Sfx.click();
      if (state.state === 'win') {
        const next = state.level < 8 ? state.level + 1 : 1;
        if (state.level < 8) {
          const newSave = Save.recordWin(saved, state.level);
          newSave.muted = Sfx.isMuted();
          Save.save(localStorage, newSave);
          state.unlockedLevel = newSave.unlocked;
        }
        Engine.loadLevel(state, next);
      } else {
        Engine.loadLevel(state, state.level);
      }
      overlay.classList.remove('show');
      renderCards();
    });

    // 主循环
    function loop(t) {
      if (!lastTime) lastTime = t;
      let dt = (t - lastTime) / 1000;
      lastTime = t;
      dt = Math.min(dt, 0.05);

      const oldState = state.state;
      const hooks = {
        onSound: name => Sfx[name] && Sfx[name]()
      };
      const newState = Engine.update(state, dt, hooks);

      if (newState === 'win' || newState === 'lose') {
        if (oldState !== newState) showOverlay();
      }
      Render.render(ctx, state);
      updateHUD();
      requestAnimationFrame(loop);
    }

    renderCards();
    updateHUD();
    requestAnimationFrame(loop);
  });
})(typeof window !== 'undefined' ? window : globalThis);
