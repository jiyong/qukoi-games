(function (root) {
  'use strict';

  const A = root.NTArt;
  const D = root.NTData;
  const CELL = D.CELL;

  function drawBackground(ctx, w, h) {
    // Farmland base
    ctx.fillStyle = '#8bc34a';
    ctx.fillRect(0, 0, w, h);
    // Checkerboard soil pattern
    for (let y = 0; y < D.FIELD_H; y++) {
      for (let x = 0; x < D.FIELD_W; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#7cb342' : '#8bc34a';
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
        // Soil texture dots
        if ((x * 7 + y * 13) % 5 === 0) {
          ctx.fillStyle = 'rgba(100,80,40,.1)';
          ctx.beginPath();
          ctx.arc(x * CELL + 20, y * CELL + 30, 3, 0, A.TAU);
          ctx.fill();
        }
      }
    }
  }

  function drawObstacles(ctx, obstacles) {
    for (const obs of obstacles) {
      const def = D.OBSTACLES[obs.type];
      const x = obs.x * CELL;
      const y = obs.y * CELL;
      const w = obs.w * CELL;
      const h = obs.h * CELL;
      A.shadow(ctx, x + w / 2, y + h - 2, w / 2.5);
      ctx.fillStyle = def.color;
      ctx.strokeStyle = A.INK;
      ctx.lineWidth = 2;
      if (obs.type === 'fence') {
        // Fence posts
        for (let i = 0; i < 3; i++) {
          ctx.fillRect(x + 4 + i * 14, y + 4, 6, CELL - 8);
          ctx.strokeRect(x + 4 + i * 14, y + 4, 6, CELL - 8);
        }
        ctx.fillRect(x + 2, y + 12, CELL - 4, 4);
        ctx.fillRect(x + 2, y + 28, CELL - 4, 4);
      } else if (obs.type === 'rock') {
        A.blob(ctx, x + CELL / 2, y + CELL / 2 + 4, CELL / 2 - 4, CELL / 2 - 8, def.color, A.INK, 2);
        A.blob(ctx, x + CELL / 2 - 6, y + CELL / 2 - 2, 6, 4, 'rgba(255,255,255,.15)', null);
      } else if (obs.type === 'bush') {
        A.blob(ctx, x + CELL / 2, y + CELL / 2, CELL / 2 - 2, CELL / 2 - 4, def.color, A.INK, 2);
        A.blob(ctx, x + CELL / 2 - 6, y + CELL / 2 - 6, 8, 6, '#66bb6a', null);
        A.blob(ctx, x + CELL / 2 + 5, y + CELL / 2 - 4, 6, 5, '#81c784', null);
      } else if (obs.type === 'log') {
        A.blob(ctx, x + w / 2, y + h / 2, w / 2 - 2, h / 2 - 4, def.color, A.INK, 2);
        // Wood grain
        ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x + 8, y + h / 2); ctx.lineTo(x + w - 8, y + h / 2); ctx.stroke();
      } else if (obs.type === 'hay') {
        A.blob(ctx, x + w / 2, y + h / 2 + 4, w / 2 - 2, h / 2 - 4, def.color, A.INK, 2);
        ctx.strokeStyle = '#f9a825'; ctx.lineWidth = 1;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath(); ctx.moveTo(x + w / 2 + i * 10, y + 8); ctx.lineTo(x + w / 2 + i * 12, y + h - 8); ctx.stroke();
        }
      }
    }
  }

  function hpBar(ctx, x, y, w, ratio, color) {
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
    ctx.fillStyle = ratio > 0.5 ? color : ratio > 0.25 ? '#ffd23f' : '#ff3333';
    ctx.fillRect(x - w / 2, y, w * Math.max(0, ratio), 4);
  }

  root.NTScene = { CELL, drawBackground, drawObstacles, hpBar };
})(typeof window !== 'undefined' ? window : globalThis);
