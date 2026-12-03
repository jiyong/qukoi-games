/* 路障拦截车：纯逻辑引擎（无 DOM，随机源与事件回调依赖注入）
 * 玩法：路障跟随鼠标/手指在路面范围内全屏自由移动挡车；每 6 次撞击爆炸清相邻三道，
 * 爆炸可直接秒杀重型车；两次爆炸后路障消失 2 秒再恢复；
 * 漏网车辆撞击楼房，10 次后失败；共 6 关。 */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.LZData;
  const { CFG, VEHICLES } = D;

  function createGame({ rng = Math.random, onEvent = () => {} } = {}) {
    const state = {
      phase: 'ready',          // ready | playing | done
      level: 1,
      levelCfg: null,
      time: 0,
      score: 0,
      buildingHp: CFG.BUILDING.hp,
      maxBuildingHp: CFG.BUILDING.hp,
      barrier: null,
      cars: [],
      schedule: [],            // 待出生车辆：[{type, at, due}]
      total: 0,
      spawned: 0,
      misses: 0,
      kills: { car: 0, sport: 0, truck: 0 },
      result: null,
      reason: '',
      _seq: 0
    };

    const emit = (type, payload) => onEvent(type, payload);
    const uid = () => ++state._seq;

    function freshBarrier() {
      const lane = 2;
      const x = CFG.BARRIER_X, y = D.laneCenterY(lane);
      return {
        lane,                    // 当前所在车道（由 y 实时换算，爆炸范围用）
        x, y,                    // 当前位置
        tx: x, ty: y,            // 指针目标位置（平滑跟随）
        keys: { up: false, down: false, left: false, right: false },
        hitCount: 0,             // 当前爆炸循环内已承受的撞击数
        blasts: 0,               // 已触发爆炸次数
        mode: 'normal',          // normal | broken | gone
        goneT: 0
      };
    }

    // 按配比洗牌后安排出生时间轴
    function buildSchedule(lv) {
      const bag = [];
      for (const type of ['car', 'sport', 'truck']) {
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
      state.buildingHp = CFG.BUILDING.hp;
      state.barrier = freshBarrier();
      state.cars = [];
      state.schedule = buildSchedule(lv);
      state.total = lv.total;
      state.spawned = 0;
      state.misses = 0;
      state.kills = { car: 0, sport: 0, truck: 0 };
      state.result = null;
      state.reason = '';
    }

    function begin() {
      if (state.phase === 'ready') state.phase = 'playing';
    }

    function retry() {
      startLevel(state.level);
    }

    // ---------------- 路障移动（全屏自由移动） ----------------
    // 指针/触摸：更新目标点，帧循环内平滑跟随并限制在路面范围内
    function setPointer(x, y) {
      const b = state.barrier;
      const p = D.clampBarrier(x, y);
      b.tx = p.x;
      b.ty = p.y;
      return true;
    }

    // 键盘：方向键/WASD 按住持续移动；键盘位移同步目标点，避免被指针插值拉回
    function setKey(dir, down) {
      const b = state.barrier;
      if (!Object.prototype.hasOwnProperty.call(b.keys, dir)) return false;
      b.keys[dir] = !!down;
      return true;
    }

    function clearKeys() {
      const b = state.barrier;
      b.keys.up = b.keys.down = b.keys.left = b.keys.right = false;
    }

    function updateBarrier(dt) {
      const b = state.barrier;
      if (b.mode === 'gone') {
        b.goneT -= dt;
        if (b.goneT <= 0) {
          b.mode = 'normal';
          b.blasts = 0;
          b.hitCount = 0;
          emit('barrierBack', {});
        }
      }

      let dx = 0, dy = 0;
      if (b.keys.left) dx -= 1;
      if (b.keys.right) dx += 1;
      if (b.keys.up) dy -= 1;
      if (b.keys.down) dy += 1;

      const step = CFG.BARRIER.moveSpeed * dt;
      if (dx || dy) {
        // 斜向归一化，避免对角线加速
        const len = Math.hypot(dx, dy);
        const p = D.clampBarrier(b.x + dx / len * step, b.y + dy / len * step);
        b.x = p.x; b.y = p.y;
        b.tx = b.x; b.ty = b.y;
      } else {
        // 指针平滑跟随（消失期间也可预选位置，恢复时直接就位）
        const ddx = b.tx - b.x, ddy = b.ty - b.y;
        const dist = Math.hypot(ddx, ddy);
        if (dist <= step) { b.x = b.tx; b.y = b.ty; }
        else {
          const p = D.clampBarrier(b.x + ddx / dist * step, b.y + ddy / dist * step);
          b.x = p.x; b.y = p.y;
        }
      }
      b.lane = D.laneFromY(b.y);
    }

    // ---------------- 出车 ----------------
    function trySpawn(item) {
      // 同车道仍有存活车辆则暂不出生：一道一车，杜绝快车追尾重叠；五道皆满时延后下帧再试
      const busy = new Set();
      for (const c of state.cars) busy.add(c.lane);
      const free = [];
      for (let i = 0; i < CFG.LANES; i++) if (!busy.has(i)) free.push(i);
      if (!free.length) return false;

      const lane = free[Math.floor(rng() * free.length)];
      const v = VEHICLES[item.type];
      const lv = state.levelCfg;
      const base = lv.speed[0] + rng() * (lv.speed[1] - lv.speed[0]);
      state.cars.push({
        id: uid(),
        type: item.type,
        lane,
        x: CFG.SPAWN.x,
        y: D.laneCenterY(lane),
        hp: v.hp,
        maxHp: v.hp,
        speed: base * v.speedMul,
        w: v.w,
        h: v.h,
        stopT: 0,
        engaged: false,
        dead: false,
        phase: rng() * Math.PI * 2
      });
      state.spawned += 1;
      item.due = true;
      emit('spawn', { type: item.type, lane });
      return true;
    }

    // ---------------- 碰撞与爆炸 ----------------
    function aabb(car, b) {
      return Math.abs(car.x - b.x) <= (car.w + CFG.BARRIER.w) / 2
        && Math.abs(car.y - b.y) <= (car.h + CFG.BARRIER.h) / 2;
    }

    function killCar(car, source) {
      if (car.dead) return;
      car.dead = true;
      car.hp = 0;
      const v = VEHICLES[car.type];
      state.score += v.reward;
      state.kills[car.type] += 1;
      emit('kill', { id: car.id, type: car.type, reward: v.reward, source });
    }

    // 爆炸：相邻 3 条车道屏幕内的所有车辆直接清空（含重型车）；触发车按普通撞击结算，排除在 AOE 外
    function explode(triggerId) {
      const b = state.barrier;
      b.hitCount = 0;
      b.blasts += 1;
      const lanes = D.blastLanes(b.lane);
      emit('explode', { x: b.x, y: b.y, lanes, blast: b.blasts });

      for (const car of state.cars) {
        if (car.dead || car.id === triggerId || !lanes.includes(car.lane)) continue;
        killCar(car, 'explode');
      }

      if (b.blasts >= CFG.BARRIER.blastsToVanish) {
        b.mode = 'gone';
        b.goneT = CFG.BARRIER.goneTime;
        for (const c of state.cars) c.engaged = false;
        emit('barrierGone', { ttl: CFG.BARRIER.goneTime });
      } else {
        b.mode = 'broken';
        emit('barrierBroken', { blast: b.blasts });
      }
    }

    function strike(car) {
      const b = state.barrier;
      car.engaged = true;
      car.hp -= 1;
      if (car.type === 'truck') car.stopT = CFG.TRUCK_STOP;
      b.hitCount += 1;
      emit('strike', { id: car.id, type: car.type, hits: b.hitCount, mode: b.mode });
      if (car.hp <= 0) killCar(car, 'barrier');
      if (b.hitCount >= CFG.BARRIER.hitsPerBlast) explode(car.id);
    }

    function crashBuilding(car) {
      car.dead = true;
      state.buildingHp -= 1;
      state.misses += 1;
      emit('crash', { id: car.id, type: car.type, hp: state.buildingHp });
      if (state.buildingHp <= 0) {
        state.buildingHp = 0;
        state.result = 'lose';
        state.reason = 'buildingDown';
        state.phase = 'done';
        emit('result', { result: 'lose', reason: state.reason });
      }
    }

    function updateCars(dt) {
      const b = state.barrier;
      for (const car of state.cars) {
        if (car.dead) continue;
        if (car.stopT > 0) {
          car.stopT = Math.max(0, car.stopT - dt);
          // 顿停结束重新起步：允许再次接触结算，重车会反复冲撞路障直到被毁，不会僵持
          if (car.stopT <= 0) car.engaged = false;
        }
        if (car.stopT <= 0) car.x += car.speed * dt;

        // 与路障的接触：仅在接触瞬间结算一次，持续接触时顶住不重复计数
        if (b.mode !== 'gone' && aabb(car, b)) {
          if (!car.engaged) strike(car);
          if (state.phase === 'done') return;
          const limit = b.x - CFG.BARRIER.w / 2 - car.w / 2;
          if (car.x > limit) car.x = limit;
        } else {
          car.engaged = false;
        }

        if (car.dead) continue;
        // 抵达画面右侧撞上楼房
        if (car.x + car.w / 2 >= CFG.BUILDING.x) {
          crashBuilding(car);
          if (state.phase === 'done') return;
        }
      }
      state.cars = state.cars.filter(c => !c.dead);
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

      updateBarrier(dt);

      // 路障消失的真空期暂停出车，给玩家恢复后的喘息空间
      if (state.barrier.mode !== 'gone') {
        for (const item of state.schedule) {
          if (!item.due && item.at <= state.time) trySpawn(item);
        }
      }

      updateCars(dt);
      if (state.phase === 'done') return;

      if (state.spawned >= state.total
        && state.schedule.every(it => it.due)
        && state.cars.length === 0) finishWin();
    }

    function carsRemaining() {
      return state.schedule.filter(it => !it.due).length + state.cars.length;
    }

    return {
      state, startLevel, begin, retry, tick,
      setPointer, setKey, clearKeys, carsRemaining,
      laneCenterY: D.laneCenterY
    };
  }

  const api = { createGame };
  if (isNode) module.exports = api;
  root.LZEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
