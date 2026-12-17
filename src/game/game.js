import { Heroine } from './heroine.js';
import { smoothstep } from './math.js';

const { abs, max, min } = Math;

/** How far the phone light reaches a mark, and how long the chalk keeps glowing afterwards. */
const MARK_REACH = 1700;
const MARK_GLOW_TIME = 2.6;
/** Seconds that an early press of the use key is remembered. */
const USE_BUFFER = 0.18;
/** How far she must get from the last checkpoint for a resting place to count as a new one. */
const REST_STEP = 1500;
/** No creature can be this close when a resting place saves, or when she comes back to it. */
const REST_CALM = 1000;
const RETURN_CALM = 2200;
/** How close she gets before a crow flies away. Running scares them from further. */
const CROW_FEAR = { run: 900, other: 520 };

/**
 * State and rules shared by every level. A level extends it with its map, its creatures and its script.
 *
 * It knows nothing about drawing, sound or the DOM: it receives input through `step` and reports what
 * happened through `events`.
 */
export class Game {
  /** @param {import('./level.js').Level} level */
  constructor(level) {
    this.level = level;
    this.heroine = new Heroine(this);
    /** @type {{name:string, data?:any}[]} Drained by the caller after each step. */
    this.events = [];
    this.snuffers = [];
    this.mourners = [];
    this.start();
  }

  // ------------------------------------------------------------------ what each level defines

  /** Puts creatures, lamps and gates where the checkpoint needs them. */
  setUp() {}
  /**
   * Calls `add(x, y, radius, label, hold, run, {work, progress})` for everything she can use. `work(dt)`
   * is for long jobs: it runs while the key is held, with both hands busy, so the phone is dark.
   */
  addInteractions() {}
  /** The creatures that walk a round between `from` and `to`. */
  get walkers() {
    return [];
  }
  /** Checkpoints, messages and everything that happens once. */
  runScript() {}
  /** Moves creatures and sets `threatDistance`. */
  stepCreatures() {}
  /** @returns {{x:number, open:number}[]} gates across the way, `open` from 0 to 1 */
  get gates() {
    return [];
  }
  /** @returns {{kind:string, x:number, height:number}[]} pick-ups and notes still to be found */
  get items() {
    return [];
  }
  /** Key of the current objective in the strings file. */
  get objective() {
    return null;
  }

  // ------------------------------------------------------------------ state

  emit(name, data) {
    this.events.push({ name, data });
  }

  start(save) {
    this.time = save?.time ?? 0;
    this.faints = save?.faints ?? 0;
    /** Since the last checkpoint. */
    this.faintsHere = 0;
    this.flags = { ...save?.flags };
    this.checkpoint = save ? { ...save.checkpoint } : { x: -150, y: 0, stage: 0 };
    this.restoreCheckpoint();
  }

  save() {
    return { time: this.time, faints: this.faints, flags: this.flags, checkpoint: this.checkpoint };
  }

  restoreCheckpoint() {
    const { checkpoint, level } = this;
    this.heroine.reset(checkpoint.x, checkpoint.y);
    this.lightOn = true;
    this.lightHeld = false;
    this.useHeld = false;
    this.useTime = 0;
    this.useBuffer = 0;
    this.wasUsing = false;
    /** She is turning something with both hands, so the phone is in her pocket. */
    this.handsBusy = false;
    this.scareTimer = 0;
    /**
     * How close a creature has to be for her to hold her breath in a hiding spot. He can walk by and stop to
     * look around once, and one breath is still enough.
     */
    this.breathRange = 700;
    this.darkness = 1;
    this.isHeld = false;
    /** Distance to the nearest creature. */
    this.threatDistance = Infinity;
    /** Key of the note being read, if any. */
    this.openNote = null;
    /** Seconds she has stood still, waiting for something. */
    this.waitTime = 0;
    this.prompt = null;
    /** Seconds since she reached the way out. */
    this.endingTime = 0;
    /** Seconds since it closed behind her. The last image of the level. */
    this.sceneTime = 0;
    /** The gate she runs through stands open. A door opens when she is near. */
    this.exitOpen = this.level.exit?.isArch || this.level.exit?.isHeld ? 1 : 0;
    /** How much of her the light behind a door has swallowed. */
    this.vanish = 0;
    this.hasStopped = false;

    for (const lamp of level.lamps) {
      lamp.lit = lamp.startsLit && lamp.x >= checkpoint.x - 3000;
      lamp.justLit = false;
      lamp.power = lamp.lit ? 1 : 0;
    }

    /** Brightness of each chalk mark, 0 to 1. */
    this.markGlow = level.marks.map(() => 0);

    /** Visibility of each watcher. `gone` ones are fading out. */
    this.watchers = level.watchers.map(({ x }) => ({ gone: x < checkpoint.x, opacity: 1 }));

    /** For each crow, the seconds since it flew away (null while it rests) and which way it went. */
    this.crows = level.crows.map(() => ({ flying: null, dir: 1 }));

    this.snuffers = [];
    this.mourners = [];
    /** Whether the phone light fails when a creature is near. */
    this.phoneFalters = true;
    this.setUp();
    this.keepAway();
  }

