/* 抢滩登陆战：纯逻辑引擎（无 DOM，随机源与事件回调依赖注入）
 * 玩法：第一人称固定碉堡，鼠标移动准星手动瞄准、按住开火；
 * 重机枪无限弹药但连续射击会过热，火箭筒每关 12 发、高伤范围爆炸克制装甲；
 * 步兵冲锋到前沿射击、登陆艇靠岸运兵、坦克厚甲开炮、战机凌空投弹，
 * 飞来的敌弹可以在空中击爆；碉堡 100 血扣完失败，清光本关敌军即胜，共 7 关。 */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.QTData;
  const { CFG, ENEMIES, WEAPONS } = D;

  const W = CFG.WORLD_W;
  const H = CFG.WORLD_H;
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function createGame({ rng = Math.random, onEvent = () => {} } = {}) {
    const state = {
      phase: 'ready',          // ready | playing | done
      level: 1,
      levelCfg: null,
      time: 0,
      score: 0,
      bunkerHp: CFG.BUNKER.hp,
      maxBunkerHp: CFG.BUNKER.hp,
      weapon: 'mg',
      cdLeft: 0,
      heat: 0,
      overheated: false,
      rockets: CFG.RPG_AMMO,
      aim: { x: CFG.MUZZLE.x, y: 480 },
      recoilT: 0,
      enemies: [],
      projectiles: [],         // 玩家射出的机枪弹 / 火箭弹
      enemyShots: [],          // 敌方子弹 / 炮弹 / 炸弹
      blasts: [],              // 爆炸光圈（仅视觉，瞬时伤害已结算）
      schedule: [],
      total: 0,
      spawned: 0,
      kills: { infantry: 0, craft: 0, tank: 0, plane: 0 },
      intercepts: 0,
      escaped: 0,
      result: null,
      reason: '',
      _seq: 0
    };

    const emit = (type, payload) => onEvent(type, payload);
    const uid = () => ++state._seq;

    // ---------------- 关卡与出生时间轴 ----------------
    function buildSchedule(lv) {
      const bag = [];
      for (const type of ['infantry', 'craft', 'tank', 'plane']) {
        for (let i = 0; i < lv.mix[type]; i++) bag.push(type);
      }
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      const list = [];
      let at = 1.1;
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
      state.bunkerHp = CFG.BUNKER.hp;
      state.weapon = 'mg';
      state.cdLeft = 0;
      state.heat = 0;
      state.overheated = false;
      state.rockets = CFG.RPG_AMMO;
      state.aim = { x: CFG.MUZZLE.x, y: 480 };
      state.recoilT = 0;
      state.enemies = [];
      state.projectiles = [];
      state.enemyShots = [];
      state.blasts = [];
      state.schedule = buildSchedule(lv);
      state.total = D.levelTotal(lv);
      state.spawned = 0;
      state.kills = { infantry: 0, craft: 0, tank: 0, plane: 0 };
      state.intercepts = 0;
      state.escaped = 0;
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
      if (state.weapon === id) return true;
      state.weapon = id;
      emit('weaponSwitch', { weapon: id });
      return true;
    }

    function setAim(x, y) {
      const b = CFG.AIM_BOUNDS;
      state.aim.x = clamp(x, b.minX, b.maxX);
      state.aim.y = clamp(y, b.minY, b.maxY);
    }

    function enemyRadius(e) {
      if (e.type === 'plane') return ENEMIES.plane.radius * 1.05;
      return ENEMIES[e.type].radius * D.scaleAt(e.y);
    }

    // ---------------- 敌军生成 ----------------
    function spawnEnemy(type, opts = {}) {
      const def = ENEMIES[type];
      const lv = state.levelCfg;
      const base = {
        id: uid(), type, hp: def.hp, maxHp: def.hp,
        speed: def.speed * lv.speedMul,
        hitFlash: 0, dead: false, phase: rng() * Math.PI * 2, masterId: opts.masterId || null
      };
      let e;
      if (type === 'infantry') {
        const x = opts.x ?? 70 + rng() * 580;
        e = Object.assign(base, {
          x, y: opts.y ?? CFG.BEACH_Y,
          tx: clamp(x + (rng() - 0.5) * 220, 70, 650),
          fireT: def.fireEvery * (0.4 + rng() * 0.6)
        });
      } else if (type === 'craft') {
        const fromLeft = rng() < 0.5;
        e = Object.assign(base, {
          x: fromLeft ? -34 : W + 34,
          y: CFG.HORIZON_Y + 14,
          tx: 130 + rng() * 460,
          mode: 'sailing',           // sailing → landing → retreat
          landT: 0, landed: false
        });
      } else if (type === 'tank') {
        e = Object.assign(base, {
          x: opts.x ?? 90 + rng() * 540,
          y: CFG.BEACH_Y + 12,
          shellT: def.shellEvery * (0.5 + rng() * 0.5)
        });
      } else {
        const dir = rng() < 0.5 ? 1 : -1;
        e = Object.assign(base, {
          x: dir > 0 ? -40 : W + 40,
          y: 118 + rng() * 126,
          dir, dropped: false
        });
      }
      e.r = enemyRadius(e);
      state.enemies.push(e);
      if (!opts.masterId) state.spawned += 1;
      emit('spawn', { id: e.id, type, masterId: e.masterId });
      return e;
    }

    function deployInfantry(craft) {
      for (let i = 0; i < ENEMIES.craft.carry; i++) {
        const s = spawnEnemy('infantry', {
          masterId: craft.id,
          x: clamp(craft.tx + (i - 1.5) * 26, 50, W - 50),
          y: CFG.SEA_Y + 14
        });
        s.fireT = 1 + rng();
      }
      emit('craftLand', { id: craft.id, x: craft.x, y: craft.y });
    }

    // ---------------- 开火 ----------------
    function fire() {
      if (state.phase !== 'playing' || state.cdLeft > 0) return false;
      const w = WEAPONS[state.weapon];
      if (state.weapon === 'mg' && state.overheated) return false;
      if (state.weapon === 'rpg' && state.rockets <= 0) return false;

      const m = CFG.MUZZLE;
      let ang = Math.atan2(state.aim.y - m.y, state.aim.x - m.x);
      state.cdLeft = w.cooldown;
      state.recoilT = 0.09;

      if (state.weapon === 'mg') {
        ang += (rng() - 0.5) * 2 * w.spread;
        state.heat = Math.min(CFG.HEAT.max, state.heat + CFG.HEAT.perShot);
        if (state.heat >= CFG.HEAT.max) {
          state.overheated = true;
          emit('overheat', {});
        }
      } else {
        state.rockets -= 1;
      }

      state.projectiles.push({
        id: uid(),
        kind: state.weapon,
        x: m.x, y: m.y - 10,
        vx: Math.cos(ang) * w.projSpeed,
        vy: Math.sin(ang) * w.projSpeed,
        travel: 0, maxTravel: w.range,
        damage: w.damage, radius: w.projRadius,
        blastRadius: w.blastRadius || 0
      });
      emit(state.weapon === 'mg' ? 'mgFire' : 'rpgFire', { x: m.x, y: m.y - 10, angle: ang });
      return true;
    }

    function damageEnemy(e, amount, source) {
      if (e.dead) return;
      e.hp -= amount;
      e.hitFlash = 0.1;
      emit('hit', { id: e.id, type: e.type, damage: amount, source, x: e.x, y: e.y });
      if (e.hp <= 0) killEnemy(e, source);
    }

    function killEnemy(e, source) {
      if (e.dead) return;
      e.dead = true;
      e.hp = 0;
      const def = ENEMIES[e.type];
      state.score += def.reward;
      state.kills[e.type] += 1;
      emit('kill', { id: e.id, type: e.type, reward: def.reward, source, x: e.x, y: e.y });
    }

    function explodeAt(x, y, radius, damage, source) {
      state.blasts.push({ id: uid(), x, y, r: radius, ttl: 0.32, ttlMax: 0.32 });
      emit('explode', { x, y, r: radius });
      for (const e of state.enemies) {
        if (e.dead) continue;
        if (dist(x, y, e.x, e.y) <= radius + e.r) damageEnemy(e, damage, source);
      }
      // 爆炸同时凌空引爆范围内的敌弹
      for (const s of state.enemyShots) {
        if (!s.dead && dist(x, y, s.x, s.y) <= radius + s.r) intercept(s, source);
      }
    }

    function intercept(s, source) {
      if (s.dead) return;
      s.dead = true;
      state.intercepts += 1;
      state.score += CFG.INTERCEPT_REWARD;
      emit('intercept', { id: s.id, kind: s.kind, x: s.x, y: s.y, source });
    }

    // ---------------- 敌方火力 ----------------
    function fireEnemyShot(e, kind, targetX, dmg, speed) {
      const sx = e.x, sy = e.y;
      const ty = H - 2;
      const ang = Math.atan2(ty - sy, targetX - sx);
      state.enemyShots.push({
        id: uid(), kind, x: sx, y: sy,
        vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
        r: kind === 'bullet' ? 5 : kind === 'shell' ? 8 : 10,
        damage: dmg, dead: false
      });
      emit('enemyFire', { kind, x: sx, y: sy });
    }

    function bunkerHit(s) {
      s.dead = true;
      state.bunkerHp = Math.max(0, state.bunkerHp - s.damage);
      state.blasts.push({ id: uid(), x: clamp(s.x, 40, W - 40), y: H - 14, r: 40, ttl: 0.3, ttlMax: 0.3 });
      emit('bunkerHit', { damage: s.damage, hp: state.bunkerHp, kind: s.kind, x: s.x });
      if (state.bunkerHp <= 0) {
        state.result = 'lose';
        state.reason = 'bunkerDown';
        state.phase = 'done';
        emit('result', { result: 'lose', reason: state.reason });
      }
    }

    // ---------------- 敌军逐帧更新 ----------------
    function updateEnemies(dt) {
      for (const e of state.enemies) {
        if (e.dead) continue;
        e.hitFlash = Math.max(0, e.hitFlash - dt);
        e.phase += dt * 8;

        if (e.type === 'infantry') {
          if (e.y < CFG.FRONT_Y) {
            const dx = e.tx - e.x, dy = CFG.FRONT_Y - e.y;
            const d = Math.hypot(dx, dy) || 1;
            e.x += dx / d * e.speed * dt;
            e.y += dy / d * e.speed * dt;
          } else {
            // 抵达前沿， periodic 向碉堡射击
            e.fireT -= dt;
            if (e.fireT <= 0) {
              e.fireT = ENEMIES.infantry.fireEvery * (0.7 + rng() * 0.6);
              fireEnemyShot(e, 'bullet', CFG.MUZZLE.x + (rng() - 0.5) * 120,
                ENEMIES.infantry.bulletDamage, CFG.ENEMY_SHOT.bulletSpeed);
            }
          }
        } else if (e.type === 'craft') {
          if (e.mode === 'sailing') {
            const dx = e.tx - e.x, dy = CFG.SEA_Y - e.y;
            const d = Math.hypot(dx, dy) || 1;
            e.x += dx / d * e.speed * dt;
            e.y += dy / d * e.speed * dt;
            if (d < 6) { e.mode = 'landing'; e.landT = 0.8; }
          } else if (e.mode === 'landing') {
            e.landT -= dt;
            if (e.landT <= 0 && !e.landed) {
              e.landed = true;
              e.mode = 'retreat';
              deployInfantry(e);
            }
          } else {
            e.y -= e.speed * 0.8 * dt;
            e.x += (e.x < W / 2 ? -1 : 1) * e.speed * 0.35 * dt;
            if (e.y < CFG.HORIZON_Y - 24) e.dead = true; // 撤回外海，无惩罚
          }
        } else if (e.type === 'tank') {
          if (e.y < CFG.TANK_STOP_Y) e.y += e.speed * dt;
          e.shellT -= dt;
          if (e.shellT <= 0) {
            e.shellT = ENEMIES.tank.shellEvery * (0.85 + rng() * 0.3);
            fireEnemyShot(e, 'shell', CFG.MUZZLE.x + (rng() - 0.5) * 160,
              ENEMIES.tank.shellDamage, CFG.ENEMY_SHOT.shellSpeed);
          }
        } else {
          // 战机平飞，越过阵地上空时投弹
          e.x += e.dir * e.speed * dt;
          const overCenter = e.dir > 0 ? e.x > 240 : e.x < W - 240;
          if (!e.dropped && overCenter) {
            e.dropped = true;
            fireEnemyShot(e, 'bomb', e.x + e.dir * 40,
              ENEMIES.plane.bombDamage, CFG.ENEMY_SHOT.bombSpeed);
          }
          if (e.x < -60 || e.x > W + 60) {
            e.dead = true;
            state.escaped += 1;
          }
        }
        e.r = enemyRadius(e);
      }
      state.enemies = state.enemies.filter(e => !e.dead);
    }

    // ---------------- 玩家弹丸 ----------------
    function hitTest(p) {
      // 先撞敌弹（凌空拦截）
      for (const s of state.enemyShots) {
        if (!s.dead && dist(p.x, p.y, s.x, s.y) <= p.radius + s.r) return { shot: s };
      }
      for (const e of state.enemies) {
        if (!e.dead && dist(p.x, p.y, e.x, e.y) <= p.radius + e.r) return { enemy: e };
      }
      return null;
    }

    function updateProjectiles(dt) {
      const alive = [];
      for (const p of state.projectiles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.travel += Math.hypot(p.vx, p.vy) * dt;

        const out = p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40 || p.travel >= p.maxTravel;
        if (p.kind === 'rpg') {
          const hit = out ? null : hitTest(p);
          if (out || hit) {
            // explodeAt 已对范围内敌军造成伤害并凌空引爆敌弹
            explodeAt(p.x, p.y, p.blastRadius, p.damage, 'rpg');
            continue;
          }
        } else {
          const hit = out ? null : hitTest(p);
          if (hit) {
            if (hit.shot) intercept(hit.shot, 'mg');
            else {
              const e = hit.enemy;
              const factor = ENEMIES[e.type].armorMg;
              damageEnemy(e, Math.max(1, Math.round(p.damage * factor)), 'mg');
            }
            continue;
          }
          if (out) continue;
        }
        alive.push(p);
      }
      state.projectiles = alive;
    }

    function updateEnemyShots(dt) {
      for (const s of state.enemyShots) {
        if (s.dead) continue;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.y >= H - 2 || s.x < -30 || s.x > W + 30) {
          if (s.y >= H - 2) bunkerHit(s);
          else s.dead = true;
        }
      }
      state.enemyShots = state.enemyShots.filter(s => !s.dead);
    }

    function updateBlasts(dt) {
      for (const b of state.blasts) b.ttl -= dt;
      state.blasts = state.blasts.filter(b => b.ttl > 0);
    }

    function finishWin() {
      state.result = 'win';
      state.phase = 'done';
      state.projectiles = [];
      state.enemyShots = [];
      emit('result', { result: 'win', score: state.score });
    }

    function tick(dt) {
      dt = Math.min(dt, 0.05);
      if (state.phase !== 'playing') return;
      state.time += dt;
      state.cdLeft = Math.max(0, state.cdLeft - dt);
      state.recoilT = Math.max(0, state.recoilT - dt);

      // 机枪持续散热；过热锁定后必须降到 coolResume 才能重新开火
      state.heat = Math.max(0, state.heat - CFG.HEAT.coolRate * dt);
      if (state.overheated && state.heat <= CFG.HEAT.coolResume) {
        state.overheated = false;
        emit('coolReady', {});
      }

      for (const item of state.schedule) {
        if (!item.due && item.at <= state.time) {
          spawnEnemy(item.type);
          item.due = true;
        }
      }

      updateEnemies(dt);
      if (state.phase === 'done') return;
      updateProjectiles(dt);
      updateEnemyShots(dt);
      if (state.phase === 'done') return;
      updateBlasts(dt);

      if (state.spawned >= state.total
        && state.schedule.every(it => it.due)
        && state.enemies.length === 0) {
        finishWin();
      }
    }

    // 威胁最大的活体目标（自动玩家与测试辅助用）
    function nearestThreat() {
      let best = null, bestD = Infinity;
      for (const e of state.enemies) {
        if (e.dead) continue;
        const d = dist(CFG.MUZZLE.x, H, e.x, e.y);
        if (d < bestD) { bestD = d; best = e; }
      }
      return best;
    }

    function enemiesRemaining() {
      return state.schedule.filter(it => !it.due).length + state.enemies.length;
    }

    return {
      state, startLevel, begin, retry, tick,
      setAim, fire, selectWeapon, nearestThreat, enemiesRemaining
    };
  }

  const api = { createGame };
  if (isNode) module.exports = api;
  root.QTEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
