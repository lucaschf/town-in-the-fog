/**
 * The far away sounds of each place: an owl, wolves, somebody crying. Nothing in the game causes them and they
 * mean no danger. Like every other sound they are synthesized.
 *
 * Distance is what makes them work. They go through `far`: the high sounds are lost on the way, and most of
 * what is left is echo.
 */

const between = (from, to) => from + Math.random() * (to - from);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * Brings all of them to about the same loudness, measured on recordings: just under the wind, so they are noticed
 * and never startle. They used to be as loud as a scream, and it broke the mood.
 */
const LEVELS = {
  owl: 0.18,
  wolf: 0.4,
  pack: 0.28,
  raven: 0.32,
  dog: 0.35,
  sobbing: 0.56,
  laugh: 0.96,
  lullaby: 0.44,
  whistle: 0.22,
  steps: 0.67,
  toll: 0.35,
  letterBell: 0.45,
  musicBox: 0.23,
  piano: 0.52,
  branch: 0.56,
  door: 0.35,
  sign: 0.76,
  siren: 0.51,
  iceGroan: 0.2,
  rumble: 0.67,
};

export class Night {
  /**
   * @param {BaseAudioContext} context
   * @param {AudioNode} dry where the direct sound goes
   * @param {AudioNode} echo the echo of the place
   */
  constructor(context, dry, echo) {
    this.context = context;
    this.dry = dry;
    this.echo = echo;
    const length = context.sampleRate * 3;
    this.noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    const samples = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
    /** What was heard last, so nothing comes twice in a row. */
    this.last = null;
  }

  /** Plays something that belongs to the place. */
  play(place, pan) {
    const sounds = this.places[place] ?? this.places.street;
    this.last = pick(sounds.filter((name) => name !== this.last));
    this[this.last](this.far({ pan, level: LEVELS[this.last] ?? 1 }));
  }

  places = {
    street: ['dog', 'door', 'whistle', 'sign', 'siren', 'laugh'],
    graves: ['owl', 'owl', 'raven', 'sobbing', 'toll', 'branch', 'wolf'],
    house: ['musicBox', 'steps', 'lullaby', 'door', 'piano', 'sobbing'],
    mountain: ['wolf', 'pack', 'iceGroan', 'owl', 'letterBell', 'rumble'],
    laboratory: ['iceGroan', 'steps', 'door', 'sobbing', 'lullaby', 'rumble', 'sign'],
  };

  // ------------------------------------------------------------------ building blocks

  /** Where a far sound goes in. `muffle` is the highest frequency that gets here. */
  far({ pan = 0, muffle = 1250, level = 1 } = {}) {
    const { context } = this;
    const input = context.createGain();
    const air = context.createBiquadFilter();
    air.type = 'lowpass';
    air.frequency.value = muffle;
    air.Q.value = 0.2;
    const side = context.createStereoPanner();
    side.pan.value = pan;
    const direct = context.createGain();
    direct.gain.value = 0.55 * level;
    const wet = context.createGain();
    wet.gain.value = 1.5 * level;
    input.connect(air).connect(side);
    side.connect(direct).connect(this.dry);
    side.connect(wet).connect(this.echo);
    return input;
  }

  /** Follows a list of [seconds, value] points with a smooth line. */
  shape(param, points, start) {
    param.setValueAtTime(points[0][1], start + points[0][0]);
    for (const [t, value] of points.slice(1)) param.linearRampToValueAtTime(value, start + t);
  }

