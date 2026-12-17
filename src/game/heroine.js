import { isPit } from './level.js';
import { approach, clamp, smoothstep } from './math.js';

const { abs, floor, max, min, sin } = Math;

// Speeds in units per second, accelerations in units per second squared.
export const WALK_SPEED = 600;
export const RUN_SPEED = 1800;
/** The best she can do on wet ground. */
const MUD_SPEED = 760;
const JUMP_SPEED = 1450;
/** Distance covered by one full animation cycle. It keeps the feet from sliding. */
const WALK_CYCLE = 370;
const RUN_CYCLE = 1500;
const WALK_FRAMES = 12;
const RUN_FRAMES = 16;

/** How many seconds she can hold her breath. */
export const MAX_BREATH = 7;
/** How fast she moves in behind something she hides behind. */
const SHUFFLE_SPEED = 620;

export const RUNG = 73.5;
const CLIMB_SPEED = 620;
/** Holding run on the way down she slides. */
const SLIDE_SPEED = 1000;
/** Jumping off to a side: across and up. */
const LADDER_JUMP = [950, 900];
/** She climbs two rungs with each step, so hands and feet take turns. */
const STEP = 2 * RUNG;
/**
 * Getting on and off the top of a ladder. Heights are how far her feet are below the roof.
 * Going down plays it backwards.
 */
const LADDER_TOP = 314 + 5 * RUNG;
const LADDER_EXIT = [
  { frame: 'ladder-1', until: 0.16, from: LADDER_TOP, to: 600 },
  { frame: 'ladder-top-0', until: 0.42, from: 520, to: 460 },
  { frame: 'ladder-top-1', until: 0.64, from: 365, to: 330 },
  { frame: 'ledge-knee', until: 0.86, from: 190, to: 125 },
  { frame: 'crouch-1', until: 1, from: 0, to: 0 },
];
const LADDER_EXIT_TIME = 0.42;

/** Half of her body width, used against walls. */
const BODY = 55;
/** As high as her hip. She walks up onto it without being asked to jump. */
const STEP_UP = 235;
/** A step narrower than this is not one to stand on. */
const NARROW = 130;
/** The highest edge she reaches with a jump from where she stands. */
const REACH = 1000;
/** How early she can press jump before landing, and how late after leaving an edge. */
const JUMP_BUFFER = 0.16;
const COYOTE_TIME = 0.11;
/**
 * How far she stands from what she touches, so that the drawn hand lies on it: pushing against it, and stopping
 * herself at a run. Something low has its top under her palm, so she is closer.
 */
const ARM = { low: { lean: 100, bump: 148 }, high: { lean: 136, bump: 178 } };
const LOW_WALL = 360;
/** Running into something faster than this, she bounces back. For how long, and how far. */
const BUMP_SPEED = 1200;
const BUMP_TIME = 0.3;
const BUMP_BACK = 34;
/** With the direction still held she takes one step up to it, instead of running at it again. */
const BUMP_STEP = 0.16;
/** Stepping down from something low makes no noise. */
const SOFT_LANDING = 1400;
/** What is left of her run after going over something. */
const VAULT_SPEED = 1700;

/**
 * Ledge climb. `hand` is where the palms are in each drawing, measured from the feet:
 * [forward, up]. The hands stay pinned to the ledge while the body moves.
 */
const LEDGE = [
  { frame: 'ledge-hang', hand: [-30, 718], duration: Infinity },
  { frame: 'ledge-pull', hand: [75, 610], duration: 0.17 },
  { frame: 'ledge-press', hand: [75, 314], duration: 0.18 },
  { frame: 'ledge-knee', hand: [100, 285], duration: 0.17 },
];
const [HANG, PULL, PRESS, KNEE] = [0, 1, 2, 3];
/** In the last drawing her front foot is this far above the other one. It ends up on the edge. */
const FRONT_FOOT = 125;

/**
 * Drawings in the air, each one until she falls faster than `below`. A jump goes up with negative speeds.
 */
const JUMP = [
  { frame: 'jump-windup', below: -1330 },
  { frame: 'jump-rise', below: -760 },
  { frame: 'jump-crest', below: -230 },
  { frame: 'jump-apex', below: 320 },
  { frame: 'jump-fall', below: 1050 },
  { frame: 'jump-reach', below: Infinity },
];
/** With a run-up she leaps, with the far leg first. */
const LEAP = [
  { frame: 'leap-0', below: -1080 },
  { frame: 'leap-1', below: -380 },
  { frame: 'leap-2', below: 520 },
  { frame: 'leap-3', below: Infinity },
];
const LEAP_SPEED = 1000;
/** The far foot is the one that lands, and the run goes on from it. */
const LEAP_LANDING = 8;

/** How she comes to rest, by what she did before: drawings and seconds. She moves again at once if asked to. */
const SETTLE = {
  walk: [
    ['settle-0', 0.08],
    ['settle-1', 0.1],
  ],
  brake: [
    ['brake-2', 0.11],
    ['settle-1', 0.09],
  ],
  crouch: [
    ['crouch-0', 0.07],
    ['rise-0', 0.1],
  ],
  bump: [['settle-1', 0.1]],
  lean: [['settle-1', 0.08]],
  land: [
    ['rise-0', 0.1],
    ['settle-1', 0.07],
  ],
};

