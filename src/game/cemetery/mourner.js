import { clamp } from '../math.js';

const { abs, sign } = Math;

const CREEP_SPEED = 640;
const LUNGE_SPEED = 1180;
/**
 * How long the stone takes to wake after the light leaves it. It sets the rhythm of the level: look, work for
 * a moment, look again.
 */
const WAKE_TIME = 0.9;
const REACH = 150;
/** How far she goes in each drawing of the walk and of the run. She moves like a puppet, in jerks. */
const WALK_FRAME = 155;
const RUN_FRAME = 190;

/** On top of a crypt she is out of their hands, and so she is once she has grabbed its edge. */
export const isOutOfReach = ({ action, y }) => y < (action === 'ledge' ? -200 : -640);

/**
 * A stone mourner. She is only a statue while light falls on her, from the phone or from candles.
 * In the dark, or behind your back, she walks.
 */
export class Mourner {
  /** @param {{x:number, from:number, to:number, lag?:number, wakesAt?:number}} options she stays between `from` and `to` */
  constructor({ x, from, to, lag = null, wakesAt = -Infinity }) {
    this.x = x;
    this.from = from;
    this.to = to;
    /** In the final chase: how far behind the others she runs. Null for the ones that stay in their place. */
    this.lag = lag;
    /** She stays an ordinary statue until the heroine has gone past this point. */
    this.wakesAt = wakesAt;
    this.dir = -1;
    this.frame = 'weep';
    this.wakeTimer = 0;
    this.isMoving = false;
    /** How far she has gone since she woke. */
    this.walked = 0;
    this.scrapeTimer = 0;
  }

  isLit(game) {
    return game.isInBeam(this.x, 400) || game.isCandlelit(this.x);
  }

  /** A little slower than her at a full run, and never left far behind. */
  chaseSpeed(distance) {
    if (distance > 2600 + this.lag) return 2100;
    return distance > 1300 + this.lag ? 1770 : 1600;
  }

  step(dt, game) {
    const { heroine } = game;
    const offset = heroine.x - this.x;
    const distance = abs(offset);
    const isNear =
      this.lag !== null || (distance < 3200 && heroine.x > this.from - 400 && heroine.x < this.to + 400);

    this.isMoving = false;
    if (heroine.x > this.wakesAt) this.wakesAt = -Infinity;
    if (this.wakesAt > -Infinity) return;
    // At the closed gate nobody is left to follow: they look at her, and then go back to their tears.
    const isAtGate = game.isEnding && this.lag !== null;
    if (isAtGate && this.x >= this.to - 5) {
      this.frame = game.sceneTime > 1 ? 'weep' : 'peek';
      return;
    }
    if (!isAtGate && this.isLit(game)) {
      this.wakeTimer = WAKE_TIME;
      this.walked = 0;
    } else this.wakeTimer -= dt;
    if (heroine.isFainted || this.wakeTimer > 0 || !isNear) return;

    // Under a crypt she waits, looking up.
    const stop = isOutOfReach(heroine) ? 260 : 0;
    if (distance > stop) {
      const speed =
        this.lag === null ? (distance < 900 ? LUNGE_SPEED : CREEP_SPEED) : this.chaseSpeed(distance);
      const before = this.x;
      this.x = clamp(this.x + sign(offset) * speed * dt, this.from, this.to);
      this.walked += abs(this.x - before);
      this.isMoving = abs(this.x - before) > 0.01;
      this.dir = sign(offset) || this.dir;
    }
    // The pose changes only while she moves, so the light always finds a new one.
    if (this.isMoving) this.frame = this.pickFrame(distance);
    if (this.isMoving && (this.scrapeTimer -= dt) <= 0) {
      this.scrapeTimer = distance < 900 ? 0.16 : 0.3;
      game.emit('scrape', { x: this.x });
    }

    if (abs(heroine.x - this.x) < REACH && !isOutOfReach(heroine)) {
      heroine.facing = -this.dir;
      heroine.faint('caught');
    }
  }

  /** First she lifts her face from her hands. Then she walks, and up close she runs. */
  pickFrame(distance) {
    if (this.lag !== null || distance < 900) return `run-${Math.floor(this.walked / RUN_FRAME) % 4}`;
    if (this.walked < 90) return 'peek';
    return `walk-${Math.floor(this.walked / WALK_FRAME) % 4}`;
  }
}
