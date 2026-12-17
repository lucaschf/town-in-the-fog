import { Cemetery } from '../src/game/cemetery/cemetery.js';
import {
  AVENUE,
  CHAPEL,
  CRANK_X,
  GATE_1,
  GATE_2,
  ISLAND,
  LEVEL_END,
  PROCESSION,
  SWAMP,
  WINCH_1,
  WINCH_2,
  VIGIL,
  VIGIL_NOTE_X,
  VIGIL_RACKS,
} from '../src/game/cemetery/map.js';

const { abs, sign } = Math;
const DT = 1 / 120;

/**
 * Plays level 2 from start to end using only player input, with no screen.
 * Throws when it gets stuck or faints too often.
 */
export function playCemetery() {
  const game = new Cemetery();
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
        const mourners = game.mourners.map((m) => `${Math.round(m.x)} ${m.frame}`).join(', ');
        throw new Error(
          `Stuck for ${limit}s waiting for ${done}. Heroine at ${Math.round(heroine.x)}, ${Math.round(heroine.y)} ` +
            `(${heroine.mode} ${heroine.action}), fainted ${game.faints} times. Mourners: ${mourners}`,
        );
      }
    }
  };
  const wait = (seconds) => {
    const end = time + seconds;
    until(() => time >= end, {}, seconds + 1);
  };
  const walkTo = (x) =>
    until(
      () => abs(heroine.x - x) < 30,
      () => ({ dir: sign(x - heroine.x) }),
      40,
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
  /** Turns the winch, and looks back whenever a mourner gets close. */
  const turnWinch = (x, isOpen) => {
    // The one that has been in the dark for longest, if she is about to move.
    const threat = () =>
      game.mourners
        .filter((m) => abs(m.x - x) < 2400 && m.wakeTimer < 0.3 && !game.isCandlelit(m.x))
        .sort((a, b) => a.wakeTimer - b.wakeTimer)[0];
    until(
      isOpen,
      () => {
        if (abs(heroine.x - x) > 150) return { dir: sign(x - heroine.x) };
        const mourner = threat();
        if (!mourner) return { use: true };
        const dir = sign(mourner.x - heroine.x);
        return heroine.drawFacing === dir ? {} : { dir };
      },
      90,
    );
  };
  /** Jumps from coffin to coffin. Waits for the next one to come near. */
  const crossWater = (from, to) => {
    const coffins = game.coffins.filter((c) => c.x > from && c.x < to);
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
    for (const coffin of coffins) {
      jumpTo(edge, () => coffin.solid.x0);
      edge = () => coffin.solid.x1;
    }
    jumpTo(edge, () => to);
  };

  // 1. The way in, and the crank
  wait(2.5);
  walkTo(1650);
  use(true);
  const wall = level.buildings.find((b) => b.art === 'niches').x;
  until(
    () => heroine.grounded && heroine.y < -900,
    () => ({
      dir: 1,
      run: heroine.x < wall - 400,
      jump: heroine.x > wall - 180,
      up: Boolean(heroine.action),
    }),
    20,
  );
  walkTo(CRANK_X);
  use();
  walkTo(wall + 150);
  wait(1.5);
  runTo(WINCH_1 - 120);
  until(() => abs(heroine.vx) < 5, {}, 2);
  turnWinch(WINCH_1, () => game.flags.gate1Open);
  wait(0.2);
  runTo(GATE_1 + 400);

  // 2. The avenue
  runTo(AVENUE + 4780);
  runTo(SWAMP - 500);

  // 3. The swamp
  runTo(SWAMP - 210);
  crossWater(SWAMP, ISLAND);
  runTo(ISLAND + 2180);
  crossWater(ISLAND + 2300, ISLAND + 7600);

  // 4. The vigil, from light to light
  runTo(VIGIL + 150);
  walkTo(VIGIL_NOTE_X);
  use(true);
  const light = (i) =>
    until(
      () => game.candleTime[i] > 12,
      () => {
        const offset = level.candles[i].x - heroine.x;
        return abs(offset) > 120 ? { dir: sign(offset) } : { use: true };
      },
      6,
    );
  const [first] = VIGIL_RACKS;
  runTo(level.candles[first].x - 150);
  light(first);
  until(
    () => heroine.grounded && heroine.y < -900,
    () => ({
      dir: 1,
      run: heroine.x < VIGIL + 3500,
      jump: heroine.x > VIGIL + 3720,
      up: Boolean(heroine.action),
    }),
    12,
  );
  light(first + 1);
  // She comes down inside the light, so that the phone can take care of the next one.
  until(() => heroine.grounded && heroine.y === 0, { dir: 1 }, 6);
  runTo(level.candles[first + 2].x - 200);
  light(first + 2);
  runTo(CHAPEL + 150);

  // 5. The chapel
  runTo(CHAPEL + 150);
  runTo(WINCH_2 - 120);
  until(() => abs(heroine.vx) < 5, {}, 2);
  turnWinch(WINCH_2, () => game.flags.gate2Open);
  wait(0.2);
  runTo(GATE_2 + 450);

  // 6. They all wake up
  runTo(PROCESSION + 400);
  runTo(LEVEL_END + 130);
  until(() => game.endingTime > 6, {}, 20);
  return { game, time, log };
}
