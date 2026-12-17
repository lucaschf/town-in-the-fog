import { Game } from '../game.js';
import { Housekeeper, isOutOfReach } from './housekeeper.js';
import {
  CHASE,
  CORRIDOR,
  DINING,
  DOOR_1,
  DOOR_2,
  DOOR_3,
  FIRST_PATROL,
  KEY_X,
  LEVEL_END,
  LIBRARY,
  LIBRARY_PATROL,
  MAID_X,
  MUSIC,
  MUSIC_PATROLS,
  RULES_X,
  SECOND_PATROL,
  SHELF,
  level,
} from './map.js';

const { abs, max, min } = Math;

/** Story order of the checkpoints. */
export const Stage = { START: 0, CORRIDOR: 1, DINING: 2, LIBRARY: 3, HAS_KEY: 4, MUSIC: 5, CHASE: 6 };

/** How far each sound reaches, by what is under her feet. */
const NOISE = {
  walk: { wood: 620, rug: 0, glass: 2300, furniture: 260 },
  run: { wood: 2600, rug: 900, glass: 3600, furniture: 1100 },
  land: { wood: 1300, rug: 350, glass: 3000, furniture: 700 },
};

/** All the clocks strike together. While a near one strikes, nobody can hear her. */
export const CLOCK_PERIOD = 12;
export const STRIKE_TIME = 3;
/** The soonest the next strike can come, see `isReadyToGo`. */
const EARLY_STRIKE = 4;
const CLOCK_REACH = 2700;

const RECORD_TIME = 16;
const STORM_PERIOD = 15;
const MUSIC_REACH = 5200;
const DOOR_TIME = { door1: 3, door2: 2.5, door3: 5 };

/** Level 3. The housekeeper is blind and hears everything. */
export class Mansion extends Game {
  constructor() {
    super(level);
  }

  setUp() {
    const { flags } = this;
    const { stage } = this.checkpoint;
    this.phoneFalters = false;
    this.breathRange = 650;
    /** Sounds she made, for the rings on the screen. */
    this.noises = [];
    this.clockTime = 5;
    /** Seconds since the last lightning. The thunder comes a moment later. */
    this.stormTime = 6;
    /** Seconds each record has left. */
    this.recordTime = level.gramophones.map(() => 0);
    this.doors = { door1: 0, door2: 0, door3: 0 };
    this.doorOpen = {};
    for (const door of Object.keys(this.doors)) {
      this.doors[door] = flags[door] ? 1 : 0;
      this.doorOpen[door] = flags[door] ? 1 : 0;
    }

    /** @type {Housekeeper[]} */
    this.housekeepers = [];
    const add = ([from, to], x, options) =>
      this.housekeepers.push(new Housekeeper({ x, from, to, ...options }));
    if (stage <= Stage.CORRIDOR) add(FIRST_PATROL, CORRIDOR + 3000);
    if (stage === Stage.DINING) add(SECOND_PATROL, DINING + 5200);
    if (stage === Stage.LIBRARY || stage === Stage.HAS_KEY) add(LIBRARY_PATROL, LIBRARY + 4200);
    if (stage === Stage.MUSIC) {
      add(MUSIC_PATROLS[0], MUSIC + 3800);
      add(MUSIC_PATROLS[1], MUSIC + 6600, { dir: -1, leash: 1900 });
    }
    if (stage === Stage.CHASE) this.startChase();
  }

  startChase() {
    this.housekeepers = [0, 420].map((lag) => {
      const x = CHASE - 1500 - lag;
      return new Housekeeper({ x, from: x, to: LEVEL_END - 400, lag });
    });
  }

  get walkers() {
    return this.checkpoint.stage === Stage.CHASE ? [] : this.housekeepers;
  }

  get gates() {
    const { doorOpen } = this;
    return [
      { x: DOOR_1, open: doorOpen.door1 },
      { x: DOOR_2, open: doorOpen.door2 },
      { x: DOOR_3, open: doorOpen.door3 },
      { x: LEVEL_END, open: this.exitOpen },
    ];
  }

  get items() {
    const { flags } = this;
    const items = [];
    if (!flags.readRules) items.push({ kind: 'note', x: RULES_X, height: 400 });
    if (!flags.readMaid) items.push({ kind: 'note', x: MAID_X, height: 400 });
    if (!flags.hasKey) items.push({ kind: 'key', x: KEY_X, height: SHELF });
    return items;
  }

  // ------------------------------------------------------------------ sound

