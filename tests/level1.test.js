import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game, Stage } from '../src/game/game.js';
import { ROOF, floorAt, isPit, level } from '../src/game/level1.js';
import strings from '../src/strings/pt-BR.js';
import { playLevel1 } from './playthrough.js';

const DT = 1 / 120;

function advance(game, seconds, input = {}) {
  for (let t = 0; t < seconds; t += DT) game.step(DT, { dir: 0, ...input });
}

/** A game placed in the blackout market, with the Snuffer wherever the test needs him. */
function market({ heroineX, snufferX, snufferDir = 1, lightOn = false }) {
  const game = new Game();
  game.start({
    time: 60,
    faints: 0,
    flags: { hasFuse: true, gate1Open: true, snufferArrived: true },
    checkpoint: { stage: Stage.MARKET, x: heroineX, y: 0 },
  });
  game.lightOn = lightOn;
  const snuffer = game.snuffers.find((s) => s.id === 2);
  snuffer.x = snufferX;
  snuffer.dir = snufferDir;
  return { game, snuffer, heroine: game.heroine };
}

test('level 1 can be finished from start to end', () => {
  const { game, time, log } = playLevel1();
  assert.ok(game.isEnding);
  assert.ok(time < 240, `took ${time.toFixed(0)} s`);
  for (const key of Object.keys(strings.messages)) {
    assert.ok(
      log.some((e) => e.name === 'message' && e.data === key),
      `message "${key}" was never sent`,
    );
  }
});

test('every text the game asks for exists', () => {
  const { log } = playLevel1();
  for (const { name, data } of log) {
    if (name === 'message') assert.ok(strings.messages[data], data);
    if (name === 'hint') assert.ok(strings.hints[data], data);
  }
});

test('she climbs the truck step by step: hood, cab, cargo', () => {
  const tops = level.solids
    .filter((s) => s.x0 > 3700 && s.x1 < 5400 && !s.isRoof)
    .map((s) => Math.round(s.top));
  assert.deepEqual(tops, [542, 770, 860]);
});

test('pits have no floor, and rooftops do', () => {
  const [start, end] = level.pits[0];
  assert.ok(isPit(floorAt((start + end) / 2, 0)));
  assert.equal(floorAt(8000, -ROOF), -ROOF);
});

test('the phone light is seen from far away, darkness is not', () => {
  const lit = market({ heroineX: 17000, snufferX: 18900, snufferDir: -1, lightOn: true });
  assert.ok(lit.snuffer.canSee(lit.game));
  const dark = market({ heroineX: 17000, snufferX: 18900, snufferDir: -1 });
  assert.ok(!dark.snuffer.canSee(dark.game));
});

test('hiding behind a dumpster keeps her safe while her breath lasts', () => {
  const { game, heroine, snuffer } = market({ heroineX: 17580, snufferX: 18100, snufferDir: 1 });
  snuffer.state = 'search';
  advance(game, 3, { down: true });
  assert.ok(heroine.hidingSpot);
  assert.ok(heroine.holdingBreath);
  assert.ok(!heroine.isFainted);
});

test('lighting a lamp lures the Snuffer, who puts it out', () => {
  const { game, snuffer } = market({ heroineX: 15050, snufferX: 20000, snufferDir: 1 });
  const lamp = level.lamps.find((l) => l.x === 18250);
  game.lightLamp(lamp);
  advance(game, 0.5);
  assert.equal(snuffer.dir, -1);
  advance(game, 8);
  assert.equal(lamp.lit, false);
});

test('a checkpoint restores what she had already done', () => {
  const first = new Game();
  first.takeFuse();
  const second = new Game();
  second.start(JSON.parse(JSON.stringify(first.save())));
  assert.equal(second.flags.hasFuse, true);
  assert.equal(second.heroine.y, -ROOF);
  assert.equal(second.objective, 'placeFuse');
});
