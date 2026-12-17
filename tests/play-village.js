import {
  CHASE,
  FAR_BANK,
  FIRST_LETTER_X,
  FOREST,
  GATE_1,
  GATE_2,
  LETTERS_X,
  LEVEL_END,
  NOTICE_X,
  RIVER,
  VILLAGE,
  WINCH_X,
} from '../src/game/village/map.js';
import { GUST_PERIOD, GUST_TIME, Village } from '../src/game/village/village.js';

const { abs, sign } = Math;
const DT = 1 / 120;

/**
 * Plays level 4 from start to end using only player input, with no screen.
 * Throws when it gets stuck or faints too often.
 */
export function playVillage() {
  const game = new Village();
  const { heroine, level } = game;
  const log = [];
  const waits = [];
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
        const postmen = game.postmen.map((p) => `${Math.round(p.x)} ${p.state}`).join(', ');
        throw new Error(
          `Stuck for ${limit}s waiting for ${done}. Heroine at ${Math.round(heroine.x)}, ${Math.round(heroine.y)} ` +
            `(${heroine.mode} ${heroine.action}), fainted ${game.faints} times. Postmen: ${postmen}`,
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
  /** Holds the key next to something until it is done. */
  const work = (x, done, limit = 12) =>
    until(done, () => (abs(heroine.x - x) > 120 ? { dir: sign(x - heroine.x) } : { use: true }), limit);
  const obstacleAhead = () =>
    level.solids.some((s) => s.isLow && s.x0 - heroine.x > 200 && s.x0 - heroine.x < 440) ||
    level.pits.some(([start]) => start - heroine.x > 0 && start - heroine.x < 160);
  /** Runs, jumping over what is low and climbing what is not. */
  const runTo = (x, limit = 40) => {
    let blocked = 0;
    let press = 0;
    const dir = sign(x - heroine.x);
    until(
      () => (heroine.x - x) * dir > 0 && heroine.grounded,
      () => {
        press -= DT;
        blocked = heroine.grounded && !heroine.action && abs(heroine.vx) < 5 ? blocked + 1 : 0;
        if (press <= 0 && heroine.grounded && ((dir > 0 && obstacleAhead()) || blocked > 6)) press = 0.5;
        return { dir, run: true, jump: press > 0 };
      },
      limit,
    );
  };
  const hideAt = (x) => {
    walkTo(x);
    until(() => heroine.hidingSpot, { down: true }, 3);
  };
  /** Moves right after the wind has wiped the trail. */
  const afterGust = () =>
    until(
      () => game.gustTime > GUST_PERIOD - GUST_TIME + 1 && game.gustTime < GUST_PERIOD - 1,
      () => ({ down: Boolean(heroine.hidingSpot) }),
      GUST_PERIOD + 2,
    );
  const nearest = () => game.postmen.reduce((a, b) => (abs(a.x - heroine.x) < abs(b.x - heroine.x) ? a : b));
  /** Waits for a gust with the postman out of the way. `side` is where he has to be. */
  const gustWithHim = (side, distance = 500) => {
    const start = time;
    const isReady = () => game.gust > 0.6 && (nearest().x - heroine.x) * side > distance;
    until(
      isReady,
      () => {
        // Standing in the open she keeps the fire burning.
        const isCold = !heroine.hidingSpot && game.cold > 0.4;
        return { down: Boolean(heroine.hidingSpot), use: isCold };
      },
      GUST_PERIOD * 10,
    );
    waits.push(Math.round(time - start));
  };
  const warmUp = (x) => {
    work(x, () => game.isNearFire(x), 30);
    wait(3);
  };
  const crossWater = (from, to) => {
    const floats = game.coffins.filter((c) => c.x > from && c.x < to);
    const jumpTo = (edge, target) => {
      until(
        () => heroine.x > edge() - 90,
        () => ({ dir: 1, run: edge() - heroine.x > 250 }),
        10,
      );
      until(() => target() - edge() < 900, {}, 10);
      let t = 0;
      until(
        () => heroine.grounded && t > 0.2 && heroine.x > target() - 30,
        () => {
          t += DT;
          const run = heroine.x < target() + 60;
          return { dir: heroine.x < target() + 120 ? 1 : 0, run, jump: t < 0.45 };
        },
        5,
      );
    };
    let edge = () => from;
    for (const float of floats) {
      jumpTo(edge, () => float.solid.x0);
      edge = () => float.solid.x1;
    }
    jumpTo(edge, () => to);
  };

  // 1. The road
  wait(2.5);
  walkTo(NOTICE_X);
  use(true);
  warmUp(2000);
  walkTo(FIRST_LETTER_X);
  use(true);
  afterGust();
  runTo(5800);
  hideAt(7900);
  gustWithHim(-1);
  runTo(VILLAGE - 500);
  warmUp(VILLAGE - 500);

  // 2. The letters
  walkTo(VILLAGE);
  afterGust();
  runTo(LETTERS_X - 150);
  walkTo(LETTERS_X);
  use();
  hideAt(VILLAGE + 2950);
  // The boards take no footprints, so he only has to be far enough away.
  until(() => abs(nearest().x - heroine.x) > 1500, { down: true }, 40);
  until(
    () => game.flags.letter0,
    () => (heroine.x > VILLAGE + 2490 ? { dir: -1 } : { use: true }),
    12,
  );
  work(level.mailboxes[0].x, () => game.flags.letter0);
  hideAt(VILLAGE + 2950);
  gustWithHim(-1);
  runTo(VILLAGE + 7200);
  hideAt(VILLAGE + 7450);
  gustWithHim(-1);
  work(level.mailboxes[1].x, () => game.flags.letter1);
  hideAt(VILLAGE + 7450);
  gustWithHim(-1);
  runTo(VILLAGE + 9100);
  warmUp(VILLAGE + 9150);
  work(level.mailboxes[2].x, () => game.flags.gate1Open, 30);
  runTo(GATE_1 + 420);

  // 3. The river
  runTo(RIVER - 210);
  crossWater(RIVER, FAR_BANK);
  warmUp(FAR_BANK + 450);

  // 4. The forest
  gustWithHim(1, 4200);
  runTo(FOREST + 2700);
  hideAt(FOREST + 2900);
  gustWithHim(-1);
  runTo(FOREST + 5700);
  warmUp(FOREST + 5900);
  // The ice and the boards after it take no footprints, so there is no need for a gust here.
  const second = () => game.postmen.at(-1);
  until(() => second().x - heroine.x > 3500 && second().dir > 0, { use: true }, 60);
  runTo(FOREST + 8700);
  hideAt(FOREST + 8900);
  gustWithHim(-1);
  runTo(WINCH_X - 120);
  until(() => abs(heroine.vx) < 5, {}, 2);
  while (!game.flags.gate2Open) {
    until(
      () => game.flags.gate2Open || (nearest().isAggressive && abs(nearest().x - heroine.x) < 1800),
      () => (abs(heroine.x - WINCH_X) > 180 ? { dir: sign(WINCH_X - heroine.x) } : { use: true }),
      20,
    );
    if (game.flags.gate2Open) break;
    runTo(WINCH_X + 900);
    afterGust();
  }
  runTo(GATE_2 + 420);

  // 5. The avalanche
  runTo(CHASE + 400);
  runTo(LEVEL_END - 720);
  until(() => game.endingTime > 6, { dir: 1 }, 20);
  return { game, time, log, waits };
}
