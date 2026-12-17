/**
 * The music under each place: a slow pad with a few notes on top, far behind everything else. Original, and
 * played live by oscillators, so it never loops the same way.
 *
 * It must never hide a creature, so `update` turns it down as fear grows, and it rests for a while after each
 * time through.
 */

/** How far ahead of the clock bars are written, in seconds. */
const AHEAD = 0.4;
/** The share of the music that is left when a creature is next to her. */
const FRIGHTENED = 0.25;

const hertz = (note) => 440 * 2 ** ((note - 69) / 12);
const between = (from, to) => from + Math.random() * (to - from);

/**
 * `bars` holds the chord of each bar, as MIDI notes. `tunes` are tunes over those bars, one picked each time:
 * [bar, beat, note, beats]. `rest` is how many bars only the last chord's air is left.
 */
const SONGS = {
  /** A piano nobody tuned, in a house somewhere down the street. */
  street: {
    lead: 'piano',
    level: 1,
    beat: 1.05,
    beats: 4,
    rest: 3,
    bars: [
      [45, 57, 60, 64],
      [45, 57, 60, 65],
      [41, 57, 60, 65],
      [40, 56, 59, 64],
      [45, 57, 60, 64],
      [38, 57, 62, 65],
      [40, 56, 62, 64],
      [45, 57, 60, 64],
    ],
    tunes: [
      [
        [0, 1, 76, 1],
        [0, 2, 72, 2],
        [1, 1, 77, 1],
        [1, 2, 76, 2],
        [2, 1, 72, 1],
        [2, 2, 69, 2],
        [3, 0, 71, 1.5],
        [3, 2, 68, 2],
        [4, 1, 76, 1],
        [4, 2, 81, 2],
        [5, 1, 77, 1],
        [5, 2.5, 74, 1.5],
        [6, 0, 71, 2],
        [6, 2, 68, 2],
        [7, 0, 69, 4],
      ],
      [
        [0, 2, 69, 2],
        [1, 2, 70, 2],
        [2, 0, 69, 1],
        [2, 1, 72, 3],
        [3, 2, 71, 2],
        [4, 2, 72, 1],
        [4, 3, 74, 1],
        [5, 0, 77, 3],
        [6, 1, 76, 1],
        [6, 2, 74, 1],
        [6, 3, 71, 1],
        [7, 0, 70, 1],
        [7, 1, 69, 3],
      ],
    ],
  },
  /** A cello at a burial. */
  graves: {
    lead: 'cello',
    level: 1,
    beat: 1.2,
    beats: 4,
    rest: 3,
    bars: [
      [38, 50, 57, 62],
      [38, 50, 58, 62],
      [43, 50, 58, 62],
      [45, 52, 57, 61],
      [46, 50, 53, 62],
      [39, 51, 55, 58],
      [45, 49, 52, 57],
      [38, 50, 53, 57],
    ],
    tunes: [
      [
        [0, 0, 57, 3],
        [0, 3, 58, 1],
        [1, 0, 62, 4],
        [2, 0, 58, 2],
        [2, 2, 55, 2],
        [3, 0, 57, 4],
        [4, 1, 65, 2],
        [4, 3, 62, 1],
        [5, 0, 63, 3],
        [5, 3, 58, 1],
        [6, 0, 61, 4],
        [7, 0, 62, 4],
      ],
      [
        [0, 2, 62, 2],
        [1, 0, 58, 3],
        [2, 0, 55, 4],
        [3, 0, 52, 2],
        [3, 2, 49, 2],
        [4, 0, 50, 3],
        [5, 0, 55, 2],
        [5, 2, 51, 2],
        [6, 0, 52, 3],
        [7, 0, 50, 4],
      ],
    ],
  },
  /** A waltz for a ballroom that has been empty for years. */
  house: {
    lead: 'celesta',
    level: 1,
    beat: 0.78,
    beats: 3,
    rest: 6,
    bars: [
      [43, 58, 62],
      [43, 58, 63],
      [39, 58, 63],
      [42, 57, 60],
      [43, 58, 62],
      [36, 60, 63],
      [38, 57, 60],
      [43, 58, 62],
    ],
    tunes: [
      [
        [0, 0, 79, 2],
        [0, 2, 82, 1],
        [1, 0, 81, 2],
        [1, 2, 79, 1],
        [2, 0, 75, 3],
        [3, 0, 74, 2],
        [3, 2, 72, 1],
        [4, 0, 79, 1],
        [4, 1, 82, 1],
        [4, 2, 86, 1],
        [5, 0, 84, 3],
        [6, 0, 81, 1],
        [6, 1, 78, 1],
        [6, 2, 74, 1],
        [7, 0, 79, 3],
      ],
      [
        [0, 0, 74, 3],
        [1, 1, 75, 1],
        [1, 2, 74, 1],
        [2, 0, 70, 3],
        [3, 1, 69, 1],
        [3, 2, 72, 1],
        [4, 0, 74, 2],
        [4, 2, 79, 1],
        [5, 0, 80, 3],
        [6, 0, 78, 3],
        [7, 0, 79, 3],
      ],
    ],
  },
  /** A cello very far down, with the same five notes the piano of the town began with. */
  laboratory: {
    lead: 'cello',
    level: 0.9,
    beat: 1.3,
    beats: 4,
    rest: 3,
    bars: [
      [33, 45, 52],
      [33, 45, 53],
      [34, 46, 53],
      [33, 45, 52],
      [38, 45, 53],
      [34, 46, 50],
      [40, 47, 56],
      [33, 45, 52],
    ],
    tunes: [
      [
        [0, 1, 64, 1],
        [0, 2, 60, 2],
        [1, 1, 65, 1],
        [1, 2, 64, 2],
        [2, 0, 58, 4],
        [3, 1, 57, 3],
        [4, 0, 62, 2],
        [4, 2, 60, 2],
        [5, 0, 58, 4],
        [6, 0, 56, 4],
        [7, 0, 57, 4],
      ],
      [
        [0, 2, 57, 2],
        [1, 2, 58, 2],
        [2, 1, 62, 3],
        [3, 0, 60, 4],
        [5, 1, 53, 3],
        [6, 1, 52, 3],
        [7, 0, 45, 4],
      ],
    ],
  },
  /** Wet fingers on the rims of glasses, and a lot of cold air between the notes. */
  mountain: {
    lead: 'glass',
    level: 1,
    beat: 1.35,
    beats: 4,
    rest: 2,
    bars: [
      [40, 52, 59],
      [41, 53, 60],
      [40, 52, 59],
      [38, 50, 57],
      [45, 52, 60],
      [41, 53, 57],
      [40, 52, 59],
      [40, 52, 59],
    ],
    tunes: [
      [
        [0, 1, 76, 3],
        [1, 2, 77, 2],
        [2, 0, 71, 4],
        [3, 2, 74, 2],
        [4, 0, 72, 3],
        [5, 1, 69, 3],
        [6, 0, 71, 4],
      ],
      [
        [0, 2, 83, 2],
        [1, 1, 81, 3],
        [2, 2, 79, 2],
        [4, 0, 76, 2],
        [4, 2, 77, 2],
        [5, 1, 72, 3],
        [6, 1, 71, 3],
      ],
    ],
  },
};

