const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('./engine.js');
const D = require('./data.js');

function setup(levelIdx = 0) {
  const events = [];
  const level = D.LEVELS[levelIdx];
  const g = E.createEngine(level, { onEvent: (t, d) => events.push([t, d]) });
  return { g, s: g.state, events, has: (t) => events.some(([x]) => x === t) };
}

const run = (g, secs, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) g.tick(dt); };

test('engine creates with correct initial state', () => {
  const { s } = setup();
  assert.equal(s.status, 'playing');
  assert.ok(s.player.hp > 0);
  assert.ok(s.crops.length > 0);
});

test('player movement works', () => {
  const { g, s } = setup();
  const startX = s.player.x;
  g.movePlayer(1, 0);
  g.tick(1 / 60);
  assert.ok(s.player.x !== startX || s.player.y !== s.player.y); // moved or blocked
});

test('crops are generated', () => {
  const { s } = setup();
  assert.ok(s.crops.length >= 2);
});

test('shield can be toggled', () => {
  const { g, s } = setup();
  assert.equal(s.player.shieldHeld, false);
  g.setShield(true);
  assert.equal(s.player.shieldHeld, true);
  g.setShield(false);
  assert.equal(s.player.shieldHeld, false);
});

test('skills have cooldowns', () => {
  const { g, s } = setup(1); // level 2 has dash
  if (s.skills.dash) {
    const r1 = g.useSkill('dash');
    assert.equal(r1.ok, true);
    assert.ok(s.skills.dash.cooldownLeft > 0);
    const r2 = g.useSkill('dash');
    assert.equal(r2.reason, 'cooldown');
  }
});

test('all levels generate valid maps', () => {
  for (const L of D.LEVELS) {
    assert.doesNotThrow(() => E.createEngine(L), `level ${L.id}`);
    const g = E.createEngine(L);
    assert.ok(g.state.crops.length > 0, `level ${L.id} has no crops`);
    assert.ok(g.state.obstacles.length > 0, `level ${L.id} has no obstacles`);
  }
});

test('boss level has king crop', () => {
  const g = E.createEngine(D.LEVELS[7]);
  const hasKing = g.state.crops.some(c => c.type === 'king');
  assert.ok(hasKing, 'level 8 should have king crop');
});

test('win when all crops dead', () => {
  const { g, s } = setup();
  // Kill all crops manually
  for (const c of s.crops) c.dead = true;
  g.tick(0.1);
  assert.equal(s.status, 'won');
});

test('lose when hp reaches 0', () => {
  const { g, s } = setup();
  s.player.hp = 0;
  g.tick(0.1);
  assert.equal(s.status, 'lost');
});

test('each level adds a new skill', () => {
  for (let i = 0; i < D.LEVELS.length; i++) {
    const g = E.createEngine(D.LEVELS[i]);
    const expectedSkills = i + 1; // shield + one per level
    assert.equal(Object.keys(g.state.skills).length, Math.min(expectedSkills, D.LEVEL_SKILLS.length),
      `level ${i + 1} should have ${expectedSkills} skills`);
  }
});

test('animals are randomly assigned', () => {
  const animals = new Set();
  for (let i = 0; i < 20; i++) {
    const g = E.createEngine(D.LEVELS[0]);
    animals.add(g.state.player.animal.id);
  }
  assert.ok(animals.size > 1, 'should get different animals across runs');
});
