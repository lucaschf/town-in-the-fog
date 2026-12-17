import { addFloat } from '../floats.js';
import { Level } from '../level.js';

// Level 4: the village in the blizzard.

/** Rungs of the ladders: 314 + 73.5 * n. */
export const ROOF = 1196;

const FACADE_RATIO = { cabin: 1.118, 'post-office': 1.441, inn: 0.645, barn: 1.293 };

const SHAPES = {
  woodpile: { ratio: 1.923, steps: [[0.03, 0.97, 0.96]] },
  sled: {
    ratio: 1.458,
    steps: [
      [0.02, 0.14, 0.5],
      [0.14, 0.97, 0.95],
    ],
  },
};

export const level = new Level(FACADE_RATIO, SHAPES);
const { building, hidingSpot, ladder, mark, mud, pits, prop, solidProp } = level;

level.scenery = {
  sky: 'snow-sky',
  far: 'snow-far',
  ground: 'snow-ground',
  gate: 'village-gate',
  gatePillar: 0.23,
  float: 'ice-floe',
  fog: '#9fc0c4',
  mist: 1.2,
  mistTint: [0.85, 0.86, 1.4],
  backdrop: [0.5, 0.62, 0.66],
  water: '#0d2c3a',
  pit: '#1c4657',
  moonlight: [0.72, 0.92, 1],
  weather: 'snow',
  bed: 'mountain',
  clumps: ['snow-clump-0', 'snow-clump-1', 'snow-clump-2', 'snow-clump-3'],
  air: { ambient: [0.9, 0.95, 1], bounce: [0.26, 0.34, 0.4], mist: '#5d8fa6' },
  look: { wetness: 0.1, shine: 70, shade: [0.8, 0.94, 1.16], light: [0.95, 1.02, 1.08] },
  middle: { art: ['snow-pine', 'cabin', 'snow-pine', 'snow-pine', 'inn'], height: 1500, step: 1100 },
};

/** Boardwalks keep no footprints. */
level.decks = [];
/** Barrels where she can light a fire and get warm. */
level.fires = [];
level.mailboxes = [];
level.coffins = [];

const deck = (from, to) => level.decks.push([from, to]);
const fire = (x) => {
  level.fires.push({ x });
  prop('fire-barrel', x, 330);
};
const mailbox = (x) => {
  level.mailboxes.push({ x });
  prop('snow-mailbox', x, 480);
};
const shed = (x) => hidingSpot('shed', x, 860, 279);
const sled = (x) => solidProp('sled', x, 200, { isLow: true });
const woodpile = (x, height = 420) => solidProp('woodpile', x, height);
const pine = (x, height = 1900) => prop('snow-pine', x, height, { isBackdrop: true });
const floe = (x, options) => addFloat(level, x, options);

// ---------------------------------------------------------------- 1. The road
pine(-350);
export const NOTICE_X = 1050;
prop('notice-board', NOTICE_X, 620, { isBackdrop: true });
fire(2000);
pine(2750, 2100);
export const FIRST_LETTER_X = 3500;
prop('snow-mailbox', FIRST_LETTER_X, 480);
sled(4300);
export const ROAD_PATROL = [5000, 10300];
ladder(building('cabin', 5900, ROOF), ROOF, -1);
deck(5700, 8150);
shed(7900);
pine(8600);
deck(8500, 9600);

// ---------------------------------------------------------------- 2. The village
export const VILLAGE = 11600;
export const VILLAGE_PATROL = [VILLAGE + 300, VILLAGE + 8600];
fire(VILLAGE - 500);
deck(VILLAGE + 500, VILLAGE + 2100);
building('cabin', VILLAGE + 650, ROOF);
ladder(VILLAGE + 650, ROOF, 1);
mailbox(VILLAGE + 2350);
shed(VILLAGE + 2950);
export const POST_OFFICE = VILLAGE + 3400;
building('post-office', POST_OFFICE, ROOF);
// From the shed to the roof in a few steps, when he does not go away.
ladder(POST_OFFICE, ROOF, 1);
// As far as the mailbox, so the first letter can be delivered without a trail.
deck(VILLAGE + 2420, POST_OFFICE + 1750);
export const LETTERS_X = POST_OFFICE + 780;
building('inn', VILLAGE + 5300, 1900, false);
deck(VILLAGE + 5650, VILLAGE + 6450);
mailbox(VILLAGE + 6750);
deck(VILLAGE + 7000, VILLAGE + 7850);
shed(VILLAGE + 7450);
woodpile(VILLAGE + 8350);
fire(VILLAGE + 9150);
building('barn', VILLAGE + 9450, ROOF);
mailbox(VILLAGE + 11250);
export const GATE_1 = VILLAGE + 12500;

