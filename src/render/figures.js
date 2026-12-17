import { isPit } from '../game/level.js';
import { CLOCK_PERIOD } from '../game/mansion/mansion.js';
import { smoothstep } from '../game/math.js';
import {
  attendantFrames,
  heroineFrames,
  housekeeperFrames,
  mournerFrames,
  postmanFrames,
  snufferFrames,
} from './assets.js';
import { rgb } from './gl.js';
import { BLACK, DEPTH, REDUCED_MOTION } from './look.js';

const { exp, max, sin } = Math;

const WATCHER = [0.16, 0.2, 0.2];
const EYES = rgb('#cfe0a8');
/** Units per pixel of the mourner art. */
const MOURNER_SCALE = 0.95;
const HOUSEKEEPER_SCALE = 0.82;
const ATTENDANT_SCALE = 0.95;
const POSTMAN_SCALE = 0.84;
const SOUND = rgb('#9fe8dc');
const CHIME = rgb('#d8b45a');
/** Units per pixel of the Snuffer art. */
const SNUFFER_SCALE = 1.45;

/** Everybody: the heroine, the creatures, those who watch from afar, and the sounds she makes. */
export class Figures {
  /** @param {import('./renderer.js').Renderer} view */
  constructor(view) {
    this.view = view;
  }

  /** Screen placement of a Snuffer, shared by his body and his glowing eyes. */
  placeSnuffer(snuffer) {
    const { anchor, scale = 1 } = snufferFrames[snuffer.frame];
    const texture = this.view.assets.snuffer[snuffer.frame];
    const size = SNUFFER_SCALE * scale * this.view.scale;
    return {
      texture,
      size,
      anchor,
      x: this.view.screenX(snuffer.x),
      y:
        this.view.streetY + (DEPTH.figure - 4 + sin(this.view.time * 2.2 + snuffer.id) * 9) * this.view.scale,
      dir: snuffer.dir > 0 || snuffer.frame === 'stare' ? 1 : -1,
      width: texture.width * size,
      height: texture.height * size,
    };
  }

  drawSnuffers(game) {
    for (const snuffer of game.snuffers) {
      const { texture, size, anchor, x, y, dir, width, height } = this.placeSnuffer(snuffer);
      if (x < -width * 1.5 || x > this.view.width + width * 1.5) continue;
      const left = dir > 0 ? x - width * anchor : x - width * (1 - anchor);
      this.view.surroundings.groundShadow(snuffer.x, 190, 0.6 * snuffer.opacity, -DEPTH.figure);
      this.view.surroundings.creature(texture, left, y - height, size, dir, {
        opacity: snuffer.opacity,
        sway: 0.035,
      });
    }
  }

  /** Where the light he took burns, inside his bell, or null. */
  litBell(snuffer) {
    const { bell } = snufferFrames[snuffer.frame];
    if (!bell || snuffer.glow <= 0) return null;
    const { texture, size, anchor, x, y, dir } = this.placeSnuffer(snuffer);
    return {
      x: x + (bell[0] - texture.width * anchor) * size * dir,
      y: y - (texture.height - bell[1]) * size,
    };
  }

  drawSnufferEyes(game) {
    const { gl, scale, shapes } = this.view;
    for (const snuffer of game.snuffers) {
      const { texture, size, anchor, x, y, dir } = this.placeSnuffer(snuffer);
      const angry = snuffer.isAggressive;
      const bell = this.litBell(snuffer);
      if (bell) {
        gl.spot(shapes.halo, bell.x, bell.y, 260 * scale, rgb('#a8b450'), 0.75 * snuffer.glow);
        gl.spot(shapes.disc, bell.x, bell.y, 20 * scale, rgb('#f3ffb0'), snuffer.glow);
      }
      for (const [eyeX, eyeY] of snufferFrames[snuffer.frame].eyes) {
        const sx = x + (eyeX - texture.width * anchor) * size * dir;
        const sy = y - (texture.height - eyeY) * size;
        const glow = rgb(angry ? '#c8e650' : '#a8cf5a');
        // They burn brighter as he takes a light in.
        const fed = snuffer.glow * (1 - snuffer.glow) * 4;
        gl.spot(
          shapes.halo,
          sx,
          sy,
          ((angry ? 80 : 55) + 50 * fed) * scale,
          glow,
          snuffer.opacity * (angry ? 0.6 : 0.5 + 0.3 * fed),
        );
        gl.spot(shapes.disc, sx, sy, (angry ? 10 : 7) * scale, rgb('#f4ffc0'), snuffer.opacity);
      }
    }
  }

