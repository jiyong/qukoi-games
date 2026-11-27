(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.YayaData;
  const M = isNode ? require('./map.js') : root.YayaMap;

  const MAX_HP = 10;
  const PREP_TIME = 15;
  const WAVE_BREAK = 8;
  const EARLY_BONUS = 2;
  const SELL_RATE = 0.7;
  const GROUP_GAP = 0.22;
  const SHOT_SPEED = { bullet: 9, bee: 6 };
  const SHELL_TIME = 0.6;
  const PIERCE_HALF_WIDTH = 0.4;
  const HIT_RADIUS = 0.15;
  const BEE_SEEK = 4;
  const DASH = { time: 2, mult: 2 };
  const FX_LIFE = { spike: 0.25, ring: 0.35, blast: 0.35 };

  const stat = (def, name, lvl) => (Array.isArray(def[name]) ? def[name][lvl - 1] : def[name]);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const ref = (x) => ({ kind: x.kind, id: x.id });
  const fail = (reason) => ({ ok: false, reason });

  function hpScale(level, waveIdx) {
    return (1 + (level - 1) * 0.15) * (1 + waveIdx * 0.06);
  }

  function starsFor(hp) {
    if (hp >= MAX_HP) return 3;
    if (hp >= 6) return 2;
    return hp >= 1 ? 1 : 0;
  }

  function buildQueue(wave, start, waveIdx) {
    const queue = [];
    for (const [type, count, gap, delay = 0] of wave) {
      const group = D.ENEMIES[type].group || 1;
      for (let k = 0; k < count; k++) {
        for (let g = 0; g < group; g++) {
          queue.push({ at: start + delay + k * gap + g * GROUP_GAP, type, waveIdx });
        }
      }
    }
    return queue.sort((a, b) => a.at - b.at);
  }

  function createEngine(level, opts = {}) {
    const emit = opts.onEvent || (() => {});
    const map = M.parseMap(level.map);
    let nextId = 1;
    const isVersus = level.mode === 'versus';
    const s = {
      status: isVersus ? 'playing' : 'prep',
      level: level.id, map, path: map.path, mode: level.mode || 'normal',
      gold: level.gold, hp: MAX_HP, maxHp: MAX_HP,
      wave: 0, totalWaves: level.waves.length,
      time: 0, nextWaveAt: isVersus ? Infinity : PREP_TIME, queue: [],
      towers: [], enemies: [], obstacles: [], shots: [], focus: null, stars: 0,
      // Versus mode state
      versusPenaltyTimer: 0,
      versusStrongBugCount: 0,
      versusBossPlaced: false,
      versusBossTime: 0,
      versusBugsPlaced: 0,
    };

    placeObstacles(level.obstacles || []);

    function placeObstacles(list) {
      const covered = new Set();
      for (const o of list) {
        const def = D.OBSTACLES[o.type];
        if (!def) throw new Error(`obstacle: unknown type ${o.type}`);
        if (o.gift && !D.TOWERS[o.gift]) throw new Error(`obstacle: unknown gift ${o.gift}`);
        for (let r = o.r; r < o.r + def.size; r++) {
          for (let c = o.c; c < o.c + def.size; c++) {
            if (map.grid[r]?.[c] !== 'o') throw new Error(`obstacle ${o.type} at ${o.c},${o.r} must sit on "o" cells`);
            covered.add(`${c},${r}`);
          }
        }
        s.obstacles.push({
          kind: 'obstacle', id: nextId++, type: o.type, c: o.c, r: o.r, size: def.size,
          x: o.c + def.size / 2, y: o.r + def.size / 2,
          hp: def.hp, maxHp: def.hp, gold: def.gold, gift: o.gift || null, dead: false,
        });
      }
      map.grid.forEach((row, r) => row.forEach((ch, c) => {
        if (ch === 'o' && !covered.has(`${c},${r}`)) throw new Error(`map: "o" at ${c},${r} has no obstacle`);
      }));
    }

    const isOver = () => s.status === 'won' || s.status === 'lost';
    const towerAt = (c, r) => s.towers.find((t) => t.c === c && t.r === r) || null;
    const obstacleAt = (c, r) => s.obstacles.find((o) => !o.dead
      && c >= o.c && c < o.c + o.size && r >= o.r && r < o.r + o.size) || null;
    const canBuildAt = (c, r) => map.grid[r]?.[c] === '.' && !towerAt(c, r);
    const upgradeCost = (t) => (t.lvl >= 3 ? null : D.TOWERS[t.type].upgrade[t.lvl - 1]);
    const sellValue = (t) => Math.floor(t.invested * SELL_RATE);

    function resolve(target) {
      if (!target) return null;
      const list = target.kind === 'obstacle' ? s.obstacles : s.enemies;
      return list.find((x) => x.id === target.id && !x.dead) || null;
    }

    function addTower(type, c, r) {
      const tower = {
        kind: 'tower', id: nextId++, type, c, r, x: c + 0.5, y: r + 0.5,
        lvl: 1, invested: D.TOWERS[type].cost, cooldown: 0, angle: -Math.PI / 2,
      };
      s.towers.push(tower);
      return tower;
    }

    function build(type, c, r) {
      const def = D.TOWERS[type];
      if (!def) return fail('unknown');
      if (isOver()) return fail('over');
      if (!canBuildAt(c, r)) return fail('blocked');
      if (s.gold < def.cost) return fail('gold');
      s.gold -= def.cost;
      const tower = addTower(type, c, r);
      emit('build', { tower });
      return { ok: true, tower };
    }

    function upgrade(id) {
      const t = s.towers.find((x) => x.id === id);
      if (!t) return fail('missing');
      if (isOver()) return fail('over');
      const cost = upgradeCost(t);
      if (cost === null) return fail('max');
      if (s.gold < cost) return fail('gold');
      s.gold -= cost;
      t.invested += cost;
      t.lvl += 1;
      emit('upgrade', { tower: t });
      return { ok: true, tower: t };
    }

    function sell(id) {
      const i = s.towers.findIndex((x) => x.id === id);
      if (i < 0) return fail('missing');
      if (isOver()) return fail('over');
      const [t] = s.towers.splice(i, 1);
      const refund = sellValue(t);
      s.gold += refund;
      emit('sell', { tower: t, refund });
      return { ok: true, refund };
    }

    function setFocus(target) {
      const cur = resolve(s.focus);
      const next = resolve(target);
      s.focus = !next || (cur && cur.kind === next.kind && cur.id === next.id) ? null : ref(next);
      return s.focus;
    }

    // Versus mode: player places a bug on the path at a specific distance
    function placeBug(type, pathDist) {
      if (!isVersus) return fail('not_versus');
      if (isOver()) return fail('over');
      const def = D.ENEMIES[type];
      if (!def) return fail('unknown');
      const placeable = level.placeableBugs?.find((b) => b.type === type);
      if (!placeable) return fail('not_placeable');
      // No gold cost for placing bugs in versus mode
      // Boss can only be placed after enough strong bugs
      if (def.boss && s.versusStrongBugCount < (level.minStrongBugsBeforeBoss || 5)) {
        return fail('need_more_bugs');
      }
      // Clamp path distance to valid range
      const d = Math.max(0, Math.min(pathDist || 0, s.path.length - 0.1));
      const hp = Math.round(def.hp * hpScale(level.id, 0));
      const p = M.pointAt(s.path, d);
      s.enemies.push({
        kind: 'enemy', id: nextId++, type, x: p.x, y: p.y, dir: Math.atan2(p.dy, p.dx),
        d, hp, maxHp: hp, speed: def.speed, flying: !!def.flying, armor: def.armor || 0,
        boss: !!def.boss, summoner: !!def.summoner, slow: 0, slowUntil: 0, dashUntil: 0, dashed: false, dead: false,
        stunnedUntil: 0, summonTimer: 0, playerPlaced: true,
      });
      s.versusBugsPlaced++;
      // Track strong bugs (weight >= 2 or boss)
      if (def.weight >= 2 || def.boss) {
        s.versusStrongBugCount++;
      }
      if (def.boss) {
        s.versusBossPlaced = true;
        s.versusBossTime = s.time;
      }
      // Reset penalty timer when placing any bug
      s.versusPenaltyTimer = 0;
      emit('placeBug', { type, dist: d });
      return { ok: true, type, dist: d };
    }

    // Versus mode: remove a random tower as penalty
    function applyPenalty() {
      if (s.towers.length === 0) return null;
      const idx = Math.floor(Math.random() * s.towers.length);
      const [removed] = s.towers.splice(idx, 1);
      emit('penalty', { tower: removed });
      return removed;
    }

    function startNow() {
      if (s.status !== 'prep') return 0;
      const bonus = Math.floor(s.nextWaveAt - s.time) * EARLY_BONUS;
      s.gold += bonus;
      s.nextWaveAt = s.time;
      return bonus;
    }

    function startWave() {
      const idx = s.wave;
      s.wave += 1;
      s.status = 'playing';
      const queue = buildQueue(level.waves[idx], s.time, idx);
      s.queue.push(...queue);
      s.queue.sort((a, b) => a.at - b.at);
      s.nextWaveAt = Infinity;
      emit('wave', { wave: s.wave, total: s.totalWaves });
    }

    // The next wave is only scheduled once the current one is fully cleared, so waves never stack.
    function checkBreak() {
      if (s.status !== 'playing' || s.wave >= s.totalWaves) return;
      if (s.queue.length || s.enemies.length) return;
      s.status = 'prep';
      s.nextWaveAt = s.time + WAVE_BREAK;
      emit('cleared', { wave: s.wave, total: s.totalWaves });
    }

    function spawn(item) {
      const def = D.ENEMIES[item.type];
      const hp = Math.round(def.hp * hpScale(level.id, def.boss ? 0 : item.waveIdx));
      const p = M.pointAt(s.path, 0);
      s.enemies.push({
        kind: 'enemy', id: nextId++, type: item.type, x: p.x, y: p.y, dir: Math.atan2(p.dy, p.dx),
        d: 0, hp, maxHp: hp, speed: def.speed, flying: !!def.flying, armor: def.armor || 0,
        boss: !!def.boss, summoner: !!def.summoner, slow: 0, slowUntil: 0, dashUntil: 0, dashed: false, dead: false,
        stunnedUntil: 0, summonTimer: 0,
      });
    }

    function damage(target, amount, explosive = false) {
      if (!target || target.dead) return;
      const dealt = target.armor && !explosive ? amount * (1 - target.armor) : amount;
      target.hp -= dealt;
      if (target.boss && !target.dashed && target.hp > 0 && target.hp <= target.maxHp / 2) {
        target.dashed = true;
        target.dashUntil = s.time + DASH.time;
        emit('dash', { enemy: target });
      }
      if (target.hp > 0) return;
      target.dead = true;
      if (target.kind === 'obstacle') clearObstacle(target);
      else {
        const gold = D.ENEMIES[target.type].gold;
        s.gold += gold;
        emit('kill', { enemy: target, gold });
      }
      if (s.focus && s.focus.id === target.id) s.focus = null;
    }

    function clearObstacle(o) {
      for (let r = o.r; r < o.r + o.size; r++) {
        for (let c = o.c; c < o.c + o.size; c++) map.grid[r][c] = '.';
      }
      s.gold += o.gold;
      const tower = o.gift ? addTower(o.gift, o.c, o.r) : null;
      emit('clear', { obstacle: o, gold: o.gold, tower });
    }

    function slow(e, amount, time) {
      const active = e.slowUntil > s.time ? e.slow : 0;
      e.slow = Math.max(active, amount);
      e.slowUntil = s.time + time;
    }

    function moveEnemies(dt) {
      for (const e of s.enemies) {
        if (e.dead) continue;
        // Summoner bosses stay at spawn and summon minions
        if (e.summoner) {
          e.summonTimer = (e.summonTimer || 0) + dt;
          if (e.summonTimer >= 3.0) {
            e.summonTimer = 0;
            summonMinions(e);
          }
          continue;
        }
        // Stunned enemies don't move
        if (e.stunnedUntil && e.stunnedUntil > s.time) continue;
        const slowed = e.slowUntil > s.time ? e.slow : 0;
        const dash = e.dashUntil > s.time ? DASH.mult : 1;
        e.d += e.speed * dash * (1 - slowed) * dt;
        if (e.d >= s.path.length) {
          e.dead = true;
          e.reached = true;
          const bite = D.ENEMIES[e.type].bite;
          s.hp = Math.max(0, s.hp - bite);
          emit('bite', { enemy: e, bite, hp: s.hp });
          if (s.focus && s.focus.id === e.id) s.focus = null;
          continue;
        }
        const p = M.pointAt(s.path, e.d);
        e.x = p.x;
        e.y = p.y;
        e.dir = Math.atan2(p.dy, p.dx);
      }
    }

    function summonMinions(boss) {
      // Queen bee summons groups of caterpillars and moths
      const minionTypes = ['caterpillar', 'moth', 'ladybug'];
      const type = minionTypes[Math.floor(s.time) % minionTypes.length];
      const count = 3;
      for (let i = 0; i < count; i++) {
        const def = D.ENEMIES[type];
        const hp = Math.round(def.hp * hpScale(level.id, s.wave));
        const p = M.pointAt(s.path, 0);
        s.enemies.push({
          kind: 'enemy', id: nextId++, type, x: p.x, y: p.y, dir: Math.atan2(p.dy, p.dx),
          d: 0, hp, maxHp: hp, speed: def.speed, flying: !!def.flying, armor: def.armor || 0,
          boss: false, slow: 0, slowUntil: 0, dashUntil: 0, dashed: false, dead: false, summoned: true,
        });
      }
      emit('summon', { boss, count, type });
    }

    const reach = (t, x, range) => dist(t, x) <= range + (x.size ? (x.size - 1) / 2 : 0);
    const hittable = (def, e) => def.air || !e.flying;

    function pickTarget(t, def, range) {
      const f = resolve(s.focus);
      if (f && reach(t, f, range) && (f.kind === 'obstacle' || hittable(def, f))) return f;
      let best = null;
      for (const e of s.enemies) {
        if (e.dead || !hittable(def, e) || !reach(t, e, range)) continue;
        const better = !best
          || (def.prefersAir && e.flying !== best.flying ? e.flying : e.d > best.d);
        if (better) best = e;
      }
      return best;
    }

    const ATTACKS = {
      bullet(t, dmg, target) {
        s.shots.push({ kind: 'bullet', x: t.x, y: t.y, target: ref(target), dmg, speed: SHOT_SPEED.bullet });
      },
      bee(t, dmg, target, def) {
        const n = stat(def, 'bees', t.lvl);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          s.shots.push({
            kind: 'bee', x: t.x + Math.cos(a) * 0.25, y: t.y + Math.sin(a) * 0.25,
            target: ref(target), dmg, speed: SHOT_SPEED.bee, phase: a,
          });
        }
      },
      shell(t, dmg, target, def) {
        s.shots.push({
          kind: 'shell', x: t.x, y: t.y, sx: t.x, sy: t.y, tx: target.x, ty: target.y, h: 0,
          target: ref(target), dmg, splash: stat(def, 'splash', t.lvl), elapsed: 0,
        });
      },
      pierce(t, dmg, target, def, range) {
        const ux = Math.cos(t.angle);
        const uy = Math.sin(t.angle);
        for (const e of s.enemies) {
          if (e.dead || !hittable(def, e)) continue;
          const px = e.x - t.x;
          const py = e.y - t.y;
          const along = px * ux + py * uy;
          if (along >= 0 && along <= range && Math.abs(px * uy - py * ux) <= PIERCE_HALF_WIDTH) damage(e, dmg);
        }
        if (target.kind === 'obstacle') damage(target, dmg);
        s.shots.push({ kind: 'spike', x: t.x, y: t.y, angle: t.angle, len: range, life: FX_LIFE.spike, maxLife: FX_LIFE.spike });
      },
      aura(t, dmg, target, def, range) {
        const amount = stat(def, 'slow', t.lvl);
        for (const e of s.enemies) {
          if (e.dead || !hittable(def, e) || !reach(t, e, range)) continue;
          slow(e, amount, def.slowTime);
          damage(e, dmg);
        }
        if (target.kind === 'obstacle') damage(target, dmg);
        s.shots.push({ kind: 'ring', x: t.x, y: t.y, r: range, life: FX_LIFE.ring, maxLife: FX_LIFE.ring });
      },
      gold(t, _dmg, _target, def) {
        // Sunflower generates gold periodically
        const goldAmount = stat(def, 'goldGen', t.lvl);
        s.gold += goldAmount;
        emit('goldGen', { tower: t, gold: goldAmount });
        s.shots.push({ kind: 'goldFx', x: t.x, y: t.y, life: 0.6, maxLife: 0.6 });
      },
      stun(t, dmg, target, def, range) {
        const stunTime = stat(def, 'stunTime', t.lvl);
        for (const e of s.enemies) {
          if (e.dead || !hittable(def, e) || !reach(t, e, range)) continue;
          e.stunnedUntil = s.time + stunTime;
          damage(e, dmg);
        }
        if (target.kind === 'obstacle') damage(target, dmg);
        s.shots.push({ kind: 'stunFx', x: t.x, y: t.y, r: range, life: 0.4, maxLife: 0.4 });
      },
      pull(t, dmg, target, def, range) {
        const pullForce = stat(def, 'pullForce', t.lvl);
        for (const e of s.enemies) {
          if (e.dead || !hittable(def, e) || !reach(t, e, range)) continue;
          // Pull enemy back along the path
          e.d = Math.max(0, e.d - pullForce);
          const p = M.pointAt(s.path, e.d);
          e.x = p.x;
          e.y = p.y;
          slow(e, 0.4, 1.0);
          damage(e, dmg);
        }
        if (target.kind === 'obstacle') damage(target, dmg);
        s.shots.push({ kind: 'pullFx', x: t.x, y: t.y, r: range, life: 0.5, maxLife: 0.5 });
      },
    };

    function towersAct(dt) {
      for (const t of s.towers) {
        t.cooldown = Math.max(0, t.cooldown - dt);
        if (t.cooldown > 0) continue;
        const def = D.TOWERS[t.type];
        const range = stat(def, 'range', t.lvl);
        // Gold-generating towers don't need a target
        if (def.attack === 'gold') {
          ATTACKS.gold(t, 0, null, def);
          t.cooldown = stat(def, 'rate', t.lvl);
          emit('fire', { tower: t });
          continue;
        }
        const target = pickTarget(t, def, range);
        if (!target) continue;
        t.angle = Math.atan2(target.y - t.y, target.x - t.x);
        ATTACKS[def.attack](t, stat(def, 'damage', t.lvl), target, def, range);
        t.cooldown = stat(def, 'rate', t.lvl);
        emit('fire', { tower: t });
      }
    }

    function nearestEnemy(p, maxDist) {
      let best = null;
      let bestD = maxDist;
      for (const e of s.enemies) {
        const d = dist(p, e);
        if (!e.dead && d <= bestD) {
          best = e;
          bestD = d;
        }
      }
      return best;
    }

    function stepHoming(sh, dt) {
      let target = resolve(sh.target);
      if (!target && sh.kind === 'bee') {
        target = nearestEnemy(sh, BEE_SEEK);
        if (target) sh.target = ref(target);
      }
      if (!target) return true;
      const d = dist(sh, target);
      const step = sh.speed * dt;
      if (d <= Math.max(step, HIT_RADIUS)) {
        damage(target, sh.dmg);
        return true;
      }
      sh.x += ((target.x - sh.x) / d) * step;
      sh.y += ((target.y - sh.y) / d) * step;
      sh.angle = Math.atan2(target.y - sh.y, target.x - sh.x);
      return false;
    }

    function stepShell(sh, dt) {
      sh.elapsed += dt;
      const k = Math.min(1, sh.elapsed / SHELL_TIME);
      sh.x = sh.sx + (sh.tx - sh.sx) * k;
      sh.y = sh.sy + (sh.ty - sh.sy) * k;
      sh.h = Math.sin(k * Math.PI);
      if (k < 1) return false;
      for (const e of s.enemies) {
        if (!e.dead && !e.flying && dist(sh, e) <= sh.splash) damage(e, sh.dmg, true);
      }
      const target = resolve(sh.target);
      if (target && target.kind === 'obstacle') damage(target, sh.dmg, true);
      s.shots.push({ kind: 'blast', x: sh.tx, y: sh.ty, r: sh.splash, life: FX_LIFE.blast, maxLife: FX_LIFE.blast });
      emit('blast', { x: sh.tx, y: sh.ty });
      return true;
    }

    function moveShots(dt) {
      const current = s.shots;
      s.shots = [];
      const kept = current.filter((sh) => {
        if (sh.life !== undefined) {
          sh.life -= dt;
          return sh.life > 0;
        }
        return !(sh.kind === 'shell' ? stepShell(sh, dt) : stepHoming(sh, dt));
      });
      s.shots = kept.concat(s.shots);
    }

    function checkEnd() {
      if (s.hp <= 0) {
        s.status = 'lost';
        emit('lose', {});
        return;
      }
      if (s.wave === s.totalWaves && s.queue.length === 0 && s.enemies.length === 0) {
        s.status = 'won';
        s.stars = starsFor(s.hp);
        emit('win', { stars: s.stars });
      }
    }

    function tick(dt) {
      if (isOver()) return;
      s.time += dt;

      // Versus mode: penalty timer and win condition
      if (isVersus) {
        // Penalty: if no bug placed within interval, remove a random tower
        const penaltyInterval = level.penaltyInterval || 20;
        s.versusPenaltyTimer += dt;
        if (s.versusPenaltyTimer >= penaltyInterval && s.towers.length > 0) {
          applyPenalty();
          s.versusPenaltyTimer = 0;
        }
        // Win condition: boss placed and survived for required time with no enemies left
        if (s.versusBossPlaced && s.enemies.length === 0 && s.queue.length === 0) {
          const surviveTime = level.winAfterBossTime || 30;
          if (s.time - s.versusBossTime >= surviveTime) {
            s.status = 'won';
            s.stars = starsFor(s.hp);
            emit('win', { stars: s.stars });
            return;
          }
        }
        // Lose if hp reaches 0
        if (s.hp <= 0) {
          s.status = 'lost';
          emit('lose', {});
          return;
        }
      } else {
        // Normal mode
        if (s.status === 'prep' && s.time >= s.nextWaveAt) startWave();
        while (s.queue.length && s.queue[0].at <= s.time) spawn(s.queue.shift());
      }

      moveEnemies(dt);
      towersAct(dt);
      moveShots(dt);
      s.enemies = s.enemies.filter((e) => !e.dead);
      s.obstacles = s.obstacles.filter((o) => !o.dead);
      if (!isVersus) {
        checkEnd();
        if (!isOver()) checkBreak();
      }
    }

    function enemyNear(x, y, radius) {
      return nearestEnemy({ x, y }, radius);
    }

    return {
      state: s, tick, build, upgrade, sell, setFocus, startNow, placeBug,
      canBuildAt, towerAt, obstacleAt, enemyNear, upgradeCost, sellValue,
      isVersus: () => isVersus,
      spawn: (type, d = 0) => {
        spawn({ type, waveIdx: 0 });
        const e = s.enemies[s.enemies.length - 1];
        e.d = d;
        Object.assign(e, M.pointAt(s.path, d));
        return e;
      },
    };
  }

  const api = { createEngine, starsFor, hpScale, buildQueue, stat, MAX_HP, PREP_TIME, WAVE_BREAK, EARLY_BONUS, SELL_RATE };
  if (isNode) module.exports = api;
  else root.YayaEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
