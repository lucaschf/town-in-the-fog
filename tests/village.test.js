import assert from 'node:assert/strict';
import { test } from 'node:test';
import strings from '../src/strings/pt-BR.js';
import {
  FOREST,
  FOREST_PATROLS,
  ROAD_PATROL,
  VILLAGE,
  VILLAGE_PATROL,
  level,
} from '../src/game/village/map.js';
import { GUST_PERIOD, GUST_TIME, Stage, Village } from '../src/game/village/village.js';
import { playVillage } from './play-village.js';

const DT = 1 / 120;

function advance(game, seconds, input = {}) {
  for (let t = 0; t < seconds; t += DT) game.step(DT, { dir: 0, ...input });
}

/** She stands at `x` on the road in still air, with the postman at `offset` from her, walking towards `dir`. */
function road(x, offset, dir = 1) {
  const game = new Village();
  game.start();
  const { heroine } = game;
  const [postman] = game.postmen;
  heroine.reset(x, 0);
  Object.assign(postman, { x: x + offset, dir });
  game.gustTime = 0;
  return { game, postman, heroine };
}

const SNOW = 9700;
const SHED = level.hidingSpots[0].x;

test('level 4 can be finished from start to end', () => {
  const { game, time } = playVillage();
  assert.equal(game.faints, 0);
  assert.ok(time > 150);
});

test('every objective, prompt, note and message of level 4 has a text', () => {
  const { game, log } = playVillage();
  for (const { name, data } of log) {
    if (name === 'message') assert.ok(strings.messages[data], data);
    if (name === 'hint') assert.ok(strings.hints[data], data);
  }
  for (let stage = 0; stage <= Stage.CHASE; stage++) {
    game.endingTime = 0;
    game.checkpoint = { stage, x: 0, y: 0 };
    assert.ok(strings.objectives[game.objective], game.objective);
  }
  for (const flags of [{}, { hasLetters: true }]) {
    game.flags = flags;
    game.fireTime = level.fires.map(() => 0);
    game.addInteractions((x, y, radius, label) => assert.ok(strings.prompts[label], label));
  }
  for (const note of ['mountain', 'route']) assert.ok(strings.notes[note]);
  assert.ok(strings.hints.letters);
  assert.ok(strings.endings.village);
});

test('snow keeps footprints, and wood, ice and roofs do not', () => {
  const { game, heroine } = road(SNOW, -3000);
  advance(game, 1, { dir: 1 });
  assert.ok(game.prints.length > 1);
  for (const x of [(level.decks[0][0] + level.decks[0][1]) / 2, level.ice[0][0] + 400]) {
    game.prints = [];
    heroine.reset(x, 0);
    advance(game, 0.6, { dir: 1 });
    assert.equal(game.prints.length, 0);
  }
});

test('he follows the trail to where she stands', () => {
  const { game, postman, heroine } = road(SNOW, -700);
  for (let i = 0; i <= 10; i++) game.prints.push({ x: SNOW - 650 + i * 65, dir: 1, born: i * 0.01, age: 0 });
  advance(game, 4);
  assert.ok(heroine.isFainted || game.faints > 0 || postman.isAggressive);
});

test('without a trail he walks by a shed where she hides', () => {
  const { game, heroine } = road(SHED, -900);
  advance(game, 5.5, { down: true });
  assert.ok(heroine.hidingSpot);
  assert.ok(!heroine.isFainted);
  assert.equal(game.faints, 0);
});

test('a trail that ends in the shed gives her away', () => {
  const { game, postman } = road(SHED, -900);
  advance(game, 0.3, { down: true });
  for (let i = 0; i <= 12; i++) game.prints.push({ x: SHED - 750 + i * 62, dir: 1, born: i * 0.01, age: 0 });
  let found = false;
  for (let t = 0; t < 6 && !found; t += DT) {
    game.step(DT, { dir: 0, down: true });
    found = postman.knowsHiding;
  }
  assert.ok(found);
});

test('a gust wipes the footprints', () => {
  const { game } = road(SNOW, -4000);
  advance(game, 1, { dir: 1 });
  assert.ok(game.prints.length > 0);
  game.gustTime = GUST_PERIOD - GUST_TIME;
  advance(game, 2.2);
  assert.equal(game.prints.length, 0);
});

test('a delivery calls him', () => {
  const game = new Village();
  const flags = { hasLetters: true };
  game.start({ time: 0, faints: 0, flags, checkpoint: { stage: Stage.LETTERS, x: VILLAGE, y: 0 } });
  const [postman] = game.postmen;
  game.deliver(0);
  assert.equal(postman.state, 'called');
  const before = Math.abs(postman.x - level.mailboxes[0].x);
  advance(game, 2);
  assert.ok(Math.abs(postman.x - level.mailboxes[0].x) < before - 500);
});

test('the cold kills, and a fire keeps it away', () => {
  const game = new Village();
  game.start();
  game.postmen = [];
  advance(game, 30);
  assert.equal(game.faints, 0);
  advance(game, 30);
  assert.ok(game.heroine.faintCause === 'froze' || game.faints > 0);

  game.start();
  game.postmen = [];
  game.heroine.reset(level.fires[0].x, 0);
  game.cold = 0.8;
  advance(game, 4, { use: true });
  assert.ok(game.cold < 0.1);
});

test('no patrol turns back next to a shed', () => {
  for (const [from, to] of [ROAD_PATROL, VILLAGE_PATROL, ...FOREST_PATROLS]) {
    for (const { x } of level.hidingSpots) {
      if (x < from || x > to) continue;
      assert.ok(x - from > 900 && to - x > 900, `shed at ${x}, patrol ${from} to ${to}`);
    }
  }
  assert.ok(FOREST_PATROLS.every(([from]) => from > FOREST));
});

test('the cold waits for the first key too', () => {
  const game = new Village();
  game.start();
  game.respawn();
  for (let t = 0; t < 120; t += DT) game.step(DT, { dir: 0 });
  assert.ok(!game.heroine.isFainted);
});

test('the wind comes early for someone who has waited and has the way clear', () => {
  const game = new Village();
  game.start();
  game.postmen = [];
  game.gustTime = 3;
  let time = 0;
  for (; game.gust < 0.5 && time < 20; time += DT) game.step(DT, { dir: 0 });
  assert.ok(time < 6, `it took ${time.toFixed(1)} s`);
});

test('nothing she does under the dark of a faint moves her', () => {
  const game = new Village();
  game.start();
  game.respawn();
  const { x } = game.heroine;
  while (game.darkness > 0) game.step(DT, { dir: 1, run: true });
  assert.ok(game.heroine.x - x < 1);
  for (let t = 0; t < 0.3; t += DT) game.step(DT, { dir: 1, run: true });
  assert.ok(game.heroine.x > x);
});
