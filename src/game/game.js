import { Heroine } from './heroine.js';

const { abs, max, min } = Math;

/** How far the phone light reaches a mark, and how long the chalk keeps glowing afterwards. */
const MARK_REACH = 1700;
const MARK_GLOW_TIME = 2.6;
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
    /** She is turning something with both hands, so the phone is in her pocket. */
    this.handsBusy = false;
    this.scareTimer = 0;
    /**
     * How close a creature has to be for her to hold her breath in a hiding spot. He can walk by and stop to
     * look around once, and one breath is still enough.
     */
    this.breathRange = 700;
    this.darkness = 1;
    this.holdTime = 0;
    /** Distance to the nearest creature. */
    this.threatDistance = Infinity;
    /** Key of the note being read, if any. */
    this.openNote = null;
    this.prompt = null;
    this.endingTime = 0;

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
  }

  /**
   * When she comes back, every creature waits for the player: until the first key, once the screen is clear, or
   * for five seconds. Without it a chase can catch her before there is anything to see.
   */
  holdCreatures() {
    this.holdTime = 5;
  }

  stepHold(dt, { dir, jump, up, down, use }) {
    if (this.holdTime <= 0) return;
    this.holdTime -= dt;
    if (this.darkness <= 0 && (dir || jump || up || down || use)) this.holdTime = 0;
  }

  respawn() {
    this.faints++;
    this.restoreCheckpoint();
    this.holdCreatures();
    this.emit('respawn');
  }

  setCheckpoint(stage, x, y = 0) {
    this.checkpoint = { stage, x, y };
    this.emit('checkpoint');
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

  /** Which way she walks by herself when the level ends. */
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
    const pressed = this.prompt && use && !(this.useHeld && this.useTime === 0);
    if (!pressed) {
      this.useTime = 0;
      this.useHeld = use;
      return;
    }
    this.useTime += dt;
    this.useHeld = this.useTime >= this.prompt.hold + 1e-3;
    if (this.useHeld) {
      this.useTime = 0;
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
      if (!heroine.isFainted) this.darkness = max(0, this.darkness - dt * 1.2);
    }
    if (input.light && !this.lightHeld) {
      this.lightOn = !this.lightOn;
      this.emit('light', this.lightOn);
    }
    this.lightHeld = Boolean(input.light);

    let heroineInput = input;
    if (this.isEnding) {
      this.endingTime += dt;
      heroineInput = { dir: this.endingTime < 1.6 ? this.endingWalk : 0 };
    }
    if (!heroine.action) this.scareTimer = max(0, this.scareTimer - dt);
    heroine.step(dt, heroineInput);
    this.stepInteraction(dt, use);

    this.stepMarks(dt);
    this.stepWatchers(dt);
    this.stepCrows(dt);
    this.runScript(dt);
    this.stepHold(dt, input);
    if (this.holdTime <= 0) this.stepCreatures(dt);
  }
}
