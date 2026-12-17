import { CLOCK_PERIOD, Mansion, STRIKE_TIME } from '../src/game/mansion/mansion.js';
import {
  CHASE,
  CORRIDOR,
  DINING,
  DOOR_1,
  DOOR_2,
  DOOR_3,
  KEY_X,
  LEVEL_END,
  LIBRARY,
  MAID_X,
  MUSIC,
  RULES_X,
  SHELF,
} from '../src/game/mansion/map.js';

const { abs, sign } = Math;
const DT = 1 / 120;

/**
 * Plays level 3 from start to end using only player input, with no screen.
 * Throws when it gets stuck or faints too often.
 */
export function playMansion() {
  const game = new Mansion();
  const { heroine, level } = game;
  const log = [];
  let time = 0;

  const press = (input = {}) => {
    game.step(DT, { dir: 0, ...input });
    time += DT;
    for (const { name, data } of game.events) log.push({ time, name, data, x: heroine.x });
    game.events.length = 0;
  };
  const until = (done, input, limit = 60) => {
    const start = time;
    while (!done()) {
      press(typeof input === 'function' ? input() : input);
      if (time - start > limit || game.faints > 3) {
        const keepers = game.housekeepers.map((h) => `${Math.round(h.x)} ${h.state}`).join(', ');
        throw new Error(
          `Stuck for ${limit}s waiting for ${done}. Heroine at ${Math.round(heroine.x)}, ${Math.round(heroine.y)} ` +
            `(${heroine.mode} ${heroine.action}), fainted ${game.faints} times. Housekeepers: ${keepers}`,
        );
      }
    }
  };
  const wait = (seconds) => {
    const end = time + seconds;
    until(() => time >= end, {}, seconds + 1);
  };
  const walkTo = (x, limit = 40) =>
    until(
      () => abs(heroine.x - x) < 30,
      () => ({ dir: sign(x - heroine.x) }),
      limit,
    );
  const use = (reading = false) => {
    press({ use: true });
    press();
    if (!reading) return;
    wait(2);
    press({ use: true });
    press();
  };
  const obstacleAhead = () =>
    level.solids.some((s) => s.isLow && s.x0 - heroine.x > 200 && s.x0 - heroine.x < 440) ||
    level.pits.some(([start]) => start - heroine.x > 0 && start - heroine.x < 160);
  /** Runs right, jumping over what is low and climbing what is not. */
  const runTo = (x, limit = 40) => {
    let blocked = 0;
    let hold = 0;
    until(
      () => heroine.x > x && heroine.grounded,
      () => {
        hold -= DT;
        blocked = heroine.grounded && !heroine.action && abs(heroine.vx) < 5 ? blocked + 1 : 0;
        if (hold <= 0 && heroine.grounded && (obstacleAhead() || blocked > 6)) hold = 0.5;
        return { dir: 1, run: true, jump: hold > 0 };
      },
      limit,
    );
  };
  const hideAt = (x) => {
    walkTo(x);
    until(() => heroine.hidingSpot, { down: true }, 3);
  };
  /** Waits for the clocks to begin striking. */
  const strike = () =>
    until(
      () => game.clockTime < 0.1,
      () => ({ down: Boolean(heroine.hidingSpot) }),
      CLOCK_PERIOD + 1,
    );
  const nearest = () =>
    game.housekeepers.reduce((a, b) => (abs(a.x - heroine.x) < abs(b.x - heroine.x) ? a : b));
  /** Stays in the wardrobe until she has gone by and walks away to the left. */
  const letHerPass = () =>
    until(
      () => nearest().x < heroine.x - 350 && nearest().dir < 0 && nearest().state === 'patrol',
      { down: true },
      60,
    );
  /** Waits in the wardrobe for a strike with her out of the way. */
  const strikeBehindHer = () =>
    until(() => game.clockTime < 0.6 && nearest().x < heroine.x - 300, { down: true }, 90);
  const playRecord = (x) => {
    walkTo(x);
    until(() => game.isMasked(x), { use: true }, 4);
    press();
  };
  const forceDoor = (door, isOpen) => {
    until(isOpen, { use: true }, 20);
    wait(0.2);
    runTo(door + 320);
  };

  // 1. The hall
  wait(2.5);
  walkTo(RULES_X);
  use(true);
  runTo(MAID_X - 200);
  walkTo(MAID_X);
  use(true);

  // 2. The corridor
  hideAt(CORRIDOR + 1200);
  letHerPass();
  walkTo(CORRIDOR + 3900);
  hideAt(CORRIDOR + 3900);
  letHerPass();
  playRecord(CORRIDOR + 5000);
  runTo(DOOR_1 - 800);
  forceDoor(DOOR_1, () => game.flags.door1);

  // 3. The dining room
  walkTo(DINING + 700);
  hideAt(DINING + 1650);
  strikeBehindHer();
  runTo(DINING + 7000);
  hideAt(DINING + 7200);
  strikeBehindHer();
  runTo(LIBRARY - 50);

  // 4. The library, over the bookcases
  walkTo(LIBRARY + 700);
  strike();
  until(
    () => heroine.y < -100,
    () => ({ dir: sign(LIBRARY + 1030 - heroine.x), up: abs(heroine.x - LIBRARY - 1030) < 60 }),
    10,
  );
  until(() => heroine.grounded && heroine.y === -SHELF, { up: true }, 10);
  const roofs = level.solids.filter((s) => s.isRoof && s.top === SHELF);
  for (let i = 1; i < roofs.length; i++) {
    const gap = roofs[i].x0 - roofs[i - 1].x1;
    if (gap < 60) {
      walkTo(roofs[i].x0 + 100);
      continue;
    }
    walkTo(roofs[i - 1].x0 + 150);
    let t = -1;
    until(
      () => heroine.grounded && heroine.x > roofs[i].x0 - 20 && heroine.y === -SHELF,
      () => {
        if (heroine.x > roofs[i - 1].x1 - 90 && t < 0) t = 0;
        if (t >= 0) t += DT;
        return { dir: 1, run: true, jump: t >= 0 && t < 0.5, up: Boolean(heroine.action) };
      },
      6,
    );
  }
  walkTo(KEY_X);
  use();
  const down = level.ladders.at(-1).x;
  walkTo(down);
  // She looks before she climbs down.
  until(() => game.clockTime < 0.1 && nearest().x < down - 800, {}, 120);
  until(() => heroine.grounded && heroine.y === 0, { down: true }, 12);
  hideAt(LIBRARY + 7300);
  strikeBehindHer();
  runTo(DOOR_2 - 800);
  forceDoor(DOOR_2, () => game.flags.door2);

  // 5. The music room
  walkTo(MUSIC + 800);
  playRecord(MUSIC + 1500);
  hideAt(MUSIC + 2250);
  until(() => game.housekeepers.every(({ x }) => x < heroine.x - 200), { down: true }, 20);
  runTo(DOOR_3 - 800);
  // If they come before the door gives way, she hides until they leave and goes on from where she stopped.
  while (!game.flags.door3) {
    until(
      () => game.flags.door3 || nearest().isAggressive,
      () => (abs(heroine.x - DOOR_3 + 760) > 200 ? { dir: sign(DOOR_3 - 760 - heroine.x) } : { use: true }),
      20,
    );
    if (game.flags.door3) break;
    hideAt(MUSIC + 7350);
    strikeBehindHer();
  }
  runTo(DOOR_3 + 320);

  // 6. Midnight
  runTo(CHASE + 400);
  runTo(LEVEL_END - 70);
  until(() => game.endingTime > 6, {}, 20);
  return { game, time, log, STRIKE_TIME };
}
