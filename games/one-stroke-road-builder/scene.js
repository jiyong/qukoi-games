/* 一笔画修路工：地表层（泥地、沥青、水泥、立交、油站、单向、基地、大门） */
(function (root) {
  'use strict';

  const D = root.OSData;
  const Art = root.OSArt;
  const T = D.TILE;

  function drawBoard(ctx, state, cell, t, reduced) {
    const { w, h, cells } = state;
    const won = state.status === 'win';
    ctx.fillStyle = '#20262d';
    ctx.fillRect(0, 0, w * cell, h * cell);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x * cell, py = y * cell;
        const c = cells[y][x];
        const ch = c.ch;
        if (ch === T.WALL) { Art.drawObstacle(ctx, px, py, cell); continue; }
        if (ch === T.START) { Art.drawStart(ctx, px, py, cell); continue; }
        if (ch === T.END) { Art.drawEnd(ctx, px, py, cell, won); continue; }
        if (ch === T.CONCRETE) { Art.drawConcrete(ctx, px, py, cell, c.dur); continue; }
        if (ch === T.BRIDGE) { Art.drawBridge(ctx, px, py, cell, c.h, c.v); continue; }
        if (ch === T.GAS) { Art.drawGas(ctx, px, py, cell, c.dur === 0); continue; }
        if (c.dir) { Art.drawOneway(ctx, px, py, cell, c.dir[0], c.dir[1], c.dur === 0); continue; }
        // 普通泥地
        if (c.dur === 0) Art.drawAsphalt(ctx, px, py, cell);
        else Art.drawMud(ctx, px, py, cell, (x + y) % 2 === 0);
      }
    }
  }

  root.OSScene = { drawBoard };
})(typeof window !== 'undefined' ? window : globalThis);
