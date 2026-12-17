import { attendantFrames } from './assets.js';
import { SWITCH_DELAY, SWITCH_REST } from '../game/laboratory/laboratory.js';
import { SILL } from '../game/laboratory/map.js';
import { rgb } from './gl.js';
import { DEPTH, REDUCED_MOTION } from './look.js';

const { abs, max, min, round, sin } = Math;

const WATER = rgb('#0b3230');
const DEEP = rgb('#031413');
const SURFACE = rgb('#8fd8c8');
const CURRENT = rgb('#a8f6ff');
const GOGGLES = rgb('#58e6f0');
const ALARM = rgb('#ff4326');
/** The knife switch shows with this lamp whether the cabinet is ready: [x, height] from its foot. */
const CABINET_LAMP = [-26, 590];
const RAFT_HEIGHT = 318;
const WAVE_SPEED = 3400;

/** Same number for the same input, from 0 to 1. */
const random = (n) => {
  const x = sin(n * 91.7 + 47.3) * 43758.5453;
  return x - Math.floor(x);
};

/** Opening of the last gate, between its posts. */
const DOORWAY = { half: 345, top: 850 };

/** The flooded laboratory: water that rises and falls, the waves on it, and the current in it. */
export class Flood {
  /** @param {import('./renderer.js').Renderer} view */
  constructor(view) {
    this.view = view;
  }

  /** The water on the screen, as [left, right, surface] in pixels. The finishing pass mirrors the room in it. */
  mirrors() {
    const { view } = this;
    return this.visibleBasins().map(({ from, to, depth }) => [
      view.screenX(from),
      view.screenX(to),
      view.screenY(-depth),
    ]);
  }

  visibleBasins() {
    const { basins = [] } = this.view.level;
    return basins.filter(({ from, to, depth }) => depth > 2 && this.view.isVisible(from, to - from));
  }

  // ------------------------------------------------------------------ things in the room

  /** The steel sills. The ends of the art stay, and the middle repeats. */
  drawIslands() {
    const { gl, scale, assets, level } = this.view;
    if (!level.islands?.length) return;
    const texture = assets.art['lab-sill'];
    const height = SILL + DEPTH.prop;
    const natural = (height * texture.width) / texture.height;
    const cap = 0.14;
    for (const [from, to] of level.islands) {
      if (!this.view.isVisible(from, to - from)) continue;
      const top = this.view.screenY(-SILL);
      const edge = min(natural * cap, (to - from) / 2);
      const draw = (x0, x1, u0, u1) =>
        gl.image(texture, this.view.screenX(x0), top, (x1 - x0) * scale + 1, height * scale, {
          uv: [u0, 0, u1, 1],
        });
      this.view.surroundings.groundShadow((from + to) / 2, (to - from) * 0.45, 0.8);
      const middle = to - from - 2 * edge;
      const count = max(1, round(middle / (natural * (1 - 2 * cap))));
      const share = min(1, middle / count / (natural * (1 - 2 * cap)));
      for (let i = 0; i < count; i++)
        draw(
          from + edge + (i * middle) / count,
          from + edge + ((i + 1) * middle) / count,
          cap,
          cap + (1 - 2 * cap) * share,
        );
      draw(from, from + edge, 0, cap);
      draw(to - edge, to, 1 - cap, 1);
    }
  }

  drawRafts({ rafts = [] }) {
    for (const { solid } of rafts) {
      if (solid.top < -400) continue;
      const bob = 5 * sin(this.view.time * 1.6 + solid.x0);
      this.view.surroundings.art(
        'lab-raft',
        (solid.x0 + solid.x1) / 2,
        RAFT_HEIGHT,
        RAFT_HEIGHT - solid.top - bob,
      );
    }
  }

  drawFlasks({ flying = [] }) {
    const { gl, scale, assets } = this.view;
    const texture = assets.art.flask;
    for (const { x, height, turn } of flying) {
      const tall = 120 * scale;
      const wide = (tall * texture.width) / texture.height;
      // It tumbles: every half turn the drawing is upside down.
      const isOver = (turn * 5) % 2 > 1;
      gl.image(texture, this.view.screenX(x) - wide / 2, this.view.screenY(-height) - tall / 2, wide, tall, {
        uv: isOver ? [1, 1, 0, 0] : undefined,
      });
    }
  }

