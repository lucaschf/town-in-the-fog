import attendantFrames from './attendant-frames.json';
import heroineFrames from './heroine-frames.json';
import housekeeperFrames from './housekeeper-frames.json';
import mournerFrames from './mourner-frames.json';
import postmanFrames from './postman-frames.json';
import { edgeOf } from './generated-textures.js';
import snufferFrames from './snuffer-frames.json';

const ART = [
  'attendant-face',
  'badge',
  'cabinets',
  'control-desk',
  'flask',
  'flask-crate',
  'flood-wave',
  'gurney',
  'lab-cable',
  'lab-cart',
  'lab-clump-0',
  'lab-clump-1',
  'lab-clump-2',
  'lab-column',
  'lab-counter',
  'lab-desk',
  'lab-floor',
  'lab-gate',
  'lab-locker',
  'lab-rack',
  'lab-raft',
  'lab-sill',
  'lab-switch',
  'lab-valve',
  'room-lab',
  'room-pumps',
  'room-ward',
  'specimen',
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
  'dead-tree-2',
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
  'lab-door-open',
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
/** What she can climb. Its upper edge gets a light of its own, see `ledges.js`. */
const SOLID = new Set([
  'barrels',
  'barricade',
  'crates',
  'dining-table',
  'gurney',
  'lab-desk',
  'piano',
  'sarcophagus',
  'sled',
  'tram',
  'truck',
  'trunk',
  'woodpile',
]);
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
  'lab-floor',
]);

/** In every level, besides what its own data names. */
const COMMON = ['crow', 'crow-down', 'crow-up', 'ladder', 'note', 'phone'];
/** Things a level draws by itself, so its data does not name them, and the creature that lives there. */
const OF_LEVEL = {
  town: {
    art: ['fuse', 'gate', 'key', 'lever-off', 'lever-on', 'signal-bulbs', 'snuffer-face', 'street-lamp'],
    creature: ['snuffer', snufferFrames],
  },
  cemetery: { art: ['coffin', 'crank', 'gate', 'mourner-face'], creature: ['mourner', mournerFrames] },
  mansion: {
    art: ['broken-glass', 'housekeeper-face', 'key', 'rug'],
    creature: ['housekeeper', housekeeperFrames],
  },
  village: {
    art: ['avalanche', 'boardwalk', 'crank', 'lab-door-open', 'postman-face'],
    creature: ['postman', postmanFrames],
  },
  laboratory: {
    art: ['attendant-face', 'badge', 'flask', 'lab-raft', 'lab-sill'],
    creature: ['attendant', attendantFrames],
  },
};

const base = import.meta.env.BASE_URL;

const loadImage = (url) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${url}`));
    image.src = url;
  });

/** Every picture a level needs, as [group, name]. Whatever its data names is found there. */
export function picturesOf(levelName, level) {
  const { art, creature } = OF_LEVEL[levelName];
  const { props, buildings, marks, hidingSpots, scenery } = level;
  const named = new Set(JSON.stringify({ props, buildings, marks, hidingSpots, scenery }).match(/[\w-]+/g));
  const names = ART.filter((name) => named.has(name) || art.includes(name) || COMMON.includes(name));
  const [group, frames] = creature;
  return [
    ...names.map((name) => ['art', name]),
    ...Object.keys(heroineFrames).map((name) => ['heroine', name]),
    ...Object.keys(frames).map((name) => [group, name]),
  ];
}

const urlOf = ([group, name]) => `${base}${group === 'art' ? 'art' : `sprites/${group}`}/${name}.webp`;

/**
 * The pictures of one level at a time, all on the GPU before it starts, so nothing stalls during play. All five
 * levels together would take more memory than a phone has.
 */
export class Assets {
  art = {};
  /** The light on the upper edge of what she can climb, see `ledges.js`. */
  edges = {};
  attendant = {};
  heroine = {};
  housekeeper = {};
  mourner = {};
  postman = {};
  snuffer = {};

  constructor(gl) {
    this.gl = gl;
  }

  /** @param {(done:number, total:number) => void} onProgress */
  async load(levelName, level, onProgress) {
    const wanted = picturesOf(levelName, level);
    // Before anything new comes in, so that two levels are never there at the same time.
    this.keepOnly(wanted);
    const missing = wanted.filter(([group, name]) => !this[group][name]);
    let done = 0;
    if (missing.length) onProgress(0, missing.length);
    await Promise.all(
      missing.map(async ([group, name]) => {
        const image = await loadImage(urlOf([group, name]));
        this[group][name] = this.gl.texture(image, { repeatX: TILED.has(name) });
        if (group === 'art' && SOLID.has(name)) this.edges[name] = this.gl.texture(edgeOf(image));
        onProgress(++done, missing.length);
      }),
    );
    // Some statues are only scenery.
    if (this.mourner.weep) this.art['mourner-weep'] = this.mourner.weep;
  }

  /** Frees the pictures of the other levels. */
  keepOnly(wanted) {
    delete this.art['mourner-weep'];
    const keep = new Set(wanted.map((picture) => picture.join('/')));
    for (const group of ['art', 'attendant', 'housekeeper', 'mourner', 'postman', 'snuffer'])
      for (const [name, texture] of Object.entries(this[group])) {
        if (keep.has(`${group}/${name}`)) continue;
        this.gl.free(texture);
        delete this[group][name];
        if (group !== 'art' || !this.edges[name]) continue;
        this.gl.free(this.edges[name]);
        delete this.edges[name];
      }
  }

  /** Brings the next level into the cache of the browser while the player is still in this one. */
  prefetch(levelName, level) {
    for (const picture of picturesOf(levelName, level)) fetch(urlOf(picture)).catch(() => {});
  }
}

export { attendantFrames, heroineFrames, housekeeperFrames, mournerFrames, postmanFrames, snufferFrames };
