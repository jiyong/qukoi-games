(function (root) {
  'use strict';

  const Art = root.NTArt;
  const Scene = root.NTScene;
  const D = root.NTData;
  const CELL = Scene.CELL;

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let scale = 1;

    function resize() {
      const w = D.FIELD_W * CELL;
      const h = D.FIELD_H * CELL;
      const css = canvas.getBoundingClientRect().width || w;
      scale = Math.max(0.5, Math.min(3, (css * (root.devicePixelRatio || 1)) / w));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    }

    function draw(state, time) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const w = D.FIELD_W * CELL;
      const h = D.FIELD_H * CELL;

      Scene.drawBackground(ctx, w, h);
      Scene.drawObstacles(ctx, state.obstacles);

      // Draw crops
      for (const c of state.crops) {
        if (c.dead) continue;
        const def = D.CROPS[c.type];
        const x = c.x * CELL;
        const y = c.y * CELL;
        ctx.save();
        ctx.translate(x, y);
        const stunned = c.stunnedUntil && c.stunnedUntil > state.time;
        Art.drawCrop(ctx, c.type, time + c.id, def, c.revealed, stunned);
        ctx.restore();
        if (c.revealed && c.hp < def.hp) {
          Scene.hpBar(ctx, x, y - 20, 20, c.hp / def.hp, '#ff6b5a');
        }
      }

      // Draw projectiles
      for (const p of state.projectiles) {
        const x = p.x * CELL;
        const y = p.y * CELL;
        Art.blob(ctx, x, y, 5, 5, '#8d6e63', Art.INK, 1.5);
      }

      // Draw player
      const px = state.player.x * CELL;
      const py = state.player.y * CELL;
      Art.shadow(ctx, px, py + 16, 12);
      ctx.save();
      ctx.translate(px, py);
      Art.drawAnimal(ctx, state.player.animal, time, state.player.facing, state.player.shieldHeld);
      ctx.restore();
      Scene.hpBar(ctx, px, py - 26, 28, state.player.hp / state.player.maxHp, '#4caf50');
    }

    return { resize, draw };
  }

  root.NTRender = { create };
})(typeof window !== 'undefined' ? window : globalThis);