  // ------------------------------------------------------------------ water

  /** Drawn over the characters, so it covers their legs. */
  drawWater() {
    const { gl, scale, shapes, time } = this.view;
    for (const { from, to, depth } of this.visibleBasins()) {
      const x = this.view.screenX(from);
      const width = (to - from) * scale;
      const y = this.view.screenY(-depth);
      const height = (depth + DEPTH.front + 40) * scale;
      this.view.rect(x, y, width, height, WATER, 0.6);
      // The deeper, the less comes back.
      gl.image(shapes.verticalFade, x, y, width, height, {
        tint: DEEP,
        opacity: min(0.95, 0.5 + depth / 900),
      });
      this.view.rect(x, y, width, max(1, 4 * scale), SURFACE, 0.4);
      for (let i = 0; i < (to - from) / 190; i++) {
        const length = 60 + 130 * random(i);
        const at = from + 30 + i * 190 + 50 * sin(time * 0.45 + i * 1.7);
        if (at + length > to || !this.view.isVisible(at, length)) continue;
        const below = 14 + 90 * random(i + 0.5);
        this.view.rect(
          this.view.screenX(at),
          this.view.screenY(below - depth),
          length * scale,
          max(1, 3 * scale),
          SURFACE,
          0.07 + 0.06 * sin(time * 1.3 + i),
        );
      }
    }
  }

  /** The waves she makes run along the water until they die. They show how far he can feel them. */
  drawWaves({ waves = [] }) {
    const { gl, scale, shapes, level } = this.view;
    for (const { x, range, age } of waves) {
      const reach = age * WAVE_SPEED;
      const basin = level.basins.find(({ from, to }) => x > from && x < to);
      if (!basin || reach > range) continue;
      const y = this.view.screenY(-basin.depth);
      const strength = (1 - reach / range) * min(1, 0.35 + range / 2600);
      for (let ring = 0; ring < 3; ring++) {
        const radius = reach - ring * 110;
        if (radius < 20) continue;
        for (const side of [-1, 1]) {
          const at = x + side * radius;
          if (at < basin.from || at > basin.to) continue;
          const wide = (130 - ring * 25) * scale;
          gl.image(shapes.halo, this.view.screenX(at) - wide, y - 16 * scale, wide * 2, 34 * scale, {
            tint: SURFACE,
            opacity: strength * (0.8 - ring * 0.22),
          });
        }
      }
    }
  }

  // ------------------------------------------------------------------ current

  /** Opens the darkness where there is light of its own. Runs inside `withDarkness`. */
  openLights(game) {
    const { gl, scale, shapes } = this.view;
    for (const [x, y, size, power] of this.lights(game))
      gl.spot(shapes.light, this.view.screenX(x), this.view.screenY(y), size * scale, undefined, power);
  }

  /** [x, y, reach, power] of everything electric. */
  lights(game) {
    const lights = [];
    if (!game.liveZones) return lights;
    const { time } = this.view;
    for (const { from, to } of game.liveZones) {
      const middle = (from + to) / 2;
      if (this.view.isVisible(from, to - from))
        lights.push([middle, -game.level.depthAt(middle), (to - from) * 0.9, 0.85]);
    }
    for (const cable of game.level.cables) {
      const phase = game.cablePhase(cable);
      if (phase >= 0 && phase <= 1 && sin(time * 47 + cable.x) > 0.2 - phase)
        lights.push([cable.x, -game.level.depthAt(cable.x) - 40, 420 + 300 * phase, 0.55]);
    }
    lights.push([game.gates.at(-1).x, -420, 1400, 0.5]);
    if (game.waveX) lights.push([game.waveX + 200, -700, 1500, 0.6]);
    for (const { x } of game.level.switches) lights.push([x, -SILL - 560, 330, 0.5]);
    if (!game.flags.powerCut) lights.push([game.level.deskLamp, -480, 900, 0.8]);
    return lights;
  }

