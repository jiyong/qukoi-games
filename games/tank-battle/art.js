/* 坦克大作战：扁平几何美术（全部 Canvas 路径绘制，无图片资源） */
(function (root) {
  'use strict';

  const D = root.TBData;
  const DIR_ANGLE = { up: -Math.PI / 2, right: 0, down: Math.PI / 2, left: Math.PI };

  function rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  // ---------------- 地形 ----------------
  function drawFloor(ctx, x, y, s, alt) {
    ctx.fillStyle = alt ? '#20282f' : '#242d35';
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = 'rgba(148,163,184,.07)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
  }

  // 红砖双层：hp2 完整错缝砖墙，hp1 破损缺角
  function drawBrick(ctx, x, y, s, hp) {
    ctx.fillStyle = hp >= 2 ? '#9a3412' : '#7c2d12';
    ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
    ctx.strokeStyle = 'rgba(0,0,0,.32)';
    ctx.lineWidth = 1.5;
    const rows = 4, rh = (s - 2) / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? s / 8 : 0;
      ctx.beginPath();
      ctx.moveTo(x + 1, y + 1 + r * rh);
      ctx.lineTo(x + s - 1, y + 1 + r * rh);
      ctx.stroke();
      for (let c = -1; c < 3; c++) {
        const bx = x + 1 + off + c * s / 4;
        ctx.beginPath();
        ctx.moveTo(bx, y + 1 + r * rh);
        ctx.lineTo(bx, y + 1 + (r + 1) * rh);
        ctx.stroke();
      }
    }
    if (hp < 2) {
      ctx.fillStyle = '#242d35';
      ctx.beginPath();
      ctx.moveTo(x + s * 0.62, y + 1);
      ctx.lineTo(x + s - 1, y + 1);
      ctx.lineTo(x + s - 1, y + s * 0.42);
      ctx.lineTo(x + s * 0.8, y + s * 0.3);
      ctx.lineTo(x + s * 0.7, y + s * 0.52);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.45)';
      ctx.beginPath();
      ctx.moveTo(x + s * 0.25, y + s * 0.55);
      ctx.lineTo(x + s * 0.45, y + s * 0.72);
      ctx.lineTo(x + s * 0.38, y + s * 0.9);
      ctx.stroke();
    }
  }

  // 钢板：银灰装甲板 + 四角铆钉
  function drawSteel(ctx, x, y, s) {
    ctx.fillStyle = '#94a3b8';
    rr(ctx, x + 2, y + 2, s - 4, s - 4, 5); ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    rr(ctx, x + 5, y + 5, s - 10, s * 0.3, 3); ctx.fill();
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x + 5, y + s * 0.62, s - 10, 3);
    ctx.fillStyle = '#475569';
    const r = 2.4;
    [[0.18, 0.18], [0.82, 0.18], [0.18, 0.82], [0.82, 0.82]].forEach(([px, py]) => {
      ctx.beginPath(); ctx.arc(x + s * px, y + s * py, r, 0, Math.PI * 2); ctx.fill();
    });
  }

  // 草丛（覆盖层半透明绘制，让坦克隐身于其中）
  function drawGrass(ctx, x, y, s, t) {
    ctx.fillStyle = 'rgba(22,101,52,.9)';
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const sway = Math.sin(t * 2 + x * 0.1) * 2;
    for (let i = 0; i < 5; i++) {
      const gx = x + 8 + i * 8;
      ctx.beginPath();
      ctx.moveTo(gx, y + s - 5);
      ctx.quadraticCurveTo(gx + sway, y + s * 0.5, gx + sway * 1.4, y + 6);
      ctx.stroke();
    }
  }

  function drawWater(ctx, x, y, s, t) {
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = 'rgba(125,211,252,.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = y + 12 + i * 13;
      const ph = Math.sin(t * 2.4 + i + x * 0.05) * 3;
      ctx.beginPath();
      ctx.moveTo(x + 6, wy + ph);
      ctx.quadraticCurveTo(x + s / 2, wy - 5 + ph, x + s - 6, wy + ph);
      ctx.stroke();
    }
  }

  function drawIce(ctx, x, y, s) {
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = 'rgba(255,255,255,.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + s - 10); ctx.lineTo(x + s - 12, y + 8);
    ctx.moveTo(x + 18, y + s - 6); ctx.lineTo(x + s - 6, y + 16);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.arc(x + s * 0.3, y + s * 0.28, 3, 0, Math.PI * 2); ctx.fill();
  }

  // 红色油桶 + 危险品标
  function drawBarrel(ctx, x, y, s, t) {
    const cx = x + s / 2;
    ctx.fillStyle = '#b91c1c';
    rr(ctx, x + 8, y + 6, s - 16, s - 12, 6); ctx.fill();
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + s * 0.32); ctx.lineTo(x + s - 8, y + s * 0.32);
    ctx.moveTo(x + 8, y + s * 0.68); ctx.lineTo(x + s - 8, y + s * 0.68);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.font = `bold ${Math.round(s * 0.34)}px system-ui`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('☣', cx, y + s / 2 + 1);
    // 轻微警示闪烁
    if (Math.sin(t * 6) > 0.92) {
      ctx.fillStyle = 'rgba(253,224,71,.25)';
      ctx.fillRect(x + 8, y + 6, s - 16, s - 12);
    }
  }

  // 鹰徽基地
  function drawBase(ctx, x, y, s) {
    const cx = x + s / 2, cy = y + s / 2;
    ctx.fillStyle = '#334155';
    rr(ctx, x + 4, y + 4, s - 8, s - 8, 6); ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    rr(ctx, x + 8, y + 8, s - 16, s - 16, 4); ctx.fill();
    // 金鹰简化为五角星 + 双翼
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * Math.PI * 2 / 5;
      const a2 = a + Math.PI / 5;
      ctx.lineTo(cx + Math.cos(a) * s * 0.26, cy + Math.sin(a) * s * 0.26);
      ctx.lineTo(cx + Math.cos(a2) * s * 0.11, cy + Math.sin(a2) * s * 0.11);
    }
    ctx.closePath(); ctx.fill();
  }

  function drawShieldRing(ctx, x, y, s, t) {
    ctx.save();
    ctx.strokeStyle = `rgba(96,165,250,${0.55 + Math.sin(t * 6) * 0.25})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.62, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // ---------------- 坦克 ----------------
  function tankBody(ctx, s, body, dark, accent) {
    const h = s / 2;
    // 履带
    ctx.fillStyle = '#1f2937';
    rr(ctx, -h, -h + 1, s * 0.2, s - 2, 5); ctx.fill();
    rr(ctx, h - s * 0.2, -h + 1, s * 0.2, s - 2, 5); ctx.fill();
    ctx.fillStyle = '#4b5563';
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(-h + 2, i * s * 0.16 - 2, s * 0.16, 4);
      ctx.fillRect(h - s * 0.18, i * s * 0.16 - 2, s * 0.16, 4);
    }
    // 车体
    ctx.fillStyle = body;
    rr(ctx, -h * 0.72, -h * 0.78, h * 1.44, h * 1.56, 6); ctx.fill();
    ctx.fillStyle = dark;
    rr(ctx, -h * 0.72, h * 0.4, h * 1.44, h * 0.38, 4); ctx.fill();
    // 炮塔
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.27, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.13, 0, Math.PI * 2); ctx.fill();
  }

  function drawTank(ctx, t, time) {
    const s = t.hw * 2;
    ctx.save();
    ctx.translate(t.x, t.y);
    // 出生保护闪烁
    if (t.bornT > 0 && Math.floor(time * 10) % 2 === 0) ctx.globalAlpha = 0.45;
    ctx.rotate(DIR_ANGLE[t.dir] || 0);

    const palette = t.side === 'player'
      ? { body: '#15803d', dark: '#14532d', accent: '#4ade80' }
      : t.boss === 'twin'
        ? { body: '#9f1239', dark: '#4c0519', accent: '#fb7185' }
        : enemyPalette(t.type);

    tankBody(ctx, s, palette.body, palette.dark, palette.accent);
    // 炮管（朝向旋转轴前方）
    ctx.fillStyle = '#111827';
    rr(ctx, -3, -s * 0.46, 6, s * 0.5, 2); ctx.fill();
    if (t.boss === 'twin') {
      ctx.fillStyle = '#111827';
      rr(ctx, -s * 0.22, -s * 0.42, 5, s * 0.44, 2); ctx.fill();
      rr(ctx, s * 0.17, -s * 0.42, 5, s * 0.44, 2); ctx.fill();
    }
    // 受击白闪
    if (t.hitFlash > 0) {
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = '#ffffff';
      rr(ctx, -s / 2, -s / 2, s, s, 6); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // 玩家标识小星 / 敌方血条
    if (t.side === 'player') {
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 11px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('★', t.x, t.y - t.hw - 3);
    } else if (t.hp < t.maxHp || t.boss) {
      const w = t.boss ? s : s * 0.8;
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(t.x - w / 2, t.y - t.hw - 8, w, 4);
      ctx.fillStyle = t.boss ? '#f43f5e' : '#ef4444';
      ctx.fillRect(t.x - w / 2, t.y - t.hw - 8, w * Math.max(0, t.hp / t.maxHp), 4);
    }
  }

  function enemyPalette(type) {
    const map = {
      scout: { body: '#4d7c0f', dark: '#365314', accent: '#a3e635' },
      normal: { body: '#a16207', dark: '#713f12', accent: '#eab308' },
      heavy: { body: '#4b5563', dark: '#1f2937', accent: '#9ca3af' },
      mortar: { body: '#6d28d9', dark: '#4c1d95', accent: '#c4b5fd' },
      bomber: { body: '#b91c1c', dark: '#7f1d1d', accent: '#fca5a5' },
      elite: { body: '#0e7490', dark: '#155e75', accent: '#67e8f9' }
    };
    return map[type] || map.normal;
  }

  // 末日堡垒：固定 2×2 四向炮台
  function drawFortress(ctx, t, time) {
    const s = t.hw * 2;
    ctx.save();
    ctx.translate(t.x, t.y);
    if (t.bornT > 0 && Math.floor(time * 10) % 2 === 0) ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#374151';
    rr(ctx, -t.hw, -t.hw, s, s, 10); ctx.fill();
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 3;
    rr(ctx, -t.hw, -t.hw, s, s, 10); ctx.stroke();
    // 四向炮口
    ctx.fillStyle = '#1f2937';
    const bl = s * 0.34;
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([gx, gy]) => {
      ctx.save();
      ctx.translate(gx * t.hw * 0.55, gy * t.hw * 0.55);
      ctx.rotate(gy !== 0 ? (gy > 0 ? Math.PI / 2 : -Math.PI / 2) : (gx > 0 ? 0 : Math.PI));
      rr(ctx, -5, -bl, 10, bl, 3); ctx.fill();
      ctx.restore();
    });
    // 中央核心随激光阶段变色
    const charging = t.laserPhase === 'warn';
    const firing = t.laserPhase === 'fire';
    ctx.fillStyle = firing ? '#fef08a' : charging ? '#fb7185' : '#ef4444';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fecaca'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.16 + (charging ? Math.sin(time * 12) * 3 + 4 : 0), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // Boss 血条
    const w = s;
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    ctx.fillRect(t.x - w / 2, t.y - t.hw - 10, w, 5);
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(t.x - w / 2, t.y - t.hw - 10, w * Math.max(0, t.hp / t.maxHp), 5);
  }

  // ---------------- 子弹 / 爆炸 / 道具 ----------------
  function drawBullet(ctx, b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(b.vy, b.vx));
    if (b.laser) {
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(-10, -3, 20, 6);
      ctx.fillStyle = 'rgba(207,250,254,.85)';
      ctx.fillRect(-8, -1.5, 16, 3);
    } else {
      // 旋转后 +x 即飞行方向：渐隐拖尾 + 定向弹头
      const main = b.side === 'player' ? '#fde047' : '#fdba74';
      const glow = b.side === 'player' ? '253,224,71' : '253,186,116';
      for (let i = 3; i >= 1; i--) {
        ctx.fillStyle = `rgba(${glow},${0.28 - i * 0.07})`;
        ctx.beginPath(); ctx.arc(-i * 5.2, 0, 3.4 - i * 0.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = main;
      ctx.beginPath(); ctx.ellipse(1, 0, 5.2, 3.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff7ed';
      ctx.beginPath(); ctx.arc(2.4, -1, 1.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawBlast(ctx, b) {
    const k = 1 - b.ttl / b.ttlMax;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = '#fdba74';
    ctx.lineWidth = 4 * (1 - k) + 1;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (0.3 + k * 0.85), 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(253,224,71,.35)';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.5 * (1 - k * 0.5), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  const PICK_STYLE = {
    power: { bg: '#dc2626', icon: 'P', label: '火力' },
    shield: { bg: '#2563eb', icon: '🛡', label: '护盾' },
    emp: { bg: '#7c3aed', icon: '⚡', label: 'EMP' },
    nuke: { bg: '#ea580c', icon: '☢', label: '核爆' }
  };

  function drawPickup(ctx, pk, time) {
    const st = PICK_STYLE[pk.kind];
    const blink = pk.ttl < 4 && Math.floor(time * 6) % 2 === 0;
    if (blink) return;
    const s = 30;
    ctx.save();
    ctx.translate(pk.x, pk.y);
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    ctx.beginPath(); ctx.arc(0, 3, s * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = st.bg;
    rr(ctx, -s / 2, -s / 2, s, s, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2;
    rr(ctx, -s / 2, -s / 2, s, s, 7); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${pk.kind === 'power' ? 17 : 15}px system-ui`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(st.icon, 0, 1);
    ctx.restore();
  }

  // 激光预警虚线 / 激活光束
  function drawWarnLine(ctx, e, dir, active) {
    const v = D.DIRS[dir];
    ctx.save();
    if (active) {
      ctx.strokeStyle = 'rgba(248,113,113,.85)';
      ctx.lineWidth = 6;
    } else {
      ctx.strokeStyle = 'rgba(248,113,113,.55)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
    }
    ctx.beginPath();
    ctx.moveTo(e.x + v.x * e.hw, e.y + v.y * e.hw);
    ctx.lineTo(e.x + v.x * 624, e.y + v.y * 624);
    ctx.stroke();
    ctx.restore();
  }

  root.TBArt = {
    rr, DIR_ANGLE, PICK_STYLE,
    drawFloor, drawBrick, drawSteel, drawGrass, drawWater, drawIce,
    drawBarrel, drawBase, drawShieldRing,
    drawTank, drawFortress, drawBullet, drawBlast, drawPickup, drawWarnLine
  };
})(typeof window !== 'undefined' ? window : globalThis);
