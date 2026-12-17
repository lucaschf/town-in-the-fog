import { RUNG } from '../game/heroine.js';
import { clamp, smoothstep } from '../game/math.js';
import { rgb } from './gl.js';
import { BLACK, DEPTH, FROST, LANTERN } from './look.js';

const { max, min, round, sin } = Math;

const INDOORS = rgb('#03100f');
/** The ladder art holds six rungs. The first rung of every ladder is at this height. */
/** Things that block nothing are a bit darker than the ones that do, so the way ahead stays easy to read. */
const BACKDROP = [0.5, 0.59, 0.58];
/** What she can use but not climb stands a little behind what she can. */
const STANDING = [0.72, 0.8, 0.79];
/** Columns belong to the wall, so they are as quiet as it is. */
const COLUMNS = { column: BACKDROP, 'lab-column': [0.42, 0.5, 0.5] };
const UPPER_FLOOR = [0.72, 0.76, 0.76];
const LADDER_RUNGS = 6;
const LADDER_WIDTH = 168;
const FIRST_RUNG = 43.5;
const WATER = rgb('#0c2a27');
const WATER_LIGHT = rgb('#7fb6a0');
const CHALK = rgb('#c9fff0');
const CABLE_LIGHT = rgb('#8f8062');
/** Height of the pick-ups, in units. */
const ITEM_SIZE = { badge: 120, crank: 120, fuse: 130, key: 145, note: 120 };
const GATE_HEIGHT = 1000;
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

/** Narrower than this she jumps over it. */
const HOLE_WIDTH = 1000;

/** The place itself: sky, walls, ground, props, gates, lamps and water. */
export class Scenery {
  /** @param {import('./renderer.js').Renderer} view */
  constructor(view) {
    this.view = view;
  }

  drawBackground() {
    const { assets, camera, gl, height, scale, width } = this.view;
    if (this.view.level.scenery.isIndoors) {
      this.view.rect(0, 0, width, height, INDOORS);
      return;
    }
    const skyHeight = max(height * 1.18, (width * 1.12) / 1.5);
    const skyWidth = skyHeight * 1.5;
    const progress = clamp(camera.x / (this.view.level.maxX * scale), 0, 1);
    const skyY = -height * 0.06 + camera.y * 0.05 - (skyHeight - height * 1.18) * 0.2;
    const { far, fog, sky } = this.view.level.scenery;
    gl.image(assets.art[sky], -(skyWidth - width) * progress, skyY, skyWidth, skyHeight);

    const houses = assets.art[far];
    const housesHeight = 2350 * scale;
    const housesWidth = (housesHeight * houses.width) / houses.height;
    const offset = (camera.x * 0.35) / housesWidth;
    const top = this.view.horizon + camera.y * 0.42 - housesHeight + 30 * scale;
    const bottom = top + housesHeight;
    gl.image(houses, 0, top, width, housesHeight, { uv: [offset, 0, offset + width / housesWidth, 1] });
    gl.image(this.view.shapes.verticalFade, 0, top + housesHeight * 0.3, width, housesHeight * 0.7, {
      tint: rgb(fog),
      opacity: 0.69,
    });
    if (bottom < height) this.view.rect(0, bottom - 1, width, height - bottom + 1, rgb(fog));
    this.view.rect(0, 0, width, height, rgb('#06201f'), 0.5);
  }

