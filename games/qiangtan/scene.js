/* 抢滩登陆战：黎明天空、远海舰影、浪区、沙滩透视与阵地工事等静态场景 */
(function (root) {
  'use strict';

  const D = root.QTData;
  const { CFG } = D;
  const W = CFG.WORLD_W;
  const H = CFG.WORLD_H;
  const HZ = CFG.HORIZON_Y;

  function drawCloud(ctx, x, y, s) {
    ctx.fillStyle = 'rgba(226,232,240,.55)';
    ctx.beginPath();
    ctx.ellipse(x, y, 34 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 20 * s, y + 3 * s, 18 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 22 * s, y + 4 * s, 20 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 海平线处的敌军舰队剪影
  function drawShip(ctx, x, s) {
    ctx.fillStyle = 'rgba(30,41,59,.55)';
    ctx.beginPath();
    ctx.moveTo(x - 46 * s, HZ);
    ctx.lineTo(x + 40 * s, HZ);
    ctx.lineTo(x + 30 * s, HZ - 8 * s);
    ctx.lineTo(x - 38 * s, HZ - 8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - 6 * s, HZ - 22 * s, 12 * s, 14 * s);
    ctx.fillRect(x - 2 * s, HZ - 30 * s, 4 * s, 10 * s);
  }

  function drawWaves(ctx, t) {
    ctx.strokeStyle = 'rgba(224,242,254,.5)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const y = HZ + 10 + i * 12;
      const phase = t * (10 + i * 4) + i * 30;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 18) {
        const yy = y + Math.sin((x + phase) / 26) * 1.6;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // 拍岸浪线
    ctx.strokeStyle = 'rgba(241,245,249,.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const yy = CFG.SEA_Y + Math.sin((x + t * 26) / 34) * 2.4;
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // 沙滩上的透视横线与障碍物
  function drawBeachDetails(ctx, t) {
    // 透视浪痕
    ctx.strokeStyle = 'rgba(120,84,40,.16)';
    ctx.lineWidth = 1.2;
    for (let i = 1; i <= 7; i++) {
      const k = i / 7;
      const y = CFG.BEACH_Y + Math.pow(k, 1.55) * (H - CFG.BEACH_Y);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    // 弹坑
    const craters = [[120, 520, 26], [590, 580, 32], [470, 690, 22], [225, 640, 18], [640, 470, 16]];
    for (const [x, y, r] of craters) {
      const s = D.scaleAt(y);
      ctx.fillStyle = 'rgba(87,62,32,.35)';
      ctx.beginPath();
      ctx.ellipse(x, y, r * s, r * 0.42 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(68,46,22,.4)';
      ctx.beginPath();
      ctx.ellipse(x, y + 2 * s, r * 0.66 * s, r * 0.24 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // 反坦克拒马
    drawCzechHedgehog(ctx, 96, 600);
    drawCzechHedgehog(ctx, 618, 664);
    drawCzechHedgehog(ctx, 350, 736);
    // 远处铁丝网桩
    ctx.strokeStyle = 'rgba(71,85,105,.7)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      const x = 90 + i * 135;
      const y = 430 + (i % 2) * 14;
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 10); ctx.lineTo(x, y - 8); ctx.lineTo(x + 8, y + 10);
      ctx.stroke();
    }
  }

  function drawCzechHedgehog(ctx, x, y) {
    const s = D.scaleAt(y) * 1.05;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.strokeStyle = '#44403c';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-16, 12); ctx.lineTo(16, -12);
    ctx.moveTo(16, 12); ctx.lineTo(-16, -12);
    ctx.moveTo(0, -16); ctx.lineTo(0, 14);
    ctx.stroke();
    ctx.restore();
  }

  // 玩家阵地：沙袋掩体（静态部分）
  function drawBunkerSandbags(ctx) {
    const baseY = H - 6;
    ctx.fillStyle = '#57534e';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, baseY - 26);
    ctx.quadraticCurveTo(W / 2, baseY - 52, W, baseY - 26);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
    // 沙袋排
    for (let row = 0; row < 3; row++) {
      const y = baseY - 6 - row * 13;
      const inset = row * 26;
      const count = 14 - row * 2;
      const step = (W - inset * 2) / count;
      for (let i = 0; i < count; i++) {
        const x = inset + step * (i + 0.5) + (row % 2 ? step * 0.5 : 0);
        ctx.fillStyle = row % 2 ? '#a16207' : '#b45309';
        ctx.beginPath();
        ctx.ellipse(x, y, step * 0.46, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(69,40,8,.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  function drawBeach(ctx, t, reduced) {
    // 黎明天空
    const sky = ctx.createLinearGradient(0, 0, 0, HZ);
    sky.addColorStop(0, '#1e293b');
    sky.addColorStop(0.62, '#475569');
    sky.addColorStop(1, '#fdba74');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, HZ);
    // 旭日
    ctx.fillStyle = 'rgba(254,215,170,.9)';
    ctx.beginPath();
    ctx.arc(W * 0.5, HZ - 26, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(253,186,116,.25)';
    ctx.beginPath();
    ctx.arc(W * 0.5, HZ - 26, 52, 0, Math.PI * 2);
    ctx.fill();

    drawCloud(ctx, 130, 70, 1.1);
    drawCloud(ctx, 560, 110, 0.85);
    drawShip(ctx, 150, 0.8);
    drawShip(ctx, 600, 0.62);

    // 海面
    const sea = ctx.createLinearGradient(0, HZ, 0, CFG.SEA_Y);
    sea.addColorStop(0, '#155e75');
    sea.addColorStop(1, '#0e7490');
    ctx.fillStyle = sea;
    ctx.fillRect(0, HZ, W, CFG.SEA_Y - HZ);
    drawWaves(ctx, reduced ? 0 : t);

    // 沙滩
    const sand = ctx.createLinearGradient(0, CFG.SEA_Y, 0, H);
    sand.addColorStop(0, '#e7c08a');
    sand.addColorStop(1, '#c2935c');
    ctx.fillStyle = sand;
    ctx.fillRect(0, CFG.SEA_Y, W, H - CFG.SEA_Y);
    drawBeachDetails(ctx, reduced ? 0 : t);
    drawBunkerSandbags(ctx);

    // 海平线分界
    ctx.fillStyle = 'rgba(15,23,42,.5)';
    ctx.fillRect(0, HZ - 1.5, W, 2);
  }

  root.QTScene = { drawBeach, HORIZON_Y: HZ };
})(typeof window !== 'undefined' ? window : globalThis);
