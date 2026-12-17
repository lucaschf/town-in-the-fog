import { Game } from '../game.js';
import { approach, smoothstep } from '../math.js';
import { Attendant } from './attendant.js';
import {
  BADGE_X,
  BREAKER_X,
  CARDS_X,
  CHASE,
  CONTROL,
  CORRIDOR,
  CORRIDOR_BASIN,
  DESK_X,
  DOOR_1,
  DOOR_2,
  DOOR_3,
  DOOR_4,
  FIRST_PATROL,
  LEVEL_END,
  LOG_X,
  MEMO_X,
  PUMPS,
  PUMP_BASIN,
  PUMP_PATROL,
  RACK,
  RULES_X,
  SILL,
  TANK,
  TANK_BASIN,
  TANK_FULL,
  TANK_LEFT,
  TANK_PATROL,
  TANK_RIGHT,
  TANK_VALVE_X,
  WAITER_X,
  WARD,
  WARD_BASIN,
  WARD_PATROL,
  level,
} from './map.js';
import { moveRafts } from './rafts.js';

const { abs, max, min, sign } = Math;

/** Story order of the checkpoints. */
export const Stage = {
  START: 0,
  CORRIDOR: 1,
  WARD: 2,
  HAS_BADGE: 3,
  PUMPS: 4,
  TANK: 5,
  ACROSS: 6,
  CONTROL: 7,
  CHASE: 8,
};

/** How far a wave travels before it dies, by what she does in the water. */
const WAVE = { walk: 560, run: 2700, land: 1700, flask: 4200, valve: 2500 };
/** Units per second. The wave gets to him a moment after the step. */
const WAVE_SPEED = 3400;
const VALVE_TIME = 2.6;
const FLASK_REACH = 2500;
const FLASK_TIME = 0.75;
const FLASKS = 3;

/** A loose cable goes live once in each period, and sparks before it does. */
export const CABLE_PERIOD = 7;
export const CABLE_LIVE = 1.2;
export const CABLE_WARNING = 1.2;
/** The cabinets hum before the current goes out, so nobody is caught by her own hand. */
export const SWITCH_DELAY = 0.7;
const SWITCH_LIVE = 0.9;
export const SWITCH_REST = 9;

/** Level 5. The night attendant feels every step she takes in the water. */
export class Laboratory extends Game {
  constructor() {
    super(level);
  }

  setUp() {
    const { flags } = this;
    const { stage } = this.checkpoint;
    this.phoneFalters = false;
    this.breathRange = 650;
    /** Waves on the water, for him and for the screen. */
    this.waves = [];
    this.clock = 0;
    this.valveTurn = level.valves.map((_, i) => (flags[`valve${i}`] ? 1 : 0));
    this.flasks = level.flasks.map(() => FLASKS);
    /** @type {{x:number, from:number, to:number, height:number, age:number}[]} in the air */
    this.thrown = [];
    /** Seconds since each cabinet was used. */
    this.switchTime = level.switches.map(() => Infinity);
    this.rafts = level.rafts.map((raft) => ({ ...raft, sink: 0 }));
    this.floodX = null;
    this.blackout = flags.powerCut ? 1 : 0;

    level.basins.forEach((basin, i) => {
      basin.depth = this.wantedDepth(i);
    });
    this.doors = {};
    for (const door of ['door1', 'door2', 'door3', 'door4']) this.doors[door] = flags[door] ? 1 : 0;
    moveRafts(this, 0);

    /** @type {Attendant[]} */
    this.attendants = [];
    const add = (basin, [from, to], x, dir = 1) =>
      this.attendants.push(new Attendant({ basin: level.basins[basin], from, to, x, dir }));
    if (stage === Stage.CORRIDOR && !flags.valve0) add(CORRIDOR_BASIN, FIRST_PATROL, CORRIDOR + 5000, -1);
    if (stage === Stage.WARD || stage === Stage.HAS_BADGE) add(WARD_BASIN, WARD_PATROL, WARD + 7000, -1);
    if (stage === Stage.PUMPS && !flags.door3) add(PUMP_BASIN, PUMP_PATROL, PUMPS + 6200, -1);
    if (stage === Stage.TANK) add(TANK_BASIN, TANK_PATROL, TANK_LEFT + 2600, -1);
    if (stage === Stage.CHASE) this.floodX = CHASE - 1500;
  }

  // ------------------------------------------------------------------ water

  /** Where the water of a basin is going. */
  wantedDepth(i) {
    const { flags } = this;
    const { start, isTank } = level.basins[i];
    if (isTank) return flags[`valve${this.valvesOf(i)[0]}`] ? TANK_FULL : start;
    const valves = this.valvesOf(i);
    return valves.length && valves.every((v) => flags[`valve${v}`]) ? 0 : start;
  }

