import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Cemetery, Stage } from '../src/game/cemetery/cemetery.js';
import { AVENUE, GATE_VIGIL, VIGIL, VIGIL_RACKS, WINCH_1, level } from '../src/game/cemetery/map.js';
import strings from '../src/strings/pt-BR.js';
import { playCemetery } from './play-cemetery.js';

const DT = 1 / 120;

function advance(game, seconds, input = {}) {
  for (let t = 0; t < seconds; t += DT) game.step(DT, { dir: 0, ...input });
}

/** She stands in the avenue, with one mourner at `offset` from her. */
function avenue(offset) {
  const game = new Cemetery();
  const x = AVENUE + 2400;
  game.start({
    time: 0,
    faints: 0,
    flags: { hasCrank: true, gate1Open: true },
    checkpoint: { stage: Stage.AVENUE, x, y: 0 },
  });
  game.mourners.length = 1;
  const [mourner] = game.mourners;
  Object.assign(mourner, { x: x + offset, from: x - 3000, to: x + 3000 });
  return { game, mourner, heroine: game.heroine };
}

test('level 2 can be finished from start to end', () => {
  const { game, time, log } = playCemetery();
  assert.ok(game.isEnding);
  assert.ok(time < 200, `took ${time.toFixed(0)} s`);
  const sent = new Set(log.filter((e) => e.name === 'message').map((e) => e.data));
  for (const key of ['quiet', 'turned', 'crank', 'both', 'coffins', 'listen', 'all', 'mansion']) {
    assert.ok(sent.has(key), `message "${key}" was never sent`);
    assert.ok(strings.messages[key], key);
  }
});

test('every objective and prompt of level 2 has a text', () => {
  const game = new Cemetery();
  for (const stage of Object.values(Stage)) {
    game.start({ time: 0, faints: 0, flags: {}, checkpoint: { stage, x: AVENUE, y: 0 } });
    assert.ok(strings.objectives[game.objective], game.objective);
  }
  for (const label of ['takeCrank', 'missingCrank', 'turnWinch', 'lightCandles'])
    assert.ok(strings.prompts[label]);
});

test('a mourner stands still in the light', () => {
  const { game, mourner } = avenue(1000);
  const { x } = mourner;
  advance(game, 4);
  assert.equal(mourner.x, x);
});

test('a mourner comes when the light is off, after a moment', () => {
  const { game, mourner } = avenue(1400);
  const { x } = mourner;
  advance(game, 0.5);
  game.lightOn = false;
  advance(game, 0.8);
  assert.equal(mourner.x, x);
  advance(game, 1);
  assert.ok(mourner.x < x - 200);
});

test('a mourner behind her back catches her', () => {
  const { game } = avenue(-900);
  advance(game, 4);
  assert.equal(game.faints + Number(game.heroine.isFainted), 1);
});

test('candles hold every mourner near them until they burn out', () => {
  const { game, mourner } = avenue(-900);
  const rack = level.candles.findIndex((c) => Math.abs(c.x - mourner.x) < 900);
  game.lightCandles(rack);
  const { x } = mourner;
  advance(game, 12);
  assert.equal(mourner.x, x);
  advance(game, 2.5);
  assert.notEqual(mourner.x, x);
});

test('turning the winch takes both hands, and letting go keeps the progress', () => {
  const game = new Cemetery();
  game.start({
    time: 0,
    faints: 0,
    flags: { hasCrank: true },
    checkpoint: { stage: Stage.HAS_CRANK, x: WINCH_1, y: 0 },
  });
  game.mourners = [];
  advance(game, 1, { use: true });
  assert.ok(game.handsBusy);
  assert.ok(!game.isInBeam(WINCH_1 + 500, 500));
  const progress = game.winch1;
  assert.ok(progress > 0.15);
  advance(game, 1);
  assert.equal(game.winch1, progress);
});

test('a coffin sinks under her and slips away', () => {
  const game = new Cemetery();
  const [coffin] = game.coffins;
  game.start({ time: 0, faints: 0, flags: {}, checkpoint: { stage: Stage.SWAMP, x: coffin.x, y: -30 } });
  game.mourners = [];
  advance(game, 1.5);
  assert.ok(game.heroine.grounded);
  assert.ok(game.heroine.y > 50);
  advance(game, 2);
  assert.ok(game.heroine.isFainted || game.faints > 0);
});

test('the gate of the vigil opens only while its three racks burn at once, and stays open', () => {
  const game = new Cemetery();
  game.start({ time: 0, faints: 0, flags: {}, checkpoint: { stage: Stage.VIGIL, x: VIGIL + 150, y: 0 } });
  game.mourners = [];
  const [first] = VIGIL_RACKS;
  const wait = (seconds) => {
    for (let t = 0; t < seconds; t += DT) game.step(DT, { dir: 0 });
  };
  game.lightCandles(first);
  game.lightCandles(first + 1);
  wait(14);
  game.lightCandles(first + 2);
  assert.ok(!game.flags.vigilOpen, 'the first two have burnt out');
  game.lightCandles(first);
  game.lightCandles(first + 1);
  assert.ok(game.flags.vigilOpen);
  wait(16);
  assert.equal(game.gates.find(({ x }) => x === GATE_VIGIL).open, 1);
});