  /**
   * When she comes back, every creature waits for the first key, once the screen is clear. Without it a chase can
   * catch her before there is anything to see.
   */
  holdCreatures() {
    this.isHeld = true;
  }

  stepHold({ dir, jump, up, down, use }) {
    if (this.darkness <= 0 && (dir || jump || up || down || use)) this.isHeld = false;
  }

  respawn() {
    this.faints++;
    this.faintsHere++;
    this.restoreCheckpoint();
    this.holdCreatures();
    this.emit('respawn');
  }

  setCheckpoint(stage, x, y = 0) {
    this.checkpoint = { stage, x, y };
    this.faintsHere = 0;
    this.emit('checkpoint');
  }

  /**
   * Whether she has been waiting and the way is clear: nobody close behind her, nobody near ahead. The clocks and
   * the wind listen to it. Otherwise their rhythm and the round of a creature can miss each other for a minute.
   */
  get isReadyToGo() {
    const { x } = this.heroine;
    return (
      this.waitTime > 2.5 &&
      this.walkers.every(
        (walker) =>
          !walker.isAggressive && (walker.x < x - 300 || walker.x > x + (walker.dir > 0 ? 3300 : 5000)),
      )
    );
  }

  /** Whoever starts near her starts at the far end of the round instead, on the way back. */
  keepAway() {
    const { x } = this.checkpoint;
    for (const walker of this.walkers) {
      const { from, to } = walker;
      if (abs(walker.x - x) > RETURN_CALM) continue;
      walker.x = abs(from - x) > abs(to - x) ? from : to;
      walker.dir = walker.x === from ? 1 : -1;
    }
  }

  /** Hiding places and other quiet corners save too, so a death never costs a long way back. */
  stepRests() {
    const { checkpoint, heroine, walkers } = this;
    if (heroine.isFainted || !heroine.grounded || heroine.y !== 0) return;
    const rest = this.level.rests.find((x) => abs(heroine.x - x) < 120);
    if (rest === undefined || rest - checkpoint.x < REST_STEP) return;
    if (walkers.some((walker) => walker.isAggressive || abs(walker.x - rest) < REST_CALM)) return;
    this.setCheckpoint(checkpoint.stage, rest);
  }

  /** Whether a creature knows that she is behind the thing she hides behind. */
  get isGivenAway() {
    return [...this.snuffers, ...this.walkers].some((c) => c.sawHerHide || c.knowsHiding);
  }

  get isEnding() {
    return this.endingTime > 0;
  }

  /** x of the gates that still block the way, at their left pillar. */
  closedGates() {
    return this.gates.filter((gate) => gate.open < 0.6).map((gate) => gate.x - 610);
  }

  /** Sends a phone message once. `key` is an entry of `messages` in the strings file. */
  message(key) {
    if (this.flags[`sent_${key}`]) return;
    this.flags[`sent_${key}`] = true;
    this.emit('message', key);
  }

  isCandlelit() {
    return false;
  }

  /** Whether she leaves by herself when the level ends. 0 when she stays where she is. */
  get endingWalk() {
    return 1;
  }

  /** How dark the open air is, from 0 to 1. */
  get nightDepth() {
    return 0.6;
  }