  /**
   * A throat: a buzzing source through the hollows of a mouth.
   * @param {{out:AudioNode, at?:number, pitch:number[][], loud:number[][], mouth?:number[][], type?:string,
   *   tremble?:number, rate?:number, breath?:number}} sound `pitch` and `loud` are [seconds, value] points, `mouth`
   *   a list of [frequency, sharpness, level], `tremble` how much the pitch shakes, in parts of it
   */
  throat({ out, at = 0, pitch, loud, mouth, type = 'sawtooth', tremble = 0, rate = 5.5, breath = 0 }) {
    const { context } = this;
    const start = context.currentTime + at;
    const end = start + loud.at(-1)[0] + 0.05;
    const level = context.createGain();
    this.shape(level.gain, loud, start);
    level.connect(out);
    const source = context.createOscillator();
    source.type = type;
    this.shape(source.frequency, pitch, start);
    if (tremble) {
      const shake = context.createOscillator();
      shake.frequency.value = rate;
      const depth = context.createGain();
      depth.gain.value = pitch[0][1] * tremble;
      shake.connect(depth).connect(source.frequency);
      shake.start(start);
      shake.stop(end);
    }
    const sources = [source];
    if (breath) {
      const air = context.createBufferSource();
      air.buffer = this.noiseBuffer;
      air.loop = true;
      const amount = context.createGain();
      amount.gain.value = breath;
      air.connect(amount);
      sources.push(amount);
      air.start(start, Math.random() * 2);
      air.stop(end);
    }
    for (const node of sources) {
      if (!mouth) node.connect(level);
      else
        for (const [frequency, sharpness, amount] of mouth) {
          const hollow = context.createBiquadFilter();
          hollow.type = 'bandpass';
          hollow.frequency.value = frequency;
          hollow.Q.value = sharpness;
          const part = context.createGain();
          part.gain.value = amount;
          node.connect(hollow).connect(part).connect(level);
        }
    }
    source.start(start);
    source.stop(end);
  }

  /** Something struck: a bell, a music box, a string. `parts` are [times the pitch, level, seconds]. */
  struck({ out, at = 0, pitch, parts, volume }) {
    const { context } = this;
    const start = context.currentTime + at;
    for (const [ratio, level, seconds] of parts) {
      const source = context.createOscillator();
      source.frequency.value = pitch * ratio;
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(volume * level, start + 0.004);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
      source.connect(envelope).connect(out);
      source.start(start);
      source.stop(start + seconds + 0.05);
    }
  }

  /** Filtered noise whose colour moves: wood, ice, metal, earth. */
  scrape({ out, at = 0, colour, loud, sharpness = 6, type = 'bandpass' }) {
    const { context } = this;
    const start = context.currentTime + at;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = sharpness;
    this.shape(filter.frequency, colour, start);
    const level = context.createGain();
    this.shape(level.gain, loud, start);
    source.connect(filter).connect(level).connect(out);
    source.start(start, Math.random() * 2);
    source.stop(start + loud.at(-1)[0] + 0.05);
  }

  // ------------------------------------------------------------------ animals

  /** A tawny owl: one long hoot, silence, a short one and then the long trembling call. */
  owl(out) {
    const pitch = between(350, 400);
    const hoot = (at, length, loud, tremble = 0.006) => {
      const call = (type, times, volume) =>
        this.throat({
          out,
          at,
          type,
          tremble,
          rate: tremble > 0.02 ? 13 : 6,
          pitch: [
            [0, pitch * 0.9 * times],
            [0.09, pitch * 1.04 * times],
            [length * 0.6, pitch * times],
            [length, pitch * 0.86 * times],
          ],
          loud: [
            [0, 0],
            [0.08, loud * volume],
            [length * 0.65, loud * volume * 0.85],
            [length, 0],
          ],
          breath: type === 'sine' && times === 1 ? 0.012 : 0,
        });
      call('sine', 1, 1);
      call('sine', 2, 0.1);
      call('sine', 3, 0.05);
    };
    hoot(0, 0.75, 0.3);
    if (Math.random() < 0.75) {
      hoot(2.3, 0.16, 0.16);
      hoot(2.75, 1.5, 0.3, 0.035);
    }
  }

  /** One wolf: up, a long held note that bends, and down. */
  wolf(out, { at = 0, pitch = between(330, 400), volume = 0.3, length = between(3.4, 4.6) } = {}) {
    this.throat({
      out,
      at,
      tremble: 0.009,
      rate: 5,
      pitch: [
        [0, pitch * 0.55],
        [0.45, pitch * 1.06],
        [0.9, pitch * 1.12],
        [length * 0.55, pitch],
        [length * 0.8, pitch * 0.93],
        [length, pitch * 0.56],
      ],
      loud: [
        [0, 0],
        [0.5, volume * 0.8],
        [length * 0.5, volume],
        [length * 0.8, volume * 0.55],
        [length, 0],
      ],
      mouth: [
        [420, 3, 1],
        [840, 5, 0.35],
        [1300, 6, 0.12],
      ],
      breath: 0.05,
    });
  }