/** Leaving a hiding place on the move. */
const RISE_TIME = 0.12;

/** Running into something low she lifts her legs over the edge without slowing down. */
const HOP_TIME = 0.11;
const HOP_SPEED = 900;
/** Where the hop begins, before the edge. */
const HOP_DISTANCE = 130;
const HOP_FRAME = 4;

/**
 * Input read by the heroine every step.
 * @typedef {{dir:-1|0|1, run?:boolean, jump?:boolean, up?:boolean, down?:boolean}} Input
 */

export class Heroine {
  constructor(game) {
    this.game = game;
    this.reset(0, 0);
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = true;
    /** Last floor height, so the camera does not bob with every jump. */
    this.cameraY = y;

    // Drawing.
    this.frame = 'idle-0';
    this.drawFacing = 1;
    this.squash = 1;
    this.squashVelocity = 0;
    this.breathScale = 1;
    this.time = 0;
    this.cycle = 0;

    // Animation state.
    this.mode = 'idle';
    this.previousMode = 'idle';
    this.modeTime = 0;

    // Timers, in seconds.
    this.landTimer = 0;
    this.turnTimer = 0;
    this.jumpBuffer = 0;
    this.coyoteTimer = 0;
    this.standUpTimer = 0;
    /** She straightens up while she walks on. */
    this.riseTimer = 0;
    this.grabCooldown = 0;
    this.gaspTimer = 0;
    this.jumpHeld = false;
    /** Whether the key was down in the step before, whatever she was doing. */
    this.wasJumping = false;
    this.isLeaping = false;
    /** In the air only because she walked off something low. */
    this.isSteppingDown = false;

    /** Special state that replaces normal movement: '', 'ledge', 'hop', 'ladder' or 'faint'. */
    this.action = '';
    this.actionTime = 0;
    this.faintCause = null;
    this.faintPace = 1;

    this.ledge = null;
    this.hop = null;
    this.ladder = null;
    /** The jump key was already down, so it climbs. Pressed again with a direction, she jumps off. */
    this.ladderJump = false;
    this.climbed = 0;
    /** Progress over the top of the ladder: 0 on the rungs, 1 on the roof. */
    this.ladderExit = 0;
    this.exitDirection = 0;

    /** Where the player wants to go in this step, and whether running. */
    this.wish = 0;
    this.isHurried = false;
    /** What she is pushing against and could climb with a jump, and for how long. */
    this.climbable = null;
    /** Her hand is on it. */
    this.isTouching = false;
    /** She ran into something and bounces back: `{edge, facing, speed, isLow, distance, lean, time}`. */
    this.bump = null;
    this.pushTime = 0;

    this.hidingSpot = null;
    this.breath = MAX_BREATH;
    this.holdingBreath = false;
  }

  get isFainted() {
    return this.action === 'faint';
  }

  setPose(mode, frame) {
    if (mode !== this.mode) this.enterMode(mode);
    this.frame = frame;
    this.breathScale = 1;
    this.drawFacing = this.facing;
    this.squash += (1 - this.squash) * 0.2;
    this.squashVelocity = 0;
  }

  enterMode(mode) {
    this.previousMode = this.mode;
    this.mode = mode;
    this.modeTime = 0;
  }

  /** @param {'caught'|'fell'} cause */
  faint(cause) {
    if (this.isFainted) return;
    this.action = 'faint';
    this.faintCause = cause;
    // The same place again: she has seen it, and wants to try.
    this.faintPace = this.game.faintsHere > 0 ? 1.7 : 1;
    this.actionTime = 0;
    this.vx = 0;
    this.game.emit('faint', cause);
  }

  /** @param {number} dt @param {Input} input */
  step(dt, input) {
    this.time += dt;
    this.grabCooldown -= dt;
    this.standUpTimer -= dt;
    this.riseTimer -= dt;
    const isJumpPressed = Boolean(input.jump) && !this.wasJumping;
    this.wasJumping = Boolean(input.jump);

    const nearLadder = this.startLadder(input);
    this.hidingSpot = null;
    if (this.action) {
      // Pressed on the way up over an edge, the jump waits for her to get there.
      this.jumpBuffer -= dt;
      if (isJumpPressed && this.isGettingUp) this.jumpBuffer = JUMP_BUFFER;
      if (this.stepAction(dt, input)) return;
    }

    const jump = Boolean(input.jump || (input.up && !nearLadder));
    this.gaspTimer -= dt;
    // The cough gives her away, but it never holds her back when the player wants to run.
    const isCoughing = this.gaspTimer > 0 && !input.dir && !jump;
    const scared = this.game.scareTimer > 0 || isCoughing;
    const crouching = (input.down || this.standUpTimer > 0) && this.grounded && !scared;
    let dir = scared || crouching ? 0 : input.dir;
    if (this.stepBump(dt, dir, crouching)) dir = 0;
    this.wish = dir;
    this.isHurried = Boolean(input.run);

    this.stepRunning(dt, dir, input.run);
    this.stepJump(dt, jump, scared);
    if (!this.grounded) {
      if (this.stepAirborne(dt, input, jump)) return;
    } else if (this.game.level.floorAt(this.x, this.y) > this.y + 4) {
      // Off something low she just steps down. Only a jump or a real fall floats.
      this.isSteppingDown = this.game.level.floorAt(this.x, this.y) <= this.y + STEP_UP;
      this.vy = this.isSteppingDown ? 700 : 250;
      this.grounded = false;
      this.coyoteTimer = COYOTE_TIME;
      this.isLeaping = abs(this.vx) > LEAP_SPEED;
    }
    this.stepHorizontal(dt);
    if (this.action) {
      this.stepAction(1e-4, { dir, jump: false });
      return;
    }

    this.landTimer -= dt;
    if (this.grounded || this.y > this.cameraY) this.cameraY = this.y;
    this.squashVelocity += (-260 * (this.squash - 1) - 22 * this.squashVelocity) * dt;
    this.squash += this.squashVelocity * dt;

    this.animate(dt, { dir, scared, crouching });
    this.stepBreath(dt);
  }

