import { approach, clamp } from '../math.js';
import { patrol } from '../patrol.js';

const { abs, floor, min, sign } = Math;

const PATROL_SPEED = 370;
const CHECK_SPEED = 700;
const HUNT_SPEED = 1300;
/** Inside this part of the reach of a wave he knows exactly where it came from. */
const CLEAR = 0.45;
const REACH = 135;
const STUN_TIME = 6.5;
/** Distance covered in each drawing. */
const WALK_FRAME = 145;
const RUN_FRAME = 220;

/**
 * The night attendant, who had the job before her. The water took his eyes, and now he feels through it: every
 * step reaches him as a wave. Whoever stands still in the water does not exist, unless he walks into them. He
 * never leaves the water, so out of it she is safe, and a current in it paralyses him as it does her.
 *
 * patrol -> listen -> check (a faint wave) or hunt (a strong one) -> search -> patrol
 */
export class Attendant {
  /** @param {{x:number, from:number, to:number, basin:object, dir?:number}} options */
  constructor({ x, from, to, basin, dir = 1 }) {
    Object.assign(this, { x, from, to, basin, dir });
    this.vx = 0;
    this.state = 'patrol';
    this.stateTime = 0;
    this.targetX = x;
    this.walked = 0;
    this.wadeTimer = 0;
    /** Seconds he has stood at the end of his round. */
    this.pause = 0;
    /** After a shock no cable hurts him again until he is out of its reach. Without it a cable would hold him for good. */
    this.isNumb = false;
    /** He felt the gasp inside the locker. */
    this.knowsHiding = false;
    this.frame = 'stand';
    /** 1 until the water that holds him is gone. */
    this.opacity = 1;
  }

  get isAggressive() {
    return this.state === 'hunt' || this.state === 'check';
  }

  get isStunned() {
    return this.state === 'stunned';
  }

  /** With the wheel open he goes down the drain with the water. */
  get isGone() {
    return this.opacity <= 0;
  }

  setState(state) {
    if (state === this.state) return;
    this.state = state;
    this.stateTime = 0;
  }

  /** A wave gets to him. @param {number} range how far it travels before it dies */
  feel(x, range, game, { loud = false } = {}) {
    if (this.isStunned) return;
    const distance = abs(x - this.x);
    if (distance > range) return;
    this.targetX = clamp(x, this.basin.from + 120, this.basin.to - 120);
    if (loud && distance < 1500) this.knowsHiding = true;
    if (this.state === 'hunt') {
      this.stateTime = 0;
      return;
    }
    const isClear = distance < range * CLEAR;
    if (this.state === 'listen') {
      if (isClear) this.next = 'hunt';
      return;
    }
    if (!isClear && this.state === 'check') return;
    this.next = isClear ? 'hunt' : 'check';
    game.emit('noticed', { x: this.x });
    // He has to place it first, and that is the chance to get out of the water or to stand still.
    this.setState('listen');
  }

  shock(game) {
    if (this.isStunned) return;
    this.setState('stunned');
    this.isNumb = true;
    this.knowsHiding = false;
    game.emit('shocked', { x: this.x });
  }

  step(dt, game) {
    this.stateTime += dt;
    if (this.basin.depth < 45) {
      this.vx = 0;
      this.frame = 'listen';
      this.opacity = approach(this.opacity, 0, dt / 1.6);
      return;
    }
    const wanted = this.decide(dt, game);
    this.vx = approach(this.vx, wanted, 3400 * dt);
    const before = this.x;
    this.x = clamp(this.x + this.vx * dt, this.basin.from + 110, this.basin.to - 110);
    const moved = abs(this.x - before);
    this.walked += moved;
    if (abs(this.vx) > 40) this.dir = sign(this.vx);
    this.frame = this.pickFrame(moved > 0.01);
    if (moved > 0.01 && (this.wadeTimer -= dt) <= 0) {
      this.wadeTimer = this.isAggressive ? 0.26 : 0.62;
      game.emit('wade', { x: this.x });
    }

    const { heroine } = game;
    const isSafe = this.isStunned || !game.isInWater || (heroine.hidingSpot && !this.knowsHiding);
    if (!heroine.isFainted && !isSafe && abs(heroine.x - this.x) < REACH) {
      heroine.facing = -this.dir;
      heroine.faint('caught');
    }
  }

  /** Returns the speed he wants, with its sign. */
  decide(dt, game) {
    const offset = this.targetX - this.x;
    const towards = (speed) => (abs(offset) < 40 ? 0 : sign(offset) * min(speed, abs(offset) * 5));
    switch (this.state) {
      case 'stunned':
        if (this.stateTime > STUN_TIME) this.setState('search');
        return 0;
      case 'listen':
        this.dir = sign(offset) || this.dir;
        if (this.stateTime > (this.next === 'hunt' ? 0.6 : 1)) this.setState(this.next);
        return 0;
      case 'check':
      case 'hunt':
        if (abs(offset) < 60 || this.stateTime > 8) this.setState('search');
        return towards(this.state === 'hunt' ? HUNT_SPEED : CHECK_SPEED);
      case 'search':
        if (this.stateTime > 2.6) {
          this.knowsHiding = false;
          this.setState('patrol');
        }
        return 0;
      default:
        // He stops at each end and lets the water go still. He knows the cables by heart, and waits for them.
        // After her he forgets about everything else.
        return game.canCross(this.x, this.dir, PATROL_SPEED)
          ? patrol(this, dt, game.heroine, { speed: PATROL_SPEED, stop: 1.4 })
          : 0;
    }
  }

  pickFrame(isMoving) {
    if (this.isStunned) return this.stateTime < 2.2 ? 'shock' : 'stand';
    if (isMoving && abs(this.vx) > 900) return `run-${floor(this.walked / RUN_FRAME) % 4}`;
    if (isMoving && abs(this.vx) > 30) return `walk-${floor(this.walked / WALK_FRAME) % 4}`;
    if (this.state === 'listen' || this.state === 'search') return 'listen';
    return 'stand';
  }
}