  /** Others answer, each a little off the note of the one before. */
  pack(out) {
    this.wolf(out);
    this.wolf(out, { at: 1.6, pitch: between(400, 470), volume: 0.2 });
    this.wolf(out, { at: 2.7, pitch: between(280, 320), volume: 0.17 });
    if (Math.random() < 0.5) this.wolf(out, { at: 4.1, pitch: between(470, 540), volume: 0.12, length: 2.6 });
  }

  raven(out) {
    const caws = Math.floor(between(2, 5));
    for (let i = 0; i < caws; i++) {
      const pitch = between(230, 265);
      this.throat({
        out,
        at: i * between(0.42, 0.5),
        tremble: 0.16,
        rate: 62,
        pitch: [
          [0, pitch],
          [0.1, pitch * 1.18],
          [0.3, pitch * 0.82],
        ],
        loud: [
          [0, 0],
          [0.03, 0.5],
          [0.2, 0.4],
          [0.32, 0],
        ],
        mouth: [
          [900, 4, 1],
          [1500, 5, 0.8],
          [2400, 5, 0.4],
        ],
        breath: 0.4,
      });
    }
  }

  /** A dog a few streets away. It stops all at once. */
  dog(out) {
    const barks = Math.floor(between(3, 8));
    let at = 0;
    for (let i = 0; i < barks; i++) {
      const pitch = between(250, 290);
      this.throat({
        out,
        at,
        pitch: [
          [0, pitch * 1.4],
          [0.05, pitch * 1.6],
          [0.16, pitch * 0.8],
        ],
        loud: [
          [0, 0],
          [0.015, 0.6],
          [0.09, 0.4],
          [0.17, 0],
        ],
        mouth: [
          [550, 3, 1],
          [1100, 4, 0.7],
          [1900, 5, 0.25],
        ],
        breath: 0.35,
      });
      at += Math.random() < 0.3 ? between(0.7, 1.1) : between(0.26, 0.36);
    }
  }

  // ------------------------------------------------------------------ people

  /** A woman crying: short breaths in, and sobs that fall. */
  sobbing(out) {
    let at = 0;
    for (let phrase = 0; phrase < 2; phrase++) {
      const sobs = Math.floor(between(3, 6));
      let pitch = between(400, 450);
      for (let i = 0; i < sobs; i++) {
        const length = i === sobs - 1 ? between(0.9, 1.3) : between(0.2, 0.32);
        this.throat({
          out,
          at,
          tremble: 0.035,
          rate: 7,
          pitch: [
            [0, pitch],
            [0.06, pitch * 1.1],
            [length, pitch * 0.74],
          ],
          loud: [
            [0, 0],
            [0.05, 0.26],
            [length * 0.5, 0.18],
            [length, 0],
          ],
          mouth: [
            [460, 5, 1],
            [980, 7, 0.5],
            [2700, 8, 0.12],
          ],
          breath: 0.25,
        });
        at += length + 0.07;
        pitch *= 0.95;
      }
      this.scrape({
        out,
        at: at + 0.15,
        colour: [
          [0, 1100],
          [0.5, 1900],
        ],
        loud: [
          [0, 0],
          [0.3, 0.09],
          [0.5, 0],
        ],
        sharpness: 2,
      });
      at += between(1, 1.5);
    }
  }

  /** A child laughs behind some window. */
  laugh(out) {
    let pitch = between(560, 640);
    for (let i = 0; i < 6; i++) {
      this.throat({
        out,
        at: i * 0.19,
        pitch: [
          [0, pitch * 1.12],
          [0.12, pitch * 0.9],
        ],
        loud: [
          [0, 0],
          [0.025, 0.24 - i * 0.025],
          [0.13, 0],
        ],
        mouth: [
          [800, 5, 1],
          [1350, 6, 0.6],
          [3000, 8, 0.2],
        ],
        breath: 0.3,
      });
      pitch *= i < 2 ? 1.05 : 0.94;
    }
  }

