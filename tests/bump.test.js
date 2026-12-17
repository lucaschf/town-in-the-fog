import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Town } from '../src/game/town/town.js';

const DT = 1 / 120;
const frames = JSON.parse(readFileSync(new URL('../src/render/heroine-frames.json', import.meta.url)));

/** She stands in front of the truck, which is the first thing in her way. */
function atTheTruck(distance = 1500) {
  const game = new Town();
  game.start();
  game.runScript = () => {};
  game.stepCreatures = () => {};
  const hood = game.level.solids.find((s) => !s.isRoof && s.bottom === 0 && s.top > 500);
  game.heroine.reset(hood.x0 - distance, 0);
  return { game, heroine: game.heroine, hood };
}

function play(game, seconds, input) {
  const seen = [];
  for (let t = 0; t < seconds; t += DT) {
    game.step(DT, { dir: 0, ...input });
    const { frame } = game.heroine;
    assert.ok(frames[frame], frame);
    if (seen.at(-1) !== frame) seen.push(frame);
  }
  return seen;
}

const run = { dir: 1, run: true };

test('running into the truck she stops herself with a hand, bounces back and then leans on it', () => {
  const { game } = atTheTruck();
  const seen = play(game, 2.2, run);
  const order = ['bump-0', 'bump-1', 'lean-0'].map((frame) => seen.indexOf(frame));
  assert.ok(
    order.every((at, i) => at > (order[i - 1] ?? 0)),
    seen.join(' '),
  );
  assert.equal(game.events.filter(({ name }) => name === 'bump').length, 1);
});

test('walking up to the truck she only leans on it, and looks back after a while', () => {
  const { game } = atTheTruck(400);
  const seen = play(game, 4.5, { dir: 1 });
  assert.ok(!seen.includes('bump-0'));
  assert.ok(seen.includes('lean-0') && seen.includes('lean-1'), seen.join(' '));
});

test('nothing in it holds the player back: she can jump, turn and hide in the middle of it', () => {
  const bumped = () => {
    const truck = atTheTruck();
    while (!truck.heroine.bump) truck.game.step(DT, run);
    return truck;
  };
  const jump = bumped();
  jump.game.step(DT, { ...run, jump: true });
  assert.ok(!jump.heroine.grounded);
  play(jump.game, 1.2, { ...run, jump: true });
  assert.ok(jump.heroine.y <= -jump.hood.top, 'the jump still takes her up');

  const turn = bumped();
  play(turn.game, 0.1, { dir: -1, run: true });
  assert.ok(turn.heroine.vx < -400);

  const crouch = bumped();
  play(crouch.game, 0.05, { down: true });
  assert.equal(crouch.heroine.mode, 'crouch');
});
