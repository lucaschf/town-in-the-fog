import { approach, clamp } from '../math.js';

const { abs, max, min, sign } = Math;

const PATROL_SPEED = 430;
const LAMP_SPEED = 470;
const FRESH_LAMP_SPEED = 880;
const NOISE_SPEED = 760;
const HUNT_SPEED = 1380;

/** Where the lantern hangs, to the right of `lamp.x`: the arm of every post points the same way. */
export const LANTERN_X = 289;
/** How far in front of him the bell is when he lowers it over a lantern. Measured on the drawing. */
const BELL_REACH = 484;
/** In the end he never crosses the cemetery gate. This is how close he comes to it. */
const STOP_AT_GATE = 560;
/**
 * The bell on his crook is a candle snuffer. Seconds until each part of the gesture ends: he raises the crook,
 * reaches over the lantern, smothers the flame, holds the bell there, and draws it back with the light inside.
 */
const GESTURE = { raise: 0.45, reach: 0.8, smother: 1.5, hold: 1.8, keep: 3.1 };

/** On a rooftop, or well up a ladder, she is out of his sight and hearing. A truck is not high enough. */
export const isOutOfReach = ({ action, y }) => y < (action === 'ladder' ? -620 : -1300);

/** On top of a tram. He cannot reach her there, and he only looks up when there is a light. */
export const isOverhead = ({ y }) => y < -800;

/**
 * The Snuffer, ghost of a lamplighter. He patrols between `from` and `to`, puts out every lit lamp,
 * walks towards noise and sees the phone light from far away. Trams block his sight, and on top of one she is
 * safe from his hands, and in the dark from his eyes too.
 *
 * States: patrol, snuff, investigate, search, notice, hunt. The chase version uses stare and rush.
 */
export class Snuffer {
  constructor({ id, x, from, to, dir = -1, isChase = false }) {
    this.id = id;
    this.from = from;
    this.to = to;
    this.isChase = isChase;
    this.x = x;
    this.dir = dir;
    this.vx = 0;
    this.state = isChase ? 'stare' : 'patrol';
    this.stateTime = 0;
    this.targetX = 0;
    this.lostTime = 0;
    this.targetLamp = null;
    /** He saw her slip into the hiding spot, so it will not protect her. */
    this.sawHerHide = false;
    this.animationTime = 0;
    this.frame = 'glide-0';
    this.opacity = 0;
    /** The light he has caught in his bell, from 1 to 0 while he takes it in. */
    this.glow = 0;
  }

  get isAggressive() {
    return ['notice', 'hunt', 'stare', 'rush'].includes(this.state);
  }

  /** How often the bell on his crook has swung. It only does while he walks, so standing still he is silent. */
  get bellSwings() {
    const isRunning = this.state === 'hunt' || this.state === 'rush';
    return Math.floor(this.animationTime * (isRunning ? 3.2 : 0.8));
  }

  setState(state) {
    this.state = state;
    this.stateTime = 0;
  }

  step(dt, game) {
    this.stateTime += dt;
    // He takes steps only while he moves.
    if (abs(this.vx) > 40) this.animationTime += dt;
    this.opacity = min(1, this.opacity + dt * 0.8);
    this.glow = approach(this.glow, 0, dt / 1.5);
    if (this.isChase) this.stepChase(dt, game);
    else this.stepStealth(dt, game);
  }

  // ------------------------------------------------------------------ chase

