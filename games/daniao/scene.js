/* 方块打鸟：天空、远山、草地等场景背景 */
(function (root) {
  'use strict';

  const Art = root.DNArt;
  const W = 720;

  // 静态元素只算一次
  const clouds = [
    { x: 90, y: 96, s: 1.1 }, { x: 420, y: 70, s: 0.85 },
    { x: 600, y: 150, s: 1.0 }, { x: 250, y: 170, s: 0.7 }
  ];
  const hills = [
    { x: 120, y: 560, rx: 220, ry: 90 }, { x: 430, y: 575, rx: 280, ry: 110 },
    { x: 680, y: 565, rx: 240, ry: 85 }
  ];

  function drawSky(ctx, t, reduced) {
    const g = ctx.createLinearGradient(0, 0, 0, W);
    g.addColorStop(0, '#7dd3fc');
    g.addColorStop(0.55, '#bae6fd');
    g.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, W);

    // 太阳
    Art.circle(ctx, 620, 92, 42, '#fde68a');
    Art.circle(ctx, 620, 92, 30, '#fbbf24');

    // 云（减弱动画偏好下静止）
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    for (const c of clouds) {
      const cx = c.x + (reduced ? 0 : Math.sin(t * 0.15 + c.y) * 10);
      ctx.beginPath();
      ctx.ellipse(cx, c.y, 34 * c.s, 16 * c.s, 0, 0, Art.TAU);
      ctx.ellipse(cx + 26 * c.s, c.y + 4 * c.s, 24 * c.s, 13 * c.s, 0, 0, Art.TAU);
      ctx.ellipse(cx - 24 * c.s, c.y + 5 * c.s, 22 * c.s, 12 * c.s, 0, 0, Art.TAU);
      ctx.fill();
    }

    // 远山
    for (const h of hills) {
      ctx.fillStyle = '#86b88d';
      ctx.beginPath(); ctx.ellipse(h.x, h.y, h.rx, h.ry, 0, Math.PI, Art.TAU); ctx.fill();
    }

    // 草地
    const gy = 596;
    ctx.fillStyle = '#5b9b50';
    ctx.fillRect(0, gy, W, W - gy);
    ctx.fillStyle = '#4d8a44';
    for (let x = 0; x < W; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.quadraticCurveTo(x + 13, gy - 10, x + 26, gy);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,.08)';
    ctx.fillRect(0, gy, W, 6);
  }

  root.DNScene = { drawSky };
})(typeof window !== 'undefined' ? window : globalThis);
