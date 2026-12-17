import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Mansion, Stage } from '../src/game/mansion/mansion.js';
import {
  CORRIDOR,
  DOOR_1,
  FIRST_PATROL,
  LIBRARY_PATROL,
  MUSIC_PATROLS,
  SECOND_PATROL,
  level,
} from '../src/game/mansion/map.js';
import strings from '../src/strings/pt-BR.js';
import { playMansion } from './play-mansion.js';

const DT = 1 / 120;

function advance(game, seconds, input = {}) {
  for (let t = 0; t < seconds; t += DT) game.step(DT, { dir: 0, ...input });
}

/** She stands at `x` in the corridor, with the housekeeper standing at `offset` from her. */
function corridor(x, offset) {
  const game = new Mansion();
  game.start({ time: 0, faints: 0, flags: {}, checkpoint: { stage: Stage.CORRIDOR, x, y: 0 } });
  const [housekeeper] = game.housekeepers;
  Object.assign(housekeeper, { x: x + offset, dir: 1 });
  // Far from the next strike of the clocks.
  game.clockTime = 4;
  return { game, housekeeper, heroine: game.heroine };
}

const RUG = CORRIDOR + 700;
const WOOD = CORRIDOR + 1900;

test('level 3 can be finished from start to end', () => {
  const { game, time } = playMansion();
  assert.equal(game.faints, 0);
  assert.ok(time > 120);
});

test('every objective, prompt, note and message of level 3 has a text', () => {
  const { game, log } = playMansion();
  for (const { name, data } of log) if (name === 'message') assert.ok(strings.messages[data], data);
  for (let stage = 0; stage <= Stage.CHASE; stage++) {
    game.endingTime = 0;
    game.checkpoint = { stage, x: 0, y: 0 };
    assert.ok(strings.objectives[game.objective], game.objective);
  }
  for (const flags of [{}, { hasKey: true }]) {
    game.flags = flags;
    game.recordTime = level.gramophones.map(() => 0);
    game.addInteractions((x, y, radius, label) => assert.ok(strings.prompts[label], label));
  }
  for (const note of ['rules', 'maid']) assert.ok(strings.notes[note]);
  assert.ok(strings.endings.mansion);
});

test('the housekeeper does not see the light', () => {
  const { game, housekeeper } = corridor(RUG, 900);
  housekeeper.dir = -1;
  assert.ok(game.lightOn);
  advance(game, 0.5);
  assert.equal(housekeeper.state, 'patrol');
});

test('steps on the rug are silent, and steps on the wood are not', () => {
  const onRug = corridor(RUG, 500);
  advance(onRug.game, 0.8, { dir: 1 });
  assert.equal(onRug.housekeeper.state, 'patrol');
  const onWood = corridor(WOOD, 500);
  advance(onWood.game, 0.8, { dir: 1 });
  assert.notEqual(onWood.housekeeper.state, 'patrol');
});

test('a run brings her, and hiding makes her lose the trail', () => {
  const { game, housekeeper, heroine } = corridor(CORRIDOR + 2900, 1100);
  advance(game, 0.7, { dir: -1, run: true });
  assert.notEqual(housekeeper.state, 'patrol');
  heroine.x = CORRIDOR + 1200;
  heroine.vx = 0;
  advance(game, 6, { down: true });
  assert.ok(!heroine.isFainted);
  assert.equal(housekeeper.state, 'patrol');
});

test('nobody hears her while the clocks strike', () => {
  const { game, housekeeper } = corridor(WOOD, 1500);
  game.clockTime = 0.1;
  advance(game, 0.7, { dir: -1, run: true });
  assert.equal(housekeeper.state, 'patrol');
});

test('a record draws her in until it ends', () => {
  const { game, housekeeper } = corridor(DOOR_1 - 760, -4000);
  game.playRecord(0);
  advance(game, 6);
  assert.ok(Math.abs(housekeeper.x - level.gramophones[0].x) < 60);
  assert.equal(housekeeper.state, 'music');
  advance(game, 14);
  assert.equal(housekeeper.state, 'patrol');
});

test('a patrol never waits next to a wardrobe for longer than her breath', () => {
  for (const [from, to] of [FIRST_PATROL, SECOND_PATROL, LIBRARY_PATROL, ...MUSIC_PATROLS]) {
    for (const { x } of level.hidingSpots) {
      if (x < from || x > to) continue;
      assert.ok(x - from > 800 && to - x > 800, `wardrobe at ${x}, patrol ${from} to ${to}`);
    }
  }
});