  valvesOf(basin) {
    return level.valves.flatMap((valve, i) => (valve.basin === basin ? [i] : []));
  }

  stepWater(dt) {
    level.basins.forEach((basin, i) => {
      const speed = basin.isTank ? 190 : 32;
      basin.depth = approach(basin.depth, this.wantedDepth(i), speed * dt);
    });
  }

  /** Whether the water touches her: a desk, a sill or a raft keeps her dry. */
  get isInWater() {
    const { x, y } = this.heroine;
    return -y < level.depthAt(x) - 10;
  }

  surfaceAt(x, y) {
    if (-y < level.depthAt(x) - 10) return 'water';
    return y < -3 ? 'furniture' : 'stone';
  }

  footstep(gait) {
    if (this.isInWater) this.makeWave(this.heroine.x, WAVE[gait]);
  }

  landed() {
    if (!this.isInWater) return;
    this.emit('splash', { x: this.heroine.x });
    this.makeWave(this.heroine.x, WAVE.land);
  }

  /** A gasp inside the locker shakes the water too. */
  makeNoise(x, range, options) {
    this.makeWave(x, range, options);
  }

  makeWave(x, range, options) {
    const depth = level.depthAt(x);
    if (depth < 20) return;
    this.waves.push({ x, range, options, age: 0, reached: new Set() });
  }

  stepWaves(dt) {
    for (const wave of this.waves) {
      wave.age += dt;
      const front = wave.age * WAVE_SPEED;
      for (const attendant of this.attendants) {
        if (wave.reached.has(attendant) || abs(attendant.x - wave.x) > front) continue;
        wave.reached.add(attendant);
        if (!this.heroine.isFainted) attendant.feel(wave.x, wave.range, this, wave.options);
      }
    }
    this.waves = this.waves.filter(({ age, range }) => age * WAVE_SPEED < range + 400);
  }

  // ------------------------------------------------------------------ current

  /** How far a cable is in its period: negative while it rests, 0 to 1 while it sparks, above 1 when live. */
  cablePhase({ phase }) {
    const t = (this.clock + phase) % CABLE_PERIOD;
    const sparks = CABLE_PERIOD - CABLE_LIVE - CABLE_WARNING;
    if (t < sparks) return -1;
    return t < sparks + CABLE_WARNING ? (t - sparks) / CABLE_WARNING : 1.01;
  }

  /** Whether somebody as slow as `speed` can cross the stretch under the next cable before it goes live. */
  canCross(x, dir, speed) {
    return level.cables.every((cable) => {
      const edge = dir > 0 ? cable.from : cable.to;
      const ahead = (edge - x) * dir;
      // Far enough to stop in time when he is in a hurry.
      if (ahead < 0 || ahead > 130) return true;
      const t = (this.clock + cable.phase) % CABLE_PERIOD;
      return t + (cable.to - cable.from + 80) / speed < CABLE_PERIOD - CABLE_LIVE;
    });
  }

  /** The stretches of water with a current in them right now. */
  get liveZones() {
    const zones = [];
    for (const cable of level.cables) if (this.cablePhase(cable) > 1) zones.push(cable);
    level.switches.forEach((box, i) => {
      const t = this.switchTime[i];
      if (t > SWITCH_DELAY && t < SWITCH_DELAY + SWITCH_LIVE) zones.push(box);
    });
    return zones.filter(({ from, to }) => level.depthAt((from + to) / 2) > 20);
  }

  /** Whether a cable or a cabinet can reach a place, live or not. */
  isUnderCurrent(x) {
    return [...level.cables, ...level.switches].some(({ from, to }) => x > from && x < to);
  }

  stepCurrent(dt) {
    const { heroine } = this;
    for (const cable of level.cables) {
      const before = this.cablePhase(cable);
      const after = this.cablePhase({ phase: cable.phase + dt });
      if (before <= 1 && after > 1) this.emit('zap', { x: cable.x });
      else if (before < 0 && after >= 0) this.emit('sparks', { x: cable.x });
    }
    this.clock += dt;
    this.switchTime = this.switchTime.map((time, i) => {
      if (time <= SWITCH_DELAY && time + dt > SWITCH_DELAY) this.emit('zap', { x: level.switches[i].x });
      return time + dt;
    });
    for (const attendant of this.attendants)
      if (!attendant.isStunned && !this.isUnderCurrent(attendant.x)) attendant.isNumb = false;
    for (const zone of this.liveZones) {
      const { from, to } = zone;
      for (const attendant of this.attendants) {
        if (attendant.x < from || attendant.x > to || attendant.isStunned) continue;
        if (attendant.isNumb && level.cables.includes(zone)) continue;
        attendant.shock(this);
        this.message('stunned');
      }
      if (heroine.x > from && heroine.x < to && this.isInWater) heroine.faint('shocked');
    }
  }

