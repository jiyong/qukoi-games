/* 路障拦截车：画布适配与场景渲染 */
(function (root) {
  'use strict';

  const D = root.LZData;
  const Art = root.LZArt;
  const Scene = root.LZScene;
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
        { t: 0, max: 0.6, x: 0, y: 0, vy: -30, vx: 0, r: 6, color: '#fff', kind: 'dot' }, p));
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

      Scene.drawRoad(ctx, time, reduced);
      Art.drawBuilding(ctx, state.buildingHp / state.maxBuildingHp, time);

      for (const car of state.cars) Art.drawVehicle(ctx, car, time);

      const b = state.barrier;
      if (b) {
        if (b.mode === 'gone') Art.drawBarrierGhost(ctx, b, time);
        else Art.drawBarrier(ctx, b, time);
      }

      if (dt) updateEffects(dt);
      for (const p of effects) Art.drawParticle(ctx, p);
    }

    return { resize, draw, addEffect, setReduced };
  }

  root.LZRender = { create };
})(typeof window !== 'undefined' ? window : globalThis);