  // ------------------------------------------------------------------ normal movement

  stepRunning(dt, dir, run) {
    const isMuddy = this.game.level.isMuddy(this.x, this.y);
    const target = dir * (run ? (isMuddy ? (this.game.level.mudSpeed ?? MUD_SPEED) : RUN_SPEED) : WALK_SPEED);
    this.speedBefore = abs(this.vx);
    const isReversing = dir * this.vx < 0;
    let acceleration = isReversing ? 6000 : 4200;
    if (this.grounded) {
      if (!dir) acceleration = 8600;
      // All the way down to zero, or the turn would slide like on ice.
      else if (isReversing) acceleration = 14000;
      else if (abs(target) <= this.speedBefore) acceleration = 9500;
      else acceleration = run ? 7200 : 4600;
    }
    if (this.grounded && this.game.level.isSlippery(this.x, this.y)) acceleration *= 0.2;
    this.vx = approach(this.vx, target, acceleration * dt);

    if (dir && dir !== this.facing && (!this.grounded || dir * this.vx >= -420)) {
      this.facing = dir;
      this.drawFacing = dir;
      if (this.grounded) this.turnTimer = 0.045;
    }
    this.turnTimer -= dt;
  }

  stepJump(dt, jump, scared) {
    if (jump && !this.jumpHeld && !scared) this.jumpBuffer = JUMP_BUFFER;
    this.jumpHeld = jump;
    this.jumpBuffer -= dt;
    this.coyoteTimer = this.grounded ? COYOTE_TIME : this.coyoteTimer - dt;

    // She leaves the ground in this very step. The wind-up is only drawn, see `JUMP`.
    if (this.jumpBuffer <= 0 || this.coyoteTimer <= 0) return;
    this.jumpBuffer = 0;
    this.coyoteTimer = 0;
    this.vy = -JUMP_SPEED;
    // The jump came a moment too late, and still carries her as if it had not.
    if (this.bump) this.vx = this.bump.facing * this.bump.speed;
    this.bump = null;
    this.isLeaping = abs(this.vx) > LEAP_SPEED;
    this.isSteppingDown = false;
    this.grounded = false;
    this.squashVelocity = 1.4;
    this.game.emit('jump');
  }

  /** Returns true when the step ended in another state (ledge or fall). */
  stepAirborne(dt, input, jump) {
    const before = this.y;
    let gravity = 4700;
    if (this.isSteppingDown) gravity = 7000;
    else if (abs(this.vy) < 250) gravity = 2900;
    else if (this.vy < 0) gravity = jump || this.vy > -650 ? 3500 : 5200;
    this.vy = min(this.vy + gravity * dt, 3200);
    const ground = this.game.level.floorAt(this.x, before);
    this.y += this.vy * dt;

    if (this.tryGrabLedge(input)) {
      this.stepAction(1e-4, { dir: 0, jump: true });
      return true;
    }
    if (this.y >= ground && !isPit(ground)) {
      this.landTimer = this.isSteppingDown ? 0 : this.vy > 2300 ? 0.45 : this.speedBefore > 600 ? 0.1 : 0.3;
      const isSoft = this.isSteppingDown || this.vy < SOFT_LANDING;
      this.y = ground;
      this.vy = 0;
      this.grounded = true;
      this.squashVelocity = isSoft ? -0.6 : -1.1;
      // Out of a leap she runs on with the foot that touched the ground.
      const runsOn = this.isLeaping && abs(this.vx) > LEAP_SPEED;
      this.cycle = runsOn ? LEAP_LANDING / RUN_FRAMES : 0.06;
      if (runsOn && this.landTimer <= 0.1) this.landTimer = 0;
      this.game.emit('land', { surface: this.game.surfaceAt(this.x, this.y), x: this.x });
      if (!isSoft) this.game.landed();
      this.isSteppingDown = false;
    }
    if (this.y > 500) {
      this.faint('fell');
      return true;
    }
    return false;
  }

