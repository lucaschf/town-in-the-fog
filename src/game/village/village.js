import { moveFloats } from '../floats.js';
import { Game } from '../game.js';
import { smoothstep } from '../math.js';
import {
  CHASE,
  FAR_BANK,
  FIRST_LETTER_X,
  FOREST,
  FOREST_PATROLS,
  GATE_1,
  GATE_2,
  LETTERS_X,
  LEVEL_END,
  NOTICE_X,
  RIVER,
  ROAD_PATROL,
  VILLAGE,
  VILLAGE_PATROL,
  WINCH_X,
  level,
} from './map.js';
import { Postman, isOutOfReach } from './postman.js';

const { abs, max, min } = Math;

/** Story order of the checkpoints. */
export const Stage = { START: 0, VILLAGE: 1, LETTERS: 2, RIVER: 3, FOREST: 4, CHASE: 5 };

/** Seconds a footprint lasts in still air. A gust wipes all of them in about one second. */
export const PRINT_LIFE = 26;
export const GUST_PERIOD = 17;
export const GUST_TIME = 4.2;
/** The soonest the next howl can come after a gust, see `isReadyToGo`. */
const EARLY_GUST = 2;
/** The howl that comes before the gust. */
const GUST_WARNING = 1.6;

/** Seconds in the open until she freezes, without gusts. */
const COLD_TIME = 60;
const FIRE_TIME = 45;
const FIRE_REACH = 480;
const WINCH_TIME = 7;

/** Level 4. The postman follows footprints. The wind erases them, and the cold does not wait. */
export class Village extends Game {
  constructor() {
    super(level);
  }

  setUp() {
    const { flags } = this;
    const { stage } = this.checkpoint;
    this.phoneFalters = false;
    this.breathRange = 650;
    /** @type {{x:number, dir:number, born:number, age:number}[]} */
    this.prints = [];
    this.clock = 0;
    this.gustTime = 7;
    this.gust = 0;
    /** 0 is warm, 1 is frozen. */
    this.cold = 0.15;
    this.fireTime = level.fires.map(() => 0);
    this.coffins = level.coffins.map((float) => ({ ...float, sink: 0 }));
    moveFloats(this, 0);
    this.winch = flags.gate2Open ? 1 : 0;
    this.gate1 = flags.gate1Open ? 1 : 0;
    this.gate2 = this.winch;

    this.postmen = [];
    /** How far the snow has come since she reached the door. It covers the door after it closes. */
    this.buried = 0;
    const add = ([from, to], x, dir = 1) => this.postmen.push(new Postman({ x, from, to, dir }));
    if (stage === Stage.START) add(ROAD_PATROL, 9000, -1);
    if (stage === Stage.VILLAGE || stage === Stage.LETTERS) add(VILLAGE_PATROL, VILLAGE + 6800);
    if (stage === Stage.FOREST) {
      add(FOREST_PATROLS[0], FOREST + 4200);
      add(FOREST_PATROLS[1], FOREST + 9600, -1);
    }
    if (stage === Stage.CHASE) this.startChase();
  }

  startChase() {
    const x = CHASE - 1700;
    this.postmen = [new Postman({ x, from: x, to: LEVEL_END - 500, lag: 0 })];
  }

  get walkers() {
    return this.checkpoint.stage === Stage.CHASE ? [] : this.postmen;
  }

  get gates() {
    return [
      { x: GATE_1, open: this.gate1 },
      { x: GATE_2, open: this.gate2 },
    ];
  }

  get items() {
    const { flags } = this;
    const items = [];
    if (!flags.readFirst) items.push({ kind: 'note', x: FIRST_LETTER_X, height: 330 });
    if (!flags.hasLetters) items.push({ kind: 'note', x: LETTERS_X, height: 420 });
    return items;
  }

  get winches() {
    return [{ x: WINCH_X, progress: this.winch }];
  }

  get delivered() {
    return level.mailboxes.filter((_, i) => this.flags[`letter${i}`]).length;
  }

  // ------------------------------------------------------------------ snow

  surfaceAt(x, y) {
    if (y < -3) return 'wood';
    if (y > 0 || level.isSlippery(x, y)) return 'ice';
    const isOn = ([start, end]) => x > start && x < end;
    return level.decks.some(isOn) ? 'wood' : 'snow';
  }

  footstep() {
    this.leavePrint();
  }