  /** Screen box of a figure that stands and stares. */
  placeWatcher({ x, height }) {
    const texture = this.view.assets.snuffer.stare;
    const size = SNUFFER_SCALE * 0.86 * this.view.scale;
    const left = this.view.screenX(x) - texture.width * snufferFrames.stare.anchor * size;
    return { texture, size, left, top: this.view.screenY(-height) - texture.height * size };
  }

  drawWatchers(game) {
    this.view.level.watchers.forEach((watcher, i) => {
      const { opacity } = game.watchers[i];
      if (opacity <= 0 || !this.view.isVisible(watcher.x - 300, 600)) return;
      const { texture, size, left, top } = this.placeWatcher(watcher);
      this.view.surroundings.creature(texture, left, top, size, 1, {
        tint: WATCHER,
        opacity: opacity * 0.95,
        sway: 0.03,
        isGrounded: false,
      });
    });
  }

  drawWatcherEyes(game) {
    const { gl, scale, shapes } = this.view;
    this.view.level.watchers.forEach((watcher, i) => {
      const { opacity } = game.watchers[i];
      if (opacity <= 0 || !this.view.isVisible(watcher.x - 300, 600)) return;
      const { size, left, top } = this.placeWatcher(watcher);
      for (const [eyeX, eyeY] of snufferFrames.stare.eyes) {
        gl.spot(shapes.halo, left + eyeX * size, top + eyeY * size, 34 * scale, EYES, 0.35 * opacity);
        gl.spot(shapes.disc, left + eyeX * size, top + eyeY * size, 5 * scale, EYES, opacity);
      }
    });
  }

  drawMourners({ mourners }) {
    this.drawFigures(mourners, this.view.assets.mourner, mournerFrames, MOURNER_SCALE, {
      sink: 8,
      shadow: 170,
    });
  }

  drawHousekeepers({ housekeepers = [] }) {
    const { housekeeper } = this.view.assets;
    this.drawFigures(housekeepers, housekeeper, housekeeperFrames, HOUSEKEEPER_SCALE, { sway: 0.008 });
  }

  /** Pixels on the screen for each pixel of his drawing. */
  attendantSize(frame) {
    return ATTENDANT_SCALE * attendantFrames[frame].scale * this.view.scale;
  }

  drawAttendants({ attendants = [], waiters = [] }) {
    const { attendant } = this.view.assets;
    this.drawFigures([...attendants, ...waiters], attendant, attendantFrames, ATTENDANT_SCALE, {
      sway: 0.01,
    });
  }

  drawPostmen({ postmen = [] }) {
    this.drawFigures(postmen, this.view.assets.postman, postmanFrames, POSTMAN_SCALE, {
      sink: 12,
      sway: 0.006,
    });
  }

  /** Creatures that stand on the ground. `sink` is how deep their feet go into it. */
  drawFigures(figures, textures, frames, unit, { sink = 6, sway = 0, shadow = 150 }) {
    for (const { frame, x: figureX, dir, lift = 0, opacity = 1 } of figures) {
      const texture = textures[frame];
      const { anchor, scale = 1 } = frames[frame];
      const size = unit * scale * this.view.scale;
      const width = texture.width * size;
      const x = this.view.screenX(figureX);
      if (x < -width * 1.5 || x > this.view.width + width * 1.5) continue;
      const left = dir > 0 ? x - width * anchor : x - width * (1 - anchor);
      this.view.surroundings.groundShadow(figureX, shadow, 0.85, lift - DEPTH.figure);
      this.view.surroundings.creature(
        texture,
        left,
        this.view.screenY(DEPTH.figure + sink - 6 - lift) - texture.height * size,
        size,
        dir,
        {
          sway,
          opacity,
          isGrounded: lift < 5,
        },
      );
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
      x: this.view.screenX(heroine.x) + heroine.drawFacing * (2 - heroine.squash) * forward * this.view.scale,
      y:
        this.view.screenY(heroine.y + this.stance) -
        up * heroine.squash * heroine.breathScale * this.view.scale,
    };
  }

