/**
 * Crickets. They sing all around her and stop when something comes near, as real ones do, so the silence is
 * the first warning.
 */

/** How many are heard in each place, and how much of the high sounds gets there. The mountain is too cold. */
const PLACES = {
  street: { volume: 0.8, muffle: 5200 },
  graves: { volume: 1.8, muffle: 9000 },
  house: { volume: 0.4, muffle: 3400 },
  mountain: { volume: 0, muffle: 5200 },
  laboratory: { volume: 0, muffle: 5200 },
};
/** They go quiet at this much fear. */
const SILENCE = 0.3;

/**
 * Each cricket: pitch, pulses in a chirp, pulses per second, chirps per second, volume and side (-1 to 1).
 * The warmer the night the faster they sing. This one is cool.
 */
const CHOIRS = [
  {
    seconds: 11,
    crickets: [
      [4250, 3, 27, 1.18, 0.016, -0.6],
      [4480, 3, 29, 1.36, 0.01, 0.75],
      [3900, 4, 25, 0.91, 0.007, 0.2],
    ],
  },
  {
    seconds: 7.3,
    crickets: [
      [4610, 3, 30, 1.51, 0.005, -0.9],
      // The ones that never take a breath, far away.
      [3050, Infinity, 38, 0, 0.0025, 0.5],
      [3240, Infinity, 41, 0, 0.002, -0.3],
    ],
  },
];

export class Crickets {
  /**
   * @param {BaseAudioContext} context
   * @param {AudioNode} output
   */
  constructor(context, output) {
    this.context = context;
    this.air = context.createBiquadFilter();
    this.air.type = 'lowpass';
    this.level = context.createGain();
    this.level.gain.value = 0;
    this.air.connect(this.level).connect(output);
    // Two loops of different lengths, so together they take more than a minute to repeat.
    for (const choir of CHOIRS) {
      const source = context.createBufferSource();
      source.buffer = this.sing(choir);
      source.loop = true;
      source.connect(this.air);
      source.start();
    }
  }

  /** Writes one loop. Chirps wrap around its end, so the seam cannot be heard. */
  sing({ seconds, crickets }) {
    const rate = this.context.sampleRate;
    const length = Math.floor(seconds * rate);
    const buffer = this.context.createBuffer(2, length, rate);
    const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
    for (const [pitch, pulses, pulseRate, chirpRate, volume, side] of crickets) {
      const pulse = Math.floor(rate / pulseRate);
      const isTrill = pulses === Infinity;
      const chirps = isTrill ? 1 : Math.round(seconds * chirpRate);
      const count = isTrill ? Math.floor(length / pulse) : pulses;
      for (let chirp = 0; chirp < chirps; chirp++) {
        // Now and then it misses one.
        if (!isTrill && Math.random() < 0.08) continue;
        const start = isTrill ? 0 : Math.floor(((chirp + Math.random() * 0.12) / chirps) * length);
        for (let i = 0; i < count; i++) {
          const loud = volume * (isTrill ? 1 : 0.6 + (0.4 * (i + 1)) / count);
          const sounding = pulse * 0.62;
          for (let k = 0; k < sounding; k++) {
            const t = k / sounding;
            // The wing closes: the pitch falls a little through each pulse.
            const phase = (2 * Math.PI * pitch * (k - (0.02 * k * k) / sounding)) / rate;
            const value = Math.sin(phase) * Math.sin(Math.PI * t) ** 1.3 * loud;
            const at = (start + i * pulse + k) % length;
            left[at] += value * Math.sqrt((1 - side) / 2);
            right[at] += value * Math.sqrt((1 + side) / 2);
          }
        }
      }
    }
    return buffer;
  }

  /**
   * @param {string} place the `bed` of the level
   * @param {number} fear from 0 to 1
   */
  update(place, fear) {
    const now = this.context.currentTime;
    const { volume, muffle } = PLACES[place];
    const isScared = fear > SILENCE;
    this.air.frequency.setTargetAtTime(muffle, now, 0.5);
    this.level.gain.setTargetAtTime(isScared ? 0 : volume, now, isScared ? 0.12 : 2.5);
  }
}
