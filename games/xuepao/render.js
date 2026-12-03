/* 雪原炮击：画布适配与场景渲染 */
(function (root) {
  'use strict';

  const D = root.XPData;
  const Art = root.XPArt;
  const Scene = root.XPScene;
  const W = D.CFG.WORLD_W;
  const H = D.CFG.WORLD_H;

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let cssW = 0, cssH = 0, dpr = 1, scale = 1;
    const effects = [];
    let reduced = false;

    function setReduced(v) { reduced = !!v; }

    function resize() {
      cssW = canvas.clientWidth || 360;
      cssH = canvas.clientHeight || Math.round(cssW * H / W);
      dpr = Math.max(1, Math.min(3, root.devicePixelRatio || 1));
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      scale = cssW / W;
    }

    function addEffect(p) {
      effects.push(Object.assign(
        { t: 0, max: 0.6, x: 0, y: 0, vy: -34, vx: 0, r: 6, color: '#fff', kind: 'dot' }, p));
    }

    function updateEffects(dt) {
      for (const p of effects) {
        p.t += dt;
        p.y += p.vy * dt;
        p.x += (p.vx || 0) * dt;
      }
      for (let i = effects.length - 1; i >= 0; i--) {
        if (effects[i].t >= effects[i].max) effects.splice(i, 1);
      }
    }

    function draw(state, time, dt) {
      if (canvas.clientWidth !== cssW || Math.abs(canvas.clientHeight - cssH) > 1) resize();
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      ctx.clearRect(0, 0, W, H);

      Scene.drawSnow(ctx, time, reduced);
      Art.drawCabin(ctx, state.cabinHp / state.maxCabinHp, time);

      for (const f of state.fires) Art.drawFire(ctx, f, time);
      for (const a of state.animals) Art.drawAnimal(ctx, a, time);

      // 自动锁定辅助：虚线指向最近动物，目标身上画锁定圈
      const target = state.aimTargetId
        ? state.animals.find(a => a.id === state.aimTargetId) : null;
      if (target) {
        ctx.save();
        ctx.strokeStyle = 'rgba(239,68,68,.55)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([7, 7]);
        ctx.lineDashOffset = -(time * 36) % 14;
        ctx.beginPath();
        ctx.moveTo(D.CFG.CANNON.x + Math.cos(state.aimAngle) * 40, D.CFG.CANNON.y + Math.sin(state.aimAngle) * 40);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(239,68,68,.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(target.x, target.y, target.radius + 6 + Math.sin(time * 6) * 1.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      Art.drawCannon(ctx, state, time);
      for (const p of state.projectiles) Art.drawProjectile(ctx, p);

      if (dt) updateEffects(dt);
      for (const p of effects) Art.drawParticle(ctx, p);
    }

    return { resize, draw, addEffect, setReduced };
  }

  root.XPRender = { create };
})(typeof window !== 'undefined' ? window : globalThis);
