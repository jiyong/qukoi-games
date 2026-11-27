(function (root) {
  'use strict';

  const Art = root.CDArt;
  const Scene = root.CDScene;
  const D = root.CDData;
  const CELL = Scene.CELL;

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let scale = 1;
    let fieldW = 16;
    let fieldH = 6;

    function resize(fw, fh) {
      fieldW = fw; fieldH = fh;
      const w = fieldW * CELL;
      const h = fieldH * CELL;
      const css = canvas.getBoundingClientRect().width || w;
      scale = Math.max(0.5, Math.min(3, (css * (root.devicePixelRatio || 1)) / w));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    }

    function drawPlayer(p, time) {
      const x = p.x * CELL;
      const y = p.y * CELL;
      Art.shadow(ctx, x, y + 18, 14);
      ctx.save();
      ctx.translate(x, y);
      const shieldActive = p.shieldUntil > time;
      if (p.form === 'robot') Art.drawRobot(ctx, time, p.facing, shieldActive);
      else Art.drawVehicle(ctx, time, p.facing, shieldActive);
      ctx.restore();
      // HP bar
      Scene.hpBar(ctx, x, y - 28, 30, p.hp / p.maxHp, Art.AUTOBOT_RED);
    }

    function drawEnemy(e, time) {
      const x = e.x * CELL;
      const y = e.y * CELL;
      const k = Art.ENEMY_SCALE[e.type] || 1;
      Art.shadow(ctx, x, y + 12 * k, 10 * k);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k, k);
      if (Art.ENEMY_ART[e.type]) Art.ENEMY_ART[e.type](ctx, time + e.id, e);
      ctx.restore();
      if (e.hp < e.maxHp) Scene.hpBar(ctx, x, y - 20 * k, 24 * k, e.hp / e.maxHp, '#ff6b5a');
    }

    function drawShots(shots) {
      for (const sh of shots) {
        const x = sh.x * CELL;
        const y = sh.y * CELL;
        const fade = sh.life / sh.maxLife;
        if (sh.kind === 'laser') {
          ctx.strokeStyle = `rgba(0,245,212,${fade})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(sh.tx * CELL, sh.ty * CELL);
          ctx.stroke();
        } else if (sh.kind === 'ram') {
          ctx.strokeStyle = `rgba(230,57,70,${fade})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(sh.tx * CELL, sh.ty * CELL);
          ctx.stroke();
        } else if (sh.kind === 'missile') {
          Art.blob(ctx, x, y, 4, 3, '#ff6600', Art.INK, 1);
          // Trail
          Art.blob(ctx, x - 4, y, 3 * fade, 2 * fade, 'rgba(255,100,0,.5)', null);
        }
      }
    }

    function draw(state, time) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const w = fieldW * CELL;
      const h = fieldH * CELL;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      Scene.drawBackground(ctx, w, h, time);
      // Draw enemies sorted by y for depth
      const sorted = [...state.enemies].sort((a, b) => a.y - b.y);
      for (const e of sorted) drawEnemy(e, time);
      drawPlayer(state.player, state.time);
      drawShots(state.shots);
    }

    return { resize, draw };
  }

  root.CDRender = { create };
})(typeof window !== 'undefined' ? window : globalThis);
