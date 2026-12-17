import { FOOTING } from '../src/game/level.js';
import { Town } from '../src/game/town/town.js';
import {
  CHASE,
  GATE_1,
  GATE_3,
  LEVEL_END,
  LINE_3,
  ROOF,
  SUNKEN_STREET,
  YARD,
  level,
} from '../src/game/town/map.js';

const { abs, sign } = Math;
const DT = 1 / 120;

/**
 * Plays level 1 from start to end using only player input, with no screen.
 * `reaction` is how long it hesitates at each step of the line 3 puzzle.
 * Throws when it gets stuck, which usually means a jump, ladder or gate stopped working.
 */
export function playTown({ reaction = 0.25 } = {}) {
  const game = new Town();
  const { heroine } = game;
  const log = [];
  let time = 0;
  let wantDark = false;

  const press = (input = {}) => {
    const next = { dir: 0, ...input };
    if (wantDark && game.lightOn && !game.lightHeld) next.light = true;
    game.step(DT, next);
    time += DT;
    for (const { name, data } of game.events) log.push({ time, name, data });
    game.events.length = 0;
  };
  const until = (done, input, limit = 60) => {
    const start = time;
    while (!done()) {
      press(typeof input === 'function' ? input() : input);
      if (time - start > limit) {
        const snuffers = game.snuffers.map((s) => `${Math.round(s.x)} ${s.state}`).join(', ');
        throw new Error(
          `Stuck for ${limit}s waiting for ${done}. Heroine at ${Math.round(heroine.x)}, ${Math.round(heroine.y)} ` +
            `(${heroine.mode} ${heroine.action}), fainted ${game.faints} times. Snuffers: ${snuffers || 'none'}`,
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
  const onRoof = () => heroine.grounded && heroine.y < -2000;
  const onStreet = () => heroine.grounded && heroine.y === 0 && !heroine.action;
  const climbUp = () => until(onRoof, { up: true }, 12);
  const climbDown = () => until(onStreet, { down: true }, 12);

  const use = () => {
    const label = game.prompt?.label;
    if (!label) throw new Error(`Nothing to use at ${Math.round(heroine.x)}, ${Math.round(heroine.y)}`);
    until(() => game.prompt?.label !== label || game.openNote, { use: true }, 4);
    wait(0.1);
  };
  const readNote = () => {
    use();
    wait(2);
    press({ use: true });
    wait(0.2);
  };

  const roofEnd = () => {
    if (heroine.y > -500) return false;
    const roof = level.solids.find(
      (s) =>
        s.isRoof && abs(s.top + heroine.y) < 3 && heroine.x < s.x1 + FOOTING && heroine.x > s.x0 - FOOTING,
    );
    return Boolean(roof) && roof.x1 - heroine.x < 110;
  };
  const obstacleAhead = () =>
    level.solids.some((s) => s.isLow && s.x0 - heroine.x > 250 && s.x0 - heroine.x < 480) ||
    level.pits.some(([start]) => start - heroine.x > 0 && start - heroine.x < 160);
  const runTo = (x, alsoJumpAt = () => false) => {
    let hold = 0;
    until(
      () => heroine.x > x,
      () => {
        if (hold > 0) hold -= DT;
        else if (heroine.grounded && (obstacleAhead() || roofEnd() || alsoJumpAt())) hold = 0.5;
        return { dir: 1, run: true, jump: hold > 0 };
      },
    );
  };
  /** Walks right and jumps whenever something stops her. */
  const climbOver = (x) => {
    let blocked = 0;
    until(
      () => heroine.x > x && heroine.grounded,
      () => {
        blocked = heroine.grounded && !heroine.action && abs(heroine.vx) < 5 ? blocked + 1 : blocked;
        const jump = blocked > 6 || !heroine.grounded;
        if (!heroine.grounded) blocked = 0;
        return { dir: 1, jump };
      },
      15,
    );
  };
  /** Walks right, hiding whenever `danger` holds and there is a hiding spot at hand. */
  const sneakTo = (x, danger) => {
    const spotHere = () => level.hidingSpots.find((s) => abs(s.x - heroine.x) < s.radius - 50);
    until(
      () => heroine.x >= x,
      () => (spotHere() && danger() ? { down: true } : { dir: 1 }),
      90,
    );
  };
  const snuffer = (id) => game.snuffers.find((s) => s.id === id);
  const distanceTo = (id) => abs((snuffer(id)?.x ?? Infinity) - heroine.x);

  // 1. Last stop
  wait(3);
  walkTo(1150);
  readNote();
  walkTo(2000);
  runTo(3300);
  climbOver(4600);
  walkTo(5200);
  until(onStreet, { dir: 1 }, 5);

  // 2. Rooftops and the first gate
  walkTo(7830);
  climbUp();
  runTo(12300);
  wait(0.5);
  walkTo(12560);
  use();
  press({ light: true });
  press();
  until(() => heroine.x > 12750, { dir: 1 });
  climbDown();
  until(
    () => heroine.x > 13330 && game.threatDistance > 2200,
    () =>
      abs(heroine.x - 13400) > 60 ? { dir: sign(13400 - heroine.x) } : { down: game.threatDistance < 1300 },
  );
  walkTo(13900);
  use();
  until(() => heroine.x > GATE_1 + 300, { dir: 1, run: true }, 12);
  wait(0.5);
  walkTo(16400);
  readNote();

  // 3. Blackout market
  wantDark = true;
  sneakTo(21150, () => distanceTo(2) < 1250);
  sneakTo(22710, () => distanceTo(2) < 1500 || (snuffer(2).x > heroine.x && snuffer(2).x < 23600));
  climbUp();
  until(() => heroine.x < 21770, { dir: -1 }, 10);
  use();
  walkTo(22700);
  until(() => snuffer(2).x < 20500 && snuffer(2).dir < 0, {}, 60);
  climbDown();
  walkTo(24780);
  use();

  // 4. The tram yard
  until(() => heroine.x > 25900, { dir: 1, run: true }, 10);
  walkTo(YARD + 1050);
  until(() => snuffer(4).dir > 0 && snuffer(4).x > YARD + 3000, { down: true });
  climbOver(YARD + 3300);
  until(onStreet, { dir: 1 }, 5);
  const closing = (id) => distanceTo(id) < 1400 && sign(heroine.x - snuffer(id).x) === snuffer(id).dir;
  walkTo(YARD + 4600);
  until(() => snuffer(4).x < YARD + 3500, { down: true });
  walkTo(YARD + 6150);
  readNote();
  walkTo(YARD + 7150);
  until(
    () => snuffer(5).dir > 0 && snuffer(5).x > YARD + 9300,
    () => ({ down: closing(5) }),
  );
  climbOver(YARD + 9500);
  until(onStreet, { dir: 1 }, 5);
  walkTo(YARD + 10850);
  until(() => snuffer(5).x < YARD + 9700, { down: true });
  walkTo(LINE_3 + 250);
  readNote();

  // 5. Line 3: bait, let him pass, then light the three lamps
  const light = (x) => {
    until(
      () => heroine.x > x - 230,
      () => ({ dir: 1, run: true, jump: obstacleAhead() || !heroine.grounded }),
      8,
    );
    until(() => abs(heroine.vx) < 5, {}, 2);
    wait(reaction);
    use();
  };
  walkTo(LINE_3 + 700);
  use();
  walkTo(LINE_3 + 1900);
  until(() => snuffer(6).x < LINE_3 + 1300, { down: true });
  wait(reaction);
  for (const lamp of level.lamps.filter((l) => l.onLine3)) light(lamp.x);
  until(() => heroine.x > GATE_3 + 400, { dir: 1, run: true }, 10);

  // 6. The sunken street
  walkTo(SUNKEN_STREET + 130);
  climbUp();
  runTo(SUNKEN_STREET + 9000, () => abs(heroine.x - (SUNKEN_STREET + 2445)) < 90 && heroine.y > -ROOF - 6);
  until(() => heroine.x > SUNKEN_STREET + 9450, { dir: 1 });
  climbDown();

  // 7. The chase
  wantDark = false;
  runTo(CHASE + 250);
  runTo(LEVEL_END + 100);
  until(() => game.endingTime > 6, {}, 20);

  return { game, time, log };
}