  stepChase(dt, game) {
    const { heroine } = game;
    if (this.state === 'stare') {
      this.frame = 'stare';
      if (this.stateTime > 1.7) this.setState('rush');
      return;
    }
    if (game.isEnding) {
      // Up to the closed gate, and no further.
      const left = game.level.exit.x - STOP_AT_GATE - this.x;
      this.vx = clamp(left * 4, 0, max(this.vx, 1640));
      this.x += this.vx * dt;
      this.frame = this.vx > 260 ? this.rushFrame(9) : 'stare';
      return;
    }
    // Rubber band: he is a bit slower than her, but never gets left far behind.
    const distance = abs(heroine.x - this.x);
    const speed = distance > 3000 ? 2050 : distance > 1700 ? 1790 : 1640;
    this.vx += clamp(speed - this.vx, -2500 * dt, 1700 * dt);
    this.x += this.vx * dt;
    this.dir = 1;
    this.frame = this.rushFrame(9);
    if (!heroine.isFainted && heroine.x - this.x < 230 && heroine.y > -900) {
      heroine.facing = -1;
      heroine.faint('caught');
    }
  }

  // ------------------------------------------------------------------ stealth

  canSee(game) {
    const { heroine, lightOn } = game;
    if (heroine.isFainted || heroine.hidingSpot || isOutOfReach(heroine)) return false;
    if (isOverhead(heroine) && !lightOn) return false;
    if (heroine.x <= this.from - 500 || heroine.x >= this.to + 500) return false;
    const offset = heroine.x - this.x;
    const inFront = offset * this.dir > 0;
    const range = inFront ? (lightOn ? 2300 : 850) : lightOn ? 900 : 260;
    return abs(offset) < range && !game.level.isCovered(this.x, heroine.x, heroine.y);
  }

  stepStealth(dt, game) {
    const { heroine } = game;
    const sees = this.canSee(game);
    if (sees && this.state !== 'hunt' && this.state !== 'notice') {
      this.setState('notice');
      game.emit('noticed', { x: this.x });
    }

    const goal = this.decide(dt, game, sees);
    const wanted = goal ? sign(goal.x - this.x) * goal.speed : 0;
    this.vx = approach(this.vx, wanted, 2600 * dt);
    this.x = clamp(this.x + this.vx * dt, this.from - 200, this.to + 200);
    if (abs(this.vx) > 40) this.dir = sign(this.vx);
    this.frame = this.pickFrame();

    const offset = heroine.x - this.x;
    const reach = this.state === 'hunt' ? 190 : 120;
    const exposed = !heroine.hidingSpot || this.sawHerHide;
    if (!heroine.isFainted && !isOverhead(heroine) && exposed && abs(offset) < reach) {
      heroine.facing = sign(-offset) || 1;
      heroine.faint('caught');
    }
    if (!heroine.hidingSpot) this.sawHerHide = false;
  }

  /** Runs the current state and returns where to go next, or null to stand still. */
  decide(dt, game, sees) {
    const { heroine } = game;
    const offset = heroine.x - this.x;
    switch (this.state) {
      case 'hunt': {
        if (sees) {
          this.targetX = heroine.x;
          this.lostTime = 0;
        } else {
          this.lostTime += dt;
          const justHid = heroine.hidingSpot && abs(offset) < 620 && this.lostTime < 0.25;
          if (justHid && !isOutOfReach(heroine)) {
            this.targetX = heroine.x;
            this.sawHerHide = true;
          }
        }
        const goal = { x: this.targetX, speed: HUNT_SPEED };
        if ((abs(this.targetX - this.x) < 90 && !sees) || this.lostTime > 4) this.setState('search');
        // He stands below and stares up at the light.
        else if (sees && isOverhead(heroine) && abs(offset) < 160) return null;
        return goal;
      }
      case 'notice':
        this.dir = sign(offset) || 1;
        if (!sees) {
          if (this.stateTime > 0.5) {
            this.setState('search');
            this.targetX = heroine.x;
          }
        } else if (this.stateTime > (abs(offset) < 500 ? 0.22 : 0.6)) {
          this.targetX = heroine.x;
          this.lostTime = 0;
          this.setState('hunt');
          game.emit('spotted', { x: this.x });
        }
        return null;
      case 'search':
        if (this.stateTime > 3.6) this.setState('patrol');
        return null;
      case 'investigate': {
        const goal = { x: this.targetX, speed: NOISE_SPEED };
        if (abs(this.targetX - this.x) < 120 || this.stateTime > 9) this.setState('search');
        return goal;
      }
      case 'snuff':
        this.stepGesture(dt, game);
        return null;
      default:
        return this.patrol(game.level);
    }
  }

