/* 几何弹球：实体与特效的 Canvas 绘制 */
(function (root) {
  'use strict';

  const D = root.GBData;
  const { CFG } = D;
  const TAU = Math.PI * 2;

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function triPath(ctx, cx, cy, size) {
    const rc = size / Math.sqrt(3);
    ctx.beginPath();
    ctx.moveTo(cx, cy - 2 * rc / 3);
    ctx.lineTo(cx - size / 2, cy + rc / 3);
    ctx.lineTo(cx + size / 2, cy + rc / 3);
    ctx.closePath();
  }

  function drawBlock(ctx, b) {
    const style = D.SHAPE_STYLE[b.shape];
    const ratio = Math.max(0.35, b.hp / b.maxHp);
    const half = CFG.BLOCK_HALF;
    const flashing = b.hitT > 0;

    ctx.save();
    ctx.globalAlpha = 0.45 + 0.55 * ratio;
    ctx.shadowColor = style.main;
    ctx.shadowBlur = 10;
    ctx.fillStyle = flashing ? '#ffffff' : style.main;
    ctx.strokeStyle = style.glow;
    ctx.lineWidth = 2;

    if (b.shape === 'square') {
      roundRectPath(ctx, b.x - half, b.y - half, half * 2, half * 2, 8);
      ctx.fill();
      ctx.stroke();
    } else if (b.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(b.x, b.y, half, 0, TAU);
      ctx.fill();
      ctx.stroke();
    } else {
      triPath(ctx, b.x, b.y, CFG.BLOCK_SIZE);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 血量数字
    ctx.save();
    ctx.fillStyle = '#0b1026';
    ctx.font = '900 19px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(b.hp), b.x, b.y + 1);
    ctx.restore();
  }

  function drawItem(ctx, it, t) {
    const style = D.ITEM_STYLE[it.kind];
    const pulse = 1 + 0.07 * Math.sin(t * 4.5 + it.id);
    const r = CFG.ITEM_R * pulse;

    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.shadowColor = style.main;
    ctx.shadowBlur = 14;
    ctx.fillStyle = 'rgba(8, 13, 34, .92)';
    ctx.strokeStyle = style.main;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.stroke();

    if (it.kind === 'laser') {
      // 闪电符号
      ctx.beginPath();
      ctx.moveTo(3, -11);
      ctx.lineTo(-6, 2);
      ctx.lineTo(0, 2);
      ctx.lineTo(-3, 11);
      ctx.lineTo(7, -3);
      ctx.lineTo(1, -3);
      ctx.closePath();
      ctx.fillStyle = style.main;
      ctx.fill();
    } else if (it.kind === 'bomb') {
      // 炸弹圆体 + 引信
      ctx.fillStyle = style.main;
      ctx.beginPath();
      ctx.arc(0, 2, 9, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = style.glow;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(5, -5);
      ctx.quadraticCurveTo(11, -11, 8, -14);
      ctx.stroke();
      ctx.fillStyle = style.glow;
      ctx.beginPath();
      ctx.arc(8, -14, 2.2, 0, TAU);
      ctx.fill();
    } else {
      // +1 文字
      ctx.fillStyle = style.main;
      ctx.font = '900 15px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+1', 0, 1);
    }
    ctx.restore();
  }

  function drawBall(ctx, ball) {
    ctx.save();
    ctx.shadowColor = '#e0f2fe';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, CFG.BALL_R, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(125, 211, 252, .9)';
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - 2, 2.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawLauncher(ctx, angle, t) {
    const x = CFG.LAUNCH_X, y = CFG.LAUNCH_Y;
    ctx.save();
    ctx.translate(x, y);
    // 炮管
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillStyle = '#67e8f9';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 10;
    roundRectPath(ctx, -5, -26, 10, 26, 4);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    // 底座
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#164e63';
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#a5f3fc';
    ctx.beginPath();
    ctx.arc(0, 0, 5 + Math.sin(t * 3) * 0.8, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(ctx, state) {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawBeams(ctx, state) {
    for (const z of state.beams) {
      const c = D.cellCenter(z.col, z.row);
      const alpha = z.life / z.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#fca5a5';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 16;
      ctx.lineCap = 'round';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(c.x, 0); ctx.lineTo(c.x, CFG.DANGER_Y);
      ctx.moveTo(0, c.y); ctx.lineTo(CFG.W, c.y);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fee2e2';
      ctx.beginPath();
      ctx.moveTo(c.x, 0); ctx.lineTo(c.x, CFG.DANGER_Y);
      ctx.moveTo(0, c.y); ctx.lineTo(CFG.W, c.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBlasts(ctx, state) {
    for (const z of state.blasts) {
      const progress = 1 - z.life / z.maxLife;
      const r = z.maxR * progress;
      ctx.save();
      ctx.globalAlpha = z.life / z.maxLife;
      ctx.strokeStyle = '#cbd5e1';
      ctx.shadowColor = '#f8fafc';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(z.x, z.y, r, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = z.life / z.maxLife * 0.35;
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(z.x, z.y, r, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawFloats(ctx, state) {
    for (const f of state.floats) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = f.color;
      ctx.font = '900 14px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  root.GBArt = {
    TAU, roundRectPath, triPath,
    drawBlock, drawItem, drawBall, drawLauncher,
    drawParticles, drawBeams, drawBlasts, drawFloats
  };
})(typeof window !== 'undefined' ? window : globalThis);