  pullSwitch(i) {
    this.switchTime[i] = 0;
    this.emit('switch', { x: level.switches[i].x });
  }

  // ------------------------------------------------------------------ flasks

  throwFlask(i) {
    const { x, height } = level.flasks[i];
    const { facing } = this.heroine;
    this.flasks[i]--;
    this.thrown.push({ from: x, to: x + facing * FLASK_REACH, height, age: 0 });
    this.emit('throw', { x });
  }

  stepFlasks(dt) {
    for (const flask of this.thrown) {
      flask.age += dt;
      if (flask.age < FLASK_TIME) continue;
      this.emit('flask', { x: flask.to });
      if (level.depthAt(flask.to) > 20) this.emit('splash', { x: flask.to });
      this.makeWave(flask.to, WAVE.flask);
    }
    this.thrown = this.thrown.filter(({ age }) => age < FLASK_TIME);
  }

  /** The flasks in the air, as the screen needs them. */
  get flying() {
    return this.thrown.map(({ from, to, height, age }) => {
      const t = age / FLASK_TIME;
      return { x: from + (to - from) * t, height: (height + 420) * (1 - t) + 900 * t * (1 - t), turn: t };
    });
  }

  // ------------------------------------------------------------------ interaction

  get walkers() {
    return this.attendants;
  }

  get gates() {
    const { doors } = this;
    return [
      { x: DOOR_1, open: doors.door1 },
      { x: DOOR_2, open: doors.door2 },
      { x: DOOR_3, open: doors.door3 },
      { x: DOOR_4, open: doors.door4 },
      // He holds the last one open.
      { x: LEVEL_END, open: 0.85 },
    ];
  }

  get items() {
    const { flags } = this;
    const items = [];
    for (const [note, x] of [
      ['shift', RULES_X],
      ['cards', CARDS_X],
      ['memo', MEMO_X],
      ['log', LOG_X],
    ])
      if (!flags[`read_${note}`]) items.push({ kind: 'note', x, height: 470 });
    if (!flags.hasBadge) items.push({ kind: 'badge', x: BADGE_X, height: 320 });
    return items;
  }

  addInteractions(add) {
    const { flags } = this;
    add(RULES_X, 0, 190, 'read', 0, () => this.read('shift'));
    add(CARDS_X, 0, 190, 'read', 0, () => this.read('cards'));
    add(MEMO_X, 0, 190, 'read', 0, () => this.read('memo'));
    add(LOG_X, 0, 190, 'read', 0, () => this.read('log'));
    if (!flags.hasBadge) add(BADGE_X, -320, 260, 'takeBadge', 0, () => this.takeBadge());

    level.valves.forEach((valve, i) => {
      if (!flags[`valve${i}`]) this.addValve(add, valve, i);
    });
    level.flasks.forEach(({ x, height }, i) => {
      if (this.flasks[i] > 0) add(x, -height, 150, 'throwFlask', 0, () => this.throwFlask(i));
    });
    level.switches.forEach(({ x }, i) => {
      if (this.switchTime[i] > SWITCH_REST) add(x, -SILL, 130, 'pullSwitch', 0, () => this.pullSwitch(i));
    });

    if (!flags.door1) add(DOOR_1 - 760, 0, 240, 'locked', 0, () => this.deny('valve'));
    if (!flags.door2) {
      if (flags.hasBadge) add(DOOR_2 - 760, 0, 240, 'useBadge', 0.9, () => this.openDoor('door2'));
      else add(DOOR_2 - 760, 0, 240, 'locked', 0, () => this.deny('badge'));
    }
    if (!flags.door3) add(DOOR_3 - 760, 0, 240, 'locked', 0, () => this.deny('pumps'));
    if (flags.powerCut) return;
    if (!flags.door4) add(DOOR_4 - 760, 0, 240, 'locked', 0, () => this.deny('power'));
    add(DESK_X, 0, 210, 'takeCoat', 2, () => this.takeCoat());
    add(BREAKER_X, 0, 210, 'cutPower', 1.6, () => this.cutPower());
  }

