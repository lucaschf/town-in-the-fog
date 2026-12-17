/**
 * Level 1: the town in the fog.
 *
 * Units: the heroine is 650 units tall. x grows to the right, y grows DOWN, and the street is y = 0,
 * so a rooftop of height h sits at y = -h.
 */

// Rooftop heights line up with the ladder rungs: 314 + 73.5 * n.
export const ROOF = 2004.5;
export const HIGH_ROOF = 2298.5;

/** Facade width divided by height, taken from the art. */
const FACADE_RATIO = {
  pharmacy: 0.6944,
  hotel: 0.5675,
  cinema: 0.7719,
  grocery: 0.6964,
  apartments: 0.5698,
  'police-station': 0.7755,
};

/**
 * Collision shapes traced from the art silhouettes (see tools/silhouette.py).
 * `steps` are [left, right, top] as fractions of the drawing.
 */
const SHAPES = {
  truck: {
    ratio: 513 / 271,
    steps: [
      [0.05, 0.255, 0.63],
      [0.255, 0.435, 0.895],
      [0.435, 0.995, 1],
    ],
  },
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

const PIT_DEPTH = 4000;

const buildings = [];
/** @type {{x0:number,x1:number,top:number,bottom:number,isRoof?:boolean,isLow?:boolean}[]} */
const solids = [];
const ladders = [];
const props = [];
const lamps = [];
const hidingSpots = [];
const pits = [];

function building(art, x, height = ROOF, walkable = true) {
  const width = height * FACADE_RATIO[art];
  buildings.push({ art, x, width, height });
  if (walkable) solids.push({ x0: x, x1: x + width, top: height, bottom: height - 60, isRoof: true });
  return x + width;
}

function prop(art, x, height, options = {}) {
  props.push({ art, x, height, base: 0, inFront: false, ...options });
}

function solidProp(art, x, height, { base = 0, isLow = false } = {}) {
  const { ratio, steps } = SHAPES[art];
  const width = height * ratio;
  prop(art, x, height, { base });
  for (const [left, right, top] of steps) {
    solids.push({
      x0: x - width / 2 + left * width,
      x1: x - width / 2 + right * width,
      top: base + top * height,
      bottom: base,
      isLow,
    });
  }
}

/** Low obstacles can be cleared with a running jump. */
const barricade = (x) => solidProp('barricade', x, 190, { isLow: true });
const barrels = (x) => solidProp('barrels', x, 200, { isLow: true });

function lamp(x, { lit = true, hasLever = false } = {}) {
  lamps.push({ x, lit, startsLit: lit, hasLever, justLit: false });
}

function hidingSpot(art, x, height, radius) {
  hidingSpots.push({ x, radius });
  prop(art, x, height, { inFront: true });
}
const dumpster = (x) => hidingSpot('dumpster', x, 480, 300);
const bush = (x) => hidingSpot('bush', x, 470, 270);

/** `facing` is the way the heroine looks while climbing: 1 climbs a left edge, -1 a right edge. */
function ladder(edge, height, facing) {
  ladders.push({ edge, height, facing, x: edge - facing * 45, center: edge + facing * 60 });
}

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
dumpster(10300);
bush(13420);
prop('fuse-box', 13900, 640);

// ---------------------------------------------------------------- 3. Blackout market
export const GATE_2 = 25500;
prop('notice-board', 15250, 620);
lamp(15650, { lit: false, hasLever: true });
building('police-station', 15800);
dumpster(17580);
building('grocery', 17900);
lamp(18250, { lit: false, hasLever: true });
prop('phone-booth', 18600, 900);
bush(19480);
building('apartments', 19700);
lamp(20600, { lit: false, hasLever: true });
dumpster(21150);
ladder(building('pharmacy', 21450), ROOF, -1);
bush(23300);
lamp(23050, { lit: false, hasLever: true });
building('hotel', 23700);

// ---------------------------------------------------------------- 4. The sunken street
export const SUNKEN_STREET = 26200;
building('apartments', SUNKEN_STREET);
ladder(SUNKEN_STREET, ROOF, 1);
pits.push([SUNKEN_STREET + 1250, SUNKEN_STREET + 8900]);
building('grocery', SUNKEN_STREET + 1780);
building('hotel', SUNKEN_STREET + 3880, HIGH_ROOF);
building('cinema', SUNKEN_STREET + 5960);
ladder(building('pharmacy', SUNKEN_STREET + 8200), ROOF, -1);
solidProp('crates', SUNKEN_STREET + 2665, 430, { base: ROOF });

// ---------------------------------------------------------------- 5. The chase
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

export const level = {
  buildings,
  solids,
  ladders,
  props,
  lamps,
  hidingSpots,
  pits,
  minX: -600,
  maxX: LEVEL_END + 700,
};

/** The y of the highest floor at or below a point. Returns PIT_DEPTH over a pit. */
export function floorAt(x, y) {
  let floor = pits.some(([start, end]) => x > start + 20 && x < end - 20) ? PIT_DEPTH : 0;
  for (const solid of solids) {
    if (x > solid.x0 - 25 && x < solid.x1 + 25 && y <= -solid.top + 3 && -solid.top < floor)
      floor = -solid.top;
  }
  return floor;
}
export const isPit = (floor) => floor >= PIT_DEPTH;
