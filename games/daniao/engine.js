/* 方块打鸟：纯逻辑引擎（无 DOM，随机源与事件回调依赖注入）
 * 玩法：方块永久拥有、鼠标点击直线点射；鸟高空巡航后俯冲营地；满级方块可部署迷你炮自动直射 */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.DNData;
  const { CFG, BIRDS } = D;

  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  function createGame({ rng = Math.random, onEvent = () => {} } = {}) {
    const state = {
      phase: 'ready',          // ready | playing | done
      level: 1,
      levelCfg: null,
      time: 0,
      coins: 0,
      baseHp: CFG.BASE.hp,
      maxBaseHp: CFG.BASE.hp,
      inventory: [],           // 已永久拥有的方块：[{type, level}]
      activeType: null,        // 当前手持类型
      shot: null,              // 在飞手持弹（同一时刻仅一发）
      shotCd: 0,               // 装填冷却
      turrets: [],             // 本关迷你炮：[{id,type,x,y,cd,angle}]
      turretShots: [],         // 炮塔射出的弹丸（可多发同存）
      birds: [],
      queue: [],
      totalBirds: 0,
      spawned: 0,
      result: null,
      reason: '',
      kills: { sparrow: 0, magpie: 0, eagle: 0 },
      earned: 0,
      snapshot: null,
      _seq: 0
    };

    const emit = (type, payload) => onEvent(type, payload);
    const uid = () => ++state._seq;

    function buildQueue(lv) {
      const q = [];
      for (let i = 0; i < lv.birds.sparrow; i++) {
        q.push({ type: 'sparrow', at: 1 + i * lv.sparrowGap });
      }
      for (let i = 0; i < lv.birds.magpie; i++) {
        q.push({ type: 'magpie', at: 3 + i * lv.magpieGap });
      }
      if (lv.birds.eagle) {
        const lastAt = q.reduce((m, s) => Math.max(m, s.at), 0);
        for (let i = 0; i < lv.birds.eagle; i++) q.push({ type: 'eagle', at: lastAt + 4 + i * 8 });
      }
      return q.sort((a, b) => a.at - b.at);
    }

    // profile: { coins, inventory: [{type, level}] }
    function startLevel(id, profile) {
      const lv = D.LEVELS[id - 1];
      state.phase = 'ready';
      state.level = id;
      state.levelCfg = lv;
      state.time = 0;
      state.coins = (profile && profile.coins || 0) + lv.budget;
      state.baseHp = CFG.BASE.hp;
      state.inventory = ((profile && profile.inventory) || [])
        .filter(it => D.BLOCK_MAP[it && it.type])
        .map(item => ({ type: item.type, level: Math.max(1, Math.min(D.MAX_LEVEL, item.level || 1)) }));
      state.activeType = state.inventory.length ? state.inventory[0].type : null;
      resetTransient();
      state.birds = [];
      state.queue = buildQueue(lv);
      state.totalBirds = lv.birds.sparrow + lv.birds.magpie + lv.birds.eagle;
      state.spawned = 0;
      state.result = null;
      state.reason = '';
      state.kills = { sparrow: 0, magpie: 0, eagle: 0 };
      state.earned = 0;
      state.snapshot = captureSnapshot();
    }

    function resetTransient() {
      state.shot = null;
      state.shotCd = 0;
      state.turrets = [];
      state.turretShots = [];
    }

    function captureSnapshot() {
      return {
        coins: state.coins,
        baseHp: state.baseHp,
        inventory: state.inventory.map(t => ({ type: t.type, level: t.level }))
      };
    }

    function begin() {
      if (state.phase === 'ready') state.phase = 'playing';
    }

    function retry() {
      const snap = state.snapshot;
      const lv = state.levelCfg;
      state.phase = 'ready';
      state.time = 0;
      state.coins = snap.coins;
      state.baseHp = snap.baseHp;
      state.inventory = snap.inventory.map(t => Object.assign({}, t));
      state.activeType = state.inventory.length ? state.inventory[0].type : null;
      resetTransient();
      state.birds = [];
      state.queue = buildQueue(lv);
      state.totalBirds = lv.birds.sparrow + lv.birds.magpie + lv.birds.eagle;
      state.spawned = 0;
      state.result = null;
      state.reason = '';
      state.kills = { sparrow: 0, magpie: 0, eagle: 0 };
      state.earned = 0;
    }

    // ---------------- 商店：永久购买与升级 ----------------
    function buyBlock(type) {
      const def = D.BLOCK_MAP[type];
      if (!def || def.unlock > state.level) return false;
      if (state.inventory.some(t => t.type === type)) return false;
      if (state.coins < def.price) return false;
      state.coins -= def.price;
      state.inventory.push({ type, level: 1 });
      if (!state.activeType) state.activeType = type;
      emit('buy', { type });
      return true;
    }

    function upgradeBlock(type) {
      const item = state.inventory.find(t => t.type === type);
      if (!item || item.level >= D.MAX_LEVEL) return false;
      const stats = D.blockStats(item.type, item.level);
      if (state.coins < stats.upgradeCost) return false;
      state.coins -= stats.upgradeCost;
      item.level += 1;
      emit('upgrade', { type, level: item.level });
      return true;
    }

    function selectBlock(type) {
      if (!state.inventory.some(t => t.type === type)) return false;
      state.activeType = type;
      return true;
    }

    function ownedLevel(type) {
      const item = state.inventory.find(t => t.type === type);
      return item ? item.level : 0;
    }

    // ---------------- 手持点射 ----------------
    // 方块从发射台直线飞向 (tx,ty)，到达后继续滑行 overshoot 再回收；方块永久拥有
    function fire(tx, ty) {
      if (state.phase !== 'playing' || state.shot || state.shotCd > 0) return false;
      const item = state.inventory.find(t => t.type === state.activeType);
      if (!item) return false;
      const L = CFG.LAUNCH;
      const dx = tx - L.x, dy = ty - L.y;
      const d = Math.hypot(dx, dy);
      if (d < 12) return false;
      const stats = D.blockStats(item.type, item.level);
      state.shot = {
        type: item.type, level: item.level, stats,
        x: L.x, y: L.y,
        vx: dx / d * L.speed, vy: dy / d * L.speed,
        dmgScale: 1, pierceLeft: stats.pierce, hitSet: new Set(),
        travel: 0, reach: d + L.overshoot
      };
      state.shotCd = CFG.LAUNCH.cooldown * stats.cooldownMul;
      emit('fire', { type: item.type });
      return true;
    }

    // ---------------- 迷你炮 ----------------
    function canPlace(type, x, y) {
      const T = CFG.TURRET;
      const def = D.BLOCK_MAP[type];
      if (!def) return { ok: false, reason: 'unknown' };
      if (state.phase !== 'playing') return { ok: false, reason: 'notPlaying' };
      if (ownedLevel(type) !== D.MAX_LEVEL) return { ok: false, reason: 'notMaxLevel' };
      if (state.turrets.length >= T.maxPerLevel) return { ok: false, reason: 'cap' };
      if (state.coins < def.turretPrice) return { ok: false, reason: 'coins' };
      const z = T.zone;
      if (x < z.x1 || x > z.x2 || y < z.y1 || y > z.y2) return { ok: false, reason: 'zone' };
      if (dist(x, y, CFG.BASE.x, CFG.BASE.y) < CFG.BASE.r + 26) return { ok: false, reason: 'base' };
      for (const t of state.turrets) {
        if (dist(x, y, t.x, t.y) < T.minGap) return { ok: false, reason: 'gap' };
      }
      return { ok: true };
    }

    function placeTurret(type, x, y) {
      const check = canPlace(type, x, y);
      if (!check.ok) return false;
      const def = D.BLOCK_MAP[type];
      state.coins -= def.turretPrice;
      state.turrets.push({ id: uid(), type, x, y, cd: 0, angle: -Math.PI / 3 });
      emit('place', { type, x, y });
      return true;
    }

    function updateTurrets(dt) {
      const T = CFG.TURRET;
      for (const t of state.turrets) {
        t.cd -= dt;
        let target = null, best = T.range;
        for (const b of state.birds) {
          if (b.hp <= 0) continue;
          const d = dist(t.x, t.y, b.x, b.y);
          if (d < best) { best = d; target = b; }
        }
        if (target) {
          t.angle = Math.atan2(target.y - t.y, target.x - t.x);
          if (t.cd <= 0) {
            t.cd = T.cooldown;
            const stats = D.blockStats(t.type, D.MAX_LEVEL);
            const d = dist(t.x, t.y, target.x, target.y) || 1;
            state.turretShots.push({
              id: uid(), type: t.type, stats,
              x: t.x, y: t.y - 12,
              vx: (target.x - t.x) / d * T.bulletSpeed,
              vy: (target.y - t.y) / d * T.bulletSpeed,
              dmgScale: T.damageMul, ttl: T.ttl, hitSet: new Set()
            });
            emit('turretFire', { type: t.type });
          }
        } else {
          t.angle += (-Math.PI / 3 - t.angle) * Math.min(1, dt * 4);
        }
      }
    }

    function updateTurretShots(dt) {
      const T = CFG.TURRET;
      const alive = [];
      for (const sh of state.turretShots) {
        sh.ttl -= dt;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        let consumed = false;
        for (const b of state.birds) {
          if (b.hp <= 0 || sh.hitSet.has(b.id)) continue;
          if (dist(sh.x, sh.y, b.x, b.y) <= b.radius + sh.stats.radius) {
            hitBird(b, sh);
            sh.hitSet.add(b.id);
            consumed = true;
            break;
          }
        }
        const out = sh.x < -40 || sh.x > CFG.WORLD + 40 || sh.y < -40 || sh.y > CFG.WORLD + 40;
        if (!consumed && sh.ttl > 0 && !out) alive.push(sh);
      }
      state.turretShots = alive;
    }

    // ---------------- 鸟：高空巡航 → 营地俯冲 ----------------
    function spawnBird(type) {
      const def = BIRDS[type];
      const B = CFG.BIRD;
      const fromLeft = rng() < 0.5;
      const dir = fromLeft ? 1 : -1;
      const x0 = fromLeft ? -B.spawnMargin : CFG.WORLD + B.spawnMargin;
      const cruiseY = type === 'eagle'
        ? B.cruiseMin + 24
        : B.cruiseMin + rng() * (B.cruiseMax - B.cruiseMin);
      const b = {
        id: uid(), type,
        x: x0, y: cruiseY, cruiseY, dir, mode: 'cruising',
        dvx: 0, dvy: 0,
        hp: def.hp, maxHp: def.hp,
        speed: def.speed, radius: def.radius,
        stunT: 0, flinchT: 0, phase: rng() * Math.PI * 2
      };
      state.birds.push(b);
      state.spawned += 1;
      emit('spawn', { id: b.id, type });
      return b;
    }

    function startDive(b) {
      const def = BIRDS[b.type];
      const d = dist(b.x, b.y, CFG.BASE.x, CFG.BASE.y) || 1;
      const v = def.speed * CFG.BIRD.diveSpeedMul;
      b.mode = 'diving';
      b.dvx = (CFG.BASE.x - b.x) / d * v;
      b.dvy = (CFG.BASE.y - b.y) / d * v;
      emit('dive', { id: b.id, type: b.type });
    }

    // ---------------- 碰撞与伤害 ----------------
    function hitBird(b, f) {
      const def = BIRDS[b.type];
      const factor = D.damageFactor(f.stats.tier, def.tier);
      let dmg = f.stats.damage * factor * (1 + f.stats.dmgBonus) * (f.dmgScale || 1);
      let crit = false;
      if (f.stats.critChance > 0 && rng() < f.stats.critChance) {
        dmg *= f.stats.critMul;
        crit = true;
      }
      if (b.type === 'eagle') dmg = Math.min(dmg, CFG.BOSS_DAMAGE_CAP);
      dmg = Math.round(dmg * 10) / 10;
      b.hp -= dmg;
      b.flinchT = 0.12;
      emit('hit', { id: b.id, type: b.type, damage: dmg, crit });
      if (crit) emit('crit', { id: b.id });

      // 溅射：命中点周围的其他鸟受半价伤害
      if (f.stats.splash) {
        for (const other of state.birds) {
          if (other === b || other.hp <= 0) continue;
          if (dist(f.x, f.y, other.x, other.y) <= f.stats.splash.r + other.radius) {
            let sd = f.stats.damage * f.stats.splash.factor * (f.dmgScale || 1);
            if (other.type === 'eagle') sd = Math.min(sd, CFG.BOSS_DAMAGE_CAP);
            other.hp -= sd;
            other.flinchT = 0.12;
            emit('hit', { id: other.id, type: other.type, damage: sd, splash: true });
          }
        }
      }

      // 击晕（Boss 免疫）
      if (b.type !== 'eagle' && f.stats.stunChance > 0 && b.hp > 0 && rng() < f.stats.stunChance) {
        b.stunT = f.stats.stunTime;
        emit('stun', { id: b.id });
      }

      if (b.hp <= 0) killBird(b);
    }

    function killBird(b) {
      const def = BIRDS[b.type];
      state.coins += def.reward;
      state.earned += def.reward;
      state.kills[b.type] += 1;
      emit('kill', { id: b.id, type: b.type, reward: def.reward });
    }

    function updateShot(dt) {
      const s = state.shot;
      if (!s) return;
      const v = Math.hypot(s.vx, s.vy);
      const step = v * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.travel += step;

      for (const b of state.birds) {
        if (b.hp <= 0 || s.hitSet.has(b.id)) continue;
        if (dist(s.x, s.y, b.x, b.y) <= b.radius + s.stats.radius) {
          hitBird(b, s);
          s.hitSet.add(b.id);
          if (s.pierceLeft > 0) {
            s.pierceLeft -= 1;
            s.vx *= 0.85; s.vy *= 0.85;
          } else {
            emit('recover', { type: s.type });
            state.shot = null;
            return;
          }
        }
      }

      const out = s.x < -40 || s.x > CFG.WORLD + 40 || s.y < -40 || s.y > CFG.WORLD + 40;
      if (out || s.travel >= s.reach) {
        emit('recover', { type: s.type });
        state.shot = null;
      }
    }

    function updateBirds(dt) {
      for (const b of state.birds) {
        if (b.hp <= 0) continue;
        b.flinchT = Math.max(0, b.flinchT - dt);
        if (b.stunT > 0) { b.stunT -= dt; continue; }
        const def = BIRDS[b.type];
        if (b.mode === 'cruising') {
          b.x += b.dir * def.speed * dt;
          const off = def.waveAmp ? Math.sin(state.time * def.waveFreq + b.phase) * def.waveAmp : 0;
          b.y = b.cruiseY + off;
          // 飞抵营地上空，开始俯冲
          if ((b.dir > 0 && b.x >= CFG.BASE.x) || (b.dir < 0 && b.x <= CFG.BASE.x)) {
            startDive(b);
          }
        } else {
          b.x += b.dvx * dt;
          b.y += b.dvy * dt;
        }

        if (dist(b.x, b.y, CFG.BASE.x, CFG.BASE.y) <= CFG.BASE.r + def.radius * 0.5) {
          state.baseHp -= def.baseDamage;
          b.hp = 0;
          emit('breach', { type: b.type, damage: def.baseDamage });
          if (state.baseHp <= 0) {
            state.baseHp = 0;
            finishLose('baseDown');
            return;
          }
        }
      }
      state.birds = state.birds.filter(b => b.hp > 0);
    }

    function finishLose(reason) {
      state.result = 'lose';
      state.reason = reason;
      state.phase = 'done';
      emit('result', { result: 'lose', reason });
    }

    function finishWin() {
      state.result = 'win';
      state.phase = 'done';
      emit('result', { result: 'win' });
    }

    function tick(dt) {
      dt = Math.min(dt, 0.05);
      if (state.phase !== 'playing') return;
      state.time += dt;
      state.shotCd = Math.max(0, state.shotCd - dt);

      while (state.queue.length && state.queue[0].at <= state.time) {
        spawnBird(state.queue.shift().type);
      }

      updateBirds(dt);
      if (state.phase === 'done') return;
      updateShot(dt);
      updateTurrets(dt);
      updateTurretShots(dt);

      if (state.spawned >= state.totalBirds
        && !state.queue.length && !state.birds.length
        && !state.shot && !state.turretShots.length) finishWin();
    }

    // 导出胜利后的持久画像（金币与方块跨关保留，迷你炮仅本关有效不入库）
    function toProfile() {
      return {
        coins: state.coins,
        inventory: state.inventory.map(t => ({ type: t.type, level: t.level }))
      };
    }

    function birdsRemaining() {
      return state.queue.length + state.birds.length;
    }

    return {
      state, startLevel, begin, retry, tick,
      buyBlock, upgradeBlock, selectBlock, ownedLevel,
      fire, canPlace, placeTurret,
      toProfile, birdsRemaining,
      blockStats: D.blockStats
    };
  }

  const api = { createGame };
  if (isNode) module.exports = api;
  root.DNEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
