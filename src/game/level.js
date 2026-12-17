/**
 * Units: the heroine is 650 units tall. x grows to the right, y grows DOWN, and the ground is y = 0,
 * so a rooftop of height h sits at y = -h.
 */

const PIT_DEPTH = 4000;
/** How far past an edge she still stands on it. */
export const FOOTING = 45;

export const isPit = (floor) => floor >= PIT_DEPTH;

/**
 * What the chalk signs are drawn on. `middle` is the height of the empty part of the board, measured from its
 * foot, `shift` how far it is from the center, and `size` the height of a sign that fits in it.
 */
const BOARDS = {
  hoarding: { height: 680, middle: 400, shift: 22, size: 330 },
  'wide-hoarding': { height: 620, middle: 388, size: 290 },
  slate: { height: 620, middle: 272, size: 330 },
  canvas: { height: 560, middle: 262, size: 290 },
};

/** What a level is made of. Level files fill one of these with its builder functions. */
export class Level {
  /** @type {{art:string,x:number,width:number,height:number}[]} */
  buildings = [];
  /** @type {{x0:number,x1:number,top:number,bottom:number,isRoof?:boolean,isLow?:boolean}[]} */
  solids = [];
  ladders = [];
  /** `inFront` props are drawn over the characters, and `isSolid` ones hold her. */
  props = [];
  lamps = [];
  hidingSpots = [];
  /** Where passing by saves the game, besides the checkpoints of the story. @type {number[]} */
  rests = [];
  /** [start, end] of the holes in the ground. */
  pits = [];
  /** Places so dark that she sees almost nothing without the phone light. */
  darkZones = [];
  /** Chalk signs. Only the phone light shows them. */
  marks = [];
  /** Harmless figures that stare, and vanish when the light touches them. */
  watchers = [];
  /** Crows resting on things. They fly away when she comes close. `height` is that of their feet. */
  crows = [];
  /** Wet ground or deep snow: she cannot run on it. */
  mud = [];
  /** Frozen ground: she slides on it. */
  ice = [];

  /**
   * The way out, where the level ends: `x`, and either `isArch`, a gate in the open that she runs through, or a
   * doorway that she goes into, with the colors of its `light` and `glow`. `isHeld`: somebody keeps it open.
   * @type {{x:number, isArch?:boolean, isHeld?:boolean, light?:string, glow?:string, hasSnow?:boolean}|null}
   */
  exit = null;

  minX = -600;
  maxX = 0;
  /**
   * Art of the layers behind the street, and the colour of the fog between them. `middle` is a row of shapes
   * lost in the fog, and `front` things close to the lens as [art, height, how far below the screen]. `look` is the finishing
   * touch: how wet the ground is, how deep it shines, and the colour of its shadows and lights. `bed` is the
   * sound of the place. `clumps` are the details that gather at the foot of things, and `air` what
   * the place does to the colours of everything in it.
   */
  scenery = {
    sky: 'sky',
    far: 'houses',
    ground: 'ground',
    fog: '#8cc48f',
    look: null,
    weather: null,
    bed: null,
  };

  /**
   * @param {Record<string, number>} facades width divided by height of each building
   * @param {Record<string, {ratio:number, steps:number[][]}>} shapes collision of the solid props, traced
   *   from the art (see tools/silhouette.py). `steps` are [left, right, top] as fractions of the drawing.
   */
  constructor(facades, shapes) {
    this.facades = facades;
    this.shapes = shapes;
  }

  building = (art, x, height, walkable = true) => {
    const width = height * this.facades[art];
    this.buildings.push({ art, x, width, height });
    if (walkable) this.solids.push({ x0: x, x1: x + width, top: height, bottom: height - 60, isRoof: true });
    return x + width;
  };

  prop = (art, x, height, options = {}) => {
    this.props.push({ art, x, height, base: 0, inFront: false, ...options });
  };

  solidProp = (art, x, height, { base = 0, isLow = false } = {}) => {
    const { ratio, steps } = this.shapes[art];
    const width = height * ratio;
    this.prop(art, x, height, { base, isSolid: true });
    for (const [left, right, top] of steps) {
      this.solids.push({
        x0: x - width / 2 + left * width,
        x1: x - width / 2 + right * width,
        top: base + top * height,
        bottom: base,
        isLow,
      });
    }
  };

  /**
   * Something to crouch behind. `half` is half the width of its drawing. Touching it is enough to hide: she
   * moves in until nothing of her shows (see `cover`).
   */
  hidingSpot = (art, x, height, half) => {
    this.hidingSpots.push({ x, radius: half + 70, cover: half * 0.55 });
    this.prop(art, x, height, { inFront: true });
  };

  /** Stands against the facade, next to a corner. `side` is 1 at a left corner and -1 at a right one. */
  ladder = (corner, height, side) => {
    this.ladders.push({ x: corner + side * 130, height });
  };

  /** A chalk sign, with the board it is drawn on. */
  mark = (art, x, board = 'hoarding', scale = 1) => {
    const { height, shift = 0, middle, size } = BOARDS[board];
    this.prop(board, x, height * scale, { isBackdrop: true, isBoard: true });
    this.marks.push({
      art: `mark-${art}`,
      x: x + shift * scale,
      height: middle * scale,
      size: size * scale,
    });
  };

  /** True on the ground of a dark zone. Rooftops get the moon. */
  isDark(x, y) {
    return y > -1200 && this.darkZones.some(([start, end]) => x > start && x < end);
  }

  isMuddy(x, y) {
    return y === 0 && this.mud.some(([start, end]) => x > start && x < end);
  }

  /** True on ice, where she cannot stop at once. */
  isSlippery(x, y) {
    return y === 0 && this.ice.some(([start, end]) => x > start && x < end);
  }

  /** True when something tall enough to cover a person standing at height `-y` is between two points. */
  isCovered(x0, x1, y) {
    const left = Math.min(x0, x1);
    const right = Math.max(x0, x1);
    return this.solids.some(
      (s) => !s.isRoof && s.x0 > left && s.x1 < right && s.bottom === 0 && s.top + y >= 600,
    );
  }

  /** The y of the highest floor at or below a point. Use `isPit` to know if there is none. */
  floorAt(x, y) {
    let floor = this.pits.some(([start, end]) => x > start + 20 && x < end - 20) ? PIT_DEPTH : 0;
    for (const solid of this.solids) {
      if (x > solid.x0 - FOOTING && x < solid.x1 + FOOTING && y <= -solid.top + 3 && -solid.top < floor)
        floor = -solid.top;
    }
    return floor;
  }
}
