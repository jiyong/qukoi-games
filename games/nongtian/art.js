(function (root) {
  'use strict';

  const INK = '#3e2723';
  const TAU = Math.PI * 2;

  function blob(ctx, x, y, rx, ry, fill, stroke, lw) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.lineWidth = lw || 2; ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  function shadow(ctx, x, y, rx) {
    blob(ctx, x, y, rx, rx * 0.3, 'rgba(0,0,0,.18)', null);
  }

  // Draw animal player
  function drawAnimal(ctx, animal, t, facing, shieldActive) {
    ctx.save();
    const f = facing.x < 0 ? -1 : 1;
    ctx.scale(f, 1);
    const bounce = Math.sin(t * 8) * 2;

    // Body
    blob(ctx, 0, 4 + bounce, 14, 12, animal.color, INK, 2);
    // Head
    blob(ctx, 8, -6 + bounce, 10, 9, animal.color, INK, 2);
    // Eyes
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(11, -8 + bounce, 3, 0, TAU); ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(12, -8 + bounce, 1.5, 0, TAU); ctx.fill();
    // Ears (generic)
    blob(ctx, 4, -14 + bounce, 3, 6, animal.color, INK, 1.5);
    blob(ctx, 10, -14 + bounce, 3, 6, animal.color, INK, 1.5);
    // Legs
    const legOff = Math.sin(t * 10) * 3;
    for (const [lx, lo] of [[-6, legOff], [-2, -legOff], [4, legOff], [8, -legOff]]) {
      ctx.fillStyle = animal.color;
      ctx.fillRect(lx, 14 + bounce + lo, 4, 6);
      ctx.strokeStyle = INK; ctx.lineWidth = 1;
      ctx.strokeRect(lx, 14 + bounce + lo, 4, 6);
    }
    // Tail
    ctx.strokeStyle = animal.color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-12, 2 + bounce); ctx.quadraticCurveTo(-18, -4 + bounce + Math.sin(t * 6) * 3, -16, -8 + bounce); ctx.stroke();

    // Shield bubble
    if (shieldActive) {
      ctx.strokeStyle = `rgba(100,200,255,${0.5 + Math.sin(t * 10) * 0.2})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 2, 24, 0, TAU); ctx.stroke();
      ctx.fillStyle = `rgba(100,200,255,${0.08 + Math.sin(t * 8) * 0.04})`;
      ctx.beginPath(); ctx.arc(0, 2, 24, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // Draw crops
  const CROP_ART = {
    carrot(ctx, t, def) {
      // Green top
      for (let i = -1; i <= 1; i++) {
        ctx.strokeStyle = def.leafColor; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(i * 4, -8); ctx.lineTo(i * 6, -18 + Math.sin(t * 3 + i) * 2); ctx.stroke();
      }
      // Orange body
      ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(0, 14); ctx.lineTo(6, -6); ctx.closePath();
      ctx.fillStyle = def.color; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
    },
    cabbage(ctx, t, def) {
      for (let i = 3; i >= 0; i--) {
        blob(ctx, 0, 0, 10 + i * 3, 8 + i * 2, i % 2 ? def.color : '#c8e6c9', INK, 1);
      }
    },
    tomato(ctx, t, def) {
      blob(ctx, 0, 2, 10, 9, def.color, INK, 2);
      // Stem
      ctx.fillStyle = def.leafColor;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU;
        ctx.beginPath(); ctx.moveTo(0, -6);
        ctx.lineTo(Math.cos(a) * 6, -8 + Math.sin(a) * 3); ctx.lineTo(0, -5); ctx.fill();
      }
    },
    corn(ctx, t, def) {
      blob(ctx, 0, 2, 7, 14, def.color, INK, 2);
      // Kernels
      for (let row = 0; row < 4; row++) {
        for (let col = -1; col <= 1; col++) {
          blob(ctx, col * 3, -6 + row * 5, 1.5, 1.5, '#fff8e1', null);
        }
      }
      // Husk
      ctx.strokeStyle = def.leafColor; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-5, -10); ctx.quadraticCurveTo(-10, 0, -6, 10); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(5, -10); ctx.quadraticCurveTo(10, 0, 6, 10); ctx.stroke();
    },
    pumpkin(ctx, t, def) {
      blob(ctx, 0, 4, 14, 11, def.color, INK, 2);
      // Ridges
      ctx.strokeStyle = '#e65100'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-7, -2); ctx.quadraticCurveTo(-7, 10, 0, 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7, -2); ctx.quadraticCurveTo(7, 10, 0, 14); ctx.stroke();
      // Stem
      ctx.fillStyle = def.leafColor;
      ctx.fillRect(-2, -10, 4, 6);
    },
    eggplant(ctx, t, def) {
      blob(ctx, 0, 4, 7, 13, def.color, INK, 2);
      // Cap
      ctx.fillStyle = def.leafColor;
      ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(0, -12); ctx.lineTo(6, -6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
    },
    pepper(ctx, t, def) {
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.quadraticCurveTo(8, 0, 4, 14);
      ctx.quadraticCurveTo(0, 16, -4, 14); ctx.quadraticCurveTo(-8, 0, 0, -10);
      ctx.fillStyle = def.color; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = def.leafColor; ctx.fillRect(-2, -14, 4, 5);
    },
    king(ctx, t, def) {
      // Giant vegetable crown
      const pulse = 1 + Math.sin(t * 3) * 0.05;
      blob(ctx, 0, 6, 22 * pulse, 18 * pulse, def.color, INK, 3);
      // Crown
      ctx.fillStyle = def.leafColor;
      ctx.beginPath();
      ctx.moveTo(-14, -10); ctx.lineTo(-10, -22); ctx.lineTo(-4, -14);
      ctx.lineTo(0, -26); ctx.lineTo(4, -14); ctx.lineTo(10, -22); ctx.lineTo(14, -10);
      ctx.closePath(); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      // Face
      ctx.fillStyle = '#ffeb3b';
      ctx.beginPath(); ctx.arc(-6, 2, 3, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(6, 2, 3, 0, TAU); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 8, 6, 0, Math.PI); ctx.stroke();
      // Aura
      ctx.strokeStyle = `rgba(255,215,0,${0.3 + Math.sin(t * 5) * 0.15})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 4, 30 * pulse, 0, TAU); ctx.stroke();
    },
  };

  function drawCrop(ctx, type, t, def, revealed, stunned) {
    if (!revealed) {
      // Hidden: just show a subtle mound
      blob(ctx, 0, 4, 8, 4, 'rgba(100,80,40,.25)', null);
      return;
    }
    ctx.save();
    if (stunned) {
      ctx.globalAlpha = 0.5 + Math.sin(t * 15) * 0.2;
    }
    if (CROP_ART[type]) CROP_ART[type](ctx, t, def);
    ctx.restore();
  }

  root.NTArt = { INK, TAU, blob, shadow, drawAnimal, drawCrop, CROP_ART };
})(typeof window !== 'undefined' ? window : globalThis);
