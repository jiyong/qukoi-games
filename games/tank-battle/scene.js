/* 坦克大作战：地表层（地板、砖钢水草冰桶、基地与护盾；草丛由渲染层在坦克之后覆盖） */
(function (root) {
  'use strict';

  const D = root.TBData;
  const Art = root.TBArt;
  const T = D.TILE_T;
  const S = D.CFG.TILE;

  function drawBoard(ctx, state, time) {
    const { grid } = state;
    ctx.fillStyle = '#1a2128';
    ctx.fillRect(0, 0, D.CFG.WORLD, D.CFG.WORLD);
    for (let y = 0; y < D.CFG.ROWS; y++) {
      for (let x = 0; x < D.CFG.COLS; x++) {
        const px = x * S, py = y * S;
        const cell = grid[y][x];
        Art.drawFloor(ctx, px, py, S, (x + y) % 2 === 0);
        switch (cell.t) {
          case T.BRICK: Art.drawBrick(ctx, px, py, S, cell.hp); break;
          case T.STEEL: Art.drawSteel(ctx, px, py, S); break;
          case T.WATER: Art.drawWater(ctx, px, py, S, time); break;
          case T.ICE: Art.drawIce(ctx, px, py, S); break;
          case T.BARREL: Art.drawBarrel(ctx, px, py, S, time); break;
          case T.BASE:
            Art.drawBase(ctx, px, py, S);
            if (state.shieldT > 0) Art.drawShieldRing(ctx, px, py, S, time);
            break;
          default: break;
        }
      }
    }
  }

  // 草丛覆盖层：在坦克与子弹之后绘制，并把草丛中的单位压暗，形成隐身
  function drawGrassOverlay(ctx, state, time) {
    const { grid } = state;
    for (let y = 0; y < D.CFG.ROWS; y++) {
      for (let x = 0; x < D.CFG.COLS; x++) {
        if (grid[y][x].t === T.GRASS) Art.drawGrass(ctx, x * S, y * S, S, time);
      }
    }
  }

  root.TBScene = { drawBoard, drawGrassOverlay };
})(typeof window !== 'undefined' ? window : globalThis);