  /** What she would run into on the way: `{edge, solid}`. Low things do not count, she steps over those. */
  wallAhead() {
    const { wish, x, y } = this;
    const walls = this.game.level.solids
      .filter((s) => -y >= s.bottom - 5 && s.top + y > STEP_UP)
      .map((solid) => ({ edge: wish > 0 ? solid.x0 : solid.x1, solid }));
    if (wish > 0) for (const gate of this.game.closedGates()) walls.push({ edge: gate - 80 + ARM.high.lean });
    return walls
      .filter(({ edge }) => (edge - x) * wish >= BODY - 1)
      .reduce((a, b) => (!a || abs(b.edge - x) < abs(a.edge - x) ? b : a), null);
  }

  /** Puts her hand on what is in the way, or stops her with it when she is running. Returns where she ends up. */
  touch(next, dt) {
    const wall = this.grounded && this.wish ? this.wallAhead() : null;
    if (!wall) return { next };
    const { edge, solid } = wall;
    const isLow = Boolean(solid) && solid.top + this.y < LOW_WALL;
    const arm = isLow ? ARM.low : ARM.high;
    const facing = this.wish;
    const speed = this.vx * facing;
    const isFast = speed > BUMP_SPEED;
    const room = (edge - next) * facing;
    if (room > (isFast ? arm.bump : arm.lean)) return { next };
    this.vx = 0;
    if (isFast) {
      this.bump = { edge, facing, speed, isLow, distance: arm.bump, lean: arm.lean, time: 0 };
      this.squashVelocity = -0.8;
      this.game.emit('bump', { x: edge, surface: this.game.surfaceAt(this.x, this.y) });
      return { next: room < 0 ? this.x : next };
    }
    this.isTouching = true;
    const reachable = solid && !solid.isRoof && solid.top + this.y <= REACH && this.isFree(solid, facing);
    return { next: this.makeRoom(edge, facing, arm.lean, 700 * dt), pushed: reachable ? solid : null };
  }

  /** Steps back until there is space for her arm, but never off an edge. */
  makeRoom(edge, facing, distance, step) {
    const x = approach(this.x, edge - facing * distance, step);
    return this.game.level.floorAt(x - facing * 20, this.y) === this.y ? x : this.x;
  }

  /** Returns true while she bounces back. Any other movement ends it at once. */
  stepBump(dt, dir, crouching) {
    const { bump } = this;
    if (!bump) return false;
    bump.time += dt;
    if (
      bump.time > BUMP_TIME + (dir ? BUMP_STEP : 0) ||
      crouching ||
      !this.grounded ||
      dir === -bump.facing
    ) {
      this.bump = null;
      return false;
    }
    const away = bump.distance + BUMP_BACK * smoothstep(0.08, 0.22, bump.time);
    const back = away + (bump.lean - away) * smoothstep(BUMP_TIME, BUMP_TIME + BUMP_STEP, bump.time);
    this.x = this.makeRoom(bump.edge, bump.facing, back, 900 * dt);
    return true;
  }

  stepHorizontal(dt) {
    this.isTouching = false;
    const touched = this.touch(this.x + this.vx * dt, dt);
    let { next } = touched;
    let pushed = touched.pushed ?? null;
    for (const solid of this.game.level.solids) {
      if (-this.y < solid.bottom - 5 || -this.y >= solid.top - 3) continue;
      const isRunning = this.grounded && this.isHurried && this.wish * this.vx > HOP_SPEED;
      const isLowStep = !solid.isRoof && solid.top + this.y <= STEP_UP;
      const margin = isRunning && isLowStep ? HOP_DISTANCE : BODY;
      const left = solid.x0 - margin;
      const right = solid.x1 + margin;
      if (next <= left || next >= right) continue;

      // Running into the lip of a low obstacle puts her on top of it instead of stopping her.
      if (solid.isLow && solid.top + this.y < 70 && this.vy > -200) {
        if (next > solid.x0 - 20 && next < solid.x1 + 20) {
          this.y = -solid.top;
          this.vy = 0;
          this.grounded = true;
        }
        continue;
      }
      const facing = this.x <= left + 1 ? 1 : this.x >= right - 1 ? -1 : 0;
      if (facing) {
        const step = this.lastStep(solid, facing);
        const rise = step.top + this.y;
        if (this.wish === facing && !solid.isRoof && this.isFree(step, facing)) {
          if (this.grounded && rise <= STEP_UP) {
            const edge = facing > 0 ? step.x0 : step.x1;
            if (isRunning) this.enterHop({ edge, top: step.top, facing });
            else this.enterLedge({ edge, top: step.top, facing, phase: KNEE });
            this.game.emit('grab');
            return;
          }
          if (rise <= REACH) pushed = step;
        }
        next = facing > 0 ? left : right;
        // On the way up over something low she keeps her speed, so the jump carries her across.
        const clears = this.vy < 0 && !solid.isRoof && this.vy ** 2 / 7000 > rise;
        if (!clears) this.vx = facing > 0 ? min(0, this.vx) : max(0, this.vx);
      } else if (solid.bottom === 0 && !solid.isRoof && this.y === 0) {
        next = this.x < (left + right) / 2 ? left : right;
      }
    }
    for (const gate of this.game.closedGates()) {
      if (this.y > -1800 && next > gate - 80 && this.x <= gate) {
        next = min(next, gate - 80);
        this.vx = 0;
      }
    }
    this.x = clamp(next, this.game.level.minX, this.game.level.maxX);
    this.pushTime = pushed && this.grounded ? this.pushTime + dt : 0;
    this.climbable = pushed;
  }