  /** The wheels are rusted: they shake the water the whole time. */
  addValve(add, { x, height = 0, basin }, i) {
    const work = (dt) => {
      this.valveTurn[i] += dt / VALVE_TIME;
      this.valveTimer = (this.valveTimer ?? 0) - dt;
      if (this.valveTimer <= 0) {
        this.valveTimer = 0.5;
        this.emit('ratchet', { x });
        this.makeWave(x, height ? 0 : WAVE.valve);
      }
      if (this.valveTurn[i] < 1) return;
      this.flags[`valve${i}`] = true;
      this.emit('drain', { x });
      if (level.basins[basin].isTank) this.message('rising');
      else if (this.wantedDepth(basin) > 0) this.message(`valves${this.valvesLeft(basin)}`);
      else this.openDoor(basin === CORRIDOR_BASIN ? 'door1' : 'door3');
    };
    add(x, -height, 190, 'turnValve', 0, null, { work, progress: this.valveTurn[i] });
  }

  valvesLeft(basin) {
    return this.valvesOf(basin).filter((v) => !this.flags[`valve${v}`]).length;
  }

  get valves() {
    return level.valves.map(({ x, height = 0 }, i) => ({ x, height, progress: this.valveTurn[i] }));
  }

  openDoor(door) {
    this.flags[door] = true;
    this.emit('gate');
  }

  read(note) {
    super.read(note);
    this.flags[`read_${note}`] = true;
  }

  takeBadge() {
    this.flags.hasBadge = true;
    this.emit('pickup');
    this.message('badge');
  }

  // ------------------------------------------------------------------ the choice

  /** She takes over the shift. The game ends here, and the checkpoint before the choice is kept. */
  takeCoat() {
    this.flags.ending = 'coat';
    this.lightOn = false;
    this.endingTime = 0.001;
    this.emit('ending');
  }

  /** Without power the gates of the dam open, and everybody in town is off duty. */
  cutPower() {
    const { flags } = this;
    flags.powerCut = true;
    flags.door4 = true;
    this.emit('blackout');
    this.emit('gate');
    this.message('power');
  }

  /** Which of the two endings this is. */
  get ending() {
    if (!this.isEnding) return null;
    return this.flags.ending === 'coat' ? 'coat' : 'dawn';
  }

  /** After the coat she can still go back to the choice. */
  get keepsCheckpoint() {
    return this.ending === 'coat';
  }

  get endingWalk() {
    return this.ending === 'coat' ? 0 : 1;
  }

  // ------------------------------------------------------------------ script

  runScript(dt) {
    const { checkpoint, flags, heroine } = this;
    const { grounded, x, y } = heroine;
    const { stage } = checkpoint;
    const onGround = grounded && y === 0;

    this.stepWater(dt);
    this.stepWaves(dt);
    this.stepCurrent(dt);
    this.stepFlasks(dt);
    moveRafts(this, dt);
    for (const door of Object.keys(this.doors))
      if (flags[door]) this.doors[door] = min(1, this.doors[door] + dt / 1.6);
    if (flags.powerCut) this.blackout = min(1, this.blackout + dt / 0.5);

    if (this.time > 2) this.message('shiftStart');
    if (x > 3000) this.message('water');
    if (stage < Stage.CORRIDOR && onGround && x > CORRIDOR - 620) this.enter(Stage.CORRIDOR, CORRIDOR - 570);
    if (stage === Stage.CORRIDOR && x > CORRIDOR - 250) this.message('still');
    if (stage === Stage.CORRIDOR && x > CORRIDOR + 2300) this.message('dry');
    if (stage < Stage.WARD && flags.door1 && onGround && x > DOOR_1 + 300)
      this.enter(Stage.WARD, DOOR_1 + 350);
    if (stage === Stage.WARD && x > WARD + 1300) this.message('cable');
    if (stage === Stage.WARD && flags.hasBadge && y === 0 && x > WARD + 8900)
      this.setCheckpoint(Stage.HAS_BADGE, WARD + 8950);
    if (stage >= Stage.WARD && stage < Stage.PUMPS && flags.door2 && onGround && x > DOOR_2 + 300)
      this.enter(Stage.PUMPS, DOOR_2 + 350);
    if (stage === Stage.PUMPS && x > PUMPS + 600) this.message('pumps');
    if (stage === Stage.PUMPS && flags.door3 && onGround && x > DOOR_3 + 300)
      this.enter(Stage.TANK, DOOR_3 + 350);
    if (stage === Stage.TANK && y === -RACK && x > TANK) this.message('tank');
    // With the tank full she does not climb the racks again after a fall.
    if (stage === Stage.TANK && flags.valve4 && grounded && y === -RACK && checkpoint.y === 0)
      this.setCheckpoint(Stage.TANK, TANK_VALVE_X, -RACK);
    if (stage === Stage.TANK && grounded && y === -RACK && x > TANK_RIGHT + 150)
      this.setCheckpoint(Stage.ACROSS, TANK_RIGHT + 300, -RACK);
    if (stage === Stage.ACROSS && onGround && x > CONTROL + 200) this.enter(Stage.CONTROL, CONTROL + 250);
    if (stage === Stage.CONTROL && x > CONTROL + 1500 && !flags.powerCut) this.message('coat');
    if (stage === Stage.CONTROL && flags.powerCut && x > DOOR_4 + 300) {
      this.enter(Stage.CHASE, DOOR_4 + 350);
      this.emit('flood');
      this.message('flood');
    }
    this.stepTank();
    if (x > LEVEL_END - 900 && !this.isEnding) {
      this.endingTime = 0.001;
      this.emit('ending');
    }
    if (this.ending === 'dawn' && this.endingTime > 1.2) this.message('held');
    if (this.ending === 'coat' && this.endingTime > 1.2) this.message('signed');
  }

