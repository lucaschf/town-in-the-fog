import { RUNG } from '../game/heroine.js';
import { CLOCK_PERIOD } from '../game/mansion/mansion.js';
import { isPit } from '../game/level.js';
import { PRINT_LIFE } from '../game/village/village.js';
import { clamp, smoothstep } from '../game/math.js';
import { heroineFrames, housekeeperFrames, mournerFrames, postmanFrames, snufferFrames } from './assets.js';
import { Ambience } from './ambience.js';
import { BEAM_ORIGIN, createGeneratedTextures } from './generated-textures.js';
import { rgb } from './gl.js';

const { exp, max, min, round, sin } = Math;

const INDOORS = rgb('#03100f');
const BLACK = rgb('#010607');
const MOONLIGHT = [0.82, 1, 0.6];
/** The ladder art holds six rungs. The first rung of every ladder is at this height. */
/** Things that block nothing are a bit darker than the ones that do, so the way ahead stays easy to read. */
const BACKDROP = [0.62, 0.7, 0.68];

/** How much the wind moves each thing, as a part of its width. Negative: it hangs from the top. */
const LEAN = {
  weeds: 0.05,
  reeds: 0.07,
  bush: 0.018,
  'dead-tree': 0.006,
  'dead-tree-2': 0.008,
  'snow-pine': 0.007,
  wreath: 0.012,
  chandelier: -0.035,
  'utility-pole': 0.006,
};
const WINDOW_LIGHT = [0.42, 0.78, 0.74];

/**
 * How far into the floor things stand, in units. The floor is seen a little from above, so what is closer to
 * the viewer stands lower on the screen. It is only a matter of drawing: the rules know nothing about it.
 */
const DEPTH = { backdrop: 8, prop: 16, figure: 30, front: 38 };
const NO_LAMP = { x: 0, y: -1, strength: 0, color: [0, 0, 0] };
const LAMPLIGHT = rgb('#dfe07a');
const FIRELIGHT = rgb('#ffa04a');
const PHONELIGHT = rgb('#a8f4ee');
/** What each place does to the things in it, unless its `scenery.air` says otherwise. */
const AIR = { ambient: [0.84, 0.97, 0.88], bounce: [0.1, 0.2, 0.16], mist: '#1d4a40' };

const LADDER_RUNGS = 6;
const LADDER_WIDTH = 168;
const FIRST_RUNG = 43.5;
const WATCHER = [0.16, 0.2, 0.2];
const EYES = rgb('#cfe0a8');
/** How much of the full resolution each choice in the menu draws. `auto` starts at 1 and goes down if it must. */
const QUALITIES = { high: 1, medium: 0.75, low: 0.55 };
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Units per pixel of the mourner art. */
const MOURNER_SCALE = 0.95;
const HOUSEKEEPER_SCALE = 0.82;
const POSTMAN_SCALE = 0.84;
const PRINT = [0.03, 0.11, 0.17];
const FROST = rgb('#d4eef2');
const WHITEOUT = rgb('#8fb0b8');
const AVALANCHE_HEIGHT = 2300;
const SOUND = rgb('#9fe8dc');
const CHIME = rgb('#d8b45a');
/** Where the windows are in each room, and how wide: fractions of its width. */
const WINDOWS = { 'room-hall': [0.302, 0.703], 'room-dining': [0.16], 'room-library': [0.5] };
const WATER = rgb('#0c2a27');
const WATER_LIGHT = rgb('#7fb6a0');
/** Where the candles are on a rack: [x, height]. */
const FLAMES = [
  [-105, 478],
  [-55, 496],
  [0, 480],
  [50, 500],
  [100, 480],
  [-105, 318],
  [-50, 336],
  [5, 318],
  [60, 330],
  [105, 316],
  [-100, 160],
  [-45, 182],
  [10, 160],
  [60, 176],
  [105, 160],
];
const CHALK = rgb('#c9fff0');
const CABLE_LIGHT = rgb('#8f8062');
/** Height of the pick-ups, in units. */
const ITEM_SIZE = { crank: 120, fuse: 130, key: 145, note: 120 };

/** Units per pixel of the Snuffer art. */
const SNUFFER_SCALE = 1.45;
const GATE_HEIGHT = 1000;
/** Where the lantern hangs, measured from `lamp.x` on the street. */
const LANTERN = { x: 289, y: -826 + DEPTH.prop };
const CABLE_HEIGHT = 1060;

/** Same number for the same input, from 0 to 1. */
const random = (n) => {
  const x = sin(n * 91.7 + 47.3) * 43758.5453;
  return x - Math.floor(x);
};

/** Chooses where the ground details go: some by the foot of each thing, and a few along the way. */
function placeClumps(level, textures) {
  const { clumps } = level.scenery;
  const gaps = [
    ...level.pits,
    ...(level.decks ?? []),
    ...(level.rugs ?? []),
    ...(level.glass ?? []),
    ...level.ice,
  ];
  const isFree = (x, margin) => gaps.every(([start, end]) => x < start - margin || x > end + margin);
  const placed = [];
  const add = (x, height, isFront, seed) => {
    const art = clumps[Math.floor(random(seed) * clumps.length)];
    const half = (height * textures[art].width) / textures[art].height / 2;
    if (isFree(x, half * 0.8)) placed.push({ art, x, height, isFront, flip: random(seed + 0.5) < 0.5 });
  };
  for (const { art, x, height, base, stretch = 1 } of level.props) {
    const texture = textures[art];
    if (base > 0 || !texture || height < 250) continue;
    const half = ((height * texture.width) / texture.height / 2) * stretch;
    if (random(x) < 0.85) add(x - half * (0.5 + 0.4 * random(x + 1)), 70 + 45 * random(x + 2), false, x + 3);
    if (random(x + 4) < 0.6)
      add(x + half * (0.45 + 0.5 * random(x + 5)), 60 + 40 * random(x + 6), false, x + 7);
  }
  for (const { x, width } of level.buildings) {
    add(x + 40 + 60 * random(x + 8), 80 + 40 * random(x + 9), false, x + 10);
    add(x + width - 40 - 60 * random(x + 11), 80 + 40 * random(x + 12), false, x + 13);
  }
  for (let x = level.minX; x < level.maxX; x += 900)
    add(x + 700 * random(x + 14), 48 + 26 * random(x + 15), true, x + 16);
  return placed;
}

export class Renderer {
  /** @param {import('./gl.js').Gl} gl */
  constructor(gl, assets) {
    this.gl = gl;
    this.assets = assets;
    this.shapes = createGeneratedTextures(gl);
    this.ambience = new Ambience(this);
    this.time = 0;
    this.camera = { x: 0, y: 0 };
    this.ambient = 0.5;
    this.trauma = 0;
    /** Lowered when the machine cannot keep up. */
    this.quality = 1;
    this.isQualityFixed = false;
    this.canShake = true;
    /** The brightness the player chose. Below 1 the dark parts open up. */
    this.gamma = 1;
    this.resize();
  }

  // ------------------------------------------------------------------ view

  resize() {
    this.pixelRatio = min(window.devicePixelRatio || 1, 2, 2160 / window.innerHeight) * this.quality;
    const width = max(2, round(window.innerWidth * this.pixelRatio));
    const height = max(2, round(window.innerHeight * this.pixelRatio));
    this.gl.resize(width, height);
    this.width = width;
    this.height = height;
    /** Pixels per unit. The heroine takes 28% of the screen height. */
    this.scale = min(height * 0.28, width * 0.4) / 650;
    this.horizon = round(height * 0.83);
  }

  /** @param {{quality:string, brightness:number, shake:boolean}} settings */
  applySettings({ quality, brightness, shake }) {
    this.canShake = shake;
    this.gamma = 2 ** ((50 - brightness) / 75);
    const fixed = QUALITIES[quality];
    const isChanged = this.isQualityFixed !== Boolean(fixed) || (fixed && fixed !== this.quality);
    if (!isChanged) return;
    this.isQualityFixed = Boolean(fixed);
    this.quality = fixed ?? 1;
    this.resize();
  }

  lowerQuality() {
    if (this.isQualityFixed || this.quality <= 0.55) return;
    this.quality *= 0.85;
    this.resize();
  }

  screenX(x) {
    return x * this.scale - this.camera.x;
  }

  screenY(y) {
    return this.streetY + y * this.scale;
  }

  isVisible(x, width) {
    return this.screenX(x + width) > -40 && this.screenX(x) < this.width + 40;
  }

