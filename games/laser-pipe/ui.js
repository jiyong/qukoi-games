/* 激光接水管：交互入口与主循环 */
(function (root) {
  'use strict';
  const D = root.LPData;
  const Engine = root.LPEngine;
  const Render = root.LPRender;
  const Sfx = root.LPSfx;
  const Save = root.LPSave;
  const Scene = root.LPScene;

  // 全局错误提示，便于定位运行问题
  window.addEventListener('error', (e) => {
    const t = document.getElementById('toast');
    if (t) {
      t.textContent = 'JS错误: ' + e.message;
      t.classList.add('show');
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('board');
    const ctx = canvas.getContext('2d');
    const hudLevel = document.getElementById('hud-level');
    const hudSteps = document.getElementById('hud-steps');
    const hudStar = document.getElementById('hud-star');
    const btnUndo = document.getElementById('btn-undo');
    const btnReset = document.getElementById('btn-reset');
    const btnMute = document.getElementById('btn-mute');
    const overlay = document.getElementById('overlay');
    const ovTitle = document.getElementById('ov-title');
    const ovBody = document.getElementById('ov-body');
    const ovAction = document.getElementById('ov-action');
    const toast = document.getElementById('toast');

    const saved = Save.load(localStorage);
    Sfx.setMuted(saved.muted);
    btnMute.textContent = saved.muted ? '🔇' : '🔊';

    const state = Engine.createState(1, saved.unlocked);
    state.starsRecord = saved.stars;
    Engine.traceLasers(state);
    let hoverCell = null;
    let lastTime = 0;

    function showToast(text) {
      toast.textContent = text;
      toast.classList.add('show');
      clearTimeout(showToast._t);
      showToast._t = setTimeout(()=>toast.classList.remove('show'), 1400);
    }

    function updateHUD() {
      hudLevel.textContent = `第 ${state.level}/30 关`;
      hudSteps.textContent = `步数 ${state.steps}`;
      const star3 = D.LEVELS[state.level-1].star3;
      const star2 = D.LEVELS[state.level-1].star2;
      hudStar.textContent = `三星≤${star3}步`;
      btnUndo.disabled = state.history.length === 0 || state.hasWon;
      btnReset.disabled = state.hasWon;
      btnMute.textContent = Sfx.isMuted() ? '🔇' : '🔊';
    }

    function showWinDialog() {
      const info = Scene.getWinContent(state.lastStars, state.steps, state.level >= 30);
      ovTitle.textContent = info.title;
      ovBody.textContent = info.body;
      ovAction.textContent = info.actionText;
      overlay.classList.add('show');
    }

    function getCellFromEvent(e) {
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);
      const cs = Render.GRID_SIZE / state.size;
      const gx = Math.floor((x - Render.OFFSET_X)/cs);
      const gy = Math.floor((y - Render.OFFSET_Y)/cs);
      if(gx<0 || gy<0 || gx>=state.size || gy>=state.size) return null;
      return {x:gx, y:gy};
    }

    canvas.addEventListener('mousemove', e => {
      hoverCell = getCellFromEvent(e);
    });
    canvas.addEventListener('mouseleave', ()=> hoverCell=null);

    canvas.addEventListener('click', e => {
      Sfx.unlock();
      if (state.hasWon) return;
      const cell = getCellFromEvent(e);
      if (!cell) {
        showToast('点击区域超出棋盘');
        return;
      }
      if (Engine.rotateCell(state, cell.x, cell.y)) {
        Sfx.rotate();
        if (state.hasWon) {
          Sfx.win();
          const newSave = Save.recordWin(
            {unlocked: state.unlocked, stars: state.starsRecord, muted: Sfx.isMuted()},
            state.level, state.lastStars
          );
          Save.save(localStorage, newSave);
          state.unlocked = newSave.unlocked;
          state.starsRecord = newSave.stars;
          setTimeout(showWinDialog, 350);
        } else {
          // 连通提示
          const before = Object.keys(state.activatedTargets).length;
          if (before > 0) Sfx.connect();
        }
      } else {
        const cellData = state.grid[cell.y][cell.x];
        const def = D.CELL_TYPES[cellData.t];
        if (!def.rotatable) showToast('该组件无法旋转');
      }
      updateHUD();
    });

    btnUndo.addEventListener('click', () => {
      Sfx.unlock(); Sfx.click();
      if (Engine.undo(state)) Sfx.undo();
      updateHUD();
    });
    btnReset.addEventListener('click', () => {
      Sfx.unlock(); Sfx.click();
      Engine.resetLevel(state); Sfx.reset();
      showToast('关卡已重置');
      updateHUD();
    });
    btnMute.addEventListener('click', () => {
      Sfx.unlock();
      const m = Sfx.toggleMuted();
      btnMute.textContent = m ? '🔇' : '🔊';
      Save.save(localStorage, {unlocked:state.unlocked, stars:state.starsRecord, muted:m});
      Sfx.click();
    });

    ovAction.addEventListener('click', () => {
      Sfx.click();
      overlay.classList.remove('show');
      const next = state.level >=30 ? 1 : state.level+1;
      Engine.loadLevel(state, next);
      Engine.traceLasers(state);
      updateHUD();
    });

    function loop() {
      Render.render(ctx, state, hoverCell);
      updateHUD();
      requestAnimationFrame(loop);
    }
    updateHUD();
    requestAnimationFrame(loop);
  });
})(typeof window !== 'undefined' ? window : globalThis);
