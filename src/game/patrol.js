const { abs } = Math;

/** Further than this from her a creature is out of the picture. */
const OUT_OF_SIGHT = 2300;
/** How much faster the way back is while nobody sees it, and how much of the stop at the end is left. */
const HURRY = 2.2;
const SHORT_STOP = 0.3;

/**
 * One step of a round between `from` and `to`, with a stop at each end. Returns the speed, with its sign.
 *
 * A round is long, and most of it happens where the player cannot see it. So whoever is out of sight and on the way
 * back to her hurries: the wait gets shorter, and all that she sees and hears of it stays the same.
 */
export function patrol(creature, dt, heroine, { speed, stop }) {
  const { from, to, x } = creature;
  if (x <= from) creature.dir = 1;
  if (x >= to) creature.dir = -1;
  const isOut = abs(heroine.x - x) > OUT_OF_SIGHT;
  if (x <= from + 5 || x >= to - 5) {
    creature.pause += dt;
    if (creature.pause < stop * (isOut ? SHORT_STOP : 1)) return 0;
  } else creature.pause = 0;
  const isComing = (heroine.x - x) * creature.dir > 0;
  return creature.dir * speed * (isOut && isComing ? HURRY : 1);
}
