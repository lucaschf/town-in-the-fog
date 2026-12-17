import { Level } from '../level.js';

// Level 1: the town in the fog.

// Rooftop heights line up with the ladder rungs: 314 + 73.5 * n.
export const ROOF = 2004.5;
export const HIGH_ROOF = 2298.5;

const FACADE_RATIO = {
  pharmacy: 0.6944,
  hotel: 0.5675,
  cinema: 0.7719,
  grocery: 0.6964,
  apartments: 0.5698,
  'police-station': 0.7755,
  'tram-depot': 1.8856,
};

const SHAPES = {
  truck: {
    ratio: 513 / 271,
    steps: [
      [0.05, 0.255, 0.63],
      [0.255, 0.435, 0.895],
      [0.435, 0.995, 1],
    ],
  },
  tram: { ratio: 723 / 349, steps: [[0.015, 0.985, 0.92]] },
  barricade: { ratio: 411 / 167, steps: [[0.07, 0.93, 0.88]] },
  barrels: {
    ratio: 314 / 219,
    steps: [
      [0.03, 0.54, 0.66],
      [0.54, 1, 0.93],
    ],
  },
  crates: { ratio: 205 / 318, steps: [[0.01, 0.99, 1]] },
};

export const level = new Level(FACADE_RATIO, SHAPES);
const { hidingSpot, ladder, mark, pits, prop, solidProp } = level;
const building = (art, x, height = ROOF, walkable = true) => level.building(art, x, height, walkable);

level.scenery.clumps = ['town-clump-0', 'town-clump-1', 'town-clump-2', 'town-clump-3'];
level.scenery.air = { ambient: [0.9, 0.97, 0.89], bounce: [0.1, 0.16, 0.12], mist: '#1f4a3a' };
level.scenery.look = { wetness: 0.62, shine: 170, shade: [0.86, 1, 0.94], light: [1.04, 1.03, 0.94] };
level.scenery.weather = 'drizzle';
level.scenery.bed = 'street';
level.scenery.middle = {
  art: ['apartments', 'hotel', 'cinema', 'police-station', 'pharmacy'],
  height: 1750,
  step: 1250,
};
level.scenery.front = {
  art: [
    ['weeds', 900, 560],
    ['weeds', 1150, 760],
  ],
  step: 3600,
};

/** Low obstacles can be cleared with a running jump. */
const barricade = (x) => solidProp('barricade', x, 190, { isLow: true });
const barrels = (x) => solidProp('barrels', x, 200, { isLow: true });

function lamp(x, { lit = true, hasLever = false, onLine3 = false } = {}) {
  // `power` is how bright it burns right now, from 0 to 1.
  level.lamps.push({ x, power: lit ? 1 : 0, lit, startsLit: lit, hasLever, onLine3, justLit: false });
}

const dumpster = (x) => hidingSpot('dumpster', x, 480, 295);
const lampHeap = (x) => hidingSpot('lamp-heap', x, 500, 668);
const bush = (x) => hidingSpot('bush', x, 470, 339);

// ---------------------------------------------------------------- 1. Last stop
building('police-station', -2700);
building('apartments', -900);
prop('bus-stop', 560, 900);
building('grocery', 1500);
prop('notice-board', 1150, 620);
barricade(2500);
building('hotel', 3100);
solidProp('truck', 4500, 860);
building('cinema', 5500);
lamp(6900);

// ---------------------------------------------------------------- 2. Rooftops and the first gate
export const GATE_1 = 14700;
building('pharmacy', 7700);
ladder(7700, ROOF, 1);
building('hotel', 9600);
ladder(building('cinema', 11390), ROOF, -1);
lamp(9350);
lamp(10950);
lamp(12650);
dumpster(10560);
bush(13420);
prop('fuse-box', 13900, 640);

// ---------------------------------------------------------------- 3. Blackout market
export const GATE_2 = 25500;
lamp(15650, { lit: false, hasLever: true });
building('police-station', 15800);
export const DIARY_X = 16400;
prop('notice-board', DIARY_X, 620);
dumpster(17580);
building('grocery', 17900);
lamp(18250, { lit: false, hasLever: true });
export const BOOTH_X = 18820;
prop('phone-booth', BOOTH_X, 900);
bush(19480);
building('apartments', 19700);
lamp(20600, { lit: false, hasLever: true });
dumpster(21150);
ladder(building('pharmacy', 21450), ROOF, -1);
bush(23300);
lamp(23050, { lit: false, hasLever: true });
building('hotel', 23700);

// ---------------------------------------------------------------- 4. The tram yard
export const YARD = GATE_2 + 700;
// A patrol must turn back at least 1000 units away from a hiding spot, or she runs out of breath.
building('tram-depot', YARD - 250, 1400, false);
dumpster(YARD + 1050);
solidProp('tram', YARD + 3100, 1000);
building('cinema', YARD + 3900, ROOF, false);
lampHeap(YARD + 4750);
prop('phone-booth', YARD + 6150, 900);
building('tram-depot', YARD + 6500, 1400, false);
dumpster(YARD + 7150);
solidProp('tram', YARD + 9300, 1000);
building('apartments', YARD + 10300, ROOF, false);
bush(YARD + 10850);