  stepGesture(dt, game) {
    const { stateTime: t, targetLamp: lamp } = this;
    if (t > GESTURE.keep) {
      this.setState('patrol');
      return;
    }
    // He slides the last bit until the bell is right over the lantern.
    if (t < GESTURE.reach) this.x += (this.placeFor(lamp, this.dir) - this.x) * min(1, dt * 7);
    if (!lamp.lit) return;
    if (t > GESTURE.reach) {
      if (t - dt <= GESTURE.reach) game.emit('bellDown', { x: lamp.x });
      lamp.power = min(lamp.power, 1 - 0.85 * ((t - GESTURE.reach) / (GESTURE.smother - GESTURE.reach)));
    }
    if (t > GESTURE.smother) this.takeLight(lamp, game);
  }

  takeLight(lamp, game) {
    lamp.lit = false;
    this.glow = 1;
    game.emit('lampOut', { x: lamp.x, to: this.x });
  }

  /** Where he stands to reach the lantern while looking to `side`. */
  placeFor(lamp, side) {
    return lamp.x + LANTERN_X - side * BELL_REACH;
  }

  patrol(level) {
    const lamp = this.nearestLitLamp(level);
    if (lamp) {
      let side = sign(lamp.x + LANTERN_X - this.x) || 1;
      const isAllowed = (x) => x > this.from - 200 && x < this.to + 200;
      if (!isAllowed(this.placeFor(lamp, side)) && isAllowed(this.placeFor(lamp, -side))) side *= -1;
      const x = clamp(this.placeFor(lamp, side), this.from - 200, this.to + 200);
      const goal = { x, speed: lamp.justLit ? FRESH_LAMP_SPEED : LAMP_SPEED };
      if (abs(goal.x - this.x) < 40) {
        this.dir = side;
        this.targetLamp = lamp;
        lamp.justLit = false;
        this.setState('snuff');
      }
      return goal;
    }
    const goal = { x: this.dir > 0 ? this.to : this.from, speed: PATROL_SPEED };
    if (abs(goal.x - this.x) < 60) {
      this.dir *= -1;
      this.vx = 0;
      this.setState('search');
    }
    return goal;
  }

  nearestLitLamp(level) {
    const inArea = level.lamps.filter((l) => l.lit && l.x > this.from - 400 && l.x < this.to + 700);
    return inArea.reduce((best, l) => (!best || abs(l.x - this.x) < abs(best.x - this.x) ? l : best), null);
  }

  hear(x, range, { loud = false } = {}, game) {
    if (this.isChase || this.state === 'hunt' || this.state === 'notice') return;
    if (abs(x - this.x) >= range || x <= this.from - 700 || x >= this.to + 700) return;
    this.targetX = clamp(x, this.from, this.to);
    if (this.state !== 'investigate') game.emit('noticed', { x: this.x });
    this.setState('investigate');
    if (loud) this.stateTime = -3;
  }

  // ------------------------------------------------------------------ animation

  rushFrame(framesPerSecond) {
    return `rush-${Math.floor(this.animationTime * framesPerSecond) % 4}`;
  }

  pickFrame() {
    switch (this.state) {
      case 'hunt':
        return abs(this.vx) > 40 ? this.rushFrame(8) : 'stare';
      case 'notice':
        return 'stare';
      case 'search':
        return 'search';
      case 'snuff': {
        const t = this.stateTime;
        if (t < GESTURE.raise) return 'snuff-raise';
        if (t < GESTURE.reach) return 'snuff';
        return t < GESTURE.hold ? 'snuff-cover' : 'snuff-keep';
      }
      default:
        return `glide-${Math.floor(this.animationTime * 3.2) % 4}`;
    }
  }
}
