import { clamp } from '../game/math.js';
import { Crickets } from './crickets.js';
import { Music } from './music.js';
import { Night } from './night.js';

/** The echo of each place: how long, how loud, and how much of the high sounds survive. */
const PLACES = {
  street: { seconds: 1.7, level: 0.5, brightness: 0.28 },
  graves: { seconds: 1.1, level: 0.22, brightness: 0.16 },
  house: { seconds: 2.6, level: 0.75, brightness: 0.2 },
  /** Snow swallows the high sounds, and the mountain answers late. */
  mountain: { seconds: 2.2, level: 0.3, brightness: 0.1 },
};
/** The place and the music stay under what she does. These are what 50 in the menu means. */
const AMBIENCE_LEVEL = 0.6;
const MUSIC_LEVEL = 0.7;
const BED_VOLUME = { street: 0.011, house: 0.05, mountain: 0.05 };

/** What each ground sounds like under a step: [noise frequency, sharpness, volume, body]. */
const GROUNDS = {
  stone: [760, 1.2, 1, 1],
  earth: [380, 0.8, 1.1, 0.7],
  mud: [260, 1.6, 1.6, 0.6],
  wood: [480, 2.2, 1.1, 1.5],
  furniture: [420, 2, 0.8, 1.1],
  rug: [210, 0.6, 0.7, 0.35],
  glass: [900, 1, 0.7, 0.6],
  snow: [1150, 0.7, 1, 0.55],
  ice: [2100, 3, 0.7, 0.9],
};

/** All sound is synthesized with Web Audio. There are no audio files. */
export class GameAudio {
  constructor() {
    this.context = null;
    /** How loud each part is. 1 is how the game was mixed. */
    this.mix = { volume: 1, music: 1, ambience: 1 };
    this.heartbeatTimer = 0;
    this.bellTimer = 0;
    this.chaseTimer = 0;
    this.distantTimer = 12;
    this.breathTimer = 0;
    this.placeTimer = 2;
    this.tickTimer = 0;
  }

  /** Browsers only allow sound after a click or key press, so call this from one. */
  start() {
    if (this.context) {
      this.context.resume();
      return;
    }
    const context = (this.context = new AudioContext());
    const limiter = context.createDynamicsCompressor();
    this.volume = this.gain(0, context.destination);
    limiter.connect(this.volume);
    this.master = this.gain(0.9, limiter);
    /** Everything that belongs to the place and not to what happens in it. */
    this.ambience = this.gain(0);
    this.output = this.master;

    this.noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.startEcho();
    this.startWind();
    this.startDrone();
    this.startBeds();
    this.farEcho = this.gain(0, this.echo);
    this.night = new Night(context, this.ambience, this.farEcho);
    this.crickets = new Crickets(context, this.ambience);
    this.musicLevel = this.gain(0);
    this.music = new Music(context, this.musicLevel);
    this.setMix(this.mix);
  }

  /** @param {{volume:number, music:number, ambience:number}} mix */
  setMix(mix) {
    this.mix = mix;
    if (!this.context) return;
    const now = this.context.currentTime;
    this.volume.gain.setTargetAtTime(mix.volume, now, 0.03);
    this.musicLevel.gain.setTargetAtTime(mix.music * MUSIC_LEVEL, now, 0.03);
    for (const { gain } of [this.ambience, this.farEcho])
      gain.setTargetAtTime(mix.ambience * AMBIENCE_LEVEL, now, 0.03);
  }

  /** Stops everything while the page is out of sight. */
  setAwake(isAwake) {
    if (isAwake) this.context?.resume();
    else this.context?.suspend();
  }

  // ------------------------------------------------------------------ places

  /** Every sound also goes through the echo of the place. `setPlace` changes it. */
  startEcho() {
    const { context } = this;
    this.echo = context.createConvolver();
    this.echoLevel = context.createGain();
    this.echoLevel.gain.value = 0;
    this.master.connect(this.echo);
    this.echo.connect(this.echoLevel).connect(this.volume);
  }

