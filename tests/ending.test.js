import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Cemetery } from '../src/game/cemetery/cemetery.js';
import { Laboratory } from '../src/game/laboratory/laboratory.js';
import { Mansion } from '../src/game/mansion/mansion.js';
import { Town } from '../src/game/town/town.js';
import { Village } from '../src/game/village/village.js';

const DT = 1 / 120;

/** The last steps of a level, with whoever comes after her close behind. */
function finish(Level) {
  const game = new Level();
  const flags = Level === Laboratory ? { powerCut: true, door4: true } : {};
  const last = { Town: 10, Cemetery: 8, Mansion: 6, Village: 5, Laboratory: 8 }[Level.name];
  const x = game.level.exit.x - 2200;
  game.start({ time: 0, faints: 0, flags, checkpoint: { stage: last, x, y: 0 } });
  game.step(DT, { dir: 1, run: true });
  const after = [game.chaser, ...game.mourners, ...(game.housekeepers ?? []), ...(game.postmen ?? [])];
  for (const [i, creature] of after.filter(Boolean).entries()) creature.x = x - 900 - i * 330;
  if (game.floodX) game.floodX = x - 1100;
  const names = [];
  let time = 0;
  const until = (isDone) => {
    for (; !isDone() && time < 20; time += DT) {
      game.step(DT, { dir: 1, run: true });
      names.push(...game.events.map(({ name }) => name));
      game.events.length = 0;
    }
  };
  until(() => game.isEnding);
  time = 0;
  until(() => game.isOver);
  return { game, names, time, after: after.filter(Boolean) };
}

for (const Level of [Town, Cemetery, Mansion, Village, Laboratory])
  test(`${Level.name}: the end is short, nobody catches her, and the way closes between them`, () => {
    const { game, names, time, after } = finish(Level);
    const { exit } = game.level;
    assert.ok(game.isOver);
    assert.equal(game.faints, 0);
    assert.ok(time < 6, `it took ${time.toFixed(1)} s`);
    assert.equal(names.filter((name) => name === 'ending').length, 1);
    if (!exit.isHeld) assert.equal(names.filter((name) => name === 'slam').length, 1);
    for (const { x } of after) assert.ok(x < exit.x - 300, `somebody stands at ${Math.round(x - exit.x)}`);
    if (exit.isArch) {
      assert.ok(game.heroine.x > exit.x + 600);
      assert.equal(game.heroine.facing, -1, 'she looks back at them');
    } else assert.equal(game.vanish, 1, 'she went in');
  });