  drawStreet(game) {
    const { assets, gl, scale, shapes } = this.view;
    const { backdrop = BACKDROP } = this.view.level.scenery;
    for (const b of this.view.level.buildings) {
      if (!this.view.isVisible(b.x, b.width)) continue;
      gl.image(
        assets.art[b.art],
        this.view.screenX(b.x),
        this.view.screenY(-b.height),
        b.width * scale,
        b.height * scale,
        { tint: COLUMNS[b.art] },
      );
      // Damp and shade gather at the foot of the walls.
      gl.image(
        shapes.verticalFade,
        this.view.screenX(b.x),
        this.view.screenY(-420),
        b.width * scale,
        420 * scale,
        {
          tint: BLACK,
          opacity: 0.6,
        },
      );
      this.view.ambience.drawWindows(b, game);
    }
    if (this.view.level.scenery.isIndoors) {
      const ceiling = this.view.screenY(-this.view.level.buildings[0].height);
      if (ceiling > 0) this.view.rect(0, 0, this.view.width, ceiling + 1, INDOORS);
      for (const { art, x, width, height } of this.view.level.upperFloors ?? [])
        if (ceiling > 0 && this.view.isVisible(x, width))
          gl.image(
            assets.art[art],
            this.view.screenX(x),
            this.view.screenY(-2 * height + 120),
            width * scale,
            (height - 119) * scale,
            { tint: COLUMNS[art] ?? UPPER_FLOOR },
          );
    }
    this.drawGround();
    this.drawFloorCovers();
    // Chalk shines on the boards, so they count as walls.
    for (const { art, x, height, isBoard } of this.view.level.props)
      if (isBoard) {
        this.view.surroundings.groundShadow(x, height * 0.45, 0.75);
        this.view.surroundings.art(art, x, height, 0, backdrop, 1, DEPTH.backdrop);
      }
    gl.startFront();
    this.drawPropShadows();
    this.view.flood.drawIslands();
    for (const ladder of this.view.level.ladders) this.drawLadder(ladder);
    for (const prop of this.view.level.props)
      if (!prop.inFront && !prop.isBoard)
        this.view.surroundings.art(
          prop.art,
          prop.x,
          prop.height,
          -prop.base,
          prop.isSolid || prop.isFigure ? undefined : prop.isBackdrop ? backdrop : STANDING,
          prop.stretch,
          prop.isBackdrop ? DEPTH.backdrop : DEPTH.prop,
        );
    this.drawClumps(false);
    this.view.exit.drawDoorway(game);
    for (const gate of game.gates) this.drawGate(gate.x, gate.open);
    this.view.exit.drawLeaves(game);
    if (this.view.level.cable) this.drawCable(this.view.level.cable);
    if (game.coffins) this.drawCoffins(game);
    if (game.rafts) this.view.flood.drawRafts(game);
    if (game.flying) this.view.flood.drawFlasks(game);
    for (const winch of game.winches ?? []) this.drawCrank(winch);
    for (const item of game.items) this.drawItem(item);
    for (const lamp of this.view.level.lamps)
      if (this.view.isVisible(lamp.x - 400, 1200)) this.drawLamp(lamp);
    this.view.ambience.drawCrows(game);
  }

  drawPropShadows() {
    for (const { art, x, height, base, stretch = 1, isBoard } of this.view.level.props) {
      if (base > 0 || isBoard) continue;
      const texture = this.view.assets.art[art];
      const width = ((height * texture.width) / texture.height) * stretch;
      if (this.view.isVisible(x - width, width * 2))
        this.view.surroundings.groundShadow(x, width * 0.42, 0.75);
    }
  }