  /** Sparks, the current on the water, the lamps of the cabinets and his goggles. Added to the picture. */
  drawGlow(game) {
    if (!game.liveZones) return;
    this.drawWaves(game);
    this.drawCurrent(game);
    this.drawCabinets(game);
    this.drawGoggles(game);
    this.drawAlarm(game);
    this.drawDawn(game);
  }

  drawCurrent(game) {
    const { gl, scale, shapes, time } = this.view;
    const flash = REDUCED_MOTION ? 0.6 : 0.65 + 0.35 * sin(time * 61);
    for (const { from, to, x } of game.liveZones) {
      if (!this.view.isVisible(from, to - from)) continue;
      const depth = game.level.depthAt((from + to) / 2);
      const y = -depth;
      gl.image(
        shapes.halo,
        this.view.screenX(from - 80),
        this.view.screenY(y - 110),
        (to - from + 160) * scale,
        260 * scale,
        {
          tint: rgb('#2f8fa0'),
          opacity: 0.55 * flash,
        },
      );
      this.bolt(from, to, y, 34, time);
      this.bolt(from, to, y + 30, 22, time + 9);
      if (game.level.cables.some((cable) => cable.x === x)) this.bolt(x - 60, x + 60, y - 30, 60, time + 4);
    }
    for (const cable of game.level.cables) {
      const phase = game.cablePhase(cable);
      if (phase < 0 || !this.view.isVisible(cable.x - 300, 600)) continue;
      const depth = game.level.depthAt(cable.x);
      if (depth < 20) continue;
      const power = min(1, phase);
      for (let i = 0; i < 9; i++) {
        const t = (time * (1.7 + random(i)) + random(i + 3)) % 1;
        if (random(i + Math.floor(time * 9)) > 0.35 + power * 0.6) continue;
        const side = random(i + 7) * 2 - 1;
        gl.spot(
          shapes.disc,
          this.view.screenX(cable.x + side * 190 * t),
          this.view.screenY(-depth - 60 - 230 * t * (1 - t) * 2 + 60 * t),
          (7 - 4 * t) * scale,
          CURRENT,
          1 - t,
        );
      }
      const pulse = power > 0.99 ? 1 : 0.35 + 0.4 * power * abs(sin(time * 23));
      gl.spot(
        shapes.halo,
        this.view.screenX(cable.x),
        this.view.screenY(-depth - 40),
        190 * scale,
        CURRENT,
        0.6 * pulse,
      );
    }
  }

  /** A jagged line of light that never looks the same twice. */
  bolt(from, to, y, height, seed) {
    const { gl, scale, shapes } = this.view;
    const step = 46;
    const jump = REDUCED_MOTION ? 0 : Math.floor(seed * 24);
    for (let x = from, i = 0; x < to; x += step, i++) {
      if (!this.view.isVisible(x, step)) continue;
      const a = (random(i + jump) - 0.5) * height;
      gl.image(
        shapes.disc,
        this.view.screenX(x),
        this.view.screenY(y + a) - 3 * scale,
        step * 1.25 * scale,
        max(2, 8 * scale),
        { tint: CURRENT, opacity: 0.35 + 0.6 * random(i * 3 + jump) },
      );
    }
  }

  drawCabinets(game) {
    const { gl, scale, shapes, time } = this.view;
    game.level.switches.forEach(({ x }, i) => {
      if (!this.view.isVisible(x - 200, 400)) return;
      const t = game.switchTime[i];
      const isReady = t > SWITCH_REST;
      const isHumming = t < SWITCH_DELAY;
      const tint = isReady ? rgb('#9fe06a') : rgb('#ff6a3c');
      const power = isHumming ? 0.5 + 0.5 * sin(time * 50) : isReady ? 0.75 : 0.35;
      const [dx, height] = CABINET_LAMP;
      gl.spot(
        shapes.halo,
        this.view.screenX(x + dx),
        this.view.screenY(-SILL - height),
        210 * scale,
        tint,
        0.7 * power,
      );
      gl.spot(
        shapes.disc,
        this.view.screenX(x + dx),
        this.view.screenY(-SILL - height),
        22 * scale,
        tint,
        power,
      );
    });
  }

