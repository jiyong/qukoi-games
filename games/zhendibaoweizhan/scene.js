/* 阵地保卫战：战场背景与场地装饰 */
(function (root) {
  'use strict';

  const D = root.ZDData;
  const Art = root.ZDArt;

  function drawGround(ctx, size, t) {
    // 草地基底
    ctx.fillStyle = '#3f6b3a';
    ctx.fillRect(0, 0, size, size);

    // 棋盘深浅草纹
    const cell = 80;
    for (let y = 0; y < size / cell; y++) {
      for (let x = 0; x < size / cell; x++) {
        if ((x + y) % 2 === 0) {
          ctx.fillStyle = '#44743e';
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }

    // 外围环形警戒土路（敌人来路）
    ctx.save();
    ctx.strokeStyle = 'rgba(124,106,79,.55)';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(D.CFG.CENTER, D.CFG.CENTER, D.CFG.SPAWN_R - 30, 0, Art.TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(250,204,21,.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 12]);
    ctx.lineDashOffset = -t * 24;
    ctx.beginPath();
    ctx.arc(D.CFG.CENTER, D.CFG.CENTER, D.CFG.SPAWN_R - 30, 0, Art.TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 四角沙袋掩体装饰
    const corners = [
      [70, 70], [size - 70, 70], [70, size - 70], [size - 70, size - 70]
    ];
    for (const [x, y] of corners) {
      Art.shadow(ctx, x, y + 10, 26, 8);
      ctx.fillStyle = '#a8906b';
      for (let i = -1; i <= 1; i++) {
        Art.circle(ctx, x + i * 13, y, 9, '#b8a07a', '#7c6a4f', 2);
      }
      Art.circle(ctx, x, y - 9, 9, '#c4ad86', '#7c6a4f', 2);
    }
  }

  root.ZDScene = { drawGround };
})(typeof window !== 'undefined' ? window : globalThis);
