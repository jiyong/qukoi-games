/* 一笔画修路工：画布 DPR 适配与整盘渲染（网格制，逻辑分辨率随关卡尺寸变化） */
(function (root) {
  'use strict';

  const Art = root.OSArt;
  const Scene = root.OSScene;
  const CELL = 80;
  const MOVE_SEC = 0.12;

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let cssW = 0, cssH = 0, dpr = 1, scale = 1, ox = 0, oy = 0;
    let reduced = false;
    const fx = [];
    // 车辆插值
    let from = null, to = null, moveT = 1;
    let dir = [1, 0];

    function setReduced(v) { reduced = !!v; }

    function resize() {
      cssW = canvas.clientWidth || 360;
      cssH = canvas.clientHeight || 360;
      dpr = Math.max(1, Math.min(3, root.devicePixelRatio || 1));
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }

    function addPave(x, y, kind) {
      if (reduced) return;
      for (let i = 0; i < 6; i++) {
        const ang = Math.random() * Math.PI * 2;
        const sp = CELL * (0.06 + Math.random() * 0.12);
        fx.push({
          x: x * CELL + CELL / 2, y: y * CELL + CELL / 2,
          vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - CELL * 0.05,
          t: 0, max: 0.32, r: CELL * (0.035 + Math.random() * 0.025),
          color: kind === 'pave2' ? '#9aa3ad' : '#8a5a34'
        });
      }
    }
    // 通车庆祝：两辆小车沿修好的道路从起点驶向终点
    function addTraffic() {
      if (reduced) return;
      fx.push({ kind: 'car', t: 0, max: 1.1, offset: 0, color: '#ef4444' });
      fx.push({ kind: 'car', t: 0, max: 1.1, offset: 0.42, color: '#3b82f6' });
    }
    function clearFx() { fx.length = 0; from = null; to = null; moveT = 1; }

    function updateFx(dt) {
      for (let i = fx.length - 1; i >= 0; i--) {
        const p = fx[i];
        p.t += dt;
        if (p.kind === 'car') { if (p.t >= p.max) fx.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vy += CELL * 0.5 * dt;
        if (p.t >= p.max) fx.splice(i, 1);
      }
    }

    function syncTween(state, dt) {
      const p = state.pos;
      if (!to || to.x !== p.x || to.y !== p.y) {
        from = to ? { x: to.x, y: to.y } : { x: p.x, y: p.y };
        to = { x: p.x, y: p.y };
        moveT = 0;
        if (state.path.length >= 2) {
          const a = state.path[state.path.length - 2];
          if (p.x !== a.x || p.y !== a.y) dir = [Math.sign(p.x - a.x), Math.sign(p.y - a.y)];
        }
      }
      moveT = Math.min(1, moveT + dt / MOVE_SEC);
    }

    function drawRoad(state) {
      if (state.path.length < 2) return;
      ctx.save();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      // 连通沥青带
      ctx.strokeStyle = '#262a30';
      ctx.lineWidth = CELL * 0.52;
      ctx.beginPath();
      state.path.forEach((p, i) => {
        const cx = p.x * CELL + CELL / 2, cy = p.y * CELL + CELL / 2;
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
      // 白色虚线中线
      ctx.strokeStyle = 'rgba(248,250,252,.85)';
      ctx.lineWidth = CELL * 0.055;
      ctx.setLineDash([CELL * 0.14, CELL * 0.16]);
      ctx.beginPath();
      state.path.forEach((p, i) => {
        const cx = p.x * CELL + CELL / 2, cy = p.y * CELL + CELL / 2;
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    function drawHints(state, time) {
      if (!state.hintCells || !state.hintCells.length) return;
      const blink = 0.55 + 0.35 * Math.sin(time * 5);
      ctx.save();
      state.hintCells.forEach((p, i) => {
        ctx.globalAlpha = blink * (1 - i * 0.18);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = CELL * 0.06;
        ctx.setLineDash([CELL * 0.12, CELL * 0.1]);
        Art.rr(ctx, p.x * CELL + CELL * 0.08, p.y * CELL + CELL * 0.08, CELL * 0.84, CELL * 0.84, 8);
        ctx.stroke();
      });
      ctx.setLineDash([]);
      ctx.restore();
    }

    function drawFx(state) {
      for (const p of fx) {
        if (p.kind === 'car') {
          const path = state.path;
          if (path.length < 2) continue;
          const prog = Math.min(1, p.t / p.max + p.offset);
          const f = prog * (path.length - 1);
          const i = Math.min(path.length - 2, Math.floor(f));
          const k = f - i;
          const a = path[i], b = path[i + 1];
          const cx = (a.x + (b.x - a.x) * k + 0.5) * CELL;
          const cy = (a.y + (b.y - a.y) * k + 0.5) * CELL;
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          ctx.save();
          ctx.translate(cx, cy); ctx.rotate(ang);
          ctx.globalAlpha = prog >= 1 ? 0 : 0.95;
          ctx.fillStyle = p.color;
          Art.rr(ctx, -CELL * 0.22, -CELL * 0.13, CELL * 0.44, CELL * 0.26, 5); ctx.fill();
          ctx.fillStyle = '#bfdbfe';
          Art.rr(ctx, -CELL * 0.05, -CELL * 0.1, CELL * 0.16, CELL * 0.2, 3); ctx.fill();
          ctx.restore();
          ctx.globalAlpha = 1;
          continue;
        }
        const k = p.t / p.max;
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (1 - k * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function draw(state, time, dt) {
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
      drawRoad(state);
      drawHints(state, time);

      syncTween(state, dt || 0);
      const k = reduced ? 1 : 1 - Math.pow(1 - moveT, 3);
      const rx = (from.x + (to.x - from.x) * k) * CELL;
      const ry = (from.y + (to.y - from.y) * k) * CELL;
      Art.drawRoller(ctx, rx, ry, CELL, dir);
      drawFx(state);
      if (dt) updateFx(dt);
    }

    return { resize, draw, setReduced, addPave, addTraffic, clearFx, CELL };
  }

  root.OSRender = { create, CELL };
})(typeof window !== 'undefined' ? window : globalThis);