  /** Two cold lights in the dark: the only thing of his that can be seen from far. */
  drawGoggles(game) {
    const { gl, scale, shapes, time, figures, assets } = this.view;
    for (const figure of [...game.attendants, ...game.waiters]) {
      const { frame, x, dir, opacity = 1, isStunned, isAggressive } = figure;
      const { anchor, eyes } = attendantFrames[frame];
      const texture = assets.attendant[frame];
      const size = figures.attendantSize(frame);
      const foot = this.view.screenY(DEPTH.figure);
      const power = opacity * (isStunned ? 0.5 + 0.5 * sin(time * 37) : isAggressive ? 1 : 0.7);
      for (const [eyeX, eyeY] of eyes) {
        const sx = this.view.screenX(x) + (eyeX - texture.width * anchor) * size * dir;
        const sy = foot - (texture.height - eyeY) * size;
        gl.spot(shapes.halo, sx, sy, (isAggressive ? 95 : 62) * scale, GOGGLES, 0.55 * power);
        gl.spot(shapes.disc, sx, sy, (isAggressive ? 13 : 10) * scale, rgb('#d8ffff'), 0.85 * power);
      }
    }
  }

  /** Nothing but the sky is behind the last gate, so it hides the wall. */
  drawDoorway({ gates, liveZones }) {
    if (!liveZones) return;
    const { x } = gates.at(-1);
    const { half, top } = DOORWAY;
    if (!this.view.isVisible(x - half, 2 * half)) return;
    const { scale } = this.view;
    const [left, lintel] = [this.view.screenX(x - half), this.view.screenY(-top)];
    this.view.rect(left, lintel, 2 * half * scale, top * scale, rgb('#8fa39a'));
    const beam = 70 * scale;
    this.view.rect(left, lintel - beam, 2 * half * scale, beam, rgb('#1b2a26'));
  }

  /** Behind the last gate the night is over. */
  drawDawn(game) {
    const { gl, scale, shapes } = this.view;
    const gate = game.gates.at(-1);
    if (!this.view.isVisible(gate.x - 1500, 3000)) return;
    const x = this.view.screenX(gate.x);
    const glow = 1 + min(1.2, game.endingTime * 0.35);
    const { half, top } = DOORWAY;
    gl.image(shapes.verticalFade, x - half * scale, this.view.screenY(-top), 2 * half * scale, top * scale, {
      tint: rgb('#7a5c34'),
      opacity: 0.8,
    });
    gl.spot(shapes.halo, x, this.view.screenY(-300), 1100 * glow * scale, rgb('#e8b866'), 0.13 * glow);
    gl.image(shapes.halo, x - 1300 * scale, this.view.screenY(-50), 2000 * scale, 190 * scale, {
      tint: rgb('#e8b866'),
      opacity: 0.2 * glow,
    });
  }

  /** Without power only the red lights of the alarm are left. They turn. */
  drawAlarm({ blackout }) {
    if (!blackout) return;
    const { gl, scale, shapes, time } = this.view;
    const { minX, maxX } = this.view.level;
    for (let x = minX + 700; x < maxX; x += 2100) {
      if (!this.view.isVisible(x - 1100, 2200)) continue;
      const turn = REDUCED_MOTION ? 0.6 : 0.5 + 0.5 * sin(time * 5 + x);
      gl.spot(
        shapes.halo,
        this.view.screenX(x),
        this.view.screenY(-1500),
        1150 * scale,
        ALARM,
        blackout * (0.1 + 0.3 * turn),
      );
      gl.spot(
        shapes.disc,
        this.view.screenX(x),
        this.view.screenY(-1500),
        22 * scale,
        ALARM,
        blackout * (0.5 + 0.5 * turn),
      );
    }
  }
}
