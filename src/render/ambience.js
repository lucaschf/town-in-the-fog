import { rgb } from './gl.js';

const { abs, cos, floor, max, sin } = Math;

const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DARK = rgb('#03100f');

/** Same number for the same input, from 0 to 1. Keeps the scenery in place without storing it. */
const random = (n) => {
  const x = sin(n * 127.1 + 311.7) * 43758.5453;
  return x - floor(x);
};
const wrap = (value, size) => ((value % size) + size) % size;

/**
 * Everything that only makes the place feel alive: distant facades, things close to the lens, dust, leaves,
 * moths and crows. It changes nothing in the game.
 */
export class Ambience {
  /** @param {import('./renderer.js').Renderer} view */
  constructor(view) {
    this.view = view;
  }

  /** Between the far layer and the street, half lost in the fog. */
  drawMiddle() {
    const { view } = this;
    const { assets, camera, gl, scale, width } = view;
    const { middle, fog } = view.level.scenery;
    if (!middle) return;
    const speed = 0.66;
    const step = middle.step * scale;
    const first = floor((camera.x * speed) / step) - 1;
    const haze = rgb(fog).map((c, i) => c * 0.34 + DARK[i] * 0.4);
    for (let i = first; i * step - camera.x * speed < width + step; i++) {
      if (random(i) < 0.2) continue;
      const texture = assets.art[middle.art[floor(random(i + 50) * middle.art.length)]];
      const height = middle.height * (0.82 + 0.36 * random(i + 9)) * scale;
      const w = (height * texture.width) / texture.height;
      const x = i * step - camera.x * speed + (random(i + 3) - 0.5) * step * 0.4;
      const y = view.horizon + camera.y * 0.72 - height + 60 * scale;
      gl.image(texture, x, y, w, height, { haze, hazeAmount: 0.8, blur: 1 });
    }
    gl.image(view.shapes.verticalFade, 0, view.horizon + camera.y * 0.72 - 700 * scale, width, 760 * scale, {
      tint: rgb(fog).map((c) => c * 0.5),
      opacity: 0.55,
    });
  }

  /** Dark and out of focus, between the street and the lens. */
  drawFront() {
    const { view } = this;
    const { assets, camera, gl, height, scale, width } = view;
    const { front } = view.level.scenery;
    if (!front) return;
    const speed = 1.42;
    const step = front.step * scale;
    const first = floor((camera.x * speed) / step) - 1;
    for (let i = first; i * step - camera.x * speed < width + step; i++) {
      const [art, size, sink] = front.art[floor(random(i + 200) * front.art.length)];
      const texture = assets.art[art];
      const h = size * (0.9 + 0.25 * random(i + 7)) * scale;
      const w = (h * texture.width) / texture.height;
      const x = i * step - camera.x * speed + (random(i + 31) - 0.5) * step * 0.5;
      const sway = 6 * scale * sin(view.time * 0.7 + i);
      const y = height - h + sink * scale + camera.y * 1.25;
      if (y > height) continue;
      gl.image(texture, x + sway, y, w, h, {
        tint: DARK,
        opacity: 0.93,
        blur: 3.2,
        uv: random(i + 5) < 0.5 ? undefined : [1, 0, 0, 1],
      });
    }
  }

  drawCrows(game) {
    const { view } = this;
    const { assets, gl, scale, time } = view;
    view.level.crows.forEach(({ x, height }, i) => {
      const { flying, dir } = game.crows[i];
      if (flying > 6) return;
      const t = flying ?? 0;
      const cx = x + dir * (160 * t + 420 * t * t);
      const cy = -height - (520 * t + 150 * t * t) - 30 * abs(sin(t * 9));
      if (!view.isVisible(cx - 200, 400)) return;
      // At rest, every few seconds it looks to the other side.
      const facing = flying === null ? (sin(time * 0.6 + i * 2.3) > 0.2 ? 1 : -1) : dir;
      const texture = assets.art[flying === null ? 'crow' : sin(t * 26) > 0 ? 'crow-up' : 'crow-down'];
      const size = 0.72 * scale;
      const w = texture.width * size;
      const h = texture.height * size;
      const bob = flying === null ? max(0, sin(time * 2.3 + i * 1.7) - 0.8) * 24 * scale : 0;
      const top = flying === null ? view.screenY(cy) - h + 6 * scale : view.screenY(cy - 60) - h / 2;
      gl.image(texture, view.screenX(cx) - w / 2, top + bob, w, h - bob, {
        uv: facing > 0 ? undefined : [1, 0, 0, 1],
      });
    });
  }

