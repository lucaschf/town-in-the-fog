import { Level } from '../level.js';

// Level 5: the flooded laboratory.

const ROOM_HEIGHT = 2100;
/** Top of the shelving racks: 314 + 73.5 * n, where a ladder can end. */
export const RACK = 1049;
/** Height of the steel sills between the basins. The water never gets over them. */
export const SILL = 170;

const SHAPES = {
  'lab-desk': { ratio: 367 / 239, steps: [[0.02, 0.98, 0.97]] },
  gurney: { ratio: 369 / 222, steps: [[0.03, 0.97, 0.96]] },
};
const FACADE_RATIO = { 'lab-rack': 336 / 513 };

export const level = new Level(FACADE_RATIO, SHAPES);
const { hidingSpot, ladder, mark, pits, prop, solidProp } = level;

level.scenery = {
  sky: 'sky',
  far: 'houses',
  ground: 'lab-floor',
  gate: 'lab-gate',
  fog: '#6f9f93',
  groundTop: 3,
  isIndoors: true,
  mist: 0.45,
  clumps: ['lab-clump-0', 'lab-clump-1', 'lab-clump-2'],
  air: { ambient: [0.86, 0.98, 0.96], bounce: [0.06, 0.17, 0.17], mist: '#12302f' },
  look: { wetness: 0.55, shine: 150, shade: [0.84, 1, 1], light: [0.98, 1.06, 1] },
  wave: 'flood-wave',
  bed: 'laboratory',
};

/**
 * The flooded stretches. `depth` is how high the water stands right now: the game changes it. In the water every
 * step of hers makes waves, and out of it the attendant cannot touch her.
 * @type {{from:number, to:number, start:number, depth:number}[]}
 */
level.basins = [];
/** Steel sills and islands, dry on top: [from, to]. */
level.islands = [];
/** Wheels that let the water out (or in). */
level.valves = [];
/** Loose cables hanging into the water. They go live every few seconds. */
level.cables = [];
/** Cabinets that send the current into the water on demand. */
level.switches = [];
/** Crates of flasks to throw. */
level.flasks = [];
level.rafts = [];

const island = (from, to) => {
  level.islands.push([from, to]);
  level.solids.push({ x0: from, x1: to, top: SILL, bottom: 0 });
};
/** Water between two sills. */
const basin = (from, to, depth) => {
  level.basins.push({ from, to, start: depth, depth });
  island(from - 260, from);
  island(to, to + 260);
  return level.basins.length - 1;
};
const locker = (x) => hidingSpot('lab-locker', x, 880, 160);
const desk = (x) => solidProp('lab-desk', x, 330);
const gurney = (x) => solidProp('gurney', x, 330);
const lowTrolley = (x) => solidProp('gurney', x, 190, { isLow: true });
const counter = (x) => prop('lab-counter', x, 470);
const valve = (x, basinIndex) => {
  level.valves.push({ x, basin: basinIndex });
  prop('lab-valve', x, 620);
};
const cable = (x, from, to, phase = 0) => {
  level.cables.push({ x, from, to, phase });
  prop('lab-cable', x, 1500, { base: ROOM_HEIGHT - 1990, isBackdrop: true });
};
/** Stands on an island, so it can be used with dry feet. */
const switchBox = (x, from, to) => {
  level.switches.push({ x, from, to });
  prop('lab-switch', x, 640, { base: SILL });
};
/** `height` is where she stands to take one. A crate in the water floats. */
const flasks = (x, height = SILL) => {
  level.flasks.push({ x, height });
  prop('flask-crate', x, 190, { base: height || 85 });
};

// Where each part begins, and the doors between them. Doors are measured at their center.
export const CORRIDOR = 6900;
export const DOOR_1 = CORRIDOR + 9300;
export const WARD = DOOR_1 + 900;
export const DOOR_2 = WARD + 9900;
export const PUMPS = DOOR_2 + 900;
export const DOOR_3 = PUMPS + 10900;
export const TANK = DOOR_3 + 900;
export const CONTROL = TANK + 8200;
export const DOOR_4 = CONTROL + 5600;
export const CHASE = DOOR_4 + 500;
export const LEVEL_END = CHASE + 17200;

