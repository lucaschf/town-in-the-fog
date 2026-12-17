import { Game } from '../game.js';
import { approach } from '../math.js';
import {
  BOOTH_X,
  DIARY_X,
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
} from './map.js';
import { Snuffer, isOutOfReach, isOverhead } from './snuffer.js';

const { abs, min } = Math;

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

/** Level 1. The Snuffer comes to the light. */
export class Town extends Game {
  constructor() {
    super(level);
  }

  setUp() {
    const { checkpoint, flags } = this;
    this.gate1 = flags.gate1Open ? 1 : 0;
    this.gate2 = flags.gate2Open ? 1 : 0;
    this.gate3 = flags.gate3Open ? 1 : 0;

    if (flags.snufferArrived) {
      for (const lamp of level.lamps)
        if (lamp.x > 9000 && lamp.x < 13000) Object.assign(lamp, { lit: false, power: 0 });
      this.snuffers.push(new Snuffer({ id: 1, x: 9800, from: 8900, to: 14000, dir: 1 }));
    }
    if (flags.gate1Open && checkpoint.stage < Stage.YARD) this.addMarketSnuffer();
    if (checkpoint.stage === Stage.YARD || checkpoint.stage === Stage.YARD_HALFWAY) this.addYardSnuffers();
    if (checkpoint.stage === Stage.LINE_3) this.addLine3Snuffer();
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

  get chaser() {
    return this.snuffers.find((s) => s.isChase);
  }

  get gates() {
    return [
      { x: GATE_1, open: this.gate1 },
      { x: GATE_2, open: this.gate2 },
      { x: GATE_3, open: this.gate3 },
    ];
  }

  get items() {
    const { flags } = this;
    const items = [];
    if (!flags.hasFuse) items.push({ kind: 'fuse', x: FUSE_X, height: ROOF });
    if (!flags.hasKey) items.push({ kind: 'key', x: KEY_X, height: ROOF });
    if (!flags.readChild) items.push({ kind: 'note', x: BOOTH_X, height: 420 });
    if (!flags.readLetter) items.push({ kind: 'note', x: YARD + 6150, height: 420 });
    return items;
  }

  makeNoise(x, range, options) {
    if (isOutOfReach(this.heroine)) return;
    for (const snuffer of this.snuffers) snuffer.hear(x, range, options, this);
  }

  addInteractions(add) {
    const { flags } = this;
    add(1150, 0, 190, 'read', 0, () => this.read('warning'));
    add(DIARY_X, 0, 190, 'read', 0, () => this.read('diary'));
    add(BOOTH_X, 0, 130, 'read', 0, () => this.read('child'));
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
  }

  read(note) {
    super.read(note);
    if (note === 'child') this.flags.readChild = true;
    if (note === 'letter') this.flags.readLetter = true;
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

  runScript(dt) {
    const { checkpoint, flags, heroine } = this;
    const { x, y, grounded } = heroine;

    if (flags.gate1Open) this.gate1 = min(1, this.gate1 + dt / 2.2);
    if (flags.gate2Open) this.gate2 = min(1, this.gate2 + dt / 1.8);
    if (flags.gate3Open) this.gate3 = min(1, this.gate3 + dt / 1.8);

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
    if (checkpoint.stage === Stage.YARD && grounded && isOverhead(heroine) && x < YARD + 5000)
      this.message('roof');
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
    // She stops for a look the first time. After that the player knows who it is.
    this.scareTimer = this.faintsHere > 0 ? 0 : 0.45;
    this.lightOn = true;
    heroine.vx = 0;
    heroine.facing = -1;
    heroine.drawFacing = -1;
    this.emit('stare');
    this.flags.sent_run = false;
    this.message('run');
  }

  stepCreatures(dt) {
    const { heroine } = this;
    this.threatDistance = Infinity;
    for (const lamp of level.lamps)
      lamp.power = approach(lamp.power, lamp.lit ? 1 : 0, dt * (lamp.lit ? 3 : 9));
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
        // No time for the gesture: the light leaves the lamp and goes after him.
        chaser.takeLight(lamp, this);
      }
    }
    // He never crosses the cemetery gate.
    if (this.isEnding && chaser.x > LEVEL_END - 700) {
      chaser.x = LEVEL_END - 700;
      chaser.vx = 0;
    }
  }

  get nightDepth() {
    const { chaser, heroine } = this;
    if (heroine.y < -1200) return 0.42;
    if (chaser) return 0.5;
    return heroine.x < 6000 ? 0.52 : 0.64;
  }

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