  /** Ash and leaves carried by the wind. */
  drawParticles() {
    if (REDUCED_MOTION) return;
    const { view } = this;
    const { camera, gl, height, scale, shapes, time, width } = view;
    for (let i = 0; i < 46; i++) {
      const depth = 0.7 + random(i) * 0.9;
      const fall = (24 + 40 * random(i + 1)) * scale * depth;
      const wind = (70 + 90 * random(i + 2)) * scale * depth * (view.level.scenery.isIndoors ? 0.15 : 1);
      const x =
        wrap(random(i + 3) * width * 1.2 - time * wind - camera.x * depth, width * 1.1) - width * 0.05;
      const y = wrap(random(i + 4) * height + time * fall + camera.y * depth, height);
      const drift = 14 * scale * sin(time * (0.8 + random(i + 5)) + i);
      const size = (3 + 4 * random(i + 6)) * scale * depth;
      gl.spot(shapes.disc, x + drift, y, max(1, size), [0.62, 0.72, 0.62], 0.22 + 0.2 * random(i + 8));
    }
    if (view.level.scenery.isIndoors) return;
    for (let i = 0; i < 7; i++) {
      const wind = (330 + 260 * random(i + 60)) * scale;
      const x = width * 1.1 - wrap(time * wind + random(i + 61) * width * 3 + camera.x, width * 3);
      if (x < -60 || x > width + 60) continue;
      const y =
        view.streetY - abs(sin(time * (1.1 + random(i + 62)) + i)) * (120 + 260 * random(i + 63)) * scale;
      const spin = cos(time * (5 + 4 * random(i + 64)) + i);
      const w = 26 * scale;
      const h = max(1, 11 * scale * abs(spin));
      gl.image(shapes.disc, x, y - h, w, h * 2, { tint: [0.36, 0.3, 0.14], opacity: 0.9 });
    }
  }

  /** Dust that shows only where the phone light falls. Drawn with additive blending. */
  drawDust(tip, facing, power) {
    const { view } = this;
    const { gl, scale, shapes, time } = view;
    for (let i = 0; i < 26; i++) {
      const ahead = wrap(random(i + 90) + time * 0.014 * (random(i + 91) - 0.3), 1);
      const spread = (random(i + 92) - 0.45) * 0.62 + 0.03 * sin(time * 0.9 + i);
      const x = tip.x + facing * (70 + ahead * 1500) * scale;
      const y = tip.y + spread * ahead * 1500 * scale;
      const glow = (1 - ahead) * (0.35 + 0.35 * sin(time * 1.7 + i * 2)) * power;
      if (glow > 0.02) gl.spot(shapes.disc, x, y, max(1, 3.4 * scale), [0.75, 1, 0.94], glow);
    }
  }

  /** Moths around a light. Drawn with additive blending. */
  drawMoths(x, y, seed) {
    const { gl, scale, shapes, time } = this.view;
    for (let i = 0; i < 4; i++) {
      const t = time * (1.3 + random(seed + i)) + i * 1.9 + seed;
      const radius = (70 + 80 * random(seed + i + 9)) * scale;
      const mx = x + radius * cos(t) + 14 * scale * sin(t * 5.3);
      const my = y + radius * 0.6 * sin(t * 1.4) + 10 * scale * sin(t * 7.1);
      const flap = 0.45 + 0.55 * abs(sin(time * 17 + i));
      gl.image(shapes.disc, mx, my, 13 * scale * flap, 8 * scale, { tint: [1, 0.95, 0.6], opacity: 0.8 });
    }
  }

  /** Fireflies over water and wet ground. Drawn with additive blending. */
  drawFireflies() {
    const { view } = this;
    const { gl, scale, shapes, time } = view;
    const { pits, mud, hasWater } = view.level;
    if (!hasWater) return;
    for (const [start, end] of [...pits, ...mud]) {
      const count = Math.round((end - start) / 420);
      for (let i = 0; i < count; i++) {
        const seed = i + start;
        const x = start + random(seed) * (end - start) + 120 * sin(time * 0.35 + seed);
        if (!view.isVisible(x, 10)) continue;
        const y = -90 - random(seed + 1) * 420 + 50 * sin(time * 0.6 + seed * 2);
        const glow = max(0, sin(time * (0.7 + random(seed + 2)) + seed));
        gl.spot(shapes.halo, view.screenX(x), view.screenY(y), 34 * scale, [0.62, 1, 0.45], glow * 0.7);
      }
    }
  }
}