  /** Continuous sounds: rain outside, rain against the windows, and the wind of the mountain. */
  startBeds() {
    const { context } = this;
    const bed = (type, frequency, q) => {
      const source = context.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const level = this.gain(0, this.ambience);
      source.connect(filter).connect(level);
      source.start(0, Math.random());
      return level;
    };
    this.beds = {
      // Drizzle on wet stone. With all the high sounds it was a hiss that never stopped.
      street: bed('bandpass', 2400, 0.35),
      house: bed('lowpass', 480, 0.6),
      mountain: bed('bandpass', 620, 0.5),
    };
  }

  /** @param {string} name the `bed` of the level */
  setPlace(name) {
    if (this.place === name) return;
    this.place = name;
    const { context } = this;
    const { seconds, level, brightness } = PLACES[name];
    const length = Math.floor(context.sampleRate * seconds);
    const impulse = context.createBuffer(2, length, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = impulse.getChannelData(channel);
      let soft = 0;
      for (let i = 0; i < length; i++) {
        // Walls keep the low sounds for longer.
        soft += (Math.random() * 2 - 1 - soft) * brightness;
        samples[i] = soft * (1 - i / length) ** 3;
      }
    }
    this.echo.buffer = impulse;
    this.echoLevel.gain.value = level;
    for (const [bed, node] of Object.entries(this.beds))
      node.gain.setTargetAtTime(bed === name ? BED_VOLUME[bed] : 0, context.currentTime, 0.8);
  }

  /** Small sounds that belong to each place. */
  updatePlace(dt, game) {
    const { heroine, level } = game;
    this.placeTimer -= dt;
    if (this.place === 'house') {
      // Each clock ticks, louder from near.
      if ((this.tickTimer -= dt) <= 0) {
        this.tickTimer = 1;
        this.tock = !this.tock;
        for (const { x } of level.clocks) {
          const offset = x - heroine.x;
          const near = 1 - Math.abs(offset) / 2200;
          if (near <= 0) continue;
          const pan = clamp(offset / 1600, -1, 1);
          this.noise({
            length: 0.03,
            frequency: this.tock ? 1900 : 1500,
            q: 7,
            volume: 0.22 * near * near,
            pan,
          });
        }
      }
      if (this.placeTimer <= 0) {
        this.placeTimer = 5 + Math.random() * 9;
        const pan = Math.random() * 1.6 - 0.8;
        if (Math.random() < 0.5) this.effects.creak(null, pan);
        else
          for (const delay of [0, 0.62, 1.24, 1.86])
            this.tone({ from: 72, to: 46, length: 0.14, volume: 0.06, pan: pan + delay * 0.15 - 0.2, delay });
      }
    } else if (this.place === 'graves' && this.placeTimer <= 0) {
      // Frogs, near the water.
      this.placeTimer = 1.2 + Math.random() * 3.6;
      const pan = Math.random() * 2 - 1;
      const isNearWater = level.pits.some(([a, b]) => heroine.x > a - 2500 && heroine.x < b + 2500);
      const from = 130 + Math.random() * 60;
      if (isNearWater)
        for (const delay of [0, 0.16])
          this.tone({ from, to: from * 1.25, length: 0.12, volume: 0.035, type: 'sawtooth', pan, delay });
    } else if (this.place === 'mountain' && this.placeTimer <= 0) {
      this.placeTimer = 4 + Math.random() * 8;
      const pan = Math.random() * 2 - 1;
      if (Math.random() < 0.5) {
        // A pine cracks under the weight of the snow.
        this.noise({ length: 0.07, frequency: 1500, q: 4, volume: 0.07, pan });
        this.noise({ length: 0.5, frequency: 300, q: 0.6, volume: 0.06, pan, attack: 0.12 });
      } else this.tone({ from: 290, to: 410, length: 2.4, volume: 0.02, type: 'triangle', pan, attack: 1 });
    } else if (this.place === 'street' && this.placeTimer <= 0) {
      // A drop from a gutter.
      this.placeTimer = 0.4 + Math.random() * 2.4;
      const from = 900 + Math.random() * 1100;
      const pan = Math.random() * 2 - 1;
      this.tone({ from, to: from * 1.7, length: 0.06, volume: 0.02, pan });
    }
  }

  // ------------------------------------------------------------------ building blocks

  gain(value, output = this.master) {
    const node = this.context.createGain();
    node.gain.value = value;
    node.connect(output);
    return node;
  }