  /** Somebody hums with her mouth closed, always the same five notes. */
  lullaby(out) {
    const notes = [
      [0, 330],
      [0.8, 392],
      [1.6, 349],
      [2.4, 294],
      [3.2, 330],
    ];
    for (const [at, pitch] of notes)
      this.throat({
        out,
        at,
        tremble: 0.012,
        type: 'triangle',
        pitch: [
          [0, pitch * 0.97],
          [0.12, pitch],
          [0.85, pitch * 0.985],
        ],
        loud: [
          [0, 0],
          [0.18, 0.2],
          [0.6, 0.15],
          [0.88, 0],
        ],
        mouth: [
          [320, 2, 1],
          [900, 6, 0.12],
        ],
        breath: 0.04,
      });
  }

  whistle(out) {
    const notes = [
      [0, 740, 0.5],
      [0.55, 880, 0.4],
      [1, 831, 1.5],
    ];
    for (const [at, pitch, length] of notes)
      this.throat({
        out,
        at,
        type: 'sine',
        tremble: 0.01,
        pitch: [
          [0, pitch * 0.94],
          [0.1, pitch],
          [length, pitch * 0.96],
        ],
        loud: [
          [0, 0],
          [0.07, 0.13],
          [length * 0.7, 0.09],
          [length, 0],
        ],
        breath: 0.06,
      });
  }

  steps(out) {
    const count = Math.floor(between(4, 7));
    for (let i = 0; i < count; i++) {
      const at = i * 0.68 + between(0, 0.05);
      this.struck({
        out,
        at,
        pitch: between(62, 70),
        volume: 0.6,
        parts: [
          [1, 1, 0.22],
          [2.3, 0.4, 0.1],
        ],
      });
      if (Math.random() < 0.35) this.creak(out, at + 0.1, 0.5);
    }
  }

  // ------------------------------------------------------------------ things

  /** Church bells have a hum an octave below and a sad minor third. */
  toll(out) {
    const count = pick([1, 2, 3]);
    for (let i = 0; i < count; i++)
      this.struck({
        out,
        at: i * 3.1,
        pitch: 196,
        volume: 0.24,
        parts: [
          [0.5, 0.8, 6],
          [1, 1, 4.5],
          [1.19, 0.7, 3.4],
          [1.5, 0.4, 2.6],
          [2, 0.6, 2],
          [2.74, 0.3, 1.1],
          [4.1, 0.16, 0.6],
        ],
      });
  }

  letterBell(out) {
    for (const at of [0, 0.22, 0.44, 1.3, 1.52])
      this.struck({
        out,
        at,
        pitch: 1180,
        volume: 0.11,
        parts: [
          [1, 1, 1.1],
          [2.4, 0.5, 0.6],
          [4.2, 0.2, 0.3],
        ],
      });
  }

  /** It plays a few notes by itself, slower and slower, and one of the teeth is bent. */
  musicBox(out) {
    const tune = [988, 1175, 1319, 1175, 988, 880, 988, 740];
    const count = Math.floor(between(5, 9));
    let at = 0;
    for (let i = 0; i < count; i++) {
      const bent = i % 4 === 2 ? 0.965 : 1.004;
      this.struck({
        out,
        at,
        pitch: tune[i] * bent,
        volume: 0.15,
        parts: [
          [1, 1, 1.6],
          [3.02, 0.25, 0.5],
          [6.3, 0.1, 0.18],
        ],
      });
      at += 0.36 * 1.13 ** i;
    }
  }

  piano(out) {
    const root = pick([65.4, 69.3, 73.4]);
    for (const ratio of [1, 1.06])
      this.struck({
        out,
        at: ratio === 1 ? 0 : between(0.02, 0.9),
        pitch: root * ratio,
        volume: 0.28,
        parts: [
          [1, 1, 5],
          [2.003, 0.6, 3.5],
          [3.01, 0.4, 2.4],
          [4.02, 0.25, 1.6],
          [6.07, 0.1, 0.8],
        ],
      });
  }