// ---------------------------------------------------------------- 3. The river
export const RIVER = GATE_1 + 900;
export const FAR_BANK = RIVER + 6100;
pits.push([RIVER, FAR_BANK]);
for (const [offset, drift, phase] of [
  [560, 0, 0],
  [1600, 160, 0],
  [2700, 0, 0],
  [3750, 200, 2],
  [4850, 200, 4],
  [5650, 0, 0],
])
  floe(RIVER + offset, { drift, phase });

// ---------------------------------------------------------------- 4. The forest
export const FOREST = FAR_BANK + 600;
fire(FAR_BANK + 450);
export const FOREST_PATROLS = [
  [FOREST + 1300, FOREST + 5000],
  [FOREST + 7200, FOREST + 10600],
];
pine(FOREST + 900, 2200);
woodpile(FOREST + 2000);
deck(FOREST + 2500, FOREST + 3400);
shed(FOREST + 2900);
mud.push([FOREST + 3500, FOREST + 4400]);
pine(FOREST + 3800);
woodpile(FOREST + 4800);
pine(FOREST + 6900, 2100);
fire(FOREST + 5900);
level.ice.push([FOREST + 6300, FOREST + 8300]);
deck(FOREST + 8500, FOREST + 9450);
shed(FOREST + 8900);
pine(FOREST + 7950);
// Taller than the others: up here he cannot reach her, so it is the next safe place after the shed.
woodpile(FOREST + 9900, 650);
export const WINCH_X = FOREST + 11300;
prop('winch', WINCH_X, 520);
export const GATE_2 = FOREST + 12500;
level.darkZones = [[FOREST + 700, GATE_2 - 500]];

// ---------------------------------------------------------------- 5. The avalanche
export const CHASE = GATE_2 + 900;
export const LEVEL_END = CHASE + 18500;
for (const [offset, height] of [
  [300, 1900],
  [3300, 2100],
  [5600, 1800],
  [10500, 1900],
  [17150, 2100],
])
  pine(CHASE + offset, height);
sled(CHASE + 2300);
sled(CHASE + 4500);
pits.push([CHASE + 6300, CHASE + 7100]);
building('cabin', CHASE + 7600, ROOF, false);
sled(CHASE + 9300);
sled(CHASE + 11300);
pits.push([CHASE + 13000, CHASE + 13850]);
building('barn', CHASE + 14000, ROOF, false);
sled(CHASE + 16500);
prop('lab-door', LEVEL_END, 1150);
prop('trail-post', 3950, 620);

mark('hide', 5000);
mark('breath', 10100);
mark('two', FOREST + 350);

// Scenery. None of it blocks the way.
for (const [art, height, places] of [
  ['snowman', 560, [430, VILLAGE - 80, VILLAGE + 11620, CHASE + 1850]],
  ['snow-fence', 420, [CHASE + 1400]],
])
  for (const x of places) prop(art, x, height, { isBackdrop: true });

level.crows = [
  { x: 1050, height: 590 },
  { x: 6400, height: ROOF },
  { x: VILLAGE + 8350, height: 400 },
  { x: FOREST + 4800, height: 400 },
];

level.hasWater = true;
level.exit = { x: LEVEL_END, light: '#b9cfa8', glow: '#a9d39a' };
level.maxX = LEVEL_END + 1700;

// The road between the two rounds of the forest, and the last steps before the winch, have no shed.
level.rests = [...level.hidingSpots.map(({ x }) => x), FOREST + 6100, WINCH_X - 350];
