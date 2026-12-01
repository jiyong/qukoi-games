/* 方块打鸟：Canvas 绘制元素（方块、三类鸟、发射台、迷你炮、放置虚影、瞄准环、基地与粒子） */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;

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
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function hpBar(ctx, x, y, w, ratio) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    roundRect(ctx, x - w / 2 - 1, y - 1, w + 2, 6, 3);
    ctx.fill();
    ctx.fillStyle = ratio > 0.5 ? '#4ade80' : ratio > 0.25 ? '#facc15' : '#ef4444';
    roundRect(ctx, x - w / 2, y, w * Math.max(0, ratio), 4, 2);
    ctx.fill();
    ctx.restore();
  }

  // ---------- 方块 ----------
  // stats 来自 DNData.blockStats；angle 为飞行旋转角，静止时为 0
  function drawBlock(ctx, x, y, stats, angle, t) {
    const r = stats.radius;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle || 0);
    shadow(ctx, 0, r * 0.85, r * 0.9, r * 0.32);
    const def = root.DNData.BLOCK_MAP[stats.id];
    const base = def.color, edge = def.edge;

    roundRect(ctx, -r, -r, r * 2, r * 2, r * 0.28);
    ctx.fillStyle = base; ctx.fill();
    ctx.strokeStyle = edge; ctx.lineWidth = 2.5; ctx.stroke();

    // 各材质纹理
    ctx.lineWidth = 1.6;
    if (stats.id === 'wood') {
      ctx.strokeStyle = 'rgba(120,53,15,.55)';
      for (const oy of [-r * 0.4, r * 0.15, r * 0.6]) {
        ctx.beginPath();
        ctx.arc(-r * 0.2, oy, r * 0.5, -0.6, 0.9);
        ctx.stroke();
      }
    } else if (stats.id === 'stone') {
      ctx.fillStyle = 'rgba(226,232,240,.35)';
      circle(ctx, -r * 0.35, -r * 0.3, r * 0.16, 'rgba(226,232,240,.4)');
      circle(ctx, r * 0.3, r * 0.25, r * 0.22, 'rgba(51,65,85,.35)');
      circle(ctx, r * 0.25, -r * 0.45, r * 0.12, 'rgba(226,232,240,.3)');
    } else if (stats.id === 'iron') {
      ctx.fillStyle = 'rgba(148,163,184,.8)';
      for (const sx of [-0.55, 0.55]) for (const sy of [-0.55, 0.55]) circle(ctx, sx * r, sy * r, 2.4, '#94a3b8', '#0f172a', 1);
      ctx.strokeStyle = 'rgba(148,163,184,.45)';
      ctx.beginPath(); ctx.moveTo(-r * 0.8, 0); ctx.lineTo(r * 0.8, 0); ctx.stroke();
    } else if (stats.id === 'steel') {
      const g = ctx.createLinearGradient(-r, -r, r, r);
      g.addColorStop(0, 'rgba(224,242,254,.55)');
      g.addColorStop(0.5, 'rgba(224,242,254,0)');
      g.addColorStop(1, 'rgba(8,47,73,.5)');
      roundRect(ctx, -r, -r, r * 2, r * 2, r * 0.28);
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(165,243,252,.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 0.55); ctx.lineTo(r * 0.55, r * 0.55); ctx.stroke();
    } else {
      // 晶钻：切面与周期闪光
      ctx.fillStyle = 'rgba(233,213,255,.5)';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.8); ctx.lineTo(r * 0.7, -r * 0.1); ctx.lineTo(0, r * 0.8);
      ctx.lineTo(-r * 0.7, -r * 0.1); ctx.closePath(); ctx.fill();
      const sparkle = 0.4 + 0.4 * Math.sin(t * 3);
      ctx.fillStyle = `rgba(255,255,255,${sparkle})`;
      circle(ctx, -r * 0.25, -r * 0.3, r * 0.14, `rgba(255,255,255,${sparkle})`);
    }

    // 等级角标：1-3 个小点
    ctx.fillStyle = '#fef3c7';
    for (let i = 0; i < stats.level; i++) {
      circle(ctx, -r * 0.55 + i * r * 0.42, r * 0.62, 2.6, '#fde68a', '#92400e', 1);
    }
    ctx.restore();
  }

  // ---------- 鸟类 ----------
  function birdBody(ctx, r, color, belly, wing, t, b) {
    const flap = Math.sin(t * 12 + b.phase) * 0.55;
    // 翅膀
    ctx.save();
    ctx.fillStyle = wing;
    ctx.beginPath();
    ctx.ellipse(-r * 0.25, -r * 0.15, r * 0.75, r * 0.34, -0.5 + flap, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(r * 0.25, -r * 0.15, r * 0.75, r * 0.34, 0.5 - flap, 0, TAU);
    ctx.fill();
    ctx.restore();
    // 身体
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.82, 0, 0, TAU); ctx.fill();
    // 肚皮
    ctx.fillStyle = belly;
    ctx.beginPath(); ctx.ellipse(0, r * 0.28, r * 0.58, r * 0.42, 0, 0, TAU); ctx.fill();
  }

  function drawBird(ctx, b, t) {
    const def = root.DNData.BIRDS[b.type];
    const r = b.radius;
    const stunned = b.stunT > 0;
    const flash = b.flinchT > 0;
    shadow(ctx, b.x, b.y + r * 0.85, r * 0.9, r * 0.28);

    ctx.save();
    ctx.translate(b.x, b.y);
    if (stunned) ctx.rotate(Math.sin(t * 8) * 0.12);

    if (b.type === 'eagle') {
      // 鹰：宽大展翼、红棕身躯、白尾
      const flap = Math.sin(t * 6 + b.phase) * 0.35;
      ctx.fillStyle = '#5b2118';
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.rotate(side * (0.18 + flap));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(side * r * 1.5, -r * 0.5);
        ctx.lineTo(side * r * 1.25, r * 0.12);
        ctx.lineTo(side * r * 0.2, r * 0.2);
        ctx.closePath(); ctx.fill();
        // 翼尖飞羽
        ctx.strokeStyle = '#3f1410'; ctx.lineWidth = 2;
        for (let i = 1; i <= 3; i++) {
          ctx.beginPath();
          ctx.moveTo(side * r * (0.55 + i * 0.25), -r * 0.18);
          ctx.lineTo(side * r * (0.62 + i * 0.25), r * 0.22);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.fillStyle = def.color;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.78, r * 0.7, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f1f5f9'; // 白头
      circle(ctx, 0, -r * 0.28, r * 0.4, '#f1f5f9', '#94a3b8', 1.5);
      // 喙
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.2); ctx.lineTo(r * 0.55, -r * 0.1); ctx.lineTo(0, r * 0.02);
      ctx.closePath(); ctx.fill();
      circle(ctx, r * 0.12, -r * 0.34, 3.4, '#111827');
      ctx.fillStyle = '#e2e8f0'; // 尾羽
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, r * 0.45); ctx.lineTo(0, r * 0.95); ctx.lineTo(r * 0.3, r * 0.45);
      ctx.closePath(); ctx.fill();
    } else {
      birdBody(ctx, r, def.color, def.belly, b.type === 'magpie' ? '#111827' : '#854d0e', t, b);
      // 尾羽
      ctx.fillStyle = b.type === 'magpie' ? '#0b1220' : '#713f12';
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, r * 0.4);
      ctx.lineTo(0, r * (b.type === 'magpie' ? 1.25 : 0.95));
      ctx.lineTo(r * 0.2, r * 0.4);
      ctx.closePath(); ctx.fill();
      // 头与喙
      circle(ctx, 0, -r * 0.32, r * 0.42, b.type === 'magpie' ? '#0b1220' : '#854d0e');
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(r * 0.28, -r * 0.3); ctx.lineTo(r * 0.62, -r * 0.22); ctx.lineTo(r * 0.28, -r * 0.16);
      ctx.closePath(); ctx.fill();
      circle(ctx, r * 0.12, -r * 0.4, 2.8, '#fef9c3', '#1f2937', 0.8);
      circle(ctx, r * 0.13, -r * 0.4, 1.3, '#111827');
      if (b.type === 'magpie') {
        // 喜鹊白翅斑
        ctx.fillStyle = '#e5e7eb';
        ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.1, r * 0.28, r * 0.14, -0.5, 0, TAU); ctx.fill();
      }
    }

    if (flash) {
      ctx.fillStyle = 'rgba(255,255,255,.65)';
      ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.82, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();

    // 眩晕星环
    if (stunned) {
      ctx.save();
      ctx.fillStyle = '#fde047';
      for (let i = 0; i < 3; i++) {
        const a = t * 4 + i * TAU / 3;
        const sx = b.x + Math.cos(a) * r * 0.9;
        const sy = b.y - r * 0.95 + Math.sin(a) * r * 0.28;
        star(ctx, sx, sy, 5, 4.5, 2);
      }
      ctx.restore();
    }

    if (b.hp < b.maxHp) hpBar(ctx, b.x, b.y - r - 12, b.type === 'eagle' ? 84 : 30, b.hp / b.maxHp);
  }

  function star(ctx, x, y, points, outer, inner) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const rr = i % 2 === 0 ? outer : inner;
      const a = -Math.PI / 2 + i * Math.PI / points;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  }

  // ---------- 地面发射台（待发方块的底座） ----------
  function drawPad(ctx, cfg, t) {
    const { x, y } = cfg;
    shadow(ctx, x, y + 14, 30, 9);
    ctx.save();
    ctx.fillStyle = '#4b5563';
    ctx.beginPath(); ctx.ellipse(x, y + 8, 30, 13, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#6b7280';
    ctx.beginPath(); ctx.ellipse(x, y + 4, 24, 10, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y + 2, 18, 7, 0, Math.PI, TAU); ctx.stroke();
    // 呼吸光圈提示可发射
    const pulse = 0.25 + 0.18 * Math.sin(t * 3);
    ctx.strokeStyle = `rgba(254,240,138,${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(x, y + 6, 30, 13, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  // ---------- 迷你发射炮 ----------
  function drawTurret(ctx, t, time) {
    const def = root.DNData.BLOCK_MAP[t.type];
    shadow(ctx, t.x, t.y + 10, 22, 7);
    ctx.save();
    // 底座
    ctx.fillStyle = '#374151';
    ctx.beginPath(); ctx.ellipse(t.x, t.y + 6, 22, 10, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = def.edge;
    circle(ctx, t.x, t.y, 15, def.edge, '#0f172a', 1.5);
    ctx.fillStyle = def.color;
    circle(ctx, t.x, t.y, 11, def.color);
    // 炮管跟随瞄准角
    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle);
    ctx.fillStyle = '#1f2937';
    roundRect(ctx, 0, -4.5, 26, 9, 3);
    ctx.fill();
    ctx.fillStyle = '#9ca3af';
    roundRect(ctx, 20, -5.5, 6, 11, 2);
    ctx.fill();
    ctx.rotate(-t.angle);
    // 满级三点
    ctx.fillStyle = '#fde68a';
    for (let i = 0; i < 3; i++) circle(ctx, -6 + i * 6, 4, 1.9, '#fde68a');
    // 待机微光
    const glow = 0.15 + 0.12 * Math.sin(time * 3 + t.id);
    ctx.strokeStyle = `rgba(254,240,138,${glow})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  // ---------- 放置虚影 ----------
  function drawPlacement(ctx, x, y, ok) {
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = ok ? 'rgba(74,222,128,.25)' : 'rgba(239,68,68,.25)';
    ctx.beginPath(); ctx.arc(x, y, 22, 0, TAU); ctx.fill();
    ctx.strokeStyle = ok ? '#4ade80' : '#ef4444';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(x, y, 22, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = ok ? 'rgba(74,222,128,.7)' : 'rgba(239,68,68,.7)';
    ctx.beginPath(); ctx.moveTo(x - 28, y); ctx.lineTo(x + 28, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - 28); ctx.lineTo(x, y + 28); ctx.stroke();
    ctx.restore();
  }

  // ---------- 点射瞄准：发射台 → 指针虚线与目标环 ----------
  function drawReticle(ctx, from, to) {
    ctx.save();
    ctx.strokeStyle = 'rgba(254,240,138,.75)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 8]);
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(to.x, to.y, 12, 0, TAU); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(to.x - 17, to.y); ctx.lineTo(to.x - 7, to.y);
    ctx.moveTo(to.x + 7, to.y); ctx.lineTo(to.x + 17, to.y);
    ctx.moveTo(to.x, to.y - 17); ctx.lineTo(to.x, to.y - 7);
    ctx.moveTo(to.x, to.y + 7); ctx.lineTo(to.x, to.y + 17);
    ctx.stroke();
    ctx.restore();
  }

  // ---------- 基地（底部树桩营地） ----------
  function drawBase(ctx, cfg, ratio, t) {
    const { x, y, r } = cfg;
    shadow(ctx, x, y + 14, r * 1.05, 12);
    ctx.fillStyle = '#7c4a21';
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.82, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#a1622f';
    ctx.beginPath(); ctx.ellipse(x, y - 4, r * 0.86, r * 0.66, 0, 0, TAU); ctx.fill();
    // 年轮
    ctx.strokeStyle = 'rgba(124,74,33,.6)'; ctx.lineWidth = 2;
    for (const rr of [0.3, 0.52, 0.72]) {
      ctx.beginPath(); ctx.ellipse(x, y - 4, r * rr, r * rr * 0.76, 0, 0, TAU); ctx.stroke();
    }
    // 营地小旗
    ctx.strokeStyle = '#374151'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, y - r * 0.7); ctx.lineTo(x, y - r * 1.35); ctx.stroke();
    const wave = Math.sin(t * 4) * 3;
    ctx.fillStyle = ratio > 0.35 ? '#16a34a' : '#dc2626';
    ctx.beginPath();
    ctx.moveTo(x, y - r * 1.35);
    ctx.lineTo(x + 24, y - r * 1.28 + wave);
    ctx.lineTo(x, y - r * 1.12);
    ctx.closePath(); ctx.fill();
    hpBar(ctx, x, y + r * 0.95, r * 1.7, ratio);
  }

  function drawCoin(ctx, x, y, r, t) {
    ctx.save();
    const sq = Math.abs(Math.cos(t * 3));
    ctx.scale(0.55 + 0.45 * sq, 1);
    circle(ctx, x, y, r, '#fbbf24', '#b45309', 1.6);
    ctx.fillStyle = '#fde68a';
    ctx.font = `bold ${r * 1.2}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('¥', x, y + 0.5);
    ctx.restore();
  }

  // ---------- 粒子 ----------
  function drawParticle(ctx, p) {
    const k = p.t / p.max;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    if (p.kind === 'text') {
      ctx.font = `bold ${p.size || 18}px "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = p.color;
      ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 3;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillText(p.text, p.x, p.y);
    } else if (p.kind === 'ring') {
      ctx.strokeStyle = p.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.3 + k), 0, TAU); ctx.stroke();
    } else if (p.kind === 'star') {
      ctx.fillStyle = p.color;
      star(ctx, p.x, p.y, 5, p.r, p.r * 0.45);
    } else {
      ctx.fillStyle = p.color;
      circle(ctx, p.x, p.y, p.r * (1 - k * 0.5), p.color);
    }
    ctx.restore();
  }

  root.DNArt = {
    TAU, circle, roundRect, shadow, hpBar, star,
    drawBlock, drawBird, drawPad, drawTurret, drawPlacement, drawReticle,
    drawBase, drawCoin, drawParticle
  };
})(typeof window !== 'undefined' ? window : globalThis);