  moveCamera(dt, game, { cut = false } = {}) {
    const { heroine, chaser, level } = game;
    const { camera, scale, width } = this;
    const staring = chaser?.state === 'stare' && chaser.stateTime < 1.05;
    const targetX = staring
      ? (heroine.x - 620) * scale - width * 0.5
      : heroine.x * scale - width * 0.5 + heroine.vx * scale * 0.42 + heroine.facing * width * 0.04;
    const targetY = -heroine.cameraY * 0.9 * scale;
    if (cut) {
      this.cutLight = true;
      camera.x = targetX;
      camera.y = targetY;
    }
    camera.x += (targetX - camera.x) * (1 - exp(-dt * (staring ? 4 : 5)));
    camera.x = max((level.minX - 300) * scale, min(camera.x, (level.maxX + 200) * scale - width));
    camera.y += (targetY - camera.y) * (1 - exp(-dt * 6));
  }

  /** Fixed shot used behind the title screen. */
  frameTitle() {
    this.camera.x = 1500 * this.scale - this.width * 0.5;
    this.camera.y = 0;
  }

  // ------------------------------------------------------------------ helpers

  rect(x, y, width, height, tint, opacity = 1) {
    this.gl.image(this.shapes.pixel, x, y, width, height, { tint, opacity });
  }

  /** The lights that fall on things this frame: lamps, candles, fires and the phone. */
  findLights(game) {
    const lights = [];
    for (const lamp of this.level.lamps)
      if (lamp.lit && this.isVisible(lamp.x - 1500, 3600))
        lights.push({ x: lamp.x + LANTERN.x, y: LANTERN.y, reach: 1500, power: 1, color: LAMPLIGHT });
    for (const { x, power } of this.burningCandles(game))
      lights.push({ x, y: -330, reach: 1150, power, color: FIRELIGHT });
    for (const { x, power } of this.burningFires(game))
      lights.push({ x, y: -330, reach: 1300, power: power * 1.15, color: FIRELIGHT });
    const { heroine } = game;
    if (game.lightOn && !game.handsBusy && !heroine.action && heroine.mode !== 'crouch')
      lights.push({
        x: heroine.x + heroine.drawFacing * 90,
        y: heroine.y - 400,
        reach: 1500,
        power: 0.5 * this.phonePower(game),
        color: PHONELIGHT,
        // It only goes where she points it.
        facing: heroine.drawFacing,
      });
    return lights;
  }

  /** The light that matters most at a point: where it comes from, and how strong it is there. */
  lampAt(x, y, isHeroine = false) {
    let best = NO_LAMP;
    for (const light of this.lights) {
      if (light.facing && (isHeroine || (x - light.x) * light.facing < 0)) continue;
      const dx = light.x - x;
      const dy = light.y - y;
      const distance = Math.hypot(dx, dy);
      // A lamp does not light itself.
      if (distance < 90 && !isHeroine) continue;
      const strength = min(0.85, light.power * max(0, 1 - distance / light.reach) ** 1.4);
      if (strength <= best.strength) continue;
      // Right next to a light it comes from everywhere.
      const soft = max(distance, 160);
      best = { x: dx / soft, y: dy / soft, strength, color: light.color };
    }
    return best;
  }

  /** Colours that put a thing in its surroundings. `mirrored` is for drawings that look to the left. */
  airAt(x, y, { mist = 0.16, mirrored = false, isHeroine = false } = {}) {
    const { ambient, bounce, mist: mistColor } = { ...AIR, ...this.level.scenery.air };
    const lamp = this.lampAt(x, y, isHeroine);
    return {
      ambient,
      bounce,
      mist: [...rgb(mistColor), mist],
      lamp: [mirrored ? -lamp.x : lamp.x, lamp.y, lamp.strength],
      lampColor: lamp.color,
    };
  }

  /**
   * The shadow on the ground, towards the viewer, and the one on the wall behind. `box` is the drawing on the
   * screen, as [left, top, width, height], with its foot on the ground.
   */
  castShadows(texture, box, uv, x, { strength = 1, onGround = true } = {}) {
    const { gl, scale } = this;
    const [left, top, width, height] = box;
    const foot = top + height;
    const lamp = this.lampAt(x, -300);
    // Without a lamp, the moon is high on the right.
    const from = lamp.strength > 0.08 ? lamp.x : 0.55;
    const opacity = strength * (0.42 + 0.3 * lamp.strength);
    const length = min(height * 0.2, 74 * scale);
    {
      const shift = (from > 0 ? -1 : 1) * min(46 * scale, 16 * scale + width * 0.06);
      for (const wall of this.level.buildings) {
        const wallLeft = this.screenX(wall.x);
        const wallWidth = wall.width * scale;
        if (wallLeft > left + width + 60 * scale || wallLeft + wallWidth < left - 60 * scale) continue;
        const wallTop = this.screenY(-wall.height) + 60 * scale;
        gl.clip(wallLeft, wallTop, wallWidth, this.streetY - wallTop);
        gl.shadow(texture, [left + shift, top + 10 * scale, width, height], uv, {
          color: BLACK,
          opacity: opacity * 0.9,
          blur: 2.5,
        });
        gl.unclip();
      }
    }
    if (!onGround) return;
    gl.shadow(texture, [left, foot - 5 * scale, width, length], [uv[0], uv[3], uv[2], uv[1]], {
      color: BLACK,
      opacity: opacity * 1.15,
      skew: -from * length * 1.7,
      fade: 0.8,
      blur: 2,
    });
  }

  /** Draws art standing on `y`, centered on `x`, `height` units tall. */
  art(name, x, height, y = 0, tint = undefined, stretch = 1, depth = DEPTH.prop) {
    const texture = this.assets.art[name];
    const width = ((height * texture.width) / texture.height) * stretch;
    if (!this.isVisible(x - width / 2, width)) return;
    const { scale } = this;
    const left = this.screenX(x - width / 2);
    // What stands on the ground stands a little way into it.
    const isGrounded = y === 0;
    const top = this.screenY(isGrounded ? depth : y) - height * scale;
    const isBackdrop = Boolean(tint);
    if (isGrounded)
      this.castShadows(texture, [left, top, width * scale, height * scale], [0, 0, 1, 1], x, {
        strength: isBackdrop ? 0.7 : 1,
      });
    const lean = REDUCED_MOTION ? 0 : (LEAN[name] ?? 0) * this.gust(x);
    const margin = width * Math.abs(lean) * 1.5;
    const u = margin / width;
    const rim = max(2.4 * scale, this.pixelRatio);
    this.gl.creature(
      texture,
      [left - margin * scale, top, (width + 2 * margin) * scale, height * scale],
      [-u, 0, 1 + u, 1],
      {
        pixel: [rim / (width * scale), rim / (height * scale)],
        rimColor: this.level.scenery.isIndoors ? WINDOW_LIGHT : this.moonlight,
        rimAmount: tint ? 0.16 : 0.3,
        // Neighbours do not move together.
        time: this.time + x * 0.013,
        tint,
        lean,
        air: this.airAt(x, y - height * 0.5, { mist: isBackdrop ? 0.34 : 0.16 }),
      },
    );
  }

  /** The wind comes and goes. Inside the house it is only a draught. */
  gust(x) {
    const wave = sin(this.time * 0.37 + x * 0.0002) + 0.6 * sin(this.time * 0.83 + x * 0.0005);
    return this.level.scenery.isIndoors ? 0.7 : 0.75 + 0.45 * wave;
  }

  /** Draws a creature with the moonlight on its edges. `size` is pixels per texture pixel. */
  creature(texture, left, top, size, dir, { tint, opacity = 1, sway = 0, isGrounded = true } = {}) {
    const { width, height } = texture;
    const x = (left + (width * size) / 2 + this.camera.x) / this.scale;
    const y = (top + (height * size) / 2 - this.streetY) / this.scale;
    if (isGrounded)
      this.castShadows(
        texture,
        [left, top, width * size, height * size],
        dir > 0 ? [0, 0, 1, 1] : [1, 0, 0, 1],
        x,
        { strength: opacity },
      );
    // The quad is wider than the drawing so the cloth has room to move.
    const margin = width * (0.02 + sway * 1.6);
    const u = margin / width;
    const rim = max(2.6 * this.scale, this.pixelRatio) / size;
    this.gl.creature(
      texture,
      [left - margin * size, top, (width + 2 * margin) * size, height * size],
      dir > 0 ? [-u, 0, 1 + u, 1] : [1 + u, 0, -u, 1],
      {
        pixel: [(rim / width) * dir, rim / height],
        rimColor: this.moonlight,
        time: this.time,
        tint,
        opacity,
        sway,
        air: this.airAt(x, y, { mirrored: dir < 0 }),
      },
    );
  }

