import { Game } from '../game.js';
import {
  AVENUE,
  CHAPEL,
  CRANK_X,
  FIRST_MOURNER,
  GATE_1,
  GATE_2,
  ISLAND,
  LEVEL_END,
  PROCESSION,
  SWAMP,
  WINCH_1,
  WINCH_2,
  level,
} from './map.js';
import { Mourner, isOutOfReach } from './mourner.js';

const { abs, max, min, sin } = Math;

/** Story order of the checkpoints. */
export const Stage = {
  START: 0,
  AWAKE: 1,
  HAS_CRANK: 2,
  AVENUE: 3,
  SWAMP: 4,
  ISLAND: 5,
  CHAPEL: 6,
  PROCESSION: 7,
};

/** Seconds of turning each winch needs. Letting go keeps most of the progress. */
const WINCH_TIME = { winch1: 5, winch2: 9 };
const CANDLE_TIME = 13;
const CANDLE_REACH = 950;

/** Level 2. The mourners move when the light is not on them. */
export class Cemetery extends Game {
  constructor() {
    super(level);
  }

  setUp() {
    const { checkpoint, flags } = this;
    const { stage } = checkpoint;
    this.phoneFalters = false;
    this.winch1 = flags.gate1Open ? 1 : 0;
    this.winch2 = flags.gate2Open ? 1 : 0;
    this.gate1 = this.winch1;
    this.gate2 = this.winch2;
    /** Seconds each rack of candles has left. */
    this.candleTime = level.candles.map(() => 0);
    this.coffins = level.coffins.map((coffin) => ({ ...coffin, sink: 0 }));
    this.moveCoffins(0);

    const add = (options) => this.mourners.push(new Mourner(options));
    if (stage <= Stage.AWAKE) add({ x: FIRST_MOURNER, from: 3000, to: 6000, wakesAt: FIRST_MOURNER + 1100 });
    if (stage <= Stage.HAS_CRANK) add({ x: 5050, from: 4700, to: 10300 });
    if (stage === Stage.AVENUE) {
      add({ x: AVENUE - 500, from: AVENUE - 500, to: AVENUE + 4600 });
      add({ x: AVENUE + 4200 + 260, from: AVENUE + 2500, to: AVENUE + 9100 });
      add({ x: AVENUE + 8300, from: AVENUE + 6200, to: AVENUE + 9400 });
    }
    if (stage === Stage.SWAMP) add({ x: ISLAND + 1700, from: ISLAND + 150, to: ISLAND + 2150 });
    if (stage === Stage.ISLAND) add({ x: ISLAND + 300, from: ISLAND + 150, to: ISLAND + 2150 });
    if (stage === Stage.CHAPEL) {
      add({ x: CHAPEL + 4400, from: CHAPEL + 2600, to: GATE_2 - 800 });
      add({ x: GATE_2 - 800, from: CHAPEL + 4600, to: GATE_2 - 800 });
    }
    if (stage === Stage.PROCESSION) this.startProcession();
  }

  startProcession() {
    this.mourners = [0, 1, 2, 3].map((i) => {
      const x = PROCESSION - 1900 - i * 330;
      return new Mourner({ x, from: x, to: LEVEL_END - 450, lag: i * 330 });
    });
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
    if (!flags.hasCrank) items.push({ kind: 'crank', x: CRANK_X, height: 980 });
    if (!flags.readDigger) items.push({ kind: 'note', x: AVENUE + 4800, height: 420 });
    return items;
  }

  /** The ones that have a crank on them. */
  get winches() {
    if (!this.flags.hasCrank) return [];
    const isFirst = !this.flags.gate1Open;
    return [isFirst ? { x: WINCH_1, progress: this.winch1 } : { x: WINCH_2, progress: this.winch2 }];
  }

  isCandlelit(x) {
    return level.candles.some((rack, i) => this.candleTime[i] > 0 && abs(rack.x - x) < CANDLE_REACH);
  }

  // ------------------------------------------------------------------ interaction

  addInteractions(add) {
    const { flags } = this;
    add(1650, 0, 190, 'read', 0, () => this.read('mourners'));
    add(AVENUE + 4800, 0, 130, 'read', 0, () => this.read('digger'));
    if (!flags.hasCrank) add(CRANK_X, -980, 220, 'takeCrank', 0, () => this.takeCrank());
    if (!flags.gate1Open) this.addWinch(add, WINCH_1, 'winch1', 'gate1Open');
    if (!flags.gate2Open) this.addWinch(add, WINCH_2, 'winch2', 'gate2Open');
    level.candles.forEach((rack, i) => {
      if (this.candleTime[i] <= 0) add(rack.x, 0, 190, 'lightCandles', 0.5, () => this.lightCandles(i));
    });
  }

  addWinch(add, x, winch, flag) {
    if (!this.flags.hasCrank) {
      add(x, 0, 210, 'missingCrank', 0, () => this.deny('crank'));
      return;
    }
    // Turning takes both hands, so the phone goes into her pocket.
    const work = (dt) => {
      this[winch] += dt / WINCH_TIME[winch];
      this.winchTimer = (this.winchTimer ?? 0) - dt;
      if (this.winchTimer <= 0) {
        this.winchTimer = 0.42;
        this.emit('ratchet', { x });
      }
      if (this[winch] < 1) return;
      this.flags[flag] = true;
      this.emit('gate');
    };
    add(x, 0, 210, 'turnWinch', 0, null, { work, progress: this[winch] });
  }

