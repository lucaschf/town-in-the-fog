import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Cemetery } from '../src/game/cemetery/cemetery.js';
import { Laboratory } from '../src/game/laboratory/laboratory.js';
import { Mansion } from '../src/game/mansion/mansion.js';
import { Town } from '../src/game/town/town.js';
import { Village } from '../src/game/village/village.js';
import { playCemetery } from './play-cemetery.js';
import { playLaboratory } from './play-laboratory.js';
import { playMansion } from './play-mansion.js';
import { playTown } from './play-town.js';
import { playVillage } from './play-village.js';

const DT = 1 / 120;

/** Every checkpoint a level saves while its bot plays it. */
function checkpointsOf(Level, play) {
  const saves = new Map();
  const { setCheckpoint } = Level.prototype;
  Level.prototype.setCheckpoint = function (...args) {
    setCheckpoint.apply(this, args);
    const { stage, x } = this.checkpoint;
    saves.set(`${stage} ${x}`, structuredClone(this.save()));
  };
  try {
    play();
  } finally {
    Level.prototype.setCheckpoint = setCheckpoint;
  }
  return [...saves.values()];
}

for (const [Level, play] of [
  [Town, playTown],
  [Cemetery, playCemetery],
  [Mansion, playMansion],
  [Village, playVillage],
  [Laboratory, playLaboratory],
])
  test(`${Level.name}: she never comes back into the arms of a creature`, () => {
    const saves = checkpointsOf(Level, play);
    const last = Math.max(...saves.map((save) => save.checkpoint.stage));
    for (const save of saves) {
      const { stage, x } = save.checkpoint;
      const game = new Level();
      game.start(save);
      game.faints = 0;
      game.heroine.faint('caught');
      for (let t = 0; t < 10 && game.faints === 0; t += DT) game.step(DT, { dir: 0 });
      assert.equal(game.faints, 1);
      // Every creature waits for the first key, however long that takes.
      for (let t = 0; t < 20; t += DT) game.step(DT, { dir: 0 });
      assert.ok(!game.heroine.isFainted, `stage ${stage} at ${x}: caught before touching a key`);
      game.step(DT, { dir: 0, down: true });
      // The last stage of each level is a chase, so there is less time.
      for (let t = 0; t < (stage === last ? 0.5 : 3); t += DT) {
        game.step(DT, { dir: 0 });
        assert.ok(!game.heroine.isFainted, `stage ${stage} at ${x}: caught after ${t.toFixed(1)} s`);
      }
    }
  });