  /** Soft dark patch that puts a thing on the ground instead of in front of it. */
  groundShadow(x, radius, opacity = 0.5, height = -DEPTH.prop) {
    const { scale } = this;
    this.gl.image(
      this.shapes.halo,
      this.screenX(x - radius * 1.5),
      this.screenY(-height) - 29 * scale,
      radius * 3 * scale,
      58 * scale,
      { tint: BLACK, opacity },
    );
  }

  // ------------------------------------------------------------------ frame

  draw(dt, game) {
    this.dt = dt;
    this.time += dt;
    this.level = game.level;
    this.moonlight = game.level.scenery.moonlight ?? MOONLIGHT;
    this.trauma = max(0, this.trauma - dt * 1.4);
    const shake = REDUCED_MOTION || !this.canShake ? 0 : this.trauma ** 2 * 26 * this.scale;
    const rest = { ...this.camera };
    this.camera.x += shake * sin(this.time * 53);
    this.camera.y += shake * sin(this.time * 41 + 1);
    this.streetY = this.horizon + this.camera.y;
    this.lights = this.findLights(game);
    this.stepStance(dt, game);
    this.gl.beginScene();
    this.drawBackground();
    this.ambience.drawMiddle();
    this.drawWatchers(game);
    this.drawStreet(game);
    this.drawSnuffers(game);
    this.drawMourners(game);
    this.drawHousekeepers(game);
    if (!game.isEnding) this.drawAvalanche(game);
    this.drawPostmen(game);
    this.drawHeroine(game);
    // In the end it covers everything.
    if (game.isEnding) this.drawAvalanche(game);
    this.ambience.drawPuffs(dt, game);
    for (const prop of this.level.props)
      if (prop.inFront) this.art(prop.art, prop.x, prop.height, -prop.base, undefined, 1, DEPTH.front);
    this.drawClumps(true);
    this.gl.endFront();
    if (this.level.hasWater) this.drawWater();
    this.drawFog();
    this.ambience.drawParticles(game);
    this.ambience.drawFront();
    this.drawLighting(dt, game);
    this.drawCaught(game);
    this.finish(game);
    Object.assign(this.camera, rest);
  }

  /** Reflections, glow, colour and grain over the finished scene. */
  finish(game) {
    const { look } = this.level.scenery;
    const { camera, scale, streetY } = this;
    const water = [];
    if (this.level.hasWater)
      for (const [start, end] of this.level.pits)
        if (this.isVisible(start, end - start))
          water.push([this.screenX(start), this.screenX(end), this.screenY(130)]);
    const fear = game.isEnding ? 0 : clamp(1 - game.threatDistance / 900, 0, 1);
    this.gl.finishScene({
      water,
      // The floor shines from where she stands, not from its far edge.
      ground: [streetY + DEPTH.figure * scale, look.shine * scale],
      wetness: look.wetness,
      time: REDUCED_MOTION ? 0 : this.time,
      grain: 0.04,
      unit: scale,
      fringe: REDUCED_MOTION ? 0 : 0.0012 + 0.006 * fear * fear,
      gamma: this.gamma,
      shade: look.shade,
      light: look.light,
      origin: camera.x / scale,
    });
  }

  /** Shakes the camera. 1 is the most. */
  shake(amount) {
    this.trauma = min(1, this.trauma + amount);
  }

  drawBackground() {
    const { assets, camera, gl, height, scale, width } = this;
    if (this.level.scenery.isIndoors) {
      this.rect(0, 0, width, height, INDOORS);
      return;
    }
    const skyHeight = max(height * 1.18, (width * 1.12) / 1.5);
    const skyWidth = skyHeight * 1.5;
    const progress = clamp(camera.x / (this.level.maxX * scale), 0, 1);
    const skyY = -height * 0.06 + camera.y * 0.05 - (skyHeight - height * 1.18) * 0.2;
    const { far, fog, sky } = this.level.scenery;
    gl.image(assets.art[sky], -(skyWidth - width) * progress, skyY, skyWidth, skyHeight);

    const houses = assets.art[far];
    const housesHeight = 2350 * scale;
    const housesWidth = (housesHeight * houses.width) / houses.height;
    const offset = (camera.x * 0.35) / housesWidth;
    const top = this.horizon + camera.y * 0.42 - housesHeight + 30 * scale;
    const bottom = top + housesHeight;
    gl.image(houses, 0, top, width, housesHeight, { uv: [offset, 0, offset + width / housesWidth, 1] });
    gl.image(this.shapes.verticalFade, 0, top + housesHeight * 0.3, width, housesHeight * 0.7, {
      tint: rgb(fog),
      opacity: 0.69,
    });
    if (bottom < height) this.rect(0, bottom - 1, width, height - bottom + 1, rgb(fog));
    this.rect(0, 0, width, height, rgb('#06201f'), 0.5);
  }

  drawStreet(game) {
    const { assets, gl, scale, shapes } = this;
    const { backdrop = BACKDROP } = this.level.scenery;
    for (const b of this.level.buildings) {
      if (!this.isVisible(b.x, b.width)) continue;
      gl.image(
        assets.art[b.art],
        this.screenX(b.x),
        this.screenY(-b.height),
        b.width * scale,
        b.height * scale,
        { tint: b.art === 'column' ? BACKDROP : undefined },
      );
      // Damp and shade gather at the foot of the walls.
      gl.image(shapes.verticalFade, this.screenX(b.x), this.screenY(-420), b.width * scale, 420 * scale, {
        tint: BLACK,
        opacity: 0.6,
      });
      this.ambience.drawWindows(b, game);
    }
    if (this.level.scenery.isIndoors) {
      const ceiling = this.screenY(-this.level.buildings[0].height);
      if (ceiling > 0) this.rect(0, 0, this.width, ceiling + 1, INDOORS);
    }
    this.drawGround();
    this.drawFloorCovers(game);
    // Chalk shines on the boards, so they count as walls.
    for (const { art, x, height, isBoard } of this.level.props)
      if (isBoard) {
        this.groundShadow(x, height * 0.45, 0.75);
        this.art(art, x, height, 0, backdrop, 1, DEPTH.backdrop);
      }
    gl.startFront();
    this.drawPropShadows();
    for (const ladder of this.level.ladders) this.drawLadder(ladder);
    for (const prop of this.level.props)
      if (!prop.inFront && !prop.isBoard)
        this.art(
          prop.art,
          prop.x,
          prop.height,
          -prop.base,
          prop.isBackdrop ? backdrop : undefined,
          prop.stretch,
          prop.isBackdrop ? DEPTH.backdrop : DEPTH.prop,
        );
    this.drawClumps(false);
    for (const gate of game.gates) this.drawGate(gate.x, gate.open);
    if (this.level.cable) this.drawCable(this.level.cable);
    if (game.coffins) this.drawCoffins(game);
    for (const winch of game.winches ?? []) this.drawCrank(winch);
    for (const item of game.items) this.drawItem(item);
    for (const lamp of this.level.lamps) if (this.isVisible(lamp.x - 400, 1200)) this.drawLamp(lamp);
    this.ambience.drawCrows(game);
  }

  /** What lies on the ground and changes her steps: rugs, broken glass, boardwalks and ice. */
  drawFloorCovers(game) {
    const { assets, gl, scale } = this;
    const { decks = [], glass = [], ice, rugs = [] } = this.level;
    for (const [start, end] of ice) if (this.isVisible(start, end - start)) this.drawIce(start, end);
    for (const [art, places, height, sink] of [
      ['rug', rugs, 46, 14],
      ['broken-glass', glass, 74, 10],
      ['boardwalk', decks, 96, 76],
    ]) {
      const texture = assets.art[art];
      const tile = (height * texture.width) / texture.height;
      for (const [start, end] of places) {
        if (!this.isVisible(start, end - start)) continue;
        const draw = (from, to, u0, u1) =>
          gl.image(
            texture,
            this.screenX(from),
            this.screenY(sink - height),
            (to - from) * scale,
            height * scale,
            { uv: [u0, 0, u1, 1] },
          );
        if (art !== 'rug') {
          draw(start, end, 0, Math.max(1, round((end - start) / tile)));
          continue;
        }
        // The fringes stay at the ends, and only the middle repeats.
        const edge = tile * 0.12;
        const middle = tile * 0.76;
        draw(start, start + edge, 0, 0.12);
        const count = Math.max(1, round((end - start - 2 * edge) / middle));
        const step = (end - start - 2 * edge) / count;
        for (let i = 0; i < count; i++)
          draw(start + edge + i * step, start + edge + (i + 1) * step, 0.12, 0.88);
        draw(end - edge, end, 0.88, 1);
      }
    }
  }

