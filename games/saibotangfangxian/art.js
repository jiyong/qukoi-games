(function (root) {
  'use strict';

  const INK = '#1a2a3a';
  const TAU = Math.PI * 2;
  const AUTOBOT_RED = '#e63946';
  const AUTOBOT_BLUE = '#457b9d';
  const DECEPTICON_PURPLE = '#6a0dad';
  const METAL = '#8d99ae';
  const METAL_LIGHT = '#adb5bd';
  const ENERGY = '#00f5d4';
  const ENERGY_DIM = '#00b4d8';

  function blob(ctx, x, y, rx, ry, fill, stroke, lw) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) { ctx.lineWidth = lw || 2; ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  function rect(ctx, x, y, w, h, fill, stroke, lw) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    if (stroke) { ctx.lineWidth = lw || 2; ctx.strokeStyle = stroke; ctx.strokeRect(x, y, w, h); }
  }

  function shadow(ctx, x, y, rx) {
    blob(ctx, x, y, rx, rx * 0.3, 'rgba(0,0,0,.25)', null);
  }

  // Draw player in robot form
  function drawRobot(ctx, t, facing, shieldActive) {
    const f = facing;
    ctx.save();
    ctx.scale(f, 1);
    // Legs
    rect(ctx, -8, 12, 6, 14, AUTOBOT_BLUE, INK, 1.5);
    rect(ctx, 2, 12, 6, 14, AUTOBOT_BLUE, INK, 1.5);
    // Body
    rect(ctx, -10, -6, 20, 20, AUTOBOT_RED, INK, 2);
    // Chest plate
    rect(ctx, -6, -2, 12, 10, METAL, INK, 1);
    // Autobot insignia (simplified)
    ctx.fillStyle = ENERGY;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-3, 5); ctx.lineTo(0, 3); ctx.lineTo(3, 5);
    ctx.closePath(); ctx.fill();
    // Head
    rect(ctx, -6, -16, 12, 11, METAL_LIGHT, INK, 2);
    // Eyes
    ctx.fillStyle = shieldActive ? '#fff' : ENERGY;
    ctx.fillRect(-4, -13, 3, 3);
    ctx.fillRect(1, -13, 3, 3);
    // Antenna
    rect(ctx, -7, -20, 2, 5, METAL, INK, 1);
    rect(ctx, 5, -20, 2, 5, METAL, INK, 1);
    // Arms / gun
    rect(ctx, 10, -4, 14, 5, METAL, INK, 1.5);
    rect(ctx, 22, -6, 8, 4, '#333', INK, 1);
    // Shield effect
    if (shieldActive) {
      ctx.strokeStyle = `rgba(0,245,212,${0.4 + Math.sin(t * 10) * 0.2})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw player in vehicle form
  function drawVehicle(ctx, t, facing, shieldActive) {
    const f = facing;
    ctx.save();
    ctx.scale(f, 1);
    // Wheels
    for (const wx of [-12, 10]) {
      blob(ctx, wx, 10, 6, 6, '#222', INK, 1.5);
      blob(ctx, wx, 10, 3, 3, METAL, null);
    }
    // Body
    ctx.beginPath();
    ctx.moveTo(-16, 4); ctx.lineTo(-14, -8); ctx.lineTo(14, -8); ctx.lineTo(18, 0);
    ctx.lineTo(18, 6); ctx.lineTo(-16, 6); ctx.closePath();
    ctx.fillStyle = AUTOBOT_RED; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    // Windshield
    ctx.fillStyle = 'rgba(0,245,212,.4)';
    ctx.beginPath();
    ctx.moveTo(-10, -6); ctx.lineTo(-6, -12); ctx.lineTo(8, -12); ctx.lineTo(12, -6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Stripe
    ctx.fillStyle = AUTOBOT_BLUE;
    ctx.fillRect(-14, -2, 30, 3);
    // Engine glow
    blob(ctx, -14, 0, 3, 2, ENERGY, null);
    if (shieldActive) {
      ctx.strokeStyle = `rgba(0,245,212,${0.4 + Math.sin(t * 10) * 0.2})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }

  // Enemy drawing functions
  const ENEMY_ART = {
    drone(ctx, t) {
      blob(ctx, 0, 0, 10, 7, METAL, INK, 1.5);
      blob(ctx, 0, -2, 4, 3, DECEPTICON_PURPLE, null);
      // Propellers
      const spin = t * 20;
      for (const s of [-1, 1]) {
        ctx.save(); ctx.translate(s * 12, -4); ctx.rotate(spin * s);
        rect(ctx, -6, -1, 12, 2, METAL_LIGHT, INK, 1);
        ctx.restore();
      }
      // Eye
      ctx.fillStyle = '#ff3333';
      ctx.fillRect(-2, -1, 4, 2);
    },
    seeker(ctx, t) {
      // Jet-like shape
      ctx.beginPath();
      ctx.moveTo(12, 0); ctx.lineTo(-8, -8); ctx.lineTo(-6, 0); ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fillStyle = DECEPTICON_PURPLE; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      // Engine trail
      blob(ctx, -10, 0, 4 + Math.sin(t * 15) * 2, 2, '#ff6600', null);
      ctx.fillStyle = '#ff3333'; ctx.fillRect(4, -2, 3, 4);
    },
    trooper(ctx, t) {
      // Humanoid decepticon
      rect(ctx, -6, 8, 5, 12, '#444', INK, 1);
      rect(ctx, 1, 8, 5, 12, '#444', INK, 1);
      rect(ctx, -8, -6, 16, 16, DECEPTICON_PURPLE, INK, 2);
      rect(ctx, -5, -14, 10, 9, METAL, INK, 1.5);
      ctx.fillStyle = '#ff3333'; ctx.fillRect(-3, -11, 2, 2); ctx.fillRect(1, -11, 2, 2);
      // Gun arm
      rect(ctx, 8, -2, 10, 4, '#333', INK, 1);
    },
    tank(ctx, t) {
      // Treads
      rect(ctx, -14, 6, 28, 8, '#333', INK, 1.5);
      // Body
      rect(ctx, -12, -6, 24, 14, '#555', INK, 2);
      // Turret
      rect(ctx, -6, -12, 12, 8, DECEPTICON_PURPLE, INK, 2);
      // Barrel
      rect(ctx, 6, -10, 16, 4, '#444', INK, 1.5);
      // Decepticon symbol
      ctx.fillStyle = '#ff3333'; ctx.fillRect(-2, -4, 4, 4);
    },
    jet(ctx, t) {
      ctx.beginPath();
      ctx.moveTo(14, 0); ctx.lineTo(-6, -10); ctx.lineTo(-4, 0); ctx.lineTo(-6, 10);
      ctx.closePath();
      ctx.fillStyle = '#555'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      // Wings
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-2, s * 4); ctx.lineTo(-8, s * 14); ctx.lineTo(4, s * 6);
        ctx.closePath();
        ctx.fillStyle = DECEPTICON_PURPLE; ctx.fill(); ctx.stroke();
      }
      blob(ctx, -8, 0, 3 + Math.sin(t * 18) * 1.5, 2, '#ff6600', null);
    },
    insecticon(ctx, t) {
      const wob = Math.sin(t * 12) * 2;
      blob(ctx, 0, wob, 8, 6, '#4a6', INK, 1.5);
      blob(ctx, 6, wob - 2, 5, 4, '#3a5', INK, 1);
      // Legs
      ctx.strokeStyle = INK; ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        const lx = -4 + i * 4;
        const ly = wob + 4 + Math.sin(t * 15 + i) * 2;
        ctx.beginPath(); ctx.moveTo(lx, wob + 4); ctx.lineTo(lx - 2, ly + 4); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(lx, wob + 4); ctx.lineTo(lx + 2, ly + 4); ctx.stroke();
      }
      ctx.fillStyle = '#ff0'; ctx.fillRect(7, wob - 3, 2, 2);
    },
    devasator(ctx, t) {
      // Giant combined form
      rect(ctx, -16, 10, 12, 20, '#555', INK, 2);
      rect(ctx, 4, 10, 12, 20, '#555', INK, 2);
      rect(ctx, -18, -10, 36, 24, DECEPTICON_PURPLE, INK, 3);
      rect(ctx, -12, -24, 24, 16, '#666', INK, 2);
      // Face
      ctx.fillStyle = '#ff3333'; ctx.fillRect(-6, -20, 4, 4); ctx.fillRect(2, -20, 4, 4);
      // Arms
      rect(ctx, -28, -8, 12, 8, METAL, INK, 2);
      rect(ctx, 16, -8, 12, 8, METAL, INK, 2);
      // Fists
      blob(ctx, -30, -4, 6, 6, '#444', INK, 2);
      blob(ctx, 30, -4, 6, 6, '#444', INK, 2);
    },
    megatron(ctx, t, e) {
      const phase2 = e && e.phase2;
      const glow = phase2 ? '#ff3333' : DECEPTICON_PURPLE;
      // Legs
      rect(ctx, -10, 14, 8, 18, '#444', INK, 2);
      rect(ctx, 2, 14, 8, 18, '#444', INK, 2);
      // Body
      rect(ctx, -14, -10, 28, 28, phase2 ? '#8b0000' : '#555', INK, 3);
      // Chest
      rect(ctx, -8, -4, 16, 14, glow, INK, 2);
      // Head
      rect(ctx, -8, -22, 16, 13, METAL, INK, 2);
      // Helmet crest
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(-4, -22); ctx.lineTo(4, -22); ctx.closePath(); ctx.fill();
      // Eyes
      ctx.fillStyle = phase2 ? '#ff0' : '#ff3333';
      ctx.fillRect(-5, -18, 4, 3); ctx.fillRect(1, -18, 4, 3);
      // Fusion cannon
      rect(ctx, 14, -8, 18, 6, '#333', INK, 2);
      blob(ctx, 32, -5, 4, 4, glow, null);
      // Phase 2 aura
      if (phase2) {
        ctx.strokeStyle = `rgba(255,50,50,${0.3 + Math.sin(t * 8) * 0.2})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 36, 0, TAU); ctx.stroke();
      }
    },
  };

  const ENEMY_SCALE = { drone: 0.8, seeker: 0.9, trooper: 0.9, tank: 1.1, jet: 0.9, insecticon: 0.6, devasator: 1.4, megatron: 1.5 };

  root.CDArt = {
    INK, TAU, AUTOBOT_RED, AUTOBOT_BLUE, DECEPTICON_PURPLE, METAL, METAL_LIGHT, ENERGY, ENERGY_DIM,
    blob, rect, shadow, drawRobot, drawVehicle, ENEMY_ART, ENEMY_SCALE,
  };
})(typeof window !== 'undefined' ? window : globalThis);
