export const clamp = (value, low, high) => (value < low ? low : value > high ? high : value);

/** Hermite interpolation between two edges, clamped to 0..1. */
export const smoothstep = (from, to, value) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Moves `value` towards `target` by at most `maxStep`. */
export const approach = (value, target, maxStep) => value + clamp(target - value, -maxStep, maxStep);
