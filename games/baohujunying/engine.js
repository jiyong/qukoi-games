/* 保护军营：核心战斗引擎（纯逻辑，无DOM依赖） */
(function (root) {
  'use strict';
  const D = (typeof module !== 'undefined' && module.exports) ? require('./data') : root.BHJYData;
  const { CONFIG, UNITS, ENEMIES, LEVELS } = D;

  function createEmptyGrid() {
    const grid = [];
    for (let r = 0; r < CONFIG.ROWS; r++) {
      grid[r] = [];
      for (let c = 0; c < CONFIG.COLS; c++) grid[r][c] = null;
    }
    return grid;
  }

  function createState(unlockedLevel) {
    return {
      level: 1,
      gold: 0,
      grid: createEmptyGrid(),
      mobileUnits: [],
      enemies: [],
      bullets: [],
      effects: [],
      selectedCard: null,
      state: 'ready', // ready / fighting / win / lose
      currentWave: 0,
      spawnQueue: [],
      spawnTimer: 0,
      totalWaves: 0,
      unlockedLevel: Math.max(1, unlockedLevel || 1),
      eventLog: []
    };
  }

  function loadLevel(state, level) {
    const conf = LEVELS[level - 1];
    state.level = level;
    state.gold = conf.startGold;
    state.grid = createEmptyGrid();
    state.mobileUnits = [];
    state.enemies = [];
    state.bullets = [];
    state.effects = [];
    state.selectedCard = null;
    state.state = 'ready';
    state.currentWave = 0;
    state.spawnQueue = [];
    state.spawnTimer = 0;
    state.totalWaves = conf.waves.length;
    state.eventLog = [];
    return state;
  }

  function canPlace(state, row, col) {
    const key = state.selectedCard;
    if (!key) return { ok: false, reason: 'no-card' };
    const conf = UNITS[key];
    if (state.gold < conf.cost) return { ok: false, reason: 'no-gold' };
    if (state.grid[row][col]) return { ok: false, reason: 'occupied' };
    if (conf.frontOnly && row > 1) return { ok: false, reason: 'front-only' };
    return { ok: true, conf };
  }

  function placeUnit(state, row, col) {
    const check = canPlace(state, row, col);
    if (!check.ok) return check;
    const conf = check.conf;
    state.gold -= conf.cost;

    if (conf.type === 'mobile') {
      for (let i = 0; i < conf.count; i++) {
        state.mobileUnits.push({
          key: conf.key,
          hp: conf.hp, maxHp: conf.hp,
          x: CONFIG.BATTLE_W / 2 + (i - conf.count / 2) * 18,
          y: CONFIG.CAMP_Y - 25,
          targetEnemy: null,
          atkCd: 0,
          moveSpeed: conf.key === 'tank' ? 35 : 55
        });
      }
    } else {
      state.grid[row][col] = {
        key: conf.key,
        hp: conf.hp, maxHp: conf.hp,
        row, col,
        x: col * CONFIG.CELL_W + CONFIG.CELL_W / 2,
        y: CONFIG.HUD_H + row * CONFIG.CELL_H + CONFIG.CELL_H / 2,
        atkCd: 0
      };
    }
    state.selectedCard = null;
    return { ok: true, type: conf.type, sound: 'place' };
  }

  function startNextWave(state) {
    if (state.currentWave >= state.totalWaves || state.state !== 'ready') return false;
    const waveConf = LEVELS[state.level - 1].waves[state.currentWave];
    state.spawnQueue = [];
    waveConf.forEach(group => {
      const [type, count, interval] = group;
      if (count === 0) return;
      for (let i = 0; i < count; i++) {
        state.spawnQueue.push({ type, delay: i * interval * 1000 });
      }
    });
    state.spawnTimer = 0;
    state.state = 'fighting';
    state.currentWave++;
    return true;
  }

  function spawnEnemy(state, type) {
    const conf = ENEMIES[type];
    const col = Math.floor(Math.random() * CONFIG.COLS);
    state.enemies.push({
      type,
      hp: conf.hp, maxHp: conf.hp,
      col,
      x: col * CONFIG.CELL_W + CONFIG.CELL_W / 2,
      y: CONFIG.HUD_H - 20,
      atkCd: 0,
      target: null,
      stopped: false
    });
  }

  function addEffect(state, type, x, y, extra = {}) {
    state.effects.push(Object.assign({ type, x, y, t: 0, dur: 0.3 }, extra));
  }

  function updateEnemies(state, dt, hooks) {
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      const conf = ENEMIES[e.type];
      e.atkCd -= dt;

      let stopY = CONFIG.CAMP_Y;
      let blockTarget = null;

      if (!conf.air) {
        for (let r = 0; r < CONFIG.ROWS; r++) {
          const u = state.grid[r][e.col];
          if (u && u.y > e.y) {
            const dist = u.y - e.y;
            if (dist < conf.stopDist + 30 && u.y < stopY) {
              stopY = u.y - conf.stopDist;
              blockTarget = u;
            }
          }
        }
        for (const mu of state.mobileUnits) {
          if (Math.abs(mu.x - e.x) < 40 && mu.y > e.y) {
            const dist = mu.y - e.y;
            if (dist < conf.stopDist + 25 && mu.y < stopY) {
              stopY = mu.y - conf.stopDist;
              blockTarget = mu;
            }
          }
        }
        if (conf.blockByTrench) {
          for (let r = 0; r < CONFIG.ROWS; r++) {
            const u = state.grid[r][e.col];
            if (u && u.key === 'trench' && u.y > e.y) {
              const ty = u.y - conf.stopDist;
              if (ty < stopY) { stopY = ty; blockTarget = u; }
            }
          }
        }
      }

      if (conf.stopEarly && e.y > CONFIG.HUD_H + CONFIG.CELL_H * 2) e.stopped = true;

      if ((!e.stopped && e.y < stopY) || conf.air) {
        if (e.y < CONFIG.CAMP_Y - 10) e.y += conf.speed * dt;
      } else if (blockTarget && conf.dmg > 0 && e.atkCd <= 0) {
        if (conf.globalAtk) {
          const all = [];
          for (let r = 0; r < CONFIG.ROWS; r++)
            for (let c = 0; c < CONFIG.COLS; c++)
              if (state.grid[r][c]) all.push(state.grid[r][c]);
          state.mobileUnits.forEach(u => all.push(u));
          if (all.length) {
            const t = all[Math.floor(Math.random() * all.length)];
            t.hp -= conf.dmg;
            addEffect(state, 'explode', t.x, t.y, { dur: 0.3 });
            hooks && hooks.onSound && hooks.onSound('explode');
            e.atkCd = conf.atkInterval;
          }
        } else if (blockTarget.hp !== undefined) {
          blockTarget.hp -= conf.dmg;
          addEffect(state, 'hit', blockTarget.x, blockTarget.y, { dur: 0.2 });
          hooks && hooks.onSound && hooks.onSound(e.type === 'etank' || e.type === 'vehicle' ? 'cannonShot' : 'rifleShot');
          e.atkCd = conf.atkInterval;
        }
      }

      // 地雷触发
      if (!conf.air) {
        const row = Math.floor((e.y - CONFIG.HUD_H) / CONFIG.CELL_H);
        if (row >= 0 && row < CONFIG.ROWS && state.grid[row][e.col] && state.grid[row][e.col].key === 'mine') {
          const mine = state.grid[row][e.col];
          if (e.type === 'etank') e.hp = 0;
          else e.hp -= UNITS.mine.dmg;
          state.enemies.forEach(other => {
            if (other !== e && other.col === e.col && Math.abs(other.y - e.y) < CONFIG.CELL_H) {
              other.hp -= UNITS.mine.dmg;
            }
          });
          addEffect(state, 'explode', mine.x, mine.y, { dur: 0.5 });
          hooks && hooks.onSound && hooks.onSound('explode');
          state.grid[row][e.col] = null;
        }
      }

      // 死亡
      if (e.hp <= 0) {
        state.gold += conf.reward;
        addEffect(state, 'coin', e.x, e.y, { dur: 0.7, text: '+' + conf.reward });
        hooks && hooks.onSound && hooks.onSound('coin');
        state.enemies.splice(i, 1);
        continue;
      }

      // 清理死亡目标
      if (blockTarget && blockTarget.hp <= 0) {
        if (blockTarget.row !== undefined && state.grid[blockTarget.row][blockTarget.col] === blockTarget) {
          state.grid[blockTarget.row][blockTarget.col] = null;
        } else {
          const mi = state.mobileUnits.indexOf(blockTarget);
          if (mi >= 0) state.mobileUnits.splice(mi, 1);
        }
        hooks && hooks.onSound && hooks.onSound('explode');
      }
    }
  }

  function updateFixedUnits(state, dt, hooks) {
    for (let r = 0; r < CONFIG.ROWS; r++) {
      for (let c = 0; c < CONFIG.COLS; c++) {
        const u = state.grid[r][c];
        if (!u) continue;
        const conf = UNITS[u.key];
        if (conf.dmg === 0) continue;
        u.atkCd -= dt;
        if (u.atkCd > 0) continue;

        let targets = [];
        if (conf.antiAir) {
          targets = state.enemies.filter(e => ENEMIES[e.type].air);
        } else {
          targets = state.enemies.filter(e => {
            if (ENEMIES[e.type].air) return false;
            return e.col === c && e.y < u.y;
          });
        }
        if (!targets.length) continue;
        targets.sort((a, b) => b.y - a.y);

        if (conf.pierce) {
          addEffect(state, 'laser', u.x, u.y, {
            dur: 0.25, x1: u.x, y1: u.y, x2: u.x, y2: CONFIG.HUD_H
          });
          hooks && hooks.onSound && hooks.onSound('laserShot');
          targets.forEach(t => {
            const enemyConf = ENEMIES[t.type];
            let dmg = conf.dmg;
            if (enemyConf.armor > 0 && conf.antiArmor < 1) dmg *= (1 - enemyConf.armor);
            t.hp -= dmg;
          });
        } else {
          const target = targets[0];
          state.bullets.push({
            x: u.x, y: u.y - 20, target,
            dmg: conf.dmg, speed: 420,
            antiAir: conf.antiAir, antiArmor: conf.antiArmor
          });
          hooks && hooks.onSound && hooks.onSound(conf.sound);
        }
        u.atkCd = conf.atkInterval;
      }
    }
  }

  function updateMobileUnits(state, dt, hooks) {
    for (let i = state.mobileUnits.length - 1; i >= 0; i--) {
      const u = state.mobileUnits[i];
      const conf = UNITS[u.key];
      u.atkCd -= dt;

      let target = null;
      let maxY = -1;
      for (const e of state.enemies) {
        if (ENEMIES[e.type].air) continue;
        if (e.y > maxY) { maxY = e.y; target = e; }
      }
      u.targetEnemy = target;
      if (!target) continue;

      const tx = target.x;
      const ty = target.y + 40;
      const dx = tx - u.x;
      const dy = ty - u.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 35) {
        u.x += (dx / dist) * u.moveSpeed * dt;
        u.y += (dy / dist) * u.moveSpeed * dt;
      } else if (u.atkCd <= 0) {
        state.bullets.push({
          x: u.x, y: u.y - 15, target,
          dmg: conf.dmg, speed: 380,
          antiAir: false, antiArmor: conf.antiArmor
        });
        hooks && hooks.onSound && hooks.onSound(conf.sound);
        u.atkCd = conf.atkInterval;
      }

      if (u.hp <= 0) {
        state.mobileUnits.splice(i, 1);
        hooks && hooks.onSound && hooks.onSound('explode');
      }
    }
  }

  function updateBullets(state, dt) {
    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const b = state.bullets[i];
      if (!b.target || b.target.hp <= 0 || state.enemies.indexOf(b.target) < 0) {
        state.bullets.splice(i, 1);
        continue;
      }
      const dx = b.target.x - b.x;
      const dy = b.target.y - b.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 18) {
        const enemyConf = ENEMIES[b.target.type];
        let dmg = b.dmg;
        if (enemyConf.armor > 0) {
          if (b.antiArmor === 0 && enemyConf.armor === 1) dmg = 0;
          else dmg *= b.antiArmor >= 1 ? 1 : Math.max(0.1, 1 - enemyConf.armor + b.antiArmor);
        }
        b.target.hp -= dmg;
        addEffect(state, 'hit', b.target.x, b.target.y, { dur: 0.15 });
        state.bullets.splice(i, 1);
      } else {
        b.x += (dx / dist) * b.speed * dt;
        b.y += (dy / dist) * b.speed * dt;
      }
    }
  }

  function updateEffects(state, dt) {
    for (let i = state.effects.length - 1; i >= 0; i--) {
      const ef = state.effects[i];
      ef.t += dt;
      if (ef.t >= ef.dur) state.effects.splice(i, 1);
    }
  }

  function update(state, dt, hooks) {
    if (state.state !== 'fighting' && state.state !== 'ready') return state.state;

    if (state.state === 'fighting' && state.spawnQueue.length > 0) {
      state.spawnTimer += dt * 1000;
      if (state.spawnTimer >= state.spawnQueue[0].delay) {
        const spawn = state.spawnQueue.shift();
        spawnEnemy(state, spawn.type);
        state.spawnTimer = 0;
      }
    }

    updateEnemies(state, dt, hooks);
    updateFixedUnits(state, dt, hooks);
    updateMobileUnits(state, dt, hooks);
    updateBullets(state, dt);
    updateEffects(state, dt);

    for (const e of state.enemies) {
      if (e.y >= CONFIG.CAMP_Y - 10) {
        state.state = 'lose';
        hooks && hooks.onSound && hooks.onSound('lose');
        return 'lose';
      }
    }

    if (state.state === 'fighting' && state.currentWave >= state.totalWaves
      && state.enemies.length === 0 && state.spawnQueue.length === 0) {
      state.state = 'win';
      hooks && hooks.onSound && hooks.onSound('win');
      return 'win';
    }

    if (state.state === 'fighting' && state.spawnQueue.length === 0
      && state.enemies.length === 0 && state.currentWave < state.totalWaves) {
      state.state = 'ready';
    }
    return state.state;
  }

  const api = {
    createState, loadLevel, canPlace, placeUnit,
    startNextWave, update, CONFIG, UNITS, ENEMIES, LEVELS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BHJYEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
