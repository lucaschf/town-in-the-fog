import { addFloat } from '../floats.js';
import { Level } from '../level.js';

// Level 2: the cemetery and the swamp.

/** Low enough to climb from the ground, and too high for a mourner. */
const TOMB = 980;

export const level = new Level(
  {
    crypt: 340 / 371,
    chapel: 369 / 642,
    niches: 477 / 325,
    'bell-tower': 223 / 522,
  },
  {
    sarcophagus: { ratio: 370 / 189, steps: [[0.01, 0.99, 0.99]] },
  },
);
const { building, mud, pits, prop, solidProp } = level;

level.scenery = { sky: 'sky', far: 'cemetery-far', ground: 'cemetery-ground', fog: '#7fb6a0' };
level.scenery.clumps = ['graves-clump-0', 'graves-clump-1', 'graves-clump-2', 'graves-clump-3'];
level.scenery.air = { ambient: [0.88, 0.96, 0.94], bounce: [0.08, 0.14, 0.12], mist: '#1f5550' };
level.scenery.look = { wetness: 0.12, shine: 90, shade: [0.78, 0.98, 1.1], light: [0.97, 1.04, 1.02] };
level.scenery.bed = 'graves';
level.scenery.mist = 1.6;
level.scenery.middle = {
  art: ['dead-tree', 'obelisk', 'crypt', 'dead-tree-2', 'bell-tower'],
  height: 1250,
  step: 900,
};
level.scenery.front = {
  art: [
    ['reeds', 900, 550],
    ['reeds', 1150, 740],
  ],
  step: 3200,
};

/** Two drawings take turns, so the same tree does not come back right away. */
let trees = 0;
const tree = (x, height = 1900) => prop(trees++ % 2 ? 'dead-tree-2' : 'dead-tree', x, height);
const grave = (x, height = 560) => prop('tombstone', x, height, { isBackdrop: true });
/** Waist high. She has to climb over it, which takes time. */
const sarcophagus = (x) => solidProp('sarcophagus', x, 330);
/** Can be cleared with a running jump. */
const lowGraves = (x) => solidProp('sarcophagus', x, 190, { isLow: true });
/** Statues that never move. They look exactly like the ones that do. */
/** Drawn exactly like the ones that walk. */
const statue = (x) => prop('mourner-weep', x, 777, { isFigure: true });

/** Racks of candles she can light. While they burn, nothing moves near them. */
level.candles = [];
function candles(x, base = 0) {
  level.candles.push({ x, base });
  prop('candles', x, 560, { base });
}

/** Coffins that float in the swamp, and sink under her weight. */
level.coffins = [];
const coffin = (x, options) => addFloat(level, x, options);

// ---------------------------------------------------------------- 1. The way in
prop('cemetery-gate', -60, 1500);
tree(700);
grave(1150);
prop('notice-board', 1650, 620);
statue(2350);
grave(2900);
export const FIRST_MOURNER = 3500;
tree(4150, 1700);
building('crypt', 4500, TOMB);

// ---------------------------------------------------------------- 2. The crank and the first gate
grave(5900);
building('niches', 6350, TOMB);
export const CRANK_X = 7400;
tree(8150, 2000);
sarcophagus(8900);
export const WINCH_1 = 9900;
prop('winch', WINCH_1, 520);
export const GATE_1 = 11000;

// ---------------------------------------------------------------- 3. The avenue, one on each side
export const AVENUE = GATE_1 + 600;
statue(AVENUE + 700);
grave(AVENUE + 1200);
candles(AVENUE + 1900);
sarcophagus(AVENUE + 3100);
tree(AVENUE + 3700);
statue(AVENUE + 4200);
prop('notice-board', AVENUE + 4750, 620);
building('crypt', AVENUE + 5300, TOMB);
lowGraves(AVENUE + 6900);
candles(AVENUE + 7700);
mud.push([AVENUE + 8100, AVENUE + 9300]);
tree(AVENUE + 8700, 1700);

// ---------------------------------------------------------------- 4. The swamp
export const SWAMP = AVENUE + 9600;
/** Solid ground between the two stretches of water. */
export const ISLAND = SWAMP + 4600;
pits.push([SWAMP, ISLAND], [ISLAND + 2300, ISLAND + 7600]);
coffin(SWAMP + 520);
coffin(SWAMP + 1500);
coffin(SWAMP + 2560, { drift: 170 });
coffin(SWAMP + 3800);
mud.push([ISLAND + 200, ISLAND + 2100]);
tree(ISLAND + 600, 1800);
grave(ISLAND + 1900);
coffin(ISLAND + 2850);
coffin(ISLAND + 4000, { drift: 220 });
coffin(ISLAND + 5250, { drift: 220, phase: 3 });
coffin(ISLAND + 6500);
coffin(ISLAND + 7250);

