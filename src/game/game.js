import { Heroine } from './heroine.js';
import {
  CHASE,
  GATE_1,
  GATE_2,
  GATE_3,
  LEVEL_END,
  LINE_3,
  PANEL_X,
  ROOF,
  SUNKEN_STREET,
  YARD,
  level,
  line3Lamps,
} from './level1.js';
import { Snuffer, isOutOfReach } from './snuffer.js';

const { abs, max, min } = Math;

/** Story order of the checkpoints. */
export const Stage = {
  START: 0,
  ROOFTOPS: 1,
  HAS_FUSE: 2,
  MARKET: 3,
  HAS_KEY: 4,
  YARD: 5,
  YARD_HALFWAY: 6,
  LINE_3: 7,
  SUNKEN_STREET: 8,
  SUNKEN_STREET_HALFWAY: 9,
  CHASE: 10,
};

const FUSE_X = 12560;
const FUSE_BOX_X = 13900;
const KEY_X = 21750;
const GATE_2_LOCK_X = 24800;

/** Pick-ups and notes drawn in the world while `isVisible(flags)` holds. */
export const items = [
  { kind: 'fuse', x: FUSE_X, height: ROOF, isVisible: (flags) => !flags.hasFuse },
  { kind: 'key', x: KEY_X, height: ROOF, isVisible: (flags) => !flags.hasKey },
  { kind: 'note', x: 18600, height: 420, isVisible: (flags) => !flags.readChild },
  { kind: 'note', x: YARD + 6150, height: 420, isVisible: (flags) => !flags.readLetter },
];

/** How far the phone light reaches a mark, and how long the chalk keeps glowing afterwards. */
const MARK_REACH = 1700;
const MARK_GLOW_TIME = 2.6;

/**
 * Level state and story script. It knows nothing about drawing, sound or the DOM:
 * it receives input through `step` and reports what happened through `events`.
 */
export class Game {
  constructor() {
    this.heroine = new Heroine(this);
    /** @type {{name:string, data?:any}[]} Drained by the caller after each step. */
    this.events = [];
    this.start();
  }

  emit(name, data) {
    this.events.push({ name, data });
  }

  start(save) {
    this.time = save?.time ?? 0;
    this.faints = save?.faints ?? 0;
    this.flags = { ...save?.flags };
    this.checkpoint = save ? { ...save.checkpoint } : { x: -150, y: 0, stage: Stage.START };
    this.restoreCheckpoint();
  }

  save() {
    return { time: this.time, faints: this.faints, flags: this.flags, checkpoint: this.checkpoint };
  }

  restoreCheckpoint() {
    const { checkpoint, flags } = this;
    this.heroine.reset(checkpoint.x, checkpoint.y);
    this.lightOn = true;
    this.lightHeld = false;
    this.useHeld = false;
    this.useTime = 0;
    this.scareTimer = 0;
    this.darkness = 1;
    /** Distance to the nearest Snuffer. */
    this.threatDistance = Infinity;
    /** Key of the note being read, if any. */
    this.openNote = null;
    this.prompt = null;
    this.endingTime = 0;
    this.gate1 = flags.gate1Open ? 1 : 0;
    this.gate2 = flags.gate2Open ? 1 : 0;
    this.gate3 = flags.gate3Open ? 1 : 0;

    for (const lamp of level.lamps) {
      lamp.lit = lamp.startsLit && lamp.x >= checkpoint.x - 3000;
      if (flags.snufferArrived && lamp.x > 9000 && lamp.x < 13000) lamp.lit = false;
      lamp.justLit = false;
    }

    /** Brightness of each chalk mark, 0 to 1. */
    this.markGlow = level.marks.map(() => 0);

    /** Visibility of each watcher. `gone` ones are fading out. */
    this.watchers = level.watchers.map(({ x }) => ({ gone: x < checkpoint.x, opacity: 1 }));

    this.snuffers = [];
    if (flags.snufferArrived)
      this.snuffers.push(new Snuffer({ id: 1, x: 9800, from: 8900, to: 14000, dir: 1 }));
    if (flags.gate1Open && checkpoint.stage < Stage.YARD) this.addMarketSnuffer();
    if (checkpoint.stage === Stage.YARD || checkpoint.stage === Stage.YARD_HALFWAY) this.addYardSnuffers();
    if (checkpoint.stage === Stage.LINE_3) this.addLine3Snuffer();
  }