  landed() {
    this.leavePrint();
  }

  leavePrint() {
    const { x, y, facing } = this.heroine;
    if (this.surfaceAt(x, y) !== 'snow') return;
    // Two prints at the same moment would be one for him.
    this.prints.push({ x, dir: facing, born: this.clock, age: 0 });
  }

  /** The newest footprint within `reach` of `x` that was made after `born`, or null. */
  freshestPrint(x, reach, born) {
    let best = null;
    for (const print of this.prints)
      if (abs(print.x - x) < reach && print.born > born && (!best || print.born > best.born)) best = print;
    return best;
  }

  stepWeather(dt) {
    this.clock += dt;
    const start = GUST_PERIOD - GUST_TIME;
    if (this.gustTime > EARLY_GUST && this.gustTime < start - GUST_WARNING && this.isReadyToGo)
      this.gustTime = start - GUST_WARNING;
    const before = this.gustTime;
    this.gustTime += dt;
    const crossed = (time) => before <= time && this.gustTime >= time;
    if (crossed(start - GUST_WARNING)) this.emit('howl');
    if (crossed(start)) this.emit('gust');
    if (this.gustTime >= GUST_PERIOD) this.gustTime -= GUST_PERIOD;
    const t = this.gustTime - start;
    this.gust = smoothstep(0, 0.7, t) * (1 - smoothstep(GUST_TIME - 0.6, GUST_TIME, t));
    for (const print of this.prints) print.age += dt * (1 + 24 * this.gust);
    this.prints = this.prints.filter((print) => print.age < PRINT_LIFE);
  }

  // ------------------------------------------------------------------ cold

  isNearFire(x) {
    return level.fires.some((fire, i) => this.fireTime[i] > 0 && abs(fire.x - x) < FIRE_REACH);
  }

  stepCold(dt) {
    const { heroine } = this;
    if (heroine.isFainted || this.isEnding || this.isHeld) return;
    let rate = (1 + 1.4 * this.gust) / COLD_TIME;
    if (heroine.hidingSpot) rate = 0;
    if (this.isNearFire(heroine.x)) rate = -0.28;
    const before = this.cold;
    // The run warms her up.
    this.cold = max(0, this.cold + rate * dt * (this.checkpoint.stage === Stage.CHASE ? 0.2 : 1));
    if (before < 0.7 && this.cold >= 0.7) this.emit('freezing');
    if (this.cold >= 1) heroine.faint('froze');
  }

  // ------------------------------------------------------------------ interaction

  addInteractions(add) {
    const { flags } = this;
    add(NOTICE_X, 0, 190, 'read', 0, () => this.read('mountain'));
    add(FIRST_LETTER_X, 0, 150, 'read', 0, () => this.read('route'));
    level.fires.forEach(({ x }, i) => {
      if (this.fireTime[i] <= 0) add(x, 0, 190, 'lightFire', 0.7, () => this.lightFire(i));
    });
    if (!flags.hasLetters) add(LETTERS_X, 0, 190, 'takeLetters', 0, () => this.takeLetters());
    level.mailboxes.forEach(({ x }, i) => {
      if (flags[`letter${i}`]) return;
      if (flags.hasLetters) add(x, 0, 150, 'deliver', 0.6, () => this.deliver(i));
      else add(x, 0, 150, 'emptyBox', 0, () => this.deny('letters'));
    });
    if (!flags.gate1Open) add(GATE_1 - 760, 0, 240, 'locked', 0, () => this.deny('letters'));
    if (!flags.gate2Open) this.addWinch(add);
  }

  addWinch(add) {
    const work = (dt) => {
      this.winch += dt / WINCH_TIME;
      this.winchTimer = (this.winchTimer ?? 0) - dt;
      if (this.winchTimer <= 0) {
        this.winchTimer = 0.42;
        this.emit('ratchet', { x: WINCH_X });
      }
      if (this.winch < 1) return;
      this.flags.gate2Open = true;
      this.emit('gate');
    };
    add(WINCH_X, 0, 210, 'turnWinch', 0, null, { work, progress: this.winch });
  }

  read(note) {
    super.read(note);
    if (note === 'route') this.flags.readFirst = true;
  }

  lightFire(i) {
    this.fireTime[i] = FIRE_TIME;
    this.emit('candles', { x: level.fires[i].x });
  }

