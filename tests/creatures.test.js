import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Cemetery } from '../src/game/cemetery/cemetery.js';
import { Mourner } from '../src/game/cemetery/mourner.js';
import { Town } from '../src/game/town/town.js';

const frames = (name) =>
  Object.keys(JSON.parse(readFileSync(new URL(`../src/render/${name}-frames.json`, import.meta.url))));

test('a mourner lifts her face, walks, then runs, and every pose has a drawing', () => {
  const mourner = new Mourner({ x: 0, from: 0, to: 9000 });
  const seen = [];
  for (let distance = 3000; distance > 200; distance -= 30) {
    mourner.walked += 30;
    const frame = mourner.pickFrame(distance);
    if (seen.at(-1) !== frame) seen.push(frame);
  }
  assert.equal(seen[0], 'peek');
  assert.equal(seen[1], 'walk-0');
  assert.match(seen.at(-1), /^run-/);
  for (const frame of seen) assert.ok(frames('mourner').includes(frame), frame);
});

test('a crow flies away from her, once', () => {
  for (const game of [new Town(), new Cemetery()]) {
    const { crows } = game.level;
    const i = crows.findIndex(({ height, x }) => height < 700 && x > 0);
    game.heroine.reset(crows[i].x - 300, 0);
    const calls = [];
    for (let t = 0; t < 1; t += 0.008) {
      game.step(0.008, { dir: 0 });
      calls.push(...game.events.filter(({ name, data }) => name === 'crow' && data.x === crows[i].x));
      game.events.length = 0;
    }
    assert.equal(calls.length, 1);
    assert.equal(game.crows[i].dir, 1);
  }
});
