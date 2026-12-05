/* 抢滩登陆战：敌军、阵地武器、弹丸、爆炸与粒子的 Canvas 绘制 */
(function (root) {
  'use strict';

  const D = root.QTData;
  const { CFG, ENEMIES } = D;

  // iOS Safari 15 等旧环境无 roundRect，补一个等价实现（本游戏只用到单半径签名）
  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      this.moveTo(x + rad, y);
      this.arcTo(x + w, y, x + w, y + h, rad);
      this.arcTo(x + w, y + h, x, y + h, rad);
      this.arcTo(x, y + h, x, y, rad);
      this.arcTo(x, y, x + w, y, rad);
      this.closePath();
      return this;
    };
  }

  function circle(ctx, x, y, r, fill, edge, lw) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = lw || 1.5; ctx.stroke(); }
  }

  function flashOr(e, normal) {
    return e.hitFlash > 0 ? '#fef9c3' : normal;
  }

  function hpBar(ctx, e, w) {
    const ratio = Math.max(0, e.hp / e.maxHp);
    const bw = Math.max(28, w), bh = 4.5;
    const x = e.x - bw / 2, y = e.y - e.r - 12;
    ctx.fillStyle = 'rgba(15,23,42,.7)';
    ctx.fillRect(x - 1, y - 1, bw + 2, bh + 2);
    ctx.fillStyle = ratio > 0.5 ? '#4ade80' : ratio > 0.25 ? '#facc15' : '#ef4444';
    ctx.fillRect(x, y, bw * ratio, bh);
  }

  // ---------------- 玩家阵地与武器 ----------------
  function drawBunker(ctx, state, t) {
    const m = CFG.MUZZLE;
    const ang = Math.atan2(state.aim.y - m.y, state.aim.x - m.x);
    const recoil = state.recoilT > 0 ? state.recoilT / 0.09 : 0;
    ctx.save();
    ctx.translate(m.x, m.y);

    // 基座护板
    ctx.fillStyle = '#3f3f46';
    ctx.beginPath();
    ctx.arc(0, 6, 30, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.rotate(ang + Math.PI / 2);
    if (state.weapon === 'rpg') {
      // 火箭筒：长筒 + 肩托 + 尾焰
      ctx.fillStyle = '#374151';
      ctx.fillRect(-7, 6 - recoil * 8, 14, 46);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(-9, -42 - recoil * 8, 18, 10);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(-9, -42 - recoil * 8, 18, 3);
      ctx.fillStyle = '#52525b';
      ctx.fillRect(-4, 18, 8, 14);
    } else {
      // 重机枪：枪管 + 散热套 + 弹链盒 + 三脚架
      ctx.fillStyle = '#27272a';
      ctx.fillRect(-3.5, -52 - recoil * 9, 7, 60);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(-5.5, -46 - recoil * 9, 11, 26);
      ctx.fillStyle = '#52525b';
      ctx.fillRect(-2, -58 - recoil * 9, 4, 8);
      // 消焰罩
      ctx.fillStyle = state.overheated ? '#dc2626' : '#18181b';
      ctx.fillRect(-4.5, -62 - recoil * 9, 9, 6);
      // 弹链盒
      ctx.fillStyle = '#365314';
      ctx.fillRect(6, -8, 12, 16);
      // 三脚架
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 2); ctx.lineTo(-14, 22);
      ctx.moveTo(0, 2); ctx.lineTo(14, 22);
      ctx.stroke();
    }
    ctx.restore();

    // 过热蒸汽
    if (state.overheated) {
      ctx.save();
      ctx.globalAlpha = 0.5 + Math.sin(t * 12) * 0.2;
      ctx.fillStyle = '#e7e5e4';
      for (let i = 0; i < 3; i++) {
        const sx = m.x + (i - 1) * 10;
        const sy = m.y - 58 - ((t * 26 + i * 9) % 26);
        circle(ctx, sx, sy, 3 + i, 'rgba(231,229,228,.5)');
      }
      ctx.restore();
    }
  }

  // ---------------- 准星 ----------------
  function drawReticle(ctx, state, t) {
    const { x, y } = state.aim;
    const hot = state.overheated;
    const color = hot ? '#ef4444' : '#5eead4';
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.95;
    const r = 13 + Math.sin(t * 5) * 1.2;
    const gap = 4;
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r - gap), y + Math.sin(a) * (r - gap));
      ctx.lineTo(x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5));
      ctx.stroke();
    }
    circle(ctx, x, y, 1.8, color);
    if (state.weapon === 'rpg') {
      ctx.strokeStyle = 'rgba(239,68,68,.8)';
      ctx.strokeRect(x - r - 5, y - r - 5, (r + 5) * 2, (r + 5) * 2);
    }
    ctx.restore();
  }

  // ---------------- 步兵 ----------------
  function drawInfantry(ctx, e, t) {
    const r = e.r;
    const run = Math.sin(e.phase + t * 0);
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(r / 15, r / 15);
    // 腿（跑动摆动）
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-3, 6); ctx.lineTo(-4 + run * 3, 15);
    ctx.moveTo(3, 6); ctx.lineTo(4 - run * 3, 15);
    ctx.stroke();
    // 身体
    ctx.fillStyle = flashOr(e, ENEMIES.infantry.color);
    ctx.strokeStyle = ENEMIES.infantry.edge;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-6, -5, 12, 14, 4);
    ctx.fill(); ctx.stroke();
    // 枪
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, 0); ctx.lineTo(13, 8);
    ctx.stroke();
    // 头 + 钢盔
    circle(ctx, 0, -9, 4.6, flashOr(e, '#d6b08a'), '#7c2d12', 1);
    ctx.fillStyle = flashOr(e, '#4d5334');
    ctx.beginPath();
    ctx.arc(0, -10, 5.2, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = ENEMIES.infantry.edge;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  // ---------------- 登陆艇 ----------------
  function drawCraft(ctx, e, t) {
    const s = D.scaleAt(e.y);
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(s, s);
    // 艇身
    ctx.fillStyle = flashOr(e, '#57534e');
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-34, -14);
    ctx.lineTo(34, -14);
    ctx.lineTo(28, 14);
    ctx.lineTo(-28, 14);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // 红色吃水线
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-28, 10); ctx.lineTo(28, 10);
    ctx.stroke();
    // 前开门（靠岸时放下成跳板）
    ctx.fillStyle = '#44403c';
    if (e.mode === 'landing' || e.mode === 'retreat') {
      ctx.beginPath();
      ctx.moveTo(34, -12);
      ctx.lineTo(50, 12);
      ctx.lineTo(34, 12);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else {
      ctx.fillRect(28, -13, 7, 25);
      ctx.strokeRect(28, -13, 7, 25);
    }
    // 艇上步兵剪影
    ctx.fillStyle = '#3f6212';
    for (let i = -2; i <= 1; i++) {
      circle(ctx, i * 11, -18, 3.4, '#3f6212', '#1a2e05', 1);
      ctx.fillRect(i * 11 - 2.6, -15, 5.2, 6);
    }
    ctx.restore();
    hpBar(ctx, e, 64 * s);
  }

  // ---------------- 坦克 ----------------
  function drawTank(ctx, e, t) {
    const r = e.r;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(r / 30, r / 30);
    // 履带
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.roundRect(-30, 8, 60, 14, 5);
    ctx.fill();
    ctx.fillStyle = '#57534e';
    for (let i = -24; i <= 24; i += 8) circle(ctx, i, 15, 3.2, '#57534e');
    // 车体
    ctx.fillStyle = flashOr(e, ENEMIES.tank.color);
    ctx.strokeStyle = ENEMIES.tank.edge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-28, -8, 56, 18, 5);
    ctx.fill(); ctx.stroke();
    // 炮塔与炮管（指向阵地，即屏幕下方）
    ctx.fillStyle = flashOr(e, '#3f3f1f');
    ctx.beginPath();
    ctx.arc(0, -6, 12, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(-3, -4, 6, 26);
    // 星徽
    ctx.fillStyle = '#a16207';
    circle(ctx, -12, 2, 3, '#a16207');
    ctx.restore();
    hpBar(ctx, e, r * 2.2);
  }

  // ---------------- 战机 ----------------
  function drawPlane(ctx, e, t) {
    const r = e.r;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(e.dir * r / 20, r / 20);
    // 主翼
    ctx.fillStyle = '#4b5563';
    ctx.beginPath();
    ctx.moveTo(-4, -2); ctx.lineTo(-26, 10); ctx.lineTo(-20, 12); ctx.lineTo(6, 2);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4, 2); ctx.lineTo(-26, -10); ctx.lineTo(-20, -12); ctx.lineTo(6, -2);
    ctx.closePath(); ctx.fill();
    // 机身
    ctx.fillStyle = flashOr(e, ENEMIES.plane.color);
    ctx.strokeStyle = ENEMIES.plane.edge;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 6.5, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // 尾翼
    ctx.fillStyle = '#374151';
    ctx.beginPath();
    ctx.moveTo(-18, 0); ctx.lineTo(-26, -9); ctx.lineTo(-21, -9); ctx.lineTo(-14, 0);
    ctx.closePath(); ctx.fill();
    // 座舱
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.ellipse(6, -1.5, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // 螺旋桨
    ctx.strokeStyle = 'rgba(226,232,240,.65)';
    ctx.lineWidth = 2;
    const pa = t * 30;
    ctx.beginPath();
    ctx.moveTo(22 + Math.cos(pa) * 9, Math.sin(pa) * 9);
    ctx.lineTo(22 - Math.cos(pa) * 9, -Math.sin(pa) * 9);
    ctx.stroke();
    ctx.restore();
    hpBar(ctx, e, r * 2.4);
  }

  function drawEnemy(ctx, e, t) {
    if (e.type === 'infantry') drawInfantry(ctx, e, t);
    else if (e.type === 'craft') drawCraft(ctx, e, t);
    else if (e.type === 'tank') drawTank(ctx, e, t);
    else drawPlane(ctx, e, t);
  }

  // ---------------- 弹丸与敌弹 ----------------
  function drawProjectile(ctx, p) {
    const ang = Math.atan2(p.vy, p.vx);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);
    if (p.kind === 'mg') {
      // 曳光弹
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-10, 0); ctx.lineTo(3, 0);
      ctx.stroke();
      circle(ctx, 3, 0, 2.2, '#fff7ed');
    } else {
      // 火箭弹
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.moveTo(10, 0); ctx.lineTo(4, -4); ctx.lineTo(-8, -4);
      ctx.lineTo(-8, 4); ctx.lineTo(4, 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(10, 0); ctx.lineTo(4, -4); ctx.lineTo(4, 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(-8, -3.4); ctx.lineTo(-18 - Math.random() * 5, 0); ctx.lineTo(-8, 3.4);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawEnemyShot(ctx, s) {
    if (s.kind === 'bullet') {
      circle(ctx, s.x, s.y, s.r, '#f97316', '#7c2d12', 1);
    } else if (s.kind === 'shell') {
      circle(ctx, s.x, s.y, s.r, '#1f2937', '#f97316', 1.6);
      circle(ctx, s.x - 2, s.y - 2, 2.2, '#6b7280');
    } else {
      circle(ctx, s.x, s.y, s.r, '#374151', '#ef4444', 1.8);
      ctx.fillStyle = 'rgba(239,68,68,.35)';
      ctx.beginPath();
      ctx.arc(s.x, s.y - 4, s.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBlast(ctx, b) {
    const k = 1 - b.ttl / b.ttlMax;
    const r = b.r * (0.35 + k * 0.75);
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.9;
    const grad = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, r);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.5, '#fb923c');
    grad.addColorStop(1, 'rgba(127,29,29,0)');
    ctx.fillStyle = grad;
    circle(ctx, b.x, b.y, r, grad);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawParticle(ctx, p) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.t / p.max);
    if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (1 - p.t / p.max) + 4, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'text') {
      ctx.fillStyle = p.color;
      ctx.font = `bold ${p.size || 16}px "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(p.text, p.x, p.y);
    } else {
      circle(ctx, p.x, p.y, p.r, p.color);
    }
    ctx.restore();
  }

  root.QTArt = {
    drawBunker, drawReticle, drawEnemy, drawProjectile,
    drawEnemyShot, drawBlast, drawParticle
  };
})(typeof window !== 'undefined' ? window : globalThis);