  /** Close-up shown when she is caught. */
  get face() {
    return 'snuffer-face';
  }

  /** Tells the creatures that can hear. */
  makeNoise() {}

  /** What she is standing on: it changes the sound of her steps. */
  surfaceAt() {
    return 'stone';
  }

  /** One foot touches the ground. @param {'walk'|'run'} gait */
  footstep(gait) {
    if (gait === 'run') this.makeNoise(this.heroine.x, 1500);
  }

  landed() {
    this.makeNoise(this.heroine.x, 700);
  }

  // ------------------------------------------------------------------ ending

  /** She has made it. From here on she moves on her own. */
  finish() {
    if (this.isEnding) return;
    this.endingTime = 0.001;
    this.emit('ending');
  }

  /** How far the dark has come down over the last image, from 0 to 1. */
  get curtain() {
    return smoothstep(2.1, 2.9, this.sceneTime);
  }

  get isOver() {
    return this.sceneTime > 3;
  }

  /** A door lets her see from far that there is a way out. */
  stepExit(dt) {
    const { exit } = this.level;
    if (!exit || exit.isArch || exit.isHeld || this.vanish >= 1) return;
    if (this.heroine.x < exit.x - 2400) return;
    if (this.exitOpen === 0) this.emit('gate', { x: exit.x });
    this.exitOpen = min(1, this.exitOpen + dt / 0.5);
  }

  closeExit(dt) {
    if (this.exitOpen <= 0) return;
    this.exitOpen = max(0, this.exitOpen - dt / 0.3);
    if (this.exitOpen === 0) this.emit('slam', { x: this.level.exit.x });
  }

  /** What she does at the end: through the gate and a look back at it, or into the light of the door. */
  stepEnding(dt) {
    const { heroine, level } = this;
    const { exit } = level;
    this.endingTime += dt;
    if (!this.endingWalk) {
      this.sceneTime += dt;
      return { dir: 0 };
    }
    if (exit.isArch) {
      if (heroine.x > exit.x + 330) this.closeExit(dt);
      if (heroine.x > exit.x + 820) this.hasStopped = true;
      if (!this.hasStopped) return { dir: 1, run: true };
      if (this.exitOpen === 0) this.sceneTime += dt;
      return { dir: heroine.facing > 0 && abs(heroine.vx) < 200 ? -1 : 0 };
    }
    if (heroine.x > exit.x - 220) this.vanish = min(1, this.vanish + dt / 0.35);
    if (this.vanish < 1) return { dir: heroine.x < exit.x - 60 ? 1 : 0, run: heroine.x < exit.x - 200 };
    if (!exit.isHeld) this.closeExit(dt);
    if (exit.isHeld || this.exitOpen === 0) this.sceneTime += dt;
    return { dir: 0 };
  }

  // ------------------------------------------------------------------ interaction

  /** What she can do from where she stands. `hold` is how long the key must be held. */
  findInteraction() {
    const { heroine } = this;
    const found = [];
    this.addInteractions((x, y, radius, label, hold, run, extra) => {
      const distance = abs(heroine.x - x);
      if (distance < radius && abs(heroine.y - y) < 60)
        found.push({ x, y, label, hold, run, distance, ...extra });
    });
    return found.sort((a, b) => a.distance - b.distance)[0] ?? null;
  }

  read(note) {
    this.openNote = note;
    this.emit('paper');
  }

  deny(hint) {
    this.emit('denied');
    this.emit('hint', hint);
  }

  /** Whether the phone light falls on a point. `height` is measured from the street. */
  isInBeam(x, height) {
    const { heroine, lightOn } = this;
    if (!lightOn || this.handsBusy || heroine.action || heroine.mode === 'crouch') return false;
    const ahead = (x - heroine.x) * heroine.drawFacing;
    const above = Math.abs(height + heroine.y - 430);
    return ahead > 40 && ahead < MARK_REACH && above < 200 + ahead * 0.35;
  }

  get marksFound() {
    return Object.keys(this.flags.marks ?? {}).length;
  }

