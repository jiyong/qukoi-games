/* 赛车风云：Canvas 绘制元素（赛车、道具、特效） */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function shadow(ctx, x, y, rx, ry) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // 俯视赛车：车头朝向屏幕上方（y 较小一侧）
  function drawCar(ctx, x, y, w, h, car, opts) {
    opts = opts || {};
    const t = opts.time || 0;
    shadow(ctx, x, y + h * 0.42, w * 0.55, h * 0.16);

    // 氮气火焰
    if (opts.boost) {
      const fl = h * (0.22 + 0.1 * Math.sin(t * 40));
      ctx.save();
      const grad = ctx.createLinearGradient(0, y + h / 2, 0, y + h / 2 + fl);
      grad.addColorStop(0, '#fff7cc');
      grad.addColorStop(0.5, '#ffb020');
      grad.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.18, y + h * 0.46);
      ctx.lineTo(x + w * 0.18, y + h * 0.46);
      ctx.lineTo(0, y + h * 0.46 + fl);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 状态光环
    if (opts.effect === 'fast' || opts.effect === 'slow') {
      ctx.save();
      ctx.strokeStyle = opts.effect === 'fast' ? 'rgba(74,222,128,.9)' : 'rgba(248,113,113,.9)';
      ctx.lineWidth = 3;
      const pulse = 1 + 0.06 * Math.sin(t * 10);
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.62 * pulse, h * 0.56 * pulse, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 四个车轮
    ctx.fillStyle = '#15181d';
    const ww = w * 0.16, wh = h * 0.2;
    roundRect(ctx, x - w / 2 - ww * 0.35, y - h * 0.36, ww, wh, 3); ctx.fill();
    roundRect(ctx, x + w / 2 - ww * 0.65, y - h * 0.36, ww, wh, 3); ctx.fill();
    roundRect(ctx, x - w / 2 - ww * 0.35, y + h * 0.16, ww, wh, 3); ctx.fill();
    roundRect(ctx, x + w / 2 - ww * 0.65, y + h * 0.16, ww, wh, 3); ctx.fill();

    // 车身
    ctx.save();
    roundRect(ctx, x - w * 0.42, y - h * 0.48, w * 0.84, h * 0.96, w * 0.16);
    ctx.fillStyle = car.color;
    ctx.fill();
    ctx.lineWidth = opts.isPlayer ? 3 : 1.5;
    ctx.strokeStyle = opts.isPlayer ? '#fde047' : 'rgba(0,0,0,.55)';
    ctx.stroke();

    // 前挡风玻璃（车头一端）
    ctx.fillStyle = 'rgba(15,23,42,.85)';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.26, y - h * 0.3);
    ctx.lineTo(x + w * 0.26, y - h * 0.3);
    ctx.lineTo(x + w * 0.2, y - h * 0.08);
    ctx.lineTo(x - w * 0.2, y - h * 0.08);
    ctx.closePath();
    ctx.fill();

    // 座舱 / 头盔
    ctx.fillStyle = car.accent;
    roundRect(ctx, x - w * 0.18, y - h * 0.04, w * 0.36, h * 0.2, 4);
    ctx.fill();

    // 后窗
    ctx.fillStyle = 'rgba(15,23,42,.7)';
    roundRect(ctx, x - w * 0.22, y + h * 0.2, w * 0.44, h * 0.1, 3);
    ctx.fill();

    // 车灯
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(x - w * 0.34, y - h * 0.46, w * 0.16, h * 0.035);
    ctx.fillRect(x + w * 0.18, y - h * 0.46, w * 0.16, h * 0.035);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(x - w * 0.34, y + h * 0.43, w * 0.16, h * 0.035);
    ctx.fillRect(x + w * 0.18, y + h * 0.43, w * 0.16, h * 0.035);
    ctx.restore();

    // 车号
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.beginPath();
    ctx.arc(x, y + h * 0.06, w * 0.15, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.font = `bold ${Math.round(w * 0.2)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.no), x, y + h * 0.07);
    ctx.restore();
  }

  // 路面道具：加速带（绿↑）/ 减速带（红↓）
  function drawPickup(ctx, x, y, size, type, time) {
    const pulse = 1 + 0.08 * Math.sin(time * 6 + x * 0.01);
    const s = size * pulse;
    const main = type === 'fast' ? '#16a34a' : '#dc2626';
    const light = type === 'fast' ? '#86efac' : '#fca5a5';
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 0.92;
    // 发光底
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 0.75);
    grad.addColorStop(0, light);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.75, 0, TAU);
    ctx.fill();
    // 菱形牌
    ctx.rotate(Math.PI / 4);
    roundRect(ctx, -s * 0.32, -s * 0.32, s * 0.64, s * 0.64, 8);
    ctx.fillStyle = main;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.rotate(-Math.PI / 4);
    // 箭头
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const dir = type === 'fast' ? -1 : 1;
    for (const off of [-7, 7]) {
      ctx.beginPath();
      ctx.moveTo(off, dir * 12);
      ctx.lineTo(off, dir * -4);
      ctx.moveTo(off - 6, dir * 2);
      ctx.lineTo(off, dir * -5);
      ctx.lineTo(off + 6, dir * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  root.SCArt = { TAU, roundRect, shadow, drawCar, drawPickup };
})(typeof window !== 'undefined' ? window : globalThis);
