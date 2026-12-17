import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Cemetery } from '../src/game/cemetery/cemetery.js';
import { Laboratory } from '../src/game/laboratory/laboratory.js';
import { Mansion } from '../src/game/mansion/mansion.js';
import { Town } from '../src/game/town/town.js';
import { Village } from '../src/game/village/village.js';

const DT = 1 / 120;
const LEVELS = [Town, Cemetery, Mansion, Village, Laboratory];

/** Everything that stands on the street in her way, with nothing else close to it. */
function obstacles(game, from, to) {
  const { solids, pits } = game.level;
  return solids.filter(
    (s) =>
      s.bottom === 0 &&
      !s.isRoof &&
      s.top > from &&
      s.top <= to &&
      !solids.some((o) => o !== s && !o.isRoof && o.x1 > s.x0 - 500 && o.x0 < s.x1 + 500) &&
      !pits.some(([start, end]) => end > s.x0 - 600 && start < s.x1 + 600),
  );
}

/** Alone in the level, at some distance to the left of an obstacle. */
function before(Level, solid, distance = 300) {
  const game = new Level();
  game.start();
  game.heroine.reset(solid.x0 - distance, 0);
  game.stepCreatures = () => {};
  game.runScript = () => {};
  game.closedGates = () => [];
  game.heroine.faint = () => {};
  return game;
}

function play(game, seconds, input) {
  for (let t = 0; t < seconds; t += DT) game.step(DT, typeof input === 'function' ? input(t) : input);
}

/** Every thing on the street as it was drawn, with all its steps: [from, to, height]. */
function things({ level }) {
  const things = [];
  for (const { x0, x1, top, bottom, isRoof } of [...level.solids].sort((a, b) => a.x0 - b.x0)) {
    if (isRoof || bottom !== 0) continue;
    const last = things.at(-1);
    if (last && x0 < last[1] + 5) {
      last[1] = Math.max(last[1], x1);
      last[2] = Math.max(last[2], top);
    } else things.push([x0, x1, top]);
  }
  return things;
}

for (const Level of LEVELS)
  test(`${Level.name}: nothing low stops her, from either side, however many steps it has`, () => {
    const low = things(new Level()).filter(([, , top]) => top <= 235);
    for (const [from, to, top] of low)
      for (const run of [false, true])
        for (const dir of [1, -1]) {
          const game = before(Level, { x0: from });
          const { heroine } = game;
          heroine.reset(dir > 0 ? from - 420 : to + 420, 0);
          let stood = 0;
          for (let t = 0; t < 4 && (dir > 0 ? heroine.x < to : heroine.x > from); t += DT) {
            play(game, DT / 2, { dir, run });
            if (heroine.grounded && !heroine.action && Math.abs(heroine.vx) < 5) stood += DT;
          }
          const place = `${Math.round(from)} (${Math.round(top)} high), run: ${run}, dir: ${dir}`;
          assert.ok(dir > 0 ? heroine.x >= to : heroine.x <= from, `stopped at ${place}`);
          assert.ok(stood < 0.1, `stood still for ${stood.toFixed(2)} s at ${place}`);
        }
  });

for (const Level of LEVELS) {
  const low = obstacles(new Level(), 0, 235);
  const high = obstacles(new Level(), 235, 440);

  test(`${Level.name}: she walks and runs over what is low without a jump`, () => {
    for (const solid of low)
      for (const run of [false, true]) {
        const game = before(Level, solid);
        play(game, 4, { dir: 1, run });
        assert.ok(game.heroine.x > solid.x1, `stopped by ${solid.x0} (${solid.top} high), run: ${run}`);
      }
  });

  test(`${Level.name}: one press of jump puts her on what is as high as her chest`, () => {
    for (const solid of high)
      // Pressing towards it, or only looking at it.
      for (const dir of [1, 0]) {
        const game = before(Level, solid, 90);
        play(game, 0.4, { dir: 1 });
        play(game, 0.15, { dir: 0 });
        play(game, 0.9, (t) => ({ dir, jump: t < 0.1 }));
        assert.equal(game.heroine.y, -solid.top, `dir ${dir}, ${solid.x0} (${solid.top} high)`);
      }
  });
}

for (const Level of LEVELS)
  test(`${Level.name}: her feet never go into the floor when she climbs`, () => {
    for (const solid of obstacles(new Level(), 0, 600))
      for (const run of [false, true])
        for (const jumps of [false, true]) {
          const game = before(Level, solid, 420);
          let lowest = 0;
          play(game, 3, (t) => {
            // Further on there may be a hole, and falling into it is fine.
            if (game.heroine.x < solid.x1 + 200) lowest = Math.max(lowest, game.heroine.y);
            return { dir: 1, run, jump: jumps && t % 0.5 < 0.2 };
          });
          assert.ok(lowest <= 1, `${lowest} below the floor at ${solid.x0} (${solid.top} high)`);
        }
  });

test('the level has something to walk over in every place', () => {
  for (const Level of LEVELS) assert.ok(obstacles(new Level(), 0, 440).length > 0, Level.name);
});

test('pushing against something she can climb says so, and scenery says nothing', () => {
  const game = new Cemetery();
  const [tomb] = obstacles(game, 235, 440);
  const near = before(Cemetery, tomb, 200);
  play(near, 1, { dir: 1 });
  assert.ok(near.heroine.climbable);
  assert.ok(near.heroine.pushTime > 0.35);
  play(near, 0.5, { dir: -1 });
  assert.equal(near.heroine.climbable, null);
});

test('a running jump over something low keeps her speed', () => {
  const [solid] = obstacles(new Town(), 0, 235);
  const game = before(Town, solid, 1400);
  let slowest = Infinity;
  play(game, 1.6, () => {
    const { heroine } = game;
    const ahead = solid.x0 - heroine.x;
    if (ahead < 700 && ahead > -300) slowest = Math.min(slowest, heroine.vx);
    return { dir: 1, run: true, jump: ahead < 420 && ahead > 100 };
  });
  assert.ok(game.heroine.x > solid.x1);
  assert.ok(slowest > 1200, `slowed down to ${slowest}`);
});
