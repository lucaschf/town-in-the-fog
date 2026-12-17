import heroineFrames from './heroine-frames.json';
import snufferFrames from './snuffer-frames.json';

const ART = [
  'apartments',
  'barrels',
  'barricade',
  'bush',
  'bus-stop',
  'cemetery-gate',
  'cinema',
  'crates',
  'dumpster',
  'fuse',
  'fuse-box',
  'gate',
  'grocery',
  'handcart',
  'key',
  'ladder',
  'lamp-heap',
  'lever-off',
  'lever-on',
  'note',
  'ground',
  'hotel',
  'houses',
  'mark-breath',
  'mark-hide',
  'mark-key',
  'mark-line',
  'mark-lure',
  'mark-twelve',
  'mark-two',
  'mark-warning',
  'notice-board',
  'pharmacy',
  'phone',
  'phone-booth',
  'signal-bulbs',
  'police-station',
  'sky',
  'snuffer-face',
  'street-lamp',
  'tram',
  'tram-depot',
  'truck',
];
const TILED = new Set(['ground', 'houses']);

const base = import.meta.env.BASE_URL;

const loadImage = (url) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${url}`));
    image.src = url;
  });

/** Loads every image and uploads it to the GPU, so nothing stalls during play. */
export async function loadAssets(gl, onProgress) {
  const assets = { art: {}, heroine: {}, snuffer: {} };
  const jobs = [
    ...ART.map((name) => ['art', name, `${base}art/${name}.webp`]),
    ...Object.keys(heroineFrames).map((name) => ['heroine', name, `${base}sprites/heroine/${name}.webp`]),
    ...Object.keys(snufferFrames).map((name) => ['snuffer', name, `${base}sprites/snuffer/${name}.webp`]),
  ];
  let done = 0;
  await Promise.all(
    jobs.map(async ([group, name, url]) => {
      assets[group][name] = gl.texture(await loadImage(url), { repeatX: TILED.has(name) });
      onProgress(++done, jobs.length);
    }),
  );
  return assets;
}

export { heroineFrames, snufferFrames };
