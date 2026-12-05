/* 逆向推箱子：画布 DPR 适配与整盘渲染（网格制，逻辑分辨率随关卡尺寸变化） */
(function (root) {
  'use strict';

  const Art = root.NXArt;
  const Scene = root.NXScene;
  const CELL = 80;                 // 每格逻辑像素
  const DIR_VEC = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let cssW = 0, cssH = 0, dpr = 1, scale = 1, ox = 0, oy = 0;
    let reduced = false;
    const fx = [];

    function setReduced(v) { reduced = !!v; }

    function resize() {
      cssW = canvas.clientWidth || 360;
      cssH = canvas.clientHeight || 360;
      dpr = Math.max(1, Math.min(3, root.devicePixelRatio || 1));
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }

    function addExit(x, y) { fx.push({ kind: 'exit', x, y, t: 0, max: 0.35 }); }
    function addCrack(x, y) { if (!reduced) fx.push({ kind: 'dust', x, y, t: 0, max: 0.3 }); }
    function clearFx() { fx.length = 0; }

    function updateFx(dt) {
      for (let i = fx.length - 1; i >= 0; i--) {
        fx[i].t += dt;
        if (fx[i].t >= fx[i].max) fx.splice(i, 1);
      }
    }

    function boxAt(state, x, y) { return state.boxes.find(b => b.x === x && b.y === y); }

    function drawGrabLink(state) {
      const [dx, dy] = DIR_VEC[state.player.dir] || [0, 1];
      const b = boxAt(state, state.player.x - dx, state.player.y - dy);
      if (!b) return;
      const cx = state.player.x * CELL + CELL / 2;
      const cy = state.player.y * CELL + CELL / 2;
      const bx = b.x * CELL + CELL / 2;
      const by = b.y * CELL + CELL / 2;
      ctx.save();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(bx, by); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    function drawFx() {
      for (const p of fx) {
        const k = p.t / p.max;
        const cx = p.x * CELL + CELL / 2;
        const cy = p.y * CELL + CELL / 2;
        if (p.kind === 'exit') {
          ctx.save();
          ctx.globalAlpha = 1 - k;
          ctx.strokeStyle = '#86efac';
          ctx.lineWidth = 5;
          ctx.beginPath(); ctx.arc(cx, cy, CELL * (0.18 + k * 0.3), 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#166534';
          ctx.font = `bold ${Math.round(CELL * 0.5 * (1 - k * 0.4))}px system-ui`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('✓', cx, cy);
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalAlpha = 0.7 * (1 - k);
          ctx.fillStyle = '#b45309';
          for (let i = 0; i < 7; i++) {
            const ang = (i / 7) * Math.PI * 2;
            const r = CELL * (0.1 + k * 0.32);
            ctx.beginPath();
            ctx.arc(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, CELL * 0.05 * (1 - k), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
    }

    function draw(state, time, grabbing, dt) {
      if (canvas.clientWidth !== cssW || Math.abs(canvas.clientHeight - cssH) > 1) resize();
      const LW = state.w * CELL, LH = state.h * CELL;
      scale = Math.min(cssW / LW, cssH / LH);
      ox = (cssW - LW * scale) / 2;
      oy = (cssH - LH * scale) / 2;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);

      Scene.drawBoard(ctx, state, CELL, time, reduced);
      for (const b of state.boxes) Art.drawBox(ctx, b.x * CELL, b.y * CELL, CELL, b.kind);
      if (grabbing && state.phase === 'playing') drawGrabLink(state);
      Art.drawPlayer(ctx, state.player.x * CELL, state.player.y * CELL, CELL, state.player.dir, grabbing);
      drawFx();
      if (dt) updateFx(dt);
    }

    return { resize, draw, setReduced, addExit, addCrack, clearFx, CELL };
  }

  root.NXRender = { create, CELL };
})(typeof window !== 'undefined' ? window : globalThis);