  stepMarks(dt) {
    this.level.marks.forEach((mark, i) => {
      const lit = this.isInBeam(mark.x, mark.height);
      const glow = this.markGlow[i] + (lit ? dt / 0.35 : -dt / MARK_GLOW_TIME);
      this.markGlow[i] = min(1, max(0, glow));
      if (glow < 1 || this.flags.marks?.[i]) return;
      this.flags.marks = { ...this.flags.marks, [i]: true };
      this.emit('mark', { x: mark.x });
      this.message('marks');
    });
  }

  stepWatchers(dt) {
    const { heroine } = this;
    this.level.watchers.forEach(({ x, height }, i) => {
      const watcher = this.watchers[i];
      if (watcher.gone) {
        watcher.opacity = max(0, watcher.opacity - dt * 5);
        return;
      }
      const isClose = abs(heroine.x - x) < 520 && abs(heroine.y + height) < 700;
      if (!isClose && !this.isInBeam(x, height + 500)) return;
      watcher.gone = true;
      this.emit('watcher', { x });
    });
  }

  stepCrows(dt) {
    const { heroine } = this;
    const fear = heroine.mode === 'run' ? CROW_FEAR.run : CROW_FEAR.other;
    this.level.crows.forEach(({ x, height }, i) => {
      const crow = this.crows[i];
      if (crow.flying !== null) {
        crow.flying += dt;
        return;
      }
      if (abs(heroine.x - x) > fear - ((i * 23) % 160) || abs(heroine.y + height) > 1300) return;
      crow.flying = 0;
      crow.dir = x >= heroine.x ? 1 : -1;
      this.emit('crow', { x });
    });
  }

  stepInteraction(dt, use) {
    const { heroine } = this;
    const available = !heroine.action && heroine.grounded && !this.isEnding;
    this.prompt = available ? this.findInteraction() : null;

    // Holding the key from a previous action does not start a new one.
    this.handsBusy = Boolean(available && use && this.prompt?.work);
    if (this.handsBusy) {
      this.prompt.work(dt);
      return;
    }
    // A key pressed a moment too early, still landing or braking, counts.
    this.useBuffer = use && !this.wasUsing ? USE_BUFFER : this.useBuffer - dt;
    this.wasUsing = use;
    const isEarly = this.useBuffer > 0;
    // Long jobs have nothing to run: they only advance while the key is down.
    const pressed = this.prompt?.run && (use || isEarly) && !(this.useHeld && this.useTime === 0 && !isEarly);
    if (!pressed) {
      this.useTime = 0;
      this.useHeld = use;
      return;
    }
    this.useTime += dt;
    this.useHeld = this.useTime >= this.prompt.hold + 1e-3;
    if (this.useHeld) {
      this.useTime = 0;
      this.useBuffer = 0;
      this.prompt.run();
    }
  }

  // ------------------------------------------------------------------ main step

  /**
   * @param {number} dt seconds, at most about 1/100
   * @param {import('./heroine.js').Input & {use?:boolean, light?:boolean}} input
   */
  step(dt, input) {
    const use = Boolean(input.use);
    if (this.openNote) {
      if (use && !this.useHeld) this.openNote = null;
      this.useHeld = use;
      return;
    }

    const { heroine } = this;
    if (!this.isEnding) {
      this.time += dt;
      if (!heroine.isFainted) this.darkness = max(0, this.darkness - dt * 2.4);
    }
    if (input.light && !this.lightHeld) {
      this.lightOn = !this.lightOn;
      this.emit('light', this.lightOn);
    }
    this.lightHeld = Boolean(input.light);

    // Nothing she does under the dark of a faint can be seen, so she waits until it clears.
    let heroineInput = this.isHeld && this.darkness > 0 ? { dir: 0 } : input;
    if (this.isEnding) {
      heroineInput = this.stepEnding(dt);
    } else this.stepExit(dt);
    if (!heroine.action) this.scareTimer = max(0, this.scareTimer - dt);
    heroine.step(dt, heroineInput);
    this.waitTime = heroine.action || heroine.wish || this.handsBusy ? 0 : this.waitTime + dt;
    this.stepInteraction(dt, use);

    this.stepMarks(dt);
    this.stepWatchers(dt);
    this.stepCrows(dt);
    this.runScript(dt);
    this.stepRests();
    this.stepHold(input);
    if (!this.isHeld) this.stepCreatures(dt);
  }
}
