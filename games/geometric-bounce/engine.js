/* 几何弹球：纯逻辑引擎（无 DOM，随机源与事件回调依赖注入） */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.GBData;
  const { CFG } = D;

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hypot = Math.hypot;

  // ---------------- 几何纯函数（单元测试直接覆盖） ----------------

  // 速度关于法线 n 的镜面反射
  function reflect(vx, vy, nx, ny) {
    const dot = vx * nx + vy * ny;
    return { vx: vx - 2 * dot * nx, vy: vy - 2 * dot * ny };
  }

  // 保证速度存在最小垂直分量，避免小球近似水平横飞永不落地
  function ensureMinVy(vx, vy) {
    const sp = hypot(vx, vy) || 1;
    let nx = vx / sp, ny = vy / sp;
    if (Math.abs(ny) < CFG.MIN_VY_RATIO) {
      ny = (ny >= 0 ? 1 : -1) * CFG.MIN_VY_RATIO;
      const m = hypot(nx, ny);
      nx /= m; ny /= m;
    }
    return { vx: nx * CFG.BALL_SPEED, vy: ny * CFG.BALL_SPEED };
  }

  // 圆 vs 轴对齐正方形（中心 rx,ry，半边长 hr）
  function circleVsRect(bx, by, br, rx, ry, hr) {
    const qx = clamp(bx, rx - hr, rx + hr);
    const qy = clamp(by, ry - hr, ry + hr);
    let dx = bx - qx, dy = by - qy;
    let d = hypot(dx, dy);
    if (d > 0) return { hit: d < br, d, nx: dx / d, ny: dy / d, cx: qx, cy: qy };
    // 球心落入矩形内部：按最小穿透轴外推
    const pens = [
      { d: bx - (rx - hr), nx: -1, ny: 0 },
      { d: (rx + hr) - bx, nx: 1, ny: 0 },
      { d: by - (ry - hr), nx: 0, ny: -1 },
      { d: (ry + hr) - by, nx: 0, ny: 1 }
    ];
    pens.sort((a, b) => a.d - b.d);
    return { hit: true, d: 0, nx: pens[0].nx, ny: pens[0].ny, cx: bx, cy: by, inside: true };
  }

  // 圆 vs 圆
  function circleVsCircle(bx, by, br, cx, cy, cr) {
    const dx = bx - cx, dy = by - cy;
    const d = hypot(dx, dy);
    const rr = br + cr;
    if (d >= rr) return { hit: false, d, nx: 0, ny: 0, cx, cy };
    if (d > 0) return { hit: true, d, nx: dx / d, ny: dy / d, cx, cy };
    return { hit: true, d: 0, nx: 0, ny: -1, cx, cy, inside: true };
  }

  // 点到线段最近点
  function closestOnSegment(px, py, ax, ay, bx, by) {
    const abx = bx - ax, aby = by - ay;
    const len2 = abx * abx + aby * aby || 1;
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / len2, 0, 1);
    return { x: ax + abx * t, y: ay + aby * t, t };
  }

  function cross(ax, ay, bx, by, cx, cy) {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ay);
  }

  function pointInTriangle(px, py, v) {
    const c1 = cross(v[0].x, v[0].y, v[1].x, v[1].y, px, py);
    const c2 = cross(v[1].x, v[1].y, v[2].x, v[2].y, px, py);
    const c3 = cross(v[2].x, v[2].y, v[0].x, v[0].y, px, py);
    return (c1 >= 0 && c2 >= 0 && c3 >= 0) || (c1 <= 0 && c2 <= 0 && c3 <= 0);
  }

  // 等边三角形顶点（边长 BLOCK_SIZE，顶点朝上）
  function triVerts(cx, cy) {
    const a = CFG.BLOCK_SIZE;
    const rc = a / Math.sqrt(3);
    return [
      { x: cx, y: cy - 2 * rc / 3 },
      { x: cx - a / 2, y: cy + rc / 3 },
      { x: cx + a / 2, y: cy + rc / 3 }
    ];
  }

  // 圆 vs 三角形：逐边求最近点，球心在内部时按朝外法线推出
  function circleVsTri(bx, by, br, verts) {
    let best = null;
    for (let i = 0; i < 3; i++) {
      const a = verts[i], b = verts[(i + 1) % 3];
      const q = closestOnSegment(bx, by, a.x, a.y, b.x, b.y);
      const dx = bx - q.x, dy = by - q.y;
      const d = hypot(dx, dy);
      if (!best || d < best.d) {
        best = { d, cx: q.x, cy: q.y, edge: [a, b] };
      }
    }
    if (pointInTriangle(bx, by, verts)) {
      // 顺时针绕序，边的左侧法线 (-dy,dx) 朝向三角形外部
      const [a, b] = best.edge;
      const ex = b.x - a.x, ey = b.y - a.y;
      const m = hypot(ex, ey) || 1;
      return { hit: true, d: 0, nx: -ey / m, ny: ex / m, cx: bx, cy: by, inside: true };
    }
    if (best.d >= br) return { hit: false, d: best.d, nx: 0, ny: 0, cx: best.cx, cy: best.cy };
    const nx = (bx - best.cx) / (best.d || 1);
    const ny = (by - best.cy) / (best.d || 1);
    return { hit: true, d: best.d, nx, ny, cx: best.cx, cy: best.cy };
  }

  // ---------------- 引擎状态机 ----------------

  function createGame(options) {
    const opts = options || {};
    const rng = opts.rng || Math.random;
    const onEvent = opts.onEvent || (() => {});

    const state = {
      phase: 'aiming',          // aiming | shooting | gameover
      round: 0,
      score: 0,
      ballCount: CFG.INIT_BALLS,
      aimAngle: -Math.PI / 2,   // 默认垂直向上
      blocks: [],
      items: [],
      balls: [],
      particles: [],
      beams: [],
      blasts: [],
      floats: [],
      pending: 0,               // 待发射球数
      fired: 0,
      recovered: 0,
      fireTimer: 0,
      shake: 0,
      result: null,
      _seq: 0
    };

    const emit = (type, payload) => onEvent(type, payload || {});
    const uid = () => ++state._seq;

    function syncPos(o) {
      const c = D.cellCenter(o.col, o.row);
      o.x = c.x; o.y = c.y;
    }

    function addFloat(x, y, text, color) {
      state.floats.push({ id: uid(), x, y, text, color: color || '#fff', life: CFG.FLOAT_LIFE, maxLife: CFG.FLOAT_LIFE });
    }

    function burst(x, y, color, n, speed) {
      for (let i = 0; i < n; i++) {
        const a = rng() * TAU;
        const v = (speed || 130) * (0.4 + rng() * 0.8);
        state.particles.push({
          id: uid(), x, y,
          vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          color, life: CFG.PARTICLE_LIFE, maxLife: CFG.PARTICLE_LIFE,
          size: 2 + rng() * 3
        });
      }
    }

    // 顶部生成新一行（调用前旧行应已完成下移）
    function spawnRow() {
      const allCols = Array.from({ length: CFG.COLS }, (_, i) => i);
      // Fisher-Yates 洗牌（随机源注入）
      for (let i = allCols.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [allCols[i], allCols[j]] = [allCols[j], allCols[i]];
      }
      const count = D.rowBlockCount(state.round);
      const blockCols = allCols.slice(0, count).sort((a, b) => a - b);
      const freeCols = allCols.slice(count);

      for (const col of blockCols) {
        const shape = CFG.SHAPES[Math.floor(rng() * CFG.SHAPES.length)];
        const hp = D.computeHp(state.round, rng());
        const b = { id: uid(), shape, col, row: 0, hp, maxHp: hp, hitT: 0 };
        syncPos(b);
        state.blocks.push(b);
      }

      // 道具：前两回合保底 +1 球，其余回合按概率，每行至多 1 个且独占空列
      const guaranteed = state.round <= CFG.EARLY_BALL_ROUNDS;
      if (freeCols.length && (guaranteed || rng() < CFG.ITEM_SPAWN)) {
        const col = freeCols[Math.floor(rng() * freeCols.length)];
        let kind = 'ball';
        if (!guaranteed) {
          const r = rng();
          const w = CFG.ITEM_WEIGHTS;
          kind = r < w.ball ? 'ball' : r < w.ball + w.laser ? 'laser' : 'bomb';
        }
        const it = { id: uid(), kind, col, row: 0 };
        syncPos(it);
        state.items.push(it);
      }
    }

    function restart() {
      state.phase = 'aiming';
      state.round = 1;
      state.score = 0;
      state.ballCount = CFG.INIT_BALLS;
      state.aimAngle = -Math.PI / 2;
      state.blocks = [];
      state.items = [];
      state.balls = [];
      state.particles = [];
      state.beams = [];
      state.blasts = [];
      state.floats = [];
      state.pending = 0;
      state.fired = 0;
      state.recovered = 0;
      state.fireTimer = 0;
      state.shake = 0;
      state.result = null;
      spawnRow();
    }

    // 指针点转瞄准角（钳制为向上扇形）
    function setAimPoint(px, py) {
      const dx = px - CFG.LAUNCH_X;
      const dy = py - CFG.LAUNCH_Y;
      const a = Math.atan2(dy, dx);
      const up = -Math.PI / 2;
      let diff = a - up;
      diff = ((diff + Math.PI) % TAU + TAU) % TAU - Math.PI;
      diff = clamp(diff, -CFG.MAX_AIM_DEG * Math.PI / 180, CFG.MAX_AIM_DEG * Math.PI / 180);
      state.aimAngle = up + diff;
    }

    function setAimAngle(a) { state.aimAngle = a; }

    function fireBall() {
      const a = state.aimAngle;
      state.balls.push({
        x: CFG.LAUNCH_X, y: CFG.LAUNCH_Y,
        vx: Math.cos(a) * CFG.BALL_SPEED,
        vy: Math.sin(a) * CFG.BALL_SPEED,
        active: true, life: 0
      });
      state.pending--;
      state.fired++;
    }

    function launch() {
      if (state.phase !== 'aiming' || !state.blocks.length && !state.items.length) return false;
      state.phase = 'shooting';
      state.pending = state.ballCount;
      state.fired = 0;
      state.recovered = 0;
      state.fireTimer = 0;
      state.balls = [];
      fireBall();
      emit('launch', { count: state.ballCount });
      return true;
    }

    function removeBlockAt(index) {
      const b = state.blocks[index];
      state.blocks.splice(index, 1);
      return b;
    }

    function killBlock(b, silent) {
      const style = D.SHAPE_STYLE[b.shape];
      burst(b.x, b.y, style.main, 10, 150);
      state.score += CFG.SCORE_BREAK;
      if (!silent) addFloat(b.x, b.y - 6, '+' + CFG.SCORE_BREAK, style.glow);
      emit('break', { shape: b.shape, col: b.col, row: b.row });
    }

    function applyBallItem(it) {
      state.ballCount++;
      state.score += CFG.SCORE_ITEM;
      addFloat(it.x, it.y - 8, '小球 +1', D.ITEM_STYLE.ball.glow);
      burst(it.x, it.y, D.ITEM_STYLE.ball.main, 12, 130);
      emit('pickup', { kind: 'ball', ballCount: state.ballCount });
    }

    function applyLaser(it) {
      const targets = state.blocks.filter((b) => b.col === it.col || b.row === it.row);
      state.score += CFG.SCORE_ITEM + targets.length * CFG.SCORE_BREAK;
      state.beams.push({ id: uid(), col: it.col, row: it.row, life: CFG.BEAM_LIFE, maxLife: CFG.BEAM_LIFE });
      for (const b of targets) {
        burst(b.x, b.y, D.SHAPE_STYLE[b.shape].main, 7, 130);
        emit('break', { shape: b.shape, col: b.col, row: b.row, silent: true });
      }
      state.blocks = state.blocks.filter((b) => !(b.col === it.col || b.row === it.row));
      state.shake = Math.max(state.shake, 0.2);
      addFloat(it.x, it.y - 8, '激光十字', D.ITEM_STYLE.laser.glow);
      emit('laser', { col: it.col, row: it.row, count: targets.length });
    }

    function applyBomb(it) {
      const r = CFG.BOMB_RADIUS;
      const targets = state.blocks.filter(
        (b) => Math.abs(b.col - it.col) <= r && Math.abs(b.row - it.row) <= r
      );
      state.score += CFG.SCORE_ITEM + targets.length * CFG.SCORE_BREAK;
      state.blasts.push({
        id: uid(), x: it.x, y: it.y,
        maxR: CFG.CELL * 1.6, life: CFG.BLAST_LIFE, maxLife: CFG.BLAST_LIFE
      });
      for (const b of targets) {
        burst(b.x, b.y, D.SHAPE_STYLE[b.shape].main, 7, 150);
        emit('break', { shape: b.shape, col: b.col, row: b.row, silent: true });
      }
      state.blocks = state.blocks.filter(
        (b) => !(Math.abs(b.col - it.col) <= r && Math.abs(b.row - it.row) <= r)
      );
      state.shake = Math.max(state.shake, CFG.SHAKE_TIME);
      addFloat(it.x, it.y - 8, '炸弹爆破', D.ITEM_STYLE.bomb.glow);
      emit('bomb', { x: it.x, y: it.y, count: targets.length });
    }

    // 球与图形/道具的最近碰撞
    function collideEntities(ball) {
      let hit = null;
      for (let i = 0; i < state.blocks.length; i++) {
        const b = state.blocks[i];
        let r;
        if (b.shape === 'square') {
          r = circleVsRect(ball.x, ball.y, CFG.BALL_R, b.x, b.y, CFG.BLOCK_HALF);
        } else if (b.shape === 'circle') {
          r = circleVsCircle(ball.x, ball.y, CFG.BALL_R, b.x, b.y, CFG.BLOCK_HALF);
        } else {
          r = circleVsTri(ball.x, ball.y, CFG.BALL_R, triVerts(b.x, b.y));
        }
        if (r.hit && (!hit || r.d < hit.d)) hit = { kind: 'block', obj: b, index: i, r };
      }
      for (let i = 0; i < state.items.length; i++) {
        const it = state.items[i];
        const r = circleVsCircle(ball.x, ball.y, CFG.BALL_R, it.x, it.y, CFG.ITEM_R);
        if (r.hit && (!hit || r.d < hit.d)) hit = { kind: 'item', obj: it, index: i, r };
      }
      if (!hit) return;

      const n = hit.r;
      const nx = n.inside ? n.nx : (ball.x - n.cx) / (Math.hypot(ball.x - n.cx, ball.y - n.cy) || 1);
      const ny = n.inside ? n.ny : (ball.y - n.cy) / (Math.hypot(ball.x - n.cx, ball.y - n.cy) || 1);

      if (hit.kind === 'block') {
        const b = hit.obj;
        const reflected = reflect(ball.vx, ball.vy, nx, ny);
        const fixed = ensureMinVy(reflected.vx, reflected.vy);
        ball.vx = fixed.vx; ball.vy = fixed.vy;
        ball.x = n.cx + nx * (CFG.BALL_R + 0.6);
        ball.y = n.cy + ny * (CFG.BALL_R + 0.6);

        b.hp--;
        b.hitT = CFG.HIT_FLASH;
        state.score += CFG.SCORE_HIT;
        burst(ball.x, ball.y, D.SHAPE_STYLE[b.shape].glow, 3, 90);
        if (b.hp <= 0) {
          removeBlockAt(hit.index);
          killBlock(b);
        } else {
          emit('hit', { shape: b.shape, hp: b.hp });
        }
      } else {
        const it = hit.obj;
        const reflected = reflect(ball.vx, ball.vy, nx, ny);
        const fixed = ensureMinVy(reflected.vx, reflected.vy);
        ball.vx = fixed.vx; ball.vy = fixed.vy;
        ball.x = n.cx + nx * (CFG.BALL_R + 0.6);
        ball.y = n.cy + ny * (CFG.BALL_R + 0.6);

        state.items.splice(hit.index, 1);
        if (it.kind === 'ball') applyBallItem(it);
        else if (it.kind === 'laser') applyLaser(it);
        else applyBomb(it);
      }
    }

    function collideWalls(ball) {
      const r = CFG.BALL_R;
      let bumped = false;
      if (ball.x < r) { ball.x = r; ball.vx = Math.abs(ball.vx); bumped = true; }
      else if (ball.x > CFG.W - r) { ball.x = CFG.W - r; ball.vx = -Math.abs(ball.vx); bumped = true; }
      if (ball.y < r) { ball.y = r; ball.vy = Math.abs(ball.vy); bumped = true; }
      if (bumped) emit('wall');
    }

    function moveBall(ball, dt) {
      const travel = CFG.BALL_SPEED * dt;
      const steps = Math.max(1, Math.ceil(travel / (CFG.BALL_R * 0.6)));
      const sdt = dt / steps;
      for (let k = 0; k < steps; k++) {
        ball.x += ball.vx * sdt;
        ball.y += ball.vy * sdt;
        collideWalls(ball);
        collideEntities(ball);
        if (ball.y > CFG.COLLECT_Y && ball.vy > 0) {
          ball.active = false;
          state.recovered++;
          return;
        }
      }
    }

    function gameOver() {
      state.phase = 'gameover';
      state.result = { round: state.round, score: state.score, ballCount: state.ballCount };
      state.shake = CFG.SHAKE_TIME;
      emit('over', state.result);
    }

    // 回合结算：全体下移一格 → 回合 +1 → 顶部生成新行 → 触底判负
    function settle() {
      for (const o of state.blocks.concat(state.items)) {
        o.row++;
        syncPos(o);
      }
      state.round++;
      spawnRow();
      state.balls = [];
      emit('turn', { round: state.round });
      if (state.blocks.some((b) => b.y + CFG.BLOCK_HALF > CFG.DANGER_Y)) {
        gameOver();
      } else {
        state.phase = 'aiming';
      }
    }

    function updateEffects(dt) {
      for (const p of state.particles) {
        p.life -= dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= 0.92; p.vy = p.vy * 0.92 + 60 * dt;
      }
      state.particles = state.particles.filter((p) => p.life > 0);
      for (const b of state.blocks) if (b.hitT > 0) b.hitT -= dt;
      for (const z of state.beams) z.life -= dt;
      state.beams = state.beams.filter((z) => z.life > 0);
      for (const z of state.blasts) z.life -= dt;
      state.blasts = state.blasts.filter((z) => z.life > 0);
      for (const f of state.floats) { f.life -= dt; f.y -= 26 * dt; }
      state.floats = state.floats.filter((f) => f.life > 0);
      if (state.shake > 0) state.shake -= dt;
    }

    function tick(dt) {
      updateEffects(dt);
      if (state.phase !== 'shooting') return;

      if (state.pending > 0) {
        state.fireTimer -= dt;
        if (state.fireTimer <= 0) {
          fireBall();
          state.fireTimer = CFG.FIRE_GAP;
        }
      }

      for (const ball of state.balls) {
        if (!ball.active) continue;
        ball.life += dt;
        if (ball.life > CFG.BALL_LIFE_CAP) {
          // 兜底：长时间未回收的球强制导向下方
          const fixed = ensureMinVy(ball.vx, Math.abs(ball.vy) + CFG.BALL_SPEED * 0.2);
          ball.vx = fixed.vx; ball.vy = Math.abs(fixed.vy);
        }
        moveBall(ball, dt);
      }

      if (state.pending === 0 && state.fired === state.recovered) {
        settle();
      }
    }

    // 测试辅助：直接注入图形/道具
    function injectBlock(col, row, hp, shape) {
      const b = { id: uid(), shape: shape || 'square', col, row, hp: hp || 1, maxHp: hp || 1, hitT: 0 };
      syncPos(b);
      state.blocks.push(b);
      return b;
    }
    function injectItem(kind, col, row) {
      const it = { id: uid(), kind, col, row };
      syncPos(it);
      state.items.push(it);
      return it;
    }

    restart();

    return {
      state,
      restart, setAimPoint, setAimAngle, launch, tick, settle,
      injectBlock, injectItem,
      triVerts, pointInTriangle, closestOnSegment,
      circleVsRect, circleVsCircle, circleVsTri, reflect, ensureMinVy
    };
  }

  const api = {
    createGame, reflect, ensureMinVy, circleVsRect, circleVsCircle,
    circleVsTri, triVerts, pointInTriangle, closestOnSegment
  };
  if (isNode) module.exports = api;
  else root.GBEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
