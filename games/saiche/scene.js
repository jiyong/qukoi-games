/* 赛车风云：赛道场景与坐标换算 */
(function (root) {
  'use strict';

  const D = root.SCData;
  const Art = root.SCArt;

  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // 由渲染层构造：屏幕尺寸、像素比例、道路中心、玩家屏幕锚点
  function makeView(cssW, cssH, dpr, playerY) {
    const roadW = Math.min(cssW * 0.94, 560);
    const ppu = roadW / D.CFG.ROAD_WIDTH;
    return {
      cssW, cssH, dpr, ppu,
      roadScreenW: roadW,
      x0: cssW / 2,
      anchorY: cssH * 0.74,
      playerY
    };
  }

  function sx(v, worldX) { return v.x0 + worldX * v.ppu; }
  function sy(v, worldY) { return v.anchorY - (worldY - v.playerY) * v.ppu; }

  function drawTree(ctx, x, y, s) {
    Art.shadow(ctx, x, y + s * 0.5, s * 0.55, s * 0.16);
    ctx.fillStyle = '#7c4a21';
    ctx.fillRect(x - s * 0.08, y, s * 0.16, s * 0.36);
    ctx.fillStyle = '#2f7d34';
    ctx.beginPath();
    ctx.arc(x, y - s * 0.1, s * 0.42, 0, Art.TAU);
    ctx.arc(x - s * 0.22, y + s * 0.08, s * 0.3, 0, Art.TAU);
    ctx.arc(x + s * 0.22, y + s * 0.08, s * 0.3, 0, Art.TAU);
    ctx.fill();
    ctx.fillStyle = '#3c9a42';
    ctx.beginPath();
    ctx.arc(x - s * 0.1, y - s * 0.22, s * 0.18, 0, Art.TAU);
    ctx.fill();
  }

  function drawCheckerLine(ctx, v, worldY, label) {
    const y = sy(v, worldY);
    if (y < -60 || y > v.cssH + 60) return;
    const left = sx(v, -D.CFG.ROAD_WIDTH / 2);
    const rows = 2, cols = 10;
    const cw = v.roadScreenW / cols;
    const ch = 22;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#111827' : '#f9fafb';
        ctx.fillRect(left + c * cw, y - ch + r * ch, cw, ch);
      }
    }
    if (label) {
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, v.x0, y - ch - 8);
    }
  }

  function drawWorld(ctx, state, v, time) {
    const { cssW, cssH, ppu } = v;
    const roadLeft = sx(v, -D.CFG.ROAD_WIDTH / 2);

    // 草地
    ctx.fillStyle = '#5b9e5f';
    ctx.fillRect(0, 0, cssW, cssH);
    // 草地滚动横纹
    const stripeH = 54;
    const off = ((-v.playerY * ppu) % (stripeH * 2) + stripeH * 2) % (stripeH * 2);
    ctx.fillStyle = '#529457';
    for (let y = off - stripeH * 2; y < cssH + stripeH; y += stripeH * 2) {
      ctx.fillRect(0, y, roadLeft, stripeH);
      ctx.fillRect(roadLeft + v.roadScreenW, y, cssW, stripeH);
    }

    // 路边装饰（按世界位置确定性生成）
    const viewTop = v.playerY - v.anchorY / ppu;
    const viewBottom = v.playerY + (cssH - v.anchorY) / ppu;
    const step = 300;
    const first = Math.floor(viewTop / step) - 1;
    const last = Math.ceil(viewBottom / step) + 1;
    for (let i = first; i <= last; i++) {
      const wy = i * step + hash(i) * 120;
      const yy = sy(v, wy);
      if (yy < -80 || yy > cssH + 80) continue;
      const side = hash(i * 3 + 7) < 0.5 ? -1 : 1;
      const xx = side < 0 ? roadLeft - 34 - hash(i * 5) * 26 : roadLeft + v.roadScreenW + 34 + hash(i * 5) * 26;
      const s = 26 + hash(i * 11) * 14;
      drawTree(ctx, xx, yy, s);
    }

    // 沥青路面
    ctx.fillStyle = '#383d46';
    ctx.fillRect(roadLeft, 0, v.roadScreenW, cssH);

    // 路沿红白纹
    const curbW = 8;
    const curbH = 26;
    const curbOff = ((-v.playerY * ppu) % (curbH * 2) + curbH * 2) % (curbH * 2);
    for (let y = curbOff - curbH * 2, idx = Math.floor(y / curbH); y < cssH + curbH; y += curbH, idx++) {
      ctx.fillStyle = idx % 2 ? '#f3f4f6' : '#dc2626';
      ctx.fillRect(roadLeft - curbW, y, curbW, curbH);
      ctx.fillRect(roadLeft + v.roadScreenW, y, curbW, curbH);
    }

    // 车道虚线
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    const dashLen = 40, gap = 34, period = dashLen + gap;
    const dOff = ((-v.playerY * ppu) % period + period) % period;
    for (let lane = 1; lane < D.CFG.LANES; lane++) {
      const lx = sx(v, D.laneCenter(lane) - D.CFG.LANE_WIDTH / 2);
      for (let y = dOff - period; y < cssH; y += period) {
        ctx.fillRect(lx - 2.5, y, 5, dashLen);
      }
    }

    // 起跑线与终点线
    drawCheckerLine(ctx, v, 0, null);
    drawCheckerLine(ctx, v, D.CFG.TRACK_LENGTH, '终点');
  }

  root.SCScene = { makeView, sx, sy, drawWorld };
})(typeof window !== 'undefined' ? window : globalThis);