  /** Nobody swims in there twice. */
  stepTank() {
    const { heroine } = this;
    const depth = level.depthAt(heroine.x);
    if (depth > 420 && -heroine.y < depth - 260) {
      this.emit('splash', { x: heroine.x });
      heroine.faint('fell');
    }
  }

  /** Moves the story on. The water and the doors stay as they are. */
  enter(stage, x) {
    this.setCheckpoint(stage, x);
    const { blackout, clock, doors, flasks, waves } = this;
    const depths = level.basins.map(({ depth }) => depth);
    this.setUp();
    Object.assign(this, { blackout, clock, doors, flasks, waves });
    level.basins.forEach((basin, i) => (basin.depth = depths[i]));
  }

  stepCreatures(dt) {
    const { heroine } = this;
    this.threatDistance = Infinity;
    this.attendants = this.attendants.filter((attendant) => !attendant.isGone);
    for (const attendant of this.attendants) {
      if (!this.isEnding) attendant.step(dt, this);
      const dry = this.isInWater ? 0 : 500;
      const calm = attendant.isStunned ? 1500 : 0;
      this.threatDistance = min(this.threatDistance, abs(attendant.x - heroine.x) + dry + calm);
    }
    this.stepFlood(dt);
  }

  /** The water of the whole mountain. A little slower than her at a full run, and never left far behind. */
  stepFlood(dt) {
    const { heroine } = this;
    if (this.floodX === null) return;
    const distance = heroine.x - this.floodX;
    if (!this.isEnding) {
      const speed = distance > 2700 ? 2100 : distance > 1400 ? 1770 : 1610;
      if (!heroine.isFainted) this.floodX += sign(distance) * speed * dt;
      if (!heroine.isFainted && distance < 60) heroine.faint('drowned');
    }
    this.threatDistance = min(this.threatDistance, max(0, distance));
  }

  /** The front of the wave, for the screen. */
  get waveX() {
    if (this.floodX === null) return null;
    return this.floodX - 250 + 620 * max(0, this.endingTime - 1.2);
  }

  /** The attendant as a person: at the desk with the coat, and later at the way out. */
  get waiters() {
    const { flags } = this;
    const { stage } = this.checkpoint;
    if (flags.powerCut || stage === Stage.CHASE) return [{ x: LEVEL_END - 560, dir: -1, frame: 'stand' }];
    if (stage < Stage.CONTROL) return [];
    const isNear = this.heroine.x > CONTROL + 1500;
    return [{ x: WAITER_X, dir: -1, frame: isNear ? 'stare' : 'stand' }];
  }

  get face() {
    return 'attendant-face';
  }

  get nightDepth() {
    const red = 0.62;
    return this.blackout ? red + 0.14 * smoothstep(0, 1, this.blackout) : 0.56;
  }

  get objective() {
    const { checkpoint, flags } = this;
    if (this.isEnding) return null;
    if (checkpoint.stage >= Stage.CHASE || flags.powerCut) return 'run';
    if (checkpoint.stage >= Stage.CONTROL) return 'choose';
    if (checkpoint.stage >= Stage.TANK) return 'crossTank';
    if (checkpoint.stage >= Stage.PUMPS) return flags.door3 ? 'onward' : 'openValves';
    if (checkpoint.stage >= Stage.WARD) return flags.hasBadge ? 'useBadge' : 'findBadge';
    if (checkpoint.stage >= Stage.CORRIDOR) return flags.door1 ? 'onward' : 'drainCorridor';
    return 'enterLab';
  }
}
