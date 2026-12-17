import { rgb } from './gl.js';
import { DEPTH, REDUCED_MOTION } from './look.js';

const { max, min, sin } = Math;

/** The opening behind the leaves of a gate, from its middle to each side, and up. */
const DOORWAY = { half: 345, top: 850 };
/** The leaves that close the arch of the cemetery: where they hang, and how tall they are. */
const ARCH = { half: 482, height: 1040 };
/** The part of the drawing of a gate that is only its leaves. */
const LEAVES = [0.2, 0.8];
const LAB_DOOR = { art: 'lab-door-open', height: 1150 };

/** The way out of a level: what can be seen through it, and how it closes. See `exit` in `level.js`. */
export class Exit {
  /** @param {import('./renderer.js').Renderer} view */
  constructor(view) {
    this.view = view;
  }

  isVisible({ exit }) {
    return Boolean(exit) && this.view.isVisible(exit.x - 1500, 3000);
  }

  /** Behind the leaves, so it goes before the gates. */
  drawDoorway({ level }) {
    if (!this.isVisible(level) || level.exit.isArch || this.hasOwnDoor(level)) return;
    const { scale } = this.view;
    const { half, top } = DOORWAY;
    const { x, light } = level.exit;
    const [left, lintel] = [this.view.screenX(x - half), this.view.screenY(-top)];
    this.view.rect(left, lintel, 2 * half * scale, top * scale, rgb(light));
    const beam = 70 * scale;
    this.view.rect(left, lintel - beam, 2 * half * scale, beam, rgb('#1b2a26'));
  }

  /** The laboratory on the mountain has a door of its own, set in the rock. */
  hasOwnDoor({ props }) {
    return props.some(({ art }) => art === 'lab-door');
  }

  /** After the things on the street: the leaves of the arch, or the snowy door as it opens. */
  drawLeaves({ level, exitOpen }) {
    if (!this.isVisible(level)) return;
    if (level.exit.isArch) this.drawArch(level.exit.x, exitOpen);
    else if (this.hasOwnDoor(level)) this.drawLabDoor(level.exit.x, exitOpen);
  }

  drawArch(x, open) {
    if (open >= 1) return;
    const { gl, scale } = this.view;
    const texture = this.view.assets.art.gate;
    const { half, height } = ARCH;
    const width = half * (1 - 0.86 * open) * scale;
    const top = this.view.screenY(DEPTH.prop - height);
    const [from, to] = LEAVES;
    gl.image(texture, this.view.screenX(x - half), top, width, height * scale, { uv: [from, 0.02, 0.5, 1] });
    gl.image(texture, this.view.screenX(x + half) - width, top, width, height * scale, {
      uv: [0.5, 0.02, to, 1],
    });
  }

  drawLabDoor(x, opacity) {
    if (opacity <= 0) return;
    const { gl, scale } = this.view;
    const texture = this.view.assets.art[LAB_DOOR.art];
    const width = (LAB_DOOR.height * texture.width) / texture.height;
    gl.image(
      texture,
      this.view.screenX(x - width / 2),
      this.view.screenY(DEPTH.prop - LAB_DOOR.height),
      width * scale,
      LAB_DOOR.height * scale,
      { opacity },
    );
  }

  /** Over her, while the light takes her in. */
  drawVeil({ heroine, level, vanish }) {
    if (vanish <= 0 || vanish >= 1) return;
    if (this.hasOwnDoor(level)) {
      this.drawLabDoor(level.exit.x, vanish);
      return;
    }
    const { scale } = this.view;
    const { half, top } = DOORWAY;
    const from = max(level.exit.x - half + 70, heroine.x - 230);
    const to = min(level.exit.x + half - 70, heroine.x + 230);
    const left = this.view.screenX(from);
    this.view.rect(
      left,
      this.view.screenY(-top),
      (to - from) * scale,
      (top + DEPTH.figure) * scale,
      rgb(level.exit.light),
      vanish,
    );
  }

  /** Opens the darkness in front of it. Runs inside `withDarkness`. */
  openLight({ exitOpen, level }) {
    if (!this.isVisible(level) || !level.exit.light) return;
    const { gl, scale, shapes } = this.view;
    gl.spot(
      shapes.light,
      this.view.screenX(level.exit.x),
      this.view.screenY(-420),
      1400 * scale,
      undefined,
      0.6 * exitOpen,
    );
  }

  /** What comes in with the light: its color on the floor and, from the mountain, the snow. */
  drawGlow({ endingTime, exitOpen, level }) {
    if (!this.isVisible(level) || !level.exit.glow || exitOpen <= 0) return;
    const { gl, scale, shapes, time } = this.view;
    const { glow, hasSnow, isHeld } = level.exit;
    const { half, top } = DOORWAY;
    const x = this.view.screenX(level.exit.x);
    const tint = rgb(glow);
    // Any brighter and the middle of the light loses its color.
    const power = exitOpen * (isHeld ? 1 + min(0.5, endingTime * 0.35) : 0.6);
    if (isHeld)
      gl.image(
        shapes.verticalFade,
        x - half * scale,
        this.view.screenY(-top),
        2 * half * scale,
        top * scale,
        {
          tint: rgb('#7a5c34'),
          opacity: 0.8,
        },
      );
    gl.spot(shapes.halo, x, this.view.screenY(-300), 1100 * power * scale, tint, 0.13 * power);
    gl.image(shapes.halo, x - 1300 * scale, this.view.screenY(-50), 2000 * scale, 190 * scale, {
      tint,
      opacity: 0.2 * power,
    });
    if (!hasSnow || REDUCED_MOTION) return;
    for (let i = 0; i < 26; i++) {
      const t = (time * (0.35 + (i % 5) * 0.06) + i * 0.381) % 1;
      const drift = level.exit.x + half - 60 - t * (900 + ((i * 131) % 500));
      const height = 60 + ((i * 197) % 700) * (1 - 0.8 * t) + 24 * sin(time * 3 + i);
      gl.spot(
        shapes.halo,
        this.view.screenX(drift),
        this.view.screenY(-height),
        (9 + (i % 3) * 4) * scale,
        rgb('#eaf4ff'),
        0.8 * exitOpen * (1 - t),
      );
    }
  }
}
