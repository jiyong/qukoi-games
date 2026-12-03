/* 路障拦截车：Canvas 绘制元素（三种车辆、路障三态、楼房、粒子） */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const D = root.LZData;

  function circle(ctx, x, y, r, fill, stroke, lw) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function shadow(ctx, x, y, rx, ry) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function star(ctx, x, y, points, outer, inner) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const rr = i % 2 === 0 ? outer : inner;
      const a = -Math.PI / 2 + i * Math.PI / points;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  }

  function wheels(ctx, w, h, r) {
    ctx.fillStyle = '#1f2937';
    for (const sx of [-0.32, 0.32]) {
      circle(ctx, sx * w, h / 2 - 2, r, '#1f2937');
      circle(ctx, sx * w, h / 2 - 2, r * 0.45, '#9ca3af');
    }
  }

  // ---------- 车辆（车头朝右的侧视图） ----------
  function drawVehicle(ctx, car, t) {
    const v = D.VEHICLES[car.type];
    const { w, h } = v;
    const shaking = car.stopT > 0;
    const jitter = shaking ? (Math.sin(t * 60) * 1.2) : 0;
    shadow(ctx, car.x, car.y + h / 2 - 2, w * 0.52, h * 0.16);

    ctx.save();
    ctx.translate(car.x + jitter, car.y);

    if (car.type === 'truck') drawTruck(ctx, w, h, v, car, t);
    else if (car.type === 'sport') drawSport(ctx, w, h, v, car, t);
    else drawCar(ctx, w, h, v, car, t);

    // 受击顿停闪白
    if (shaking) {
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      roundRect(ctx, -w / 2, -h / 2, w, h, 8);
      ctx.fill();
    }
    ctx.restore();

    // 重型车头顶血条
    if (car.maxHp > 1) {
      const bw = w * 0.9;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      roundRect(ctx, car.x - bw / 2 - 1, car.y - h / 2 - 12, bw + 2, 6, 3);
      ctx.fill();
      ctx.fillStyle = car.hp === 1 ? '#ef4444' : '#facc15';
      roundRect(ctx, car.x - bw / 2, car.y - h / 2 - 11, bw * (car.hp / car.maxHp), 4, 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawCar(ctx, w, h, v) {
    const wr = h * 0.22;
    // 车身
    ctx.fillStyle = v.color;
    roundRect(ctx, -w / 2, -h / 2 + 4, w, h - 8, 10);
    ctx.fill();
    ctx.strokeStyle = v.dark; ctx.lineWidth = 2; ctx.stroke();
    // 车顶舱
    ctx.fillStyle = v.dark;
    roundRect(ctx, -w * 0.18, -h / 2 - 2, w * 0.4, h * 0.42, 8);
    ctx.fill();
    // 车窗
    ctx.fillStyle = v.glass;
    roundRect(ctx, -w * 0.13, -h / 2 + 1, w * 0.3, h * 0.26, 4);
    ctx.fill();
    // 车头灯
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(w / 2 - 4, -h * 0.18, 4, 7);
    wheels(ctx, w, h, wr);
  }

  function drawSport(ctx, w, h, v) {
    const wr = h * 0.24;
    // 低矮流线车身
    ctx.fillStyle = v.color;
    ctx.beginPath();
    ctx.moveTo(-w / 2, h / 2 - 6);
    ctx.lineTo(-w / 2, -h * 0.05);
    ctx.quadraticCurveTo(-w * 0.18, -h / 2 - 2, w * 0.12, -h / 2);
    ctx.lineTo(w / 2 - 6, -h * 0.2);
    ctx.lineTo(w / 2, h / 2 - 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = v.dark; ctx.lineWidth = 2; ctx.stroke();
    // 挡风玻璃
    ctx.fillStyle = v.glass;
    ctx.beginPath();
    ctx.moveTo(-w * 0.05, -h / 2 + 1);
    ctx.lineTo(w * 0.2, -h * 0.18);
    ctx.lineTo(-w * 0.22, -h * 0.18);
    ctx.closePath();
    ctx.fill();
    // 尾翼
    ctx.fillStyle = v.dark;
    ctx.fillRect(-w / 2 - 2, -h / 2 - 3, 12, 4);
    // 车灯
    ctx.fillStyle = '#fff7ed';
    ctx.fillRect(w / 2 - 3, -h * 0.1, 3, 6);
    wheels(ctx, w, h, wr);
  }

  function drawTruck(ctx, w, h, v, car) {
    // 货柜（后侧）
    ctx.fillStyle = v.color;
    roundRect(ctx, -w / 2, -h / 2, w * 0.62, h, 6);
    ctx.fill();
    ctx.strokeStyle = v.dark; ctx.lineWidth = 2; ctx.stroke();
    // 货柜条纹
    ctx.strokeStyle = 'rgba(63,98,18,.55)';
    ctx.lineWidth = 2;
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(-w / 2 + w * 0.62 * i / 3, -h / 2 + 4);
      ctx.lineTo(-w / 2 + w * 0.62 * i / 3, h / 2 - 4);
      ctx.stroke();
    }
    // 车头
    ctx.fillStyle = v.dark;
    roundRect(ctx, w * 0.12, -h / 2 + 3, w * 0.38, h - 6, 7);
    ctx.fill();
    ctx.fillStyle = v.glass;
    roundRect(ctx, w * 0.17, -h / 2 + 7, w * 0.28, h * 0.28, 4);
    ctx.fill();
    // 烟囱
    ctx.fillStyle = '#374151';
    ctx.fillRect(w * 0.1, -h / 2 - 6, 5, 8);
    // 三个耐久铆钉
    for (let i = 0; i < car.maxHp; i++) {
      ctx.fillStyle = i < car.hp ? '#fef08a' : '#4b5563';
      circle(ctx, -w * 0.32 + i * 12, h * 0.18, 3.2, ctx.fillStyle);
    }
    wheels(ctx, w, h, h * 0.2);
  }

  // ---------- 路障 ----------
  function drawBarrier(ctx, b, t) {
    const { x, y } = b;
    const bw = D.CFG.BARRIER.w, bh = D.CFG.BARRIER.h;
    const broken = b.mode === 'broken';
    shadow(ctx, x, y + bh / 2 - 2, bw * 0.9, 7);

    ctx.save();
    ctx.translate(x, y);
    // 支脚
    ctx.fillStyle = '#374151';
    roundRect(ctx, -bw / 2 - 3, bh / 2 - 8, 10, 10, 3); ctx.fill();
    roundRect(ctx, bw / 2 - 7, bh / 2 - 8, 10, 10, 3); ctx.fill();

    // 挡板
    ctx.save();
    roundRect(ctx, -bw / 2, -bh / 2, bw, bh - 6, 6);
    ctx.clip();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-bw / 2, -bh / 2, bw, bh - 6);
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 7;
    ctx.beginPath();
    for (let yy = -bh / 2 - 10; yy < bh / 2; yy += 14) {
      ctx.moveTo(-bw / 2 - 4, yy);
      ctx.lineTo(-bw / 2 + bw + 4, yy + 14);
    }
    ctx.stroke();
    ctx.restore();
    roundRect(ctx, -bw / 2, -bh / 2, bw, bh - 6, 6);
    ctx.strokeStyle = broken ? '#7f1d1d' : '#1f2937';
    ctx.lineWidth = 2.5; ctx.stroke();

    // 破损裂纹
    if (broken) {
      ctx.strokeStyle = 'rgba(69,10,10,.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, -bh / 2 + 4);
      ctx.lineTo(2, -6); ctx.lineTo(-5, 6); ctx.lineTo(4, bh / 2 - 10);
      ctx.stroke();
      const smoke = 0.5 + 0.5 * Math.sin(t * 4);
      ctx.fillStyle = `rgba(148,163,184,${0.25 + smoke * 0.25})`;
      circle(ctx, 8, -bh / 2 - 2, 4 + smoke * 2, ctx.fillStyle);
    }

    // 顶部警示灯
    const lamp = broken
      ? `rgba(239,68,68,${0.55 + 0.45 * Math.sin(t * 10)})`
      : `rgba(253,224,71,${0.55 + 0.35 * Math.sin(t * 3)})`;
    circle(ctx, 0, -bh / 2 - 5, 5, lamp, '#1f2937', 1.5);
    ctx.restore();

    // 6 击进度小点
    const dotsY = y - bh / 2 - 16;
    for (let i = 0; i < D.CFG.BARRIER.hitsPerBlast; i++) {
      circle(ctx, x - 15 + i * 6, dotsY, 2.4,
        i < b.hitCount ? '#f87171' : 'rgba(255,255,255,.35)');
    }
  }

  // 消失期间的恢复倒计时虚影
  function drawBarrierGhost(ctx, b, t) {
    const { x, y } = b;
    const bw = D.CFG.BARRIER.w, bh = D.CFG.BARRIER.h;
    const ratio = 1 - b.goneT / D.CFG.BARRIER.goneTime;
    ctx.save();
    ctx.globalAlpha = 0.28 + 0.18 * Math.sin(t * 5);
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    roundRect(ctx, x - bw / 2, y - bh / 2, bw, bh - 6, 6);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    // 恢复进度环
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.25)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y, 16, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#4ade80';
    ctx.beginPath(); ctx.arc(x, y, 16, -Math.PI / 2, -Math.PI / 2 + TAU * ratio); ctx.stroke();
    ctx.restore();
  }

  // ---------- 楼房（受击 10 次后倒塌失败） ----------
  function drawBuilding(ctx, ratio, t) {
    const x = D.CFG.BUILDING.x;
    const top = 96, bottom = 716;
    const w = D.CFG.WORLD_W - x;
    ctx.save();
    // 楼体
    ctx.fillStyle = ratio > 0.5 ? '#d6d3d1' : '#a8a29e';
    ctx.fillRect(x, top, w, bottom - top);
    ctx.strokeStyle = '#78716c'; ctx.lineWidth = 2;
    ctx.strokeRect(x, top, w, bottom - top);

    // 窗户网格：血量越低破窗越多（索引确定性选取）
    const cols = 3, rows = 9;
    const gapX = w / (cols + 1), gapY = (bottom - top) / (rows + 1);
    const brokenCount = Math.round((1 - ratio) * cols * rows);
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = x + gapX * (c + 1) - 7;
        const wy = top + gapY * (r + 1) - 8;
        const isBroken = idx < brokenCount;
        ctx.fillStyle = isBroken ? '#1c1917' : (idx % 2 ? '#bfdbfe' : '#e0f2fe');
        ctx.fillRect(wx, wy, 14, 16);
        if (isBroken) {
          ctx.strokeStyle = '#57534e'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + 14, wy + 16); ctx.stroke();
        }
        idx++;
      }
    }

    // 低血量裂纹与烟
    if (ratio < 0.6) {
      ctx.strokeStyle = 'rgba(68,64,60,.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 8, top + 30);
      ctx.lineTo(x + 20, top + 120); ctx.lineTo(x + 10, top + 200);
      ctx.lineTo(x + 24, top + 280);
      ctx.stroke();
    }
    if (ratio < 0.35) {
      for (let i = 0; i < 3; i++) {
        const puff = 0.4 + 0.4 * Math.sin(t * 2.4 + i * 2);
        ctx.fillStyle = `rgba(120,113,108,${0.25 + puff * 0.2})`;
        circle(ctx, x + 12 + i * 14, top - 8 - puff * 6, 8 + puff * 4, ctx.fillStyle);
      }
    }
    // 楼顶天线与旗
    ctx.strokeStyle = '#57534e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + w / 2, top); ctx.lineTo(x + w / 2, top - 18); ctx.stroke();
    ctx.fillStyle = ratio > 0.3 ? '#dc2626' : '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(x + w / 2, top - 18);
    ctx.lineTo(x + w / 2 + 16, top - 14 + Math.sin(t * 4) * 2);
    ctx.lineTo(x + w / 2, top - 10);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // ---------- 粒子 ----------
  function drawParticle(ctx, p) {
    const k = p.t / p.max;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    if (p.kind === 'text') {
      ctx.font = `bold ${p.size || 18}px "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = p.color;
      ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 3;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillText(p.text, p.x, p.y);
    } else if (p.kind === 'ring') {
      ctx.strokeStyle = p.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.3 + k), 0, TAU); ctx.stroke();
    } else if (p.kind === 'star') {
      ctx.fillStyle = p.color;
      star(ctx, p.x, p.y, 5, p.r, p.r * 0.45);
    } else if (p.kind === 'smoke') {
      ctx.fillStyle = p.color;
      circle(ctx, p.x, p.y, p.r * (0.6 + k), ctx.fillStyle);
    } else {
      ctx.fillStyle = p.color;
      circle(ctx, p.x, p.y, p.r * (1 - k * 0.5), p.color);
    }
    ctx.restore();
  }

  root.LZArt = {
    TAU, circle, roundRect, shadow, star,
    drawVehicle, drawBarrier, drawBarrierGhost, drawBuilding, drawParticle
  };
})(typeof window !== 'undefined' ? window : globalThis);
