/* 几何弹球：战场背景与警戒线 */
(function (root) {
  'use strict';

  const D = root.GBData;
  const { CFG } = D;

  function drawBackground(ctx, t) {
    const g = ctx.createLinearGradient(0, 0, 0, CFG.H);
    g.addColorStop(0, '#101736');
    g.addColorStop(0.55, '#0c1230');
    g.addColorStop(1, '#080d22');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CFG.W, CFG.H);

    // 网格点阵
    ctx.fillStyle = 'rgba(148, 163, 255, .10)';
    const gap = 28;
    for (let y = gap; y < CFG.H; y += gap) {
      for (let x = gap; x < CFG.W; x += gap) {
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }

    // 顶部氛围光
    const glow = ctx.createRadialGradient(CFG.W / 2, -40, 10, CFG.W / 2, -40, 320);
    glow.addColorStop(0, 'rgba(99, 102, 241, .22)');
    glow.addColorStop(1, 'rgba(99, 102, 241, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, CFG.W, 260);
  }

  function drawDangerLine(ctx, t) {
    const y = CFG.DANGER_Y + CFG.BLOCK_HALF + 4;
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 113, 113, .75)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -t * 26;
    ctx.shadowColor = 'rgba(248, 113, 113, .8)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(CFG.W - 8, y);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(248, 113, 113, .85)';
    ctx.font = '700 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('警戒线', CFG.W - 10, y - 4);
  }

  root.GBScene = { drawBackground, drawDangerLine };
})(typeof window !== 'undefined' ? window : globalThis);
