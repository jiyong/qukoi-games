/* 几何弹球：画布适配、瞄准预测与逐帧渲染 */
(function (root) {
  'use strict';

  const D = root.GBData;
  const Art = root.GBArt;
  const Scene = root.GBScene;
  const E = root.GBEngine;
  const { CFG } = D;

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let cssW = 0, dpr = 1, scale = 1;
    const aim = { x: 0, y: 0, active: false };

    function resize() {
      cssW = canvas.clientWidth || 360;
      dpr = Math.max(1, Math.min(3, root.devicePixelRatio || 1));
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssW * CFG.H / CFG.W * dpr);
      scale = cssW / CFG.W;
    }

    function setAim(x, y, active) {
      aim.x = x; aim.y = y; aim.active = !!active;
    }

    // 预测线命中实体检测
    function hitsEntity(x, y) {
      for (const b of gameState.blocks) {
        const h = CFG.BLOCK_HALF;
        if (b.shape === 'square') {
          if (x >= b.x - h && x <= b.x + h && y >= b.y - h && y <= b.y + h) return true;
        } else if (b.shape === 'circle') {
          if (Math.hypot(x - b.x, y - b.y) <= h) return true;
        } else if (E.pointInTriangle(x, y, E.triVerts(b.x, b.y))) {
          return true;
        }
      }
      for (const it of gameState.items) {
        if (Math.hypot(x - it.x, y - it.y) <= CFG.ITEM_R) return true;
      }
      return false;
    }

    // 沿瞄准方向 march，最多预测 2 次墙面反弹
    function traceAim(angle) {
      const r = CFG.BALL_R;
      let x = CFG.LAUNCH_X, y = CFG.LAUNCH_Y;
      let vx = Math.cos(angle), vy = Math.sin(angle);
      const pts = [{ x, y }];
      let bounces = 0;
      for (let i = 0; i < 110; i++) {
        x += vx * 7; y += vy * 7;
        if (x < r) { x = r; vx = -vx; if (++bounces > 2) break; }
        else if (x > CFG.W - r) { x = CFG.W - r; vx = -vx; if (++bounces > 2) break; }
        if (y < r) { y = r; vy = -vy; if (++bounces > 2) break; }
        if (y > CFG.COLLECT_Y) break;
        pts.push({ x, y });
        if (hitsEntity(x, y)) break;
      }
      return pts;
    }

    function drawAimGuide(angle) {
      const pts = traceAim(angle);
      ctx.save();
      for (let i = 2; i < pts.length; i += 3) {
        const p = pts[i];
        const fade = Math.max(0.15, 1 - i / pts.length);
        ctx.globalAlpha = fade * 0.85;
        ctx.fillStyle = '#a5f3fc';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.6, 0, Art.TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    let gameState = null;

    function draw(state, t) {
      gameState = state;
      if (canvas.clientWidth !== cssW) resize();
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      ctx.clearRect(0, 0, CFG.W, CFG.H);

      ctx.save();
      if (state.shake > 0) {
        const mag = state.shake * 16;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      Scene.drawBackground(ctx, t);
      Scene.drawDangerLine(ctx, t);

      for (const b of state.blocks) Art.drawBlock(ctx, b);
      for (const it of state.items) Art.drawItem(ctx, it, t);

      Art.drawBeams(ctx, state);
      Art.drawBlasts(ctx, state);
      Art.drawParticles(ctx, state);

      for (const ball of state.balls) {
        if (ball.active) Art.drawBall(ctx, ball);
      }

      if (state.phase === 'aiming') {
        drawAimGuide(state.aimAngle);
        Art.drawLauncher(ctx, state.aimAngle, t);
      } else {
        Art.drawLauncher(ctx, state.aimAngle, t);
      }

      Art.drawFloats(ctx, state);
      ctx.restore();
    }

    return { resize, draw, setAim };
  }

  root.GBRender = { create };
})(typeof window !== 'undefined' ? window : globalThis);