  /** A burst of filtered noise. Returns the filter so its frequency can be moved. */
  noise({ length, frequency, q = 1, volume, type = 'bandpass', pan = 0, attack = 0.004 }) {
    const { context } = this;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const envelope = this.gain(0, this.panner(pan));
    source.connect(filter).connect(envelope);
    envelope.gain.linearRampToValueAtTime(volume, now + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + attack + length);
    source.start(now, Math.random());
    source.stop(now + length + attack + 0.05);
    return filter;
  }

  tone({ from, to = from, length, volume, type = 'sine', pan = 0, attack = 0.01, delay = 0 }) {
    const { context } = this;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + length);
    const envelope = this.gain(0, this.panner(pan));
    oscillator.connect(envelope);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
    oscillator.start(start);
    oscillator.stop(start + length + 0.05);
  }

  panner(pan) {
    const node = this.context.createStereoPanner();
    node.pan.value = pan;
    node.connect(this.output);
    return node;
  }

  startWind() {
    const { context } = this;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 330;
    filter.Q.value = 0.8;
    this.wind = this.gain(0.05, this.ambience);
    source.connect(filter).connect(this.wind);
    source.start();
    const gusts = context.createOscillator();
    gusts.frequency.value = 0.09;
    gusts.connect(this.gain(150, filter.frequency));
    gusts.start();
  }

  startDrone() {
    const { context } = this;
    this.drone = this.gain(0.035, this.ambience);
    for (const frequency of [55, 55.4, 82.6]) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = frequency;
      const filter = context.createBiquadFilter();
      filter.frequency.value = 190;
      oscillator.connect(filter).connect(this.drone);
      oscillator.start();
    }
  }

  // ------------------------------------------------------------------ events

  /** Plays the sound of a game event, if it has one. `pan` goes from -1 (left) to 1 (right). */
  play(event, data, pan = 0) {
    if (this.context) this.effects[event]?.(data, pan);
  }

  /** Breathy noise that moves like speech without saying anything. */
  whisper({ length, volume, pan = 0 }) {
    const filter = this.noise({ length, frequency: 1500, q: 5, volume, pan });
    const now = this.context.currentTime;
    for (let t = 0.07; t < length; t += 0.09) {
      filter.frequency.linearRampToValueAtTime(900 + Math.random() * 2600, now + t);
    }
  }

  scream() {
    for (const from of [620, 659, 931, 1245]) {
      this.tone({ from, to: from * 0.62, length: 0.8, volume: 0.1, type: 'sawtooth', attack: 0.004 });
    }
    this.noise({ length: 0.7, frequency: 2300, q: 0.8, volume: 0.3 });
    this.tone({ from: 74, to: 28, length: 1.1, volume: 0.4, type: 'square', attack: 0.004 });
  }

  effects = {
    step: ({ gait, surface }) => {
      const running = gait === 'run';
      const [frequency, q, loud, body] = GROUNDS[surface];
      const volume = running ? 0.16 : 0.07;
      // No two steps are the same.
      const vary = 0.85 + Math.random() * 0.3;
      this.noise({
        length: 0.09,
        frequency: frequency * vary * (running ? 1.25 : 0.85),
        q,
        volume: volume * loud,
      });
      this.tone({ from: (running ? 95 : 80) * vary, to: 45, length: 0.09, volume: volume * body });
      if (surface === 'stone') this.noise({ length: 0.12, frequency: 4800, q: 0.6, volume: volume * 0.16 });
      if (surface === 'mud')
        this.noise({ length: 0.2, frequency: 900, q: 3, volume: volume * 0.8, attack: 0.05 });
      if (surface === 'snow') {
        // The snow gives way twice: under the heel and under the toes.
        this.noise({ length: 0.13, frequency: 2300 * vary, q: 0.9, volume: volume * 0.7, attack: 0.02 });
        setTimeout(() => this.noise({ length: 0.08, frequency: 3400, q: 1.4, volume: volume * 0.35 }), 70);
      }
      if (surface === 'earth') this.noise({ length: 0.14, frequency: 3100, q: 0.5, volume: volume * 0.22 });
    },
    rung: () => {
      this.noise({ length: 0.06, frequency: 1900, q: 4, volume: 0.06 });
      this.tone({ from: 330, to: 250, length: 0.07, volume: 0.04, type: 'triangle' });
    },
    jump: () => this.noise({ length: 0.16, frequency: 700, q: 0.8, volume: 0.07 }),
    land: () => {
      this.noise({ length: 0.14, frequency: 420, volume: 0.2 });
      this.tone({ from: 90, to: 38, length: 0.16, volume: 0.22 });
    },
    grab: () => this.noise({ length: 0.1, frequency: 1300, q: 1.5, volume: 0.14 }),
    light: () => this.tone({ from: 1900, length: 0.03, volume: 0.05, type: 'square' }),
    pickup: () => {
      this.tone({ from: 660, length: 0.18, volume: 0.09, type: 'triangle' });
      this.tone({ from: 990, length: 0.35, volume: 0.09, type: 'triangle', delay: 0.1 });
    },
    denied: () => {
      this.tone({ from: 190, to: 160, length: 0.12, volume: 0.1, type: 'square' });
      this.tone({ from: 150, to: 120, length: 0.18, volume: 0.1, type: 'square', delay: 0.13 });
    },
    /** Someone breathes in right next to her ear, and is gone. */
    watcher: (_, pan) => {
      this.whisper({ length: 0.9, volume: 0.16, pan });
      this.tone({ from: 98, to: 46, length: 1.3, volume: 0.14, type: 'sawtooth', pan, attack: 0.25 });
    },
    /** A loose board under a slow step. */
    creak: (_, pan) => {
      const from = 190 + Math.random() * 120;
      this.tone({ from, to: from * 1.5, length: 0.2, volume: 0.022, type: 'sawtooth', pan, attack: 0.05 });
      this.noise({ length: 0.16, frequency: 620, q: 9, volume: 0.1, pan });
    },
    /** Wood and leather pressing the snow. Heavier and slower than her steps. */
    snowshoe: (_, pan) => {
      this.noise({ length: 0.26, frequency: 820, q: 0.8, volume: 0.15, pan, attack: 0.04 });
      this.noise({ length: 0.08, frequency: 340, q: 9, volume: 0.12, pan });
      this.tone({ from: 70, to: 40, length: 0.14, volume: 0.12, pan });
    },
    /** The mountain takes a breath before each gust. */
    howl: () => {
      for (const [from, to] of [
        [210, 420],
        [318, 628],
      ])
        this.tone({ from, to, length: 2, volume: 0.045, type: 'triangle', attack: 1.3 });
    },
    gust: () => this.noise({ length: 4, frequency: 700, q: 0.5, volume: 0.22, attack: 0.6 }),
    freezing: () => {
      for (let i = 0; i < 6; i++)
        this.tone({ from: 1400 + i * 310, length: 0.35, volume: 0.02, type: 'triangle', delay: i * 0.06 });
      this.effects.gasp();
    },
    mailbox: (_, pan) => {
      this.noise({ length: 0.12, frequency: 1800, q: 8, volume: 0.25, pan });
      for (const delay of [0.16, 0.3])
        this.tone({ from: 640, to: 610, length: 0.5, volume: 0.1, type: 'square', pan, delay });
    },
    avalanche: () => {
      this.noise({ length: 6, frequency: 110, q: 0.4, volume: 0.6, type: 'lowpass', attack: 0.8 });
      this.noise({ length: 3, frequency: 900, q: 0.4, volume: 0.16, attack: 0.4 });
      this.tone({ from: 48, to: 30, length: 5, volume: 0.35, attack: 0.4 });
    },
    crunch: (_, pan) => {
      for (const delay of [0, 45, 100])
        setTimeout(
          () => this.noise({ length: 0.09, frequency: 4200 + Math.random() * 2600, q: 3, volume: 0.16, pan }),
          delay,
        );
    },
    /** The keys on her belt. They tell how close she is. */
    keys: (_, pan) => {
      for (const delay of [0, 0.05, 0.11])
        this.tone({
          from: 2300 + Math.random() * 1700,
          length: 0.12,
          volume: 0.02,
          type: 'triangle',
          pan,
          delay,
        });
      this.tone({ from: 110, to: 60, length: 0.08, volume: 0.07, pan });
    },
    hinge: (_, pan) => {
      const filter = this.noise({ length: 0.5, frequency: 520, q: 16, volume: 0.3, pan });
      filter.frequency.linearRampToValueAtTime(880, this.context.currentTime + 0.45);
    },
    strike: (_, pan) => {
      for (const delay of [0, 1, 2]) {
        this.tone({ from: 196, to: 194, length: 1.9, volume: 0.16, pan, delay, attack: 0.004 });
        this.tone({ from: 523, to: 520, length: 1.1, volume: 0.06, pan, delay, attack: 0.004 });
      }
    },
    midnight: () => {
      for (let i = 0; i < 12; i++) {
        this.tone({ from: 98, to: 97, length: 2.4, volume: 0.2, delay: i * 1.35, attack: 0.004 });
        this.tone({ from: 277, to: 275, length: 1.6, volume: 0.07, delay: i * 1.35, attack: 0.004 });
      }
    },
    thunder: () => {
      this.noise({ length: 3.2, frequency: 120, q: 0.4, volume: 0.4, type: 'lowpass', attack: 0.15 });
      this.noise({ length: 1.4, frequency: 260, q: 0.5, volume: 0.16, type: 'lowpass', attack: 0.05 });
    },
    /** A slow waltz, a little out of tune. Original, and as long as the record. */
    record: (_, pan) => {
      const bass = [110, 98, 87.3, 82.4, 110, 98, 82.4, 110];
      const melody = [440, 523, 494, 392, 440, 349, 330, 415, 440, 392, 349, 330, 294, 330, 415, 440];
      const beat = 0.52;
      const voice = { type: 'triangle', pan };
      for (let bar = 0; bar < 10; bar++) {
        const t = bar * beat * 3;
        this.tone({ ...voice, from: bass[bar % 8], length: 0.6, volume: 0.07, delay: t });
        for (const i of [1, 2])
          this.tone({ ...voice, from: bass[bar % 8] * 3, length: 0.25, volume: 0.025, delay: t + i * beat });
        for (const i of [0, 1]) {
          const from = melody[(bar * 2 + i) % 16] * 1.007;
          this.tone({
            ...voice,
            from,
            to: from * 0.985,
            length: 0.95,
            volume: 0.06,
            delay: t + i * beat * 1.5,
          });
        }
      }
      this.noise({ length: 15.5, frequency: 3200, q: 0.5, volume: 0.02, pan });
    },
    /** Two hoarse calls and the wings. */
    crow: (_, pan) => {
      for (const delay of [0, 0.3]) {
        const pitch = 560 + Math.random() * 90;
        this.tone({ from: pitch, to: 390, length: 0.2, volume: 0.05, type: 'sawtooth', pan, delay });
        this.tone({ from: pitch * 1.52, to: 600, length: 0.17, volume: 0.03, type: 'square', pan, delay });
      }
      for (let i = 0; i < 7; i++)
        setTimeout(() => this.noise({ length: 0.07, frequency: 520, q: 1, volume: 0.1, pan }), 60 + i * 115);
    },
    /** A chalk scrape with a distant bell. */
    mark: (_, pan) => {
      this.noise({ length: 0.22, frequency: 4200, q: 3, volume: 0.05, pan });
      this.tone({ from: 740, to: 733, length: 1.4, volume: 0.035, pan, delay: 0.08 });
      this.tone({ from: 1108, to: 1100, length: 0.9, volume: 0.015, pan, delay: 0.08 });
    },
    /** Stone dragged over stone. */
    scrape: (_, pan) => {
      this.noise({ length: 0.3, frequency: 210 + Math.random() * 90, q: 2.5, volume: 0.3, pan });
      this.noise({ length: 0.12, frequency: 2600, q: 6, volume: 0.03, pan });
    },
    ratchet: () => {
      this.noise({ length: 0.05, frequency: 1700, q: 5, volume: 0.2 });
      this.tone({ from: 240, to: 170, length: 0.09, volume: 0.09, type: 'square' });
    },
    candles: (_, pan) => {
      this.noise({ length: 0.5, frequency: 2900, q: 0.8, volume: 0.07, pan });
      this.tone({ from: 392, to: 390, length: 1.4, volume: 0.03, type: 'triangle', pan });
    },
    splash: () => {
      this.noise({ length: 0.7, frequency: 700, q: 0.6, volume: 0.35, type: 'lowpass' });
      this.tone({ from: 170, to: 60, length: 0.4, volume: 0.15 });
    },
    bell: () => {
      for (const delay of [0, 2.4, 4.8]) {
        for (const [from, volume] of [
          [98, 0.2],
          [196, 0.12],
          [247, 0.07],
          [415, 0.04],
        ]) {
          this.tone({ from, to: from * 0.99, length: 4, volume, delay, attack: 0.005 });
        }
      }
    },
    paper: () => {
      this.noise({ length: 0.22, frequency: 3800, q: 0.7, volume: 0.07 });
      this.noise({ length: 0.12, frequency: 5200, q: 0.8, volume: 0.05 });
    },
    message: () => {
      for (const delay of [0, 0.22]) {
        this.tone({ from: 62, to: 60, length: 0.17, volume: 0.2, type: 'square', delay });
      }
      this.tone({ from: 1320, length: 0.1, volume: 0.04, delay: 0.02 });
    },
    gate: () => {
      const hinge = this.noise({ length: 2.1, frequency: 240, q: 3, volume: 0.22 });
      hinge.frequency.linearRampToValueAtTime(520, this.context.currentTime + 2);
      this.tone({ from: 70, to: 88, length: 2.1, volume: 0.14, type: 'sawtooth' });
      this.tone({ from: 310, to: 560, length: 1.6, volume: 0.03, type: 'sawtooth' });
    },
    lampOn: () => {
      this.tone({ from: 110, to: 118, length: 0.5, volume: 0.07, type: 'sawtooth' });
      this.noise({ length: 0.05, frequency: 2600, q: 3, volume: 0.12 });
    },
    lampOut: (_, pan) => {
      this.tone({ from: 760, to: 120, length: 0.5, volume: 0.06, type: 'triangle', pan });
      this.noise({ length: 0.35, frequency: 1200, q: 0.7, volume: 0.08, type: 'lowpass', pan });
    },
    noticed: (_, pan) => {
      this.tone({ from: 220, to: 155, length: 0.9, volume: 0.11, type: 'sawtooth', pan });
      this.tone({ from: 233, to: 165, length: 0.9, volume: 0.1, type: 'sawtooth', pan });
    },
    spotted: (_, pan) => {
      for (const from of [466, 494, 523, 740]) {
        this.tone({ from, to: from * 1.03, length: 1.1, volume: 0.07, type: 'sawtooth', pan, attack: 0.005 });
      }
      this.tone({ from: 70, to: 35, length: 0.9, volume: 0.35 });
    },
    stare: () => {
      for (const from of [92, 97.5, 138]) {
        this.tone({
          from,
          to: from * 0.97,
          length: 2,
          volume: 0.12,
          type: 'sawtooth',
          pan: -0.4,
          attack: 0.5,
        });
      }
    },
    gasp: () => {
      this.noise({ length: 0.4, frequency: 1500, q: 0.9, volume: 0.22 });
      setTimeout(() => this.noise({ length: 0.5, frequency: 1100, q: 0.9, volume: 0.18 }), 430);
    },
    faint: (cause) => {
      if (cause === 'caught') this.scream();
      this.tone({ from: 130, to: 30, length: 1.8, volume: 0.3, type: 'sawtooth' });
      this.noise({ length: 1.2, frequency: 500, q: 0.6, volume: 0.25, type: 'lowpass' });
    },
    checkpoint: () => this.tone({ from: 523, length: 0.3, volume: 0.025 }),
    ending: () => {
      this.noise({ length: 0.6, frequency: 180, q: 2, volume: 0.5 });
      this.tone({ from: 58, to: 40, length: 3, volume: 0.4 });
      [220, 261.6, 329.6].forEach((from, i) =>
        this.tone({ from, length: 4, volume: 0.04, type: 'triangle', attack: 1.2, delay: 0.8 + i * 0.2 }),
      );
    },
  };

  // ------------------------------------------------------------------ continuous layers

  /** On the title and in the menu only the music and the place go on. */
  idle(place) {
    if (!this.context) return;
    this.setPlace(place);
    this.music.update(place, 0);
    this.crickets.update(place, 0);
    this.drone.gain.setTargetAtTime(0.03, this.context.currentTime, 0.3);
  }

  /** Wind, drone, heartbeat and the Snuffer's bell follow what is happening. */
  update(dt, game) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const { heroine, threatDistance } = game;
    this.setPlace(game.level.scenery.bed);
    this.output = this.ambience;
    this.updatePlace(dt, game);
    this.output = this.master;
    const fear = clamp(1 - threatDistance / 2600, 0, 1);
    // The ending has its own chord.
    this.music.update(this.place, game.isEnding ? 1 : fear);
    this.crickets.update(this.place, fear);
    this.drone.gain.setTargetAtTime(0.03 + fear * 0.09, now, 0.3);
    const isHigh = heroine.y < -1240;
    this.wind.gain.setTargetAtTime((isHigh ? 0.1 : 0.05) + 0.22 * (game.gust ?? 0), now, 0.4);
    if (game.avalancheX && !game.isEnding && (this.rumbleTimer = (this.rumbleTimer ?? 0) - dt) <= 0) {
      this.rumbleTimer = 0.5;
      this.noise({
        length: 0.9,
        frequency: 95,
        q: 0.5,
        volume: 0.1 + fear * 0.3,
        type: 'lowpass',
        attack: 0.2,
      });
    }
    if (game.isEnding) return;

    // Something far away, more often while nothing is after her, so it never hides what she has to hear.
    if ((this.distantTimer -= dt) <= 0) {
      this.distantTimer = fear > 0.5 ? 6 : 22 + Math.random() * 26;
      const side = Math.random() < 0.5 ? -1 : 1;
      if (fear <= 0.5) this.night.play(this.place, side * (0.35 + Math.random() * 0.6));
    }
    // In the dark she can hear her own breath.
    if (game.level.isDark(heroine.x, heroine.y) && !heroine.holdingBreath && (this.breathTimer -= dt) <= 0) {
      this.breathTimer = 2.9 - fear * 1.3;
      this.noise({ length: 0.55, frequency: 1250, q: 1.1, volume: 0.02 + fear * 0.035 });
      setTimeout(() => this.noise({ length: 0.7, frequency: 780, q: 1.1, volume: 0.018 + fear * 0.03 }), 900);
    }

    if (fear > 0.05 && (this.heartbeatTimer -= dt) <= 0) {
      this.heartbeatTimer = 1.05 - fear * 0.6;
      this.tone({ from: 58, to: 40, length: 0.13, volume: 0.16 + fear * 0.3 });
      this.tone({ from: 52, to: 36, length: 0.12, volume: 0.1 + fear * 0.22, delay: 0.17 });
    }

    const nearest = game.snuffers.reduce(
      (best, s) => (!best || Math.abs(s.x - heroine.x) < Math.abs(best.x - heroine.x) ? s : best),
      null,
    );
    if (!nearest) return;
    const hunting = nearest.state === 'hunt' || nearest.state === 'rush';

    // The bell on his pole tells which side he is coming from.
    if (threatDistance < 3200 && (this.bellTimer -= dt) <= 0) {
      this.bellTimer = hunting ? 0.32 : 1.5 + Math.random() * 0.5;
      const pan = clamp((nearest.x - heroine.x) / 1600, -1, 1);
      const volume = 0.05 * (1 - threatDistance / 3200);
      this.tone({ from: 1870, to: 1860, length: 0.9, volume, pan, attack: 0.002 });
      this.tone({ from: 2790, to: 2780, length: 0.6, volume: volume * 0.5, pan, attack: 0.002 });
    }
    if (hunting && (this.chaseTimer -= dt) <= 0) {
      this.chaseTimer = 0.215;
      const pitch = 41 * (Math.random() < 0.2 ? 1.5 : 1);
      this.tone({ from: pitch, to: 39, length: 0.19, volume: 0.26, type: 'sawtooth' });
      this.noise({ length: 0.04, frequency: 6000, volume: 0.03, type: 'highpass' });
    }
  }
}
