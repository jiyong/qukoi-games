/* 坦克大作战：纯逻辑引擎（无 DOM，随机源与事件回调依赖注入）
 * 俯视角四向坦克战：13×13 网格战场、可破坏砖墙/钢板、草丛隐身、水域隔车不隔弹、
 * 冰面滑行、油桶连环爆、基地鹰徽保卫；6 种敌兵与双 Boss、4 级主炮、掉落道具、
 * 充能大招与过关三选一 Buff。清光本关敌军即胜，坦克装甲耗尽或基地被毁即败。 */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.TBData;
  const { CFG, TILE_T, BLOCK_TANK, DIRS, DIR_ORDER, ENEMIES, POWER, BUFFS, LEVELS } = D;

  const TILE = CFG.TILE;
  const WORLD = CFG.WORLD;
  const HW = CFG.TANK / 2;                 // 普通坦克碰撞半宽 21
  const BOSS_HW = TILE - 3;              // 2×2 Boss 碰撞半宽 45
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const center = (cell) => cell * TILE + TILE / 2;
  const cellOf = (px) => Math.floor(px / TILE);
  const rectsOverlap = (ax, ay, ahw, bx, by, bhw) =>
    Math.abs(ax - bx) < ahw + bhw && Math.abs(ay - by) < ahw + bhw;

  function createGame({ rng = Math.random, onEvent = () => {} } = {}) {
    const state = {
      phase: 'ready',          // ready | playing | paused | done
      result: null,            // win | lose
      reason: '',
      level: 1,
      levelCfg: null,
      time: 0,
      score: 0,
      grid: [],
      barrels: [],             // 油桶格坐标 {x,y}
      player: null,
      enemies: [],
      bullets: [],
      pickups: [],
      blasts: [],
      warnLines: [],           // 堡垒激光预警 {dir, t}
      queue: [],
      queueIdx: 0,
      bossState: null,        // null（无 Boss）| pending | alive | dead
      spawnT: 1.0,
      total: 0,
      killed: 0,
      empT: 0,
      shieldT: 0,
      ultCharge: 0,
      meta: null,
      buffChoices: [],
      input: { dir: null, firing: false },
      _seq: 0
    };

    const emit = (type, payload) => onEvent(type, payload || {});
    const uid = () => ++state._seq;

    // ---------------- 局内元数据（三选一 Buff 持续整局） ----------------
    function freshMeta() {
      return {
        fireRateMul: 1, maxHpBonus: 0, killHeal: false,
        moveMul: 1, dmgBonus: 0, startPower: 0, healCounter: 0
      };
    }

    function startRun() {
      state.meta = freshMeta();
      state.score = 0;
      startLevel(1);
    }

    function startLevel(id) {
      const lv = LEVELS[id - 1];
      state.phase = 'ready';
      state.result = null;
      state.reason = '';
      state.level = id;
      state.levelCfg = lv;
      state.time = 0;
      state.grid = D.parseMap(lv.map);
      state.barrels = [];
      for (let y = 0; y < CFG.ROWS; y++) {
        for (let x = 0; x < CFG.COLS; x++) {
          if (state.grid[y][x].t === TILE_T.BARREL) state.barrels.push({ x, y });
        }
      }
      state.enemies = [];
      state.bullets = [];
      state.pickups = [];
      state.blasts = [];
      state.warnLines = [];
      state.queue = lv.queue.slice();
      state.queueIdx = 0;
      state.bossState = lv.boss ? 'pending' : null;
      state.spawnT = 0.8;
      state.total = lv.queue.length + (lv.boss ? 1 : 0);
      state.killed = 0;
      state.empT = 0;
      state.shieldT = 0;
      state.ultCharge = id === 1 ? 0 : state.ultCharge;
      state.input = { dir: null, firing: false };

      if (!state.meta) state.meta = freshMeta();
      const m = state.meta;
      const maxHp = CFG.PLAYER_HP + m.maxHpBonus;
      state.player = {
        id: uid(), side: 'player', type: 'player',
        x: center(CFG.PLAYER_SPAWN.x), y: center(CFG.PLAYER_SPAWN.y),
        hw: HW, dir: 'up', speed: CFG.PLAYER_SPEED * m.moveMul,
        hp: maxHp, maxHp, power: clamp(1 + m.startPower, 1, 4),
        fireCd: 0, hurtT: 0, bornT: 1.0, slideDir: null, moving: false
      };
      state.buffChoices = [];
    }

    function begin() {
      if (state.phase === 'ready') state.phase = 'playing';
    }

    function pause() { if (state.phase === 'playing') state.phase = 'paused'; }
    function resume() { if (state.phase === 'paused') state.phase = 'playing'; }

    function retryLevel() { startLevel(state.level); }

    // ---------------- 三选一 Buff ----------------
    function rollBuffs() {
      const bag = BUFFS.slice();
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      state.buffChoices = bag.slice(0, 3).map(b => b.id);
      return state.buffChoices;
    }

    function chooseBuff(id) {
      const def = BUFFS.find(b => b.id === id);
      if (!def || state.buffChoices.indexOf(id) < 0) return false;
      def.apply(state.meta);
      state.buffChoices = [];
      // 装甲与火力立即结算到下一关开局；本关内也即时提升上限
      const p = state.player;
      const newMax = CFG.PLAYER_HP + state.meta.maxHpBonus;
      if (newMax > p.maxHp) { p.maxHp = newMax; p.hp = newMax; }
      emit('buff', { id });
      return true;
    }

    // ---------------- 地形查询 ----------------
    function inBounds(cx, cy) { return cx >= 0 && cy >= 0 && cx < CFG.COLS && cy < CFG.ROWS; }
    function tileAtCell(cx, cy) {
      if (!inBounds(cx, cy)) return TILE_T.STEEL;   // 场外按钢墙处理
      return state.grid[cy][cx].t;
    }
    function tankBlocked(t) { return BLOCK_TANK.has(t) || t === TILE_T.BARREL; }

    // 矩形（中心 x,y，半宽 hw）是否与阻挡格或其他坦克重叠
    function rectFree(x, y, hw, self) {
      const x0 = x - hw, x1 = x + hw, y0 = y - hw, y1 = y + hw;
      if (x0 < 0 || y0 < 0 || x1 > WORLD || y1 > WORLD) return false;
      const cxs = [cellOf(x0), cellOf(x1), cellOf(x)];
      const cys = [cellOf(y0), cellOf(y1), cellOf(y)];
      for (const cy of cys) {
        for (const cx of cxs) {
          if (tankBlocked(tileAtCell(cx, cy))) return false;
        }
      }
      for (const t of allTanks()) {
        if (t === self || t.dead) continue;
        if (rectsOverlap(x, y, hw, t.x, t.y, t.hw)) return false;
      }
      return true;
    }

    function allTanks() {
      return state.player ? [state.player].concat(state.enemies) : state.enemies.slice();
    }

    function onIce(t) {
      return tileAtCell(cellOf(t.x), cellOf(t.y)) === TILE_T.ICE;
    }

    // ---------------- 移动（轴向 + 转角吸附 + 冰面惯性） ----------------
    function tryMove(t, dir, dist) {
      const v = DIRS[dir];
      let nx = t.x + v.x * dist;
      let ny = t.y + v.y * dist;
      // 转向时垂直轴向最近格线吸附（阈值内）
      if (t.dir !== dir) {
        if (v.x !== 0) {
          const target = center(cellOf(t.y));
          const diff = target - t.y;
          if (Math.abs(diff) <= CFG.SNAP) ny = t.y + diff;
        } else {
          const target = center(cellOf(t.x));
          const diff = target - t.x;
          if (Math.abs(diff) <= CFG.SNAP) nx = t.x + diff;
        }
      }
      if (rectFree(nx, ny, t.hw, t)) {
        t.x = nx; t.y = ny; t.dir = dir;
        return true;
      }
      // 阻挡：逐像素贴边
      const steps = Math.max(1, Math.ceil(dist));
      let ok = false;
      for (let i = 0; i < steps; i++) {
        const ax = t.x + v.x;
        const ay = t.y + v.y;
        if (rectFree(ax, ay, t.hw, t)) { t.x = ax; t.y = ay; ok = true; } else break;
      }
      t.dir = dir;
      return ok;
    }

    // ---------------- 敌军生成 ----------------
    function spawnPointFree(x, y) {
      const px = center(x), py = center(y);
      for (const t of allTanks()) {
        if (rectsOverlap(px, py, HW, t.x, t.y, t.hw)) return false;
      }
      const tt = tileAtCell(x, y);
      return !tankBlocked(tt);
    }

    function spawnEnemy(type, opts) {
      opts = opts || {};
      const def = ENEMIES[type];
      const spawn = opts.spawn || CFG.ENEMY_SPAWNS[Math.floor(rng() * 3)];
      if (!spawnPointFree(spawn.x, spawn.y)) return null;
      const e = {
        id: uid(), side: 'enemy', type,
        x: center(spawn.x), y: center(spawn.y), hw: HW,
        dir: 'down', speed: def.speed,
        hp: def.hp, maxHp: def.hp,
        fireCd: def.fire * (0.5 + rng() * 0.5),
        decideT: 0, bumpT: 0, hitFlash: 0, bornT: 1.0,
        summoned: !!opts.summoned, dead: false,
        boss: null, bossT: 0
      };
      state.enemies.push(e);
      emit('spawn', { id: e.id, type, x: e.x, y: e.y });
      return e;
    }

    function spawnBoss() {
      const kind = state.levelCfg.boss;
      if (kind === 'twin') {
        const e = {
          id: uid(), side: 'enemy', type: 'twin',
          x: center(5.5), y: center(1.5), hw: BOSS_HW,
          dir: 'left', speed: 34, hp: 26, maxHp: 26,
          fireCd: 1.2, decideT: 0, bumpT: 0, hitFlash: 0, bornT: 1.2,
          summoned: false, dead: false, boss: 'twin', bossT: 4
        };
        state.enemies.push(e);
        state.bossState = 'alive';
        emit('spawn', { id: e.id, type: 'twin', x: e.x, y: e.y, boss: true });
      } else if (kind === 'fortress') {
        const e = {
          id: uid(), side: 'enemy', type: 'fortress',
          x: center(5.5), y: center(1.5), hw: BOSS_HW,
          dir: 'down', speed: 0, hp: 40, maxHp: 40,
          fireCd: 9, decideT: 0, bumpT: 0, hitFlash: 0, bornT: 1.2,
          summoned: false, dead: false, boss: 'fortress',
          bossT: 2.5, laserPhase: 'idle'
        };
        state.enemies.push(e);
        state.bossState = 'alive';
        emit('spawn', { id: e.id, type: 'fortress', x: e.x, y: e.y, boss: true });
      }
    }

    // ---------------- 开火 ----------------
    function addBullet(opts) {
      state.bullets.push({
        id: uid(), dead: false, hits: {},
        x: opts.x, y: opts.y, dir: opts.dir,
        vx: DIRS[opts.dir].x * opts.speed,
        vy: DIRS[opts.dir].y * opts.speed,
        speed: opts.speed, dmg: opts.dmg,
        side: opts.side, pierce: !!opts.pierce,
        breakSteel: !!opts.breakSteel, laser: !!opts.laser
      });
    }

    function muzzle(t, dir, lateral) {
      const v = DIRS[dir];
      return {
        x: t.x + v.x * (t.hw + 4) + (-v.y) * lateral,
        y: t.y + v.y * (t.hw + 4) + v.x * lateral
      };
    }

    function playerFire() {
      const p = state.player;
      const pw = POWER[p.power];
      p.fireCd = pw.cd * state.meta.fireRateMul;
      const dmg = pw.dmg + state.meta.dmgBonus;
      pw.offsets.forEach(off => {
        const m = muzzle(p, p.dir, off * TILE);
        addBullet({
          x: m.x, y: m.y, dir: p.dir, speed: pw.speed, dmg,
          side: 'player', pierce: pw.pierce, breakSteel: pw.breakSteel, laser: pw.laser
        });
      });
      // T 型副炮
      for (let s = 0; s < pw.sides; s++) {
        const sideDir = p.dir === 'up' || p.dir === 'down' ? (s === 0 ? 'left' : 'right')
          : (s === 0 ? 'up' : 'down');
        const m = muzzle(p, sideDir, 0);
        addBullet({
          x: m.x, y: m.y, dir: sideDir, speed: pw.speed, dmg,
          side: 'player', pierce: false, breakSteel: false, laser: false
        });
      }
      emit('fire', { side: 'player', x: p.x, y: p.y, dir: p.dir, laser: pw.laser });
    }

    function enemyFire(e) {
      const m = muzzle(e, e.dir, 0);
      const def = e.boss ? { dmg: 1 } : ENEMIES[e.type];
      addBullet({
        x: m.x, y: m.y, dir: e.dir, speed: CFG.BULLET_SPEED,
        dmg: def.dmg || 1, side: 'enemy', pierce: false, breakSteel: false
      });
      emit('fire', { side: 'enemy', x: e.x, y: e.y, dir: e.dir });
    }

    // ---------------- 伤害与击毁 ----------------
    function damageTank(t, dmg, source) {
      if (t.dead) return;
      if (t.side === 'player') {
        const p = state.player;
        if (p.hurtT > 0 || p.bornT > 0) return;
        p.hp -= dmg;
        p.hurtT = 0.9;
        emit('hurt', { hp: p.hp });
        if (p.hp <= 0) lose('playerDown');
        return;
      }
      if (t.bornT > 0) return;
      // Boss 正面免疫：子弹从其炮口所指方向迎面而来
      if (t.boss === 'twin' && source && source.dir === t.dir) return;
      t.hp -= dmg;
      t.hitFlash = 0.12;
      emit('hit', { id: t.id, hp: t.hp });
      if (t.hp <= 0) killTank(t);
    }

    function killTank(t) {
      if (t.dead) return;
      t.dead = true;
      t.hp = 0;
      state.killed += 1;
      if (t.boss) state.bossState = 'dead';
      const reward = t.boss ? 1000 : ENEMIES[t.type].score;
      state.score += reward;
      state.ultCharge = Math.min(100, state.ultCharge + (t.boss ? 30 : 14));
      emit('kill', { id: t.id, type: t.type, boss: !!t.boss, reward, x: t.x, y: t.y });

      // 吸血弹头
      if (state.meta.killHeal && t.side === 'enemy') {
        state.meta.healCounter += 1;
        if (state.meta.healCounter >= 3) {
          state.meta.healCounter = 0;
          const p = state.player;
          if (p.hp < p.maxHp) { p.hp += 1; emit('heal', { hp: p.hp }); }
        }
      }
      // 自爆工兵车殉爆
      if (t.type === 'bomber') explode(t.x, t.y, TILE * 1.25, 2, 'enemy', true);
      // 道具掉落（召唤物与 Boss 不掉普通道具）
      if (!t.summoned && !t.boss && rng() < CFG.PICKUP_DROP) dropPickup(t.x, t.y);
    }

    function lose(reason) {
      if (state.phase === 'done') return;
      state.phase = 'done';
      state.result = 'lose';
      state.reason = reason;
      emit('result', { result: 'lose', reason });
    }

    function win() {
      if (state.phase === 'done') return;
      state.phase = 'done';
      state.result = 'win';
      state.bullets = [];
      emit('result', { result: 'win', score: state.score });
    }

    // ---------------- 油桶与爆炸 ----------------
    function explode(x, y, radius, dmg, source, noChain) {
      state.blasts.push({ id: uid(), x, y, r: radius, ttl: 0.35, ttlMax: 0.35 });
      emit('explode', { x, y, r: radius });
      // 范围内坦克
      for (const t of allTanks()) {
        if (t.dead) continue;
        if (Math.hypot(t.x - x, t.y - y) <= radius + t.hw * 0.6) {
          if (t.side === 'player') damageTank(t, dmg, source);
          else if (t.bornT <= 0) damageTank(t, dmg, source);
        }
      }
      // 3×3 地形破坏（砖墙与油桶）
      const ccx = cellOf(x), ccy = cellOf(y);
      const reach = Math.ceil(radius / TILE);
      for (let cy = ccy - reach; cy <= ccy + reach; cy++) {
        for (let cx = ccx - reach; cx <= ccx + reach; cx++) {
          if (!inBounds(cx, cy)) continue;
          const cell = state.grid[cy][cx];
          const d = Math.hypot(center(cx) - x, center(cy) - y);
          if (d > radius + TILE * 0.4) continue;
          if (cell.t === TILE_T.BRICK) cell.t = TILE_T.EMPTY;
        }
      }
      if (noChain) return;
      // 连锁油桶
      const next = [];
      state.barrels = state.barrels.filter(b => {
        const d = Math.hypot(center(b.x) - x, center(b.y) - y);
        if (d <= radius + TILE * 0.6) {
          state.grid[b.y][b.x].t = TILE_T.EMPTY;
          next.push({ x: center(b.x), y: center(b.y) });
          return false;
        }
        return true;
      });
      next.forEach(p => explode(p.x, p.y, TILE * 1.5, dmg, source));
    }

    function detonateBarrelAt(cx, cy) {
      const idx = state.barrels.findIndex(b => b.x === cx && b.y === cy);
      if (idx < 0) return false;
      state.barrels.splice(idx, 1);
      state.grid[cy][cx].t = TILE_T.EMPTY;
      explode(center(cx), center(cy), TILE * 1.5, 2, 'bullet');
      return true;
    }

    // ---------------- 道具 ----------------
    const PICK_KINDS = ['power', 'shield', 'emp', 'nuke'];
    function dropPickup(x, y, kind) {
      kind = kind || PICK_KINDS[Math.floor(rng() * PICK_KINDS.length)];
      state.pickups.push({ id: uid(), kind, x, y, ttl: 18 });
      emit('drop', { kind, x, y });
    }

    function collectPickup(pk) {
      const p = state.player;
      if (pk.kind === 'power') {
        if (p.power < 4) { p.power += 1; emit('powerup', { kind: pk.kind, power: p.power }); }
        else state.score += 200;
      } else if (pk.kind === 'shield') {
        state.shieldT = CFG.SHIELD_SEC;
        emit('powerup', { kind: pk.kind, ttl: state.shieldT });
      } else if (pk.kind === 'emp') {
        state.empT = CFG.EMP_SEC;
        emit('powerup', { kind: pk.kind, ttl: state.empT });
      } else if (pk.kind === 'nuke') {
        emit('powerup', { kind: pk.kind });
        for (const e of state.enemies.slice()) {
          if (e.dead) continue;
          if (e.boss) damageTank(e, 3, 'nuke');
          else killTank(e);
        }
        state.blasts.push({ id: uid(), x: WORLD / 2, y: WORLD / 2, r: WORLD, ttl: 0.6, ttlMax: 0.6 });
      }
    }

    // ---------------- 大招（全屏轰炸，充能 100） ----------------
    function ult() {
      if (state.phase !== 'playing' || state.ultCharge < 100) return false;
      for (const e of state.enemies.slice()) {
        if (e.dead) continue;
        state.blasts.push({ id: uid(), x: e.x, y: e.y, r: TILE, ttl: 0.4, ttlMax: 0.4 });
        if (e.boss) damageTank(e, 3, 'ult');
        else killTank(e);
      }
      state.ultCharge = 0; // 大招击杀的回充在释放后统一清零
      emit('ult', {});
      return true;
    }

    // ---------------- 输入 ----------------
    function setMove(dir) {
      if (DIR_ORDER.indexOf(dir) < 0) return;
      state.input.dir = dir;
    }
    function clearMove() { state.input.dir = null; }
    function setFiring(v) { state.input.firing = !!v; }

    // ---------------- 玩家更新 ----------------
    function updatePlayer(dt) {
      const p = state.player;
      p.hurtT = Math.max(0, p.hurtT - dt);
      p.bornT = Math.max(0, p.bornT - dt);
      p.fireCd = Math.max(0, p.fireCd - dt);

      const want = state.input.dir;
      if (want) {
        p.moving = true;
        tryMove(p, want, p.speed * dt);
        p.slideDir = want;
      } else if (p.slideDir && onIce(p)) {
        // 冰面惯性滑行，撞墙即停
        const moved = tryMove(p, p.slideDir, p.speed * 0.92 * dt);
        if (!moved) p.slideDir = null;
      } else {
        p.moving = false;
        p.slideDir = null;
      }

      if (state.input.firing && p.fireCd <= 0) playerFire();

      // 拾取道具
      state.pickups = state.pickups.filter(pk => {
        if (rectsOverlap(p.x, p.y, p.hw, pk.x, pk.y, 14)) {
          collectPickup(pk);
          return false;
        }
        return true;
      });
    }

    // ---------------- 敌方 AI ----------------
    function blockedFor(e, dir) {
      const v = DIRS[dir];
      const probe = CFG.TANK * 0.35;
      return !rectFree(e.x + v.x * probe, e.y + v.y * probe, e.hw, e);
    }

    function pickDir(e) {
      const base = CFG.BASE;
      const bx = center(base.x), by = center(base.y);
      const dirs = DIR_ORDER.filter(d => d !== opposite(e.dir));
      const feasible = dirs.filter(d => !blockedFor(e, d));
      const pool = feasible.length ? feasible : DIR_ORDER;
      if (rng() < 0.35) return pool[Math.floor(rng() * pool.length)];
      // 贪心朝基地方向
      if (Math.abs(e.x - bx) > TILE * 0.4 && rng() < 0.55) {
        const want = e.x < bx ? 'right' : 'left';
        if (pool.indexOf(want) >= 0) return want;
      }
      if (pool.indexOf('down') >= 0) return 'down';
      return pool[Math.floor(rng() * pool.length)];
    }

    function opposite(d) {
      return d === 'up' ? 'down' : d === 'down' ? 'up' : d === 'left' ? 'right' : 'left';
    }

    function hasLineOfSight(e, target) {
      // 同轴且中间无阻挡弹线的地形
      if (Math.abs(e.x - target.x) > TILE * 0.5 && Math.abs(e.y - target.y) > TILE * 0.5) return false;
      const horizontal = Math.abs(e.y - target.y) <= TILE * 0.5;
      const step = TILE * 0.5;
      let x = e.x, y = e.y;
      for (let i = 0; i < 26; i++) {
        if (horizontal) x += (target.x > e.x ? step : -step);
        else y += (target.y > e.y ? step : -step);
        if (x < 0 || y < 0 || x > WORLD || y > WORLD) return false;
        const t = tileAtCell(cellOf(x), cellOf(y));
        if (t === TILE_T.BRICK || t === TILE_T.STEEL || t === TILE_T.BARREL) return false;
        if (Math.hypot(x - target.x, y - target.y) < TILE * 0.6) return true;
      }
      return false;
    }

    function updateEnemyAI(e, dt) {
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.bornT = Math.max(0, e.bornT - dt);
      if (state.empT > 0 && !e.boss) return;

      if (e.boss === 'fortress') return updateFortress(e, dt);
      if (e.boss === 'twin') return updateTwin(e, dt);

      const def = ENEMIES[e.type];
      e.decideT -= dt;
      const moved = tryMove(e, e.dir, e.speed * dt);
      if (!moved) {
        e.bumpT -= dt;
        if (e.bumpT <= 0) { e.dir = pickDir(e); e.bumpT = 0.2; }
      } else if (e.decideT <= 0) {
        e.dir = pickDir(e);
        e.decideT = 0.6 + rng() * 1.1;
      }

      // 自爆工兵车：撞向玩家即殉爆
      if (e.type === 'bomber' && rectsOverlap(e.x, e.y, e.hw, state.player.x, state.player.y, state.player.hw)) {
        killTank(e);
        return;
      }

      if (def.fire > 0) {
        e.fireCd -= dt;
        if (e.fireCd <= 0) {
          e.fireCd = def.fire * (0.7 + rng() * 0.6);
          const p = state.player;
          const aimPlayer = hasLineOfSight(e, p);
          const aimBase = hasLineOfSight(e, { x: center(CFG.BASE.x), y: center(CFG.BASE.y) });
          if (aimPlayer || aimBase || rng() < 0.25) {
            if (aimPlayer) e.dir = Math.abs(e.x - p.x) > Math.abs(e.y - p.y)
              ? (p.x > e.x ? 'right' : 'left') : (p.y > e.y ? 'down' : 'up');
            enemyFire(e);
          }
        }
      }
    }

    // 双管巨无霸：顶部 2×2 区域横移巡逻，正面免疫，周期召唤侦察
    function updateTwin(e, dt) {
      e.bossT -= dt;
      e.fireCd -= dt;
      const moved = tryMove(e, e.dir, e.speed * dt);
      if (!moved) e.dir = e.dir === 'left' ? 'right' : 'left';
      // 双管齐发
      if (e.fireCd <= 0 && state.empT <= 0) {
        e.fireCd = 1.5;
        const saved = e.dir;
        e.dir = 'down';
        const m1 = muzzle(e, 'down', -BOSS_HW * 0.55);
        const m2 = muzzle(e, 'down', BOSS_HW * 0.55);
        addBullet({ x: m1.x, y: m1.y, dir: 'down', speed: CFG.BULLET_SPEED, dmg: 1, side: 'enemy' });
        addBullet({ x: m2.x, y: m2.y, dir: 'down', speed: CFG.BULLET_SPEED, dmg: 1, side: 'enemy' });
        emit('fire', { side: 'enemy', x: e.x, y: e.y, dir: 'down' });
        e.dir = saved;
      }
      // 召唤侦察吉普坦
      if (e.bossT <= 0) {
        e.bossT = 7;
        const summons = state.enemies.filter(t => t.summoned && !t.dead).length;
        if (summons < 2) {
          const spot = CFG.ENEMY_SPAWNS[Math.floor(rng() * 3)];
          spawnEnemy('scout', { spawn: spot, summoned: true });
        }
      }
    }

    // 末日堡垒：固定四向激光（预警 → 激活），周期刷精英
    function updateFortress(e, dt) {
      e.bossT -= dt;
      e.fireCd -= dt;
      if (state.empT > 0) return;
      if (e.laserPhase === 'idle' && e.bossT <= 0) {
        e.laserPhase = 'warn';
        e.bossT = 1.5;
        e._laserDone = false;
        state.warnLines = DIR_ORDER.map(dir => ({ dir, t: 1.5 }));
        emit('laserWarn', {});
      } else if (e.laserPhase === 'warn') {
        state.warnLines.forEach(l => { l.t = e.bossT; });
        if (e.bossT <= 0) {
          e.laserPhase = 'fire';
          e.bossT = 0.45;
          emit('laserFire', {});
        }
      } else if (e.laserPhase === 'fire') {
        // 激活瞬间四向射线各结算一次，钢板截断射线
        if (!e._laserDone) {
          e._laserDone = true;
          for (const dir of DIR_ORDER) laserStrike(e, dir);
        }
        if (e.bossT <= 0) {
          e.laserPhase = 'idle';
          e.bossT = 2.8;
          state.warnLines = [];
        }
      }
      // 周期刷精英
      if (e.fireCd <= 0) {
        e.fireCd = 7;
        const summons = state.enemies.filter(t => t.summoned && !t.dead).length;
        if (summons < 2) {
          const spot = CFG.ENEMY_SPAWNS[Math.floor(rng() * 3)];
          spawnEnemy('elite', { spawn: spot, summoned: true });
        }
      }
    }

    function laserBlocked(e, dir) {
      const v = DIRS[dir];
      let x = e.x, y = e.y;
      for (let i = 0; i < 13; i++) {
        x += v.x * TILE * 0.5;
        y += v.y * TILE * 0.5;
        if (x < 0 || y < 0 || x > WORLD || y > WORLD) return true;
        const cell = state.grid[cellOf(y)] && state.grid[cellOf(y)][cellOf(x)];
        if (cell && cell.t === TILE_T.STEEL) return true;
        if (cell && cell.t === TILE_T.BRICK) cell.t = TILE_T.EMPTY;
      }
      return false;
    }

    function laserStrike(e, dir) {
      if (laserBlocked(e, dir)) return;
      const p = state.player;
      const v = DIRS[dir];
      if (v.x !== 0 && Math.abs(p.y - e.y) < TILE * 0.7 &&
        (v.x > 0 ? p.x > e.x : p.x < e.x)) damageTank(p, 1, { dir });
      if (v.y !== 0 && Math.abs(p.x - e.x) < TILE * 0.7 &&
        (v.y > 0 ? p.y > e.y : p.y < e.y)) damageTank(p, 1, { dir });
    }

    // ---------------- 波次调度 ----------------
    function updateSpawns(dt) {
      if (state.queueIdx >= state.queue.length) {
        if (state.bossState === 'pending') {
          const queueDone = state.enemies.filter(e => !e.summoned && !e.boss).length === 0;
          if (queueDone) spawnBoss();
        }
        return;
      }
      state.spawnT -= dt;
      const active = state.enemies.filter(e => !e.dead).length;
      if (state.spawnT <= 0 && active < state.levelCfg.maxActive) {
        const type = state.queue[state.queueIdx];
        const born = spawnEnemy(type);
        if (born) {
          state.queueIdx += 1;
          state.spawnT = CFG.RESPAWN_GAP[0] + rng() * (CFG.RESPAWN_GAP[1] - CFG.RESPAWN_GAP[0]);
        } else {
          state.spawnT = 0.5;
        }
      }
    }

    // ---------------- 子弹更新 ----------------
    function bulletHitTank(b) {
      for (const t of allTanks()) {
        if (t.dead || t.side === b.side) continue;
        if (b.hits[t.id]) continue;
        if (rectsOverlap(b.x, b.y, 4, t.x, t.y, t.hw * 0.8)) {
          damageTank(t, b.dmg, b);
          return t;
        }
      }
      return null;
    }

    function updateBullets(dt) {
      const alive = [];
      for (const b of state.bullets) {
        if (b.dead) continue;
        const stepX = b.vx * dt, stepY = b.vy * dt;
        // 细分步长，避免穿透格子
        const frames = Math.max(1, Math.ceil(Math.hypot(stepX, stepY) / (TILE * 0.4)));
        let consumed = false;
        for (let f = 0; f < frames && !consumed; f++) {
          b.x += stepX / frames;
          b.y += stepY / frames;
          if (b.x < 0 || b.y < 0 || b.x > WORLD || b.y > WORLD) { b.dead = true; consumed = true; break; }

          const cx = cellOf(b.x), cy = cellOf(b.y);
          const cell = state.grid[cy][cx];

          // 基地
          if (cell.t === TILE_T.BASE) {
            if (state.shieldT > 0) { emit('shieldBlock', {}); }
            else {
              cell.t = TILE_T.EMPTY;
              explode(center(cx), center(cy), TILE, 0, b);
              lose('baseDown');
            }
            b.dead = true; consumed = true; break;
          }
          // 油桶
          if (cell.t === TILE_T.BARREL) {
            detonateBarrelAt(cx, cy);
            if (!b.pierce) { b.dead = true; consumed = true; break; }
          }
          // 砖墙
          if (cell.t === TILE_T.BRICK) {
            cell.hp -= b.dmg;
            emit('tileHit', { x: cx, y: cy, hp: Math.max(0, cell.hp) });
            if (cell.hp <= 0) cell.t = TILE_T.EMPTY;
            if (!b.pierce) { b.dead = true; consumed = true; break; }
          }
          // 钢板
          if (cell.t === TILE_T.STEEL) {
            if (b.breakSteel) { cell.t = TILE_T.EMPTY; emit('steelBreak', { x: cx, y: cy }); }
            if (!b.pierce) { b.dead = true; consumed = true; break; }
          }
          // 坦克命中
          const hit = bulletHitTank(b);
          if (hit) {
            b.hits[hit.id] = true;
            if (!b.pierce) { b.dead = true; consumed = true; break; }
          }
        }
        // 敌我子弹相消
        if (!b.dead) {
          for (const o of state.bullets) {
            if (o === b || o.dead || o.side === b.side) continue;
            if (rectsOverlap(b.x, b.y, 4, o.x, o.y, 4)) {
              b.dead = true; o.dead = true; consumed = true;
              break;
            }
          }
        }
        if (!b.dead) alive.push(b);
      }
      state.bullets = alive;
    }

    function updateMisc(dt) {
      state.empT = Math.max(0, state.empT - dt);
      state.shieldT = Math.max(0, state.shieldT - dt);
      state.blasts.forEach(b => { b.ttl -= dt; });
      state.blasts = state.blasts.filter(b => b.ttl > 0);
      state.pickups.forEach(p => { p.ttl -= dt; });
      state.pickups = state.pickups.filter(p => p.ttl > 0);
    }

    // ---------------- 主循环 ----------------
    function tick(dt) {
      dt = Math.min(dt, 0.05);
      if (state.phase !== 'playing') return;
      state.time += dt;

      updatePlayer(dt);
      if (state.phase === 'done') return;
      updateSpawns(dt);
      for (const e of state.enemies.slice()) {
        if (!e.dead) updateEnemyAI(e, dt);
      }
      state.enemies = state.enemies.filter(e => !e.dead);
      if (state.phase === 'done') return;
      updateBullets(dt);
      if (state.phase === 'done') return;
      updateMisc(dt);

      // 队列耗尽、Boss（若有）已击毙、场上无任何敌军即胜利
      const bossCleared = !state.levelCfg.boss || state.bossState === 'dead';
      if (state.queueIdx >= state.queue.length && bossCleared && state.enemies.length === 0) {
        if (state.level < LEVELS.length) rollBuffs();
        win();
      }
    }

    function enemiesRemaining() {
      return state.queue.length - state.queueIdx + state.enemies.length;
    }

    return {
      state, startRun, startLevel, begin, pause, resume, retryLevel,
      rollBuffs, chooseBuff,
      setMove, clearMove, setFiring, ult,
      tick, enemiesRemaining,
      // 测试辅助
      _spawnEnemy: spawnEnemy, _damageTank: damageTank, _explode: explode,
      _tileAt: (cx, cy) => tileAtCell(cx, cy), _dropPickup: dropPickup
    };
  }

  const api = { createGame };
  if (isNode) module.exports = api;
  else root.TBEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