  drawHeroine({ heroine }) {
    const { gl, scale } = this.view;
    const frame = heroineFrames[heroine.frame];
    const texture = this.view.assets.heroine[heroine.frame];
    const x = this.view.screenX(heroine.x);
    const y = this.view.screenY(heroine.y + this.stance);
    const size = scale / frame.pixelsPerUnit;
    const sizeX = heroine.drawFacing * (2 - heroine.squash) * size;
    const sizeY = heroine.squash * heroine.breathScale * size;

    if (heroine.action === '' || heroine.isFainted) this.drawShadow(heroine, x);
    const isOnStreet = heroine.y > -3 && !isPit(this.view.level.floorAt(heroine.x, heroine.y));
    if (heroine.action === '')
      this.view.surroundings.castShadows(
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
        this.view.assets.art.phone,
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
    const rimWidth = max(2.6 * scale, this.view.pixelRatio) / size;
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
      this.view.moonlight,
      this.view.surroundings.airAt(heroine.x, heroine.y - 330, {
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

  drawShadow(heroine, x) {
    const { scale } = this.view;
    const ground = this.view.level.floorAt(heroine.x, heroine.y);
    if (isPit(ground)) return;
    const altitude = heroine.y - ground;
    const lying = heroine.frame === 'faint-3';
    const radius = (lying ? 330 : 105) * scale * max(0.5, 1 + altitude / 700);
    const centerX = x + (lying ? 110 * heroine.facing * scale : 0);
    this.view.gl.image(
      this.view.shapes.disc,
      centerX - radius,
      this.view.screenY(ground + this.stance - 11),
      radius * 2,
      24 * scale,
      {
        tint: BLACK,
        opacity: 0.7 * max(0.2, 1 + altitude / 500),
      },
    );
  }

  /** His face fills the screen for a moment when he catches her. */
  drawCaught(game) {
    const { heroine } = game;
    const t = heroine.actionTime;
    if (!heroine.isFainted || heroine.faintCause !== 'caught' || t > 0.75) return;
    const { gl, height, time, width } = this.view;
    const texture = this.view.assets.art[game.face];
    const opacity = smoothstep(0, 0.05, t) * (1 - smoothstep(0.5, 0.75, t));
    const zoom = 1.04 + (REDUCED_MOTION ? 0 : 0.4 * smoothstep(0, 0.6, t));
    const size = max(width / texture.width, height / texture.height) * zoom;
    const shake = REDUCED_MOTION || !this.view.canShake ? 0 : 14 * this.view.scale * (1 - t);
    const w = texture.width * size;
    const h = texture.height * size;
    const x = (width - w) / 2 + shake * sin(time * 61);
    const y = (height - h) * 0.3 + shake * sin(time * 47);
    this.view.rect(0, 0, width, height, BLACK, opacity);
    gl.image(texture, x, y, w, h, { opacity });
  }

  /** Rings on the floor: how far each of her sounds goes, and the clocks and records that cover them. */
  drawSounds(game) {
    if (!game.noises || !game.recordTime) return;
    const { gl, scale, shapes, time } = this.view;
    const draw = (x, y, radius, tint, opacity) => {
      if (opacity <= 0.01) return;
      const r = radius * scale;
      gl.image(shapes.ring, this.view.screenX(x) - r, this.view.screenY(y) - r * 0.1, r * 2, r * 0.2, {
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
      for (const { x } of this.view.level.clocks)
        gl.spot(
          shapes.halo,
          this.view.screenX(x),
          this.view.screenY(-860),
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
    for (const { x } of this.view.level.clocks) {
      if (!game.isStriking || !this.view.isVisible(x - 2700, 5400)) continue;
      wave(x, 3);
      gl.spot(shapes.halo, this.view.screenX(x), this.view.screenY(-860), 330 * scale, CHIME, 0.6);
    }
    this.view.level.gramophones.forEach(({ x }, i) => {
      if (game.recordTime[i] <= 0 || !this.view.isVisible(x - 2700, 5400)) return;
      wave(x, 2);
      gl.spot(shapes.halo, this.view.screenX(x), this.view.screenY(-470), 260 * scale, CHIME, 0.5);
    });
  }
}
