/* 阵地保卫战：纯逻辑引擎（无 DOM，随机源与事件回调依赖注入） */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.ZDData;
  const { CFG } = D;

  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  function createGame({ rng = Math.random, onEvent = () => {} } = {}) {
    const state = {
      phase: 'ready',         // ready | playing | done
      level: 1,
      levelCfg: null,
      time: 0,
      base: { x: CFG.CENTER, y: CFG.CENTER, r: CFG.BASE_R },
      towers: [],
      enemies: [],
      bullets: [],
      shells: [],
      blasts: [],
      flashes: [],
      spawnQueue: [],
      selectedId: 0,         // 当前选中的防御塔 id（单独配武器 / 手动火炮）
      ultCd: 0,
      result: null,
      reason: '',
      kills: { soldier: 0, tank: 0, boss: 0 },
      _seq: 0
    };

    const emit = (type, payload) => onEvent(type, payload);

    function uid() { return ++state._seq; }

    function buildQueue(lv) {
      const q = [];
      for (let i = 0; i < lv.soldiers; i++) {
        q.push({ type: 'soldier', at: 1 + i * lv.soldierGap });
      }
      for (let i = 0; i < lv.tanks; i++) {
        q.push({ type: 'tank', at: 4.5 + i * lv.tankGap });
      }
      const lastAt = q.reduce((m, s) => Math.max(m, s.at), 0);
      for (let i = 0; i < lv.bosses; i++) {
        q.push({ type: 'boss', at: lastAt + 3 + i * 6 });
      }
      return q.sort((a, b) => a.at - b.at);
    }

    function startLevel(id) {
      const lv = D.LEVELS[id - 1];
      const prev = state.towers;
      state.phase = 'ready';
      state.level = id;
      state.levelCfg = lv;
      state.time = 0;
      // 同序号塔继承上一关的武器配置，新增的塔默认机枪
      state.towers = D.towerPositions(id).map((p, i) => ({
        id: i, x: p.x, y: p.y, hp: CFG.TOWER_HP, maxHp: CFG.TOWER_HP,
        alive: true, respawnT: 0,
        weapon: prev[i] ? prev[i].weapon : 'gun',
        gunCd: 0, cannonCd: 0, aim: null
      }));
      state.selectedId = 0;
      state.enemies = [];
      state.bullets = [];
      state.shells = [];
      state.blasts = [];
      state.flashes = [];
      state.spawnQueue = buildQueue(lv);
      state.ultCd = 0;
      state.result = null;
      state.reason = '';
      state.kills = { soldier: 0, tank: 0, boss: 0 };
    }

    function begin() {
      if (state.phase === 'ready') state.phase = 'playing';
    }

    function selectedTower() {
      return state.towers.find(t => t.id === state.selectedId) || state.towers[0] || null;
    }

    // 选中某座防御塔（单独配置它的武器）
    function selectTower(id) {
      if (state.towers.some(t => t.id === id)) {
        state.selectedId = id;
        return true;
      }
      return false;
    }

    // 点选命中：返回点击位置附近的塔
    function towerAt(x, y) {
      let best = null, bd = CFG.TOWER_TOUCH_R;
      for (const t of state.towers) {
        const d = dist(x, y, t.x, t.y);
        if (d <= bd) { bd = d; best = t; }
      }
      return best;
    }

    // 切换选中塔的武器形态（机枪 / 火炮），各塔独立
    function setWeapon(w) {
      if (w !== 'gun' && w !== 'cannon') return false;
      const t = selectedTower();
      if (!t) return false;
      t.weapon = w;
      return true;
    }

    function cycleTower() {
      if (!state.towers.length) return null;
      const idx = state.towers.findIndex(t => t.id === state.selectedId);
      const next = state.towers[(idx + 1) % state.towers.length];
      state.selectedId = next.id;
      return next;
    }

    function spawnEnemy(type) {
      const def = CFG[type.toUpperCase()];
      const angle = rng() * Math.PI * 2;
      const e = {
        id: uid(), type,
        x: CFG.CENTER + Math.cos(angle) * CFG.SPAWN_R,
        y: CFG.CENTER + Math.sin(angle) * CFG.SPAWN_R,
        hp: def.hp, maxHp: def.hp,
        speed: def.speed, radius: def.radius,
        attackT: 0, walkPhase: rng() * Math.PI * 2
      };
      state.enemies.push(e);
      emit('spawn', { id: e.id, type });
      return e;
    }

    function nearestEnemy(x, y, maxRange) {
      let best = null, bd = maxRange == null ? Infinity : maxRange;
      for (const e of state.enemies) {
        const d = dist(x, y, e.x, e.y);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    }

    function nearestAliveTower(x, y) {
      let best = null, bd = Infinity;
      for (const t of state.towers) {
        if (!t.alive) continue;
        const d = dist(x, y, t.x, t.y);
        if (d < bd) { bd = d; best = t; }
      }
      return best;
    }

    // 机枪塔自动开火：各自锁定射程内最近敌人，射速独立节流
    function updateTowerGuns(dt) {
      for (const t of state.towers) {
        if (!t.alive || t.weapon !== 'gun') continue;
        t.gunCd = Math.max(0, t.gunCd - dt);
        if (t.gunCd > 0) continue;
        const target = nearestEnemy(t.x, t.y, CFG.GUN.range);
        if (!target) continue;
        t.gunCd = CFG.GUN.interval;
        t.aim = Math.atan2(target.y - t.y, target.x - t.x);
        state.bullets.push({
          id: uid(), x: t.x, y: t.y,
          tx: target.x, ty: target.y, targetId: target.id, life: 1.2
        });
        emit('gunFire', { id: t.id });
      }
    }

    // 火炮：由选中的火炮塔手动发射；选中塔不能开炮时，自动改用任一就绪火炮塔
    function fireAt(x, y) {
      if (state.phase !== 'playing') return false;
      let gun = selectedTower();
      if (!gun || !gun.alive || gun.weapon !== 'cannon') {
        gun = state.towers.find(t => t.alive && t.weapon === 'cannon' && t.cannonCd <= 0) || null;
      }
      if (!gun) { emit('noCannon', null); return false; }
      if (gun.cannonCd > 0) return false;
      gun.cannonCd = CFG.CANNON.cooldown;
      state.selectedId = gun.id;
      state.shells.push({ id: uid(), sx: gun.x, sy: gun.y, x: gun.x, y: gun.y, tx: x, ty: y });
      emit('cannonFire', { id: gun.id });
      return true;
    }

    // 绝技：全屏清场
    function fireUlt() {
      if (state.phase !== 'playing' || state.ultCd > 0) return false;
      state.ultCd = CFG.ULT.cooldown;
      state.flashes.push({ t: CFG.ULT.flashTime, max: CFG.ULT.flashTime });
      for (const e of state.enemies.slice()) {
        const dmg = e.type === 'boss' ? CFG.ULT.bossDamage : CFG.ULT.minionDamage;
        damageEnemy(e, dmg, 'ult');
      }
      emit('ult', null);
      return true;
    }

    function damageEnemy(e, amount, source) {
      if (e.hp <= 0) return;
      e.hp -= amount;
      emit('hit', { id: e.id, type: e.type, source });
      if (e.hp <= 0) {
        state.kills[e.type] += 1;
        emit('kill', { id: e.id, type: e.type, source });
      }
    }

    function gunDamageFor(type) {
      if (type === 'tank') return CFG.GUN.damage * CFG.GUN.tankFactor;
      if (type === 'boss') return CFG.GUN.damage * CFG.GUN.bossFactor;
      return CFG.GUN.damage;
    }

    function cannonDamageFor(type) {
      if (type === 'boss') return CFG.CANNON.damage * CFG.CANNON.bossFactor;
      return CFG.CANNON.damage * CFG.CANNON.tankFactor;
    }

    function explode(x, y) {
      state.blasts.push({ x, y, r: CFG.CANNON.radius, t: 0.35, max: 0.35 });
      for (const e of state.enemies.slice()) {
        if (dist(x, y, e.x, e.y) <= CFG.CANNON.radius + e.radius) {
          damageEnemy(e, cannonDamageFor(e.type), 'cannon');
        }
      }
      emit('blast', { x, y });
    }

    function updateTowers(dt) {
      for (const t of state.towers) {
        if (!t.alive) {
          t.respawnT -= dt;
          if (t.respawnT <= 0) {
            t.alive = true;
            t.hp = t.maxHp;
            t.gunCd = 0;
            t.cannonCd = 0;
            emit('towerUp', { id: t.id });
          }
          continue;
        }
        if (t.weapon === 'cannon') t.cannonCd = Math.max(0, t.cannonCd - dt);
      }
    }

    function updateEnemies(dt) {
      for (const e of state.enemies) {
        if (e.hp <= 0) continue;
        e.walkPhase += dt * 6;
        const def = CFG[e.type.toUpperCase()];
        const tower = nearestAliveTower(e.x, e.y);

        // 战车 / Boss：射程内有存活塔时停下拆塔
        if (def.attackDamage > 0 && tower) {
          const td = dist(e.x, e.y, tower.x, tower.y);
          if (td <= def.attackRange) {
            e.attackT -= dt;
            if (e.attackT <= 0) {
              e.attackT = def.attackInterval;
              tower.hp -= def.attackDamage;
              emit('towerHit', { id: tower.id, type: e.type });
              if (tower.hp <= 0) {
                tower.hp = 0;
                tower.alive = false;
                tower.respawnT = CFG.TOWER_RESPAWN;
                emit('towerDown', { id: tower.id });
              }
            }
            continue;
          }
        }

        // 向阵地中心推进（防御塔不阻挡敌人）
        const d = dist(e.x, e.y, CFG.CENTER, CFG.CENTER);
        const nx = (CFG.CENTER - e.x) / d;
        const ny = (CFG.CENTER - e.y) / d;
        e.x += nx * e.speed * dt;
        e.y += ny * e.speed * dt;

        // 侵入阵地即失败
        if (dist(e.x, e.y, CFG.CENTER, CFG.CENTER) <= CFG.BASE_R + e.radius * 0.5) {
          finishLose('breach');
          return;
        }
      }
    }

    function updateBullets(dt) {
      for (const b of state.bullets) {
        b.life -= dt;
        const d = dist(b.x, b.y, b.tx, b.ty);
        const step = CFG.GUN.bulletSpeed * dt;
        if (d <= step) { b.x = b.tx; b.y = b.ty; b.life = 0; }
        else {
          b.x += (b.tx - b.x) / d * step;
          b.y += (b.ty - b.y) / d * step;
        }
        // 命中沿途敌人
        for (const e of state.enemies) {
          if (e.hp <= 0) continue;
          if (dist(b.x, b.y, e.x, e.y) <= e.radius + 5) {
            damageEnemy(e, gunDamageFor(e.type), 'gun');
            b.life = 0;
            break;
          }
        }
      }
      state.bullets = state.bullets.filter(b => b.life > 0);
    }

    function updateShells(dt) {
      for (const s of state.shells) {
        const d = dist(s.x, s.y, s.tx, s.ty);
        const step = CFG.CANNON.shellSpeed * dt;
        if (d <= step) { explode(s.tx, s.ty); s.dead = true; }
        else {
          s.x += (s.tx - s.x) / d * step;
          s.y += (s.ty - s.y) / d * step;
        }
      }
      state.shells = state.shells.filter(s => !s.dead);
    }

    function updateFx(dt) {
      for (const z of state.blasts) z.t -= dt;
      state.blasts = state.blasts.filter(z => z.t > 0);
      for (const f of state.flashes) f.t -= dt;
      state.flashes = state.flashes.filter(f => f.t > 0);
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

      // 刷兵
      while (state.spawnQueue.length && state.spawnQueue[0].at <= state.time) {
        spawnEnemy(state.spawnQueue.shift().type);
      }

      // 全局绝技冷却；机枪/火炮冷却挂在各自塔上
      state.ultCd = Math.max(0, state.ultCd - dt);

      updateTowers(dt);
      updateTowerGuns(dt);
      updateEnemies(dt);
      if (state.phase === 'done') return;
      updateBullets(dt);
      updateShells(dt);
      updateFx(dt);

      // 清理死亡敌人
      state.enemies = state.enemies.filter(e => e.hp > 0);

      // 胜利：队列清空且场上无敌人
      if (!state.spawnQueue.length && !state.enemies.length) finishWin();
    }

    function enemiesRemaining() {
      return state.spawnQueue.length + state.enemies.length;
    }

    function retry() { startLevel(state.level); }

    return {
      state, startLevel, begin, retry, tick,
      setWeapon, selectTower, cycleTower, selectedTower, towerAt,
      fireAt, fireUlt,
      enemiesRemaining, nearestEnemy
    };
  }

  const api = { createGame };
  if (isNode) module.exports = api;
  root.ZDEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
