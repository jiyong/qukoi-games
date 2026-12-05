/* 坦克大作战：画布 DPR 适配与战场渲染（624×624 逻辑世界等比缩放居中） */
(function (root) {
  'use strict';

  const D = root.TBData;
  const Art = root.TBArt;
  const Scene = root.TBScene;
  const W = D.CFG.WORLD;

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let cssW = 0, cssH = 0, dpr = 1, scale = 1, ox = 0, oy = 0;
    let reduced = false;
    const effects = [];

    function setReduced(v) { reduced = !!v; }

    function resize() {
      cssW = canvas.clientWidth || 360;
      cssH = canvas.clientHeight || 360;
      dpr = Math.max(1, Math.min(3, root.devicePixelRatio || 1));
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      scale = Math.min(cssW / W, cssH / W);
      ox = (cssW - W * scale) / 2;
      oy = (cssH - W * scale) / 2;
    }

    function addEffect(p) {
      effects.push(Object.assign(
        { t: 0, max: 0.6, x: 0, y: 0, vy: -28, vx: 0, r: 5, color: '#fff', kind: 'dot', text: '', size: 14 },
        p));
    }
    function burst(x, y, color, n, power) {
      if (reduced) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (power || 120) * (0.4 + Math.random() * 0.8);
        addEffect({ kind: 'dot', x, y, r: 2 + Math.random() * 2.5, color, max: 0.5,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
      }
    }
    function clearFx() { effects.length = 0; }

    function updateEffects(dt) {
      for (const p of effects) {
        p.t += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (let i = effects.length - 1; i >= 0; i--) {
        if (effects[i].t >= effects[i].max) effects.splice(i, 1);
      }
    }

    function drawEmpRing(e, time) {
      ctx.save();
      ctx.strokeStyle = `rgba(196,181,253,${0.5 + Math.sin(time * 8) * 0.3})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.arc(e.x, e.y, e.hw + 5, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    function draw(state, time, dt) {
      if (canvas.clientWidth !== cssW || Math.abs(canvas.clientHeight - cssH) > 1) resize();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);

      // 地表（关卡未载入时仅绘底色）
      if (!state.grid || !state.grid.length) {
        ctx.fillStyle = '#1a2128';
        ctx.fillRect(0, 0, W, W);
      } else {
        Scene.drawBoard(ctx, state, time);
      }

      // 道具
      for (const pk of state.pickups) Art.drawPickup(ctx, pk, time);

      // 坦克：按 y 排序形成遮挡
      const tanks = [state.player].concat(state.enemies)
        .filter(Boolean).sort((a, b) => a.y - b.y);
      for (const t of tanks) {
        if (t.boss === 'fortress') Art.drawFortress(ctx, t, time);
        else Art.drawTank(ctx, t, time);
        if (t.side === 'enemy' && state.empT > 0 && !t.boss) drawEmpRing(t, time);
      }

      // 子弹
      for (const b of state.bullets) Art.drawBullet(ctx, b);

      // 草丛覆盖：单位藏入草丛
      if (state.grid && state.grid.length) Scene.drawGrassOverlay(ctx, state, time);

      // 堡垒激光预警/激活线
      const fortress = state.enemies.find(e => e.boss === 'fortress');
      if (fortress && fortress.laserPhase !== 'idle') {
        const active = fortress.laserPhase === 'fire';
        for (const line of state.warnLines) Art.drawWarnLine(ctx, fortress, line.dir, active);
      }

      // 爆炸光圈
      for (const b of state.blasts) Art.drawBlast(ctx, b);

      // 粒子与浮字
      for (const p of effects) {
        const k = p.t / p.max;
        if (p.kind === 'ring') {
          ctx.save();
          ctx.globalAlpha = 1 - k;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.4 + k), 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        } else if (p.kind === 'text') {
          ctx.save();
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = p.color;
          ctx.font = `bold ${p.size}px system-ui`;
          ctx.textAlign = 'center';
          ctx.fillText(p.text, p.x, p.y - k * 22);
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - k * 0.5), 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }

      if (dt) updateEffects(dt);
    }

    return { resize, draw, addEffect, burst, clearFx, setReduced };
  }

  root.TBRender = { create };
})(typeof window !== 'undefined' ? window : globalThis);
