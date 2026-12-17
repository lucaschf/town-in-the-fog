import { items } from '../game/game.js';
import { RUNG } from '../game/heroine.js';
import {
  GATE_1,
  GATE_2,
  GATE_3,
  LEVEL_END,
  PANEL_X,
  floorAt,
  isDark,
  isPit,
  level,
  line3Lamps,
} from '../game/level1.js';
import { clamp, smoothstep } from '../game/math.js';
import { heroineFrames, snufferFrames } from './assets.js';
import { BEAM_ORIGIN, createGeneratedTextures } from './generated-textures.js';
import { rgb } from './gl.js';

const { exp, max, min, round, sin } = Math;

const BLACK = rgb('#010607');
const FOG = rgb('#8cc48f');
const MOONLIGHT = [0.82, 1, 0.6];
/** The ladder art holds six rungs. The first rung of every ladder is at this height. */
const LADDER_RUNGS = 6;
const LADDER_WIDTH = 168;
const FIRST_RUNG = 43.5;
const WATCHER = [0.16, 0.2, 0.2];
const EYES = rgb('#cfe0a8');
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CHALK = rgb('#c9fff0');
const CABLE_LIGHT = rgb('#8f8062');
/** Height of the pick-ups, in units. */
const ITEM_SIZE = { fuse: 130, key: 145, note: 120 };

/** Units per pixel of the Snuffer art. */
const SNUFFER_SCALE = 1.45;
const GATE_HEIGHT = 1000;
/** Where the lantern hangs, measured from `lamp.x` on the street. */
const LANTERN = { x: 289, y: -826 };
const LINE_3_HEIGHT = 1060;