  /** A frozen puddle in the snow. */
  drawIce(start, end) {
    const { gl, scale, shapes } = this;
    const x = this.screenX(start);
    const width = (end - start) * scale;
    const edge = 90 * scale;
    const y = this.screenY(-3);
    this.rect(x, y, width, 110 * scale, rgb('#4d8a98'), 0.92);
    this.rect(x, y, width, max(1, 5 * scale), FROST, 0.9);
    gl.image(shapes.verticalFade, x, y, width, 110 * scale, { tint: rgb('#153a46'), opacity: 0.8 });
    for (const side of [x, x + width])
      gl.image(shapes.halo, side - edge, y - 8 * scale, edge * 2, 140 * scale, { tint: FROST, opacity: 0.9 });
    for (let i = 0; i < (end - start) / 170; i++) {
      const at = start + 60 + i * 170 + ((i * 67) % 90);
      const length = 50 + ((i * 41) % 110);
      if (at + length > end - 40) continue;
      this.rect(
        this.screenX(at),
        this.screenY(12 + ((i * 29) % 74)),
        length * scale,
        max(1, 3 * scale),
        FROST,
        0.45,
      );
    }
  }

  /** Snow is never quite dark. Drawn over the darkness, with additive blending, where nothing covers it. */
  drawSnowGlow() {
    const { assets, camera, gl, scale, streetY, width } = this;
    const { decks, ice, pits, scenery } = this.level;
    const ground = assets.art[scenery.ground];
    const tile = ground.width * 2.2 * scale;
    const gaps = [...decks, ...ice, ...pits].sort((a, b) => a[0] - b[0]);
    let from = -Infinity;
    for (const [start, end] of [...gaps, [Infinity, Infinity]]) {
      const left = max(0, this.screenX(from));
      const right = min(width, this.screenX(start));
      if (right > left)
        gl.image(ground, left, streetY - 26 * 2.2 * scale, right - left, 76 * 2.2 * scale, {
          uv: [(left + camera.x) / tile, 0, (right + camera.x) / tile, 76 / ground.height],
          opacity: 0.3,
        });
      from = max(from, end);
    }
    for (const [start, end] of ice)
      if (this.isVisible(start, end - start))
        this.rect(this.screenX(start), this.screenY(-3), (end - start) * scale, 110 * scale, FROST, 0.1);
  }

  /** Her footprints, until the snow covers them. They are what the postman follows. */
  drawPrints(prints) {
    const { gl, scale, shapes } = this;
    prints.forEach(({ x, dir, age, born }) => {
      if (!this.isVisible(x - 40, 80)) return;
      const opacity = 0.85 * (1 - age / PRINT_LIFE);
      const side = round(born * 1000) % 2 ? 20 : 34;
      const draw = (from, wide, tall) =>
        gl.image(
          shapes.disc,
          this.screenX(x + from - wide / 2),
          this.screenY(side - tall / 2),
          wide * scale,
          tall * scale,
          {
            tint: PRINT,
            opacity,
          },
        );
      draw(10 * dir, 46, 13);
      draw(-22 * dir, 22, 11);
    });
  }

  /** The front of the avalanche, with everything it has torn off. Behind it there is only snow. */
  drawAvalanche({ avalancheX }) {
    if (avalancheX === null || avalancheX === undefined) return;
    const { gl, scale, shapes, time } = this;
    const texture = this.assets.art.avalanche;
    const height = AVALANCHE_HEIGHT;
    const width = (height * texture.width) / texture.height;
    const front = avalancheX + 260;
    if (this.screenX(front) < -400 * scale) return;
    const roll = REDUCED_MOTION ? 0 : 1;
    const top = -height + 130;
    for (let i = 3; i >= 0; i--) {
      const x = this.screenX(front - width * (1 + i * 0.86) + roll * 40 * sin(time * 5 + i * 2));
      const y = this.screenY(top - i * 90 + roll * 36 * sin(time * 7 + i));
      const uv = i % 2 ? [0.62, 0, 0.03, 1] : [0.03, 0, i ? 0.62 : 1, 1];
      gl.image(texture, x, y, width * (i ? 0.9 : 1) * scale, (height + i * 90) * scale, { uv });
    }
    for (let i = 0; i < 16; i++) {
      const t = (time * (0.9 + (i % 5) * 0.17) + i * 0.37) % 1;
      const x = this.screenX(front - 420 + 640 * t + ((i * 97) % 200));
      const y = this.screenY(-60 - ((i * 211) % 1500) * (1 - 0.3 * t));
      gl.spot(shapes.halo, x, y, (130 + 240 * t) * scale, FROST, 0.5 * (1 - t));
    }
  }

  drawPropShadows() {
    for (const { art, x, height, base, stretch = 1, isBoard } of this.level.props) {
      if (base > 0 || isBoard) continue;
      const texture = this.assets.art[art];
      const width = ((height * texture.width) / texture.height) * stretch;
      if (this.isVisible(x - width, width * 2)) this.groundShadow(x, width * 0.42, 0.75);
    }
  }

  drawGround() {
    const { assets, camera, gl, height, scale, streetY, width } = this;
    const ground = assets.art[this.level.scenery.ground];
    const size = 2.2 * scale;
    const tileWidth = ground.width * size;
    const tileHeight = ground.height * size;
    // In the street, the paving stones start 26 pixels below the top of the art, under the weeds.
    const top = streetY - (this.level.scenery.groundTop ?? 26) * size;
    if (top >= height) return;

    for (const [start, end] of this.level.pits) {
      if (!this.isVisible(start, end - start)) continue;
      const x = this.screenX(start);
      const pitWidth = (end - start) * scale;
      this.rect(x, streetY - 4 * scale, pitWidth, height, rgb(this.level.scenery.pit ?? '#17453c'));
      gl.image(this.shapes.verticalFade, x, streetY - 4 * scale, pitWidth, 330 * scale, { tint: BLACK });
      this.rect(x, streetY + 325 * scale, pitWidth, height, BLACK);
    }

    let start = this.level.minX - 4000;
    for (const [pitStart, pitEnd] of [...this.level.pits, [this.level.maxX + 4000, null]]) {
      const left = max(0, this.screenX(start));
      const right = min(width, this.screenX(pitStart));
      if (right > left) {
        const uv = [(left + camera.x) / tileWidth, 0, (right + camera.x) / tileWidth, 1];
        gl.image(ground, left, top, right - left, tileHeight, { uv });
        if (top + tileHeight < height)
          this.rect(left, top + tileHeight - 1, right - left, height, rgb('#02090a'));
        const wall = 14 * scale;
        if (pitEnd && right < width) this.rect(right - wall, streetY, wall, height, BLACK, 0.6);
        if (left > 0) this.rect(left, streetY, wall, height, BLACK, 0.6);
      }
      start = pitEnd;
    }
  }

  /** Stacks the art so that its rungs land where her hands and feet go. */
  drawLadder({ x, height }) {
    if (!this.isVisible(x - LADDER_WIDTH / 2, LADDER_WIDTH)) return;
    const { scale } = this;
    const piece = LADDER_RUNGS * RUNG;
    const end = height + 60;
    for (let start = FIRST_RUNG - RUNG / 2 - piece; start < end; start += piece) {
      const from = max(-12, start);
      const to = min(end, start + piece);
      const uv = [0, 1 - (to - start) / piece, 1, 1 - (from - start) / piece];
      const box = [this.screenX(x - LADDER_WIDTH / 2), this.screenY(-to)];
      const size = [LADDER_WIDTH * scale, (to - from) * scale];
      this.gl.shadow(this.assets.art.ladder, [box[0] - 22 * scale, box[1] + 12 * scale, ...size], uv, {
        color: BLACK,
        opacity: 0.5,
        blur: 2,
      });
      this.gl.image(
        this.assets.art.ladder,
        this.screenX(x - LADDER_WIDTH / 2),
        this.screenY(-to),
        LADDER_WIDTH * scale,
        (to - from) * scale,
        { uv },
      );
    }
  }