// ---------------------------------------------------------------- 5. The vigil
// Its gate opens while three racks burn at once. Each one also clears the ground around it, so the way through is
// from light to light, and the one on the tomb is for climbing down among those who wait below.
export const VIGIL = ISLAND + 7700;
export const VIGIL_NOTE_X = VIGIL + 620;
prop('notice-board', VIGIL_NOTE_X, 620);
statue(VIGIL + 1080);
candles(VIGIL + 1700);
mud.push([VIGIL + 2250, VIGIL + 3150]);
tree(VIGIL + 2750, 1800);
building('crypt', VIGIL + 3900, TOMB);
candles(VIGIL + 4350, TOMB);
// Nothing to climb on this side: on top of a tomb the phone would shine over the head of whoever is next to it.
mud.push([VIGIL + 5500, VIGIL + 6300]);
statue(VIGIL + 6150);
candles(VIGIL + 7050);
export const GATE_VIGIL = VIGIL + 8300;
/** The racks of the vigil among all of them: the first one and the one after the last. */
export const VIGIL_RACKS = [level.candles.length - 3, level.candles.length];

// ---------------------------------------------------------------- 6. The chapel
export const CHAPEL = GATE_VIGIL + 700;
building('chapel', CHAPEL + 900, 1900, false);
statue(CHAPEL + 2400);
sarcophagus(CHAPEL + 3300);
building('niches', CHAPEL + 3750, TOMB, false);
candles(CHAPEL + 5300);
statue(CHAPEL + 5900);
export const WINCH_2 = CHAPEL + 6700;
prop('winch', WINCH_2, 520);
statue(CHAPEL + 7300);
candles(CHAPEL + 7600);
export const GATE_2 = CHAPEL + 8900;
building('bell-tower', CHAPEL + 9650, 2300, false);
level.darkZones = [[CHAPEL + 1800, GATE_2 - 200]];

// ---------------------------------------------------------------- 7. They all wake up
export const PROCESSION = GATE_2 + 1100;
export const LEVEL_END = PROCESSION + 15500;
for (let i = 0; i < 12; i++) {
  const x = PROCESSION + 600 + i * 1230;
  if (i % 3 === 0) tree(x, 1700 + ((i * 97) % 400));
  else if (i % 3 === 1) grave(x, 520 + ((i * 53) % 90));
  else statue(x);
}
lowGraves(PROCESSION + 2500);
lowGraves(PROCESSION + 4700);
pits.push([PROCESSION + 6500, PROCESSION + 7300]);
lowGraves(PROCESSION + 9100);
lowGraves(PROCESSION + 10900);
pits.push([PROCESSION + 12600, PROCESSION + 13400]);
prop('cemetery-gate', LEVEL_END, 1500);

// Scenery. None of it blocks the way.
for (const [art, height, places] of [
  ['root-arch', 760, [AVENUE + 2560]],
  [
    'iron-fence',
    480,
    [250, 5500, 8370, AVENUE + 250, AVENUE + 6400, VIGIL + 250, VIGIL + 7600, CHAPEL + 350],
  ],
  ['obelisk', 1150, [PROCESSION + 10000]],
  [
    'reeds',
    420,
    [
      AVENUE + 8250,
      AVENUE + 8780,
      AVENUE + 9200,
      ISLAND + 210,
      ISLAND + 1300,
      ISLAND + 2080,
      VIGIL + 2400,
      VIGIL + 3050,
      CHAPEL + 800,
    ],
  ],
  [
    'open-grave',
    330,
    [3290, 9400, AVENUE + 5190, VIGIL + 4900, CHAPEL + 1970, PROCESSION + 1430, PROCESSION + 9600],
  ],
  ['tombstones', 300, [2480, AVENUE + 3300, PROCESSION + 3500, PROCESSION + 8000]],
  ['urn', 620, [AVENUE + 6520, VIGIL + 5050, PROCESSION + 12440]],
  [
    'wreath',
    340,
    [
      1270,
      3020,
      6050,
      AVENUE + 4350,
      ISLAND + 1710,
      VIGIL + 3780,
      VIGIL + 5350,
      CHAPEL + 2550,
      PROCESSION + 5500,
    ],
  ],
])
  for (const x of places) prop(art, x, height, { isBackdrop: true });

level.crows = [
  { x: 1150, height: 545 },
  { x: 2900, height: 545 },
  { x: 4700, height: TOMB },
  { x: 8900, height: 320 },
  { x: AVENUE + 1200, height: 545 },
  { x: AVENUE + 6650, height: 0 },
  { x: ISLAND + 1900, height: 545 },
  { x: VIGIL + 5200, height: 0 },
  { x: CHAPEL + 3300, height: 320 },
  { x: PROCESSION + 1830, height: 500 },
];

level.hasWater = true;
level.exit = { x: LEVEL_END, isArch: true };
level.maxX = LEVEL_END + 2600;
