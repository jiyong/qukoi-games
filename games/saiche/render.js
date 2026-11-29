/* 赛车风云：渲染主循环适配与场景绘制 */
(function (root) {
  'use strict';

  const D = root.SCData;
  const Art = root.SCArt;
  const Scene = root.SCScene;

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let cssW = 0, cssH = 0, dpr = 1;

    function resize() {
      cssW = canvas.clientWidth || 360;
      cssH = canvas.clientHeight || 640;
      dpr = Math.max(1, Math.min(3, root.devicePixelRatio || 1));
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }

    function draw(state, time) {
      if (canvas.width === 0 || canvas.clientWidth !== cssW || canvas.clientHeight !== cssH) resize();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const player = state.cars.find(c => c.isPlayer);
      const view = Scene.makeView(cssW, cssH, dpr, player ? player.y : 0);
      Scene.drawWorld(ctx, state, view, time);

      const cw = D.CFG.CAR_W * view.ppu;
      const ch = D.CFG.CAR_H * view.ppu;

      // 路面道具
      for (const p of state.pickups) {
        if (p.taken) continue;
        const py = Scene.sy(view, p.y);
        if (py < -80 || py > cssH + 80) continue;
        Art.drawPickup(ctx, Scene.sx(view, p.x), py, cw * 0.95, p.type, time);
      }

      // 车辆按屏幕深度排序（远处先画）
      const visible = state.cars
        .map(car => ({ car, screenY: Scene.sy(view, car.y) }))
        .filter(o => o.screenY > -ch && o.screenY < cssH + ch)
        .sort((a, b) => a.screenY - b.screenY);

      for (const { car, screenY } of visible) {
        Art.drawCar(ctx, Scene.sx(view, car.x), screenY, cw, ch, car, {
          isPlayer: car.isPlayer,
          boost: car.isPlayer && car.boost.active,
          effect: car.effect.type,
          time
        });
        if (car.isPlayer) {
          ctx.save();
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 13px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('你', Scene.sx(view, car.x), screenY - ch * 0.62);
          ctx.restore();
        }
      }
    }

    return { resize, draw };
  }

  root.SCRender = { create };
})(typeof window !== 'undefined' ? window : globalThis);