  respawn() {
    this.faints++;
    this.restoreCheckpoint();
    this.emit('respawn');
  }

  setCheckpoint(stage, x, y = 0) {
    this.checkpoint = { stage, x, y };
    this.emit('checkpoint');
  }

  addMarketSnuffer() {
    if (this.snuffers.some((s) => s.id === 2)) return;
    this.snuffers.push(new Snuffer({ id: 2, x: 20800, from: 16100, to: 24700 }));
  }

  addYardSnuffers() {
    this.snuffers.push(
      new Snuffer({ id: 4, x: YARD + 4900, from: YARD + 2050, to: YARD + 5900 }),
      new Snuffer({ id: 5, x: YARD + 11300, from: YARD + 8150, to: YARD + 11950 }),
    );
  }

  addLine3Snuffer() {
    this.snuffers.push(new Snuffer({ id: 6, x: LINE_3 + 6600, from: LINE_3 + 900, to: LINE_3 + 7600 }));
  }

  get isEnding() {
    return this.endingTime > 0;
  }

  get chaser() {
    return this.snuffers.find((s) => s.isChase);
  }

  /** x of the gates that still block the street, at their left pillar. */
  closedGates() {
    const gates = [];
    if (this.gate1 < 0.6) gates.push(GATE_1 - 610);
    if (this.gate2 < 0.6) gates.push(GATE_2 - 610);
    if (this.gate3 < 0.6) gates.push(GATE_3 - 610);
    return gates;
  }

  makeNoise(x, range, options) {
    if (isOutOfReach(this.heroine)) return;
    for (const snuffer of this.snuffers) snuffer.hear(x, range, options, this);
  }

  /** Sends a phone message once. `key` is an entry of `messages` in the strings file. */
  message(key) {
    if (this.flags[`sent_${key}`]) return;
    this.flags[`sent_${key}`] = true;
    this.emit('message', key);
  }

  // ------------------------------------------------------------------ interaction

  /** What she can do from where she stands. `hold` is how long the key must be held. */
  findInteraction() {
    const { flags, heroine } = this;
    const found = [];
    const add = (x, y, radius, label, hold, run) => {
      const distance = abs(heroine.x - x);
      if (distance < radius && abs(heroine.y - y) < 60) found.push({ x, y, label, hold, run, distance });
    };

    add(1150, 0, 190, 'read', 0, () => this.read('warning'));
    add(15250, 0, 190, 'read', 0, () => this.read('diary'));
    add(18600, 0, 130, 'read', 0, () => this.read('child'));
    add(YARD + 6150, 0, 130, 'read', 0, () => this.read('letter'));
    add(LINE_3 + 250, 0, 190, 'read', 0, () => this.read('line3'));
    if (!flags.gate3Open) add(PANEL_X, 0, 210, 'noPower', 0, () => this.deny('line3'));
    if (!flags.hasFuse) add(FUSE_X, -ROOF, 220, 'takeFuse', 0, () => this.takeFuse());
    if (!flags.gate1Open) {
      if (flags.hasFuse) add(FUSE_BOX_X, 0, 210, 'placeFuse', 1.3, () => this.openGate1());
      else add(FUSE_BOX_X, 0, 210, 'missingFuse', 0, () => this.deny('fuse'));
    }
    if (!flags.hasKey) add(KEY_X, -ROOF, 220, 'takeKey', 0, () => this.takeKey());
    if (!flags.gate2Open) {
      if (flags.hasKey) add(GATE_2_LOCK_X, 0, 230, 'openGate', 0.9, () => this.openGate2());
      else add(GATE_2_LOCK_X, 0, 230, 'locked', 0, () => this.deny('key'));
    }
    for (const lamp of level.lamps) {
      if (lamp.hasLever && !lamp.lit) add(lamp.x, 0, 190, 'lightLamp', 0.35, () => this.lightLamp(lamp));
    }
    return found.sort((a, b) => a.distance - b.distance)[0] ?? null;
  }

