import { approach, clamp } from '../math.js';

const { abs, floor, min, sign } = Math;

const PATROL_SPEED = 350;
const CHECK_SPEED = 760;
const HUNT_SPEED = 1480;
/** Inside this part of the reach of a noise she knows exactly where it came from. */
const CLEAR = 0.45;
const REACH = 135;
/** Distance covered in each drawing. */
const WALK_FRAME = 150;
const RUN_FRAME = 230;

/** Up on a bookcase she cannot touch her. */
export const isOutOfReach = ({ y }) => y < -500;

/**
 * The housekeeper of the mansion. She is blind: light means nothing to her, and someone who stands still
 * in silence does not exist, unless she walks into them.
 *
 * patrol -> listen -> check (she heard something) or hunt (she heard it well) -> search -> patrol
 */
export class Housekeeper {
  /** @param {{x:number, from:number, to:number, dir?:number, lag?:number, leash?:number}} options
   *   `lag` is for the chase, and `leash` is how far from her round a sound can take her */
  constructor({ x, from, to, dir = 1, lag = null, leash = 300 }) {
    this.x = x;
    this.from = from;
    this.to = to;
    this.dir = dir;
    this.leash = leash;
    this.lag = lag;
    this.vx = 0;
    this.state = lag === null ? 'patrol' : 'hunt';
    this.stateTime = 0;
    this.targetX = x;
    this.walked = 0;
    this.keysTimer = 0;
    /** Seconds she has stood at the end of her round. */
    this.pause = 0;
    /** She heard the gasp inside the wardrobe. */
    this.knowsHiding = false;
    this.frame = 'stand';
  }

  get isAggressive() {
    return this.state === 'hunt' || this.state === 'check';
  }

  setState(state) {
    if (state === this.state) return;
    this.state = state;
    this.stateTime = 0;
  }

  /** @param {number} range how far the noise can be heard */
  hear(x, range, game, { loud = false } = {}) {
    if (this.lag !== null) return;
    const distance = abs(x - this.x);
    if (distance > range || x < this.from - 900 || x > this.to + 900) return;
    this.targetX = clamp(x, this.from - this.leash, this.to + this.leash);
    const isClear = distance < range * CLEAR;
    if (loud && distance < 1500) this.knowsHiding = true;
    if (this.state === 'hunt') return;
    if (isClear) {
      if (this.state !== 'listen') game.emit('noticed', { x: this.x });
      // She needs a moment to turn, and that is the chance to run or to hide.
      this.next = 'hunt';
      if (this.state !== 'listen') this.setState('listen');
    } else if (this.state !== 'listen') {
      this.next = 'check';
      if (this.state !== 'check') {
        this.setState('listen');
        game.emit('noticed', { x: this.x });
      }
    }
  }

  step(dt, game) {
    this.stateTime += dt;
    const { heroine } = game;
    const wanted = this.lag === null ? this.decide(dt, game) : this.chase(heroine);
    this.vx = approach(this.vx, wanted, 3800 * dt);
    const before = this.x;
    this.x = clamp(this.x + this.vx * dt, this.from - this.leash, this.to + this.leash);
    const moved = abs(this.x - before);
    this.walked += moved;
    if (abs(this.vx) > 40) this.dir = sign(this.vx);
    this.frame = this.pickFrame(moved > 0.01);

    if (moved > 0.01 && (this.keysTimer -= dt) <= 0) {
      this.keysTimer = this.isAggressive ? 0.2 : 0.52;
      game.emit('keys', { x: this.x });
    }
    const isSafe = isOutOfReach(heroine) || (heroine.hidingSpot && !this.knowsHiding);
    if (!heroine.isFainted && !isSafe && abs(heroine.x - this.x) < REACH) {
      heroine.facing = -this.dir;
      heroine.faint('caught');
    }
  }

  /** A little slower than her at a full run, and never left far behind. */
  chase(heroine) {
    if (heroine.isFainted) return 0;
    const offset = heroine.x - this.x;
    const distance = abs(offset);
    const speed = distance > 2700 + this.lag ? 2100 : distance > 1400 + this.lag ? 1770 : 1610;
    return sign(offset) * speed;
  }

  /** Returns the speed she wants, with its sign. */
  decide(dt, game) {
    const music = game.musicNear(this);
    if (music !== null && this.state !== 'hunt') {
      this.setState('music');
      this.targetX = music;
    }
    const offset = this.targetX - this.x;
    const towards = (speed) => (abs(offset) < 40 ? 0 : sign(offset) * min(speed, abs(offset) * 5));

    switch (this.state) {
      case 'listen':
        this.dir = sign(offset) || this.dir;
        if (this.stateTime > (this.next === 'hunt' ? 0.55 : 1)) this.setState(this.next);
        return 0;
      case 'check':
      case 'hunt':
        if (abs(offset) < 60 || this.stateTime > 9) this.setState('search');
        return towards(this.state === 'hunt' ? HUNT_SPEED : CHECK_SPEED);
      case 'search':
        if (this.stateTime > 2.6) {
          this.knowsHiding = false;
          this.setState('patrol');
        }
        return 0;
      case 'music':
        if (music === null) this.setState('search');
        return towards(CHECK_SPEED);
      default:
        if (this.x <= this.from) this.dir = 1;
        if (this.x >= this.to) this.dir = -1;
        // She stops at each end to listen to the house.
        if (this.x <= this.from + 5 || this.x >= this.to - 5) {
          this.pause += dt;
          if (this.pause < 1.3) return 0;
        } else this.pause = 0;
        return this.dir * PATROL_SPEED;
    }
  }

  pickFrame(isMoving) {
    if (isMoving && abs(this.vx) > 1000) return `run-${floor(this.walked / RUN_FRAME) % 4}`;
    if (isMoving && abs(this.vx) > 30) return `walk-${floor(this.walked / WALK_FRAME) % 4}`;
    if (this.state === 'listen') return 'listen';
    if (this.state === 'search') return 'search';
    return 'stand';
  }
}
