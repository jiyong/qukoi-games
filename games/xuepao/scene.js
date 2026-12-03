/* 雪原炮击：雪原、远山、松林、行迹带与飘雪等静态场景 */
(function (root) {
  'use strict';

  const D = root.XPData;
  const { CFG } = D;
  const W = CFG.WORLD_W;
  const H = CFG.WORLD_H;
  const SKY_H = CFG.TRACKS.top;

  // 远处雪山三角剪影
  const PEAKS = [
    { x: 60, w: 230, h: 118 }, { x: 300, w: 280, h: 146 }, { x: 560, w: 240, h: 108 }
  ];

  function drawPine(ctx, x, base, s) {
    ctx.fillStyle = '#5b4636';
    ctx.fillRect(x - 2 * s, base - 12 * s, 4 * s, 12 * s);
    ctx.fillStyle = '#2f6b4f';
    for (let i = 0; i < 3; i++) {
      const y = base - 10 * s - i * 12 * s;
      const w = (15 - i * 3) * s;
      ctx.beginPath();
      ctx.moveTo(x, y - 16 * s);
      ctx.lineTo(x - w, y);
      ctx.lineTo(x + w, y);
      ctx.closePath();
      ctx.fill();
      // 雪层
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.moveTo(x, y - 16 * s);
      ctx.lineTo(x - w * 0.42, y - 3 * s);
      ctx.lineTo(x + w * 0.42, y - 3 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2f6b4f';
    }
  }

  function drawTracks(ctx) {
    const { top, bottom, count } = CFG.TRACKS;
    const step = (bottom - top) / count;
    ctx.save();
    for (let i = 0; i < count; i++) {
      const y = top + step * i;
      ctx.fillStyle = 'rgba(148, 163, 184, .16)';
      ctx.fillRect(0, y, W, step);
      // 践踏的小雪痕
      ctx.fillStyle = 'rgba(100, 116, 139, .22)';
      for (let x = 24; x < W; x += 46) {
        ctx.beginPath();
        ctx.ellipse(x, y + step * 0.5 + ((x / 46) % 2 ? 7 : -7), 3.2, 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawSnow(ctx, t, reduced) {
    // 天空
    const sky = ctx.createLinearGradient(0, 0, 0, SKY_H);
    sky.addColorStop(0, '#bfdbfe');
    sky.addColorStop(1, '#eef4fb');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, SKY_H);

    // 雪山
    for (const p of PEAKS) {
      ctx.fillStyle = '#dbe4ee';
      ctx.beginPath();
      ctx.moveTo(p.x - p.w / 2, SKY_H);
      ctx.lineTo(p.x, SKY_H - p.h);
      ctx.lineTo(p.x + p.w / 2, SKY_H);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(p.x, SKY_H - p.h);
      ctx.lineTo(p.x - p.w * 0.16, SKY_H - p.h * 0.55);
      ctx.lineTo(p.x + p.w * 0.1, SKY_H - p.h * 0.62);
      ctx.closePath();
      ctx.fill();
    }

    // 雪地
    const ground = ctx.createLinearGradient(0, SKY_H, 0, H);
    ground.addColorStop(0, '#f8fafc');
    ground.addColorStop(1, '#dde7f2');
    ctx.fillStyle = ground;
    ctx.fillRect(0, SKY_H, W, H - SKY_H);

    drawTracks(ctx);

    // 雪堆
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    const drifts = [[80, 748, 70, 16], [610, 178, 56, 13], [660, 760, 80, 18], [250, 188, 44, 10]];
    for (const [x, y, rx, ry] of drifts) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 远景松林
    const sway = reduced ? 0 : Math.sin(t * 0.6) * 1.2;
    const pines = [[40, SKY_H + 6, 0.9], [210, SKY_H + 2, 1.1], [430, SKY_H + 8, 0.85], [600, SKY_H + 4, 1.0], [690, SKY_H + 9, 0.8]];
    for (const [x, base, s] of pines) drawPine(ctx, x + sway, base, s);

    // 地平线分界
    ctx.fillStyle = 'rgba(100,116,139,.25)';
    ctx.fillRect(0, SKY_H - 2, W, 2);

    // 飘雪（确定性点阵随时间下移）
    if (!reduced) {
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      for (let i = 0; i < 46; i++) {
        const sx = (i * 137.5) % W;
        const speed = 26 + (i % 5) * 9;
        const sy = ((i * 89.3 + t * speed) % (H + 12)) - 6;
        const r = 1 + (i % 3) * 0.7;
        ctx.globalAlpha = 0.55 + (i % 4) * 0.12;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  root.XPScene = { drawSnow, SKY_H };
})(typeof window !== 'undefined' ? window : globalThis);