export class Music {
  /**
   * @param {BaseAudioContext} context
   * @param {AudioNode} output
   */
  constructor(context, output) {
    this.context = context;
    this.fader = context.createGain();
    this.fader.gain.value = 0;
    this.fader.connect(output);
    this.song = null;
  }

  /**
   * @param {string} place the `bed` of the level
   * @param {number} fear from 0 to 1
   */
  update(place, fear) {
    const now = this.context.currentTime;
    if (this.song !== SONGS[place]) this.change(SONGS[place]);
    // It leaves fast and comes back slowly.
    const loud = this.song.level * (1 - (1 - FRIGHTENED) * Math.min(1, fear * 1.6));
    const isLeaving = loud < this.loud;
    this.loud = loud;
    this.fader.gain.setTargetAtTime(loud, now, isLeaving ? 0.5 : 2.5);

    // After a pause the bars that were missed are skipped.
    if (this.nextBar < now) this.nextBar = now + 0.05;
    if (this.nextBar < now + AHEAD) this.writeBar();
  }

  change(song) {
    const now = this.context.currentTime;
    // The old tune goes with its own bus, so its last notes do not play over the new place.
    this.bus?.gain.setTargetAtTime(0, now, 0.3);
    this.bus = this.context.createGain();
    this.bus.connect(this.fader);
    this.song = song;
    this.loud = 0;
    this.bar = 0;
    this.nextBar = now + 2;
  }