  /**
   * A drawing can be made of steps that are too narrow to stand on, like the runners of a sled in front of its load.
   * She goes onto the one behind them in a single movement, as long as it is not too high.
   */
  lastStep(solid, facing) {
    const edgeOf = (s) => (facing > 0 ? s.x0 : s.x1);
    let step = solid;
    for (;;) {
      const next = this.game.level.solids.find(
        (s) =>
          s !== step &&
          !s.isRoof &&
          s.bottom === 0 &&
          s.top > step.top &&
          s.top + this.y <= STEP_UP &&
          (edgeOf(s) - edgeOf(step)) * facing >= 0 &&
          (edgeOf(s) - edgeOf(step)) * facing < NARROW,
      );
      if (!next) return step;
      step = next;
    }
  }

  /** Whether there is room for her on top of a solid, behind its edge. */
  isFree(solid, facing) {
    const x = facing > 0 ? solid.x0 + 60 : solid.x1 - 60;
    return !this.game.level.solids.some(
      (s) => s !== solid && x > s.x0 && x < s.x1 && s.top > solid.top + 5 && s.bottom < solid.top + 600,
    );
  }

  // ------------------------------------------------------------------ special states

  /** On the way over an edge, where nothing but the end of the movement is left. */
  get isGettingUp() {
    if (this.action === 'ledge') return this.ledge.phase !== HANG;
    return this.action === 'hop' || this.exitDirection > 0;
  }

  /** The ladder she could climb from where she is. */
  get ladderUp() {
    if (this.action || this.grabCooldown > 0) return null;
    return this.game.level.ladders.find((l) => abs(this.x - l.x) < 110 && this.y > -l.height + 320) ?? null;
  }

  /** The ladder that starts on the roof she stands on. */
  get ladderDown() {
    if (this.action || !this.grounded) return null;
    return this.game.level.ladders.find((l) => abs(this.y + l.height) < 3 && abs(this.x - l.x) < 230) ?? null;
  }

  /** Whether up would take her somewhere. */
  get canClimb() {
    return this.action === 'ladder' || this.action === 'ledge' || Boolean(this.ladderUp);
  }

  /** Starts a ladder climb when asked to. Returns the ladder within reach, if any. */
  startLadder(input) {
    const near = this.ladderUp;
    // On the move the jump key is for jumping, even in front of a ladder.
    if (near && (input.up || (input.jump && !this.jumpHeld && !input.dir))) {
      this.climbed = max(0, -this.y);
      this.ladderJump = true;
      this.enterLadder(near);
      this.landTimer = 0;
      this.jumpBuffer = 0;
    } else if (input.down) {
      const below = this.ladderDown;
      if (below) {
        this.enterLadder(below);
        this.ladderExit = 1;
        this.exitDirection = -1;
      }
    }
    return near;
  }

  enterLadder(ladder) {
    this.action = 'ladder';
    // What is left of the ground she came from must not become a second jump later.
    this.coyoteTimer = 0;
    this.isSteppingDown = false;
    this.ladder = ladder;
    this.ladderExit = 0;
    this.exitDirection = 0;
    this.vx = 0;
    this.grounded = false;
  }

  /** Returns true while the special state stays in control. */
  stepAction(dt, input) {
    this.modeTime += dt;
    if (this.action === 'faint') return this.stepFaint(dt);
    if (this.action === 'ledge') return this.stepLedge(dt, input);
    if (this.action === 'hop') return this.stepHop(dt);
    if (this.action === 'ladder') return this.stepLadder(dt, input);
    return false;
  }

  leaveAction({ cooldown = this.grabCooldown, vx = 0, vy = 0, grounded = false } = {}) {
    this.action = '';
    this.grabCooldown = cooldown;
    this.vx = vx;
    this.vy = vy;
    this.grounded = grounded;
    return false;
  }

  stepFaint(dt) {
    const t = (this.actionTime += dt * this.faintPace);
    if (this.faintCause === 'fell') {
      this.vy += 3000 * dt;
      this.y += min(2600, this.vy) * dt;
      this.setPose('faint', 'jump-fall');
      this.game.darkness = smoothstep(0.1, 0.7, t);
      if (t > 0.9) this.game.respawn();
      return true;
    }
    if (t < 0.3) this.x -= this.facing * 260 * dt;
    const ground = this.game.level.floorAt(this.x, this.y);
    if (this.y < ground) this.y = min(ground, this.y + 1800 * dt);
    this.setPose('faint', t < 0.3 ? 'faint-0' : t < 0.8 ? 'faint-1' : t < 1.05 ? 'faint-2' : 'faint-3');
    this.game.darkness = smoothstep(1, 1.4, t);
    if (t > 1.45) this.game.respawn();
    return true;
  }

