/* 方块打鸟：画布适配与场景渲染 */
(function (root) {
  'use strict';

  const D = root.DNData;
  const Art = root.DNArt;
  const Scene = root.DNScene;
  const W = D.CFG.WORLD;

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let cssSize = 0, dpr = 1, scale = 1;
    const reticle = { visible: false, from: null, to: null };
    const placement = { visible: false, x: 0, y: 0, ok: false };
    const effects = [];
    let reduced = false;

    function setReduced(v) { reduced = !!v; }

    function resize() {
      cssSize = canvas.clientWidth || 360;
      dpr = Math.max(1, Math.min(3, root.devicePixelRatio || 1));
      canvas.width = Math.round(cssSize * dpr);
      canvas.height = Math.round(cssSize * dpr);
      scale = cssSize / W;
    }

    function setReticle(v) {
      reticle.visible = !!v.visible;
      reticle.from = v.from || null;
      reticle.to = v.to || null;
    }

    function setPlacement(v) {
      placement.visible = !!v.visible;
      placement.x = v.x || 0;
      placement.y = v.y || 0;
      placement.ok = v.ok !== false;
    }

    function addEffect(p) {
      effects.push(Object.assign({ t: 0, max: 0.6, x: 0, y: 0, vy: -30, r: 6, color: '#fff', kind: 'dot' }, p));
    }

    function updateEffects(dt) {
      for (const p of effects) {
        p.t += dt;
        p.y += p.vy * dt;
        if (p.vx) p.x += p.vx * dt;
      }
      for (let i = effects.length - 1; i >= 0; i--) {
        if (effects[i].t >= effects[i].max) effects.splice(i, 1);
      }
    }

    function ownedItem(state, type) {
      return state.inventory.find(t => t.type === type);
    }

    // 炮塔弹体积更小，用缩放包裹通用方块绘制
    function drawSmallBlock(sh, time) {
      const ang = Math.atan2(sh.vy, sh.vx);
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.scale(0.62, 0.62);
      Art.drawBlock(ctx, 0, 0, sh.stats, ang + Math.PI / 4, time);
      ctx.restore();
    }

    function draw(state, time, dt) {
      if (canvas.clientWidth !== cssSize) resize();
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      ctx.clearRect(0, 0, W, W);

      Scene.drawSky(ctx, time, reduced);
      Art.drawBase(ctx, D.CFG.BASE, state.baseHp / state.maxBaseHp, time);

      const L = D.CFG.LAUNCH;
      if (state.phase === 'playing') Art.drawPad(ctx, L, time);

      // 迷你炮
      for (const t of state.turrets) Art.drawTurret(ctx, t, time);

      // 待发方块坐在发射台上（在飞时不画）
      const readyItem = state.activeType && !state.shot
        ? ownedItem(state, state.activeType) : null;
      if (readyItem && state.phase === 'playing') {
        const stats = D.blockStats(readyItem.type, readyItem.level);
        Art.drawBlock(ctx, L.x, L.y - 20, stats, 0, time);
      }

      for (const b of state.birds) Art.drawBird(ctx, b, time);

      // 手持弹
      if (state.shot) {
        const s = state.shot;
        const ang = Math.atan2(s.vy, s.vx);
        Art.drawBlock(ctx, s.x, s.y, s.stats, ang + Math.PI / 4, time);
      }

      // 炮塔弹
      for (const sh of state.turretShots) drawSmallBlock(sh, time);

      if (placement.visible) Art.drawPlacement(ctx, placement.x, placement.y, placement.ok);
      if (reticle.visible && reticle.from && reticle.to) {
        Art.drawReticle(ctx, reticle.from, reticle.to);
      }

      if (dt) updateEffects(dt);
      for (const p of effects) Art.drawParticle(ctx, p);
    }

    return { resize, draw, setReticle, setPlacement, addEffect, setReduced };
  }

  root.DNRender = { create };
})(typeof window !== 'undefined' ? window : globalThis);
