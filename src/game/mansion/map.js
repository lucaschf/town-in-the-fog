import { Level } from '../level.js';

// Level 3: the mansion.

const ROOM_HEIGHT = 2100;
/** Rungs of the library ladders: 314 + 73.5 * n. */
export const SHELF = 1049;

const FACADE_RATIO = { bookcase: 0.648 };

const SHAPES = {
  trunk: { ratio: 325 / 223, steps: [[0.02, 0.98, 0.97]] },
  'dining-table': { ratio: 447 / 224, steps: [[0.02, 0.98, 0.97]] },
  piano: { ratio: 384 / 328, steps: [[0.02, 0.98, 0.97]] },
};

export const level = new Level(FACADE_RATIO, SHAPES);
const { hidingSpot, ladder, mark, pits, prop, solidProp } = level;

level.scenery = {
  sky: 'sky',
  far: 'houses',
  ground: 'mansion-floor',
  gate: 'mansion-door',
  fog: '#6f9f93',
  groundTop: 3,
  isIndoors: true,
  mist: 0.35,
  // Not the plaster one: it looks like the broken china, which is a trap.
  clumps: ['mansion-clump-1', 'mansion-clump-2', 'mansion-clump-3'],
  air: { ambient: [0.96, 0.96, 0.84], bounce: [0.12, 0.11, 0.05], mist: '#1d2a1e' },
  look: { wetness: 0.3, shine: 120, shade: [0.96, 0.98, 0.9], light: [1.1, 1.02, 0.88] },
  bed: 'house',
};

/** Carpet swallows her steps. Broken glass gives her away even when she walks. */
level.rugs = [];
level.glass = [];
level.clocks = [];
level.gramophones = [];

const rug = (from, to) => level.rugs.push([from, to]);
const glass = (from, to) => level.glass.push([from, to]);
const clock = (x) => {
  level.clocks.push({ x });
  prop('clock', x, 1150);
};
const gramophone = (x) => {
  level.gramophones.push({ x });
  prop('gramophone', x, 620);
};
const wardrobe = (x) => hidingSpot('wardrobe', x, 860, 299);
const trunk = (x) => solidProp('trunk', x, 190, { isLow: true });
const table = (x, height = 330) => solidProp('dining-table', x, height);
const piano = (x) => solidProp('piano', x, 520);
const chandelier = (x) => prop('chandelier', x, 640, { base: ROOM_HEIGHT - 660, isBackdrop: true });

// Where each part of the house begins, and the doors between them. Doors are measured at their center.
export const CORRIDOR = 6300;
export const DOOR_1 = CORRIDOR + 9300;
export const DINING = DOOR_1 + 500;
export const LIBRARY = DINING + 9300;
export const DOOR_2 = LIBRARY + 9300;
export const MUSIC = DOOR_2 + 500;
export const DOOR_3 = MUSIC + 8700;
export const CHASE = DOOR_3 + 500;
export const LEVEL_END = CHASE + 17800;

const ROOM_WIDTH = ROOM_HEIGHT * 1.5;
const columns = [];
for (let i = 0, x = -1500; x < LEVEL_END + 1500; i++, x += ROOM_WIDTH) {
  const center = x + ROOM_WIDTH / 2;
  const isIn = (from, to) => center > from && center < to;
  let art = 'room-hall';
  if (isIn(DINING, LIBRARY)) art = 'room-dining';
  else if (isIn(LIBRARY, DOOR_3)) art = 'room-library';
  else if (center > CHASE) art = ['room-hall', 'room-dining', 'room-library'][i % 3];
  level.buildings.push({ art, x, width: ROOM_WIDTH, height: ROOM_HEIGHT });
  // A pilaster hides each seam. It belongs to the wall, so the furniture stands in front of it.
  columns.push({ art: 'column', x: x - 136, width: 272, height: ROOM_HEIGHT });
}

level.buildings.push(...columns);

// ---------------------------------------------------------------- 1. The entrance hall
rug(-600, 2700);
prop('mansion-door', -420, 1000, { isBackdrop: true });
export const RULES_X = 900;
prop('side-table', RULES_X, 420);
chandelier(2150);
trunk(3700);
rug(4100, 5600);
export const MAID_X = 5000;
prop('side-table', MAID_X, 420);

// ---------------------------------------------------------------- 2. The corridor
export const FIRST_PATROL = [CORRIDOR - 100, CORRIDOR + 6600];
wardrobe(CORRIDOR + 1200);
rug(CORRIDOR + 500, CORRIDOR + 1600);
clock(CORRIDOR + 2300);
rug(CORRIDOR + 3000, CORRIDOR + 4200);
wardrobe(CORRIDOR + 3900);
gramophone(CORRIDOR + 5000);
rug(CORRIDOR + 5500, CORRIDOR + 6600);
glass(CORRIDOR + 6900, CORRIDOR + 7900);
table(CORRIDOR + 7400);
chandelier(CORRIDOR + 3500);

