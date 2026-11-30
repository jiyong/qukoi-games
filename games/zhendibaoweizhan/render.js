/* 阵地保卫战：画布适配与场景渲染 */
(function (root) {
  'use strict';

  const D = root.ZDData;
  const Art = root.ZDArt;
  const Scene = root.ZDScene;
  const W = D.CFG.WORLD;

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let cssSize = 0, dpr = 1, scale = 1;
    const aim = { x: W / 2, y: 120, visible: false, ready: true };

    function resize() {
      cssSize = canvas.clientWidth || 360;
      dpr = Math.max(1, Math.min(3, root.devicePixelRatio || 1));
      canvas.width = Math.round(cssSize * dpr);
      canvas.height = Math.round(cssSize * dpr);
      scale = cssSize / W;
    }

    function setAim(x, y, visible, ready) {
      aim.x = x; aim.y = y; aim.visible = visible; aim.ready = ready !== false;
    }

    function draw(state, time) {
      if (canvas.clientWidth !== cssSize) resize();
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      ctx.clearRect(0, 0, W, W);

      Scene.drawGround(ctx, W, time);
      Art.drawBase(ctx, state.base, time);

      for (const tower of state.towers) {
        Art.drawTower(ctx, tower, time, tower.id === state.selectedId);
      }

      for (const e of state.enemies) {
        if (e.type === 'soldier') Art.drawSoldier(ctx, e, time);
        else if (e.type === 'tank') Art.drawTank(ctx, e, time);
        else Art.drawBoss(ctx, e, time);
      }

      for (const s of state.shells) Art.drawShell(ctx, s);
      for (const b of state.bullets) Art.drawBullet(ctx, b);
      for (const z of state.blasts) Art.drawBlast(ctx, z);

      if (state.phase === 'playing' && aim.visible) {
        Art.drawCrosshair(ctx, aim.x, aim.y, aim.ready);
      }

      for (const f of state.flashes) Art.drawFlash(ctx, W, f);
    }

    return { resize, draw, setAim };
  }

  root.ZDRender = { create };
})(typeof window !== 'undefined' ? window : globalThis);
