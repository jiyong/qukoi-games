(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const D = isNode ? require('./data.js') : root.CDData;

  const CORE_HP = 20;
  const PREP_TIME = 10;
  const WAVE_BREAK = 6;
  const LANE_COUNT = 4; // vertical lanes
  const FIELD_W = 16;
  const FIELD_H = 6;
  const PLAYER_X = 1.5; // player stays on the left side

  const stat = (def, name) => def[name];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const fail = (reason) => ({ ok: false, reason });

  function hpScale(level, waveIdx) {
    return (1 + (level - 1) * 0.18) * (1 + waveIdx * 0.05);
  }

  function starsFor(hp) {
    if (hp >= CORE_HP) return 3;
    if (hp >= CORE_HP * 0.6) return 2;
    return hp >= 1 ? 1 : 0;
  }

  function buildQueue(wave, start, waveIdx) {
    const queue = [];
    for (const [type, count, gap, delay = 0] of wave) {
      const group = D.ENEMIES[type].group || 1;
      for (let k = 0; k < count; k++) {
        for (let g = 0; g < group; g++) {
          const lane = Math.floor(Math.random() * LANE_COUNT);
          queue.push({ at: start + delay + k * gap + g * 0.15, type, waveIdx, lane });
        }
      }
    }
    return queue.sort((a, b) => a.at - b.at);
  }

  function createEngine(level, opts = {}) {
    const emit = opts.onEvent || (() => {});
    let nextId = 1;
    const s = {
      status: 'prep', level: level.id,
      gold: level.gold, coreHp: CORE_HP, maxCoreHp: CORE_HP,
      wave: 0, totalWaves: level.waves.length,
      time: 0, nextWaveAt: PREP_TIME, queue: [],
      player: {
        x: PLAYER_X, y: 1.5, form: 'robot', hp: D.FORMS.robot.hp, maxHp: D.FORMS.robot.hp,
        cooldowns: { missile: 0, shield: 0, transform: 0 },
        shieldUntil: 0, facing: 1, // 1 = right, -1 = left
      },
      enemies: [], shots: [], particles: [], stars: 0, score: 0,
    };

    const isOver = () => s.status === 'won' || s.status === 'lost';

    function startNow() {
      if (s.status !== 'prep') return 0;
      const bonus = Math.floor(s.nextWaveAt - s.time) * 3;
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
      const laneY = (item.lane + 0.5) * (FIELD_H / LANE_COUNT);
      s.enemies.push({
        kind: 'enemy', id: nextId++, type: item.type,
        x: FIELD_W + 0.5, y: laneY,
        hp, maxHp: hp, speed: def.speed, damage: def.damage,
        flying: !!def.flying, armor: def.armor || 0, boss: !!def.boss,
        size: def.size || 1, dead: false, phase2: false,
      });
    }

    function damageEnemy(e, amount, explosive) {
      if (!e || e.dead) return;
      const dealt = e.armor && !explosive ? amount * (1 - e.armor) : amount;
      e.hp -= dealt;
      // Boss phase 2 trigger
      if (e.boss && D.ENEMIES[e.type].phase2 && !e.phase2 && e.hp > 0 && e.hp <= e.maxHp * 0.4) {
        e.phase2 = true;
        e.speed *= 1.5;
        e.damage *= 1.3;
        emit('phase2', { enemy: e });
      }
      if (e.hp > 0) return;
      e.dead = true;
      const def = D.ENEMIES[e.type];
      s.gold += Math.floor(def.score / 2);
      s.score += def.score;
      emit('kill', { enemy: e, score: def.score });
    }

    function movePlayer(dx, dy) {
      const p = s.player;
      p.x = Math.max(0.5, Math.min(FIELD_W * 0.4, p.x + dx));
      p.y = Math.max(0.5, Math.min(FIELD_H - 0.5, p.y + dy));
      if (dx > 0) p.facing = 1;
      else if (dx < 0) p.facing = -1;
    }

    function transform() {
      const p = s.player;
      const newForm = p.form === 'robot' ? 'vehicle' : 'robot';
      const oldForm = p.form;
      p.form = newForm;
      const def = D.FORMS[newForm];
      p.maxHp = def.hp;
      p.hp = Math.min(p.hp + 20, p.maxHp); // heal on transform
      // Transform shockwave
      if (s.player.cooldowns.transform <= 0) {
        const ab = D.ABILITIES.transform;
        s.player.cooldowns.transform = ab.cooldown;
        for (const e of s.enemies) {
          if (!e.dead && dist(p, e) <= ab.radius) {
            damageEnemy(e, ab.damage, true);
          }
        }
        emit('transform', { from: oldForm, to: newForm });
      }
    }

    function fire() {
      const p = s.player;
      const formDef = D.FORMS[p.form];
      // Find nearest enemy in front
      let best = null;
      let bestD = formDef.range;
      for (const e of s.enemies) {
        if (e.dead) continue;
        const d = dist(p, e);
        if (d <= bestD && e.x >= p.x) {
          best = e;
          bestD = d;
        }
      }
      if (!best) return;
      damageEnemy(best, formDef.damage, false);
      s.shots.push({
        kind: p.form === 'robot' ? 'laser' : 'ram',
        x: p.x, y: p.y, tx: best.x, ty: best.y,
        life: 0.15, maxLife: 0.15,
      });
      emit('fire', { form: p.form });
    }

    function useAbility(name) {
      const p = s.player;
      if (p.cooldowns[name] > 0) return fail('cooldown');
      const ab = D.ABILITIES[name];
      if (!ab) return fail('unknown');
      p.cooldowns[name] = ab.cooldown;

      if (name === 'missile') {
        // Fire homing missiles at up to 3 enemies
        const targets = s.enemies.filter((e) => !e.dead).sort((a, b) => a.x - b.x).slice(0, ab.count);
        for (const t of targets) {
          s.shots.push({
            kind: 'missile', x: p.x, y: p.y, tx: t.x, ty: t.y, targetId: t.id,
            dmg: ab.damage, life: 0.8, maxLife: 0.8,
          });
        }
        emit('ability', { name });
      } else if (name === 'shield') {
        p.shieldUntil = s.time + ab.duration;
        emit('ability', { name });
      } else if (name === 'transform') {
        transform();
      }
      return { ok: true };
    }

    function moveEnemies(dt) {
      for (const e of s.enemies) {
        if (e.dead) continue;
        e.x -= e.speed * dt;
        // Check collision with player
        const p = s.player;
        if (dist(p, e) < 0.6 + e.size * 0.3) {
          if (p.shieldUntil > s.time) {
            damageEnemy(e, 30, true); // reflect damage
          } else {
            p.hp -= e.damage;
            e.dead = true;
            emit('hit', { damage: e.damage });
          }
        }
        // Reached the core (left edge)
        if (e.x <= 0) {
          e.dead = true;
          s.coreHp = Math.max(0, s.coreHp - e.damage);
          emit('coreHit', { damage: e.damage, hp: s.coreHp });
        }
      }
    }

    function updateShots(dt) {
      for (const sh of s.shots) {
        sh.life -= dt;
        if (sh.kind === 'missile' && sh.targetId) {
          const target = s.enemies.find((e) => e.id === sh.targetId && !e.dead);
          if (target) {
            const dx = target.x - sh.x;
            const dy = target.y - sh.y;
            const d = Math.hypot(dx, dy);
            const step = 8 * dt;
            if (d <= step) {
              damageEnemy(target, sh.dmg, true);
              sh.life = 0;
            } else {
              sh.x += (dx / d) * step;
              sh.y += (dy / d) * step;
            }
          }
        }
      }
      s.shots = s.shots.filter((sh) => sh.life > 0);
    }

    function updateCooldowns(dt) {
      for (const key of Object.keys(s.player.cooldowns)) {
        s.player.cooldowns[key] = Math.max(0, s.player.cooldowns[key] - dt);
      }
    }

    function checkEnd() {
      if (s.coreHp <= 0 || s.player.hp <= 0) {
        s.status = 'lost';
        emit('lose', {});
        return;
      }
      if (s.wave === s.totalWaves && s.queue.length === 0 && s.enemies.length === 0) {
        s.status = 'won';
        s.stars = starsFor(s.coreHp);
        emit('win', { stars: s.stars, score: s.score });
      }
    }

    function tick(dt) {
      if (isOver()) return;
      s.time += dt;
      if (s.status === 'prep' && s.time >= s.nextWaveAt) startWave();
      while (s.queue.length && s.queue[0].at <= s.time) spawn(s.queue.shift());
      moveEnemies(dt);
      updateShots(dt);
      updateCooldowns(dt);
      s.enemies = s.enemies.filter((e) => !e.dead);
      checkEnd();
      if (!isOver()) checkBreak();
    }

    return {
      state: s, tick, movePlayer, fire, transform, useAbility, startNow,
      FIELD_W, FIELD_H, LANE_COUNT,
    };
  }

  const api = { createEngine, starsFor, hpScale, buildQueue, CORE_HP, PREP_TIME, WAVE_BREAK, FIELD_W, FIELD_H, LANE_COUNT };
  if (isNode) module.exports = api;
  else root.CDEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
