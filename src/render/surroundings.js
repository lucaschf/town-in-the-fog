import { clamp, smoothstep } from '../game/math.js';
import { rgb } from './gl.js';
import { BLACK, DEPTH, REDUCED_MOTION, LANTERN } from './look.js';

const { max, min, sin } = Math;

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
/** What each place does to the things in it, unless its `scenery.air` says otherwise. */
const AIR = { ambient: [0.84, 0.97, 0.88], bounce: [0.1, 0.2, 0.16], mist: '#1d4a40' };
const NO_LAMP = { x: 0, y: -1, strength: 0, color: [0, 0, 0] };
const LAMPLIGHT = rgb('#dfe07a');
const FIRELIGHT = rgb('#ffa04a');
const PHONELIGHT = rgb('#a8f4ee');

/** What ties every thing to its place: the light that falls on it, the air before it and the shadows it casts. */
export class Surroundings {
  /** @param {import('./renderer.js').Renderer} view */
  constructor(view) {
    this.view = view;
    /** The lights of this frame, see `findLights`. */
    this.lights = [];
  }

  /** The lights that fall on things this frame: lamps, candles, fires and the phone. */
  findLights(game) {
    const lights = [];
    for (const lamp of this.view.level.lamps)
      if (lamp.power > 0.01 && this.view.isVisible(lamp.x - 1500, 3600))
        lights.push({
          x: lamp.x + LANTERN.x,
          y: LANTERN.y,
          reach: 1500,
          power: lamp.power,
          color: LAMPLIGHT,
        });
    for (const { glow, x, dir } of game.snuffers)
      if (glow > 0.02) lights.push({ x: x + dir * 280, y: -860, reach: 900, power: glow, color: LAMPLIGHT });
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
    const { ambient, bounce, mist: mistColor } = { ...AIR, ...this.view.level.scenery.air };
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
    const { gl, scale } = this.view;
    const [left, top, width, height] = box;
    const foot = top + height;
    const lamp = this.lampAt(x, -300);
    // Without a lamp, the moon is high on the right.
    const from = lamp.strength > 0.08 ? lamp.x : 0.55;
    const opacity = strength * (0.42 + 0.3 * lamp.strength);
    const length = min(height * 0.2, 74 * scale);
    {
      const shift = (from > 0 ? -1 : 1) * min(46 * scale, 16 * scale + width * 0.06);
      for (const wall of this.view.level.buildings) {
        const wallLeft = this.view.screenX(wall.x);
        const wallWidth = wall.width * scale;
        if (wallLeft > left + width + 60 * scale || wallLeft + wallWidth < left - 60 * scale) continue;
        const wallTop = this.view.screenY(-wall.height) + 60 * scale;
        gl.clip(wallLeft, wallTop, wallWidth, this.view.streetY - wallTop);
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
    const texture = this.view.assets.art[name];
    const width = ((height * texture.width) / texture.height) * stretch;
    if (!this.view.isVisible(x - width / 2, width)) return;
    const { scale } = this.view;
    const left = this.view.screenX(x - width / 2);
    // What stands on the ground stands a little way into it.
    const isGrounded = y === 0;
    const top = this.view.screenY(isGrounded ? depth : y) - height * scale;
    const isBackdrop = Boolean(tint);
    if (isGrounded)
      this.castShadows(texture, [left, top, width * scale, height * scale], [0, 0, 1, 1], x, {
        strength: isBackdrop ? 0.7 : 1,
      });
    const lean = REDUCED_MOTION ? 0 : (LEAN[name] ?? 0) * this.gust(x);
    const margin = width * Math.abs(lean) * 1.5;
    const u = margin / width;
    const rim = max(2.4 * scale, this.view.pixelRatio);
    this.view.gl.creature(
      texture,
      [left - margin * scale, top, (width + 2 * margin) * scale, height * scale],
      [-u, 0, 1 + u, 1],
      {
        pixel: [rim / (width * scale), rim / (height * scale)],
        rimColor: this.view.level.scenery.isIndoors ? WINDOW_LIGHT : this.view.moonlight,
        rimAmount: tint ? 0.16 : 0.3,
        // Neighbours do not move together.
        time: this.view.time + x * 0.013,
        tint,
        lean,
        air: this.airAt(x, y - height * 0.5, { mist: isBackdrop ? 0.34 : 0.16 }),
      },
    );
  }

  /** The wind comes and goes. Inside the house it is only a draught. */
  gust(x) {
    const wave = sin(this.view.time * 0.37 + x * 0.0002) + 0.6 * sin(this.view.time * 0.83 + x * 0.0005);
    return this.view.level.scenery.isIndoors ? 0.7 : 0.75 + 0.45 * wave;
  }

  /** Draws a creature with the moonlight on its edges. `size` is pixels per texture pixel. */
  creature(texture, left, top, size, dir, { tint, opacity = 1, sway = 0, isGrounded = true } = {}) {
    const { width, height } = texture;
    const x = (left + (width * size) / 2 + this.view.camera.x) / this.view.scale;
    const y = (top + (height * size) / 2 - this.view.streetY) / this.view.scale;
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
    const rim = max(2.6 * this.view.scale, this.view.pixelRatio) / size;
    this.view.gl.creature(
      texture,
      [left - margin * size, top, (width + 2 * margin) * size, height * size],
      dir > 0 ? [-u, 0, 1 + u, 1] : [1 + u, 0, -u, 1],
      {
        pixel: [(rim / width) * dir, rim / height],
        rimColor: this.view.moonlight,
        time: this.view.time,
        tint,
        opacity,
        sway,
        air: this.airAt(x, y, { mirrored: dir < 0 }),
      },
    );
  }

  /** Soft dark patch that puts a thing on the ground instead of in front of it. */
  groundShadow(x, radius, opacity = 0.5, height = -DEPTH.prop) {
    const { scale } = this.view;
    this.view.gl.image(
      this.view.shapes.halo,
      this.view.screenX(x - radius * 1.5),
      this.view.screenY(-height) - 29 * scale,
      radius * 3 * scale,
      58 * scale,
      { tint: BLACK, opacity },
    );
  }

  /** Drawn over the darkness, so they keep glowing for a moment after the light goes off. */
  /** Racks that are lit, dimming in their last seconds. */
  burningCandles(game) {
    return (game.candleTime ?? []).flatMap((time, i) => {
      if (time <= 0) return [];
      const flicker = 0.94 + 0.06 * sin(this.view.time * 8 + i) * sin(this.view.time * 3.3);
      return [{ x: this.view.level.candles[i].x, power: smoothstep(0, 3, time) * flicker }];
    });
  }

  /** Barrels that burn, dimming in their last seconds. */
  burningFires(game) {
    return (game.fireTime ?? []).flatMap((left, i) => {
      if (left <= 0) return [];
      const flicker = 0.9 + 0.1 * sin(this.view.time * 11 + i) * sin(this.view.time * 4.7);
      return [{ x: this.view.level.fires[i].x, power: (0.35 + 0.65 * smoothstep(0, 8, left)) * flicker }];
    });
  }

  /** The phone falters when he is near. 1 is full light. */
  phonePower(game) {
    const fear = clamp(1 - game.threatDistance / 1900, 0, 1);
    if (REDUCED_MOTION || !game.phoneFalters || fear <= 0 || game.isEnding) return 1;
    const wave = sin(this.view.time * 7.3) * sin(this.view.time * 3.1 + 1);
    const limit = 0.75 - fear * 0.45;
    return 1 - 0.85 * smoothstep(limit, limit + 0.1, wave);
  }
}