  tryGrabLedge(input) {
    if (this.grabCooldown > 0 || this.isSteppingDown) return false;
    for (const solid of this.game.level.solids) {
      const above = solid.top + this.y;
      // What is no taller than her chest she takes on the way up. Waiting for the fall would cost half a second.
      const isVault = !solid.isRoof && solid.bottom === 0 && above <= 400;
      if (above < (isVault ? 25 : 190) || above > 790) continue;
      if (this.vy < -950 && !isVault) continue;

      for (const [edge, facing] of [
        [solid.x0, 1],
        [solid.x1, -1],
      ]) {
        const reach = (this.x - edge) * facing;
        if (reach < -190 || reach > (solid.isRoof ? 10 : 40)) continue;
        if (!solid.isRoof && reach < -145 && above < 640) continue;

        // Standing next to it and looking at it is enough.
        const pressing =
          input.dir === facing || (isVault && !input.dir && this.facing === facing && this.jumpHeld);
        let phase = above > 640 ? HANG : above > 400 ? PULL : above > 150 ? PRESS : KNEE;
        if (phase !== HANG && !pressing) continue;
        if (phase === HANG && !pressing && this.vx * facing < -50) continue;

        // Never hang so low that the body would go through the floor under the ledge.
        const floorBelow = this.game.level.floorAt(edge - facing * 60, this.y);
        const feetAt = (p) => LEDGE[p].hand[1] - solid.top;
        if (phase === HANG && feetAt(HANG) > floorBelow - 12) phase = PULL;
        if (phase === PULL && feetAt(PULL) > floorBelow - 6) phase = PRESS;
        if (phase === PRESS && feetAt(PRESS) > floorBelow - 6) phase = KNEE;
        if (phase !== HANG && !pressing) continue;

        this.enterLedge({ edge, top: solid.top, facing, phase });
        this.game.emit('grab');
        this.jumpHeld = true;
        return true;
      }
    }
    return false;
  }

  enterLedge({ edge, top, facing, phase }) {
    this.action = 'ledge';
    this.coyoteTimer = 0;
    this.isSteppingDown = false;
    this.facing = facing;
    // In a hurry she goes over it in half the time.
    const pace = this.isHurried ? 2.1 : 1.4;
    const floor = this.game.level.floorAt(this.x, this.y);
    const [startX, startY] = [this.x, this.y];
    this.ledge = { edge, top, phase, firstPhase: phase, time: 0, pace, startX, startY, floor };
    this.vx = 0;
    this.vy = 0;
  }

  stepLedge(dt, input) {
    const ledge = this.ledge;
    ledge.time += dt * ledge.pace;
    const climb = (input.jump && !this.jumpHeld) || input.up || input.dir === this.facing;
    this.jumpHeld = Boolean(input.jump || input.up);

    if (ledge.phase === HANG) {
      if (ledge.time > 0.06 && climb) {
        ledge.phase = PULL;
        ledge.time = 0;
      } else if (input.down && ledge.time > 0.15) {
        return this.leaveAction({ cooldown: 0.5, vy: 60 });
      }
    } else if (ledge.time > LEDGE[ledge.phase].duration) {
      ledge.phase++;
      ledge.time = 0;
      if (ledge.phase > KNEE) {
        this.x = ledge.edge + this.facing * 60;
        this.y = -ledge.top;
        // With the key held she walks on at once.
        const goesOn = input.dir === this.facing;
        this.standUpTimer = goesOn ? 0 : 0.2;
        this.riseTimer = goesOn ? (input.run ? 0.06 : 0.13) : 0;
        this.jumpHeld = true;
        return this.leaveAction({
          grounded: true,
          vx: goesOn ? this.facing * (input.run ? VAULT_SPEED : WALK_SPEED) : 0,
        });
      }
    }

    const { frame, hand } = LEDGE[ledge.phase];
    const t = ledge.time;
    const blend = ledge.phase === ledge.firstPhase ? smoothstep(0, 0.1, t) : 1;
    let x = ledge.startX + (ledge.edge - this.facing * hand[0] - ledge.startX) * blend;
    let y = ledge.startY + (hand[1] - ledge.top - ledge.startY) * blend;
    if (ledge.phase === HANG) {
      y += 3 * sin(this.time * 2.2) * blend;
    } else if (ledge.phase === PULL) {
      y -= 80 * smoothstep(0.02, 0.17, t);
    } else if (ledge.phase === PRESS) {
      if (ledge.firstPhase !== PRESS) y += 70 * (1 - smoothstep(0, 0.1, t));
    } else {
      // From the hands to the front foot. Onto something low there are no hands: she just steps up.
      const push = smoothstep(0, LEDGE[KNEE].duration, t);
      if (ledge.firstPhase === KNEE) [x, y] = [ledge.startX, ledge.startY];
      x += (ledge.edge + this.facing * 25 - x) * push;
      y += (FRONT_FOOT - ledge.top - y) * push;
    }
    this.x = x;
    // Her feet never go into the floor.
    this.y = min(y, ledge.floor);
    this.cameraY = this.y;
    this.setPose('ledge', frame);
    return true;
  }

  enterHop({ edge, top, facing }) {
    this.action = 'hop';
    this.facing = facing;
    this.isSteppingDown = false;
    const speed = abs(this.vx);
    const startX = this.x;
    const reach = max(speed * HOP_TIME, (edge - startX) * facing + 40);
    this.hop = { startX, startY: this.y, top, reach, speed, time: 0 };
  }

