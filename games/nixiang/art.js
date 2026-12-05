/* 逆向推箱子：扁平几何美术（全部 Canvas 路径绘制，无图片资源） */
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

  // 地板：棋盘双色
  function drawFloor(ctx, x, y, s, alt) {
    ctx.fillStyle = alt ? '#dde4ec' : '#e8edf3';
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = 'rgba(100,116,139,.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
  }

  function drawWall(ctx, x, y, s) {
    ctx.fillStyle = '#475569';
    rr(ctx, x + 1, y + 1, s - 2, s - 2, 7); ctx.fill();
    ctx.fillStyle = '#64748b';
    rr(ctx, x + 3, y + 3, s - 6, s * 0.32, 5); ctx.fill();
    ctx.fillStyle = 'rgba(15,23,42,.28)';
    rr(ctx, x + 3, y + s * 0.62, s - 6, s * 0.3, 4); ctx.fill();
  }

  // 未塌陷的裂纹地板
  function drawCrack(ctx, x, y, s) {
    drawFloor(ctx, x, y, s, true);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = Math.max(1.5, s * 0.035);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + s * 0.28, y + s * 0.2);
    ctx.lineTo(x + s * 0.46, y + s * 0.46);
    ctx.lineTo(x + s * 0.38, y + s * 0.72);
    ctx.moveTo(x + s * 0.46, y + s * 0.46);
    ctx.lineTo(x + s * 0.72, y + s * 0.32);
    ctx.moveTo(x + s * 0.46, y + s * 0.46);
    ctx.lineTo(x + s * 0.66, y + s * 0.78);
    ctx.stroke();
  }

  // 塌陷后的深坑
  function drawPit(ctx, x, y, s) {
    ctx.fillStyle = '#1e293b';
    rr(ctx, x + 4, y + 4, s - 8, s - 8, 6); ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    rr(ctx, x + 4, y + 4, s - 8, s - 8, 6); ctx.stroke();
  }

  // 出口传送带：绿色底 + 滚动深色斜纹
  function drawExit(ctx, x, y, s, t, reduced) {
    ctx.fillStyle = '#16a34a';
    rr(ctx, x + 3, y + 3, s - 6, s - 6, 8); ctx.fill();
    ctx.save();
    rr(ctx, x + 3, y + 3, s - 6, s - 6, 8); ctx.clip();
    ctx.strokeStyle = 'rgba(21,128,61,.85)';
    ctx.lineWidth = s * 0.1;
    const shift = reduced ? 0 : (t * 26) % (s * 0.5);
    for (let i = -2; i < 5; i++) {
      const bx = x + i * s * 0.5 + shift;
      ctx.beginPath();
      ctx.moveTo(bx, y + s);
      ctx.lineTo(bx + s * 0.34, y);
      ctx.stroke();
    }
    ctx.restore();
    // 中央向上箭头表示运走
    ctx.fillStyle = '#dcfce7';
    const cx = x + s / 2, cy = y + s / 2, a = s * 0.18;
    ctx.beginPath();
    ctx.moveTo(cx, cy - a);
    ctx.lineTo(cx + a, cy + a * 0.4);
    ctx.lineTo(cx + a * 0.45, cy + a * 0.4);
    ctx.lineTo(cx + a * 0.45, cy + a);
    ctx.lineTo(cx - a * 0.45, cy + a);
    ctx.lineTo(cx - a * 0.45, cy + a * 0.4);
    ctx.lineTo(cx - a, cy + a * 0.4);
    ctx.closePath();
    ctx.fill();
  }

  // 蓝色按钮
  function drawButton(ctx, x, y, s, pressed) {
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pressed ? '#60a5fa' : '#3b82f6';
    ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, pressed ? s * 0.24 : s * 0.3, 0, Math.PI * 2); ctx.fill();
    if (pressed) {
      ctx.strokeStyle = 'rgba(147,197,253,.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.36, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // 大门：关闭为金属红门，开启只留绿色门框
  function drawDoor(ctx, x, y, s, open) {
    if (open) {
      ctx.fillStyle = 'rgba(22,163,74,.16)';
      ctx.fillRect(x + 2, y + 2, s - 4, s - 4);
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      rr(ctx, x + 3, y + 3, s - 6, s - 6, 6); ctx.stroke();
      ctx.setLineDash([]);
      return;
    }
    ctx.fillStyle = '#7f1d1d';
    rr(ctx, x + 2, y + 2, s - 4, s - 4, 6); ctx.fill();
    ctx.strokeStyle = '#fecaca';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.5, y + s * 0.16); ctx.lineTo(x + s * 0.5, y + s * 0.84);
    ctx.stroke();
    ctx.fillStyle = '#fca5a5';
    ctx.beginPath(); ctx.arc(x + s * 0.62, y + s / 2, s * 0.07, 0, Math.PI * 2); ctx.fill();
  }

  // 单向门：紫色地贴 + 白色箭头
  function drawGate(ctx, x, y, s, dx, dy) {
    ctx.fillStyle = '#ede9fe';
    ctx.fillRect(x, y, s, s);
    ctx.fillStyle = '#8b5cf6';
    rr(ctx, x + 4, y + 4, s - 8, s - 8, 8); ctx.fill();
    ctx.fillStyle = '#ffffff';
    const cx = x + s / 2, cy = y + s / 2, a = s * 0.22;
    ctx.beginPath();
    if (dy === 1) { // 下
      ctx.moveTo(cx, cy + a); ctx.lineTo(cx + a, cy - a * 0.4); ctx.lineTo(cx - a, cy - a * 0.4);
    } else if (dy === -1) { // 上
      ctx.moveTo(cx, cy - a); ctx.lineTo(cx + a, cy + a * 0.4); ctx.lineTo(cx - a, cy + a * 0.4);
    } else if (dx === 1) { // 右
      ctx.moveTo(cx + a, cy); ctx.lineTo(cx - a * 0.4, cy - a); ctx.lineTo(cx - a * 0.4, cy + a);
    } else { // 左
      ctx.moveTo(cx - a, cy); ctx.lineTo(cx + a * 0.4, cy - a); ctx.lineTo(cx + a * 0.4, cy + a);
    }
    ctx.closePath(); ctx.fill();
  }

  // 箱子：wood 木箱 / iron 铁箱 / blue 电源蓝箱
  function drawBox(ctx, x, y, s, kind) {
    const pad = s * 0.1;
    if (kind === 'iron') {
      ctx.fillStyle = '#475569';
      rr(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2, 7); ctx.fill();
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 3;
      rr(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2, 7); ctx.stroke();
      // 铆钉
      ctx.fillStyle = '#cbd5e1';
      const r = s * 0.05;
      [[0.22, 0.22], [0.78, 0.22], [0.22, 0.78], [0.78, 0.78]].forEach(([px, py]) => {
        ctx.beginPath(); ctx.arc(x + s * px, y + s * py, r, 0, Math.PI * 2); ctx.fill();
      });
      // 拉环
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = s * 0.06;
      ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.16, 0, Math.PI * 2); ctx.stroke();
    } else if (kind === 'blue') {
      ctx.fillStyle = '#1d4ed8';
      rr(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2, 7); ctx.fill();
      ctx.strokeStyle = '#1e3a8a'; ctx.lineWidth = 3;
      rr(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2, 7); ctx.stroke();
      // 闪电标识
      ctx.fillStyle = '#fde047';
      const cx = x + s / 2;
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.06, y + s * 0.2);
      ctx.lineTo(cx - s * 0.14, y + s * 0.52);
      ctx.lineTo(cx - s * 0.02, y + s * 0.52);
      ctx.lineTo(cx - s * 0.06, y + s * 0.8);
      ctx.lineTo(cx + s * 0.14, y + s * 0.46);
      ctx.lineTo(cx + s * 0.02, y + s * 0.46);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = '#b45309';
      rr(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2, 7); ctx.fill();
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 3;
      rr(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2, 7); ctx.stroke();
      // X 形箱板纹
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + s * 0.22, y + s * 0.22); ctx.lineTo(x + s * 0.78, y + s * 0.78);
      ctx.moveTo(x + s * 0.78, y + s * 0.22); ctx.lineTo(x + s * 0.22, y + s * 0.78);
      ctx.stroke();
    }
  }

  // 黄帽搬运工；dir 朝向，grabbing 时手套高亮
  function drawPlayer(ctx, x, y, s, dir, grabbing) {
    const cx = x + s / 2;
    // 身体
    ctx.fillStyle = '#0ea5e9';
    rr(ctx, x + s * 0.26, y + s * 0.46, s * 0.48, s * 0.36, 8); ctx.fill();
    // 脸
    ctx.fillStyle = '#fcd9b6';
    ctx.beginPath(); ctx.arc(cx, y + s * 0.38, s * 0.2, 0, Math.PI * 2); ctx.fill();
    // 安全帽
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(cx, y + s * 0.34, s * 0.21, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(cx - s * 0.24, y + s * 0.32, s * 0.48, s * 0.06);
    // 帽檐朝向
    ctx.fillStyle = '#eab308';
    const br = s * 0.1;
    if (dir === 'left') ctx.fillRect(cx - s * 0.3, y + s * 0.32, br, s * 0.06);
    else if (dir === 'right') ctx.fillRect(cx + s * 0.2, y + s * 0.32, br, s * 0.06);
    // 眼睛（朝向）
    ctx.fillStyle = '#1f2937';
    const eyeDX = dir === 'left' ? -s * 0.05 : dir === 'right' ? s * 0.05 : 0;
    const eyeDY = dir === 'up' ? -s * 0.03 : s * 0.01;
    ctx.beginPath(); ctx.arc(cx - s * 0.07 + eyeDX, y + s * 0.38 + eyeDY, s * 0.028, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + s * 0.07 + eyeDX, y + s * 0.38 + eyeDY, s * 0.028, 0, Math.PI * 2); ctx.fill();
    // 手套
    ctx.fillStyle = grabbing ? '#f97316' : '#f8fafc';
    const gy = y + s * 0.6, gx = s * 0.1;
    ctx.beginPath(); ctx.arc(cx - s * 0.24, gy, gx, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + s * 0.24, gy, gx, 0, Math.PI * 2); ctx.fill();
  }

  root.NXArt = {
    rr, drawFloor, drawWall, drawCrack, drawPit, drawExit,
    drawButton, drawDoor, drawGate, drawBox, drawPlayer
  };
})(typeof window !== 'undefined' ? window : globalThis);
