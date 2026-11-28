(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.NTData;

  const fail = (reason) => ({ ok: false, reason });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // Simple seeded random for deterministic maps
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function generateMap(level) {
    const rng = mulberry32(level.id * 7919);
    const W = D.FIELD_W;
    const H = D.FIELD_H;
    const grid = []; // 0=empty, 1=obstacle
    for (let y = 0; y < H; y++) {
      grid[y] = [];
      for (let x = 0; x < W; x++) grid[y][x] = 0;
    }

    // Place obstacles (avoid edges and center spawn area)
    const obsTypes = Object.keys(D.OBSTACLES);
    const placed = [];
    let attempts = 0;
    while (placed.length < level.obstacleCount && attempts < 200) {
      attempts++;
      const ot = obsTypes[Math.floor(rng() * obsTypes.length)];
      const def = D.OBSTACLES[ot];
      const ox = 1 + Math.floor(rng() * (W - def.w - 2));
      const oy = 1 + Math.floor(rng() * (H - def.h - 2));
      // Don't block spawn area (top-left 3x3)
      if (ox < 3 && oy < 3) continue;
      // Check overlap
      let overlap = false;
      for (let dy = 0; dy < def.h && !overlap; dy++)
        for (let dx = 0; dx < def.w && !overlap; dx++)
          if (grid[oy + dy]?.[ox + dx] === 1) overlap = true;
      if (overlap) continue;
      for (let dy = 0; dy < def.h; dy++)
        for (let dx = 0; dx < def.w; dx++)
          grid[oy + dy][ox + dx] = 1;
      placed.push({ type: ot, x: ox, y: oy, w: def.w, h: def.h });
    }

    // Place crops behind obstacles (adjacent to obstacle cells)
    const crops = [];
    const cropTypes = level.crops;
    const cropPositions = new Set();
    for (const obs of placed) {
      // Try each side of the obstacle
      const sides = [
        { x: obs.x - 1, y: obs.y + Math.floor(obs.h / 2) },
        { x: obs.x + obs.w, y: obs.y + Math.floor(obs.h / 2) },
        { x: obs.x + Math.floor(obs.w / 2), y: obs.y - 1 },
        { x: obs.x + Math.floor(obs.w / 2), y: obs.y + obs.h },
      ];
      for (const pos of sides) {
        if (pos.x < 0 || pos.x >= W || pos.y < 0 || pos.y >= H) continue;
        if (grid[pos.y][pos.x] !== 0) continue;
        const key = `${pos.x},${pos.y}`;
        if (cropPositions.has(key)) continue;
        if (rng() > 0.6) continue; // Not every side gets a crop
        cropPositions.add(key);
        const type = cropTypes[Math.floor(rng() * cropTypes.length)];
        crops.push({ type, x: pos.x + 0.5, y: pos.y + 0.5, revealed: false, dead: false, id: crops.length + 1 });
      }
    }

    // Ensure minimum crops
    while (crops.length < level.crops.length * 2) {
      const cx = 2 + Math.floor(rng() * (W - 4));
      const cy = 2 + Math.floor(rng() * (H - 4));
      const key = `${cx},${cy}`;
      if (cropPositions.has(key) || grid[cy][cx] !== 0) continue;
      cropPositions.add(key);
      const type = cropTypes[Math.floor(rng() * cropTypes.length)];
      crops.push({ type, x: cx + 0.5, y: cy + 0.5, revealed: false, dead: false, id: crops.length + 1 });
    }

    // For boss level, ensure king is placed
    if (cropTypes.includes('king')) {
      const hasKing = crops.some(c => c.type === 'king');
      if (!hasKing) {
        // Place king at far corner
        crops.push({ type: 'king', x: W - 1.5, y: H - 1.5, revealed: false, dead: false, id: crops.length + 1 });
      }
    }

    return { grid, obstacles: placed, crops };
  }

  function createEngine(level, opts = {}) {
    const emit = opts.onEvent || (() => {});
    const map = generateMap(level);

    // Pick random animal for this level
    const animalIds = level.animals || D.ANIMALS.map(a => a.id);
    const animalId = animalIds[Math.floor(Math.random() * animalIds.length)];
    const animalDef = D.ANIMALS.find(a => a.id === animalId) || D.ANIMALS[0];

    // Build skill set (all skills up to current level)
    const skills = {};
    for (let i = 0; i < level.id && i < D.LEVEL_SKILLS.length; i++) {
      const sk = D.LEVEL_SKILLS[i];
      skills[sk] = { ...D.SKILLS[sk], cooldownLeft: 0 };
    }

    const s = {
      status: 'playing', level: level.id,
      player: {
        x: 1.5, y: 1.5, hp: level.playerHp, maxHp: level.playerHp,
        animal: animalDef, shieldHeld: false, dashUntil: 0, stunUntil: 0,
        facing: { x: 1, y: 0 },
      },
      grid: map.grid, obstacles: map.obstacles,
      crops: map.crops,
      skills, score: 0, time: 0,
      projectiles: [], particles: [],
    };

    const isOver = () => s.status === 'won' || s.status === 'lost';

    function isBlocked(x, y) {
      const gx = Math.floor(x);
      const gy = Math.floor(y);
      if (gx < 0 || gx >= D.FIELD_W || gy < 0 || gy >= D.FIELD_H) return true;
      return s.grid[gy]?.[gx] === 1;
    }

    function movePlayer(dx, dy) {
      if (isOver()) return;
      const p = s.player;
      if (p.stunUntil > s.time) return;
      const speed = animalDef.speed * (p.dashUntil > s.time ? 3 : 1);
      const dt = 1 / 60;
      let nx = p.x + dx * speed * dt;
      let ny = p.y + dy * speed * dt;
      // Collision with obstacles (simple AABB)
      const r = 0.3;
      if (!isBlocked(nx - r, p.y - r) && !isBlocked(nx + r, p.y - r) &&
          !isBlocked(nx - r, p.y + r) && !isBlocked(nx + r, p.y + r)) {
        p.x = Math.max(0.3, Math.min(D.FIELD_W - 0.3, nx));
      }
      if (!isBlocked(p.x - r, ny - r) && !isBlocked(p.x + r, ny - r) &&
          !isBlocked(p.x - r, ny + r) && !isBlocked(p.x + r, ny + r)) {
        p.y = Math.max(0.3, Math.min(D.FIELD_H - 0.3, ny));
      }
      if (dx !== 0 || dy !== 0) p.facing = { x: dx, y: dy };
    }

    function useSkill(name) {
      if (isOver()) return fail('over');
      const sk = s.skills[name];
      if (!sk) return fail('no_skill');
      if (sk.cooldownLeft > 0) return fail('cooldown');
      sk.cooldownLeft = sk.cooldown;
      const p = s.player;

      if (name === 'shield') {
        // Shield is handled via setShield(held) instead
        return { ok: true };
      } else if (name === 'dash') {
        p.dashUntil = s.time + sk.duration;
        emit('skill', { name, desc: sk.name });
      } else if (name === 'heal') {
        p.hp = Math.min(p.maxHp, p.hp + sk.amount);
        emit('skill', { name, desc: sk.name });
      } else if (name === 'stomp' || name === 'spin') {
        const r = sk.radius;
        for (const c of s.crops) {
          if (!c.dead && dist(p, c) <= r) {
            damageCrop(c, sk.damage);
          }
        }
        emit('skill', { name, desc: sk.name });
      } else if (name === 'roar') {
        for (const c of s.crops) {
          if (!c.dead && dist(p, c) <= sk.radius) {
            c.stunnedUntil = s.time + sk.stunTime;
          }
        }
        emit('skill', { name, desc: sk.name });
      } else if (name === 'throw' || name === 'ultimate') {
        // Projectile toward nearest revealed crop or facing direction
        let target = null;
        let bestD = sk.range;
        for (const c of s.crops) {
          if (!c.dead && c.revealed) {
            const d = dist(p, c);
            if (d <= bestD) { target = c; bestD = d; }
          }
        }
        const angle = target
          ? Math.atan2(target.y - p.y, target.x - p.x)
          : Math.atan2(p.facing.y, p.facing.x);
        s.projectiles.push({
          x: p.x, y: p.y,
          vx: Math.cos(angle) * 8, vy: Math.sin(angle) * 8,
          damage: sk.damage, radius: sk.radius || 0,
          life: sk.range / 8, maxLife: sk.range / 8,
        });
        emit('skill', { name, desc: sk.name });
      }
      return { ok: true };
    }

    function damageCrop(c, amount) {
      const def = D.CROPS[c.type];
      c.hp -= amount;
      if (c.hp <= 0) {
        c.dead = true;
        s.score += def.score;
        emit('kill', { crop: c, score: def.score });
      } else {
        emit('hitCrop', { crop: c });
      }
    }

    function tick(dt) {
      if (isOver()) return;
      s.time += dt;
      const p = s.player;

      // Update cooldowns
      for (const sk of Object.values(s.skills)) {
        sk.cooldownLeft = Math.max(0, sk.cooldownLeft - dt);
      }

      // Reveal and interact with crops
      for (const c of s.crops) {
        if (c.dead) continue;
        const d = dist(p, c);
        const def = D.CROPS[c.type];

        // Reveal when close enough
        if (!c.revealed && d <= 2.5) {
          c.revealed = true;
          c.hp = def.hp;
          emit('reveal', { crop: c });
        }

        if (!c.revealed) continue;

        // Touch interaction: player touches crop
        const touchDist = 0.6;
        if (d <= touchDist) {
          if (def.boss) {
            // Boss: touching damages player but doesn't kill instantly
            // Must use ranged skill to defeat
            if (p.shieldHeld) {
              emit('shieldBlock', { crop: c });
            } else {
              c.attackTimer = (c.attackTimer || 0) + dt;
              if (c.attackTimer >= 0.8) {
                c.attackTimer = 0;
                p.hp -= def.damage;
                emit('damage', { damage: def.damage, from: c });
              }
            }
          } else {
            // Normal crops: touch = destroy crop, but player takes damage unless shielded
            if (p.shieldHeld) {
              // Shield active: safely destroy the crop
              damageCrop(c, 999);
            } else {
              // No shield: destroy crop BUT player dies too
              damageCrop(c, 999);
              p.hp = 0;
              emit('damage', { damage: 999, from: c });
            }
          }
        } else if (d <= def.attackRange) {
          // In attack range but not touching: crop attacks periodically
          if (c.stunnedUntil && c.stunnedUntil > s.time) continue;
          c.attackTimer = (c.attackTimer || 0) + dt;
          if (c.attackTimer >= 1.0) {
            c.attackTimer = 0;
            if (p.shieldHeld) {
              emit('shieldBlock', { crop: c });
            } else {
              p.hp -= def.damage;
              emit('damage', { damage: def.damage, from: c });
            }
          }
        }
      }

      // Projectiles
      for (const proj of s.projectiles) {
        proj.x += proj.vx * dt;
        proj.y += proj.vy * dt;
        proj.life -= dt;
        // Hit crops
        for (const c of s.crops) {
          if (!c.dead && dist(proj, c) <= 0.5 + (proj.radius || 0)) {
            damageCrop(c, proj.damage);
            if (proj.radius <= 0) proj.life = 0; // single target
          }
        }
      }
      s.projectiles = s.projectiles.filter(p => p.life > 0);

      // Check win/lose
      if (p.hp <= 0) {
        s.status = 'lost';
        emit('lose', {});
      } else if (s.crops.every(c => c.dead)) {
        s.status = 'won';
        emit('win', { score: s.score });
      }
    }

    function setShield(held) {
      s.player.shieldHeld = !!held;
    }

    function isShieldActive() {
      return s.player.shieldHeld;
    }

    return { state: s, tick, movePlayer, useSkill, setShield, isShieldActive, FIELD_W: D.FIELD_W, FIELD_H: D.FIELD_H };
  }

  const api = { createEngine, generateMap };
  if (isNode) module.exports = api;
  else root.NTEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
