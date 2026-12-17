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
