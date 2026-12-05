/* 抢滩登陆战：画布适配与场景渲染（第一人称固定碉堡视角） */
(function (root) {
  'use strict';

  const D = root.QTData;
  const Art = root.QTArt;
  const Scene = root.QTScene;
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

      Scene.drawBeach(ctx, time, reduced);

      for (const b of state.blasts) Art.drawBlast(ctx, b);

      // 远处（y 小）的敌人先画，形成纵深遮挡
      const ordered = state.enemies.slice().sort((a, b) => a.y - b.y);
      for (const e of ordered) Art.drawEnemy(ctx, e, time);

      for (const s of state.enemyShots) Art.drawEnemyShot(ctx, s);

      Art.drawBunker(ctx, state, time);
      for (const p of state.projectiles) Art.drawProjectile(ctx, p);

      if (state.phase === 'playing') Art.drawReticle(ctx, state, time);

      if (dt) updateEffects(dt);
      for (const p of effects) Art.drawParticle(ctx, p);
    }

    return { resize, draw, addEffect, setReduced };
  }

  root.QTRender = { create };
})(typeof window !== 'undefined' ? window : globalThis);
