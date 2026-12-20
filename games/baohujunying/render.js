/* 保护军营：Canvas 渲染层 */
(function (root) {
  'use strict';
  const D = root.BHJYData;
  const E = root.BHJYEngine;
  const { CONFIG, UNITS, ENEMIES } = D;

  function drawGrid(ctx, state) {
    ctx.fillStyle = '#b58863';
    ctx.fillRect(0, 0, CONFIG.BATTLE_W, CONFIG.CANVAS_H);
    for (let r = 0; r < CONFIG.ROWS; r++) {
      for (let c = 0; c < CONFIG.COLS; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#cba97f' : '#c19f73';
        ctx.fillRect(c * CONFIG.CELL_W, CONFIG.HUD_H + r * CONFIG.CELL_H, CONFIG.CELL_W, CONFIG.CELL_H);
        ctx.strokeStyle = 'rgba(0,0,0,0.15)';
        ctx.strokeRect(c * CONFIG.CELL_W, CONFIG.HUD_H + r * CONFIG.CELL_H, CONFIG.CELL_W, CONFIG.CELL_H);
      }
    }

    // 军营
    ctx.fillStyle = '#3d4f2b';
    ctx.fillRect(0, CONFIG.CAMP_Y, CONFIG.BATTLE_W, 50);
    ctx.fillStyle = '#fff';
    ctx.font = '16px sans-serif';
    ctx.fillText('我方军营（敌人抵达即失败）', 20, CONFIG.CAMP_Y + 30);

    // 可放置高亮
    if (state.selectedCard) {
      const conf = UNITS[state.selectedCard];
      for (let r = 0; r < CONFIG.ROWS; r++) {
        for (let c = 0; c < CONFIG.COLS; c++) {
          if (!state.grid[r][c] && (!conf.frontOnly || r <= 1)) {
            ctx.fillStyle = 'rgba(0,255,0,0.25)';
            ctx.fillRect(c * CONFIG.CELL_W, CONFIG.HUD_H + r * CONFIG.CELL_H, CONFIG.CELL_W, CONFIG.CELL_H);
          }
        }
      }
    }
  }

  function drawUnit(ctx, u, isMobile = false) {
    const conf = UNITS[u.key];
    const size = isMobile ? 16 : 36;
    ctx.fillStyle = conf.color;

    if (u.key === 'trench') {
      ctx.fillRect(u.x - size, u.y - size / 2, size * 2, size);
      ctx.strokeStyle = '#2d241b';
      ctx.strokeRect(u.x - size, u.y - size / 2, size * 2, size);
    } else if (u.key === 'mine') {
      ctx.fillStyle = '#222';
      ctx.beginPath();
      ctx.arc(u.x, u.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff2222';
      ctx.beginPath();
      ctx.arc(u.x, u.y, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (u.key === 'laser') {
      ctx.fillRect(u.x - size / 2, u.y - size / 2, size, size);
      ctx.fillStyle = '#ff3333';
      ctx.fillRect(u.x - 6, u.y - size / 2 - 12, 12, 16);
    } else if (isMobile) {
      ctx.beginPath();
      ctx.arc(u.x, u.y, size, 0, Math.PI * 2);
      ctx.fill();
      if (u.key === 'tank') {
        ctx.fillStyle = '#111';
        ctx.fillRect(u.x - 3, u.y - size - 7, 6, 11);
      }
    } else {
      ctx.fillRect(u.x - size / 2, u.y - size / 2, size, size);
      ctx.strokeStyle = '#000';
      ctx.strokeRect(u.x - size / 2, u.y - size / 2, size, size);
    }

    if (u.maxHp && u.maxHp < 99999) {
      const rate = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = '#222';
      ctx.fillRect(u.x - 25, u.y - size - 12, 50, 6);
      ctx.fillStyle = rate > 0.3 ? '#2ecc71' : '#e74c3c';
      ctx.fillRect(u.x - 25, u.y - size - 12, 50 * rate, 6);
    }

    if (!isMobile) {
      ctx.fillStyle = '#fff';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(conf.name, u.x, u.y + size / 2 + 15);
      ctx.textAlign = 'left';
    }
  }

  function drawEnemy(ctx, e) {
    const conf = ENEMIES[e.type];
    const size = (e.type === 'etank' || e.type === 'elite') ? 28
      : (e.type === 'plane' ? 24 : 20);
    ctx.fillStyle = conf.color;

    if (conf.air) {
      ctx.beginPath();
      ctx.moveTo(e.x, e.y + size);
      ctx.lineTo(e.x + size, e.y - size / 2);
      ctx.lineTo(e.x - size, e.y - size / 2);
      ctx.closePath();
      ctx.fill();
    } else if (e.type === 'etank' || e.type === 'vehicle') {
      ctx.fillRect(e.x - size, e.y - size / 2, size * 2, size);
      ctx.fillStyle = '#111';
      ctx.fillRect(e.x - 3, e.y - size, 6, size);
    } else if (e.type === 'howitzer') {
      ctx.fillRect(e.x - 16, e.y - 10, 32, 26);
      ctx.fillStyle = '#111';
      ctx.fillRect(e.x - 5, e.y - 28, 10, 22);
    } else {
      ctx.beginPath();
      ctx.arc(e.x, e.y, size, 0, Math.PI * 2);
      ctx.fill();
    }

    const rate = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = '#222';
    ctx.fillRect(e.x - 22, e.y - size - 12, 44, 5);
    ctx.fillStyle = rate > 0.3 ? '#e74c3c' : '#900';
    ctx.fillRect(e.x - 22, e.y - size - 12, 44 * rate, 5);
  }

  function drawEffects(ctx, state) {
    state.effects.forEach(ef => {
      const alpha = 1 - ef.t / ef.dur;
      if (ef.type === 'hit') {
        ctx.fillStyle = `rgba(255,100,0,${alpha})`;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, 12 * alpha + 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (ef.type === 'explode') {
        ctx.fillStyle = `rgba(255,50,0,${alpha})`;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, 35 * (1 - alpha) + 10, 0, Math.PI * 2);
        ctx.fill();
      } else if (ef.type === 'laser') {
        ctx.strokeStyle = `rgba(255,20,20,${alpha})`;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(ef.x1, ef.y1);
        ctx.lineTo(ef.x2, ef.y2);
        ctx.stroke();
        ctx.lineWidth = 1;
      } else if (ef.type === 'coin') {
        ctx.fillStyle = `rgba(255,215,0,${alpha})`;
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(ef.text, ef.x, ef.y - ef.t * 30);
      }
    });
  }

  function render(ctx, state, ui) {
    drawGrid(ctx, state);

    for (let r = 0; r < CONFIG.ROWS; r++) {
      for (let c = 0; c < CONFIG.COLS; c++) {
        const u = state.grid[r][c];
        if (u) drawUnit(ctx, u);
      }
    }
    state.mobileUnits.forEach(u => drawUnit(ctx, u, true));
    state.enemies.forEach(e => drawEnemy(ctx, e));

    ctx.fillStyle = '#ffd700';
    state.bullets.forEach(b => {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
      ctx.fill();
    });

    drawEffects(ctx, state);
  }

  root.BHJYRender = { render };
})(typeof window !== 'undefined' ? window : globalThis);