  get isStriking() {
    return this.clockTime < STRIKE_TIME;
  }

  /** Whether a clock or a record covers the sounds she makes at `x`. */
  isMasked(x) {
    if (this.isStriking && level.clocks.some((clock) => abs(clock.x - x) < CLOCK_REACH)) return true;
    return level.gramophones.some((g, i) => this.recordTime[i] > 0 && abs(g.x - x) < 700);
  }

  /** x of the record that a housekeeper can hear, or null. */
  musicNear({ x, from, to, leash }) {
    const i = level.gramophones.findIndex(
      (g, n) =>
        this.recordTime[n] > 0 && abs(g.x - x) < MUSIC_REACH && g.x > from - leash && g.x < to + leash,
    );
    return i < 0 ? null : level.gramophones[i].x;
  }

  surfaceAt(x, y) {
    if (y < -3) return 'furniture';
    const isOn = ([start, end]) => x > start && x < end;
    if (level.glass.some(isOn)) return 'glass';
    return level.rugs.some(isOn) ? 'rug' : 'wood';
  }

  footstep(gait) {
    this.makeNoiseOn(gait);
  }

  landed() {
    this.makeNoiseOn('land');
  }

  makeNoiseOn(action) {
    const { x, y } = this.heroine;
    const surface = this.surfaceAt(x, y);
    if (surface === 'glass') this.emit('crunch', { x });
    else if (surface === 'wood' && action === 'walk') this.emit('creak', { x });
    this.makeNoise(x, NOISE[action][surface]);
  }

  makeNoise(x, range, { loud = false } = {}) {
    if (!range) return;
    const isMasked = this.isMasked(x);
    this.noises.push({ x, y: this.heroine.y, range, age: 0, isMasked });
    if (isMasked || this.heroine.isFainted) return;
    for (const housekeeper of this.housekeepers) {
      // With the record next to her, she only hears what is close.
      const reach = housekeeper.state === 'music' ? range * 0.35 : range;
      housekeeper.hear(x, reach, this, { loud });
    }
  }

  // ------------------------------------------------------------------ interaction

  addInteractions(add) {
    const { flags } = this;
    add(RULES_X, 0, 170, 'read', 0, () => this.read('rules'));
    add(MAID_X, 0, 170, 'read', 0, () => this.read('maid'));
    if (!flags.hasKey) add(KEY_X, -SHELF, 190, 'takeKey', 0, () => this.takeKey());
    level.gramophones.forEach(({ x }, i) => {
      if (this.recordTime[i] <= 0) add(x, 0, 190, 'playRecord', 1, () => this.playRecord(i));
    });
    if (!flags.door1) this.addDoor(add, DOOR_1, 'door1');
    if (!flags.door2) {
      if (flags.hasKey) this.addDoor(add, DOOR_2, 'door2');
      else add(DOOR_2 - 760, 0, 240, 'locked', 0, () => this.deny('libraryKey'));
    }
    if (!flags.door3) this.addDoor(add, DOOR_3, 'door3');
  }

  /** The doors are heavy and their hinges scream. */
  addDoor(add, x, door) {
    const work = (dt) => {
      this.doors[door] += dt / DOOR_TIME[door];
      this.hingeTimer = (this.hingeTimer ?? 0) - dt;
      if (this.hingeTimer <= 0) {
        this.hingeTimer = 0.55;
        this.emit('hinge', { x });
        this.makeNoise(this.heroine.x, 2700);
      }
      if (this.doors[door] < 1) return;
      this.flags[door] = true;
      this.emit('gate');
    };
    add(x - 760, 0, 240, 'forceDoor', 0, null, { work, progress: this.doors[door] });
  }

  read(note) {
    super.read(note);
    this.flags[note === 'rules' ? 'readRules' : 'readMaid'] = true;
  }

  takeKey() {
    this.flags.hasKey = true;
    this.emit('pickup');
    this.setCheckpoint(Stage.HAS_KEY, KEY_X, -SHELF);
    this.message('libraryKey');
  }

  playRecord(i) {
    this.recordTime[i] = RECORD_TIME;
    this.emit('record', { x: level.gramophones[i].x });
  }

  // ------------------------------------------------------------------ script

