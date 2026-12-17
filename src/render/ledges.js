import { SILL } from '../game/laboratory/map.js';
import { clamp, smoothstep } from '../game/math.js';
import { rgb } from './gl.js';
import { DEPTH } from './look.js';

const { abs, max, sin } = Math;

/** The same pale light in every level, so that she learns it once: this holds you. */
const EDGE = rgb('#b4ead8');
const EDGE_HEIGHT = 34;
/** Everything that can be climbed has a little of it, and what is within reach has more. */
const FAR = 0.42;
const NEAR = 0.9;

/**
 * A thin light along the top of everything she can stand on. Scenery never has it, and that is how the player
 * tells one from the other. Added to the picture after the darkness.
 */
export class Ledges {
  /** @param {import('./renderer.js').Renderer} view */
  constructor(view) {
    this.view = view;
  }

  draw(game) {
    const { gl, scale, assets, level } = this.view;
    for (const { art, x, height, base, isSolid } of level.props) {
      if (!isSolid) continue;
      const texture = assets.edges[art];
      const width = (height * texture.width) / texture.height;
      if (!this.view.isVisible(x - width / 2, width)) continue;
      const foot = base === 0 ? DEPTH.prop : -base;
      gl.image(
        texture,
        this.view.screenX(x - width / 2),
        this.view.screenY(foot - height),
        width * scale,
        height * scale,
        { tint: EDGE, opacity: this.power(game, x - width / 2, x + width / 2, base + height) },
      );
    }
    for (const [from, to] of level.islands ?? []) this.strip(game, from, to, SILL);
    for (const { solid } of [...(game.rafts ?? []), ...(game.coffins ?? [])])
      if (solid.top > -60) this.strip(game, solid.x0 + 20, solid.x1 - 20, solid.top);
    for (const { x0, x1, top, isRoof, isCoffin } of level.solids)
      if (isRoof && !isCoffin && top > 400) this.strip(game, x0, x1, top, 0.55);
  }

  /** A straight edge, for what is drawn in pieces. */
  strip(game, from, to, top, strength = 1) {
    if (!this.view.isVisible(from, to - from)) return;
    const { gl, scale, shapes } = this.view;
    gl.image(
      shapes.edge,
      this.view.screenX(from),
      this.view.screenY(-top - 3),
      (to - from) * scale,
      EDGE_HEIGHT * scale,
      { tint: EDGE, opacity: strength * this.power(game, from, to, top) },
    );
  }

  power(game, from, to, top) {
    const { heroine, isEnding } = game;
    if (isEnding) return 0;
    const across = max(0, from - heroine.x, heroine.x - to);
    const up = max(0, abs(top + heroine.y) - 900);
    const near = 1 - smoothstep(250, 1300, across + up);
    // What she is pushing against answers.
    const { climbable } = heroine;
    const isPushed = climbable && climbable.x1 > from && climbable.x0 < to && abs(climbable.top - top) < 120;
    const pulse = isPushed ? 0.22 + 0.12 * sin(this.view.time * 7) : 0;
    return clamp(FAR + (NEAR - FAR) * near + pulse, 0, 1);
  }
}
