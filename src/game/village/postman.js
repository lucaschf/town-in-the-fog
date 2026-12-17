import { approach, clamp } from '../math.js';

const { abs, floor, max, min, sign } = Math;

const PATROL_SPEED = 360;
const TRACK_SPEED = 980;
const CHARGE_SPEED = 1500;
/** How close a footprint has to be for him to catch the scent, and to follow the trail from one to the next. */
const SCENT = 260;
const TRAIL = 720;
/** Close to him, in front of his nose, footprints are not needed. */
const NEAR = 400;
const REACH = 135;
const WALK_FRAME = 165;
const RUN_FRAME = 240;

/** Up on a roof she is out of his hands. */
export const isOutOfReach = ({ y }) => y < -500;

/**
 * The postman of the village. He has no eyes and no ears, only a nose: he follows footprints in the snow,
 * from each one to the next fresher one, until they end. Where there is no snow there is no trail, and the
 * gusts erase it.
 *
 * patrol -> sniff -> track -> charge (the trail ended at her) or search (it just ended) -> patrol
 */
export class Postman {
  /** @param {{x:number, from:number, to:number, dir?:number, lag?:number}} options `lag` is for the chase */
  constructor({ x, from, to, dir = 1, lag = null }) {
    this.x = x;
    this.from = from;
    this.to = to;
    this.dir = dir;
    this.lag = lag;
    this.vx = 0;
    this.state = lag === null ? 'patrol' : 'charge';
    this.stateTime = 0;
    this.targetX = x;
    /** When the last footprint he has smelled was made. He only goes on to fresher ones. */
    this.lastPrint = -Infinity;
    /** How high he stands: he steps over what lies in his way. */
    this.lift = 0;
    this.walked = 0;
    this.stepTimer = 0;
    this.pause = 0;
    /** The trail led him to the shed where she is. */
    this.knowsHiding = false;
    this.frame = 'stand';
  }

  get isAggressive() {
    return this.state === 'track' || this.state === 'charge';
  }

  setState(state) {
    if (state === this.state) return;
    this.state = state;
    this.stateTime = 0;
  }

  /** The little door of a mailbox calls him from anywhere on his round. */
  call(x) {
    if (this.lag !== null || this.state === 'charge' || x < this.from - 900 || x > this.to + 900) return;
    this.targetX = x;
    this.setState('called');
  }

  step(dt, game) {
    this.stateTime += dt;
    const { heroine } = game;
    const wanted = this.lag === null ? this.decide(dt, game) : this.chase(heroine);
    this.vx = approach(this.vx, wanted, 3600 * dt);
    const before = this.x;
    this.x = clamp(this.x + this.vx * dt, this.from - 900, this.to + 900);
    const under = game.level.solids.reduce(
      (top, s) =>
        !s.isRoof && s.bottom === 0 && this.x > s.x0 - 70 && this.x < s.x1 + 70 ? max(top, s.top) : top,
      0,
    );
    this.lift = approach(this.lift, under, (900 + 2 * abs(this.vx)) * dt);
    const moved = abs(this.x - before);
    this.walked += moved;
    if (abs(this.vx) > 40) this.dir = sign(this.vx);
    this.frame = this.pickFrame(moved > 0.01);
    if (moved > 0.01 && (this.stepTimer -= dt) <= 0) {
      this.stepTimer = this.isAggressive ? 0.24 : 0.6;
      game.emit('snowshoe', { x: this.x });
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

  /** Returns the speed he wants, with its sign. */
  decide(dt, game) {
    const { heroine } = game;
    const toHer = heroine.x - this.x;
    const isExposed = !heroine.isFainted && !isOutOfReach(heroine) && !heroine.hidingSpot;
    const isNear = abs(toHer) < NEAR && (toHer * this.dir > 0 || abs(toHer) < 170);
    if (isExposed && isNear && game.gust < 0.5) this.charge(game);

    // In a gust there is nothing to smell, and he holds on to his cap.
    if (game.gust > 0.5 && this.state !== 'charge') {
      if (this.state !== 'patrol') this.setState('search');
      this.lastPrint = -Infinity;
      return 0;
    }
    const towards = (x, speed) => {
      const offset = x - this.x;
      return abs(offset) < 30 ? 0 : sign(offset) * min(speed, abs(offset) * 6);
    };

    switch (this.state) {
      case 'sniff':
        if (this.stateTime > 0.8) this.setState('track');
        return 0;
      case 'track':
        return this.track(game, towards);
      case 'charge':
        if (isExposed && abs(toHer) < 1500) {
          this.targetX = heroine.x;
          this.stateTime = 0;
        } else if (abs(this.targetX - this.x) < 60 || this.stateTime > 3) {
          this.setState('search');
        }
        return towards(this.targetX, CHARGE_SPEED);
      case 'called':
        if (this.catchScent(game)) return 0;
        if (abs(this.targetX - this.x) < 60 || this.stateTime > 12) this.setState('search');
        return towards(this.targetX, TRACK_SPEED);
      case 'search':
        if (this.stateTime > 0.6 && this.catchScent(game)) return 0;
        if (this.stateTime > 2.6) {
          this.knowsHiding = false;
          this.lastPrint = -Infinity;
          this.setState('patrol');
        }
        return 0;
      default:
        return this.patrol(dt, game);
    }
  }

  patrol(dt, game) {
    if (this.catchScent(game)) return 0;
    if (this.x <= this.from) this.dir = 1;
    if (this.x >= this.to) this.dir = -1;
    if (this.x <= this.from + 5 || this.x >= this.to - 5) {
      this.pause += dt;
      if (this.pause < 1.3) return 0;
    } else this.pause = 0;
    return this.dir * PATROL_SPEED;
  }

  catchScent(game) {
    const print = game.freshestPrint(this.x, SCENT, this.lastPrint);
    if (!print) return false;
    this.setState('sniff');
    game.emit('noticed', { x: this.x });
    return true;
  }

  track(game, towards) {
    const { heroine } = game;
    const print = game.freshestPrint(this.x, TRAIL, this.lastPrint);
    if (print) {
      if (abs(print.x - this.x) < 60) this.lastPrint = print.born;
      return towards(print.x, TRACK_SPEED);
    }
    // The trail ends here.
    const isHere = abs(heroine.x - this.x) < TRAIL && !isOutOfReach(heroine);
    const spot = heroine.hidingSpot;
    if (isHere && spot && abs(spot.x - this.x) < spot.radius) {
      this.knowsHiding = true;
      this.charge(game);
    } else if (isHere && !spot) this.charge(game);
    else this.setState('search');
    return 0;
  }

  charge(game) {
    if (this.state === 'charge') return;
    this.targetX = game.heroine.x;
    this.setState('charge');
    game.emit('spotted', { x: this.x });
  }

  pickFrame(isMoving) {
    const isFast = abs(this.vx) > 1150;
    if (isMoving && isFast) return `run-${floor(this.walked / RUN_FRAME) % 4}`;
    if (isMoving && abs(this.vx) > 30) return `walk-${floor(this.walked / WALK_FRAME) % 4}`;
    if (this.state === 'sniff') return 'sniff';
    if (this.state === 'search') return 'search';
    return 'stand';
  }
}
