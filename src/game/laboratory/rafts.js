import { FOOTING } from '../level.js';

const { abs, max, min, sin } = Math;

const HALF = 300;
/** How far above the water a raft stands. */
const FREEBOARD = 34;

/**
 * Rafts ride on the water of the tank, whatever its height, and sink slowly under her weight. The ones that drift
 * carry her with them.
 */
export function moveRafts(game, dt) {
  const { heroine } = game;
  for (const raft of game.rafts) {
    const { solid } = raft;
    const water = game.level.depthAt(raft.x);
    const before = solid.top;
    const isOnIt = heroine.grounded && heroine.x > solid.x0 - FOOTING && heroine.x < solid.x1 + FOOTING;
    const carries = isOnIt && abs(heroine.y + before) < 12;
    raft.sink = carries ? raft.sink + dt * 70 : max(0, raft.sink - dt * 90);
    const x = raft.x + raft.drift * sin(game.time * 0.8 + raft.phase);
    const shift = x - (solid.x0 + solid.x1) / 2;
    // Deep enough, it slips from under her feet.
    const isLost = raft.sink > 190;
    if (isLost && carries) raft.sink = 330;
    const top = isLost ? -900 : water + FREEBOARD - raft.sink;
    Object.assign(solid, { x0: x - HALF, x1: x + HALF, top, bottom: min(top, top - 120) });
    if (!carries || isLost) continue;
    heroine.y = -top;
    heroine.x += shift;
  }
}
