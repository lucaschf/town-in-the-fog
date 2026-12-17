import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPit } from '../src/game/level.js';
import { LINE_3, ROOF, YARD, level, line3Lamps } from '../src/game/town/map.js';
import { LANTERN_X, Snuffer } from '../src/game/town/snuffer.js';
import { Stage, Town } from '../src/game/town/town.js';
import strings from '../src/strings/pt-BR.js';
import { playTown } from './play-town.js';

const DT = 1 / 120;

function advance(game, seconds, input = {}) {
  for (let t = 0; t < seconds; t += DT) game.step(DT, { dir: 0, ...input });
}

/** A game placed in the blackout market, with the Snuffer wherever the test needs him. */
function market({ heroineX, snufferX, snufferDir = 1, lightOn = false }) {
  const game = new Town();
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
  const { game, time, log } = playTown();
  assert.ok(game.isEnding);
  assert.ok(time < 300, `took ${time.toFixed(0)} s`);
  const keys = ['bus', 'lights', 'marks', 'dark', 'below', 'bait', 'cover', 'two', 'line3', 'run', 'ending'];
  for (const key of keys) {
    assert.ok(
      log.some((e) => e.name === 'message' && e.data === key),
      `message "${key}" was never sent`,
    );
  }
});

test('every text the game asks for exists', () => {
  const { log } = playTown();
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
  assert.ok(isPit(level.floorAt((start + end) / 2, 0)));
  assert.equal(level.floorAt(8000, -ROOF), -ROOF);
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

test('he lowers the bell right over the lantern, from either side of the post', () => {
  for (const snufferX of [17000, 20600]) {
    const { game, snuffer } = market({ heroineX: 15050, snufferX, snufferDir: 1 });
    game.lightOn = false;
    const lamp = level.lamps.find((l) => l.x === 18250);
    game.lightLamp(lamp);
    for (let t = 0; t < 12 && snuffer.frame !== 'snuff-cover'; t += 0.1) advance(game, 0.1);
    assert.equal(snuffer.frame, 'snuff-cover');
    assert.ok(Math.abs(snuffer.x + snuffer.dir * 484 - (lamp.x + LANTERN_X)) < 12);
    assert.ok(lamp.lit);
    // The flame fades before it dies, and then the light is in the bell.
    advance(game, 0.4);
    assert.ok(lamp.power < 0.6);
    advance(game, 0.5);
    assert.ok(!lamp.lit);
    assert.ok(snuffer.glow > 0.5);
    advance(game, 2);
    assert.equal(snuffer.glow, 0);
    assert.equal(snuffer.state, 'patrol');
  }
});

test('a tram hides her from the Snuffer, unless she stands on it', () => {
  const { game, snuffer, heroine } = market({ heroineX: YARD + 1950, snufferX: YARD + 4250, lightOn: true });
  Object.assign(snuffer, { from: YARD, to: YARD + 9000, dir: -1 });
  assert.ok(!snuffer.canSee(game));
  heroine.x = YARD + 3300;
  heroine.y = -920;
  assert.ok(snuffer.canSee(game));
  game.lightOn = false;
  assert.ok(!snuffer.canSee(game));
});

test('on top of a tram he cannot catch her, and forgets her when the light goes off', () => {
  const game = new Town();
  game.start({ time: 0, faints: 0, flags: {}, checkpoint: { stage: Stage.YARD, x: YARD + 3300, y: -920 } });
  const [snuffer] = game.snuffers;
  snuffer.x = YARD + 4600;
  snuffer.dir = -1;
  advance(game, 12);
  assert.equal(snuffer.state, 'hunt');
  assert.ok(Math.abs(snuffer.x - game.heroine.x) < 250);
  assert.equal(game.faints, 0);
  game.lightOn = false;
  advance(game, 9);
  assert.equal(snuffer.state, 'patrol');
  // He passes right below, back and forth.
  advance(game, 45);
  assert.equal(game.faints, 0);
  assert.ok(!game.heroine.isFainted);
  assert.equal(snuffer.isAggressive, false);
});

test('anywhere behind a hiding spot is safe, up to the end of the drawing', () => {
  const LAMP_HEAP = level.hidingSpots.find((s) => Math.abs(s.x - YARD - 4750) < 5);
  for (const side of [-1, 1]) {
    const game = new Town();
    const x = LAMP_HEAP.x + side * 700;
    game.start({ time: 0, faints: 0, flags: {}, checkpoint: { stage: Stage.YARD, x, y: 0 } });
    game.lightOn = false;
    const [snuffer] = game.snuffers;
    Object.assign(snuffer, { x: LAMP_HEAP.x + side * 1100, dir: -side });
    advance(game, 7, { down: true });
    assert.ok(game.heroine.hidingSpot);
    assert.ok(Math.abs(game.heroine.x - LAMP_HEAP.x) <= LAMP_HEAP.cover + 1);
    assert.equal(game.faints, 0);
    assert.ok(!game.heroine.isFainted);
  }
});

test('patrols turn back far enough from every hiding spot for one breath', () => {
  for (const stage of [Stage.YARD, Stage.LINE_3]) {
    const game = new Town();
    game.start({ time: 0, faints: 0, flags: {}, checkpoint: { stage, x: YARD, y: 0 } });
    for (const { from, to } of game.snuffers) {
      for (const spot of level.hidingSpots.filter((s) => s.x > from - 1500 && s.x < to + 1500)) {
        for (const end of [from + 60, to - 60])
          assert.ok(Math.abs(spot.x - end) > 900, `${spot.x - YARD} is too close to ${end - YARD}`);
      }
    }
  }
});

test('the line 3 gate opens only with its three lamps lit at once', () => {
  const game = new Town();
  game.start({ time: 0, faints: 0, flags: {}, checkpoint: { stage: Stage.LINE_3, x: LINE_3 + 50, y: 0 } });
  const [first, second, third] = line3Lamps;
  game.lightLamp(first);
  game.lightLamp(second);
  first.lit = false;
  game.lightLamp(third);
  assert.ok(!game.flags.gate3Open);
  game.lightLamp(first);
  assert.ok(game.flags.gate3Open);
});

test('chalk marks show up in the phone light, and glow for a moment after it goes off', () => {
  const index = level.marks.findIndex((mark) => level.isDark(mark.x, 0));
  const { game, snuffer } = market({ heroineX: level.marks[index].x - 600, snufferX: 24000, lightOn: false });
  snuffer.from = 23500;
  advance(game, 1);
  assert.equal(game.markGlow[index], 0);
  game.lightOn = true;
  advance(game, 1);
  assert.equal(game.markGlow[index], 1);
  assert.ok(game.marksFound > 0);
  game.lightOn = false;
  advance(game, 1);
  assert.ok(game.markGlow[index] > 0);
  advance(game, 3);
  assert.equal(game.markGlow[index], 0);
});

test('a watcher disappears when the light touches it', () => {
  const game = new Town();
  const [first] = level.watchers;
  game.heroine.reset(first.x - 1400, 0);
  game.lightOn = false;
  advance(game, 0.5);
  assert.equal(game.watchers[0].opacity, 1);
  game.lightOn = true;
  advance(game, 0.5);
  assert.equal(game.watchers[0].opacity, 0);
});

test('every chalk mark can be lit from the street', () => {
  for (const mark of level.marks) {
    const game = new Town();
    const spots = [-1500, -900, -600, 600, 900, 1500].filter((offset) => {
      game.heroine.reset(mark.x + offset, 0);
      game.heroine.drawFacing = -Math.sign(offset);
      return game.isInBeam(mark.x, mark.height);
    });
    assert.ok(spots.length > 0, `${mark.art} at ${mark.x}`);
  }
});

test('a checkpoint restores what she had already done', () => {
  const first = new Town();
  first.takeFuse();
  const second = new Town();
  second.start(JSON.parse(JSON.stringify(first.save())));
  assert.equal(second.flags.hasFuse, true);
  assert.equal(second.heroine.y, -ROOF);
  assert.equal(second.objective, 'placeFuse');
});

test('his bell only swings while he walks', () => {
  const game = new Town();
  game.start();
  const snuffer = new Snuffer({ id: 0, x: 5000, from: 4000, to: 9000, dir: 1 });
  game.level = Object.assign(Object.create(Object.getPrototypeOf(game.level)), game.level, { lamps: [] });
  const swingsIn = (seconds) => {
    const before = snuffer.bellSwings;
    advanceOnly(snuffer, game, seconds);
    return snuffer.bellSwings - before;
  };
  assert.ok(swingsIn(3) >= 2);
  // He stops to look around.
  snuffer.setState('search');
  snuffer.vx = 0;
  assert.equal(swingsIn(3), 0);
});

function advanceOnly(snuffer, game, seconds) {
  for (let t = 0; t < seconds; t += 1 / 120) snuffer.step(1 / 120, game);
}