// ---------------------------------------------------------------- 3. The dining room
export const SECOND_PATROL = [DINING + 600, DINING + 8300];
rug(DINING - 100, DINING + 900);
wardrobe(DINING + 1650);
// From table to table, over the broken china.
// The first one is high enough to be out of her reach.
table(DINING + 2600, 550);
for (const offset of [3700, 4800, 5900]) table(DINING + offset);
clock(DINING + 2050);
glass(DINING + 2950, DINING + 3350);
glass(DINING + 4050, DINING + 4450);
glass(DINING + 5150, DINING + 5550);
clock(DINING + 6720);
wardrobe(DINING + 7200);
rug(DINING + 7400, DINING + 8700);
chandelier(DINING + 3400);
chandelier(DINING + 5000);

// ---------------------------------------------------------------- 4. The library
export const LIBRARY_PATROL = [LIBRARY + 900, LIBRARY + 8600];
const bookcase = (x) => level.building('bookcase', x, SHELF);
rug(LIBRARY - 100, LIBRARY + 700);
{
  const first = bookcase(LIBRARY + 900);
  ladder(LIBRARY + 900, SHELF, 1);
  bookcase(first);
  bookcase(LIBRARY + 2800);
  bookcase(LIBRARY + 4150);
  bookcase(LIBRARY + 5350);
  const last = bookcase(LIBRARY + 5350 + SHELF * FACADE_RATIO.bookcase);
  ladder(last, SHELF, -1);
}
/** On the last bookcase. */
export const KEY_X = LIBRARY + 6150;
clock(LIBRARY + 3810);
wardrobe(LIBRARY + 7300);
rug(LIBRARY + 6600, LIBRARY + 7700);
glass(LIBRARY + 7900, LIBRARY + 8300);
level.darkZones = [[LIBRARY + 300, DOOR_2 - 500]];

// ---------------------------------------------------------------- 5. The music room
export const MUSIC_PATROLS = [
  [MUSIC + 1200, MUSIC + 5000],
  [MUSIC + 3300, MUSIC + 8200],
];
rug(MUSIC - 300, MUSIC + 900);
wardrobe(MUSIC + 2250);
gramophone(MUSIC + 1500);
piano(MUSIC + 3300);
clock(MUSIC + 4500);
rug(MUSIC + 3700, MUSIC + 4400);
wardrobe(MUSIC + 5600);
rug(MUSIC + 5200, MUSIC + 6300);
glass(MUSIC + 6700, MUSIC + 7050);
trunk(MUSIC + 6400);
wardrobe(MUSIC + 7350);
// ---------------------------------------------------------------- 6. Midnight
trunk(CHASE + 2400);
trunk(CHASE + 4600);
pits.push([CHASE + 6400, CHASE + 7200]);
trunk(CHASE + 9000);
trunk(CHASE + 11000);
pits.push([CHASE + 13000, CHASE + 13850]);
trunk(CHASE + 15500);

mark('hide', CORRIDOR + 1820, 'slate');
mark('lure', CORRIDOR + 4560, 'slate');
mark('warning', DINING + 1080, 'slate');
mark('key', LIBRARY + 300, 'canvas');
mark('hide', MUSIC + 7910, 'slate');
mark('breath', LIBRARY + 7860, 'slate');

// Furniture that blocks nothing.
for (const [art, height, places] of [
  ['bust', 760, [2350, 6050, CORRIDOR + 8300, DINING + 8700, MUSIC + 2850, CHASE + 1300, CHASE + 8200]],
  ['armchair', 440, [1950, CORRIDOR + 2800, DINING + 7800, CHASE + 3500, CHASE + 12200]],
  ['rocking-chair', 440, [3150, CORRIDOR + 6250, LIBRARY + 8700, MUSIC + 4950]],
])
  for (const x of places) prop(art, x, height, { isBackdrop: true });

// The last corridor repeats the rooms, so each stretch has something that she only sees once: a family without
// faces, all the clocks of the house at the same hour, and a row of chairs for whoever is still waiting.
for (const [i, height] of [640, 760, 560, 700].entries())
  prop('bust', CHASE + 5150 + i * 300, height, { isBackdrop: true });
for (const [i, height] of [900, 1060, 960, 1120, 920].entries())
  prop('clock', CHASE + 9480 + i * 270, height, { isBackdrop: true });
for (let i = 0; i < 4; i++)
  prop(i === 2 ? 'armchair' : 'rocking-chair', CHASE + 14250 + i * 300, 440, { isBackdrop: true });

level.exit = { x: LEVEL_END, light: '#667d8d', glow: '#8fb8d8', hasSnow: true };
level.maxX = LEVEL_END + 1700;

level.rests = level.hidingSpots.map(({ x }) => x);
