import { FOOTING } from './level.js';

const { abs, max, sin } = Math;

const HALF = 330;

/** Adds something that floats: coffins in the swamp, ice in the river. They sink under her weight. */
export function addFloat(level, x, { drift = 0, phase = 0 } = {}) {
  const solid = { x0: x - HALF, x1: x + HALF, top: 30, bottom: -90, isRoof: true, isCoffin: true };
  level.solids.push(solid);
  level.coffins.push({ x, drift, phase, solid });
}

/** They sink while she stands on them, rise again when she leaves, and some drift from side to side. */
export function moveFloats(game, dt) {
  const { heroine } = game;
  for (const float of game.coffins) {
    const { solid } = float;
    const isOnIt = heroine.grounded && heroine.x > solid.x0 - FOOTING && heroine.x < solid.x1 + FOOTING;
    const carries = isOnIt && abs(heroine.y + solid.top) < 12;
    float.sink = carries ? float.sink + dt * 95 : max(0, float.sink - dt * 80);
    const x = float.x + float.drift * sin(game.time * 0.8 + float.phase);
    const shift = x - (solid.x0 + solid.x1) / 2;
    // Deep enough, it slips from under her feet.
    const top = float.sink > 230 ? -900 : 30 - float.sink;
    if (float.sink > 230 && carries) float.sink = 400;
    Object.assign(solid, { x0: x - HALF, x1: x + HALF, top, bottom: top - 120 });
    if (!carries || top < -800) continue;
    heroine.y = -top;
    heroine.x += shift;
  }
}
