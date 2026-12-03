/* 路障拦截车：公路、车道线、绿化带与人行道等静态场景 */
(function (root) {
  'use strict';

  const D = root.LZData;
  const { CFG } = D;
  const W = CFG.WORLD_W;
  const H = CFG.WORLD_H;
  const ROAD_BOTTOM = CFG.ROAD.top + CFG.ROAD.laneH * CFG.LANES;

  // 车道虚线随时间缓慢向左流动，营造车速感
  function drawLaneDashes(ctx, t, reduced) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([34, 30]);
    const offset = reduced ? 0 : -(t * 90) % 64;
    ctx.lineDashOffset = offset;
    for (let i = 1; i < CFG.LANES; i++) {
      const y = CFG.ROAD.top + i * CFG.ROAD.laneH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(CFG.BUILDING.x, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGreenery(ctx, y0, y1, t, reduced, top) {
    ctx.fillStyle = '#4d8a44';
    ctx.fillRect(0, y0, W, y1 - y0);
    ctx.fillStyle = '#5b9b50';
    for (let x = 0; x < W; x += 40) {
      ctx.beginPath();
      ctx.arc(x + 20, top ? y1 - 4 : y0 + 4, 12, Math.PI, Math.PI * 2);
      ctx.fill();
    }
    // 几棵简化的树
    const trees = [60, 230, 430, 610];
    for (const tx of trees) {
      const cx = ((tx + (reduced ? 0 : Math.sin(t * 0.4 + tx) * 2)) % W + W) % W;
      const cy = top ? y1 - 10 : y0 + 10;
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7c4a21';
      ctx.fillRect(cx - 2, cy, 4, top ? 10 : -10);
    }
  }

  function drawRoad(ctx, t, reduced) {
    // 上下绿化带
    drawGreenery(ctx, 0, CFG.ROAD.top, t, reduced, true);
    drawGreenery(ctx, ROAD_BOTTOM, H, t, reduced, false);

    // 沥青路面
    ctx.fillStyle = '#3f4750';
    ctx.fillRect(0, CFG.ROAD.top, CFG.BUILDING.x, ROAD_BOTTOM - CFG.ROAD.top);
    // 路缘
    ctx.fillStyle = '#c7ccd3';
    ctx.fillRect(0, CFG.ROAD.top - 6, CFG.BUILDING.x, 6);
    ctx.fillRect(0, ROAD_BOTTOM, CFG.BUILDING.x, 6);

    drawLaneDashes(ctx, t, reduced);

    // 楼房前的人行道
    ctx.fillStyle = '#9aa1ab';
    ctx.fillRect(CFG.BUILDING.x, CFG.ROAD.top - 6, W - CFG.BUILDING.x, ROAD_BOTTOM + 6 - (CFG.ROAD.top - 6));
  }

  root.LZScene = { drawRoad, ROAD_BOTTOM };
})(typeof window !== 'undefined' ? window : globalThis);