const ROOM_WIDTH = ROOM_HEIGHT * 1.5;
const columns = [];
for (let i = 0, x = -1500; x < LEVEL_END + 1500; i++, x += ROOM_WIDTH) {
  const center = x + ROOM_WIDTH / 2;
  const isIn = (from, to) => center > from && center < to;
  let art = 'room-lab';
  if (isIn(WARD, DOOR_2)) art = 'room-ward';
  else if (isIn(PUMPS, CONTROL)) art = 'room-pumps';
  else if (center > CHASE) art = ['room-lab', 'room-pumps', 'room-ward'][i % 3];
  level.buildings.push({ art, x, width: ROOM_WIDTH, height: ROOM_HEIGHT });
  columns.push({ art: 'lab-column', x: x - 130, width: 260, height: ROOM_HEIGHT });
}
level.buildings.push(...columns);

// ---------------------------------------------------------------- 1. The reception
prop('lab-gate', -520, 1000, { isBackdrop: true });
export const RULES_X = 900;
prop('notice-board', RULES_X, 620);
export const CARDS_X = 1950;
counter(CARDS_X);
basin(2900, 6000, 100);
desk(4450);

// ---------------------------------------------------------------- 2. The corridor
export const CORRIDOR_BASIN = basin(CORRIDOR, CORRIDOR + 8000, 125);
export const FIRST_PATROL = [CORRIDOR + 1700, CORRIDOR + 5300];
flasks(CORRIDOR - 130);
locker(CORRIDOR + 1000);
desk(CORRIDOR + 2450);
locker(CORRIDOR + 3900);
// Next to the locker, to call him away from inside it.
flasks(CORRIDOR + 3660, 0);
desk(CORRIDOR + 5300);
locker(CORRIDOR + 6600);
valve(CORRIDOR + 7600, CORRIDOR_BASIN);

// ---------------------------------------------------------------- 3. The ward
export const MEMO_X = WARD - 100;
counter(MEMO_X);
export const WARD_BASIN = basin(WARD + 700, WARD + 8600, 125);
export const WARD_PATROL = [WARD + 2300, WARD + 8200];
flasks(WARD + 570);
locker(WARD + 1500);
cable(WARD + 2900, WARD + 2420, WARD + 3380);
gurney(WARD + 2900);
// Close enough to the first one to go from bed to bed, whatever the cable does.
gurney(WARD + 3850);
locker(WARD + 4250);
cable(WARD + 5700, WARD + 5200, WARD + 6200, 3);
gurney(WARD + 4980);
/** Right under the second cable. */
export const BADGE_X = WARD + 5700;
gurney(BADGE_X);
locker(WARD + 7300);
level.darkZones = [[WARD + 900, WARD + 8500]];

// ---------------------------------------------------------------- 4. The pumps
export const LOG_X = PUMPS - 100;
counter(LOG_X);
export const PUMP_BASIN = basin(PUMPS + 700, PUMPS + 9700, 125);
export const PUMP_PATROL = [PUMPS + 2000, PUMPS + 9200];
flasks(PUMPS + 570);
locker(PUMPS + 1500);
valve(PUMPS + 2500, PUMP_BASIN);
island(PUMPS + 3400, PUMPS + 4000);
switchBox(PUMPS + 3700, PUMPS + 1900, PUMPS + 5400);
locker(PUMPS + 4650);
valve(PUMPS + 5500, PUMP_BASIN);
island(PUMPS + 6400, PUMPS + 7000);
switchBox(PUMPS + 6800, PUMPS + 5000, PUMPS + 8600);
flasks(PUMPS + 6560);
locker(PUMPS + 7650);
valve(PUMPS + 8700, PUMP_BASIN);