  stepHop(dt) {
    const { hop } = this;
    hop.time += dt;
    const t = min(1, (hop.time * hop.speed) / hop.reach);
    this.x = hop.startX + this.facing * hop.reach * t;
    this.y = hop.startY + (-hop.top - hop.startY) * smoothstep(0, 0.8, t);
    this.cameraY = this.y;
    if (t >= 1) {
      this.y = -hop.top;
      this.cycle = (HOP_FRAME + 2) / RUN_FRAMES;
      return this.leaveAction({ grounded: true, vx: this.facing * hop.speed });
    }
    this.setPose('hop', `run-${HOP_FRAME + (t > 0.5 ? 1 : 0)}`);
    return true;
  }

  /** The ladder faces the viewer, so she is drawn from behind. */
  stepLadder(dt, input) {
    const { ladder } = this;
    this.x += (ladder.x - this.x) * min(1, dt * 16);
    this.jumpHeld = true;
    if (this.exitDirection) return this.stepLadderExit(dt, input);

    const direction = (input.up || input.jump ? 1 : 0) - (input.down ? 1 : 0);
    const jumps = input.jump && !this.ladderJump;
    this.ladderJump = Boolean(input.jump);
    if (input.dir && jumps) {
      this.facing = input.dir;
      this.isLeaping = false;
      this.game.emit('jump');
      const [across, up] = LADDER_JUMP;
      return this.leaveAction({ cooldown: 0.4, vx: input.dir * across, vy: -up });
    }
    if (input.dir && !direction) {
      this.facing = input.dir;
      return this.leaveAction({ cooldown: 0.5, vx: input.dir * 250 });
    }

    const rungBefore = floor(this.climbed / RUNG);
    this.climbed += direction * (direction < 0 && input.run ? SLIDE_SPEED : CLIMB_SPEED) * dt;
    if (!direction) this.climbed = approach(this.climbed, Math.round(this.climbed / STEP) * STEP, 260 * dt);
    if (floor(this.climbed / RUNG) !== rungBefore) this.game.emit('rung');

    const top = ladder.height - LADDER_TOP;
    if (this.climbed >= top && direction > 0) {
      this.exitDirection = 1;
      return this.stepLadderExit(0, input);
    }
    if (this.climbed <= 0 && direction < 0) {
      this.y = 0;
      return this.leaveAction({ cooldown: 0.3, grounded: true });
    }
    this.climbed = clamp(this.climbed, 0, top);

    // She rests at each step and then moves quickly to the next. One hand and one foot stay in place, and
    // every other step is the same drawing mirrored.
    const steps = this.climbed / STEP;
    const step = floor(steps + 1e-6);
    const fraction = steps - step;
    const next = fraction > 0.82 ? 1 : 0;
    const side = (step + next) % 2 ? -1 : 1;
    this.y = -STEP * (step + smoothstep(0.3, 1, fraction));
    this.cameraY = this.y;
    this.setPose('ladder', fraction > 0.42 && !next ? 'ladder-1' : 'ladder-0');
    this.drawFacing = side;
    return true;
  }

  stepLadderExit(dt, { dir, run }) {
    const { height } = this.ladder;
    this.ladderExit += (this.exitDirection * dt) / LADDER_EXIT_TIME;
    const progress = this.ladderExit;
    if (progress >= 1 && this.exitDirection > 0) {
      this.y = this.cameraY = -height;
      // With a direction held she is already on her way.
      this.standUpTimer = dir ? 0 : 0.1;
      this.riseTimer = dir ? 0.1 : 0;
      if (dir) this.facing = dir;
      return this.leaveAction({ grounded: true, vx: dir * (run ? LEAP_SPEED : WALK_SPEED) });
    }
    if (progress <= 0 && this.exitDirection < 0) {
      this.climbed = height - LADDER_TOP;
      this.exitDirection = 0;
      return true;
    }
    const index = LADDER_EXIT.findIndex((phase) => progress <= phase.until);
    const { frame, until, from, to } = LADDER_EXIT[index];
    const start = index ? LADDER_EXIT[index - 1].until : 0;
    this.y = -height + from + (to - from) * smoothstep(start, until, progress);
    this.cameraY = -height + LADDER_TOP * (1 - smoothstep(0, 1, progress));
    this.setPose('ladder', frame);
    // The crouch is a side view, so it follows the way she was facing.
    if (frame.startsWith('ladder')) this.drawFacing = 1;
    return true;
  }

  // ------------------------------------------------------------------ animation

  animate(dt, { dir, scared, crouching }) {
    const speed = abs(this.vx);
    let mode = this.pickMode(speed, dir, scared, crouching);
    if (mode !== this.mode) {
      // Out of a crouch she straightens up while she is already on her way.
      if (this.mode === 'crouch' && dir) {
        this.riseTimer = RISE_TIME;
        mode = 'rise';
      }
      if (mode === 'run' && !['walk', 'land', 'air', 'hop'].includes(this.mode)) this.cycle = 0;
      if (mode === 'walk' && this.mode !== 'run') this.cycle = this.mode === 'idle' ? 0.9 : 0;
      this.enterMode(mode);
    }
    this.modeTime += dt;
    if (mode === 'walk' || mode === 'run') this.advanceCycle(dt, speed, mode);
    this.frame = this.pickFrame(mode, speed);
    this.breathScale = mode === 'idle' || mode === 'crouch' ? 1 + 0.004 * sin(this.time * 2) : 1;
  }

