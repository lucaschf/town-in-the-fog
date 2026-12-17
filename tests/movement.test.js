import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Town } from '../src/game/town/town.js';

const DT = 1 / 120;
const frames = JSON.parse(readFileSync(new URL('../src/render/heroine-frames.json', import.meta.url)));

/** An empty street. */
function street() {
  const game = new Town();
  game.level = Object.assign(Object.create(Object.getPrototypeOf(game.level)), game.level, {
    solids: [],
    ladders: [],
    pits: [],
    hidingSpots: [],
  });
  game.start();
  game.runScript = () => {};
  game.stepCreatures = () => {};
  game.closedGates = () => [];
  game.heroine.reset(5000, 0);
  return game;
}

/** Plays [seconds, input] one after the other, and returns the drawings in order, without repeats. */
function film(game, ...parts) {
  const seen = [];
  for (const [seconds, input] of parts)
    for (let t = 0; t < seconds; t += DT) {
      game.step(DT, { dir: 0, ...input });
      const { frame } = game.heroine;
      assert.ok(frames[frame], frame);
      if (seen.at(-1) !== frame) seen.push(frame);
    }
  return seen;
}

const JUMP = ['jump-rise', 'jump-crest', 'jump-apex', 'jump-fall', 'jump-reach'];
const LEAP = ['leap-0', 'leap-1', 'leap-2', 'leap-3'];

test('a jump goes through all its drawings, in order', () => {
  const seen = film(street(), [0.4, { jump: true }], [1, {}]);
  assert.deepEqual(
    seen.filter((f) => f.startsWith('jump-') && f !== 'jump-windup'),
    JUMP,
  );
});

test('a running jump is a leap, and she runs on from the foot that lands', () => {
  const game = street();
  film(game, [1, { dir: 1, run: true }]);
  const seen = film(game, [0.4, { dir: 1, run: true, jump: true }], [0.7, { dir: 1, run: true }]);
  assert.deepEqual(
    seen.filter((f) => f.startsWith('leap-')),
    LEAP,
  );
  assert.equal(seen[seen.indexOf('leap-3') + 1], 'run-8');
  assert.equal(game.heroine.vx, 1800);
});

test('she stops without walking in between, and stands up in steps', () => {
  const game = street();
  film(game, [1, { dir: 1, run: true }]);
  const stop = film(game, [1, {}]);
  assert.ok(!stop.slice(1).some((f) => f.startsWith('walk-')), stop.join());
  assert.deepEqual(stop.slice(-4), ['brake-1', 'brake-2', 'settle-1', 'idle-0']);
  const rise = film(game, [0.3, { down: true }], [0.5, {}]);
  assert.deepEqual(rise.slice(-3), ['crouch-0', 'rise-0', 'idle-0']);
});

test('coming to rest never delays the next step', () => {
  const game = street();
  film(game, [1, { dir: 1 }], [0.1, {}]);
  assert.ok(game.heroine.frame.startsWith('settle-'));
  film(game, [DT, { dir: 1 }], [DT, { dir: 1 }]);
  assert.ok(game.heroine.frame.startsWith('walk-'));
  assert.ok(game.heroine.vx > 0);
});

/** Plays `[seconds, input]` parts at a given frame rate, split in steps as `main.js` does. */
function play(game, rate, ...parts) {
  const steps = Math.ceil(1 / rate / 0.0084);
  for (const [seconds, input] of parts)
    for (let i = 0; i < Math.round(seconds * rate); i++)
      for (let n = 0; n < steps; n++) game.step(1 / rate / steps, { dir: 0, ...input });
  return game.heroine;
}

test('the jump leaves the ground in the same step as the key', () => {
  const game = street();
  play(game, 120, [0.5, {}]);
  game.step(1 / 120, { dir: 0, jump: true });
  assert.ok(!game.heroine.grounded);
});

test('she turns back from a full run at once', () => {
  const game = street();
  const { x } = play(game, 120, [1.5, { dir: 1, run: true }]);
  let farthest = x;
  let time = 0;
  for (; game.heroine.vx > -1750 && time < 2; time += 1 / 120)
    farthest = Math.max(farthest, play(game, 120, [1 / 120, { dir: -1, run: true }]).x);
  assert.ok(time < 0.42, `it took ${time.toFixed(2)} s`);
  assert.ok(farthest - x < 140, `she slid ${Math.round(farthest - x)}`);
});

test('she covers the same distance whatever the screen refresh rate', () => {
  const distance = (rate) => {
    const game = street();
    const start = game.heroine.x;
    return (
      play(game, rate, [1, { dir: 1, run: true }], [0.5, { dir: 1, run: true, jump: true }], [1, {}]).x -
      start
    );
  };
  const expected = distance(120);
  for (const rate of [30, 60, 90, 144])
    assert.ok(Math.abs(distance(rate) / expected - 1) < 0.02, `at ${rate} Hz`);
});

test('a cough does not hold her back', () => {
  const game = street();
  play(game, 120, [0.5, {}]);
  game.heroine.gaspTimer = 1.1;
  assert.ok(play(game, 120, [0.2, { dir: 1, run: true }]).vx > 1000);
});

test('leaping off a ladder is one jump, not two', () => {
  const game = new Town();
  game.runScript = () => {};
  game.stepCreatures = () => {};
  const ladder = game.level.ladders[0];
  game.heroine.reset(ladder.x, 0);
  play(game, 120, [0.8, { up: true }]);
  assert.equal(game.heroine.action, 'ladder');
  play(game, 120, [0.02, { dir: -1, jump: true }]);
  game.events.length = 0;
  play(game, 120, [0.05, { dir: -1 }], [0.1, { dir: -1, jump: true }]);
  assert.ok(!game.events.some(({ name }) => name === 'jump'));
});
