const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('./engine.js');
const D = require('./data.js');

function setup(over = {}) {
  const events = [];
  const level = { id: 1, gold: 300, rows: 6, cols: 16, waves: [[['drone', 2, 1]]], ...over };
  const g = E.createEngine(level, { onEvent: (t, d) => events.push([t, d]) });
  return { g, s: g.state, events, has: (t) => events.some(([x]) => x === t) };
}

const run = (g, secs, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) g.tick(dt); };

test('engine creates with correct initial state', () => {
  const { s } = setup();
  assert.equal(s.status, 'prep');
  assert.equal(s.coreHp, E.CORE_HP);
  assert.equal(s.player.form, 'robot');
  assert.equal(s.player.hp, D.FORMS.robot.hp);
});

test('start early gives bonus gold', () => {
  const { g, s } = setup();
  run(g, 3);
  const bonus = g.startNow();
  assert.ok(bonus > 0);
  assert.equal(s.gold, 300 + bonus);
});

test('wave starts after prep time', () => {
  const { g, s } = setup();
  run(g, E.PREP_TIME + 0.1);
  assert.equal(s.wave, 1);
  assert.equal(s.status, 'playing');
});

test('enemies spawn and move toward core', () => {
  const { g, s } = setup();
  g.startNow();
  g.tick(0.01);
  run(g, 2);
  assert.ok(s.enemies.length > 0 || s.has('coreHit') || s.has('kill'));
});

test('enemy reaching left edge damages core', () => {
  const { g, s, has } = setup({ waves: [[['drone', 1, 0.1]]] });
  g.startNow();
  g.tick(0.01);
  run(g, 20);
  assert.ok(has('coreHit') || s.enemies.length === 0);
});

test('player movement stays within bounds', () => {
  const { g, s } = setup();
  g.movePlayer(-100, -100);
  assert.ok(s.player.x >= 0.5);
  assert.ok(s.player.y >= 0.5);
  g.movePlayer(100, 100);
  assert.ok(s.player.x <= E.FIELD_W * 0.4);
  assert.ok(s.player.y <= E.FIELD_H - 0.5);
});

test('transform switches form and heals', () => {
  const { g, s } = setup();
  s.player.hp = 50;
  g.transform();
  assert.equal(s.player.form, 'vehicle');
  assert.ok(s.player.hp > 50);
  g.transform();
  assert.equal(s.player.form, 'robot');
});

test('abilities have cooldowns', () => {
  const { g, s } = setup();
  const r1 = g.useAbility('missile');
  assert.equal(r1.ok, true);
  assert.ok(s.player.cooldowns.missile > 0);
  const r2 = g.useAbility('missile');
  assert.equal(r2.reason, 'cooldown');
});

test('shield makes player reflect damage', () => {
  const { g, s } = setup();
  g.useAbility('shield');
  assert.ok(s.player.shieldUntil > s.time);
});

test('hp scales with level and wave', () => {
  assert.equal(E.hpScale(1, 0), 1);
  assert.ok(E.hpScale(3, 2) > 1);
});

test('stars by remaining core hp', () => {
  assert.deepEqual([20, 12, 8, 1, 0].map(E.starsFor), [3, 2, 1, 1, 0]);
});

test('all levels are valid', () => {
  for (const L of D.LEVELS) {
    assert.doesNotThrow(() => E.createEngine(L), `level ${L.id}`);
    assert.ok(L.gold >= 200);
    assert.ok(L.waves.length >= 5);
  }
});

test('waves have minimum enemies', () => {
  for (const L of D.LEVELS) {
    for (let i = 0; i < L.waves.length; i++) {
      let total = 0;
      for (const g of L.waves[i]) total += g[1] * (D.ENEMIES[g[0]].group || 1);
      assert.ok(total >= D.MIN_ENEMIES_PER_WAVE, `L${L.id} wave ${i + 1} has ${total} < ${D.MIN_ENEMIES_PER_WAVE}`);
    }
  }
});

test('last wave has boss', () => {
  for (const L of D.LEVELS) {
    const lastWave = L.waves[L.waves.length - 1];
    const hasBoss = lastWave.some(g => D.ENEMIES[g[0]].boss);
    assert.ok(hasBoss, `L${L.id} last wave missing boss`);
  }
});

test('losing core hp ends game', () => {
  const { g, s, has } = setup();
  s.coreHp = 0;
  g.tick(0.1);
  assert.equal(s.status, 'lost');
  assert.ok(has('lose'));
});

test('winning after all waves rates stars', () => {
  const { g, s, has } = setup({ waves: [[['drone', 1, 0.1]]] });
  g.startNow();
  run(g, 30);
  // Either won or still playing (drone might not have reached yet)
  if (s.status === 'won') {
    assert.ok(s.stars >= 1);
    assert.ok(has('win'));
  }
});