  read(note) {
    this.openNote = note;
    if (note === 'child') this.flags.readChild = true;
    if (note === 'letter') this.flags.readLetter = true;
    this.emit('paper');
  }

  deny(hint) {
    this.emit('denied');
    this.emit('hint', hint);
  }

  takeFuse() {
    this.flags.hasFuse = true;
    this.emit('pickup');
    this.setCheckpoint(Stage.HAS_FUSE, 12400, -ROOF);
  }

  openGate1() {
    this.flags.gate1Open = true;
    this.emit('gate');
    this.makeNoise(FUSE_BOX_X, 9000, { loud: true });
    this.addMarketSnuffer();
  }

  takeKey() {
    this.flags.hasKey = true;
    this.emit('pickup');
    this.setCheckpoint(Stage.HAS_KEY, 21900, -ROOF);
  }

  openGate2() {
    this.flags.gate2Open = true;
    this.emit('gate');
    this.makeNoise(GATE_2_LOCK_X, 3000, { loud: true });
  }

  lightLamp(lamp) {
    lamp.lit = true;
    lamp.justLit = true;
    this.emit('lampOn', { x: lamp.x });
    if (!this.flags.gate3Open && this.line3Lamps.every((l) => l.lit)) this.openGate3();
  }

  /** The lamps that power the third gate. */
  get line3Lamps() {
    return line3Lamps;
  }

  openGate3() {
    this.flags.gate3Open = true;
    this.emit('gate');
  }

  /** Whether the phone light falls on a point. `height` is measured from the street. */
  isInBeam(x, height) {
    const { heroine, lightOn } = this;
    if (!lightOn || heroine.action || heroine.mode === 'crouch') return false;
    const ahead = (x - heroine.x) * heroine.drawFacing;
    const above = Math.abs(height + heroine.y - 430);
    return ahead > 40 && ahead < MARK_REACH && above < 200 + ahead * 0.35;
  }

  get marksFound() {
    return Object.keys(this.flags.marks ?? {}).length;
  }