  pickMode(speed, dir, scared, crouching) {
    if (!this.grounded && !this.isSteppingDown) return 'air';
    if (scared) return 'scare';
    if (crouching) return 'crouch';
    if (this.riseTimer > 0) return 'rise';
    if (this.bump) return 'bump';
    if (this.landTimer > 0) return 'land';
    if (this.turnTimer > 0) return 'turn';
    if (this.isTouching) return 'lean';
    // From a walk she only needs a last short step.
    const isFast = speed > (this.mode === 'brake' ? 320 : WALK_SPEED + 60);
    if (isFast && (!dir || dir * this.vx < 0)) return 'brake';
    if (speed < 30) return 'idle';
    // The stop is one movement, down to the last step.
    if (this.mode === 'brake' && !dir) return 'brake';
    // In a hurry the first step is already a running one.
    if (this.isHurried && dir * this.vx > 0) return 'run';
    return speed > WALK_SPEED + 220 ? 'run' : 'walk';
  }

  advanceCycle(dt, speed, mode) {
    const before = this.cycle;
    this.cycle = (this.cycle + (speed * dt) / (mode === 'run' ? RUN_CYCLE : WALK_CYCLE)) % 1;
    const footDown = (phase) => before < phase && this.cycle >= phase;
    if (footDown(0.05) || footDown(0.55)) {
      this.game.emit('step', { gait: mode, surface: this.game.surfaceAt(this.x, this.y), x: this.x });
      this.game.footstep(mode);
    }
  }

  pickFrame(mode, speed) {
    const t = this.modeTime;
    const from = this.previousMode;
    switch (mode) {
      case 'run':
        if (t < 0.07 && from !== 'air' && from !== 'land' && from !== 'hop' && from !== 'rise')
          return 'run-start';
        return `run-${floor(this.cycle * RUN_FRAMES)}`;
      case 'walk':
        return `walk-${floor(this.cycle * WALK_FRAMES)}`;
      case 'rise':
        return this.riseTimer > 0.06 ? 'crouch-1' : 'crouch-0';
      case 'air':
        return (this.isLeaping ? LEAP : JUMP).find(({ below }) => this.vy < below).frame;
      case 'land':
        return speed > 600 || this.landTimer > 0.12 ? 'land-0' : 'land-1';
      case 'turn':
        return 'turn';
      case 'brake':
        return t < 0.09 ? 'brake-0' : 'brake-1';
      case 'bump':
        // Over something low there is nothing for her palm to hit, and it goes straight to her hips.
        if (this.bump.time > BUMP_TIME)
          return this.bump.time > BUMP_TIME + BUMP_STEP / 2 ? 'walk-2' : 'walk-0';
        return t < 0.12 && !this.bump.isLow ? 'bump-0' : 'bump-1';
      case 'lean':
        // Up at the edge, and now and then over her shoulder.
        return t % 3.8 > 2.9 ? 'lean-1' : 'lean-0';
      case 'scare':
        return t < 0.13 ? 'scare-0' : 'scare-1';
      case 'crouch':
        if (this.standUpTimer > 0) return this.standUpTimer > 0.1 ? 'crouch-1' : 'crouch-0';
        if (t < 0.09) return 'crouch-0';
        if (t < 0.35) return 'crouch-1';
        // Hand over her mouth, closing her eyes tight now and then.
        return t < 0.45 || (t - 0.45) % 3.4 > 2.5 ? 'hide-eyes-closed' : 'hide-eyes-open';
      default:
        return this.settleFrame(from, t) ?? (t % 4.2 > 3.1 ? 'idle-1' : 'idle-0');
    }
  }

  settleFrame(from, time) {
    let until = 0;
    for (const [frame, seconds] of SETTLE[from] ?? []) if (time < (until += seconds)) return frame;
    return null;
  }

  // ------------------------------------------------------------------ hiding

  /** What she could hide behind from where she stands, or null. */
  get nearbyCover() {
    if (this.y !== 0) return null;
    return this.game.level.hidingSpots.find((spot) => abs(this.x - spot.x) < spot.radius) ?? null;
  }

  stepBreath(dt) {
    if (this.mode === 'crouch' && this.standUpTimer <= 0 && this.nearbyCover) {
      const spot = (this.hidingSpot = this.nearbyCover);
      const inside = clamp(this.x, spot.x - spot.cover, spot.x + spot.cover);
      this.x += clamp(inside - this.x, -SHUFFLE_SPEED * dt, SHUFFLE_SPEED * dt);
    }
    this.holdingBreath = Boolean(this.hidingSpot) && this.game.threatDistance < this.game.breathRange;
    if (!this.holdingBreath) {
      this.breath = min(MAX_BREATH, this.breath + dt * 1.6);
      return;
    }
    this.breath -= dt;
    if (this.breath <= 0) {
      this.breath = 2;
      this.gaspTimer = 1.1;
      this.game.emit('gasp');
      this.game.makeNoise(this.x, 1600, { loud: true });
    }
  }
}
