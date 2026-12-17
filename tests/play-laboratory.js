import { FOOTING } from '../src/game/level.js';
import { CABLE_PERIOD, Laboratory, Stage } from '../src/game/laboratory/laboratory.js';
import {
  BADGE_X,
  BREAKER_X,
  CARDS_X,
  CHASE,
  CONTROL,
  CORRIDOR,
  DESK_X,
  DOOR_1,
  DOOR_2,
  DOOR_3,
  DOOR_4,
  LEVEL_END,
  LOG_X,
  MEMO_X,
  PUMPS,
  RACK,
  RULES_X,
  SILL,
  TANK_LEFT,
  TANK_RIGHT,
  TANK_VALVE_X,
  WARD,
} from '../src/game/laboratory/map.js';

const { abs, min, sign } = Math;
const DT = 1 / 120;

/**
 * Plays level 5 from start to end using only player input, with no screen.
 * Throws when it gets stuck or faints too often.
 * @param {{ending?:'dawn'|'coat'}} options
 */
export function playLaboratory({ ending = 'dawn' } = {}) {
  const game = new Laboratory();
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
        const others = game.attendants.map((a) => `${Math.round(a.x)} ${a.state}`).join(', ');
        throw new Error(
          `Stuck for ${limit}s waiting for ${done}. Heroine at ${Math.round(heroine.x)}, ${Math.round(heroine.y)} ` +
            `(${heroine.mode} ${heroine.action}), fainted ${game.faints} times. Attendant: ${others}`,
        );
      }
    }
  };
  const wait = (seconds) => {
    const end = time + seconds;
    until(() => time >= end, {}, seconds + 1);
  };
  const him = () => game.attendants[0];
  const isCalm = () => !him() || him().state === 'patrol';
  /** Walks to a place, climbing whatever is in the way. */
  const walkTo = (x, limit = 60) => {
    let blocked = 0;
    let hold = 0;
    until(
      () => abs(heroine.x - x) < 30 && heroine.grounded && !heroine.action,
      () => {
        hold -= DT;
        const isStill = heroine.grounded && !heroine.action && abs(heroine.vx) < 5;
        blocked = isStill ? blocked + 1 : 0;
        if (hold <= 0 && blocked > 6) hold = 0.4;
        return { dir: sign(x - heroine.x), jump: hold > 0 };
      },
      limit,
    );
  };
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
  /** Stays in the locker until he has gone by, and is well on his way. */
  const letHimPass = (side) =>
    until(() => isCalm() && (him().x - heroine.x) * side > 750 && him().dir === side, { down: true }, 120);
  const turnValve = (i) => until(() => game.flags[`valve${i}`], { use: true }, 12);
  /** Throws a flask, facing `side`. */
  const throwFlask = (side) => {
    until(() => heroine.facing === side, { dir: side }, 1);
    wait(0.2);
    use();
  };

  // 1. The reception
  wait(2.5);
  walkTo(RULES_X);
  use(true);
  walkTo(CARDS_X);
  use(true);
  walkTo(CORRIDOR - 560);

  // 2. The corridor
  walkTo(CORRIDOR - 130);
  until(() => isCalm() && him().x < CORRIDOR + 3200 && him().dir > 0, {}, 60);
  hideAt(CORRIDOR + 1000);
  letHimPass(1);
  until(() => him().x > CORRIDOR + 4300, { down: true }, 60);
  walkTo(CORRIDOR + 2450);
  // On the desk he goes by without noticing.
  until(() => isCalm() && him().x < heroine.x - 700, {}, 60);
  hideAt(CORRIDOR + 3900);
  letHimPass(1);
  letHimPass(-1);
  walkTo(CORRIDOR + 5300);
  until(() => isCalm() && him().x < CORRIDOR + 2600 && him().dir < 0, {}, 60);
  walkTo(CORRIDOR + 7600);
  turnValve(0);
  until(() => game.doors.door1 >= 1, {}, 10);
  walkTo(DOOR_1 + 320);

  // 3. The ward
  walkTo(MEMO_X);
  use(true);
  walkTo(WARD + 570);
  until(() => isCalm() && him().x > WARD + 5200 && him().dir > 0, {}, 60);
  hideAt(WARD + 1500);
  letHimPass(1);
  /** Waits for the moment after the current has passed. */
  const afterShock = (i) => {
    until(
      () => game.cablePhase(level.cables[i]) > 1,
      () => ({ down: Boolean(heroine.hidingSpot) }),
      CABLE_PERIOD + 1,
    );
    until(
      () => game.cablePhase(level.cables[i]) < 0,
      () => ({ down: Boolean(heroine.hidingSpot) }),
      CABLE_PERIOD,
    );
  };
  walkTo(WARD + 2300);
  afterShock(0);
  walkTo(WARD + 2900);
  /** From one bed to the next, without touching the water. */
  const hopTo = (x) => {
    const bedAt = (place) =>
      level.solids.find((s) => !s.isLow && s.top > 300 && place > s.x0 && place < s.x1);
    const from = bedAt(heroine.x);
    const to = bedAt(x);
    walkTo(from.x0 + 40);
    let hold = 0;
    until(
      () => heroine.grounded && !heroine.action && heroine.x > to.x0 && heroine.y === -to.top,
      () => {
        if (heroine.grounded && heroine.x > from.x1 - 60 && heroine.x < from.x1 + 40) hold = 0.5;
        hold -= DT;
        return { dir: 1, run: to.x0 - from.x1 > 450, jump: hold > 0 };
      },
      8,
    );
    until(() => abs(heroine.vx) < 5, {}, 1);
  };
  hopTo(WARD + 3850);
  hopTo(WARD + 4980);
  hopTo(BADGE_X);
  walkTo(BADGE_X);
  use();
  until(() => isCalm() && him().x < WARD + 4800, {}, 90);
  afterShock(1);
  runTo(WARD + 8950);
  walkTo(DOOR_2 - 760);
  until(() => game.flags.door2, { use: true }, 4);
  until(() => game.doors.door2 >= 1, {}, 4);
  walkTo(DOOR_2 + 320);

  // 4. The pumps
  walkTo(LOG_X);
  use(true);
  walkTo(PUMPS + 570);
  until(() => isCalm() && him().x > PUMPS + 5000 && him().dir > 0, {}, 60);
  walkTo(PUMPS + 2500);
  // He comes for the first wheel. She gets out of the water and lights it up under him.
  until(() => game.flags.valve1 || him().isAggressive, { use: true }, 12);
  const shockHim = (box) => {
    const { x, from, to } = level.switches[box];
    walkTo(x);
    until(() => him().x > from + 100 && him().x < to - 400 && game.switchTime[box] > 9, {}, 90);
    until(() => him().isStunned, { use: true }, 4);
    wait(0.6);
  };
  for (const [valve, x, box] of [
    [1, PUMPS + 2500, 0],
    [2, PUMPS + 5500, 0],
    [3, PUMPS + 8700, 1],
  ])
    while (!game.flags[`valve${valve}`]) {
      shockHim(box);
      walkTo(x);
      until(() => game.flags[`valve${valve}`] || him()?.isAggressive, { use: true }, 12);
    }
  until(() => game.doors.door3 >= 1, {}, 10);
  walkTo(DOOR_3 + 320);

  // 5. The tank
  const climb = (ladder, isUp) => {
    walkTo(ladder.x);
    until(
      () => heroine.grounded && heroine.y === (isUp ? -RACK : 0) && !heroine.action,
      isUp ? { up: true } : { down: true },
      14,
    );
  };
  climb(level.ladders[0], true);
  walkTo(TANK_VALVE_X);
  turnValve(4);
  until(() => level.depthAt(TANK_LEFT + 500) > 930, {}, 20);
  walkTo(TANK_LEFT - 100);
  const hop = (isThere) => {
    let hold = 0;
    let takeoff = heroine.x;
    until(
      () => heroine.grounded && !heroine.action && isThere(),
      () => {
        const standing = level.solids.find(
          (s) =>
            abs(s.top + heroine.y) < 14 &&
            heroine.x > s.x0 - FOOTING &&
            heroine.x < s.x1 + FOOTING &&
            s.isRoof,
        );
        const edge = level.solids
          .filter((s) => s.isRoof && abs(s.top + heroine.y) < 14)
          .reduce((x, s) => (s.x0 <= x + 30 && s.x1 > x ? s.x1 : x), standing?.x1 ?? Infinity);
        if (heroine.grounded && heroine.x > edge - 70 && hold <= 0) hold = 0.5;
        hold -= DT;
        let dir = 1;
        if (heroine.grounded) takeoff = heroine.x;
        else {
          // In the air she steers towards the next thing that floats, or to the racks behind them.
          const next = level.solids
            .filter((s) => s.isRoof && s.top > 600 && s.x0 > takeoff + 40)
            .sort((a, b) => a.x0 - b.x0)[0];
          const landing =
            next && heroine.x + heroine.vx ** 2 / 8400 > min((next.x0 + next.x1) / 2, next.x0 + 330);
          if (landing) dir = heroine.vx > 100 ? -1 : 0;
        }
        return { dir, run: true, jump: hold > 0, up: Boolean(heroine.action) };
      },
      12,
    );
  };
  hop(() => heroine.x > TANK_RIGHT + 100);
  climb(level.ladders[1], false);
  walkTo(CONTROL + 300);

  // 6. The control room
  walkTo(DESK_X);
  wait(1);
  if (ending === 'coat') {
    until(() => game.isEnding, { use: true }, 4);
    until(() => game.endingTime > 6, {}, 20);
    return { game, time, log };
  }
  walkTo(BREAKER_X);
  until(() => game.flags.powerCut, { use: true }, 4);
  until(() => game.doors.door4 >= 1, {}, 4);

  // 7. The mountain comes down
  runTo(DOOR_4 + 320);
  runTo(CHASE + 400);
  runTo(LEVEL_END - 890);
  until(() => game.endingTime > 6, {}, 20);
  return { game, time, log, Stage, SILL, throwFlask };
}