  /** @param {number} open 0 closed, 1 open. The leaves fold against the pillars. */
  drawGate(x, open) {
    const texture = this.assets.art[this.level.scenery.gate ?? 'gate'];
    const { gl, scale } = this;
    const unitWidth = (GATE_HEIGHT * texture.width) / texture.height;
    if (!this.isVisible(x - unitWidth / 2, unitWidth)) return;
    const left = this.screenX(x - unitWidth / 2);
    const top = this.screenY(DEPTH.prop - GATE_HEIGHT);
    for (const side of [-1, 1]) this.groundShadow(x + side * unitWidth * 0.4, unitWidth * 0.16, 0.85);
    if (open < 0.5) this.groundShadow(x, unitWidth * 0.3, 0.7);
    const width = unitWidth * scale;
    const height = GATE_HEIGHT * scale;
    const pillar = this.level.scenery.gatePillar ?? 0.2;
    const far = 1 - pillar;
    const leaf = width * (0.5 - pillar) * (1 - 0.86 * smoothstep(0, 1, open));
    gl.image(texture, left + width * pillar, top, leaf, height, { uv: [pillar, 0, 0.5, 1] });
    gl.image(texture, left + width * far - leaf, top, leaf, height, { uv: [0.5, 0, far, 1] });
    gl.image(texture, left, top, width * pillar, height, { uv: [0, 0, pillar, 1] });
    gl.image(texture, left + width * far, top, width * pillar, height, { uv: [far, 0, 1, 1] });
  }

  /** The cable that joins the three lamps to the panel. It shows which lamps matter. */
  drawCable({ lamps, panelX }) {
    const { scale } = this;
    const start = lamps[0].x + 190;
    if (!this.isVisible(start, panelX - start)) return;
    const thickness = max(2, 9 * scale);
    const top = this.screenY(-CABLE_HEIGHT);
    const width = (panelX - start) * scale;
    this.rect(this.screenX(start), top, width, thickness, BLACK, 0.9);
    this.rect(this.screenX(start), top, width, max(1, 2 * scale), CABLE_LIGHT, 0.8);
    this.rect(this.screenX(panelX), top, thickness, (CABLE_HEIGHT - 625) * scale, BLACK, 0.9);
    this.art('signal-bulbs', panelX, 146, -608);
  }

  /** One light over the panel for each lamp of the line, on while that lamp burns. */
  drawCableLights(game) {
    const { gl, scale, shapes } = this;
    const { lamps, panelX } = game.level.cable;
    if (!this.isVisible(panelX - 300, 600)) return;
    lamps.forEach((lamp, i) => {
      const on = lamp.lit || game.flags.gate3Open;
      const x = this.screenX(panelX + (i - 1) * 95);
      const y = this.screenY(-715);
      if (on) gl.spot(shapes.disc, x, y, 36 * scale, rgb('#c8ff7a'), 0.75);
      gl.spot(shapes.halo, x, y, (on ? 130 : 48) * scale, rgb(on ? '#c8ff7a' : '#ff5a3c'), on ? 0.9 : 0.45);
    });
  }

  /** Drawn over the darkness, so they keep glowing for a moment after the light goes off. */
  /** Racks that are lit, dimming in their last seconds. */
  burningCandles(game) {
    return (game.candleTime ?? []).flatMap((time, i) => {
      if (time <= 0) return [];
      const flicker = 0.94 + 0.06 * sin(this.time * 8 + i) * sin(this.time * 3.3);
      return [{ x: this.level.candles[i].x, power: smoothstep(0, 3, time) * flicker }];
    });
  }

  /** Barrels that burn, dimming in their last seconds. */
  burningFires(game) {
    return (game.fireTime ?? []).flatMap((left, i) => {
      if (left <= 0) return [];
      const flicker = 0.9 + 0.1 * sin(this.time * 11 + i) * sin(this.time * 4.7);
      return [{ x: this.level.fires[i].x, power: (0.35 + 0.65 * smoothstep(0, 8, left)) * flicker }];
    });
  }

  /** Drawn with additive blending, over the darkness. */
  drawFire({ x, power }) {
    const { gl, scale, shapes, time } = this;
    gl.spot(shapes.halo, this.screenX(x), this.screenY(-330), 780 * scale, rgb('#b8641e'), 0.3 * power);
    gl.image(shapes.halo, this.screenX(x - 560), this.screenY(-40), 1120 * scale, 150 * scale, {
      tint: rgb('#d08a3a'),
      opacity: 0.2 * power,
    });
    for (let i = 0; i < 18; i++) {
      const t = (time * (1.1 + (i % 4) * 0.2) + i * 0.618) % 1;
      const sway = 22 * sin(time * 6 + i * 2.4) * t;
      const px = x + (((i * 53) % 130) - 65) * (1 - 0.75 * t) + sway;
      const size = (56 * (1 - t) + 10) * power;
      const tint = t < 0.35 ? rgb('#ffd27a') : rgb('#f07a24');
      gl.spot(
        shapes.halo,
        this.screenX(px),
        this.screenY(-235 - 250 * t),
        size * scale,
        tint,
        0.75 * (1 - t),
      );
    }
    for (let i = 0; i < 7; i++) {
      const t = (time * 0.55 + i * 0.29) % 1;
      const px = x + ((i * 37) % 90) - 45 - 160 * t * t + 26 * sin(time * 3 + i);
      gl.spot(
        shapes.halo,
        this.screenX(px),
        this.screenY(-380 - 520 * t),
        12 * scale,
        rgb('#ffb45a'),
        (1 - t) * power,
      );
    }
  }

  drawMarks(game) {
    const { assets, gl, scale, time } = this;
    this.level.marks.forEach(({ art, x, height, size }, i) => {
      const glow = game.markGlow[i];
      if (glow <= 0) return;
      const texture = assets.art[art];
      const width = (size * texture.width) / texture.height;
      if (!this.isVisible(x - width / 2, width)) return;
      const opacity = smoothstep(0, 1, glow) * (0.5 + 0.06 * sin(time * 3 + i));
      gl.image(
        texture,
        this.screenX(x - width / 2),
        this.screenY(DEPTH.backdrop - height - size / 2),
        width * scale,
        size * scale,
        { opacity, tint: CHALK },
      );
    });
  }

  /** A faint glint on the red grips, so an unlit lamp can be found in the dark. */
  drawLevers(opacity) {
    if (opacity <= 0) return;
    for (const lamp of this.level.lamps) {
      if (!lamp.hasLever || lamp.lit || !this.isVisible(lamp.x - 200, 400)) continue;
      const x = this.screenX(lamp.x - 60);
      this.gl.spot(this.shapes.halo, x, this.screenY(-405), 60 * this.scale, rgb('#ff5a3c'), 0.4 * opacity);
    }
  }

  drawItem({ kind, x, height }) {
    if (!this.isVisible(x - 100, 200)) return;
    const { gl, scale } = this;
    const centerX = this.screenX(x);
    const centerY = this.screenY(-height - 70 - sin(this.time * 2.4) * 10);
    gl.spot(this.shapes.halo, centerX, centerY, 170 * scale, rgb('#eaffa8'), 0.7);
    const texture = this.assets.art[kind];
    const tall = ITEM_SIZE[kind] * scale;
    const wide = (tall * texture.width) / texture.height;
    gl.image(texture, centerX - wide / 2, centerY - tall / 2, wide, tall);
  }

  drawLamp(lamp) {
    const { gl, scale, shapes } = this;
    this.art('street-lamp', lamp.x + 190, 1100);
    if (lamp.hasLever) {
      const lever = this.assets.art[lamp.lit ? 'lever-on' : 'lever-off'];
      gl.spot(lever, this.screenX(lamp.x), this.screenY(-330 + DEPTH.prop), 120 * scale);
    }
    if (lamp.lit) {
      const x = this.screenX(lamp.x + LANTERN.x - 34);
      const y = this.screenY(LANTERN.y - 56);
      gl.image(shapes.disc, x, y, 68 * scale, 112 * scale, { tint: rgb('#f3ffb0') });
    }
  }

  // ------------------------------------------------------------------ characters

  /** Screen placement of a Snuffer, shared by his body and his glowing eyes. */
  placeSnuffer(snuffer) {
    const { anchor, scale = 1 } = snufferFrames[snuffer.frame];
    const texture = this.assets.snuffer[snuffer.frame];
    const size = SNUFFER_SCALE * scale * this.scale;
    return {
      texture,
      size,
      anchor,
      x: this.screenX(snuffer.x),
      y: this.streetY + (DEPTH.figure - 4 + sin(this.time * 2.2 + snuffer.id) * 9) * this.scale,
      dir: snuffer.dir > 0 || snuffer.frame === 'stare' ? 1 : -1,
      width: texture.width * size,
      height: texture.height * size,
    };
  }