export class Renderer {
  /** @param {import('./gl.js').Gl} gl */
  constructor(gl, assets) {
    this.gl = gl;
    this.assets = assets;
    this.shapes = createGeneratedTextures(gl);
    this.time = 0;
    this.camera = { x: 0, y: 0 };
    this.ambient = 0.5;
    /** Lowered when the machine cannot keep up. */
    this.quality = 1;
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

  lowerQuality() {
    if (this.quality <= 0.55) return;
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
    const { heroine, chaser } = game;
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
    camera.x = max((level.minX - 300) * scale, min(camera.x, (LEVEL_END + 900) * scale - width));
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

  /** Draws art standing on `y`, centered on `x`, `height` units tall. */
  art(name, x, height, y = 0) {
    const texture = this.assets.art[name];
    const width = (height * texture.width) / texture.height;
    if (!this.isVisible(x - width / 2, width)) return;
    const { scale } = this;
    this.gl.image(
      texture,
      this.screenX(x - width / 2),
      this.screenY(y) - height * scale,
      width * scale,
      height * scale,
    );
  }

  // ------------------------------------------------------------------ frame

  draw(dt, game) {
    this.time += dt;
    this.streetY = this.horizon + this.camera.y;
    this.gl.beginScene();
    this.drawBackground();
    this.drawWatchers(game);
    this.drawStreet(game);
    this.drawSnuffers(game);
    this.drawHeroine(game);
    for (const prop of level.props) if (prop.inFront) this.art(prop.art, prop.x, prop.height, -prop.base);
    this.drawFog();
    this.drawLighting(dt, game);
    this.drawCaught(game);
  }

  drawBackground() {
    const { assets, camera, gl, height, scale, width } = this;
    const skyHeight = max(height * 1.18, (width * 1.12) / 1.5);
    const skyWidth = skyHeight * 1.5;
    const progress = clamp(camera.x / (level.maxX * scale), 0, 1);
    const skyY = -height * 0.06 + camera.y * 0.05 - (skyHeight - height * 1.18) * 0.2;
    gl.image(assets.art.sky, -(skyWidth - width) * progress, skyY, skyWidth, skyHeight);

    const { houses } = assets.art;
    const housesHeight = 2350 * scale;
    const housesWidth = (housesHeight * houses.width) / houses.height;
    const offset = (camera.x * 0.35) / housesWidth;
    const top = this.horizon + camera.y * 0.42 - housesHeight + 30 * scale;
    const bottom = top + housesHeight;
    gl.image(houses, 0, top, width, housesHeight, { uv: [offset, 0, offset + width / housesWidth, 1] });
    gl.image(this.shapes.verticalFade, 0, top + housesHeight * 0.3, width, housesHeight * 0.7, {
      tint: FOG,
      opacity: 0.69,
    });
    if (bottom < height) this.rect(0, bottom - 1, width, height - bottom + 1, FOG);
    this.rect(0, 0, width, height, rgb('#06201f'), 0.5);
  }

  drawStreet(game) {
    const { assets, gl, scale } = this;
    for (const b of level.buildings) {
      if (!this.isVisible(b.x, b.width)) continue;
      gl.image(
        assets.art[b.art],
        this.screenX(b.x),
        this.screenY(-b.height),
        b.width * scale,
        b.height * scale,
      );
    }
    this.drawGround();
    for (const ladder of level.ladders) this.drawLadder(ladder);
    for (const prop of level.props) if (!prop.inFront) this.art(prop.art, prop.x, prop.height, -prop.base);
    this.drawGate(GATE_1, game.gate1);
    this.drawGate(GATE_2, game.gate2);
    this.drawGate(GATE_3, game.gate3);
    this.drawLine3();
    for (const item of items) if (item.isVisible(game.flags)) this.drawItem(item);
    for (const lamp of level.lamps) if (this.isVisible(lamp.x - 400, 1200)) this.drawLamp(lamp);
  }

  drawGround() {
    const { assets, camera, gl, height, scale, streetY, width } = this;
    const { ground } = assets.art;
    const size = 2.2 * scale;
    const tileWidth = ground.width * size;
    const tileHeight = ground.height * size;
    // The paving stones start 26 pixels below the top of the art, under the weeds.
    const top = streetY - 26 * size;
    if (top >= height) return;

    for (const [start, end] of level.pits) {
      if (!this.isVisible(start, end - start)) continue;
      const x = this.screenX(start);
      const pitWidth = (end - start) * scale;
      this.rect(x, streetY - 4 * scale, pitWidth, height, rgb('#17453c'));
      gl.image(this.shapes.verticalFade, x, streetY - 4 * scale, pitWidth, 330 * scale, { tint: BLACK });
      this.rect(x, streetY + 325 * scale, pitWidth, height, BLACK);
    }

    let start = level.minX - 4000;
    for (const [pitStart, pitEnd] of [...level.pits, [level.maxX + 4000, null]]) {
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
      const from = max(0, start);
      const to = min(end, start + piece);
      const uv = [0, 1 - (to - start) / piece, 1, 1 - (from - start) / piece];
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
    const texture = this.assets.art.gate;
    const { gl, scale } = this;
    const unitWidth = (GATE_HEIGHT * texture.width) / texture.height;
    if (!this.isVisible(x - unitWidth / 2, unitWidth)) return;
    const left = this.screenX(x - unitWidth / 2);
    const top = this.screenY(-GATE_HEIGHT);
    const width = unitWidth * scale;
    const height = GATE_HEIGHT * scale;
    const leaf = width * 0.3 * (1 - 0.86 * smoothstep(0, 1, open));
    gl.image(texture, left + width * 0.2, top, leaf, height, { uv: [0.2, 0, 0.5, 1] });
    gl.image(texture, left + width * 0.8 - leaf, top, leaf, height, { uv: [0.5, 0, 0.8, 1] });
    gl.image(texture, left, top, width * 0.2, height, { uv: [0, 0, 0.2, 1] });
    gl.image(texture, left + width * 0.8, top, width * 0.2, height, { uv: [0.8, 0, 1, 1] });
  }

  /** The cable that joins the three lamps to the panel. It shows which lamps matter. */
  drawLine3() {
    const { scale } = this;
    const start = line3Lamps[0].x + 190;
    if (!this.isVisible(start, PANEL_X - start)) return;
    const thickness = max(2, 9 * scale);
    const top = this.screenY(-LINE_3_HEIGHT);
    const width = (PANEL_X - start) * scale;
    this.rect(this.screenX(start), top, width, thickness, BLACK, 0.9);
    this.rect(this.screenX(start), top, width, max(1, 2 * scale), CABLE_LIGHT, 0.8);
    this.rect(this.screenX(PANEL_X), top, thickness, (LINE_3_HEIGHT - 625) * scale, BLACK, 0.9);
    this.art('signal-bulbs', PANEL_X, 146, -608);
  }

  /** One light over the panel for each lamp of the line, on while that lamp burns. */
  drawLine3Lights(game) {
    const { gl, scale, shapes } = this;
    if (!this.isVisible(PANEL_X - 300, 600)) return;
    line3Lamps.forEach((lamp, i) => {
      const on = lamp.lit || game.flags.gate3Open;
      const x = this.screenX(PANEL_X + (i - 1) * 95);
      const y = this.screenY(-715);
      if (on) gl.spot(shapes.disc, x, y, 36 * scale, rgb('#c8ff7a'), 0.75);
      gl.spot(shapes.halo, x, y, (on ? 130 : 48) * scale, rgb(on ? '#c8ff7a' : '#ff5a3c'), on ? 0.9 : 0.45);
    });
  }

  /** Drawn over the darkness, so they keep glowing for a moment after the light goes off. */
  drawMarks(game) {
    const { assets, gl, scale, time } = this;
    level.marks.forEach(({ art, x, height, size }, i) => {
      const glow = game.markGlow[i];
      if (glow <= 0) return;
      const texture = assets.art[art];
      const width = (size * texture.width) / texture.height;
      if (!this.isVisible(x - width / 2, width)) return;
      const opacity = smoothstep(0, 1, glow) * (0.85 + 0.08 * sin(time * 3 + i));
      gl.image(
        texture,
        this.screenX(x - width / 2),
        this.screenY(-height - size / 2),
        width * scale,
        size * scale,
        { opacity, tint: CHALK },
      );
    });
  }

  /** A faint glint on the red grips, so an unlit lamp can be found in the dark. */
  drawLevers(opacity) {
    if (opacity <= 0) return;
    for (const lamp of level.lamps) {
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
      gl.spot(lever, this.screenX(lamp.x), this.screenY(-330), 120 * scale);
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
    const { anchor } = snufferFrames[snuffer.frame];
    const texture = this.assets.snuffer[snuffer.frame];
    const size = SNUFFER_SCALE * this.scale;
    return {
      texture,
      size,
      anchor,
      x: this.screenX(snuffer.x),
      y: this.streetY + (12 + sin(this.time * 2.2 + snuffer.id) * 9) * this.scale,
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
    level.watchers.forEach((watcher, i) => {
      const { opacity } = game.watchers[i];
      if (opacity <= 0 || !this.isVisible(watcher.x - 300, 600)) return;
      const { texture, size, left, top } = this.placeWatcher(watcher);
      this.gl.image(texture, left, top, texture.width * size, texture.height * size, {
        tint: WATCHER,
        opacity: opacity * 0.95,
      });
    });
  }

  drawWatcherEyes(game) {
    const { gl, scale, shapes } = this;
    level.watchers.forEach((watcher, i) => {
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
  drawCaught({ heroine }) {
    const t = heroine.actionTime;
    if (!heroine.isFainted || heroine.faintCause !== 'caught' || t > 0.75) return;
    const { gl, height, time, width } = this;
    const texture = this.assets.art['snuffer-face'];
    const opacity = smoothstep(0, 0.05, t) * (1 - smoothstep(0.5, 0.75, t));
    const zoom = 1.04 + (REDUCED_MOTION ? 0 : 0.4 * smoothstep(0, 0.6, t));
    const size = max(width / texture.width, height / texture.height) * zoom;
    const shake = REDUCED_MOTION ? 0 : 14 * this.scale * (1 - t);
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
    if (REDUCED_MOTION || fear <= 0 || game.isEnding) return 1;
    const wave = sin(this.time * 7.3) * sin(this.time * 3.1 + 1);
    const limit = 0.75 - fear * 0.45;
    return 1 - 0.85 * smoothstep(limit, limit + 0.1, wave);
  }

  drawSnuffers(game) {
    for (const snuffer of game.snuffers) {
      const { texture, anchor, x, y, dir, width, height } = this.placeSnuffer(snuffer);
      if (x < -width * 1.5 || x > this.width + width * 1.5) continue;
      const left = dir > 0 ? x - width * anchor : x - width * (1 - anchor);
      const uv = dir > 0 ? undefined : [1, 0, 0, 1];
      this.gl.image(texture, left, y - height, width, height, { opacity: snuffer.opacity, uv });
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
      y: this.screenY(heroine.y + 3) - up * heroine.squash * heroine.breathScale * this.scale,
    };
  }

  drawHeroine({ heroine }) {
    const { gl, scale, shapes } = this;
    const frame = heroineFrames[heroine.frame];
    const texture = this.assets.heroine[heroine.frame];
    const x = this.screenX(heroine.x);
    const y = this.screenY(heroine.y + 3);
    const size = scale / frame.pixelsPerUnit;
    const sizeX = heroine.drawFacing * (2 - heroine.squash) * size;
    const sizeY = heroine.squash * heroine.breathScale * size;

    if (heroine.action === '' || heroine.isFainted) this.drawShadow(heroine, x);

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
      MOONLIGHT,
    );
  }

  drawShadow(heroine, x) {
    const { scale } = this;
    const ground = floorAt(heroine.x, heroine.y);
    if (isPit(ground)) return;
    const altitude = heroine.y - ground;
    const lying = heroine.frame === 'faint-3';
    const radius = (lying ? 330 : 105) * scale * max(0.5, 1 + altitude / 700);
    const centerX = x + (lying ? 110 * heroine.facing * scale : 0);
    this.gl.image(this.shapes.disc, centerX - radius, this.screenY(ground - 7), radius * 2, 24 * scale, {
      tint: BLACK,
      opacity: 0.5 * max(0.2, 1 + altitude / 500),
    });
  }

  // ------------------------------------------------------------------ atmosphere

  drawFog() {
    const { camera, gl, scale, shapes, streetY, time, width } = this;
    for (let i = 0; i < 9; i++) {
      const bankWidth = (2200 + i * 190) * scale;
      const bankHeight = (420 + ((i * 71) % 220)) * scale;
      const speed = (20 + i * 9) * scale;
      const parallax = 1 + ((i * 37) % 5) * 0.06;
      const loop = width + bankWidth * 2;
      const drift = i * 1139 * scale + time * speed - camera.x * parallax;
      const x = (((drift % loop) + loop) % loop) - bankWidth;
      const y = streetY - bankHeight * 0.62 + ((i * 53) % 60) * scale;
      gl.image(shapes.fog, x, y, bankWidth, bankHeight, { opacity: 0.5 + 0.3 * sin(time * 0.3 + i) });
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
    const dark = isDark(heroine.x, heroine.y);
    const target = dark
      ? 0.94
      : heroine.y < -1200
        ? 0.42
        : game.chaser
          ? 0.5
          : heroine.x < 6000
            ? 0.52
            : 0.64;
    this.ambient += (target - this.ambient) * (this.cutLight ? 1 : 1 - exp(-dt * 2));
    this.cutLight = false;
    // 0 in the open street, 1 in a dark zone. Without the phone she only sees what is next to her.
    const blindness = clamp((this.ambient - 0.66) / 0.28, 0, 1);

    const tip = game.lightOn && !heroine.action && heroine.mode !== 'crouch' ? this.phoneTip(heroine) : null;
    const facing = heroine.drawFacing;
    const power = this.phonePower(game);
    const litLamps = level.lamps.filter((lamp) => lamp.lit && this.isVisible(lamp.x - 1300, 3200));

    gl.withDarkness(this.ambient, () => {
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
      if (tip) {
        this.drawBeam(tip, facing, 2500 * scale, power);
        gl.spot(shapes.light, tip.x, tip.y, 330 * scale, undefined, 0.6 * power);
      }
    });

    gl.blendAdd();
    for (const lamp of litLamps) {
      const x = this.screenX(lamp.x + LANTERN.x);
      gl.spot(shapes.halo, x, this.screenY(LANTERN.y), 720 * scale, rgb('#8f9a3a'), 0.5);
    }
    if (tip) {
      gl.spot(shapes.halo, tip.x, tip.y, 85 * scale, rgb('#c8fff6'), 0.7 * power);
      this.drawBeam(tip, facing, 2100 * scale, 0.16 * power, rgb('#a8ffe8'));
    }
    this.drawLine3Lights(game);
    this.drawMarks(game);
    this.drawWatcherEyes(game);
    this.drawLevers(blindness);
    this.drawSnufferEyes(game);
    gl.blendNormal();

    gl.image(shapes.vignette, 0, 0, this.width, this.height, { tint: BLACK, opacity: 0.95 });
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
    for (const { x0, x1, top, bottom } of level.solids) {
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