  runScript(dt) {
    const { checkpoint, flags, heroine } = this;
    const { grounded, x, y } = heroine;
    const { stage } = checkpoint;
    const onGround = grounded && y === 0;

    this.stepClocks(dt);
    this.stepStorm(dt);
    this.recordTime = this.recordTime.map((time) => max(0, time - dt));
    for (const noise of this.noises) noise.age += dt;
    this.noises = this.noises.filter((noise) => noise.age < 0.9);
    for (const door of Object.keys(this.doorOpen))
      if (flags[door]) this.doorOpen[door] = min(1, this.doorOpen[door] + dt / 1.4);

    if (this.time > 2) this.message('inside');
    if (x > 2900) this.message('creak');
    if (stage < Stage.CORRIDOR && onGround && x > CORRIDOR - 700)
      this.setCheckpoint(Stage.CORRIDOR, CORRIDOR - 650);
    if (stage === Stage.CORRIDOR && x > CORRIDOR + 300) this.message('blind');
    if (stage < Stage.DINING && onGround && flags.door1 && x > DOOR_1 + 300)
      this.enter(Stage.DINING, DOOR_1 + 350);
    if (stage === Stage.DINING && x > DINING + 2000) this.message('glass');
    if (stage === Stage.DINING && onGround && x > LIBRARY - 60) this.enter(Stage.LIBRARY, LIBRARY - 20);
    if (stage === Stage.LIBRARY && x > LIBRARY + 400) this.message('shelves');
    if (stage === Stage.HAS_KEY && onGround && flags.door2 && x > DOOR_2 + 300)
      this.enter(Stage.MUSIC, DOOR_2 + 350);
    if (stage === Stage.MUSIC && x > MUSIC + 300) this.message('sisters');
    if (stage === Stage.MUSIC && flags.door3 && x > DOOR_3 + 300) {
      this.enter(Stage.CHASE, DOOR_3 + 350);
      this.emit('midnight');
      this.message('midnight');
    }
    if (x > LEVEL_END - 600) this.finish();
    if (this.sceneTime > 0.4) this.message('snow');
  }

  stepClocks(dt) {
    const wasStriking = this.isStriking;
    this.clockTime += dt;
    if (this.clockTime > EARLY_STRIKE && this.isReadyToGo) this.clockTime = CLOCK_PERIOD;
    if (this.clockTime >= CLOCK_PERIOD) this.clockTime -= CLOCK_PERIOD;
    if (this.checkpoint.stage === Stage.CHASE || wasStriking || !this.isStriking) return;
    const clock = level.clocks.reduce((a, b) =>
      abs(a.x - this.heroine.x) < abs(b.x - this.heroine.x) ? a : b,
    );
    if (abs(clock.x - this.heroine.x) < CLOCK_REACH * 1.4) this.emit('strike', { x: clock.x });
  }

  stepStorm(dt) {
    const before = this.stormTime;
    this.stormTime += dt;
    if (before < 0.9 && this.stormTime >= 0.9) this.emit('thunder');
    if (this.stormTime > STORM_PERIOD) this.stormTime = 0;
  }

  /** Moves the story on. The doors she opened stay as they are. */
  enter(stage, x) {
    this.setCheckpoint(stage, x);
    const { clockTime, doorOpen, noises, stormTime } = this;
    this.setUp();
    Object.assign(this, { clockTime, doorOpen, noises, stormTime });
  }

  stepCreatures(dt) {
    const { heroine } = this;
    this.threatDistance = Infinity;
    for (const [i, housekeeper] of this.housekeepers.entries()) {
      housekeeper.step(dt, this);
      // The door closes in their faces.
      if (this.isEnding && housekeeper.x > LEVEL_END - 470 - i * 330)
        housekeeper.stopAt(LEVEL_END - 470 - i * 330);
      const height = isOutOfReach(heroine) ? 700 : 0;
      this.threatDistance = min(this.threatDistance, abs(housekeeper.x - heroine.x) + height);
    }
  }

  get face() {
    return 'housekeeper-face';
  }

  get nightDepth() {
    return 0.58;
  }

  get objective() {
    const { checkpoint, flags } = this;
    if (this.isEnding) return null;
    if (checkpoint.stage >= Stage.CHASE) return 'run';
    if (checkpoint.stage >= Stage.MUSIC) return 'lastDoor';
    if (flags.hasKey) return 'openLibrary';
    if (checkpoint.stage >= Stage.LIBRARY) return 'findLibraryKey';
    if (checkpoint.stage >= Stage.DINING) return 'crossDining';
    return checkpoint.stage >= Stage.CORRIDOR ? 'openDoor' : 'enterMansion';
  }
}
