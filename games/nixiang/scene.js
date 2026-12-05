/* 逆向推箱子：静态/半动态地表层（地板、墙、裂纹坑、传送带、按钮大门、单向门） */
(function (root) {
  'use strict';

  const D = root.NXData;
  const Art = root.NXArt;
  const T = D.TILE;
  const GATES = new Set([T.GATE_UP, T.GATE_DOWN, T.GATE_LEFT, T.GATE_RIGHT]);

  function isBlueOnButton(state) {
    return state.boxes.some(b => b.kind === 'blue' && state.tiles[b.y][b.x] === T.BUTTON);
  }

  function drawBoard(ctx, state, cell, t, reduced) {
    const { w, h, tiles } = state;
    const pits = new Set(state.dynWalls);
    const bluePressed = isBlueOnButton(state);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 0, w * cell, h * cell);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x * cell, py = y * cell;
        const tile = tiles[y][x];
        if (tile === T.WALL) { Art.drawWall(ctx, px, py, cell); continue; }
        Art.drawFloor(ctx, px, py, cell, (x + y) % 2 === 0);
        if (pits.has(`${x},${y}`)) { Art.drawPit(ctx, px, py, cell); continue; }
        if (tile === T.CRACK) Art.drawCrack(ctx, px, py, cell);
        else if (tile === T.EXIT) Art.drawExit(ctx, px, py, cell, t, reduced);
        else if (tile === T.BUTTON) Art.drawButton(ctx, px, py, cell, bluePressed);
        else if (tile === T.DOOR) Art.drawDoor(ctx, px, py, cell, bluePressed);
        else if (GATES.has(tile)) {
          const [gx, gy] = D.GATE_DIR[tile];
          Art.drawGate(ctx, px, py, cell, gx, gy);
        }
      }
    }
  }

  root.NXScene = { drawBoard };
})(typeof window !== 'undefined' ? window : globalThis);