  /** Screen box of a figure that stands and stares. */
  placeWatcher({ x, height }) {
    const texture = this.assets.snuffer.stare;
    const size = SNUFFER_SCALE * 0.86 * this.scale;
    const left = this.screenX(x) - texture.width * snufferFrames.stare.anchor * size;
    return { texture, size, left, top: this.screenY(-height) - texture.height * size };
  }

  drawWatchers(game) {
    this.level.watchers.forEach((watcher, i) => {
      const { opacity } = game.watchers[i];
      if (opacity <= 0 || !this.isVisible(watcher.x - 300, 600)) return;
      const { texture, size, left, top } = this.placeWatcher(watcher);
      this.creature(texture, left, top, size, 1, {
        tint: WATCHER,
        opacity: opacity * 0.95,
        sway: 0.03,
        isGrounded: false,
      });
    });
  }

  drawWatcherEyes(game) {
    const { gl, scale, shapes } = this;
    this.level.watchers.forEach((watcher, i) => {
      const { opacity } = game.watchers[i];
      if (opacity <= 0 || !this.isVisible(watcher.x - 300, 600)) return;
      const { size, left, top } = this.placeWatcher(watcher);
      for (const [eyeX, eyeY] of snufferFrames.stare.eyes) {
        gl.spot(shapes.halo, left + eyeX * size, top + eyeY * size, 34 * scale, EYES, 0.35 * opacity);
        gl.spot(shapes.disc, left + eyeX * size, top + eyeY * size, 5 * scale, EYES, opacity);
      }
    });
  }

  /** His face fills the screen for a moment when he catches her. */
  drawCaught(game) {
    const { heroine } = game;
    const t = heroine.actionTime;
    if (!heroine.isFainted || heroine.faintCause !== 'caught' || t > 0.75) return;
    const { gl, height, time, width } = this;
    const texture = this.assets.art[game.face];
    const opacity = smoothstep(0, 0.05, t) * (1 - smoothstep(0.5, 0.75, t));
    const zoom = 1.04 + (REDUCED_MOTION ? 0 : 0.4 * smoothstep(0, 0.6, t));
    const size = max(width / texture.width, height / texture.height) * zoom;
    const shake = REDUCED_MOTION || !this.canShake ? 0 : 14 * this.scale * (1 - t);
    const w = texture.width * size;
    const h = texture.height * size;
    const x = (width - w) / 2 + shake * sin(time * 61);
    const y = (height - h) * 0.3 + shake * sin(time * 47);
    this.rect(0, 0, width, height, BLACK, opacity);
    gl.image(texture, x, y, w, h, { opacity });
  }

  /** The phone falters when he is near. 1 is full light. */
  phonePower(game) {
    const fear = clamp(1 - game.threatDistance / 1900, 0, 1);
    if (REDUCED_MOTION || !game.phoneFalters || fear <= 0 || game.isEnding) return 1;
    const wave = sin(this.time * 7.3) * sin(this.time * 3.1 + 1);
    const limit = 0.75 - fear * 0.45;
    return 1 - 0.85 * smoothstep(limit, limit + 0.1, wave);
  }

  drawMourners({ mourners }) {
    this.drawFigures(mourners, this.assets.mourner, mournerFrames, MOURNER_SCALE, { sink: 8, shadow: 170 });
  }

  drawHousekeepers({ housekeepers = [] }) {
    const { housekeeper } = this.assets;
    this.drawFigures(housekeepers, housekeeper, housekeeperFrames, HOUSEKEEPER_SCALE, { sway: 0.008 });
  }

  drawPostmen({ postmen = [] }) {
    this.drawFigures(postmen, this.assets.postman, postmanFrames, POSTMAN_SCALE, { sink: 12, sway: 0.006 });
  }

  /** Creatures that stand on the ground. `sink` is how deep their feet go into it. */
  drawFigures(figures, textures, frames, unit, { sink = 6, sway = 0, shadow = 150 }) {
    for (const { frame, x: figureX, dir, lift = 0 } of figures) {
      const texture = textures[frame];
      const { anchor, scale = 1 } = frames[frame];
      const size = unit * scale * this.scale;
      const width = texture.width * size;
      const x = this.screenX(figureX);
      if (x < -width * 1.5 || x > this.width + width * 1.5) continue;
      const left = dir > 0 ? x - width * anchor : x - width * (1 - anchor);
      this.groundShadow(figureX, shadow, 0.85, lift - DEPTH.figure);
      this.creature(
        texture,
        left,
        this.screenY(DEPTH.figure + sink - 6 - lift) - texture.height * size,
        size,
        dir,
        {
          sway,
          isGrounded: lift < 5,
        },
      );
    }
  }

  /** Rings on the floor: how far each of her sounds goes, and the clocks and records that cover them. */
  drawSounds(game) {
    if (!game.noises) return;
    const { gl, scale, shapes, time } = this;
    const draw = (x, y, radius, tint, opacity) => {
      if (opacity <= 0.01) return;
      const r = radius * scale;
      gl.image(shapes.ring, this.screenX(x) - r, this.screenY(y) - r * 0.1, r * 2, r * 0.2, {
        tint,
        opacity,
      });
    };
    for (const { x, y, range, age, isMasked } of game.noises) {
      const t = age / 0.9;
      draw(x, y, range * (1 - (1 - t) ** 3), SOUND, (isMasked ? 0.06 : 0.34) * (1 - t));
    }
    // A warm light grows on the dials just before they strike.
    const untilStrike = CLOCK_PERIOD - game.clockTime;
    if (untilStrike < 2.5)
      for (const { x } of this.level.clocks)
        gl.spot(
          shapes.halo,
          this.screenX(x),
          this.screenY(-860),
          260 * scale,
          CHIME,
          0.4 * (1 - untilStrike / 2.5),
        );
    const wave = (x, count) => {
      for (let i = 0; i < count; i++) {
        const t = (time * 0.55 + i / count) % 1;
        draw(x, 0, 200 + 2500 * t, CHIME, 0.3 * (1 - t) * smoothstep(0, 0.1, t));
      }
    };
    for (const { x } of this.level.clocks) {
      if (!game.isStriking || !this.isVisible(x - 2700, 5400)) continue;
      wave(x, 3);
      gl.spot(shapes.halo, this.screenX(x), this.screenY(-860), 330 * scale, CHIME, 0.6);
    }
    this.level.gramophones.forEach(({ x }, i) => {
      if (game.recordTime[i] <= 0 || !this.isVisible(x - 2700, 5400)) return;
      wave(x, 2);
      gl.spot(shapes.halo, this.screenX(x), this.screenY(-470), 260 * scale, CHIME, 0.5);
    });
  }

  /** 0 most of the time, 1 at the peak of a lightning. */
  lightning(game) {
    if (REDUCED_MOTION || game.stormTime === undefined) return 0;
    const t = game.stormTime;
    return smoothstep(0, 0.08, t) * (1 - smoothstep(0.1, 0.75, t));
  }

  /** The sky outside, through the windows. */
  drawWindowLight(flash) {
    const { gl, scale, shapes } = this;
    for (const { art, x, width } of this.level.buildings) {
      for (const at of WINDOWS[art] ?? []) {
        const center = x + width * at;
        if (!this.isVisible(center - 900, 1800)) continue;
        const cx = this.screenX(center);
        gl.spot(shapes.halo, cx, this.screenY(-1250), 950 * scale, rgb('#4f9d96'), 0.22 + 0.5 * flash);
        gl.image(shapes.halo, cx - 520 * scale, this.screenY(-40), 1040 * scale, 120 * scale, {
          tint: rgb('#5fb0a6'),
          opacity: 0.22 + 0.5 * flash,
        });
      }
    }
  }

  /** The crank on the axle of a winch. Squeezing it up and down reads as turning. */
  drawCrank({ x, progress }) {
    if (!this.isVisible(x, 700)) return;
    const { scale } = this;
    const texture = this.assets.art.crank;
    const turn = Math.cos(progress * 40);
    const width = 240 * scale;
    const height = (width * texture.height) / texture.width;
    const top = this.screenY(-350 + DEPTH.prop) - height * 0.12 * turn;
    const uv = turn > 0 ? undefined : [0, 1, 1, 0];
    const size = max(0.12, Math.abs(turn)) * height;
    this.gl.image(texture, this.screenX(x + 225), turn > 0 ? top : top - size, width, size, { uv });
  }

