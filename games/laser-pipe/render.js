/* 激光接水管：Canvas 渲染层 */
(function (root) {
  'use strict';
  const D = root.LPData;
  const { DIR, CELL_TYPES, getPorts } = D;
  const GRID_SIZE = 600;
  const OFFSET_X = 75;  // 750宽度水平居中：(750-600)/2=75
  const OFFSET_Y = 25;  // 650高度垂直居中：(650-600)/2=25，避免网格溢出画布

  function getCellSize(state) {
    return GRID_SIZE / state.size;
  }

  function cellCenter(state, x, y) {
    const cs = getCellSize(state);
    return {
      cx: OFFSET_X + x * cs + cs / 2,
      cy: OFFSET_Y + y * cs + cs / 2,
      cs
    };
  }

  function drawPorts(ctx, cx, cy, cs, ports, color = '#7a8a99') {
    const pw = cs * 0.28;
    ctx.fillStyle = color;
    ports.forEach(d => {
      if (d === DIR.UP) ctx.fillRect(cx - pw/2, cy - cs/2, pw, cs/2);
      if (d === DIR.DOWN) ctx.fillRect(cx - pw/2, cy, pw, cs/2);
      if (d === DIR.LEFT) ctx.fillRect(cx - cs/2, cy - pw/2, cs/2, pw);
      if (d === DIR.RIGHT) ctx.fillRect(cx, cy - pw/2, cs/2, pw);
    });
    // 中心圆
    ctx.beginPath();
    ctx.arc(cx, cy, cs*0.22, 0, Math.PI*2);
    ctx.fill();
  }

  function drawCell(ctx, state, x, y) {
    const cell = state.grid[y][x];
    const def = CELL_TYPES[cell.t];
    const { cx, cy, cs } = cellCenter(state, x, y);

    // 格子底
    ctx.fillStyle = (x+y)%2===0 ? '#e8edf2' : '#dde3ea';
    ctx.fillRect(OFFSET_X + x*cs, OFFSET_Y + y*cs, cs, cs);
    ctx.strokeStyle = '#b8c2cc';
    ctx.strokeRect(OFFSET_X + x*cs, OFFSET_Y + y*cs, cs, cs);

    if (def.id === 'empty') return;
    if (def.id === 'wall') {
      ctx.fillStyle = '#5a6470';
      ctx.fillRect(cx-cs*0.4, cy-cs*0.4, cs*0.8, cs*0.8);
      ctx.strokeStyle = '#3a424a';
      ctx.strokeRect(cx-cs*0.4, cy-cs*0.4, cs*0.8, cs*0.8);
      return;
    }

    // 光源
    if (def.isSource) {
      ctx.fillStyle = def.color === 'red' ? '#e63946' : '#457b9d';
      ctx.beginPath();
      ctx.arc(cx, cy, cs*0.32, 0, Math.PI*2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 方向箭头
      ctx.fillStyle = '#fff';
      const arrowLen = cs*0.2;
      const dx = [0,1,0,-1][cell.d], dy = [-1,0,1,0][cell.d];
      ctx.beginPath();
      ctx.moveTo(cx + dx*arrowLen*1.5, cy + dy*arrowLen*1.5);
      ctx.lineTo(cx - dy*arrowLen*0.7, cy + dx*arrowLen*0.7);
      ctx.lineTo(cx + dy*arrowLen*0.7, cy - dx*arrowLen*0.7);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 1;
      return;
    }

    // 终点宝石
    if (def.isTarget) {
      const activated = !!state.activatedTargets[`${x},${y}`];
      const colorMap = { red:'#e63946', blue:'#457b9d', purple:'#9d4edd' };
      ctx.fillStyle = activated ? colorMap[def.color] : '#c0c7d0';
      ctx.beginPath();
      ctx.moveTo(cx, cy-cs*0.3);
      ctx.lineTo(cx+cs*0.28, cy);
      ctx.lineTo(cx, cy+cs*0.3);
      ctx.lineTo(cx-cs*0.28, cy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = activated ? '#fff' : '#889';
      ctx.stroke();
      if (activated) {
        ctx.shadowBlur = 15;
        ctx.shadowColor = colorMap[def.color];
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      return;
    }

    // 管道
    const ports = getPorts(cell.t, cell.r);
    if (def.id === 'prism') {
      ctx.fillStyle = 'rgba(157,78,221,0.3)';
      ctx.fillRect(cx-cs*0.38, cy-cs*0.38, cs*0.76, cs*0.76);
      drawPorts(ctx, cx, cy, cs, ports, '#9d4edd');
      ctx.strokeStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(cx-cs*0.3, cy+cs*0.3);
      ctx.lineTo(cx+cs*0.3, cy-cs*0.3);
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.lineWidth =1;
    } else {
      drawPorts(ctx, cx, cy, cs, ports, def.rotatable ? '#6c7a89' : '#4a5568');
    }
  }

  function drawLasers(ctx, state) {
    const cs = getCellSize(state);
    state.laserPaths.forEach(p => {
      const p1 = cellCenter(state, p.x1, p.y1);
      const p2 = cellCenter(state, p.x2, p.y2);
      const colorMap = { red:'rgba(230,57,70,0.85)', blue:'rgba(69,123,157,0.85)', purple:'rgba(157,78,221,0.9)' };
      ctx.strokeStyle = colorMap[p.color] || colorMap.red;
      ctx.lineWidth = cs * 0.12;
      ctx.shadowBlur = 10;
      ctx.shadowColor = colorMap[p.color];
      ctx.beginPath();
      ctx.moveTo(p1.cx, p1.cy);
      ctx.lineTo(p2.cx, p2.cy);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1;
    });
  }

  function render(ctx, state, hoverCell = null) {
    // 背景
    ctx.fillStyle = '#2c3e50';
    ctx.fillRect(0,0,750,650);
    ctx.fillStyle = '#f0f3f7';
    ctx.fillRect(OFFSET_X-10, OFFSET_Y-10, GRID_SIZE+20, GRID_SIZE+20);

    // 网格与组件
    for(let y=0;y<state.size;y++){
      for(let x=0;x<state.size;x++){
        drawCell(ctx, state, x, y);
      }
    }

    // hover高亮可旋转格
    if (hoverCell && state.grid[hoverCell.y] && state.grid[hoverCell.y][hoverCell.x]) {
      const def = CELL_TYPES[state.grid[hoverCell.y][hoverCell.x].t];
      if (def.rotatable) {
        const cs = getCellSize(state);
        ctx.fillStyle = 'rgba(46,204,113,0.25)';
        ctx.fillRect(OFFSET_X+hoverCell.x*cs, OFFSET_Y+hoverCell.y*cs, cs, cs);
      }
    }

    drawLasers(ctx, state);
  }

  root.LPRender = { render, OFFSET_X, OFFSET_Y, GRID_SIZE, getCellSize, cellCenter };
})(typeof window !== 'undefined' ? window : globalThis);
