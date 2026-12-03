/* 雪原炮击：Canvas 绘制元素（木屋、加农炮、四种动物、弹药、火区、粒子） */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const D = root.XPData;
  const { CFG, ANIMALS } = D;

  function circle(ctx, x, y, r, fill, stroke, lw) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }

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
    ctx.fillStyle = 'rgba(51,65,85,.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // ---------- 木屋 ----------
  function drawCabin(ctx, ratio, t) {
    const { x, y, w, h } = CFG.CABIN;
    const left = x - w / 2, top = y - h / 2;
    shadow(ctx, x, y + h / 2 + 6, w * 0.55, 12);
    ctx.save();

    // 墙体
    ctx.fillStyle = '#8b5a2b';
    roundRect(ctx, left, top + 18, w, h - 18, 6);
    ctx.fill();
    ctx.strokeStyle = '#6b4420';
    ctx.lineWidth = 2;
    ctx.stroke();
    // 木板纹
    ctx.strokeStyle = 'rgba(74,48,22,.35)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(left + 4, top + 18 + i * (h - 18) / 4);
      ctx.lineTo(left + w - 4, top + 18 + i * (h - 18) / 4);
      ctx.stroke();
    }
    // 三角雪顶
    ctx.fillStyle = '#7c4a21';
    ctx.beginPath();
    ctx.moveTo(left - 8, top + 22);
    ctx.lineTo(x, top - 14);
    ctx.lineTo(left + w + 8, top + 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(left - 8, top + 22);
    ctx.lineTo(x, top - 14);
    ctx.lineTo(left + w + 8, top + 22);
    ctx.lineTo(left + w + 2, top + 15);
    ctx.lineTo(x, top - 8);
    ctx.lineTo(left - 2, top + 15);
    ctx.closePath();
    ctx.fill();
    // 门
    ctx.fillStyle = '#5b3a1c';
    roundRect(ctx, x - 11, y + 8, 22, h / 2 - 8, 4);
    ctx.fill();
    circle(ctx, x + 6, y + h / 2 - 12, 2, '#fbbf24');
    // 窗
    ctx.fillStyle = '#fde68a';
    roundRect(ctx, left + 10, top + 34, 18, 16, 3);
    ctx.fill();
    ctx.strokeStyle = '#5b3a1c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 20, top + 42); ctx.lineTo(x - 20, top + 50);
    ctx.moveTo(x - 29, top + 42); ctx.lineTo(x - 11, top + 42);
    ctx.stroke();

    // 低血量裂纹
    if (ratio < 0.7) {
      ctx.strokeStyle = 'rgba(31,41,55,.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(left + 14, top + 26);
      ctx.lineTo(left + 24, top + 44); ctx.lineTo(left + 18, top + 58);
      ctx.stroke();
    }
    if (ratio < 0.4) {
      ctx.beginPath();
      ctx.moveTo(left + w - 16, top + 30);
      ctx.lineTo(left + w - 26, top + 52); ctx.lineTo(left + w - 18, top + 66);
      ctx.stroke();
    }
    ctx.restore();

    // 头顶血量心
    ctx.save();
    const bw = w + 6;
    ctx.fillStyle = 'rgba(15,23,42,.55)';
    roundRect(ctx, left - 3, top - 30, bw + 6, 9, 4);
    ctx.fill();
    ctx.fillStyle = ratio > 0.4 ? '#4ade80' : '#ef4444';
    roundRect(ctx, left, top - 27, bw * Math.max(0, ratio), 3, 1.5);
    ctx.fill();
    ctx.restore();
  }

  // ---------- 加农炮 ----------
  function drawCannon(ctx, state, t) {
    const { x, y, r } = CFG.CANNON;
    shadow(ctx, x, y + r + 8, r * 1.15, 8);
    ctx.save();
    ctx.translate(x, y);

    // 轮子
    circle(ctx, -8, r - 2, 13, '#374151', '#111827', 3);
    circle(ctx, 10, r - 2, 13, '#374151', '#111827', 3);
    circle(ctx, -8, r - 2, 4, '#9ca3af');
    circle(ctx, 10, r - 2, 4, '#9ca3af');

    // 炮架
    ctx.fillStyle = '#7c4a21';
    roundRect(ctx, -r + 4, -6, r * 1.4, 18, 5);
    ctx.fill();
    ctx.strokeStyle = '#5b3a1c';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 炮管（随瞄准角旋转，后坐力沿炮管回缩）
    const recoil = state.recoilT > 0 ? state.recoilT / CFG.CANNON.recoilTime * 7 : 0;
    ctx.rotate(state.aimAngle);
    ctx.translate(-recoil, 0);
    ctx.fillStyle = '#1f2937';
    roundRect(ctx, 6, -8, 40, 16, 7);
    ctx.fill();
    ctx.strokeStyle = '#0b1220';
    ctx.lineWidth = 2;
    ctx.stroke();
    // 炮口
    ctx.fillStyle = '#0b1220';
    roundRect(ctx, 40, -10, 8, 20, 3);
    ctx.fill();
    ctx.restore();

    // 炮座核心
    ctx.save();
    ctx.translate(x, y);
    circle(ctx, 0, 0, r, '#4b5563', '#1f2937', 3);
    circle(ctx, 0, 0, r * 0.55, '#6b7280', '#374151', 2);
    ctx.restore();
  }

  // ---------- 动物 ----------
  function hpBar(ctx, a) {
    if (a.maxHp <= 1) return;
    const bw = a.radius * 2.1;
    ctx.save();
    ctx.fillStyle = 'rgba(15,23,42,.55)';
    roundRect(ctx, a.x - bw / 2 - 1, a.y - a.radius - 13, bw + 2, 6, 3);
    ctx.fill();
    ctx.fillStyle = a.type === 'yeti' ? '#a78bfa' : (a.hp / a.maxHp > 0.4 ? '#facc15' : '#ef4444');
    roundRect(ctx, a.x - bw / 2, a.y - a.radius - 12, bw * Math.max(0, a.hp / a.maxHp), 4, 2);
    ctx.fill();
    ctx.restore();
  }

  function legs(ctx, run, color, spread) {
    ctx.fillStyle = color;
    const swing = Math.sin(run) * 4;
    roundRect(ctx, -7, 8 + Math.max(0, swing), 5, 12 + Math.max(0, -swing), 2);
    ctx.fill();
    roundRect(ctx, 4, 8 + Math.max(0, -swing), 5, 12 + Math.max(0, swing), 2);
    ctx.fill();
  }

  function drawRabbit(ctx, a, t) {
    const run = a.phase;
    shadow(ctx, a.x, a.y + a.radius - 2, a.radius * 1.1, 6);
    ctx.save();
    ctx.translate(a.x, a.y);
    legs(ctx, run, '#94a3b8');
    // 长耳
    ctx.fillStyle = '#e5e7eb';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    for (const ex of [-5, 3]) {
      ctx.beginPath();
      ctx.ellipse(ex - 12, -a.radius - 6, 3.4, 11, -0.35, 0, TAU);
      ctx.fill(); ctx.stroke();
    }
    // 身体（朝左）
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.ellipse(0, 0, a.radius, a.radius * 0.82, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // 圆尾
    circle(ctx, a.radius - 4, 2, 5, '#ffffff', '#cbd5e1', 1);
    // 眼与鼻
    circle(ctx, -a.radius * 0.55, -3, 2.6, '#1f2937');
    circle(ctx, -a.radius + 1, 2, 2, '#f472b6');
    ctx.restore();
  }

  function drawFox(ctx, a) {
    const run = a.phase;
    shadow(ctx, a.x, a.y + a.radius - 2, a.radius * 1.2, 6);
    ctx.save();
    ctx.translate(a.x, a.y);
    legs(ctx, run, '#7c2d12', 3);
    // 大尾巴
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.ellipse(a.radius - 2, -2, 11, 5, 0.3, 0, TAU);
    ctx.fill();
    circle(ctx, a.radius + 7, 0, 4, '#fed7aa');
    // 身体
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.ellipse(0, 0, a.radius, a.radius * 0.78, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // 白腹
    ctx.fillStyle = '#ffedd5';
    ctx.beginPath();
    ctx.ellipse(-2, 6, a.radius * 0.7, a.radius * 0.32, 0, 0, TAU);
    ctx.fill();
    // 尖耳
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(-12, -a.radius + 2); ctx.lineTo(-8, -a.radius - 8); ctx.lineTo(-5, -a.radius + 2);
    ctx.fill();
    // 尖吻与眼
    ctx.fillStyle = '#ffedd5';
    ctx.beginPath();
    ctx.moveTo(-a.radius - 4, 1); ctx.lineTo(-a.radius + 2, -2); ctx.lineTo(-a.radius + 2, 5);
    ctx.closePath(); ctx.fill();
    circle(ctx, -a.radius * 0.5, -4, 2.4, '#1f2937');
    ctx.restore();
  }

  function drawBoar(ctx, a) {
    const run = a.phase;
    shadow(ctx, a.x, a.y + a.radius - 2, a.radius * 1.15, 8);
    ctx.save();
    ctx.translate(a.x, a.y);
    legs(ctx, run, '#292524', 4);
    // 粗壮身体
    ctx.fillStyle = '#57534e';
    roundRect(ctx, -a.radius, -a.radius * 0.78, a.radius * 2, a.radius * 1.55, 10);
    ctx.fill();
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 2;
    ctx.stroke();
    // 鬃毛
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 6, -a.radius * 0.78);
      ctx.lineTo(i * 6 - 2, -a.radius - 6);
      ctx.stroke();
    }
    // 吻部与獠牙
    ctx.fillStyle = '#44403c';
    roundRect(ctx, -a.radius - 8, -4, 12, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.moveTo(-a.radius - 6, 6); ctx.lineTo(-a.radius - 10, 12); ctx.lineTo(-a.radius - 3, 9);
    ctx.fill();
    circle(ctx, -a.radius * 0.45, -6, 2.6, '#fca5a5');
    ctx.restore();
  }

  function drawYeti(ctx, a, t) {
    const run = a.phase;
    const R = a.radius;
    shadow(ctx, a.x, a.y + R - 2, R * 1.15, 12);
    ctx.save();
    ctx.translate(a.x, a.y);

    // Boss 紫色警戒光弧（缓慢旋转）
    ctx.save();
    ctx.rotate(t * 1.1);
    ctx.strokeStyle = 'rgba(167,139,250,.75)';
    ctx.lineWidth = 3;
    ctx.setLineDash([15, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, R + 9, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // 长臂摆动
    ctx.strokeStyle = '#bfdbfe';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    const swing = Math.sin(run * 0.8) * 7;
    ctx.beginPath();
    ctx.moveTo(-7, -4); ctx.lineTo(-R - 9, 10 + swing);
    ctx.moveTo(9, -2); ctx.lineTo(R + 7, 12 - swing);
    ctx.stroke();
    // 双腿
    ctx.fillStyle = '#bfdbfe';
    roundRect(ctx, -15, R - 8, 14, 18, 6); ctx.fill();
    roundRect(ctx, 4, R - 8, 14, 18, 6); ctx.fill();
    // 庞大身躯
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.ellipse(0, 2, R * 1.02, R * 0.98, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 3;
    ctx.stroke();
    // 深蓝脸盘
    ctx.fillStyle = '#2563eb';
    roundRect(ctx, -20, -R + 10, 40, 32, 12);
    ctx.fill();
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 2;
    ctx.stroke();
    // 头顶冰晶冠
    ctx.fillStyle = '#bae6fd';
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 1.5;
    for (const ix of [-13, 0, 13]) {
      ctx.beginPath();
      ctx.moveTo(ix - 5, -R + 12);
      ctx.lineTo(ix, -R - 12);
      ctx.lineTo(ix + 5, -R + 12);
      ctx.fill(); ctx.stroke();
    }
    // 怒目与尖牙
    circle(ctx, -9, -R + 24, 3.6, '#0b1220');
    circle(ctx, 9, -R + 24, 3.6, '#0b1220');
    ctx.strokeStyle = '#0b1220';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-14, -R + 17); ctx.lineTo(-6, -R + 19);
    ctx.moveTo(14, -R + 17); ctx.lineTo(6, -R + 19);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(-7, -R + 36); ctx.lineTo(-3, -R + 43); ctx.lineTo(0, -R + 36);
    ctx.moveTo(7, -R + 36); ctx.lineTo(3, -R + 43); ctx.lineTo(0, -R + 36);
    ctx.fill();
    ctx.restore();
  }

  function drawAnimal(ctx, a, t) {
    if (a.type === 'rabbit') drawRabbit(ctx, a, t);
    else if (a.type === 'fox') drawFox(ctx, a, t);
    else if (a.type === 'boar') drawBoar(ctx, a, t);
    else drawYeti(ctx, a, t);

    if (a.hitFlash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.6, a.hitFlash * 5);
      ctx.fillStyle = '#ffffff';
      circle(ctx, a.x, a.y, a.radius + 2, '#ffffff');
      ctx.restore();
    }
    hpBar(ctx, a);
  }

  // ---------- 弹药 ----------
  function drawProjectile(ctx, p) {
    if (p.kind === 'snowball') {
      ctx.save();
      ctx.globalAlpha = 0.35;
      circle(ctx, p.x - p.vx * 0.02, p.y - p.vy * 0.02, p.radius * 0.8, '#bfdbfe');
      ctx.globalAlpha = 1;
      circle(ctx, p.x, p.y, p.radius, '#f8fafc', '#60a5fa', 2);
      ctx.restore();
    } else {
      // 炸弹：黑球 + 引信
      circle(ctx, p.x, p.y, p.radius, '#1f2937', '#0b1220', 2);
      ctx.strokeStyle = '#9ca3af';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - p.radius);
      ctx.quadraticCurveTo(p.x + 6, p.y - p.radius - 8, p.x + 10, p.y - p.radius - 4);
      ctx.stroke();
      circle(ctx, p.x + 11, p.y - p.radius - 5, 2.4, '#fbbf24');
    }
  }

  // ---------- 火区 ----------
  function drawFire(ctx, f, t) {
    const flicker = 1 + Math.sin(t * 13 + f.id) * 0.06;
    const r = f.r * flicker;
    const fade = f.ttl < 0.8 ? (Math.sin(t * 20) > 0 ? 0.55 : 0.9) : 1;
    const g = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, r);
    g.addColorStop(0, `rgba(254,240,138,${0.92 * fade})`);
    g.addColorStop(0.45, `rgba(251,146,60,${0.78 * fade})`);
    g.addColorStop(1, 'rgba(127,29,29,0)');
    ctx.save();
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(f.x, f.y, r, 0, TAU);
    ctx.fill();
    // 跳动的火舌
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * TAU + t * 1.7 + f.id;
      const rr = r * (0.45 + 0.25 * Math.sin(t * 9 + i * 2 + f.id));
      const fx = f.x + Math.cos(ang) * rr;
      const fy = f.y + Math.sin(ang) * rr;
      ctx.fillStyle = `rgba(253,224,71,${0.5 * fade})`;
      circle(ctx, fx, fy, 5 + 2 * Math.sin(t * 11 + i), '#fde047');
      ctx.globalAlpha *= 0.8;
    }
    ctx.restore();
  }

  // ---------- 粒子特效 ----------
  function drawParticle(ctx, p) {
    const k = p.t / p.max;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - k);
    if (p.kind === 'dot') {
      circle(ctx, p.x, p.y, p.r, p.color);
    } else if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3.5 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.3 + 0.7 * k), 0, TAU);
      ctx.stroke();
    } else if (p.kind === 'jet') {
      // 火焰喷射的瞬时锥形火光
      const a0 = Math.atan2(p.y0 - p.y, p.x0 - p.x);
      const len = Math.hypot(p.x - p.x0, p.y - p.y0);
      ctx.translate(p.x0, p.y0);
      ctx.rotate(a0);
      const grad = ctx.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, 'rgba(254,240,138,.95)');
      grad.addColorStop(0.6, 'rgba(251,146,60,.8)');
      grad.addColorStop(1, 'rgba(220,38,38,.15)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len, -26 * (1 - k * 0.4));
      ctx.lineTo(len, 26 * (1 - k * 0.4));
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'text') {
      ctx.fillStyle = p.color;
      ctx.font = `800 ${p.size || 16}px "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.restore();
  }

  root.XPArt = { drawCabin, drawCannon, drawAnimal, drawProjectile, drawFire, drawParticle };
})(typeof window !== 'undefined' ? window : globalThis);
