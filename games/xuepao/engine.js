/* 雪原炮击：纯逻辑引擎（无 DOM，随机源与事件回调依赖注入）
 * 玩法：加农炮固定在木屋前方，点击即向距离最近的动物自动瞄准开火；
 * 雪球速射、火焰喷射短程高伤留火、火焰炸弹范围爆炸并留火，火区 5 秒；
 * 动物越过加农炮就撞木屋，木屋 10 血扣完失败；共 7 关，后 3 关雪怪 Boss 会召唤援兵。 */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.XPData;
  const { CFG, ANIMALS, WEAPONS } = D;

  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  function createGame({ rng = Math.random, onEvent = () => {} } = {}) {
    const state = {
      phase: 'ready',          // ready | playing | done
      level: 1,
      levelCfg: null,
      time: 0,
      score: 0,
      cabinHp: CFG.CABIN.hp,
      maxCabinHp: CFG.CABIN.hp,
      weapon: 'snowball',
      cdLeft: 0,
      recoilT: 0,
      aimAngle: 0,             // 炮管当前朝向（最近动物，无目标时水平向右）
      aimTargetId: null,       // 当前自动锁定的动物 id（渲染瞄准辅助用）
      animals: [],
      projectiles: [],
      fires: [],
      schedule: [],
      total: 0,
      spawned: 0,
      summons: 0,              // Boss 召唤出的援兵总数（不占 schedule）
      misses: 0,
      kills: { rabbit: 0, fox: 0, boar: 0, yeti: 0 },
      result: null,
      reason: '',
      _seq: 0
    };

    const emit = (type, payload) => onEvent(type, payload);
    const uid = () => ++state._seq;

    // ---------------- 关卡与出生时间轴 ----------------
    function buildSchedule(lv) {
      const bag = [];
      for (const type of ['rabbit', 'fox', 'boar', 'yeti']) {
        for (let i = 0; i < lv.mix[type]; i++) bag.push(type);
      }
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      const list = [];
      let at = CFG.SPAWN.firstAt;
      for (const type of bag) {
        list.push({ type, at, due: false });
        at += lv.gap[0] + rng() * (lv.gap[1] - lv.gap[0]);
      }
      return list;
    }

    function startLevel(id) {
      const lv = D.LEVELS[id - 1];
      state.phase = 'ready';
      state.level = id;
      state.levelCfg = lv;
      state.time = 0;
      state.score = 0;
      state.cabinHp = CFG.CABIN.hp;
      state.weapon = 'snowball';
      state.cdLeft = 0;
      state.recoilT = 0;
      state.aimAngle = 0;
      state.aimTargetId = null;
      state.animals = [];
      state.projectiles = [];
      state.fires = [];
      state.schedule = buildSchedule(lv);
      state.total = D.levelTotal(lv);
      state.spawned = 0;
      state.summons = 0;
      state.misses = 0;
      state.kills = { rabbit: 0, fox: 0, boar: 0, yeti: 0 };
      state.result = null;
      state.reason = '';
    }

    function begin() {
      if (state.phase === 'ready') state.phase = 'playing';
    }

    function retry() {
      startLevel(state.level);
    }

    function selectWeapon(id) {
      if (!WEAPONS[id]) return false;
      state.weapon = id;
      emit('weaponSwitch', { weapon: id });
      return true;
    }

    function spawnAnimal(type, opts = {}) {
      const def = ANIMALS[type];
      const lv = state.levelCfg;
      // 优先选择刚入口处没有同伴的行迹带，减少叠在一起
      const used = new Set();
      for (const a of state.animals) {
        if (!a.dead && a.x > CFG.WORLD_W - 120) used.add(a.track);
      }
      const free = [];
      for (let i = 0; i < CFG.TRACKS.count; i++) if (!used.has(i)) free.push(i);
      const pool = free.length ? free : Array.from({ length: CFG.TRACKS.count }, (_, i) => i);
      const track = pool[Math.floor(rng() * pool.length)];
      const y = opts.y ?? D.trackCenterY(track) + (rng() - 0.5) * 26;
      const animal = {
        id: uid(),
        type,
        masterId: opts.masterId || null,
        track,
        x: opts.x ?? CFG.SPAWN.x,
        y,
        hp: def.hp,
        maxHp: def.hp,
        speed: def.speed * lv.speedMul,
        radius: def.radius,
        summonT: type === 'yeti' ? def.summonEvery : 0,
        burnEventT: 0,
        hitFlash: 0,
        dead: false,
        phase: rng() * Math.PI * 2
      };
      state.animals.push(animal);
      if (opts.masterId) state.summons += 1;
      else state.spawned += 1;
      emit('spawn', { id: animal.id, type, masterId: animal.masterId });
      return animal;
    }

    // ---------------- 瞄准与开火 ----------------
    function nearestAnimal() {
      let best = null, bestD = Infinity;
      for (const a of state.animals) {
        if (a.dead) continue;
        const d = dist(CFG.CANNON.x, CFG.CANNON.y, a.x, a.y);
        if (d < bestD) { bestD = d; best = a; }
      }
      return best;
    }

    function muzzle() {
      const a = state.aimAngle;
      return { x: CFG.CANNON.x + Math.cos(a) * 34, y: CFG.CANNON.y + Math.sin(a) * 34 };
    }

    function fire() {
      if (state.phase !== 'playing' || state.cdLeft > 0) return false;
      const w = WEAPONS[state.weapon];
      const target = nearestAnimal();
      state.cdLeft = w.cooldown;
      state.recoilT = CFG.CANNON.recoilTime;

      if (w.kind === 'bullet') {
        const m = muzzle();
        let ang = state.aimAngle;
        if (target) ang = Math.atan2(target.y - m.y, target.x - m.x);
        state.projectiles.push({
          id: uid(), kind: 'snowball',
          x: m.x, y: m.y,
          vx: Math.cos(ang) * w.projSpeed, vy: Math.sin(ang) * w.projSpeed,
          travel: 0, maxTravel: w.range,
          damage: w.damage, radius: w.projRadius
        });
        emit('fire', { weapon: w.id, x: m.x, y: m.y, angle: ang });
        return true;
      }

      if (w.kind === 'stream') {
        const m = muzzle();
        const ang = state.aimAngle;
        // 目标在射程内就直接命中，否则火焰落在最大射程处
        let px = m.x + Math.cos(ang) * w.range;
        let py = m.y + Math.sin(ang) * w.range;
        let direct = null;
        if (target && dist(m.x, m.y, target.x, target.y) <= w.range) {
          px = target.x; py = target.y;
          direct = target;
        }
        emit('flame', { x0: m.x, y0: m.y, x: px, y: py, range: w.range });
        if (direct) damageAnimal(direct, w.damage, 'flame');
        addFire(px, py, w.fireRadius, w.fireDps, 'flame');
        return true;
      }

      // 火焰炸弹：朝目标点抛物，落地爆炸；无目标时砸向正前方最大射程
      const m = muzzle();
      let tx = m.x + Math.cos(state.aimAngle) * 620;
      let ty = m.y + Math.sin(state.aimAngle) * 620;
      if (target) { tx = target.x; ty = target.y; }
      const d = Math.max(1, dist(m.x, m.y, tx, ty));
      state.projectiles.push({
        id: uid(), kind: 'bomb',
        x: m.x, y: m.y, tx, ty,
        vx: (tx - m.x) / d * w.projSpeed, vy: (ty - m.y) / d * w.projSpeed,
        travel: 0, maxTravel: d,
        damage: w.damage, radius: w.projRadius,
        blastRadius: w.blastRadius, fireRadius: w.fireRadius, fireDps: w.fireDps
      });
      emit('fire', { weapon: w.id, x: m.x, y: m.y, angle: state.aimAngle });
      return true;
    }

    function addFire(x, y, r, dps, source) {
      const f = {
        id: uid(), x, y, r, dps, source,
        ttl: CFG.FIRE_TTL, ttlMax: CFG.FIRE_TTL
      };
      state.fires.push(f);
      emit('fireZone', { id: f.id, x, y, r, source });
      return f;
    }

    function damageAnimal(a, amount, source) {
      if (a.dead) return;
      a.hp -= amount;
      a.hitFlash = 0.1;
      emit('hit', { id: a.id, type: a.type, damage: amount, source, x: a.x, y: a.y });
      if (a.hp <= 0) killAnimal(a, source);
    }

    function killAnimal(a, source) {
      if (a.dead) return;
      a.dead = true;
      a.hp = 0;
      const def = ANIMALS[a.type];
      state.score += def.reward;
      state.kills[a.type] += 1;
      emit('kill', { id: a.id, type: a.type, reward: def.reward, source, x: a.x, y: a.y });
    }

    function detonate(p) {
      emit('explode', { x: p.tx, y: p.ty, r: p.blastRadius });
      for (const a of state.animals) {
        if (a.dead) continue;
        if (dist(p.tx, p.ty, a.x, a.y) <= p.blastRadius + a.radius) {
          damageAnimal(a, p.damage, 'bomb');
        }
      }
      addFire(p.tx, p.ty, p.fireRadius, p.fireDps, 'bomb');
    }

    // ---------------- 各实体逐帧更新 ----------------
    function updateAim() {
      const target = nearestAnimal();
      state.aimTargetId = target ? target.id : null;
      if (target) {
        state.aimAngle = Math.atan2(target.y - CFG.CANNON.y, target.x - CFG.CANNON.x);
      } else if (state.aimAngle !== 0) {
        // 平滑回正到水平向右
        const next = state.aimAngle * Math.max(0, 1 - 0.12);
        state.aimAngle = Math.abs(next) < 0.01 ? 0 : next;
      }
    }

    function updateProjectiles(dt) {
      const alive = [];
      for (const p of state.projectiles) {
        const step = Math.hypot(p.vx, p.vy) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.travel += step;

        if (p.kind === 'snowball') {
          let hit = null;
          for (const a of state.animals) {
            if (a.dead) continue;
            if (dist(p.x, p.y, a.x, a.y) <= p.radius + a.radius) { hit = a; break; }
          }
          if (hit) { damageAnimal(hit, p.damage, 'snowball'); continue; }
          const out = p.x < -40 || p.x > CFG.WORLD_W + 40 || p.y < -40 || p.y > CFG.WORLD_H + 40;
          if (!out && p.travel < p.maxTravel) alive.push(p);
        } else {
          // 炸弹飞到目标点即爆（飞行途中不碰撞）
          if (p.travel >= p.maxTravel) { detonate(p); continue; }
          alive.push(p);
        }
      }
      state.projectiles = alive;
    }

    function updateFires(dt) {
      for (const f of state.fires) f.ttl -= dt;
      for (const a of state.animals) {
        if (a.dead) continue;
        a.burnEventT = Math.max(0, a.burnEventT - dt);
        for (const f of state.fires) {
          if (f.ttl <= 0) continue;
          if (dist(a.x, a.y, f.x, f.y) <= f.r + a.radius * 0.6) {
            const before = a.hp;
            a.hp -= f.dps * dt;
            a.hitFlash = Math.max(a.hitFlash, 0.06);
            if (a.burnEventT <= 0) {
              a.burnEventT = CFG.BURN_EVENT_GAP;
              emit('burn', { id: a.id, type: a.type, x: a.x, y: a.y, source: f.source });
            }
            if (before > 0 && a.hp <= 0) { killAnimal(a, 'fire'); break; }
          }
        }
      }
      state.fires = state.fires.filter(f => f.ttl > 0);
    }

    function trySummon(boss) {
      const def = ANIMALS.yeti;
      const active = state.animals.filter(a => !a.dead && a.masterId === boss.id).length;
      if (active >= def.summonCap) return;
      const type = def.summonPool[Math.floor(rng() * def.summonPool.length)];
      const minion = spawnAnimal(type, { masterId: boss.id, x: Math.min(CFG.WORLD_W - 60, boss.x + 70), y: boss.y + (rng() - 0.5) * 70 });
      minion.track = boss.track;
      emit('summon', { bossId: boss.id, id: minion.id, type });
    }

    function crashCabin(a) {
      a.dead = true;
      state.cabinHp -= ANIMALS[a.type].cabinDamage;
      state.misses += 1;
      emit('crash', { id: a.id, type: a.type, hp: state.cabinHp });
      if (state.cabinHp <= 0) {
        state.cabinHp = 0;
        state.result = 'lose';
        state.reason = 'cabinDown';
        state.phase = 'done';
        emit('result', { result: 'lose', reason: state.reason });
      }
    }

    function updateAnimals(dt) {
      for (const a of state.animals) {
        if (a.dead) continue;
        a.hitFlash = Math.max(0, a.hitFlash - dt);
        a.x -= a.speed * dt;
        a.phase += dt * 9;

        if (a.type === 'yeti') {
          a.summonT -= dt;
          if (a.summonT <= 0 && a.x < CFG.WORLD_W - 40) {
            a.summonT = ANIMALS.yeti.summonEvery;
            trySummon(a);
          }
        }

        // 越过加农炮即撞上木屋
        if (a.x - a.radius <= CFG.CANNON.x) {
          crashCabin(a);
          if (state.phase === 'done') return;
        }
      }
      state.animals = state.animals.filter(a => !a.dead);
    }

    function finishWin() {
      state.result = 'win';
      state.phase = 'done';
      emit('result', { result: 'win', score: state.score });
    }

    function tick(dt) {
      dt = Math.min(dt, 0.05);
      if (state.phase !== 'playing') return;
      state.time += dt;
      state.cdLeft = Math.max(0, state.cdLeft - dt);
      state.recoilT = Math.max(0, state.recoilT - dt);

      for (const item of state.schedule) {
        if (!item.due && item.at <= state.time) {
          spawnAnimal(item.type);
          item.due = true;
        }
      }

      updateAim();
      updateAnimals(dt);
      if (state.phase === 'done') return;
      updateProjectiles(dt);
      updateFires(dt);
      if (state.phase === 'done') return;

      // 敌人全部消灭后，在飞弹丸已无目标可打，直接清空并判胜（玩家清场后多按几下也不卡结算）
      if (state.spawned >= state.total
        && state.schedule.every(it => it.due)
        && state.animals.length === 0) {
        state.projectiles = [];
        finishWin();
      }
    }

    function animalsRemaining() {
      return state.schedule.filter(it => !it.due).length + state.animals.length;
    }

    return {
      state, startLevel, begin, retry, tick,
      fire, selectWeapon, nearestAnimal, animalsRemaining
    };
  }

  const api = { createGame };
  if (isNode) module.exports = api;
  root.XPEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
