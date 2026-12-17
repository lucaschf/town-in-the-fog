import heroineFrames from './heroine-frames.json';
import housekeeperFrames from './housekeeper-frames.json';
import mournerFrames from './mourner-frames.json';
import snufferFrames from './snuffer-frames.json';

const ART = [
  'apartments',
  'armchair',
  'baby-carriage',
  'barrels',
  'barricade',
  'bell-tower',
  'bench',
  'bicycle',
  'bookcase',
  'broken-glass',
  'bus-stop',
  'bush',
  'bust',
  'candles',
  'canvas',
  'cemetery-far',
  'cemetery-gate',
  'cemetery-ground',
  'chandelier',
  'chapel',
  'cinema',
  'clock',
  'coffin',
  'column',
  'crank',
  'crates',
  'crow',
  'crow-down',
  'crow-up',
  'crypt',
  'dead-tree',
  'dining-table',
  'dumpster',
  'fuse',
  'fuse-box',
  'gate',
  'gramophone',
  'grocery',
  'ground',
  'handcart',
  'hoarding',
  'hotel',
  'housekeeper-face',
  'houses',
  'hydrant',
  'iron-fence',
  'key',
  'ladder',
  'lamp-heap',
  'lever-off',
  'lever-on',
  'mailbox',
  'mansion-door',
  'mansion-floor',
  'mark-breath',
  'mark-hide',
  'mark-key',
  'mark-line',
  'mark-lure',
  'mark-twelve',
  'mark-two',
  'mark-warning',
  'mourner-face',
  'niches',
  'note',
  'notice-board',
  'obelisk',
  'open-grave',
  'pharmacy',
  'phone',
  'phone-booth',
  'piano',
  'police-station',
  'reeds',
  'rocking-chair',
  'room-dining',
  'room-hall',
  'room-library',
  'root-arch',
  'rubble',
  'rug',
  'sarcophagus',
  'side-table',
  'signal-bulbs',
  'sky',
  'slate',
  'snuffer-face',
  'street-clock',
  'street-lamp',
  'suitcases',
  'tombstone',
  'tombstones',
  'tram',
  'tram-depot',
  'truck',
  'trunk',
  'urn',
  'utility-pole',
  'wardrobe',
  'weeds',
  'wide-hoarding',
  'winch',
  'wreath',
];
const TILED = new Set([
  'ground',
  'houses',
  'cemetery-far',
  'cemetery-ground',
  'mansion-floor',
  'rug',
  'broken-glass',
]);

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
  const assets = { art: {}, heroine: {}, housekeeper: {}, mourner: {}, snuffer: {} };
  const jobs = [
    ...ART.map((name) => ['art', name, `${base}art/${name}.webp`]),
    ...Object.keys(heroineFrames).map((name) => ['heroine', name, `${base}sprites/heroine/${name}.webp`]),
    ...Object.keys(housekeeperFrames).map((name) => [
      'housekeeper',
      name,
      `${base}sprites/housekeeper/${name}.webp`,
    ]),
    ...Object.keys(mournerFrames).map((name) => ['mourner', name, `${base}sprites/mourner/${name}.webp`]),
    ...Object.keys(snufferFrames).map((name) => ['snuffer', name, `${base}sprites/snuffer/${name}.webp`]),
  ];
  let done = 0;
  await Promise.all(
    jobs.map(async ([group, name, url]) => {
      assets[group][name] = gl.texture(await loadImage(url), { repeatX: TILED.has(name) });
      onProgress(++done, jobs.length);
    }),
  );
  // Some statues are only scenery.
  assets.art['mourner-weep'] = assets.mourner.weep;
  return assets;
}

export { heroineFrames, housekeeperFrames, mournerFrames, snufferFrames };