  drawCoffins(game) {
    for (const { solid, sink } of game.coffins) {
      const bob = sink > 0 ? 0 : 5 * sin(this.time * 1.6 + solid.x0);
      const depth = sink > 230 ? 900 : 30 - sink + bob;
      const x = (solid.x0 + solid.x1) / 2;
      const { float } = this.level.scenery;
      if (float) this.art(float, x, 200, 200 - depth - 6);
      else this.art('coffin', x, 265, 265 - depth - 4);
    }
  }

  /** Drawn over the coffins, so they look half sunk. */
  drawWater() {
    const { gl, height, scale, shapes, time } = this;
    for (const [start, end] of this.level.pits) {
      if (!this.isVisible(start, end - start)) continue;
      const x = this.screenX(start);
      const width = (end - start) * scale;
      const y = this.screenY(130);
      this.rect(x, y, width, height, this.level.scenery.water ? rgb(this.level.scenery.water) : WATER, 0.82);
      gl.image(shapes.verticalFade, x, y, width, 380 * scale, { tint: BLACK, opacity: 0.85 });
      this.rect(x, y + 379 * scale, width, height, BLACK, 0.85);
      this.rect(x, y, width, max(1, 5 * scale), WATER_LIGHT, 0.5);
      for (let i = 0; i < (end - start) / 260; i++) {
        const length = 90 + ((i * 67) % 120);
        const rx = start + 40 + i * 260 + 60 * sin(time * 0.5 + i * 1.7);
        if (rx + length > end) continue;
        const ry = 146 + ((i * 41) % 90);
        const glint = 0.1 + 0.08 * sin(time * 1.3 + i);
        this.rect(this.screenX(rx), this.screenY(ry), length * scale, max(1, 4 * scale), WATER_LIGHT, glint);
      }
    }
  }

  drawSnuffers(game) {
    for (const snuffer of game.snuffers) {
      const { texture, size, anchor, x, y, dir, width, height } = this.placeSnuffer(snuffer);
      if (x < -width * 1.5 || x > this.width + width * 1.5) continue;
      const left = dir > 0 ? x - width * anchor : x - width * (1 - anchor);
      this.groundShadow(snuffer.x, 190, 0.6 * snuffer.opacity, -DEPTH.figure);
      this.creature(texture, left, y - height, size, dir, { opacity: snuffer.opacity, sway: 0.035 });
    }
  }

  drawSnufferEyes(game) {
    const { gl, scale, shapes } = this;
    for (const snuffer of game.snuffers) {
      const { texture, size, anchor, x, y, dir } = this.placeSnuffer(snuffer);
      const angry = snuffer.isAggressive;
      for (const [eyeX, eyeY] of snufferFrames[snuffer.frame].eyes) {
        const sx = x + (eyeX - texture.width * anchor) * size * dir;
        const sy = y - (texture.height - eyeY) * size;
        const glow = rgb(angry ? '#c8e650' : '#a8cf5a');
        gl.spot(shapes.halo, sx, sy, (angry ? 80 : 55) * scale, glow, snuffer.opacity * (angry ? 0.6 : 0.5));
        gl.spot(shapes.disc, sx, sy, (angry ? 10 : 7) * scale, rgb('#f4ffc0'), snuffer.opacity);
      }
    }
  }

  /**
   * Tip of the phone in the current drawing, in pixels, or null when the pose has no phone.
   * Running and jumping drawings have empty hands, so the phone is drawn behind the front fist.
   */
  phoneTip(heroine) {
    const { phone, phoneDrawn } = heroineFrames[heroine.frame];
    if (!phone) return null;
    const forward = phone[0] + (phoneDrawn ? 0 : 38);
    const up = phone[1] + (phoneDrawn ? 0 : 15);
    return {
      drawn: phoneDrawn,
      x: this.screenX(heroine.x) + heroine.drawFacing * (2 - heroine.squash) * forward * this.scale,
      y: this.screenY(heroine.y + this.stance) - up * heroine.squash * heroine.breathScale * this.scale,
    };
  }

  drawHeroine({ heroine }) {
    const { gl, scale, shapes } = this;
    const frame = heroineFrames[heroine.frame];
    const texture = this.assets.heroine[heroine.frame];
    const x = this.screenX(heroine.x);
    const y = this.screenY(heroine.y + this.stance);
    const size = scale / frame.pixelsPerUnit;
    const sizeX = heroine.drawFacing * (2 - heroine.squash) * size;
    const sizeY = heroine.squash * heroine.breathScale * size;

    if (heroine.action === '' || heroine.isFainted) this.drawShadow(heroine, x);
    const isOnStreet = heroine.y > -3 && !isPit(this.level.floorAt(heroine.x, heroine.y));
    if (heroine.action === '')
      this.castShadows(
        texture,
        [
          x - frame.anchor[0] * Math.abs(sizeX) * (sizeX > 0 ? 1 : texture.width / frame.anchor[0] - 1),
          y - frame.anchor[1] * sizeY,
          texture.width * Math.abs(sizeX),
          (isOnStreet ? frame.anchor[1] : texture.height) * sizeY,
        ],
        sizeX > 0 ? [0, 0, 1, frame.anchor[1] / texture.height] : [1, 0, 0, frame.anchor[1] / texture.height],
        heroine.x,
        { strength: 0.9, onGround: isOnStreet },
      );

    const tip = this.phoneTip(heroine);
    if (tip && !tip.drawn && !heroine.action) {
      const right = heroine.drawFacing > 0;
      const r = 52 * scale;
      gl.image(
        this.assets.art.phone,
        tip.x - r - (right ? 32 : -32) * scale,
        tip.y - r + 13 * scale,
        r * 2,
        r * 2,
        {
          uv: right ? undefined : [1, 0, 0, 1],
        },
      );
    }

    // The quad is larger than the drawing so the sole glow has room.
    const margin = (40 * scale) / size;
    const [anchorX, anchorY] = frame.anchor;
    const { width, height } = texture;
    const rimWidth = max(2.6 * scale, this.pixelRatio) / size;
    gl.heroine(
      texture,
      [
        x - (anchorX + margin) * sizeX,
        y - (anchorY + margin) * sizeY,
        (width + 2 * margin) * sizeX,
        (height + 2 * margin) * sizeY,
      ],
      [-margin / width, -margin / height, 1 + margin / width, 1 + margin / height],
      [(rimWidth / width) * heroine.drawFacing, rimWidth / height],
      this.moonlight,
      this.airAt(heroine.x, heroine.y - 330, {
        mist: 0.14,
        mirrored: heroine.drawFacing < 0,
        isHeroine: true,
      }),
    );
  }

  /** On the street she stands closer to the viewer than on a narrow edge. Moves smoothly between both. */
  stepStance(dt, { heroine, level }) {
    const floor = level.floorAt(heroine.x, heroine.y);
    const isOnProp = level.solids.some((s) => !s.isRoof && s.bottom === 0 && s.top === -floor);
    const target = floor === 0 ? DEPTH.figure : isOnProp ? DEPTH.prop + 4 : 6;
    this.stance ??= target;
    this.stance += (target - this.stance) * (1 - exp(-dt * 14));
  }

  /**
   * Weeds, leaves, rubble or snow around the foot of things, so they look settled. Those in front also pass
   * before the characters.
   */
  drawClumps(inFront) {
    const { clumps } = this.level.scenery;
    if (!clumps || !this.assets.art[clumps[0]]) return;
    this.level.clumps ??= placeClumps(this.level, this.assets.art);
    for (const { art, x, height, isFront, flip } of this.level.clumps) {
      if (isFront !== inFront) continue;
      const texture = this.assets.art[art];
      const width = (height * texture.width) / texture.height;
      if (!this.isVisible(x - width / 2, width)) continue;
      const { scale } = this;
      const depth = isFront ? DEPTH.front + 16 : DEPTH.prop + 12;
      this.gl.creature(
        texture,
        [this.screenX(x - width / 2), this.screenY(depth - height), width * scale, height * scale],
        flip ? [1, 0, 0, 1] : [0, 0, 1, 1],
        {
          pixel: [0.004, 0.01],
          rimColor: this.moonlight,
          rimAmount: 0.15,
          time: 0,
          air: this.airAt(x, 0, { mist: 0, mirrored: flip }),
        },
      );
    }
  }

