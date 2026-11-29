/* 赛车风云：纯逻辑引擎（无 DOM / 无浏览器 API，随机源与事件回调依赖注入） */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.SCData;
  const { CFG } = D;

  const ROAD_HALF = CFG.ROAD_WIDTH / 2;
  const X_MIN = -ROAD_HALF + CFG.CAR_W / 2 + 2;
  const X_MAX = ROAD_HALF - CFG.CAR_W / 2 - 2;
  const GRID_GAP = CFG.CAR_H + 24;

  function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }

  function createGame({ rng = Math.random, onEvent = () => {} } = {}) {
    const state = {
      phase: 'select',          // select | countdown | racing | done
      level: 1,
      levelCfg: null,
      params: null,
      selectTimer: CFG.SELECT_TIME,
      preferredCar: 1,
      selectedCar: null,
      countdown: 0,
      raceTime: 0,
      cars: [],
      pickups: [],
      finishOrder: [],
      result: null,             // win | lose
      resultRank: null,
      blockHintT: 0
    };

    let player = null;
    let pickupSeq = 0;

    function emit(type, payload) { onEvent(type, payload); }

    function carByNo(no) { return state.cars.find(c => c.no === no); }

    // ---------- 关卡初始化 ----------
    function startLevel(level, preferredCar) {
      state.phase = 'select';
      state.level = level;
      state.levelCfg = D.LEVELS[level - 1];
      state.params = D.upgradeParams(level);
      state.selectTimer = CFG.SELECT_TIME;
      state.preferredCar = preferredCar || 1;
      state.selectedCar = null;
      state.countdown = 0;
      state.raceTime = 0;
      state.cars = [];
      state.pickups = [];
      state.finishOrder = [];
      state.result = null;
      state.resultRank = null;
      player = null;
    }

    function buildPickups() {
      const lv = state.levelCfg;
      if (!lv.pickups) return;
      const used = new Set();
      for (let y = CFG.PICKUP_FIRST_Y; y < CFG.TRACK_LENGTH - 700; y += lv.gap * (0.85 + rng() * 0.3)) {
        const count = rng() < 0.35 ? 2 : 1;
        const lanes = [0, 1, 2, 3, 4];
        for (let i = lanes.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
        }
        for (let n = 0; n < count; n++) {
          const lane = lanes[n];
          const key = Math.round(y) + ':' + lane;
          if (used.has(key)) continue;
          used.add(key);
          state.pickups.push({
            id: ++pickupSeq,
            y: y + (rng() - 0.5) * 60,
            lane,
            x: D.laneCenter(lane),
            type: rng() < CFG.PICKUP_SLOW_RATIO ? 'slow' : 'fast',
            taken: false
          });
        }
      }
    }

    function setupRace(carNo) {
      state.selectedCar = carNo;
      state.countdown = CFG.COUNTDOWN_TIME;
      state.raceTime = 0;
      state.finishOrder = [];
      state.result = null;
      state.resultRank = null;
      state.pickups = [];
      pickupSeq = 0;

      const lv = state.levelCfg;
      const others = D.CARS.filter(c => c.no !== carNo);
      // 洗牌 AI 车辆与发车位
      for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [others[i], others[j]] = [others[j], others[i]];
      }
      const slots = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter(s => s !== 5);
      for (let i = slots.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [slots[i], slots[j]] = [slots[j], slots[i]];
      }

      state.cars = [];
      const grid = new Array(10);
      grid[5] = D.CARS[carNo - 1]; // 玩家固定第二排首位发车
      others.forEach((c, i) => { grid[slots[i]] = c; });

      grid.forEach((def, slot) => {
        const row = Math.floor(slot / 5);
        const lane = slot % 5;
        const isPlayer = def.no === carNo;
        const topSpeed = CFG.BASE_SPEED * def.top * lv.speedMul *
          (isPlayer ? 1 : lv.aiMul * (1 + (rng() - 0.5) * 2 * CFG.AI_SPREAD));
        const car = {
          no: def.no,
          name: def.name,
          color: def.color,
          accent: def.accent,
          isPlayer,
          lane,
          x: D.laneCenter(lane),
          y: -row * GRID_GAP,
          vx: 0,
          speed: 0,
          topSpeed,
          accelK: 2.4 * def.accel,
          handling: CFG.LANE_CHANGE_V * def.handling,
          boost: { active: false, t: 0, cooldown: 0 },
          effect: { type: null, t: 0 },
          dashT: 0,
          finished: false,
          finishTime: null,
          rank: null,
          ai: isPlayer ? null : { decideT: 0.3 + rng() * 0.4, targetLane: lane }
        };
        state.cars.push(car);
        if (isPlayer) player = car;
      });

      buildPickups();
      state.phase = 'countdown';
      emit('carChosen', { carNo });
    }

    function chooseCar(no) {
      if (state.phase !== 'select') return;
      if (!Number.isInteger(no) || no < 1 || no > 10) return;
      setupRace(no);
    }

    function retry() {
      if (state.phase !== 'done') return;
      setupRace(state.selectedCar);
    }

    // --------— 碰撞与车道 ----------
    function overlapsX(a, b, scale) {
      return Math.abs(a.x - b.x) < CFG.CAR_W * (scale || 0.95);
    }

    // 目标车道在给定纵向区间内是否有其他车
    function laneFree(car, targetLane, back, front) {
      const tx = D.laneCenter(targetLane);
      for (const o of state.cars) {
        if (o === car || o.finished) continue;
        if (Math.abs(o.x - tx) > CFG.LANE_WIDTH * 0.5) continue;
        if (o.y > back - CFG.CAR_H && o.y < front + CFG.CAR_H) return false;
      }
      return true;
    }

    function tryMoveX(car, nextX) {
      nextX = clamp(nextX, X_MIN, X_MAX);
      if (Math.abs(nextX - car.x) < 0.001) { car.vx = 0; return; }
      const dir = Math.sign(nextX - car.x);
      for (const o of state.cars) {
        if (o === car || o.finished) continue;
        const yClose = Math.abs(o.y - car.y) < CFG.CAR_H * 0.92;
        if (!yClose) continue;
        const gap = Math.abs(o.x - nextX);
        if (gap < CFG.CAR_W * 0.92) {
          // 并行车辆挡住变道
          if (car.isPlayer) {
            if (state.blockHintT <= 0) { emit('blocked', null); state.blockHintT = 0.35; }
          }
          car.vx = 0;
          return;
        }
      }
      car.x = nextX;
      car.vx = dir;
    }

    // ---------- AI ----------
    function decideAI(car, dt) {
      const ai = car.ai;
      ai.decideT -= dt;
      if (ai.decideT > 0) return;
      ai.decideT = 0.28 + rng() * 0.35;
      const smart = state.levelCfg.aiSmart;

      // 同车道前方车辆
      let frontCar = null;
      let frontDist = Infinity;
      for (const o of state.cars) {
        if (o === car || o.finished) continue;
        if (Math.abs(o.x - car.x) > CFG.LANE_WIDTH * 0.55) continue;
        const d = o.y - car.y;
        if (d > 0 && d < frontDist) { frontDist = d; frontCar = o; }
      }

      // 前方近距离慢车：优先找空车道超越
      if (frontCar && frontDist < 280) {
        const curLane = Math.round((car.x / CFG.LANE_WIDTH) + (CFG.LANES - 1) / 2);
        const candidates = [];
        for (const dl of [-1, 1]) {
          const tl = curLane + dl;
          if (tl >= 0 && tl < CFG.LANES && laneFree(car, tl, car.y - 60, car.y + 140)) candidates.push(tl);
        }
        if (candidates.length) ai.targetLane = candidates[Math.floor(rng() * candidates.length)];
        return;
      }

      // 前方道具决策
      let near = null;
      let nearDist = Infinity;
      for (const p of state.pickups) {
        if (p.taken) continue;
        const d = p.y - car.y;
        if (d > 60 && d < 430 && d < nearDist) { near = p; nearDist = d; }
      }
      if (near) {
        const curLane = Math.round((car.x / CFG.LANE_WIDTH) + (CFG.LANES - 1) / 2);
        const pLane = near.lane;
        let goForIt;
        if (near.type === 'fast') {
          goForIt = rng() < smart ? rng() < 0.82 : rng() < 0.5;
        } else {
          // 减速带：聪明时大概率躲避，不聪明时可能“领错”压上去
          goForIt = rng() < smart ? rng() < 0.15 : rng() < 0.55;
        }
        let wantLane = curLane;
        if (goForIt) wantLane = pLane;
        else if (pLane === curLane) {
          const opts = [];
          if (curLane > 0 && laneFree(car, curLane - 1, car.y - 60, car.y + 140)) opts.push(curLane - 1);
          if (curLane < CFG.LANES - 1 && laneFree(car, curLane + 1, car.y - 60, car.y + 140)) opts.push(curLane + 1);
          if (opts.length) wantLane = opts[Math.floor(rng() * opts.length)];
        }
        ai.targetLane = wantLane;
        return;
      }

      // 空闲时小幅随机游走
      if (rng() < 0.12) {
        const curLane = Math.round((car.x / CFG.LANE_WIDTH) + (CFG.LANES - 1) / 2);
        const dl = rng() < 0.5 ? -1 : 1;
        const tl = curLane + dl;
        if (tl >= 0 && tl < CFG.LANES && laneFree(car, tl, car.y - 60, car.y + 140)) ai.targetLane = tl;
      }
    }

    function moveAITowardTarget(car, dt) {
      const tx = D.laneCenter(car.ai.targetLane);
      if (Math.abs(tx - car.x) <= 8) { car.x = tx; car.vx = 0; return; }
      const step = Math.sign(tx - car.x) * car.handling * 0.92 * dt;
      tryMoveX(car, car.x + step);
    }

    // ---------- 道具 ----------
    function applyPickup(car, p) {
      p.taken = true;
      p.takenBy = car.no;
      if (car.isPlayer && p.type === 'slow' && state.params.slowShield > 0) {
        state.params.slowShield -= 1;
        emit('shield', { carNo: car.no });
        return;
      }
      car.effect = { type: p.type, t: CFG.PICKUP_DURATION };
      emit('pickup', { carNo: car.no, type: p.type });
    }

    function checkPickups(car) {
      for (const p of state.pickups) {
        if (p.taken) continue;
        if (Math.abs(p.y - car.y) > CFG.CAR_H / 2 + 18) continue;
        if (Math.abs(p.x - car.x) > CFG.LANE_WIDTH * 0.55) continue;
        applyPickup(car, p);
      }
    }

    function targetSpeed(car) {
      let t = car.topSpeed;
      if (car.effect.type === 'fast') t *= CFG.FAST_MUL;
      if (car.effect.type === 'slow') t *= state.params.slowMul;
      if (car.isPlayer && car.boost.active) t *= state.params.boostMul;
      if (car.dashT > 0) t *= 1.3;
      return t;
    }

    // ---------- 主循环 ----------
    function tick(dt, input) {
      input = input || {};
      if (state.blockHintT > 0) state.blockHintT -= dt;

      if (state.phase === 'select') {
        state.selectTimer -= dt;
        if (state.selectTimer <= 0) {
          state.selectTimer = 0;
          emit('selectTimeout', { carNo: state.preferredCar });
          setupRace(state.preferredCar); // 默认车辆（首关 1 号，之后沿用上关选择）
        }
        return;
      }

      if (state.phase === 'countdown') {
        state.countdown -= dt;
        if (state.countdown <= 0) {
          state.phase = 'racing';
          if (state.params.startDash) player.dashT = 2;
          emit('raceStart', null);
        }
        return;
      }

      if (state.phase !== 'racing') return;
      state.raceTime += dt;

      // 玩家氮气
      const b = player.boost;
      if (b.cooldown > 0) b.cooldown = Math.max(0, b.cooldown - dt);
      if (b.active) {
        b.t -= dt;
        if (b.t <= 0) { b.active = false; b.t = 0; b.cooldown = state.params.boostCooldown; }
      } else if (input.boost && b.cooldown <= 0 && !player.finished) {
        b.active = true;
        b.t = state.params.boostDuration;
        emit('boost', null);
      }
      if (player.dashT > 0) player.dashT = Math.max(0, player.dashT - dt);

      for (const car of state.cars) {
        if (car.effect.t > 0) {
          car.effect.t -= dt;
          if (car.effect.t <= 0) car.effect = { type: null, t: 0 };
        }
        if (car.finished) continue;

        if (car.isPlayer) {
          const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
          if (dir !== 0) tryMoveX(player, player.x + dir * player.handling * dt);
          else player.vx = 0;
        } else {
          decideAI(car, dt);
          moveAITowardTarget(car, dt);
        }

        // 纵向加速（一阶趋近目标速度）
        const tgt = targetSpeed(car);
        car.speed += (tgt - car.speed) * Math.min(1, car.accelK * dt);
        car.y += car.speed * dt;
      }

      // 跟车约束：按位置从前到后，禁止重叠穿越
      const ordered = state.cars.filter(c => !c.finished).sort((a, b) => b.y - a.y);
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < ordered.length; i++) {
          const back = ordered[i];
          for (let j = 0; j < i; j++) {
            const front = ordered[j];
            if (overlapsX(back, front, 0.85) && back.y > front.y - CFG.CAR_H - CFG.FOLLOW_GAP) {
              back.y = front.y - CFG.CAR_H - CFG.FOLLOW_GAP;
              if (back.speed > front.speed) back.speed = front.speed;
            }
          }
        }
      }

      // 道具拾取
      for (const car of state.cars) {
        if (car.finished) continue;
        checkPickups(car);
      }

      // 完赛判定
      for (const car of state.cars) {
        if (!car.finished && car.y >= CFG.TRACK_LENGTH) {
          car.finished = true;
          car.finishTime = state.raceTime;
          car.rank = state.finishOrder.length + 1;
          state.finishOrder.push(car.no);
          emit('finished', { carNo: car.no, rank: car.rank });
          if (car.isPlayer) {
            finishRace(car.rank === 1 ? 'win' : 'lose', car.rank);
            return;
          }
          // 已有 AI 率先冲线，玩家无缘冠军
          if (!player.finished) {
            finishRace('lose', currentRankOf(player));
            return;
          }
        }
      }
    }

    function finishRace(result, rank) {
      state.result = result;
      state.resultRank = rank;
      state.phase = 'done';
      emit('result', { result, rank });
    }

    function currentRankOf(car) {
      if (car.finished) return car.rank;
      let r = state.finishOrder.length + 1;
      for (const o of state.cars) {
        if (o === car || o.finished) continue;
        if (o.y > car.y) r++;
      }
      return r;
    }

    function rankings() {
      const finished = state.cars.filter(c => c.finished).sort((a, b) => a.rank - b.rank);
      const racing = state.cars.filter(c => !c.finished).sort((a, b) => b.y - a.y);
      let r = state.finishOrder.length;
      return finished.concat(racing).map(c => ({
        no: c.no,
        isPlayer: !!c.isPlayer,
        rank: c.finished ? c.rank : ++r,
        progress: clamp(carProgress(c), 0, 1)
      }));
    }

    function carProgress(car) {
      return clamp(car.y / CFG.TRACK_LENGTH, 0, 1);
    }

    return {
      state,
      startLevel,
      chooseCar,
      retry,
      tick,
      rankings,
      currentRankOf,
      carByNo,
      get player() { return player; }
    };
  }

  const api = { createGame };
  if (isNode) module.exports = api;
  root.SCEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