  takeLetters() {
    this.flags.hasLetters = true;
    this.emit('pickup');
    this.setCheckpoint(Stage.LETTERS, LETTERS_X);
    this.message('letters');
  }

  deliver(i) {
    const { x } = level.mailboxes[i];
    this.flags[`letter${i}`] = true;
    this.emit('mailbox', { x });
    for (const postman of this.postmen) postman.call(x);
    // Saved, but she still comes back to the post office.
    this.emit('checkpoint');
    if (this.delivered < level.mailboxes.length) {
      this.message(`delivered${this.delivered}`);
      return;
    }
    this.flags.gate1Open = true;
    this.emit('gate');
    this.message('delivered3');
  }

  // ------------------------------------------------------------------ script

  runScript(dt) {
    const { checkpoint, flags, heroine } = this;
    const { grounded, x, y } = heroine;
    const { stage } = checkpoint;
    const onGround = grounded && y === 0;

    this.stepWeather(dt);
    this.stepCold(dt);
    moveFloats(this, dt);
    this.fireTime = this.fireTime.map((time) => max(0, time - dt));
    if (flags.gate1Open) this.gate1 = min(1, this.gate1 + dt / 2);
    if (flags.gate2Open) this.gate2 = min(1, this.gate2 + dt / 2);
    if (y > 120 && !this.inWater) this.emit('splash', { x });
    this.inWater = y > 120;

    if (this.time > 2) this.message('cold');
    if (stage === Stage.START && x > 4200) this.message('tracks');
    if (stage < Stage.VILLAGE && onGround && x > VILLAGE - 900) this.enter(Stage.VILLAGE, VILLAGE - 850);
    if (stage === Stage.LETTERS && flags.gate1Open && x > GATE_1 + 350) this.enter(Stage.RIVER, GATE_1 + 400);
    if (stage === Stage.RIVER && x > RIVER - 300) this.message('river');
    if (stage === Stage.RIVER && onGround && x > FAR_BANK + 100) this.enter(Stage.FOREST, FAR_BANK + 150);
    if (stage === Stage.FOREST && x > FOREST + 700) this.message('forest');
    if (stage === Stage.FOREST && flags.gate2Open && x > GATE_2 + 350) {
      this.enter(Stage.CHASE, GATE_2 + 400);
      this.startChase();
      this.emit('avalanche');
      this.message('avalanche');
    }
    // She walks the last steps to the door on her own.
    if (x > LEVEL_END - 700) this.finish();
    if (this.isEnding) this.buried = min(5200, this.buried + dt * (this.sceneTime > 0 ? 2400 : 800));
    if (this.sceneTime > 0.4) this.message('lab');
  }

  /** Moves the story on. The weather and the fires stay as they are. */
  enter(stage, x) {
    this.setCheckpoint(stage, x);
    const { clock, cold, coffins, fireTime, gate1, gate2, gustTime, prints } = this;
    this.setUp();
    Object.assign(this, { clock, cold, coffins, fireTime, gate1, gate2, gustTime, prints });
  }

  stepCreatures(dt) {
    const { heroine } = this;
    this.threatDistance = Infinity;
    for (const postman of this.postmen) {
      if (!this.isEnding) postman.step(dt, this);
      // The roar of a gust covers her breathing.
      const height = isOutOfReach(heroine) || this.gust > 0.4 ? 700 : 0;
      this.threatDistance = min(this.threatDistance, abs(postman.x - heroine.x) + height);
    }
  }

  /** The front of the snow that comes down the mountain, or null. */
  get avalancheX() {
    if (this.checkpoint.stage !== Stage.CHASE || !this.postmen.length) return null;
    return this.postmen[0].x - 250 + this.buried;
  }

  get face() {
    return 'postman-face';
  }

  get nightDepth() {
    return 0.42 + 0.14 * this.gust;
  }

  get objective() {
    const { checkpoint, flags } = this;
    if (this.isEnding) return null;
    if (checkpoint.stage >= Stage.CHASE) return 'run';
    if (checkpoint.stage >= Stage.FOREST) return 'raiseGate';
    if (checkpoint.stage >= Stage.RIVER || flags.gate1Open) return 'crossRiver';
    if (flags.hasLetters) return 'deliverLetters';
    return checkpoint.stage >= Stage.VILLAGE ? 'findLetters' : 'reachVillage';
  }
}
