/* 阵地保卫战：Canvas 绘制元素（堡垒、防御塔、三类敌人、弹药与特效） */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;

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
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function hpBar(ctx, x, y, w, ratio) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    roundRect(ctx, x - w / 2 - 1, y - 1, w + 2, 6, 3);
    ctx.fill();
    ctx.fillStyle = ratio > 0.5 ? '#4ade80' : ratio > 0.25 ? '#facc15' : '#ef4444';
    roundRect(ctx, x - w / 2, y, w * Math.max(0, ratio), 4, 2);
    ctx.fill();
    ctx.restore();
  }

  function angleTo(cx, cy, x, y) {
    return Math.atan2(y - cy, x - cx);
  }

  // ---------- 阵地堡垒 ----------
  function drawBase(ctx, cfg, t) {
    const { x, y, r } = cfg;
    // 外圈压实泥地
    circle(ctx, x, y, r + 26, '#7c6a4f');
    circle(ctx, x, y, r + 20, '#8d7a5c', '#6b5a42', 3);

    // 石砖城墙
    circle(ctx, x, y, r, '#9ca3af', '#4b5563', 4);
    ctx.save();
    ctx.strokeStyle = 'rgba(75,85,99,.6)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r - 12), y + Math.sin(a) * (r - 12));
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.restore();

    // 营房
    ctx.fillStyle = '#fef3c7';
    roundRect(ctx, x - 26, y - 14, 52, 38, 4); ctx.fill();
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.moveTo(x - 30, y - 12); ctx.lineTo(x, y - 34); ctx.lineTo(x + 30, y - 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.fillRect(x - 8, y + 6, 16, 18);

    // 旗杆与军旗
    ctx.strokeStyle = '#374151'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, y - 34); ctx.lineTo(x, y - 64); ctx.stroke();
    const wave = Math.sin(t * 4) * 3;
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(x, y - 64);
    ctx.lineTo(x + 26, y - 60 + wave);
    ctx.lineTo(x, y - 50);
    ctx.closePath(); ctx.fill();
  }

  const CANNON_CD = 2.5; // 与 data.js CFG.CANNON.cooldown 同步，用于塔上冷却环
  const RESPAWN = 10;

  // ---------- 防御塔 ----------
  function drawTower(ctx, tower, t, selected) {
    const { x, y } = tower;
    if (!tower.alive) {
      // 废墟 + 复活进度
      shadow(ctx, x, y + 10, 26, 10);
      ctx.fillStyle = '#3f3a34';
      circle(ctx, x - 8, y + 4, 10, '#57534e');
      circle(ctx, x + 9, y + 6, 8, '#44403c');
      ctx.fillStyle = '#292524';
      ctx.fillRect(x - 3, y - 8, 6, 14);
      const p = 1 - tower.respawnT / RESPAWN;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.25)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y, 26, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(x, y, 26, -Math.PI / 2, -Math.PI / 2 + p * TAU); ctx.stroke();
      ctx.restore();
      return;
    }

    const isCannon = tower.weapon === 'cannon';
    shadow(ctx, x, y + 16, 24, 9);
    // 基座：机枪灰蓝、火炮砖红，一眼区分形态
    circle(ctx, x, y, 22, isCannon ? '#7c2d12' : '#64748b', '#334155', 3);
    circle(ctx, x, y, 16, isCannon ? '#9a3412' : '#94a3b8');

    // 炮管：机枪锁定目标时指向目标，否则缓慢扫视；火炮慢速扫视
    const a = tower.aim != null && !isCannon ? tower.aim : t * (isCannon ? 0.5 : 1.2);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    if (isCannon) {
      ctx.fillStyle = '#431407';
      roundRect(ctx, -5, -24, 10, 21, 3); ctx.fill();
      circle(ctx, 0, -24, 5, '#57534e', '#1c1917', 1.5);
    } else {
      ctx.fillStyle = '#1e293b';
      roundRect(ctx, -3, -22, 6, 18, 2); ctx.fill();
    }
    ctx.restore();
    circle(ctx, x, y, 11, isCannon ? '#431407' : '#334155', '#0f172a', 2);
    circle(ctx, x, y, 4, isCannon ? '#fb923c' : '#fbbf24');

    // 火炮独立冷却环（橙色扇形）
    if (isCannon && tower.cannonCd > 0) {
      const p = tower.cannonCd / CANNON_CD;
      ctx.save();
      ctx.strokeStyle = 'rgba(251,146,60,.85)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y, 25, -Math.PI / 2, -Math.PI / 2 + p * TAU); ctx.stroke();
      ctx.restore();
    }

    // 血量环
    const ratio = tower.hp / tower.maxHp;
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,.35)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, 28, 0, TAU); ctx.stroke();
    ctx.strokeStyle = ratio > 0.5 ? '#4ade80' : ratio > 0.25 ? '#facc15' : '#ef4444';
    ctx.beginPath(); ctx.arc(x, y, 28, -Math.PI / 2, -Math.PI / 2 + ratio * TAU); ctx.stroke();
    ctx.restore();

    // 选中高亮：金色虚线环 + 顶部指示三角
    if (selected) {
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 6]);
      ctx.lineDashOffset = -t * 24;
      ctx.beginPath(); ctx.arc(x, y, 34, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(x, y - 40); ctx.lineTo(x - 6, y - 49); ctx.lineTo(x + 6, y - 49);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  // ---------- 敌人 ----------
  function drawSoldier(ctx, e, t) {
    const bob = Math.sin(e.walkPhase) * 2;
    shadow(ctx, e.x, e.y + e.radius * 0.7, e.radius * 0.8, e.radius * 0.3);
    ctx.save();
    ctx.translate(e.x, e.y + bob);
    // 枪（指向中心阵地）
    ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 3;
    const a = angleTo(0, 0, e.x - 360, e.y - 360) + Math.PI;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
    ctx.stroke();
    // 身体
    roundRect(ctx, -8, -6, 16, 16, 5);
    ctx.fillStyle = '#4d7c0f'; ctx.fill();
    // 头
    circle(ctx, 0, -9, 6, '#f0c087', '#a16207', 1.5);
    // 军帽
    ctx.fillStyle = '#3f6212';
    ctx.fillRect(-6, -13, 12, 4);
    ctx.restore();
    if (e.hp < e.maxHp) hpBar(ctx, e.x, e.y - 24, 26, e.hp / e.maxHp);
  }

  function drawTank(ctx, e, t) {
    const a = angleTo(0, 0, e.x - 360, e.y - 360) + Math.PI;
    shadow(ctx, e.x, e.y + e.radius * 0.75, e.radius * 1.05, e.radius * 0.4);
    ctx.save();
    ctx.translate(e.x, e.y);
    // 履带
    ctx.fillStyle = '#1f2937';
    roundRect(ctx, -22, -16, 44, 8, 3); ctx.fill();
    roundRect(ctx, -22, 8, 44, 8, 3); ctx.fill();
    ctx.fillStyle = '#475569';
    for (let i = -18; i <= 18; i += 9) {
      circle(ctx, i, -12, 2.6, '#64748b');
      circle(ctx, i, 12, 2.6, '#64748b');
    }
    // 车体
    roundRect(ctx, -18, -11, 36, 22, 5);
    ctx.fillStyle = '#64748b'; ctx.fill();
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2; ctx.stroke();
    // 炮塔与炮管指向阵地
    ctx.rotate(a);
    ctx.fillStyle = '#334155';
    ctx.fillRect(6, -3, 20, 6);
    circle(ctx, 0, 0, 9, '#475569', '#1e293b', 2);
    ctx.restore();
    hpBar(ctx, e.x, e.y - 30, 38, e.hp / e.maxHp);
  }

  function drawBoss(ctx, e, t) {
    const a = angleTo(0, 0, e.x - 360, e.y - 360) + Math.PI;
    const pulse = 1 + 0.05 * Math.sin(t * 5);
    shadow(ctx, e.x, e.y + e.radius, e.radius * 1.15, e.radius * 0.42);
    ctx.save();
    ctx.translate(e.x, e.y);
    // 红色警戒光环
    ctx.strokeStyle = 'rgba(239,68,68,' + (0.5 + 0.25 * Math.sin(t * 5)) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, e.radius * 1.25 * pulse, 0, TAU); ctx.stroke();
    // 双履带
    ctx.fillStyle = '#1c1917';
    roundRect(ctx, -30, -22, 60, 10, 4); ctx.fill();
    roundRect(ctx, -30, 12, 60, 10, 4); ctx.fill();
    // 车体
    roundRect(ctx, -26, -16, 52, 32, 7);
    ctx.fillStyle = '#991b1b'; ctx.fill();
    ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 3; ctx.stroke();
    // 尖刺
    ctx.fillStyle = '#fbbf24';
    for (const sx of [-18, 0, 18]) {
      ctx.beginPath();
      ctx.moveTo(sx - 4, -16); ctx.lineTo(sx, -24); ctx.lineTo(sx + 4, -16);
      ctx.closePath(); ctx.fill();
    }
    ctx.rotate(a);
    // 双炮管
    ctx.fillStyle = '#292524';
    ctx.fillRect(8, -10, 28, 6);
    ctx.fillRect(8, 4, 28, 6);
    circle(ctx, 0, 0, 12, '#7f1d1d', '#450a0a', 2);
    circle(ctx, 0, 0, 5, '#f87171');
    ctx.restore();
    // Boss 大血条
    hpBar(ctx, e.x, e.y - 42, 64, e.hp / e.maxHp);
  }

  // ---------- 弹药与特效 ----------
  function drawBullet(ctx, b) {
    const a = Math.atan2(b.ty - b.y, b.tx - b.x);
    ctx.save();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - Math.cos(a) * 12, b.y - Math.sin(a) * 12);
    ctx.stroke();
    ctx.restore();
  }

  function drawShell(ctx, s) {
    circle(ctx, s.x, s.y, 6, '#1f2937', '#fbbf24', 2);
  }

  function drawBlast(ctx, z) {
    const p = 1 - z.t / z.max;
    const r = z.r * (0.25 + 0.75 * p);
    ctx.save();
    ctx.globalAlpha = 1 - p;
    const grad = ctx.createRadialGradient(z.x, z.y, 2, z.x, z.y, r);
    grad.addColorStop(0, '#fff7cc');
    grad.addColorStop(0.45, '#fb923c');
    grad.addColorStop(1, 'rgba(220,38,38,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(z.x, z.y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#fed7aa';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(z.x, z.y, r * 0.9, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  function drawFlash(ctx, size, f) {
    const p = 1 - f.t / f.max;
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - p)})`;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = `rgba(253,224,71,${1 - p})`;
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(size / 2, size / 2, 60 + p * 480, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  // 火炮瞄准准星
  function drawCrosshair(ctx, x, y, ready) {
    ctx.save();
    ctx.strokeStyle = ready ? '#f87171' : 'rgba(148,163,184,.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, 18, 0, TAU); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 26, y); ctx.lineTo(x - 10, y);
    ctx.moveTo(x + 10, y); ctx.lineTo(x + 26, y);
    ctx.moveTo(x, y - 26); ctx.lineTo(x, y - 10);
    ctx.moveTo(x, y + 10); ctx.lineTo(x, y + 26);
    ctx.stroke();
    ctx.restore();
  }

  root.ZDArt = {
    TAU, circle, roundRect, shadow, hpBar,
    drawBase, drawTower, drawSoldier, drawTank, drawBoss,
    drawBullet, drawShell, drawBlast, drawFlash, drawCrosshair
  };
})(typeof window !== 'undefined' ? window : globalThis);