  writeBar() {
    const { song, bar } = this;
    const start = this.nextBar;
    const length = song.beat * song.beats;
    this.nextBar += length;
    this.bar = (bar + 1) % (song.bars.length + song.rest);
    const chord = song.bars[bar];
    if (!chord) return;
    if (bar === 0) this.tune = song.tunes[Math.floor(Math.random() * song.tunes.length)];

    const isLast = bar === song.bars.length - 1;
    for (const note of chord) this.pad(note, start, length * (isLast ? 1.8 : 1));
    for (const [at, beat, note, beats] of this.tune) {
      if (at !== bar) continue;
      // Nobody plays exactly on the beat.
      this[song.lead](hertz(note), start + beat * song.beat + between(0, 0.05), beats * song.beat);
    }
  }

  // ------------------------------------------------------------------ instruments

  /** One partial with its own envelope. `sustain` keeps it up until the end, otherwise it dies away. */
  partial({ type = 'sine', frequency, start, length, volume, attack, sustain = false, output = this.bus }) {
    const oscillator = this.context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    const envelope = this.context.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + attack);
    if (sustain) {
      envelope.gain.setValueAtTime(volume, Math.max(start + attack, start + length * 0.7));
      envelope.gain.linearRampToValueAtTime(0, start + length);
    } else envelope.gain.exponentialRampToValueAtTime(0.00001, start + length);
    oscillator.connect(envelope).connect(output);
    oscillator.start(start);
    oscillator.stop(start + length + 0.05);
    return oscillator;
  }

  filter(frequency, output = this.bus) {
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    filter.Q.value = 0.3;
    filter.connect(output);
    return filter;
  }

  /** Two voices that do not quite agree, swelling across the bar into the next one. */
  pad(note, start, length) {
    const output = this.filter(620);
    for (const detune of [-5, 6])
      this.partial({
        type: 'sawtooth',
        frequency: hertz(note + detune / 100),
        start,
        length: length * 1.4,
        volume: note < 48 ? 0.008 : 0.0055,
        attack: length * 0.45,
        sustain: true,
        output,
      });
  }

  piano(frequency, start, length) {
    const ring = length + 2.5;
    // The strings of one key have drifted apart.
    for (const drift of [0.9975, 1.0025])
      for (const [partial, volume, fade] of [
        [1, 0.016, 1],
        [2.002, 0.007, 0.6],
        [3.006, 0.003, 0.4],
        [5.02, 0.001, 0.2],
      ])
        this.partial({
          frequency: frequency * partial * drift,
          start,
          length: ring * fade,
          volume,
          attack: 0.008,
        });
  }

  celesta(frequency, start, length) {
    for (const [partial, volume, fade] of [
      [1, 0.016, 1],
      [4, 0.0035, 0.35],
      [10.1, 0.0008, 0.08],
    ])
      this.partial({
        frequency: frequency * partial * 0.994,
        start,
        length: (length + 1.8) * fade,
        volume,
        attack: 0.004,
      });
  }

  cello(frequency, start, length) {
    const { context } = this;
    const string = this.partial({
      type: 'sawtooth',
      frequency,
      start,
      length: length * 1.12,
      volume: 0.026,
      attack: Math.min(0.7, length * 0.3),
      sustain: true,
      output: this.filter(1000),
    });
    // The finger slides in, then starts to tremble.
    string.frequency.setValueAtTime(frequency * 0.985, start);
    string.frequency.linearRampToValueAtTime(frequency, start + 0.25);
    const tremble = context.createOscillator();
    tremble.frequency.value = between(4.6, 5.4);
    const depth = context.createGain();
    depth.gain.setValueAtTime(0, start + 0.4);
    depth.gain.linearRampToValueAtTime(frequency * 0.005, start + 1.3);
    tremble.connect(depth).connect(string.frequency);
    tremble.start(start);
    tremble.stop(start + length * 1.12 + 0.05);
  }

  glass(frequency, start, length) {
    for (const [partial, volume] of [
      [1, 0.011],
      [1.004, 0.009],
      [2.76, 0.0016],
    ])
      this.partial({
        frequency: frequency * partial,
        start,
        length: length * 1.5,
        volume,
        attack: length * 0.5,
        sustain: true,
      });
  }
}
