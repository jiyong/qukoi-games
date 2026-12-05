/* 一笔画修路工：扁平几何美术（全部 Canvas 路径绘制，无图片资源） */
(function (root) {
  'use strict';

  function rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function arrow(ctx, x, y, s, dx, dy, color) {
    const cx = x + s / 2, cy = y + s / 2, a = s * 0.24;
    ctx.fillStyle = color;
    ctx.beginPath();
    if (dy === 1) {
      ctx.moveTo(cx, cy + a); ctx.lineTo(cx + a, cy - a * 0.5); ctx.lineTo(cx - a, cy - a * 0.5);
    } else if (dy === -1) {
      ctx.moveTo(cx, cy - a); ctx.lineTo(cx + a, cy + a * 0.5); ctx.lineTo(cx - a, cy + a * 0.5);
    } else if (dx === 1) {
      ctx.moveTo(cx + a, cy); ctx.lineTo(cx - a * 0.5, cy - a); ctx.lineTo(cx - a * 0.5, cy + a);
    } else {
      ctx.moveTo(cx - a, cy); ctx.lineTo(cx + a * 0.5, cy - a); ctx.lineTo(cx + a * 0.5, cy + a);
    }
    ctx.closePath(); ctx.fill();
  }

  // 障碍：深绿草地基 + 水坑
  function drawObstacle(ctx, x, y, s) {
    ctx.fillStyle = '#334135';
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath();
    ctx.ellipse(x + s * 0.5, y + s * 0.55, s * 0.28, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4d7c4f';
    for (const [gx, gy] of [[0.24, 0.24], [0.72, 0.3], [0.4, 0.78], [0.78, 0.72]]) {
      ctx.beginPath();
      ctx.arc(x + s * gx, y + s * gy, s * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 未施工泥地：棕底 + 碎石坑点
  function drawMud(ctx, x, y, s, alt) {
    ctx.fillStyle = alt ? '#8a5a34' : '#926238';
    rr(ctx, x + 1, y + 1, s - 2, s - 2, 6); ctx.fill();
    ctx.fillStyle = 'rgba(60,38,18,.35)';
    for (const [gx, gy, r] of [[0.3, 0.32, 0.05], [0.66, 0.28, 0.035], [0.42, 0.68, 0.045], [0.72, 0.62, 0.03]]) {
      ctx.beginPath();
      ctx.arc(x + s * gx, y + s * gy, s * r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 沥青路面（格底色，连通白线由 render 统一画）
  function drawAsphalt(ctx, x, y, s) {
    ctx.fillStyle = '#2b2f36';
    rr(ctx, x + 1, y + 1, s - 2, s - 2, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    for (const [gx, gy] of [[0.3, 0.4], [0.6, 0.7]]) {
      ctx.beginPath();
      ctx.arc(x + s * gx, y + s * gy, s * 0.03, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 水泥加固地：stage 2 原始浅灰 / 1 压过一次的碎石层 / 0 已成沥青
  function drawConcrete(ctx, x, y, s, stage) {
    if (stage === 0) { drawAsphalt(ctx, x, y, s); return; }
    if (stage === 1) {
      ctx.fillStyle = '#9aa3ad';
      rr(ctx, x + 1, y + 1, s - 2, s - 2, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(50,60,70,.55)';
      ctx.lineWidth = Math.max(1.5, s * 0.035);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + s * 0.24, y + s * 0.3); ctx.lineTo(x + s * 0.5, y + s * 0.52);
      ctx.lineTo(x + s * 0.4, y + s * 0.74);
      ctx.moveTo(x + s * 0.5, y + s * 0.52); ctx.lineTo(x + s * 0.74, y + s * 0.36);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#c3cad2';
      rr(ctx, x + 1, y + 1, s - 2, s - 2, 6); ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.font = `bold ${Math.round(s * 0.42)}px system-ui`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('2', x + s / 2, y + s / 2 + s * 0.03);
    }
  }

  // 立交桥：支架平台，h/v 灯亮表示该层尚待铺设
  function drawBridge(ctx, x, y, s, hLeft, vLeft) {
    ctx.fillStyle = '#5b6b7d';
    rr(ctx, x + 2, y + 2, s - 4, s - 4, 6); ctx.fill();
    // 四个支撑墩
    ctx.fillStyle = '#3d4857';
    for (const [gx, gy] of [[0.16, 0.16], [0.84, 0.16], [0.16, 0.84], [0.84, 0.84]]) {
      ctx.fillRect(x + s * gx - s * 0.05, y + s * gy - s * 0.05, s * 0.1, s * 0.1);
    }
    // 横向层灯（左右小条）
    ctx.fillStyle = hLeft ? '#fbbf24' : '#2b2f36';
    ctx.fillRect(x + s * 0.12, y + s * 0.46, s * 0.76, s * 0.08);
    // 纵向层灯（上下小条）
    ctx.fillStyle = vLeft ? '#fbbf24' : '#2b2f36';
    ctx.fillRect(x + s * 0.46, y + s * 0.12, s * 0.08, s * 0.76);
  }

  // 加油站：绿色油泵
  function drawGas(ctx, x, y, s, used) {
    drawMud(ctx, x, y, s, false);
    if (used) drawAsphalt(ctx, x, y, s);
    const cx = x + s / 2;
    ctx.fillStyle = used ? '#15803d' : '#22c55e';
    rr(ctx, cx - s * 0.2, y + s * 0.24, s * 0.4, s * 0.52, 4); ctx.fill();
    ctx.fillStyle = '#f0fdf4';
    ctx.fillRect(cx - s * 0.13, y + s * 0.32, s * 0.26, s * 0.16);
    ctx.fillStyle = '#14532d';
    ctx.font = `bold ${Math.round(s * 0.2)}px system-ui`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('油', cx, y + s * 0.4);
    ctx.strokeStyle = '#f0fdf4';
    ctx.lineWidth = s * 0.04;
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.2, y + s * 0.3);
    ctx.lineTo(cx + s * 0.3, y + s * 0.3); ctx.lineTo(cx + s * 0.3, y + s * 0.52);
    ctx.stroke();
  }

  // 单向通行地贴：黄底黑箭头
  function drawOneway(ctx, x, y, s, dx, dy, paved) {
    if (paved) { drawAsphalt(ctx, x, y, s); arrow(ctx, x, y, s, dx, dy, '#facc15'); return; }
    ctx.fillStyle = '#eab308';
    rr(ctx, x + 2, y + 2, s - 4, s - 4, 6); ctx.fill();
    arrow(ctx, x, y, s, dx, dy, '#1f2937');
  }

  // 施工基地（起点）：装饰收在中央，给压路机留出可视空间
  function drawStart(ctx, x, y, s) {
    ctx.fillStyle = '#ea580c';
    rr(ctx, x + 2, y + 2, s - 4, s - 4, 6); ctx.fill();
    ctx.save();
    ctx.translate(x + s / 2, y + s / 2);
    ctx.scale(0.72, 0.72);
    ctx.translate(-s / 2, -s / 2);
    // 黑白斜纹路障
    ctx.save();
    rr(ctx, x + s * 0.16, y + s * 0.58, s * 0.68, s * 0.16, 3); ctx.clip();
    for (let i = -2; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#1f2937' : '#f8fafc';
      ctx.save();
      ctx.translate(x + s * 0.16 + i * s * 0.14, y + s * 0.58);
      ctx.transform(1, 0, -0.6, 1, 0, 0);
      ctx.fillRect(0, 0, s * 0.1, s * 0.16);
      ctx.restore();
    }
    ctx.restore();
    // 小旗
    ctx.strokeStyle = '#fff7ed';
    ctx.lineWidth = s * 0.05;
    ctx.beginPath(); ctx.moveTo(x + s * 0.28, y + s * 0.26); ctx.lineTo(x + s * 0.28, y + s * 0.58); ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(x + s * 0.28, y + s * 0.26); ctx.lineTo(x + s * 0.54, y + s * 0.34); ctx.lineTo(x + s * 0.28, y + s * 0.42);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // 通车大门：未通车红栏，通车后绿勾
  function drawEnd(ctx, x, y, s, open) {
    ctx.fillStyle = open ? '#15803d' : '#7f1d1d';
    rr(ctx, x + 2, y + 2, s - 4, s - 4, 6); ctx.fill();
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(x + s * 0.14, y + s * 0.2, s * 0.1, s * 0.6);
    ctx.fillRect(x + s * 0.76, y + s * 0.2, s * 0.1, s * 0.6);
    if (open) {
      ctx.strokeStyle = '#bbf7d0';
      ctx.lineWidth = s * 0.09;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + s * 0.32, y + s * 0.52);
      ctx.lineTo(x + s * 0.46, y + s * 0.66);
      ctx.lineTo(x + s * 0.7, y + s * 0.34);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(x + s * 0.24, y + s * 0.44, s * 0.52, s * 0.12);
      ctx.fillRect(x + s * 0.24, y + s * 0.62, s * 0.52, s * 0.12);
    }
  }

  // 压路机：dir 为 [dx,dy]
  function drawRoller(ctx, x, y, s, dir) {
    const cx = x + s / 2, cy = y + s / 2;
    ctx.save();
    ctx.translate(cx, cy);
    const ang = dir[0] === 1 ? 0 : dir[0] === -1 ? Math.PI : dir[1] === 1 ? Math.PI / 2 : -Math.PI / 2;
    ctx.rotate(ang);
    // 滚轮（前方，+x 方向）
    ctx.fillStyle = '#1f2937';
    rr(ctx, s * 0.12, -s * 0.26, s * 0.26, s * 0.52, 6); ctx.fill();
    ctx.strokeStyle = '#4b5563';
    ctx.lineWidth = 2;
    rr(ctx, s * 0.12, -s * 0.26, s * 0.26, s * 0.52, 6); ctx.stroke();
    // 车身
    ctx.fillStyle = '#f59e0b';
    rr(ctx, -s * 0.3, -s * 0.24, s * 0.44, s * 0.48, 6); ctx.fill();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 2;
    rr(ctx, -s * 0.3, -s * 0.24, s * 0.44, s * 0.48, 6); ctx.stroke();
    // 驾驶室
    ctx.fillStyle = '#e0f2fe';
    rr(ctx, -s * 0.24, -s * 0.18, s * 0.2, s * 0.36, 4); ctx.fill();
    ctx.fillStyle = '#0ea5e9';
    rr(ctx, -s * 0.24, s * 0.06, s * 0.2, s * 0.12, 3); ctx.fill();
    // 警示灯
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(-s * 0.14, -s * 0.26, s * 0.05, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  root.OSArt = {
    rr, arrow, drawObstacle, drawMud, drawAsphalt, drawConcrete, drawBridge,
    drawGas, drawOneway, drawStart, drawEnd, drawRoller
  };
})(typeof window !== 'undefined' ? window : globalThis);
