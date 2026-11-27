(function (root) {
  'use strict';

  const A = root.CDArt;
  const CELL = 48;

  function drawBackground(ctx, w, h, time) {
    // Cybertron metallic floor with grid lines
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1a1a2e');
    grad.addColorStop(0.5, '#16213e');
    grad.addColorStop(1, '#0f3460');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = 'rgba(0,245,212,.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += CELL) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += CELL) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Lane dividers (brighter)
    const laneH = h / 4;
    ctx.strokeStyle = 'rgba(0,245,212,.15)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 12]);
    for (let i = 1; i < 4; i++) {
      const y = i * laneH;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.setLineDash([]);

    // Energy core on the left
    const cx = CELL * 0.8;
    const cy = h / 2;
    const pulse = 1 + Math.sin(time * 3) * 0.1;
    // Glow
    const glow = ctx.createRadialGradient(cx, cy, 5, cx, cy, 40 * pulse);
    glow.addColorStop(0, 'rgba(0,245,212,.6)');
    glow.addColorStop(0.5, 'rgba(0,180,216,.2)');
    glow.addColorStop(1, 'rgba(0,180,216,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, cy - 50, 80, 100);
    // Core shape
    A.blob(ctx, cx, cy, 14 * pulse, 14 * pulse, A.ENERGY, A.INK, 2);
    A.blob(ctx, cx, cy, 8, 8, '#fff', null);

    // Distant cybertron skyline (decorative)
    ctx.fillStyle = 'rgba(30,40,60,.6)';
    for (let i = 0; i < 8; i++) {
      const bx = w * 0.3 + i * w * 0.09;
      const bh = 20 + Math.sin(i * 2.3) * 15;
      ctx.fillRect(bx, h - bh - 2, w * 0.04, bh);
    }
  }

  function hpBar(ctx, x, y, w, ratio, color) {
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 7);
    ctx.fillStyle = ratio > 0.5 ? color : ratio > 0.25 ? '#ffd23f' : '#ff3333';
    ctx.fillRect(x - w / 2, y, w * Math.max(0, ratio), 5);
  }

  root.CDScene = { CELL, drawBackground, hpBar };
})(typeof window !== 'undefined' ? window : globalThis);
