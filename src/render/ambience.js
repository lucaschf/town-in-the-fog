import { LANTERN } from './look.js';
import { rgb } from './gl.js';

const { abs, cos, floor, max, sin } = Math;

const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** [left, top, width, height] of the windows painted with light, as fractions of the facade. */
const LIT_WINDOWS = {
  pharmacy: [[0.236, 0.167, 0.149, 0.207]],
  hotel: [
    [0.432, 0.122, 0.138, 0.172],
    [0.712, 0.392, 0.126, 0.172],
    [0.432, 0.667, 0.138, 0.192],
  ],
  apartments: [[0.413, 0.363, 0.158, 0.153]],
  inn: [[0.238, 0.167, 0.165, 0.173]],
};
/** Faces of the portraits painted in the hall, as fractions of the room. */
const PORTRAITS = [
  [0.497, 0.318],
  [0.149, 0.45],
  [0.873, 0.322],
];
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
    /** Small clouds: her breath, splashes and dust. */
    this.puffs = [];
    this.breathTimer = 2;
    /** Lit windows by position: how lit each is, and how visible the figure behind it. */
    this.windows = new Map();
    this.glows = [];
  }

  /** Things that happen in the game and leave a trace in the air. */
  react(name, data, game) {
    const { view } = this;
    const { heroine } = game;
    if (name === 'faint' && data === 'caught') view.shake(1);
    else if (name === 'thunder') view.shake(0.35);
    else if (name === 'bell' || name === 'midnight') view.shake(0.6);
    else if (name === 'gate') view.shake(0.45);
    else if (name === 'slam') view.shake(0.7);
    else if (name === 'avalanche') view.shake(1);
    else if (name === 'snowshoe' && game.avalancheX) view.shake(0.12);
    else if (name === 'lampOut') this.smoke(data);
    else if (name === 'bump') view.shake(0.2);
    else if (name === 'land') this.kick(heroine, data.surface, 7);
    else if (name === 'step' && data.gait === 'run') this.kick(heroine, data.surface, 4);
  }

  /** What is left of a light: a thread of smoke from the lantern, and sparks that go to whoever took it. */
  smoke({ x, to }) {
    const top = { x: x + LANTERN.x, y: LANTERN.y - 130 };
    for (let i = 0; i < 9; i++)
      this.puffs.push({
        kind: 'smoke',
        x: top.x + Math.random() * 24 - 12,
        y: top.y + 30,
        vx: Math.random() * 50 - 25,
        vy: -70 - i * 16,
        size: 26 + i * 5,
        age: -i * 0.12,
        life: 2.1,
      });
    // They end where his bell is when he draws it back.
    const endX = to + Math.sign(top.x - to) * 280;
    for (let i = 0; i < 14; i++) {
      const x = top.x + Math.random() * 60 - 30;
      const y = top.y + 60 + Math.random() * 90;
      const life = 0.45 + Math.random() * 0.4;
      this.puffs.push({
        kind: 'spark',
        x,
        y,
        vx: (endX - x) / life,
        vy: (-850 - y) / life,
        size: 3 + Math.random() * 4,
        age: -i * 0.04,
        life,
      });
    }
  }

  /** Water from the wet street, dust and dirt from everywhere else. */
  kick({ x, y, facing }, surface, count) {
    const isWet = surface === 'stone' || surface === 'mud';
    const isSnow = surface === 'snow' || surface === 'ice';
    for (let i = 0; i < count; i++) {
      const side = isWet ? Math.random() * 2 - 1 : -facing * Math.random();
      this.puffs.push({
        kind: isWet ? 'drop' : isSnow ? 'snow' : 'dust',
        x: x + side * 40,
        y: y - 4,
        vx: side * (isWet ? 330 : 120),
        vy: isWet ? -180 - Math.random() * 330 : -20 - Math.random() * 60,
        size: isWet ? 5 + Math.random() * 5 : 26 + Math.random() * 30,
        age: 0,
        life: isWet ? 0.38 : 0.9,
      });
    }
  }

  drawPuffs(dt, { heroine, isEnding }) {
    const { view } = this;
    const { gl, scale, shapes } = view;
    const isStanding = heroine.grounded && !heroine.action && heroine.mode !== 'crouch';
    this.breathTimer -= dt;
    if (!view.level.scenery.isIndoors && isStanding && !isEnding && this.breathTimer <= 0) {
      this.breathTimer = heroine.mode === 'run' ? 0.75 : 2.8;
      const up = heroine.mode === 'run' ? 500 : 562;
      for (let i = 0; i < 4; i++)
        this.puffs.push({
          kind: 'breath',
          x: heroine.x + heroine.facing * (48 + i * 10),
          y: heroine.y - up + i * 3,
          vx: heroine.facing * (95 + i * 34) + heroine.vx * 0.35,
          vy: -22 - i * 9,
          size: 20 + i * 6,
          age: 0,
          life: 1.5 + i * 0.15,
        });
    }
    for (const puff of this.puffs) {
      puff.age += dt;
      if (puff.age < 0) continue;
      puff.x += puff.vx * dt;
      puff.y += puff.vy * dt;
      if (puff.kind === 'drop') puff.vy += 1900 * dt;
      else if (puff.kind !== 'spark') puff.vx *= 1 - 2 * dt;
      const t = puff.age / puff.life;
      if (t >= 1) continue;
      const x = view.screenX(puff.x);
      const y = view.screenY(puff.y);
      if (puff.kind === 'drop')
        gl.spot(shapes.disc, x, y, puff.size * scale, [0.55, 0.78, 0.74], 0.5 * (1 - t));
      else if (puff.kind === 'spark')
        gl.spot(shapes.disc, x, y, puff.size * scale, [0.95, 1, 0.6], 1 - t * t);
      else {
        const isBreath = puff.kind === 'breath';
        const size = puff.size * (1 + t * (isBreath ? 2.6 : 1.6)) * scale;
        const opacity = (isBreath ? 0.3 : 0.2) * Math.min(1, t * 8) * (1 - t);
        const tint = isBreath ? [0.85, 1, 0.96] : puff.kind === 'snow' ? [0.86, 0.95, 1] : [0.5, 0.5, 0.4];
        const thickness = puff.kind === 'snow' ? 2.4 : puff.kind === 'smoke' ? 1.9 : 1;
        gl.spot(shapes.halo, x, y, size, tint, opacity * thickness);
      }
    }
    this.puffs = this.puffs.filter((puff) => puff.age < puff.life);
  }

  /**
   * The few windows that are still lit. Somebody stands behind some of them, and steps back when she comes
   * close or points the light. Others go out after she has gone by.
   */
  drawWindows({ art, x, width, height }, game) {
    const places = LIT_WINDOWS[art];
    if (!places) return;
    const { view } = this;
    const { gl, scale, shapes, time } = view;
    const { heroine } = game;
    const ease = (rate) => 1 - Math.exp(-rate * view.dt);
    places.forEach(([left, top, w, h], i) => {
      const key = `${x}:${i}`;
      const seed = random(x * 0.37 + i * 5.1);
      const center = x + (left + w / 2) * width;
      const middle = height * (1 - top - h / 2);
      const state = this.windows.get(key) ?? { lit: 1, figure: 0 };
      this.windows.set(key, state);
      const distance = heroine.x - center;
      const goesOut = seed > 0.45 && distance > 260 && distance < 6000;
      const isWatched = abs(distance) < 620 || game.isInBeam(center, middle);
      // The lit window of the apartments has its shutters closed.
      const hasFigure =
        art !== 'apartments' && seed < 0.75 && !isWatched && abs(distance) < 3200 && state.lit > 0.6;
      state.lit += ((goesOut ? 0 : 1) - state.lit) * ease(goesOut ? 7 : 1.2);
      state.figure += ((hasFigure ? 1 : 0) - state.figure) * ease(hasFigure ? 0.9 : 9);
      const rect = [
        view.screenX(x + left * width),
        view.screenY(-height * (1 - top)),
        w * width * scale,
        h * height * scale,
      ];
      if (state.figure > 0.02) {
        const tall = rect[3] * 0.78;
        const wide = Math.min(rect[2] * 0.94, tall * 0.6);
        const lean = rect[2] * 0.03 * sin(time * 0.5 + seed * 9);
        gl.image(shapes.figure, rect[0] + (rect[2] - wide) / 2 + lean, rect[1] + rect[3] - tall, wide, tall, {
          tint: [0.05, 0.07, 0.03],
          opacity: 0.8 * state.figure,
        });
      }
      if (state.lit < 0.99) view.rect(...rect, [0.02, 0.06, 0.06], 0.86 * (1 - state.lit));
      const flicker = seed > 0.8 && sin(time * 9) * sin(time * 2.3 + seed * 30) > 0.55 ? 0.35 : 1;
      // A board against the wall hides the lower part of the light.
      const cover = view.level.props.reduce(
        (most, prop) =>
          prop.isBoard && abs(prop.x - center) < prop.height * 0.5 + (w * width) / 2
            ? Math.max(most, prop.height * 0.94)
            : most,
        0,
      );
      rect[3] = Math.min(rect[3], (height * (1 - top) - cover) * scale);
      if (state.lit > 0.05 && rect[3] > 2)
        this.glows.push([rect, state.lit * flicker * (1 - 0.35 * state.figure)]);
    });
  }

  /**
   * Some portraits of the hall still have eyes. They follow her from afar, and are gone when she comes to
   * look or points the light. Drawn over the darkness, with additive blending.
   */
  drawPortraitEyes(game) {
    const { view } = this;
    const { gl, scale, shapes, time } = view;
    const { heroine } = game;
    for (const { art, x, width, height } of view.level.buildings) {
      if (art !== 'room-hall' || !view.isVisible(x, width)) continue;
      PORTRAITS.forEach(([left, top], i) => {
        const seed = random(x * 0.11 + i * 3.7);
        if (seed > 0.62) return;
        const px = x + left * width;
        const up = height * (1 - top);
        const key = `eyes:${x}:${i}`;
        const open = this.windows.get(key) ?? { power: 0 };
        this.windows.set(key, open);
        const distance = heroine.x - px;
        const beamReach = game.isInBeam(px, up - 350);
        const wanted = abs(distance) > 560 && abs(distance) < 2400 && !beamReach ? 1 : 0;
        open.power += (wanted - open.power) * (1 - Math.exp(-(wanted ? 0.7 : 8) * view.dt));
        const blink = sin(time * 0.9 + seed * 40) > 0.985 ? 0 : 1;
        const power = open.power * blink;
        if (power < 0.03) return;
        const look = Math.max(-1, Math.min(1, distance / 900)) * 5;
        for (const side of [-1, 1]) {
          const ex = view.screenX(px + side * 13 + look);
          const ey = view.screenY(-up + 4);
          gl.spot(shapes.halo, ex, ey, 20 * scale, [0.85, 0.62, 0.3], 0.4 * power);
          gl.spot(shapes.halo, ex, ey, 6 * scale, [1, 0.9, 0.6], 0.9 * power);
        }
      });
    }
  }

  /** Lets the lit windows show through the darkness. */
  openWindows() {
    const { gl, shapes } = this.view;
    for (const [[x, y, w, h], power] of this.glows) gl.openBehind(shapes.pixel, x, y, w, h, 0.9 * power);
  }

  /** Drawn over the darkness, with additive blending. */
  drawWindowGlow() {
    const { gl, shapes } = this.view;
    for (const [[x, y, w, h], power] of this.glows) {
      gl.image(shapes.halo, x - w * 1.3, y - h * 0.8, w * 3.6, h * 2.6, {
        tint: [0.72, 0.58, 0.2],
        opacity: 0.34 * power,
      });
      gl.image(shapes.pixel, x, y, w, h, { tint: [0.6, 0.46, 0.14], opacity: 0.2 * power });
    }
    this.glows = [];
  }

  /**
   * Fine rain, in two depths, and the rings it leaves on the stones. It shows best near a light. Drawn with
   * additive blending. `lights` are [x, y, radius] on the screen.
   */
  drawDrizzle(lights) {
    if (REDUCED_MOTION || this.view.level.scenery.weather !== 'drizzle') return;
    const { view } = this;
    const { camera, gl, height, scale, shapes, time, width } = view;
    const opacity = 0.75 + 0.25 * sin(time * 0.21);
    for (let i = 0; i < 170; i++) {
      const depth = i % 3 ? 0.8 : 1.5;
      const speed = (1500 + 500 * random(i + 300)) * scale * depth;
      const length = (70 + 50 * random(i + 301)) * scale * depth;
      const x = wrap(random(i + 302) * width - camera.x * depth - time * 60 * scale, width);
      const y = wrap(random(i + 303) * height * 3 + time * speed + camera.y * depth, height * 1.2) - length;
      let lit = 0.09;
      for (const [lx, ly, reach] of lights) {
        const near = 1 - Math.hypot(x - lx, y + length / 2 - ly) / reach;
        if (near > 0) lit += 0.4 * near;
      }
      gl.image(shapes.verticalFade, x, y, max(1, 2.4 * scale * depth), length, {
        tint: [0.7, 0.9, 0.84],
        opacity: Math.min(0.5, lit) * opacity,
      });
    }
    for (let i = 0; i < 26; i++) {
      const beat = time * (1.3 + random(i + 330)) + random(i + 331);
      const t = beat % 1;
      const spot = floor(beat) * 7.3 + i;
      const x = wrap(random(spot) * width * 1.2 - camera.x, width * 1.2) - width * 0.1;
      const y = view.streetY + (14 + 80 * random(spot + 0.5)) * scale;
      const size = (8 + 40 * t) * scale;
      gl.image(shapes.ring, x - size, y - size * 0.22, size * 2, size * 0.44, {
        tint: [0.6, 0.85, 0.8],
        opacity: 0.3 * (1 - t),
      });
    }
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
    view.level.crows.forEach(({ x, height: perch }, i) => {
      // Things on the street are drawn a little lower than their height says, and roofs are not.
      const height = perch < 1190 ? perch - 12 : perch;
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
  drawParticles(game) {
    const { view } = this;
    if (view.level.scenery.weather === 'snow') {
      this.drawSnow(game);
      return;
    }
    if (REDUCED_MOTION) return;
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

  /** Snow in three depths. A gust turns it into streaks that run along the ground. */
  drawSnow({ gust }) {
    const { view } = this;
    const { camera, dt, gl, height, scale, shapes, width } = view;
    const still = REDUCED_MOTION ? 0.15 : 1;
    // The distance is added up frame by frame, so a change of speed does not make the flakes jump.
    this.windX = (this.windX ?? 0) + dt * still * (190 + 2500 * gust);
    this.fallY = (this.fallY ?? 0) + dt * still * (210 + 260 * gust);
    const count = 150 + Math.round(130 * gust);
    for (let i = 0; i < count; i++) {
      const depth = i % 7 === 0 ? 2.1 : i % 3 === 0 ? 1.25 : 0.7;
      const speed = 0.75 + 0.5 * random(i + 400);
      const drift = 26 * sin(view.time * (0.7 + random(i + 401)) + i);
      const x =
        wrap(
          random(i + 402) * width * 1.3 - (this.windX * speed * depth - drift) * scale - camera.x * depth,
          width * 1.3,
        ) -
        width * 0.15;
      const y =
        wrap(random(i + 403) * height + this.fallY * speed * depth * scale + camera.y * depth, height * 1.1) -
        20;
      const size = (4 + 5 * random(i + 404)) * scale * depth;
      const length = size * (2 + 16 * gust);
      const opacity = depth > 2 ? 0.35 : 0.5 + 0.3 * random(i + 405);
      gl.image(
        depth > 2 ? shapes.halo : shapes.disc,
        x - length / 2,
        y - size,
        Math.max(2, length),
        Math.max(2, size * 2),
        {
          tint: [0.86, 0.95, 0.98],
          opacity,
        },
      );
    }
    if (gust < 0.02) return;
    for (let i = 0; i < 12; i++) {
      const bank = (1500 + 900 * random(i + 420)) * scale;
      const loop = width + bank * 2;
      const x =
        wrap(random(i + 421) * loop - this.windX * (0.8 + 0.5 * random(i + 422)) * scale - camera.x, loop) -
        bank;
      const y = view.streetY - (60 + 900 * random(i + 423)) * scale;
      gl.image(shapes.halo, x, y, bank, 260 * scale, { tint: [0.8, 0.92, 0.96], opacity: 0.3 * gust });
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
      if (glow > 0.02) gl.spot(shapes.halo, x, y, max(2, 9 * scale), [0.75, 1, 0.94], glow);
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
    const { pits, mud, hasWater, scenery } = view.level;
    if (!hasWater || scenery.weather === 'snow') return;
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
