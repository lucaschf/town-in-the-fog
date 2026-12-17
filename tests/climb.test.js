import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Cemetery } from '../src/game/cemetery/cemetery.js';

const DT = 1 / 120;

/** Seconds from the key press until she stands on the first sarcophagus. */
function climb({ from, run, jumpAt, hold }) {
  const game = new Cemetery();
  game.start();
  game.mourners = [];
  const { heroine, level } = game;
  const tomb = level.solids.find((s) => !s.isRoof && !s.isLow && s.bottom === 0 && s.top > 300);
  heroine.reset(tomb.x0 - from, 0);
  let pressed = null;
  for (let t = 0; t < 4; t += DT) {
    if (pressed === null && tomb.x0 - heroine.x <= jumpAt) pressed = t;
    game.step(DT, { dir: 1, run, jump: pressed !== null && t - pressed < hold });
    if (heroine.grounded && !heroine.action && heroine.y === -tomb.top) return t - pressed;
  }
  return Infinity;
}

test('she climbs a tomb on the way up, wherever she jumps from and however short the key press', () => {
  for (const [from, run, distances] of [
    [60, false, [100]],
    [600, false, [112, 135, 160]],
    [1500, true, [148, 180, 300, 420]],
  ])
    for (const jumpAt of distances)
      for (const hold of [0.06, 0.2, 0.5]) {
        const time = climb({ from, run, jumpAt, hold });
        assert.ok(time < 0.65, `from ${jumpAt} units, key held ${hold} s, run ${run}: ${time.toFixed(2)} s`);
      }
});