  /** Dry wood that gives way little by little: many tiny cracks, closer and closer. */
  creak(out, at = 0, volume = 1) {
    let t = at;
    let gap = between(0.05, 0.07);
    const colour = between(380, 620);
    for (let i = 0; i < 26; i++) {
      this.struck({
        out,
        at: t,
        pitch: colour * (1 + i * 0.012),
        volume: 0.13 * volume * (1 - Math.abs(i - 13) / 15),
        parts: [
          [1, 1, 0.03],
          [2.6, 0.6, 0.018],
        ],
      });
      t += gap;
      gap = Math.max(0.011, gap * 0.91);
    }
  }

  branch(out) {
    this.creak(out, 0, 1.3);
    if (Math.random() < 0.5) return;
    this.scrape({
      out,
      at: 1.05,
      colour: [
        [0, 1400],
        [0.12, 500],
      ],
      loud: [
        [0, 0],
        [0.006, 0.9],
        [0.13, 0],
      ],
      sharpness: 1,
    });
    this.scrape({
      out,
      at: 1.5,
      colour: [
        [0, 700],
        [0.7, 350],
      ],
      loud: [
        [0, 0],
        [0.1, 0.22],
        [0.7, 0],
      ],
      sharpness: 0.6,
    });
  }

  door(out) {
    this.creak(out, 0, 1.2);
    this.creak(out, 0.75, 0.9);
    this.struck({
      out,
      at: 1.9,
      pitch: 72,
      volume: 0.8,
      parts: [
        [1, 1, 0.45],
        [1.7, 0.6, 0.25],
        [3.9, 0.3, 0.09],
      ],
    });
  }

  /** A shop sign swinging on rusty hooks. */
  sign(out) {
    for (const [at, from, to] of [
      [0, 940, 1120],
      [1.1, 1080, 860],
      [2.3, 920, 1060],
    ])
      this.throat({
        out,
        at,
        type: 'square',
        tremble: 0.05,
        rate: 31,
        pitch: [
          [0, from],
          [0.55, to],
        ],
        loud: [
          [0, 0],
          [0.15, 0.1],
          [0.4, 0.07],
          [0.58, 0],
        ],
        mouth: [[1300, 5, 1]],
      });
  }

  /** The old alarm of the town, wound down. */
  siren(out) {
    for (const [ratio, volume] of [
      [1, 0.16],
      [1.19, 0.1],
    ])
      this.throat({
        out,
        pitch: [
          [0, 110 * ratio],
          [2.6, 320 * ratio],
          [3.8, 320 * ratio],
          [7, 95 * ratio],
        ],
        loud: [
          [0, 0],
          [1.8, volume],
          [4.2, volume],
          [7, 0],
        ],
        mouth: [
          [420, 1.5, 1],
          [900, 3, 0.4],
        ],
      });
  }

  /** The river ice settles. It sounds like something alive. */
  iceGroan(out) {
    const pitch = between(140, 190);
    this.throat({
      out,
      type: 'sine',
      tremble: 0.02,
      rate: 3,
      pitch: [
        [0, pitch * 2.2],
        [0.25, pitch * 0.8],
        [1.6, pitch * 0.6],
        [2.4, pitch * 0.9],
      ],
      loud: [
        [0, 0],
        [0.02, 0.5],
        [0.7, 0.26],
        [2.4, 0],
      ],
    });
    for (let i = 0; i < 3; i++)
      this.throat({
        out,
        at: 0.2 + i * between(0.3, 0.6),
        type: 'sine',
        pitch: [
          [0, between(900, 1500)],
          [0.09, between(160, 260)],
        ],
        loud: [
          [0, 0],
          [0.004, 0.22],
          [0.1, 0],
        ],
      });
  }

  rumble(out) {
    this.scrape({
      out,
      type: 'lowpass',
      sharpness: 0.5,
      colour: [
        [0, 70],
        [2, 190],
        [6, 60],
      ],
      loud: [
        [0, 0],
        [1.6, 1.3],
        [3, 0.9],
        [6, 0],
      ],
    });
  }
}
