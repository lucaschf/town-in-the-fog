import { rgb } from './gl.js';
import { PRINT_LIFE } from '../game/village/village.js';
import { REDUCED_MOTION, FROST } from './look.js';

const { max, min, round, sin } = Math;

const PRINT = [0.03, 0.11, 0.17];
const AVALANCHE_HEIGHT = 2300;
const WAVE_HEIGHT = 1900;
const SPRAY = rgb('#9fd8cc');

/** What only the mountain has: the glow of the snow, footprints and the avalanche. */
export class Snow {
  /** @param {import('./renderer.js').Renderer} view */
  constructor(view) {
    this.view = view;
  }

  /** Snow is never quite dark. Drawn over the darkness, with additive blending, where nothing covers it. */
  drawSnowGlow() {
    const { assets, camera, gl, scale, streetY, width } = this.view;
    const { decks, ice, pits, scenery } = this.view.level;
    const ground = assets.art[scenery.ground];
    const tile = ground.width * 2.2 * scale;
    const gaps = [...decks, ...ice, ...pits].sort((a, b) => a[0] - b[0]);
    let from = -Infinity;
    for (const [start, end] of [...gaps, [Infinity, Infinity]]) {
      const left = max(0, this.view.screenX(from));
      const right = min(width, this.view.screenX(start));
      if (right > left)
        gl.image(ground, left, streetY - 26 * 2.2 * scale, right - left, 76 * 2.2 * scale, {
          uv: [(left + camera.x) / tile, 0, (right + camera.x) / tile, 76 / ground.height],
          opacity: 0.3,
        });
      from = max(from, end);
    }
    for (const [start, end] of ice)
      if (this.view.isVisible(start, end - start))
        this.view.rect(
          this.view.screenX(start),
          this.view.screenY(-3),
          (end - start) * scale,
          110 * scale,
          FROST,
          0.1,
        );
  }

  /** Her footprints, until the snow covers them. They are what the postman follows. */
  drawPrints(prints) {
    const { gl, scale, shapes } = this.view;
    prints.forEach(({ x, dir, age, born }) => {
      if (!this.view.isVisible(x - 40, 80)) return;
      const opacity = 0.85 * (1 - age / PRINT_LIFE);
      const side = round(born * 1000) % 2 ? 20 : 34;
      const draw = (from, wide, tall) =>
        gl.image(
          shapes.disc,
          this.view.screenX(x + from - wide / 2),
          this.view.screenY(side - tall / 2),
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
    this.drawFront(avalancheX, 'avalanche', AVALANCHE_HEIGHT, FROST);
  }

  /** The water of the mountain, in the laboratory. It moves in the same way. */
  drawFloodWave({ waveX }) {
    this.drawFront(waveX, 'flood-wave', WAVE_HEIGHT, SPRAY);
  }

  drawFront(avalancheX, art, height, spray) {
    if (avalancheX === null || avalancheX === undefined) return;
    const { gl, scale, shapes, time } = this.view;
    const texture = this.view.assets.art[art];
    const width = (height * texture.width) / texture.height;
    const front = avalancheX + 260;
    if (this.view.screenX(front) < -400 * scale) return;
    const roll = REDUCED_MOTION ? 0 : 1;
    const top = -height + 130;
    for (let i = 3; i >= 0; i--) {
      const x = this.view.screenX(front - width * (1 + i * 0.86) + roll * 40 * sin(time * 5 + i * 2));
      const y = this.view.screenY(top - i * 90 + roll * 36 * sin(time * 7 + i));
      const uv = i % 2 ? [0.62, 0, 0.03, 1] : [0.03, 0, i ? 0.62 : 1, 1];
      gl.image(texture, x, y, width * (i ? 0.9 : 1) * scale, (height + i * 90) * scale, { uv });
    }
    for (let i = 0; i < 16; i++) {
      const t = (time * (0.9 + (i % 5) * 0.17) + i * 0.37) % 1;
      const x = this.view.screenX(front - 420 + 640 * t + ((i * 97) % 200));
      const y = this.view.screenY(-60 - ((i * 211) % 1500) * (1 - 0.3 * t));
      gl.spot(shapes.halo, x, y, (130 + 240 * t) * scale, spray, 0.5 * (1 - t));
    }
  }
}