  stepMarks(dt) {
    level.marks.forEach((mark, i) => {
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
    level.watchers.forEach(({ x, height }, i) => {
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

  stepInteraction(dt, use) {
    const { heroine } = this;
    const available = !heroine.action && heroine.grounded && !this.isEnding;
    this.prompt = available ? this.findInteraction() : null;

    // Holding the key from a previous action does not start a new one.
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

    const { flags, heroine } = this;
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
      heroineInput = { dir: this.endingTime < 1.6 ? 1 : 0 };
    }
    if (!heroine.action) this.scareTimer = max(0, this.scareTimer - dt);
    heroine.step(dt, heroineInput);
    this.stepInteraction(dt, use);

    if (flags.gate1Open) this.gate1 = min(1, this.gate1 + dt / 2.2);
    if (flags.gate2Open) this.gate2 = min(1, this.gate2 + dt / 1.8);

    if (flags.gate3Open) this.gate3 = min(1, this.gate3 + dt / 1.8);

    this.stepMarks(dt);
    this.stepWatchers(dt);
    this.runScript();
    this.stepSnuffers(dt);
  }

  runScript() {
    const { checkpoint, flags, heroine } = this;
    const { x, y, grounded } = heroine;

    if (this.time > 2.2) this.message('bus');
    if (x > 6200) this.message('lights');
    if (checkpoint.stage < Stage.ROOFTOPS && x > 7000) this.setCheckpoint(Stage.ROOFTOPS, 7000);

    if (!flags.snufferArrived && y < -1500 && x > 9700 && x < 12900) {
      flags.snufferArrived = true;
      this.snuffers.push(new Snuffer({ id: 1, x: 13300, from: 8900, to: 14000 }));
      this.message('below');
    }
    if (flags.gate1Open && x > 15000 && checkpoint.stage < Stage.MARKET) {
      this.setCheckpoint(Stage.MARKET, 15050);
      this.message('bait');
    }
    if (checkpoint.stage === Stage.MARKET && x > 15900) this.message('dark');
    if (flags.gate2Open && x > GATE_2 + 300 && checkpoint.stage < Stage.YARD) {
      this.setCheckpoint(Stage.YARD, GATE_2 + 350);
      this.addYardSnuffers();
    }
    if (checkpoint.stage === Stage.YARD && x > YARD + 1300) this.message('cover');
    if (checkpoint.stage === Stage.YARD && grounded && x > YARD + 6600) {
      this.setCheckpoint(Stage.YARD_HALFWAY, YARD + 6750);
      this.message('two');
    }
    if (checkpoint.stage === Stage.YARD_HALFWAY && grounded && x > LINE_3) {
      this.setCheckpoint(Stage.LINE_3, LINE_3 + 50);
      this.addLine3Snuffer();
      this.message('line3');
    }
    if (flags.gate3Open && x > GATE_3 + 300 && checkpoint.stage < Stage.SUNKEN_STREET) {
      this.setCheckpoint(Stage.SUNKEN_STREET, GATE_3 + 350);
    }
    if (checkpoint.stage === Stage.SUNKEN_STREET && grounded && y < -1900 && x > SUNKEN_STREET + 6100) {
      this.setCheckpoint(Stage.SUNKEN_STREET_HALFWAY, SUNKEN_STREET + 6200, -ROOF);
    }
    const afterRooftops = x > SUNKEN_STREET + 9700 && y > -10 && grounded;
    if (checkpoint.stage >= Stage.SUNKEN_STREET && checkpoint.stage < Stage.CHASE && afterRooftops) {
      this.setCheckpoint(Stage.CHASE, SUNKEN_STREET + 9800);
    }
    if (this.checkpoint.stage === Stage.CHASE && x > CHASE + 200 && !this.chaser && grounded)
      this.startChase();

    if (x > LEVEL_END + 120 && !this.isEnding) {
      this.endingTime = 0.001;
      this.emit('ending');
    }
    if (this.endingTime > 3.2) this.message('ending');
  }

  startChase() {
    const { heroine } = this;
    this.snuffers.push(
      new Snuffer({ id: 3, x: heroine.x - 1450, from: 0, to: Infinity, dir: 1, isChase: true }),
    );
    this.scareTimer = 0.9;
    this.lightOn = true;
    heroine.vx = 0;
    heroine.facing = -1;
    heroine.drawFacing = -1;
    this.emit('stare');
    this.flags.sent_run = false;
    this.message('run');
  }

  stepSnuffers(dt) {
    const { heroine } = this;
    this.threatDistance = Infinity;
    // The ones she left far behind cannot come after her.
    this.snuffers = this.snuffers.filter((s) => s.isChase || heroine.x < s.to + 3500);
    for (const snuffer of this.snuffers) {
      snuffer.step(dt, this);
      const onRoof = isOutOfReach(heroine) ? 900 : 0;
      this.threatDistance = min(this.threatDistance, abs(snuffer.x - heroine.x) + onRoof);
    }
    const { chaser } = this;
    if (!chaser) return;
    for (const lamp of level.lamps) {
      if (lamp.lit && lamp.x < chaser.x + 200 && lamp.x > CHASE - 2000) {
        lamp.lit = false;
        this.emit('lampOut', { x: lamp.x });
      }
    }
    // He never crosses the cemetery gate.
    if (this.isEnding && chaser.x > LEVEL_END - 700) {
      chaser.x = LEVEL_END - 700;
      chaser.vx = 0;
    }
  }

  /** Key of the current objective in the strings file, or null during the ending. */
  get objective() {
    const { flags, checkpoint } = this;
    if (this.isEnding) return null;
    if (checkpoint.stage >= Stage.CHASE) return this.chaser ? 'run' : 'follow';
    if (checkpoint.stage >= Stage.SUNKEN_STREET) return 'rooftops';
    if (flags.gate3Open) return 'onward';
    if (checkpoint.stage >= Stage.LINE_3) return 'line3';
    if (checkpoint.stage >= Stage.YARD) return 'crossYard';
    if (flags.gate2Open) return 'onward';
    if (flags.hasKey) return 'openGate';
    if (flags.gate1Open) return 'findKey';
    if (flags.hasFuse) return 'placeFuse';
    return checkpoint.stage >= Stage.ROOFTOPS ? 'findFuse' : 'follow';
  }
}
