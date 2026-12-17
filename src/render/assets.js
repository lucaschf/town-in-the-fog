import heroineFrames from './heroine-frames.json';
import housekeeperFrames from './housekeeper-frames.json';
import mournerFrames from './mourner-frames.json';
import postmanFrames from './postman-frames.json';
import snufferFrames from './snuffer-frames.json';

const ART = [
  'graves-clump-0',
  'graves-clump-1',
  'graves-clump-2',
  'graves-clump-3',
  'mansion-clump-1',
  'mansion-clump-2',
  'mansion-clump-3',
  'snow-clump-0',
  'snow-clump-1',
  'snow-clump-2',
  'snow-clump-3',
  'town-clump-0',
  'town-clump-1',
  'town-clump-2',
  'town-clump-3',
  'apartments',
  'armchair',
  'avalanche',
  'baby-carriage',
  'barn',
  'barrels',
  'barricade',
  'bell-tower',
  'bench',
  'bicycle',
  'boardwalk',
  'bookcase',
  'broken-glass',
  'bus-stop',
  'bush',
  'bust',
  'cabin',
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
  'fire-barrel',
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
  'ice-floe',
  'inn',
  'iron-fence',
  'key',
  'lab-door',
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
  'post-office',
  'postman-face',
  'reeds',
  'rocking-chair',
  'room-dining',
  'room-hall',
  'room-library',
  'root-arch',
  'rubble',
  'rug',
  'sarcophagus',
  'shed',
  'side-table',
  'signal-bulbs',
  'sky',
  'slate',
  'sled',
  'snow-far',
  'snow-fence',
  'snow-ground',
  'snow-mailbox',
  'snow-pine',
  'snow-sky',
  'snowman',
  'snuffer-face',
  'street-clock',
  'street-lamp',
  'suitcases',
  'tombstone',
  'tombstones',
  'trail-post',
  'tram',
  'tram-depot',
  'truck',
  'trunk',
  'urn',
  'utility-pole',
  'village-gate',
  'wardrobe',
  'weeds',
  'wide-hoarding',
  'winch',
  'woodpile',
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
  'boardwalk',
  'snow-far',
  'snow-ground',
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
  const assets = { art: {}, heroine: {}, housekeeper: {}, mourner: {}, postman: {}, snuffer: {} };
  const jobs = [
    ...ART.map((name) => ['art', name, `${base}art/${name}.webp`]),
    ...Object.keys(heroineFrames).map((name) => ['heroine', name, `${base}sprites/heroine/${name}.webp`]),
    ...Object.keys(housekeeperFrames).map((name) => [
      'housekeeper',
      name,
      `${base}sprites/housekeeper/${name}.webp`,
    ]),
    ...Object.keys(mournerFrames).map((name) => ['mourner', name, `${base}sprites/mourner/${name}.webp`]),
    ...Object.keys(postmanFrames).map((name) => ['postman', name, `${base}sprites/postman/${name}.webp`]),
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

export { heroineFrames, housekeeperFrames, mournerFrames, postmanFrames, snufferFrames };