  drawShadow(heroine, x) {
    const { scale } = this;
    const ground = this.level.floorAt(heroine.x, heroine.y);
    if (isPit(ground)) return;
    const altitude = heroine.y - ground;
    const lying = heroine.frame === 'faint-3';
    const radius = (lying ? 330 : 105) * scale * max(0.5, 1 + altitude / 700);
    const centerX = x + (lying ? 110 * heroine.facing * scale : 0);
    this.gl.image(
      this.shapes.disc,
      centerX - radius,
      this.screenY(ground + this.stance - 11),
      radius * 2,
      24 * scale,
      {
        tint: BLACK,
        opacity: 0.7 * max(0.2, 1 + altitude / 500),
      },
    );
  }

  // ------------------------------------------------------------------ atmosphere

  drawFog() {
    const { camera, gl, scale, shapes, streetY, time, width } = this;
    const { mist: density = 1, mistTint: tint } = this.level.scenery;
    for (let i = 0; i < 9; i++) {
      const bankWidth = (2200 + i * 190) * scale;
      const bankHeight = (420 + ((i * 71) % 220)) * scale;
      const speed = (20 + i * 9) * scale;
      const parallax = 1 + ((i * 37) % 5) * 0.06;
      const loop = width + bankWidth * 2;
      const drift = i * 1139 * scale + time * speed - camera.x * parallax;
      const x = (((drift % loop) + loop) % loop) - bankWidth;
      const y = streetY - bankHeight * 0.62 + ((i * 53) % 60) * scale;
      gl.image(shapes.fog, x, y, bankWidth, bankHeight, {
        tint,
        opacity: density * (0.5 + 0.3 * sin(time * 0.3 + i)),
      });
    }
  }

  drawBeam(tip, facing, length, opacity, tint) {
    const height = length * 0.5;
    const x = facing > 0 ? tip.x : tip.x - length;
    const uv = facing > 0 ? undefined : [1, 0, 0, 1];
    this.gl.image(this.shapes.beam, x, tip.y - height * BEAM_ORIGIN, length, height, { opacity, tint, uv });
  }

  drawLighting(dt, game) {
    const { gl, scale, shapes, time } = this;
    const { heroine } = game;
    const dark = game.level.isDark(heroine.x, heroine.y);
    const target = dark ? 0.94 : game.nightDepth;
    this.ambient += (target - this.ambient) * (this.cutLight ? 1 : 1 - exp(-dt * 2));
    this.cutLight = false;
    // 0 in the open street, 1 in a dark zone. Without the phone she only sees what is next to her.
    const blindness = clamp((this.ambient - 0.66) / 0.28, 0, 1);

    const tip =
      game.lightOn && !game.handsBusy && !heroine.action && heroine.mode !== 'crouch'
        ? this.phoneTip(heroine)
        : null;
    const facing = heroine.drawFacing;
    const power = this.phonePower(game);
    const candles = this.burningCandles(game);
    const fires = this.burningFires(game).filter(({ x }) => this.isVisible(x - 1300, 2600));
    const litLamps = this.level.lamps.filter((lamp) => lamp.lit && this.isVisible(lamp.x - 1300, 3200));

    const flash = this.lightning(game);
    const isIndoors = Boolean(this.level.scenery.isIndoors);

    gl.withDarkness(this.ambient * (1 - 0.55 * flash), () => {
      this.ambience.openWindows();
      gl.spot(
        shapes.light,
        this.screenX(heroine.x),
        this.screenY(heroine.y - 330),
        (900 - 420 * blindness) * scale,
        undefined,
        0.8 - 0.2 * blindness,
      );
      for (const lamp of litLamps) {
        const nearby = game.snuffers.some((s) => Math.abs(s.x - lamp.x) < 1600);
        const depth = nearby && !REDUCED_MOTION ? 0.3 : 0.08;
        const flicker = 1 - depth + depth * sin(time * 7 + lamp.x) * sin(time * 2.9);
        const x = this.screenX(lamp.x + LANTERN.x);
        gl.spot(shapes.light, x, this.screenY(-700), 1450 * scale, undefined, 0.95 * flicker);
      }
      for (const { x, power: burn } of candles) {
        gl.spot(shapes.light, this.screenX(x), this.screenY(-330), 1150 * scale, undefined, 0.95 * burn);
      }
      for (const { x, power: burn } of fires)
        gl.spot(shapes.light, this.screenX(x), this.screenY(-330), 1350 * scale, undefined, burn);
      if (tip) {
        this.drawBeam(tip, facing, 2500 * scale, power);
        gl.spot(shapes.light, tip.x, tip.y, 330 * scale, undefined, 0.6 * power);
      }
    });

    gl.blendAdd();
    for (const { x, power: burn } of candles) {
      gl.spot(shapes.halo, this.screenX(x), this.screenY(-330), 520 * scale, rgb('#a8742a'), 0.5 * burn);
      for (const [dx, height] of FLAMES) {
        const size = (16 + 3 * sin(time * 9 + dx)) * scale;
        gl.spot(
          shapes.halo,
          this.screenX(x + dx),
          this.screenY(DEPTH.prop - height),
          size * 2,
          rgb('#ffcf70'),
          burn,
        );
      }
    }
    for (const fire of fires) this.drawFire(fire);
    for (const lamp of litLamps) {
      const x = this.screenX(lamp.x + LANTERN.x);
      gl.spot(shapes.halo, x, this.screenY(LANTERN.y), 720 * scale, rgb('#8f9a3a'), 0.5);
      // A pool of light on the wet stones.
      gl.image(shapes.halo, x - 620 * scale, this.screenY(-30), 1240 * scale, 150 * scale, {
        tint: rgb('#a8b450'),
        opacity: 0.42,
      });
      this.ambience.drawMoths(x, this.screenY(LANTERN.y), lamp.x);
    }
    if (tip) {
      gl.spot(shapes.halo, tip.x, tip.y, 85 * scale, rgb('#c8fff6'), 0.7 * power);
      this.ambience.drawDust(tip, facing, power);
      this.drawBeam(tip, facing, 2100 * scale, 0.16 * power, rgb('#a8ffe8'));
    }
    if (game.level.cable) this.drawCableLights(game);
    gl.blendAddBehind();
    if (this.level.decks) this.drawSnowGlow();
    if (isIndoors) {
      this.drawWindowLight(flash);
      this.ambience.drawPortraitEyes(game);
    }
    this.ambience.drawWindowGlow();
    this.drawMarks(game);
    this.drawWatcherEyes(game);
    gl.blendAdd();
    this.drawSounds(game);
    this.ambience.drawFireflies();
    const lights = litLamps.map((lamp) => [
      this.screenX(lamp.x + LANTERN.x),
      this.screenY(LANTERN.y),
      950 * scale,
    ]);
    if (tip) lights.push([tip.x + facing * 260 * scale, tip.y, 420 * scale * power]);
    this.ambience.drawDrizzle(lights);
    this.drawLevers(blindness);
    this.drawSnufferEyes(game);
    gl.blendNormal();

    if (game.prints) this.drawPrints(game.prints);
    if (game.gust > 0) this.rect(0, 0, this.width, this.height, WHITEOUT, 0.26 * game.gust);
    gl.image(shapes.vignette, 0, 0, this.width, this.height, { tint: BLACK, opacity: 0.95 });
    if (game.cold > 0.35)
      gl.image(shapes.vignette, 0, 0, this.width, this.height, {
        tint: FROST,
        opacity: 0.6 * smoothstep(0.35, 1, game.cold),
      });
    if (game.threatDistance < 1100 && !game.isEnding) {
      const pulse = 0.28 * (1 - game.threatDistance / 1100) * (0.7 + 0.3 * sin(time * 9));
      this.rect(0, 0, this.width, this.height, [0.12, 0.016, 0.04], pulse);
    }
  }

  /** Development aid: outlines every solid over the art. Toggle it with O. */
  drawCollision(game) {
    const { scale } = this;
    const red = [1, 0, 0];
    const line = 3;
    for (const { x0, x1, top, bottom } of this.level.solids) {
      const height = (top - bottom) * scale;
      const y = this.screenY(-top);
      this.rect(this.screenX(x0), y, (x1 - x0) * scale, line, red);
      this.rect(this.screenX(x0), y, line, height, red);
      this.rect(this.screenX(x1), y, line, height, red);
    }
    const { x, y } = game.heroine;
    this.rect(this.screenX(x) - 2, this.screenY(y) - 20, 4, 24, [1, 1, 0]);
  }
}
