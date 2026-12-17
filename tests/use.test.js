import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Cemetery } from '../src/game/cemetery/cemetery.js';
import { Laboratory } from '../src/game/laboratory/laboratory.js';
import { Mansion } from '../src/game/mansion/mansion.js';
import { Town } from '../src/game/town/town.js';
import { Village } from '../src/game/village/village.js';

const DT = 1 / 120;

/** Everything she can use in a level, also what needs something else first. */
function interactions(Level, flags) {
  const game = new Level();
  Object.assign(game.flags, flags);
  const found = [];
  game.addInteractions((x, y) => found.push([x, y]));
  return found;
}

for (const Level of [Town, Cemetery, Mansion, Village, Laboratory])
  test(`${Level.name}: a tap of the use key just before landing never breaks anything`, () => {
    for (const flags of [
      {},
      { hasCrank: true, hasFuse: true, hasKey: true, hasLetters: true, hasBadge: true },
    ])
      for (const [x, y] of interactions(Level, flags)) {
        const game = new Level();
        Object.assign(game.flags, flags);
        game.stepCreatures = () => {};
        game.heroine.reset(x, y - 22);
        game.heroine.grounded = false;
        game.step(DT, { dir: 0, use: true });
        for (let t = 0; t < 0.5; t += DT) game.step(DT, { dir: 0 });
      }
  });

test('a tap just before landing next to a note still opens it', () => {
  const game = new Town();
  const [x] = interactions(Town)[0];
  game.stepCreatures = () => {};
  game.heroine.reset(x, -22);
  game.heroine.grounded = false;
  game.step(DT, { dir: 0, use: true });
  for (let t = 0; t < 0.3; t += DT) game.step(DT, { dir: 0 });
  assert.ok(game.openNote);
});
