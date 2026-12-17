/** The sounds of the game events, each one made of a few tones and bursts of noise. */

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
  water: [620, 0.7, 1, 0.4],
};

/** @param {import('./audio.js').GameAudio} audio */
export function createEffects(audio) {
  const effects = {
    step: ({ gait, surface }) => {
      const running = gait === 'run';
      const [frequency, q, loud, body] = GROUNDS[surface];
      const volume = running ? 0.16 : 0.07;
      // No two steps are the same.
      const vary = 0.85 + Math.random() * 0.3;
      audio.noise({
        length: 0.09,
        frequency: frequency * vary * (running ? 1.25 : 0.85),
        q,
        volume: volume * loud,
      });
      audio.tone({ from: (running ? 95 : 80) * vary, to: 45, length: 0.09, volume: volume * body });
      if (surface === 'stone') audio.noise({ length: 0.12, frequency: 4800, q: 0.6, volume: volume * 0.16 });
      if (surface === 'water') {
        // The foot goes in, and the water closes behind it.
        audio.noise({ length: 0.24, frequency: 1500, q: 0.6, volume: volume * 0.8, attack: 0.04 });
        audio.tone({ from: 240, to: 520, length: 0.1, volume: volume * 0.5, delay: 0.09 });
      }
      if (surface === 'mud')
        audio.noise({ length: 0.2, frequency: 900, q: 3, volume: volume * 0.8, attack: 0.05 });
      if (surface === 'snow') {
        // The snow gives way twice: under the heel and under the toes.
        audio.noise({ length: 0.13, frequency: 2300 * vary, q: 0.9, volume: volume * 0.7, attack: 0.02 });
        setTimeout(() => audio.noise({ length: 0.08, frequency: 3400, q: 1.4, volume: volume * 0.35 }), 70);
      }
      if (surface === 'earth') audio.noise({ length: 0.14, frequency: 3100, q: 0.5, volume: volume * 0.22 });
    },
    rung: () => {
      audio.noise({ length: 0.06, frequency: 1900, q: 4, volume: 0.06 });
      audio.tone({ from: 330, to: 250, length: 0.07, volume: 0.04, type: 'triangle' });
    },
    jump: () => audio.noise({ length: 0.16, frequency: 700, q: 0.8, volume: 0.07 }),
    land: () => {
      audio.noise({ length: 0.14, frequency: 420, volume: 0.2 });
      audio.tone({ from: 90, to: 38, length: 0.16, volume: 0.22 });
    },
    // A hand and a shoulder against something that does not give.
    bump: () => {
      audio.noise({ length: 0.09, frequency: 700, volume: 0.13 });
      audio.tone({ from: 120, to: 48, length: 0.2, volume: 0.16 });
    },
    grab: () => audio.noise({ length: 0.1, frequency: 1300, q: 1.5, volume: 0.14 }),
    light: () => audio.tone({ from: 1900, length: 0.03, volume: 0.05, type: 'square' }),
    pickup: () => {
      audio.tone({ from: 660, length: 0.18, volume: 0.09, type: 'triangle' });
      audio.tone({ from: 990, length: 0.35, volume: 0.09, type: 'triangle', delay: 0.1 });
    },
    denied: () => {
      audio.tone({ from: 190, to: 160, length: 0.12, volume: 0.1, type: 'square' });
      audio.tone({ from: 150, to: 120, length: 0.18, volume: 0.1, type: 'square', delay: 0.13 });
    },
    /** Someone breathes in right next to her ear, and is gone. */
    watcher: (_, pan) => {
      audio.whisper({ length: 0.9, volume: 0.16, pan });
      audio.tone({ from: 98, to: 46, length: 1.3, volume: 0.14, type: 'sawtooth', pan, attack: 0.25 });
    },
    /** A loose board under a slow step. */
    creak: (_, pan) => {
      const from = 190 + Math.random() * 120;
      audio.tone({ from, to: from * 1.5, length: 0.2, volume: 0.022, type: 'sawtooth', pan, attack: 0.05 });
      audio.noise({ length: 0.16, frequency: 620, q: 9, volume: 0.1, pan });
    },
    /** Wood and leather pressing the snow. Heavier and slower than her steps. */
    snowshoe: (_, pan) => {
      audio.noise({ length: 0.26, frequency: 820, q: 0.8, volume: 0.15, pan, attack: 0.04 });
      audio.noise({ length: 0.08, frequency: 340, q: 9, volume: 0.12, pan });
      audio.tone({ from: 70, to: 40, length: 0.14, volume: 0.12, pan });
    },
    /** The mountain takes a breath before each gust. */
    howl: () => {
      for (const [from, to] of [
        [210, 420],
        [318, 628],
      ])
        audio.tone({ from, to, length: 2, volume: 0.045, type: 'triangle', attack: 1.3 });
    },
    gust: () => audio.noise({ length: 4, frequency: 700, q: 0.5, volume: 0.22, attack: 0.6 }),
    freezing: () => {
      for (let i = 0; i < 6; i++)
        audio.tone({ from: 1400 + i * 310, length: 0.35, volume: 0.02, type: 'triangle', delay: i * 0.06 });
      effects.gasp();
    },
    mailbox: (_, pan) => {
      audio.noise({ length: 0.12, frequency: 1800, q: 8, volume: 0.25, pan });
      for (const delay of [0.16, 0.3])
        audio.tone({ from: 640, to: 610, length: 0.5, volume: 0.1, type: 'square', pan, delay });
    },
    avalanche: () => {
      audio.noise({ length: 6, frequency: 110, q: 0.4, volume: 0.6, type: 'lowpass', attack: 0.8 });
      audio.noise({ length: 3, frequency: 900, q: 0.4, volume: 0.16, attack: 0.4 });
      audio.tone({ from: 48, to: 30, length: 5, volume: 0.35, attack: 0.4 });
    },
    crunch: (_, pan) => {
      for (const delay of [0, 45, 100])
        setTimeout(
          () =>
            audio.noise({ length: 0.09, frequency: 4200 + Math.random() * 2600, q: 3, volume: 0.16, pan }),
          delay,
        );
    },
    /** The keys on her belt. They tell how close she is. */
    keys: (_, pan) => {
      for (const delay of [0, 0.05, 0.11])
        audio.tone({
          from: 2300 + Math.random() * 1700,
          length: 0.12,
          volume: 0.02,
          type: 'triangle',
          pan,
          delay,
        });
      audio.tone({ from: 110, to: 60, length: 0.08, volume: 0.07, pan });
    },
    hinge: (_, pan) => {
      const filter = audio.noise({ length: 0.5, frequency: 520, q: 16, volume: 0.3, pan });
      filter.frequency.linearRampToValueAtTime(880, audio.context.currentTime + 0.45);
    },
    strike: (_, pan) => {
      for (const delay of [0, 1, 2]) {
        audio.tone({ from: 196, to: 194, length: 1.9, volume: 0.16, pan, delay, attack: 0.004 });
        audio.tone({ from: 523, to: 520, length: 1.1, volume: 0.06, pan, delay, attack: 0.004 });
      }
    },
    midnight: () => {
      for (let i = 0; i < 12; i++) {
        audio.tone({ from: 98, to: 97, length: 2.4, volume: 0.2, delay: i * 1.35, attack: 0.004 });
        audio.tone({ from: 277, to: 275, length: 1.6, volume: 0.07, delay: i * 1.35, attack: 0.004 });
      }
    },
    thunder: () => {
      audio.noise({ length: 3.2, frequency: 120, q: 0.4, volume: 0.4, type: 'lowpass', attack: 0.15 });
      audio.noise({ length: 1.4, frequency: 260, q: 0.5, volume: 0.16, type: 'lowpass', attack: 0.05 });
    },
    /** A slow waltz, a little out of tune. Original, and as long as the record. */
    record: (_, pan) => {
      const bass = [110, 98, 87.3, 82.4, 110, 98, 82.4, 110];
      const melody = [440, 523, 494, 392, 440, 349, 330, 415, 440, 392, 349, 330, 294, 330, 415, 440];
      const beat = 0.52;
      const voice = { type: 'triangle', pan };
      for (let bar = 0; bar < 10; bar++) {
        const t = bar * beat * 3;
        audio.tone({ ...voice, from: bass[bar % 8], length: 0.6, volume: 0.07, delay: t });
        for (const i of [1, 2])
          audio.tone({ ...voice, from: bass[bar % 8] * 3, length: 0.25, volume: 0.025, delay: t + i * beat });
        for (const i of [0, 1]) {
          const from = melody[(bar * 2 + i) % 16] * 1.007;
          audio.tone({
            ...voice,
            from,
            to: from * 0.985,
            length: 0.95,
            volume: 0.06,
            delay: t + i * beat * 1.5,
          });
        }
      }
      audio.noise({ length: 15.5, frequency: 3200, q: 0.5, volume: 0.02, pan });
    },
    /** Two hoarse calls and the wings. */
    crow: (_, pan) => {
      for (const delay of [0, 0.3]) {
        const pitch = 560 + Math.random() * 90;
        audio.tone({ from: pitch, to: 390, length: 0.2, volume: 0.05, type: 'sawtooth', pan, delay });
        audio.tone({ from: pitch * 1.52, to: 600, length: 0.17, volume: 0.03, type: 'square', pan, delay });
      }
      for (let i = 0; i < 7; i++)
        setTimeout(() => audio.noise({ length: 0.07, frequency: 520, q: 1, volume: 0.1, pan }), 60 + i * 115);
    },
    /** A chalk scrape with a distant bell. */
    mark: (_, pan) => {
      audio.noise({ length: 0.22, frequency: 4200, q: 3, volume: 0.05, pan });
      audio.tone({ from: 740, to: 733, length: 1.4, volume: 0.035, pan, delay: 0.08 });
      audio.tone({ from: 1108, to: 1100, length: 0.9, volume: 0.015, pan, delay: 0.08 });
    },
    /** Stone dragged over stone. */
    scrape: (_, pan) => {
      audio.noise({ length: 0.3, frequency: 210 + Math.random() * 90, q: 2.5, volume: 0.3, pan });
      audio.noise({ length: 0.12, frequency: 2600, q: 6, volume: 0.03, pan });
    },
    ratchet: () => {
      audio.noise({ length: 0.05, frequency: 1700, q: 5, volume: 0.2 });
      audio.tone({ from: 240, to: 170, length: 0.09, volume: 0.09, type: 'square' });
    },
    candles: (_, pan) => {
      audio.noise({ length: 0.5, frequency: 2900, q: 0.8, volume: 0.07, pan });
      audio.tone({ from: 392, to: 390, length: 1.4, volume: 0.03, type: 'triangle', pan });
    },
    splash: () => {
      audio.noise({ length: 0.7, frequency: 700, q: 0.6, volume: 0.35, type: 'lowpass' });
      audio.tone({ from: 170, to: 60, length: 0.4, volume: 0.15 });
    },
    bell: () => {
      for (const delay of [0, 2.4, 4.8]) {
        for (const [from, volume] of [
          [98, 0.2],
          [196, 0.12],
          [247, 0.07],
          [415, 0.04],
        ]) {
          audio.tone({ from, to: from * 0.99, length: 4, volume, delay, attack: 0.005 });
        }
      }
    },
    paper: () => {
      audio.noise({ length: 0.22, frequency: 3800, q: 0.7, volume: 0.07 });
      audio.noise({ length: 0.12, frequency: 5200, q: 0.8, volume: 0.05 });
    },
    message: () => {
      for (const delay of [0, 0.22]) {
        audio.tone({ from: 62, to: 60, length: 0.17, volume: 0.2, type: 'square', delay });
      }
      audio.tone({ from: 1320, length: 0.1, volume: 0.04, delay: 0.02 });
    },
    // Iron or wood against its frame, and the latch.
    slam: () => {
      audio.noise({ length: 0.35, frequency: 320, volume: 0.3 });
      audio.tone({ from: 95, to: 34, length: 0.5, volume: 0.28 });
      audio.tone({ from: 1240, to: 900, length: 0.12, volume: 0.03, type: 'square', delay: 0.09 });
    },
    gate: () => {
      const hinge = audio.noise({ length: 2.1, frequency: 240, q: 3, volume: 0.22 });
      hinge.frequency.linearRampToValueAtTime(520, audio.context.currentTime + 2);
      audio.tone({ from: 70, to: 88, length: 2.1, volume: 0.14, type: 'sawtooth' });
      audio.tone({ from: 310, to: 560, length: 1.6, volume: 0.03, type: 'sawtooth' });
    },
    lampOn: () => {
      audio.tone({ from: 110, to: 118, length: 0.5, volume: 0.07, type: 'sawtooth' });
      audio.noise({ length: 0.05, frequency: 2600, q: 3, volume: 0.12 });
    },
    /** Long legs pushing through water. Slower and deeper than hers. */
    wade: (_, pan) => {
      audio.noise({ length: 0.5, frequency: 420, q: 0.7, volume: 0.13, pan, attack: 0.14 });
      audio.noise({ length: 0.25, frequency: 1300, q: 0.8, volume: 0.04, pan, attack: 0.1 });
      audio.tone({ from: 62, to: 44, length: 0.25, volume: 0.09, pan });
    },
    sparks: (_, pan) => {
      for (const delay of [0, 0.28, 0.5, 0.78, 0.96])
        setTimeout(
          () => audio.noise({ length: 0.05, frequency: 5200, q: 2, volume: 0.1, pan }),
          delay * 1000,
        );
    },
    zap: (_, pan) => {
      for (const from of [100, 100.7, 200])
        audio.tone({ from, length: 1.1, volume: 0.07, type: 'sawtooth', pan, attack: 0.01 });
      audio.noise({ length: 0.9, frequency: 3600, q: 0.8, volume: 0.12, pan });
    },
    shocked: (_, pan) => {
      audio.tone({ from: 310, to: 90, length: 1.2, volume: 0.12, type: 'sawtooth', pan });
      audio.noise({ length: 0.8, frequency: 900, q: 0.8, volume: 0.16, pan });
    },
    switch: (_, pan) => {
      audio.noise({ length: 0.05, frequency: 1500, q: 3, volume: 0.3, pan });
      audio.tone({ from: 90, to: 100, length: 0.7, volume: 0.08, type: 'sawtooth', pan, attack: 0.3 });
    },
    throw: () => audio.noise({ length: 0.2, frequency: 1100, q: 0.8, volume: 0.07, attack: 0.06 }),
    flask: (_, pan) => {
      for (const from of [2600, 3400, 4300])
        audio.tone({
          from,
          to: from * 0.96,
          length: 0.22,
          volume: 0.04,
          type: 'triangle',
          pan,
          attack: 0.002,
        });
    },
    /** The wheel gives way, and the water finds the hole. */
    drain: (_, pan) => {
      audio.noise({ length: 4.5, frequency: 240, q: 0.6, volume: 0.22, pan, attack: 0.6 });
      audio.tone({ from: 140, to: 62, length: 2.4, volume: 0.1, pan, attack: 0.3 });
    },
    blackout: () => {
      audio.tone({ from: 120, to: 18, length: 2.2, volume: 0.28, type: 'sawtooth' });
      audio.noise({ length: 0.1, frequency: 900, q: 1, volume: 0.4 });
    },
    flood: () => audio.effects.avalanche(),
    /** Iron on glass, and a flame short of air. */
    bellDown: (_, pan) => {
      audio.tone({ from: 1240, to: 1225, length: 0.9, volume: 0.035, pan, attack: 0.002 });
      audio.tone({ from: 1870, to: 1860, length: 0.6, volume: 0.02, pan, attack: 0.002 });
      audio.noise({ length: 0.7, frequency: 900, q: 1.5, volume: 0.05, pan, attack: 0.25 });
    },
    lampOut: (_, pan) => {
      audio.tone({ from: 760, to: 120, length: 0.5, volume: 0.06, type: 'triangle', pan });
      audio.noise({ length: 0.35, frequency: 1200, q: 0.7, volume: 0.08, type: 'lowpass', pan });
    },
    noticed: (_, pan) => {
      audio.tone({ from: 220, to: 155, length: 0.9, volume: 0.11, type: 'sawtooth', pan });
      audio.tone({ from: 233, to: 165, length: 0.9, volume: 0.1, type: 'sawtooth', pan });
    },
    spotted: (_, pan) => {
      for (const from of [466, 494, 523, 740]) {
        audio.tone({
          from,
          to: from * 1.03,
          length: 1.1,
          volume: 0.07,
          type: 'sawtooth',
          pan,
          attack: 0.005,
        });
      }
      audio.tone({ from: 70, to: 35, length: 0.9, volume: 0.35 });
    },
    stare: () => {
      for (const from of [92, 97.5, 138]) {
        audio.tone({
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
      audio.noise({ length: 0.4, frequency: 1500, q: 0.9, volume: 0.22 });
      setTimeout(() => audio.noise({ length: 0.5, frequency: 1100, q: 0.9, volume: 0.18 }), 430);
    },
    faint: (cause) => {
      if (cause === 'caught') audio.scream();
      audio.tone({ from: 130, to: 30, length: 1.8, volume: 0.3, type: 'sawtooth' });
      audio.noise({ length: 1.2, frequency: 500, q: 0.6, volume: 0.25, type: 'lowpass' });
    },
    checkpoint: () => audio.tone({ from: 523, length: 0.3, volume: 0.025 }),
    ending: () => {
      audio.noise({ length: 0.6, frequency: 180, q: 2, volume: 0.5 });
      audio.tone({ from: 58, to: 40, length: 3, volume: 0.4 });
      [220, 261.6, 329.6].forEach((from, i) =>
        audio.tone({ from, length: 4, volume: 0.04, type: 'triangle', attack: 1.2, delay: 0.8 + i * 0.2 }),
      );
    },
  };
  return effects;
}