  /** What lies on the ground and changes her steps: rugs, broken glass, boardwalks and ice. */
  drawFloorCovers() {
    const { assets, gl, scale } = this.view;
    const { decks = [], glass = [], ice, rugs = [] } = this.view.level;
    for (const [start, end] of ice) if (this.view.isVisible(start, end - start)) this.drawIce(start, end);
    for (const [art, places, height, sink] of [
      ['rug', rugs, 46, 14],
      ['broken-glass', glass, 74, 10],
      ['boardwalk', decks, 96, 76],
    ]) {
      if (!places.length) continue;
      const texture = assets.art[art];
      const tile = (height * texture.width) / texture.height;
      for (const [start, end] of places) {
        if (!this.view.isVisible(start, end - start)) continue;
        const draw = (from, to, u0, u1) =>
          gl.image(
            texture,
            this.view.screenX(from),
            this.view.screenY(sink - height),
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
    const { gl, scale, shapes } = this.view;
    const x = this.view.screenX(start);
    const width = (end - start) * scale;
    const edge = 90 * scale;
    const y = this.view.screenY(-3);
    this.view.rect(x, y, width, 110 * scale, rgb('#4d8a98'), 0.92);
    this.view.rect(x, y, width, max(1, 5 * scale), FROST, 0.9);
    gl.image(shapes.verticalFade, x, y, width, 110 * scale, { tint: rgb('#153a46'), opacity: 0.8 });
    for (const side of [x, x + width])
      gl.image(shapes.halo, side - edge, y - 8 * scale, edge * 2, 140 * scale, { tint: FROST, opacity: 0.9 });
    for (let i = 0; i < (end - start) / 170; i++) {
      const at = start + 60 + i * 170 + ((i * 67) % 90);
      const length = 50 + ((i * 41) % 110);
      if (at + length > end - 40) continue;
      this.view.rect(
        this.view.screenX(at),
        this.view.screenY(12 + ((i * 29) % 74)),
        length * scale,
        max(1, 3 * scale),
        FROST,
        0.45,
      );
    }
  }

  drawGround() {
    const { assets, camera, gl, height, scale, streetY, width } = this.view;
    const ground = assets.art[this.view.level.scenery.ground];
    const size = 2.2 * scale;
    const tileWidth = ground.width * size;
    const tileHeight = ground.height * size;
    // In the street, the paving stones start 26 pixels below the top of the art, under the weeds.
    const top = streetY - (this.view.level.scenery.groundTop ?? 26) * size;
    if (top >= height) return;

    for (const [start, end] of this.view.level.pits) {
      if (!this.view.isVisible(start, end - start)) continue;
      const x = this.view.screenX(start);
      const pitWidth = (end - start) * scale;
      // A hole in the way is black. Wide ones have water in them, or a street far below.
      const isHole = end - start < HOLE_WIDTH && !this.view.level.hasWater;
      const color = isHole ? '#010505' : (this.view.level.scenery.pit ?? '#17453c');
      this.view.rect(x, streetY - 4 * scale, pitWidth, height, rgb(color));
      gl.image(this.view.shapes.verticalFade, x, streetY - 4 * scale, pitWidth, 330 * scale, { tint: BLACK });
      this.view.rect(x, streetY + 325 * scale, pitWidth, height, BLACK);
    }

    let start = this.view.level.minX - 4000;
    for (const [pitStart, pitEnd] of [...this.view.level.pits, [this.view.level.maxX + 4000, null]]) {
      const left = max(0, this.view.screenX(start));
      const right = min(width, this.view.screenX(pitStart));
      if (right > left) {
        const uv = [(left + camera.x) / tileWidth, 0, (right + camera.x) / tileWidth, 1];
        gl.image(ground, left, top, right - left, tileHeight, { uv });
        if (top + tileHeight < height)
          this.view.rect(left, top + tileHeight - 1, right - left, height, rgb('#02090a'));
        const wall = 14 * scale;
        if (pitEnd && right < width) this.view.rect(right - wall, streetY, wall, height, BLACK, 0.6);
        if (left > 0) this.view.rect(left, streetY, wall, height, BLACK, 0.6);
      }
      start = pitEnd;
    }
  }

  /** Stacks the art so that its rungs land where her hands and feet go. */
  drawLadder({ x, height }) {
    if (!this.view.isVisible(x - LADDER_WIDTH / 2, LADDER_WIDTH)) return;
    const { scale } = this.view;
    const piece = LADDER_RUNGS * RUNG;
    const end = height + 60;
    for (let start = FIRST_RUNG - RUNG / 2 - piece; start < end; start += piece) {
      const from = max(-12, start);
      const to = min(end, start + piece);
      const uv = [0, 1 - (to - start) / piece, 1, 1 - (from - start) / piece];
      const box = [this.view.screenX(x - LADDER_WIDTH / 2), this.view.screenY(-to)];
      const size = [LADDER_WIDTH * scale, (to - from) * scale];
      this.view.gl.shadow(
        this.view.assets.art.ladder,
        [box[0] - 22 * scale, box[1] + 12 * scale, ...size],
        uv,
        {
          color: BLACK,
          opacity: 0.5,
          blur: 2,
        },
      );
      this.view.gl.image(
        this.view.assets.art.ladder,
        this.view.screenX(x - LADDER_WIDTH / 2),
        this.view.screenY(-to),
        LADDER_WIDTH * scale,
        (to - from) * scale,
        { uv },
      );
    }
  }

  /** @param {number} open 0 closed, 1 open. The leaves fold against the pillars. */
  drawGate(x, open) {
    const texture = this.view.assets.art[this.view.level.scenery.gate ?? 'gate'];
    const { gl, scale } = this.view;
    const unitWidth = (GATE_HEIGHT * texture.width) / texture.height;
    if (!this.view.isVisible(x - unitWidth / 2, unitWidth)) return;
    const left = this.view.screenX(x - unitWidth / 2);
    const top = this.view.screenY(DEPTH.prop - GATE_HEIGHT);
    for (const side of [-1, 1])
      this.view.surroundings.groundShadow(x + side * unitWidth * 0.4, unitWidth * 0.16, 0.85);
    if (open < 0.5) this.view.surroundings.groundShadow(x, unitWidth * 0.3, 0.7);
    const width = unitWidth * scale;
    const height = GATE_HEIGHT * scale;
    const pillar = this.view.level.scenery.gatePillar ?? 0.2;
    const far = 1 - pillar;
    const leaf = width * (0.5 - pillar) * (1 - 0.86 * smoothstep(0, 1, open));
    gl.image(texture, left + width * pillar, top, leaf, height, { uv: [pillar, 0, 0.5, 1] });
    gl.image(texture, left + width * far - leaf, top, leaf, height, { uv: [0.5, 0, far, 1] });
    gl.image(texture, left, top, width * pillar, height, { uv: [0, 0, pillar, 1] });
    gl.image(texture, left + width * far, top, width * pillar, height, { uv: [far, 0, 1, 1] });
  }

  /** The cable that joins the three lamps to the panel. It shows which lamps matter. */
  drawCable({ lamps, panelX }) {
    const { scale } = this.view;
    const start = lamps[0].x + 190;
    if (!this.view.isVisible(start, panelX - start)) return;
    const thickness = max(2, 9 * scale);
    const top = this.view.screenY(-CABLE_HEIGHT);
    const width = (panelX - start) * scale;
    this.view.rect(this.view.screenX(start), top, width, thickness, BLACK, 0.9);
    this.view.rect(this.view.screenX(start), top, width, max(1, 2 * scale), CABLE_LIGHT, 0.8);
    this.view.rect(this.view.screenX(panelX), top, thickness, (CABLE_HEIGHT - 625) * scale, BLACK, 0.9);
    this.view.surroundings.art('signal-bulbs', panelX, 146, -608);
  }

  /** One light over the panel for each lamp of the line, on while that lamp burns. */
  drawCableLights(game) {
    const { gl, scale, shapes } = this.view;
    const { lamps, panelX } = game.level.cable;
    if (!this.view.isVisible(panelX - 300, 600)) return;
    lamps.forEach((lamp, i) => {
      const on = lamp.lit || game.flags.gate3Open;
      const x = this.view.screenX(panelX + (i - 1) * 95);
      const y = this.view.screenY(-715);
      if (on) gl.spot(shapes.disc, x, y, 36 * scale, rgb('#c8ff7a'), 0.75);
      gl.spot(shapes.halo, x, y, (on ? 130 : 48) * scale, rgb(on ? '#c8ff7a' : '#ff5a3c'), on ? 0.9 : 0.45);
    });
  }

  /** Drawn with additive blending, over the darkness. */
  drawFire({ x, power }) {
    const { gl, scale, shapes, time } = this.view;
    gl.spot(
      shapes.halo,
      this.view.screenX(x),
      this.view.screenY(-330),
      780 * scale,
      rgb('#b8641e'),
      0.3 * power,
    );
    gl.image(shapes.halo, this.view.screenX(x - 560), this.view.screenY(-40), 1120 * scale, 150 * scale, {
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
        this.view.screenX(px),
        this.view.screenY(-235 - 250 * t),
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
        this.view.screenX(px),
        this.view.screenY(-380 - 520 * t),
        12 * scale,
        rgb('#ffb45a'),
        (1 - t) * power,
      );
    }
  }

  drawItem({ kind, x, height }) {
    if (!this.view.isVisible(x - 100, 200)) return;
    const { gl, scale } = this.view;
    const centerX = this.view.screenX(x);
    const centerY = this.view.screenY(-height - 70 - sin(this.view.time * 2.4) * 10);
    gl.spot(this.view.shapes.halo, centerX, centerY, 170 * scale, rgb('#eaffa8'), 0.7);
    const texture = this.view.assets.art[kind];
    const tall = ITEM_SIZE[kind] * scale;
    const wide = (tall * texture.width) / texture.height;
    gl.image(texture, centerX - wide / 2, centerY - tall / 2, wide, tall);
  }

  drawLamp(lamp) {
    const { gl, scale, shapes } = this.view;
    this.view.surroundings.art('street-lamp', lamp.x + 190, 1100);
    if (lamp.hasLever) {
      const lever = this.view.assets.art[lamp.lit ? 'lever-on' : 'lever-off'];
      gl.spot(lever, this.view.screenX(lamp.x), this.view.screenY(-330 + DEPTH.prop), 120 * scale);
    }
    if (lamp.power > 0.01) {
      // Short of air the flame shrinks to the bottom of the glass, and reddens.
      const { power } = lamp;
      const x = this.view.screenX(lamp.x + LANTERN.x - 34 * (0.4 + 0.6 * power));
      const y = this.view.screenY(LANTERN.y + 56 - 112 * power);
      gl.image(shapes.disc, x, y, 68 * (0.4 + 0.6 * power) * scale, 112 * power * scale, {
        tint: [0.95, 0.55 + 0.45 * power, 0.3 + 0.39 * power],
      });
    }
  }

  /** The crank on the axle of a winch. Squeezing it up and down reads as turning. */
  drawCrank({ x, progress }) {
    if (!this.view.isVisible(x, 700)) return;
    const { scale } = this.view;
    const texture = this.view.assets.art.crank;
    const turn = Math.cos(progress * 40);
    const width = 240 * scale;
    const height = (width * texture.height) / texture.width;
    const top = this.view.screenY(-350 + DEPTH.prop) - height * 0.12 * turn;
    const uv = turn > 0 ? undefined : [0, 1, 1, 0];
    const size = max(0.12, Math.abs(turn)) * height;
    this.view.gl.image(texture, this.view.screenX(x + 225), turn > 0 ? top : top - size, width, size, { uv });
  }

  drawCoffins(game) {
    for (const { solid, sink } of game.coffins) {
      const bob = sink > 0 ? 0 : 5 * sin(this.view.time * 1.6 + solid.x0);
      const depth = sink > 230 ? 900 : 30 - sink + bob;
      const x = (solid.x0 + solid.x1) / 2;
      const { float } = this.view.level.scenery;
      if (float) this.view.surroundings.art(float, x, 200, 200 - depth - 6);
      else this.view.surroundings.art('coffin', x, 265, 265 - depth - 4);
    }
  }

  /**
   * Weeds, leaves, rubble or snow around the foot of things, so they look settled. Those in front also pass
   * before the characters.
   */
  drawClumps(inFront) {
    const { clumps } = this.view.level.scenery;
    if (!clumps || !this.view.assets.art[clumps[0]]) return;
    this.view.level.clumps ??= placeClumps(this.view.level, this.view.assets.art);
    for (const { art, x, height, isFront, flip } of this.view.level.clumps) {
      if (isFront !== inFront) continue;
      const texture = this.view.assets.art[art];
      const width = (height * texture.width) / texture.height;
      if (!this.view.isVisible(x - width / 2, width)) continue;
      const { scale } = this.view;
      const depth = isFront ? DEPTH.front + 16 : DEPTH.prop + 12;
      this.view.gl.creature(
        texture,
        [this.view.screenX(x - width / 2), this.view.screenY(depth - height), width * scale, height * scale],
        flip ? [1, 0, 0, 1] : [0, 0, 1, 1],
        {
          pixel: [0.004, 0.01],
          rimColor: this.view.moonlight,
          rimAmount: 0.15,
          time: 0,
          air: this.view.surroundings.airAt(x, 0, { mist: 0, mirrored: flip }),
        },
      );
    }
  }

  /** Drawn over the coffins, so they look half sunk. */
  drawWater() {
    const { gl, height, scale, shapes, time } = this.view;
    for (const [start, end] of this.view.level.pits) {
      if (!this.view.isVisible(start, end - start)) continue;
      const x = this.view.screenX(start);
      const width = (end - start) * scale;
      const y = this.view.screenY(130);
      this.view.rect(
        x,
        y,
        width,
        height,
        this.view.level.scenery.water ? rgb(this.view.level.scenery.water) : WATER,
        0.82,
      );
      gl.image(shapes.verticalFade, x, y, width, 380 * scale, { tint: BLACK, opacity: 0.85 });
      this.view.rect(x, y + 379 * scale, width, height, BLACK, 0.85);
      this.view.rect(x, y, width, max(1, 5 * scale), WATER_LIGHT, 0.5);
      for (let i = 0; i < (end - start) / 260; i++) {
        const length = 90 + ((i * 67) % 120);
        const rx = start + 40 + i * 260 + 60 * sin(time * 0.5 + i * 1.7);
        if (rx + length > end) continue;
        const ry = 146 + ((i * 41) % 90);
        const glint = 0.1 + 0.08 * sin(time * 1.3 + i);
        this.view.rect(
          this.view.screenX(rx),
          this.view.screenY(ry),
          length * scale,
          max(1, 4 * scale),
          WATER_LIGHT,
          glint,
        );
      }
    }
  }

  drawMarks(game) {
    const { assets, gl, scale, time } = this.view;
    this.view.level.marks.forEach(({ art, x, height, size }, i) => {
      const glow = game.markGlow[i];
      if (glow <= 0) return;
      const texture = assets.art[art];
      const width = (size * texture.width) / texture.height;
      if (!this.view.isVisible(x - width / 2, width)) return;
      const opacity = smoothstep(0, 1, glow) * (0.5 + 0.06 * sin(time * 3 + i));
      gl.image(
        texture,
        this.view.screenX(x - width / 2),
        this.view.screenY(DEPTH.backdrop - height - size / 2),
        width * scale,
        size * scale,
        { opacity, tint: CHALK },
      );
    });
  }

  /** A faint glint on the red grips, so an unlit lamp can be found in the dark. */
  drawLevers(opacity) {
    if (opacity <= 0) return;
    for (const lamp of this.view.level.lamps) {
      if (!lamp.hasLever || lamp.lit || !this.view.isVisible(lamp.x - 200, 400)) continue;
      const x = this.view.screenX(lamp.x - 60);
      this.view.gl.spot(
        this.view.shapes.halo,
        x,
        this.view.screenY(-405),
        60 * this.view.scale,
        rgb('#ff5a3c'),
        0.4 * opacity,
      );
    }
  }
}