  read(note) {
    super.read(note);
    if (note === 'digger') this.flags.readDigger = true;
  }

  takeCrank() {
    this.flags.hasCrank = true;
    this.emit('pickup');
    this.setCheckpoint(Stage.HAS_CRANK, CRANK_X, -980);
    this.message('crank');
  }

  lightCandles(i) {
    this.candleTime[i] = CANDLE_TIME;
    this.emit('candles', { x: level.candles[i].x });
  }

  // ------------------------------------------------------------------ script

  runScript(dt) {
    const { checkpoint, flags, heroine } = this;
    const { grounded, x, y } = heroine;
    const { stage } = checkpoint;
    const onGround = grounded && y === 0;

    if (flags.gate1Open) this.gate1 = min(1, this.gate1 + dt / 2);
    if (flags.gate2Open) this.gate2 = min(1, this.gate2 + dt / 2);
    this.candleTime = this.candleTime.map((time) => max(0, time - dt));
    this.moveCoffins(dt);
    if (y > 120 && !this.inWater) this.emit('splash', { x });
    this.inWater = y > 120;

    if (this.time > 2) this.message('quiet');
    if (x > FIRST_MOURNER + 1150) this.message('turned');
    if (stage < Stage.AWAKE && onGround && x > 4300) this.setCheckpoint(Stage.AWAKE, 4350);
    if (stage < Stage.AVENUE && flags.gate1Open && x > GATE_1 + 300) this.enter(Stage.AVENUE, GATE_1 + 350);
    if (stage === Stage.AVENUE && x > AVENUE + 300) this.message('both');
    if (stage === Stage.AVENUE && onGround && x > SWAMP - 250) this.enter(Stage.SWAMP, SWAMP - 220);
    if (stage === Stage.SWAMP && onGround && x > ISLAND + 2120) this.enter(Stage.ISLAND, ISLAND + 2160);
    if (stage === Stage.SWAMP) this.message('coffins');
    if (stage === Stage.ISLAND && onGround && x > CHAPEL + 100) this.enter(Stage.CHAPEL, CHAPEL + 150);
    if (stage === Stage.CHAPEL && x > CHAPEL + 1900) this.message('listen');
    if (stage === Stage.CHAPEL && flags.gate2Open && x > GATE_2 + 400) {
      this.enter(Stage.PROCESSION, GATE_2 + 450);
      this.startProcession();
      this.emit('bell');
      this.message('all');
    }
    if (x > LEVEL_END + 120 && !this.isEnding) {
      this.endingTime = 0.001;
      this.emit('ending');
    }
    if (this.endingTime > 3.2) this.message('mansion');
  }

  /** Moves the story on. The mourners of the place she left stay behind. */
  enter(stage, x) {
    this.setCheckpoint(stage, x);
    const behind = this.mourners.filter((m) => abs(m.x - this.heroine.x) < 2600);
    this.mourners = [];
    const { candleTime, coffins, gate1, gate2 } = this;
    this.setUp();
    Object.assign(this, { candleTime, coffins, gate1, gate2 });
    this.mourners.push(...behind.filter((m) => !this.mourners.some((other) => abs(other.x - m.x) < 400)));
  }

  /** They sink while she stands on them, rise again when she leaves, and some drift from side to side. */
  moveCoffins(dt) {
    const { heroine } = this;
    for (const coffin of this.coffins) {
      const { solid } = coffin;
      const isOnIt = heroine.grounded && heroine.x > solid.x0 - 25 && heroine.x < solid.x1 + 25;
      const carries = isOnIt && abs(heroine.y + solid.top) < 12;
      coffin.sink = carries ? coffin.sink + dt * 95 : max(0, coffin.sink - dt * 80);
      const x = coffin.x + coffin.drift * sin(this.time * 0.8 + coffin.phase);
      const shift = x - (solid.x0 + solid.x1) / 2;
      // Deep enough, it slips from under her feet.
      const top = coffin.sink > 230 ? -900 : 30 - coffin.sink;
      if (coffin.sink > 230 && carries) coffin.sink = 400;
      Object.assign(solid, { x0: x - 330, x1: x + 330, top, bottom: top - 120 });
      if (!carries || top < -800) continue;
      heroine.y = -top;
      heroine.x += shift;
    }
  }

  stepCreatures(dt) {
    const { heroine } = this;
    this.threatDistance = Infinity;
    for (const mourner of this.mourners) {
      mourner.step(dt, this);
      const height = isOutOfReach(heroine) ? 900 : 0;
      // A statue in the light is no threat.
      const calm = mourner.isMoving ? 0 : 700;
      this.threatDistance = min(this.threatDistance, abs(mourner.x - heroine.x) + height + calm);
    }
  }

  surfaceAt(x, y) {
    if (y < -3) return 'stone';
    if (y > 0) return 'wood';
    return level.isMuddy(x, y) ? 'mud' : 'earth';
  }

  get face() {
    return 'mourner-face';
  }

  get nightDepth() {
    return 0.6;
  }

  get objective() {
    const { checkpoint, flags } = this;
    if (this.isEnding) return null;
    if (checkpoint.stage >= Stage.PROCESSION) return 'run';
    if (checkpoint.stage >= Stage.CHAPEL) return 'secondWinch';
    if (checkpoint.stage >= Stage.SWAMP) return 'crossSwamp';
    if (flags.gate1Open) return 'onward';
    if (flags.hasCrank) return 'useCrank';
    return checkpoint.stage >= Stage.AWAKE ? 'findCrank' : 'enterCemetery';
  }
}