// ---------------------------------------------------------------- 5. Line 3
// The gate opens while the three lamps of the line are lit. The first lamp is not on the line: it is bait.
export const LINE_3 = YARD + 12400;
prop('notice-board', LINE_3 + 250, 620);
lamp(LINE_3 + 700, { lit: false, hasLever: true });
building('hotel', LINE_3 + 1100, ROOF, false);
bush(LINE_3 + 1900);
lamp(LINE_3 + 2700, { lit: false, hasLever: true, onLine3: true });
building('grocery', LINE_3 + 3400, ROOF, false);
barricade(LINE_3 + 3750);
lamp(LINE_3 + 4900, { lit: false, hasLever: true, onLine3: true });
dumpster(LINE_3 + 5700);
building('pharmacy', LINE_3 + 5800, ROOF, false);
prop('handcart', LINE_3 + 6450, 640);
lamp(LINE_3 + 7100, { lit: false, hasLever: true, onLine3: true });
export const PANEL_X = LINE_3 + 7750;
prop('fuse-box', PANEL_X, 640);
export const GATE_3 = LINE_3 + 8700;

// ---------------------------------------------------------------- 6. The sunken street
export const SUNKEN_STREET = GATE_3 + 700;
building('apartments', SUNKEN_STREET);
ladder(SUNKEN_STREET, ROOF, 1);
pits.push([SUNKEN_STREET + 1250, SUNKEN_STREET + 8900]);
building('grocery', SUNKEN_STREET + 1780);
building('hotel', SUNKEN_STREET + 3880, HIGH_ROOF);
building('cinema', SUNKEN_STREET + 5960);
ladder(building('pharmacy', SUNKEN_STREET + 8200), ROOF, -1);
solidProp('crates', SUNKEN_STREET + 2665, 430, { base: ROOF });

// ---------------------------------------------------------------- 7. The chase
export const CHASE = SUNKEN_STREET + 10900;
export const LEVEL_END = CHASE + 23300;
{
  const order = ['police-station', 'apartments', 'grocery', 'cinema', 'hotel', 'pharmacy'];
  const pit = [CHASE + 14300, CHASE + 15100];
  lamp(CHASE - 900);
  for (let i = 0, x = CHASE - 300; x < CHASE + 23500; i++) {
    const art = order[i % order.length];
    const end = x + ROOF * FACADE_RATIO[art];
    const next = end + 260 + ((i * 137) % 500);
    if (end <= pit[0] - 150 || x >= pit[1] + 200) building(art, x, ROOF, false);
    const lampX = next - 120;
    if (i % 2 && (lampX <= pit[0] - 400 || lampX >= pit[1] + 200)) lamp(lampX);
    x = next;
  }
  barricade(CHASE + 2600);
  barrels(CHASE + 5100);
  barricade(CHASE + 7300);
  barrels(CHASE + 9500);
  barricade(CHASE + 12000);
  pits.push(pit);
  barrels(CHASE + 17300);
  barricade(CHASE + 19700);
}
prop('cemetery-gate', LEVEL_END, 1500);

// Things people left behind. They are behind her and block nothing.
for (const [art, height, places] of [
  ['utility-pole', 1300, [3050, 8960]],
  ['bicycle', 400, [12310, LINE_3 + 3160, CHASE + 3700]],
  ['rubble', 300, [11790, YARD + 6600, CHASE + 11200, CHASE + 18580]],
  ['bench', 370, [-100, 8400, CHASE + 8400]],
  ['street-clock', 1000, [7480, SUNKEN_STREET + 9790]],
  ['baby-carriage', 440, [5680, CHASE + 900]],
  [
    'weeds',
    400,
    [-250, 2890, 5650, 7480, 12510, 17120, 21610, YARD + 1960, YARD + 6280, LINE_3 + 3250, CHASE + 15700],
  ],
  ['suitcases', 330, [-590, 6500, CHASE + 13100]],
  ['mailbox', 480, [19180, YARD + 5490, LINE_3 + 2520]],
  ['hydrant', 290, [3660, 11250, LINE_3 + 1200, CHASE + 10640]],
])
  for (const x of places) prop(art, x, height, { isBackdrop: true });

level.crows = [
  { x: 1130, height: 590 },
  { x: 4700, height: 860 },
  { x: 8340, height: 330 },
  { x: 9900, height: ROOF },
  { x: 10120, height: ROOF },
  { x: 14100, height: 0 },
  { x: YARD + 3200, height: 920 },
  { x: YARD + 8700, height: 0 },
  { x: LINE_3 + 230, height: 590 },
  { x: SUNKEN_STREET + 2250, height: ROOF },
  { x: SUNKEN_STREET + 7000, height: ROOF },
];

level.darkZones = [
  [GATE_1 + 600, GATE_2 - 200],
  [LINE_3 - 250, GATE_3 - 300],
];

// Signs the lamplighters left for each other.
mark('warning', 1920);
mark('hide', 9970, 'hoarding', 0.8);
mark('lure', 20080);
mark('key', 22240);
mark('breath', 24060);
mark('two', YARD + 420);
mark('line', LINE_3 - 670, 'wide-hoarding', 0.85);
mark('twelve', CHASE + 20, 'wide-hoarding');

// In the gaps between buildings, and one on a roof.
level.watchers = [
  { x: 5270, height: 0 },
  { x: 13330, height: 0 },
  { x: YARD + 5900, height: 0 },
  { x: LINE_3 + 5250, height: 0 },
  { x: SUNKEN_STREET + 6650, height: ROOF },
];

level.exit = { x: LEVEL_END, isArch: true };
level.maxX = LEVEL_END + 2600;

export const line3Lamps = level.lamps.filter((l) => l.onLine3);
/** The cable that joins the three lamps to the panel. */
level.cable = { lamps: line3Lamps, panelX: PANEL_X };