// ---------------------------------------------------------------- 5. The tank
const rack = (x) => level.building('lab-rack', x, RACK);
export const TANK_LEFT = TANK + 2000;
export const TANK_RIGHT = TANK + 6000;
{
  let x = TANK_LEFT - 3 * RACK * FACADE_RATIO['lab-rack'];
  ladder(x, RACK, 1);
  for (let i = 0; i < 3; i++) x = rack(x);
  x = TANK_RIGHT;
  for (let i = 0; i < 3; i++) x = rack(x);
  ladder(x, RACK, -1);
}
export const TANK_BASIN = level.basins.length;
level.basins.push({ from: TANK_LEFT, to: TANK_RIGHT, start: 125, depth: 125, isTank: true });
/** How high the water gets with the wheel open. */
export const TANK_FULL = 940;
export const TANK_PATROL = [TANK_LEFT + 300, TANK_RIGHT - 300];
/** Up on the racks. */
export const TANK_VALVE_X = TANK_LEFT - 900;
/** The room of the tank is two floors high. */
level.upperFloors = level.buildings.filter(
  ({ art, x, width }) => art !== 'lab-rack' && x + width > TANK - 2600 && x < CONTROL + 2600,
);
level.valves.push({ x: TANK_VALVE_X, basin: TANK_BASIN, height: RACK, fills: true });
prop('lab-valve', TANK_VALVE_X, 620, { base: RACK });
for (const [offset, drift, phase] of [
  [620, 0, 0],
  [1600, 170, 1],
  [2600, 190, 3.4],
  [3480, 0, 0],
]) {
  const solid = { x0: 0, x1: 0, top: 0, bottom: 0, isRoof: true, isCoffin: true };
  level.solids.push(solid);
  level.rafts.push({ x: TANK_LEFT + offset, drift, phase, solid });
}

// ---------------------------------------------------------------- 6. The control room
export const DESK_X = CONTROL + 2600;
export const WAITER_X = CONTROL + 2950;
prop('control-desk', DESK_X, 640);
export const BREAKER_X = CONTROL + 4100;
prop('lab-switch', BREAKER_X, 800);

// ---------------------------------------------------------------- 7. The mountain comes down
lowTrolley(CHASE + 2300);
lowTrolley(CHASE + 4500);
pits.push([CHASE + 6300, CHASE + 7100]);
lowTrolley(CHASE + 8900);
lowTrolley(CHASE + 10900);
pits.push([CHASE + 12700, CHASE + 13550]);
lowTrolley(CHASE + 15200);

mark('hide', CORRIDOR + 330, 'slate');
mark('lure', WARD + 200, 'slate');
mark('breath', PUMPS + 300, 'slate');
mark('twelve', CONTROL + 800, 'wide-hoarding');

// What blocks nothing.
for (const [art, height, places] of [
  ['specimen', 980, [2500, WARD - 600, PUMPS + 4950, CONTROL + 1500, CHASE + 1300]],
  ['cabinets', 560, [150, 5350, CORRIDOR + 1650, WARD + 8200, CONTROL + 3500]],
  ['lab-cart', 470, [1450, CORRIDOR + 3250, PUMPS + 9200, CONTROL + 400, CHASE + 8000]],
])
  for (const x of places) prop(art, x, height, { isBackdrop: true });

// The rooms repeat, so each long stretch has something that she only sees once: one specimen as tall as the room in
// the corridor, and on the way out the archive, the row of those who had the job before, and their time clocks.
prop('specimen', CORRIDOR + 4600, 1560, { isBackdrop: true });
for (const [i, height] of [620, 560, 660].entries())
  prop('cabinets', CHASE + 3050 + i * 480, height, { isBackdrop: true });
for (const [i, height] of [860, 1000, 1140, 1280, 1420].entries())
  prop('specimen', CHASE + 9380 + i * 290, height, { isBackdrop: true });
for (let i = 0; i < 3; i++) prop('lab-counter', CHASE + 14000 + i * 450, 470, { isBackdrop: true });

/** How high the water stands at `x`, 0 on dry floor. */
level.depthAt = (x) => level.basins.find(({ from, to }) => x > from && x < to)?.depth ?? 0;
/** Water slows her down, and the faster she goes the more it shows. */
level.isMuddy = (x, y) => y === 0 && level.depthAt(x) > 40;
level.mudSpeed = 1180;

/** Where the small lamp on the control desk shines. */
level.deskLamp = DESK_X - 260;

level.exit = { x: LEVEL_END, light: '#66736a', glow: '#e8b866', isHeld: true };
level.maxX = LEVEL_END + 1700;

level.rests = level.hidingSpots.map(({ x }) => x);
