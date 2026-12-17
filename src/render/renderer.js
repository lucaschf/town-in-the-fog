import { clamp } from '../game/math.js';
import { Ambience } from './ambience.js';
import { createGeneratedTextures } from './generated-textures.js';
import { DEPTH, REDUCED_MOTION } from './look.js';
import { Exit } from './exit.js';
import { Flood } from './flood.js';
import { Surroundings } from './surroundings.js';
import { Scenery } from './scenery.js';
import { Snow } from './snow.js';
import { Figures } from './figures.js';
import { Ledges } from './ledges.js';
import { Lighting } from './lighting.js';

const { abs, exp, max, min, round, sin } = Math;

const MOONLIGHT = [0.82, 1, 0.6];
/** How much of the full resolution each choice in the menu draws. `auto` starts at 1 and goes down if it must. */
const QUALITIES = { high: 1, medium: 0.75, low: 0.55 };

/** Camera: units it looks ahead of her while she stands, and how fast it follows her and changes sides. */
const LOOK_AHEAD = 165;
const FOLLOW_SPEED = 11;
const LEAD_SPEED = 3.2;
/** A change of height up to this leaves it where it is. */
const STILL_HEIGHT = 240;

/** The camera, and the order in which everything is painted. Each part of the picture has its own class. */
export class Renderer {
  /** @param {import('./gl.js').Gl} gl */
  constructor(gl, assets) {
    this.gl = gl;
    this.assets = assets;
    this.shapes = createGeneratedTextures(gl);
    this.ambience = new Ambience(this);
    this.surroundings = new Surroundings(this);
    this.scenery = new Scenery(this);
    this.snow = new Snow(this);
    this.figures = new Figures(this);
    this.lighting = new Lighting(this);
    this.flood = new Flood(this);
    this.exit = new Exit(this);
    this.ledges = new Ledges(this);
    this.lead = 0;
    /** Height of the floor the picture is set for, see `moveCamera`. */
    this.floorY = 0;
    this.isFollowingUp = false;
    this.time = 0;
    this.camera = { x: 0, y: 0 };
    this.trauma = 0;
    /** Lowered when the machine cannot keep up. */
    this.quality = 1;
    this.isQualityFixed = false;
    this.canShake = true;
    /** The brightness the player chose. Below 1 the dark parts open up. */
    this.gamma = 1;
    this.resize();
  }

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
    // How far ahead of her it looks. It swings over slowly when she turns, while it holds on to her tightly, so a
    // quick step back does not drag the whole picture along.
    const ahead = heroine.vx * 0.3 + heroine.facing * LOOK_AHEAD;
    this.lead = cut ? ahead : this.lead + (ahead - this.lead) * (1 - exp(-dt * LEAD_SPEED));
    const isFraming = game.isEnding && game.endingWalk > 0;
    const targetX = isFraming
      ? (level.exit.x + (level.exit.isArch ? 180 : -430)) * scale - width * 0.5
      : staring
        ? (heroine.x - 620) * scale - width * 0.5
        : (heroine.x + this.lead) * scale - width * 0.5;
    // Stepping onto something a little higher or lower does not move the picture, on the street or on a roof. With a
    // real climb or fall it goes along until she stands again.
    if (cut || abs(heroine.cameraY - this.floorY) > STILL_HEIGHT) this.isFollowingUp = true;
    if (this.isFollowingUp) this.floorY = heroine.cameraY;
    if (heroine.grounded && !heroine.action) this.isFollowingUp = false;
    const targetY = -this.floorY * 0.9 * scale;
    if (cut) {
      this.lighting.cutLight = true;
      camera.x = targetX;
      camera.y = targetY;
    }
    camera.x += (targetX - camera.x) * (1 - exp(-dt * (isFraming ? 2.6 : staring ? 4 : FOLLOW_SPEED)));
    camera.x = max((level.minX - 300) * scale, min(camera.x, (level.maxX + 200) * scale - width));
    camera.y += (targetY - camera.y) * (1 - exp(-dt * 6));
  }

  /** Fixed shot used behind the title screen. */
  frameTitle() {
    this.camera.x = 1500 * this.scale - this.width * 0.5;
    this.camera.y = 0;
  }

  rect(x, y, width, height, tint, opacity = 1) {
    this.gl.image(this.shapes.pixel, x, y, width, height, { tint, opacity });
  }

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
    this.surroundings.lights = this.surroundings.findLights(game);
    this.figures.stepStance(dt, game);
    this.gl.beginScene();
    this.scenery.drawBackground();
    this.ambience.drawMiddle();
    this.figures.drawWatchers(game);
    this.scenery.drawStreet(game);
    this.figures.drawSnuffers(game);
    this.figures.drawMourners(game);
    this.figures.drawHousekeepers(game);
    if (!game.isEnding) this.snow.drawAvalanche(game);
    this.figures.drawPostmen(game);
    this.figures.drawAttendants(game);
    if (game.vanish < 1) this.figures.drawHeroine(game);
    this.exit.drawVeil(game);
    this.snow.drawFloodWave(game);
    // In the end it covers everything.
    if (game.isEnding) this.snow.drawAvalanche(game);
    this.ambience.drawPuffs(dt, game);
    for (const prop of this.level.props)
      if (prop.inFront)
        this.surroundings.art(prop.art, prop.x, prop.height, -prop.base, undefined, 1, DEPTH.front);
    this.scenery.drawClumps(true);
    this.gl.endFront();
    if (this.level.hasWater) this.scenery.drawWater();
    if (this.level.basins) this.flood.drawWater();
    this.lighting.drawFog();
    this.ambience.drawParticles(game);
    this.ambience.drawFront();
    this.lighting.drawLighting(dt, game);
    this.figures.drawCaught(game);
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
    if (this.level.basins) water.push(...this.flood.mirrors());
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

  /** Development aid: outlines every solid over the art. Toggle it with O. */
  drawCollision(game) {
    const { scale } = this;
    // The frame is finished, and finishing leaves another program behind.
    this.gl.useQuads();
    this.gl.blendNormal();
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
