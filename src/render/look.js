import { LANTERN_X } from '../game/town/snuffer.js';
import { rgb } from './gl.js';

/** Measures and colours that more than one part of the renderer needs. */

export const BLACK = rgb('#010607');
/**
 * How far into the floor things stand, in units. The floor is seen a little from above, so what is closer to
 * the viewer stands lower on the screen. It is only a matter of drawing: the rules know nothing about it.
 */
export const DEPTH = { backdrop: 8, prop: 16, figure: 30, front: 38 };
export const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const FROST = rgb('#d4eef2');
/** Where the lantern hangs, measured from `lamp.x` on the street. */
export const LANTERN = { x: LANTERN_X, y: -826 + DEPTH.prop };
