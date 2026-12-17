/**
 * Builds the game, places it in known situations and saves a picture of each one.
 *
 *   node tools/screenshots.mjs             every scene
 *   node tools/screenshots.mjs truck chase only those scenes
 *   node tools/screenshots.mjs --collision outlines the solids over the art
 *   node tools/screenshots.mjs --site      the pictures of the web page, without the HUD, in site/assets
 *
 * Needs a browser once: npx playwright install chromium
 * Set CHROMIUM_PATH to use one that is already installed.
 */
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { build, preview } from 'vite';

const MARKET = {
  time: 60,
  faints: 0,
  flags: { hasFuse: true, gate1Open: true, snufferArrived: true },
  checkpoint: { stage: 3, x: 17550, y: 0 },
};

/** `at` is where she stands, `input` what is pressed for `seconds` before the picture. */
const SCENES = {
  'last-stop': { at: [1150, 0], seconds: 0.6 },
  truck: { at: [3900, -541.8], seconds: 0.5 },
  'lit-lamp': { at: [6700, 0], seconds: 0.6 },
  fuse: { at: [12330, -2004.5], seconds: 0.5 },
  key: { save: MARKET, at: [21950, -2004.5], seconds: 0.5 },
  run: { at: [5600, 0], input: { dir: 1, run: true }, seconds: 0.62 },
  'line-3-open': { stage: 7, at: [46100, 0], lit: true, seconds: 0.5 },
  ladder: { at: [7830, 0], input: { up: true }, seconds: 1.2 },
  rooftop: { at: [9900, -2004.5], input: { dir: 1 }, seconds: 0.8 },
  'first-gate': { at: [13700, 0], input: { dir: 1 }, seconds: 1 },
  hiding: {
    save: MARKET,
    at: [17550, 0],
    snufferAt: 18100,
    light: false,
    input: { down: true },
    seconds: 0.7,
  },
  'lamp-heap': {
    stage: 5,
    at: [30270, 0],
    snufferAt: 32400,
    light: false,
    input: { down: true },
    seconds: 1,
  },
  // The bell over the lantern, and the light inside the bell.
  snuff: { save: MARKET, at: [19250, 0], snuffAt: [18250, 1.2], light: false, seconds: 0 },
  'snuff-keep': { save: MARKET, at: [19250, 0], snuffAt: [18250, 2.1], light: false, seconds: 0 },
  market: { save: MARKET, at: [19000, 0], snufferAt: 20300, light: false, seconds: 0.4 },
  'sunken-street': { at: [48400, -2004.5], input: { dir: 1, run: true, jump: true }, seconds: 0.5 },
  'mark-warning': { at: [1300, 0], seconds: 0.8 },
  'dark-off': { save: MARKET, at: [16600, 0], snufferAt: 18900, light: false, seconds: 2.5 },
  'dark-on': { save: MARKET, at: [16600, 0], snufferAt: 24000, seconds: 2.5 },
  'mark-key': { save: MARKET, at: [21550, 0], snufferAt: 17000, seconds: 2.5 },
  watcher: { at: [12100, 0], light: false, seconds: 0.6 },
  'roof-watcher': { stage: 8, at: [52800, -2298.5], light: false, seconds: 0.6 },
  caught: { at: [2000, 0], faint: true, seconds: 0.3 },
  twelve: { stage: 10, at: [57900, 0], seconds: 0.9 },
  yard: { stage: 5, at: [28000, 0], snufferAt: 37000, light: false, seconds: 0.4 },
  'yard-tram': { stage: 5, at: [29500, -920], input: { dir: 1 }, seconds: 0.6 },
  'yard-heap': {
    stage: 5,
    at: [30950, 0],
    snufferAt: 37000,
    light: false,
    input: { down: true },
    seconds: 0.8,
  },
  'yard-depot': { stage: 6, at: [32700, 0], seconds: 0.5 },
  'line-3': { stage: 7, at: [38800, 0], input: { dir: 1 }, seconds: 0.5 },
  'line-3-lamp': { stage: 7, at: [41200, 0], light: false, input: { use: true }, seconds: 0.9 },
  'line-3-panel': { stage: 7, at: [46100, 0], seconds: 0.5 },
  stare: { stage: 10, at: [59150, 0], seconds: 1.1 },
  chase: { stage: 10, at: [59150, 0], input: { dir: 1, run: true }, seconds: 3.4 },
  'cemetery-gate': { level: 'cemetery', at: [1000, 0], input: { dir: 1 }, seconds: 0.6 },
  mourner: { level: 'cemetery', at: [4350, 0], input: { dir: 1 }, seconds: 0.5 },
  winch: {
    level: 'cemetery',
    stage: 2,
    flags: { hasCrank: true },
    at: [9850, 0],
    input: { use: true },
    seconds: 1.3,
  },
  candles: { level: 'cemetery', stage: 3, at: [13450, 0], input: { use: true }, seconds: 1 },
  digger: { level: 'cemetery', stage: 3, at: [15600, 0], seconds: 0.5 },
  coffins: { level: 'cemetery', stage: 4, at: [23560, -40], input: { dir: 1 }, seconds: 0.5 },
  island: { level: 'cemetery', stage: 4, at: [25850, 0], seconds: 0.5 },
  vigil: { level: 'cemetery', stage: 6, at: [36250, 0], input: { use: true }, seconds: 1.2 },
  chapel: { level: 'cemetery', stage: 7, at: [44000, 0], seconds: 0.5 },
  'second-winch': { level: 'cemetery', stage: 7, flags: { hasCrank: true }, at: [48900, 0], seconds: 0.5 },
  procession: { level: 'cemetery', stage: 8, at: [52400, 0], input: { dir: 1, run: true }, seconds: 0.9 },
  hall: { level: 'mansion', at: [1100, 0], input: { dir: 1 }, seconds: 0.5 },
  creak: { level: 'mansion', at: [3000, 0], input: { dir: 1 }, seconds: 1 },
  housekeeper: { level: 'mansion', stage: 1, at: [8400, 0], seconds: 0.4 },
  strike: { level: 'mansion', stage: 1, at: [7500, 0], input: { down: true }, seconds: 7.9 },
  'mansion-door': { level: 'mansion', stage: 1, at: [14840, 0], input: { use: true }, seconds: 1.2 },
  dining: { level: 'mansion', stage: 2, at: [18700, -330], input: { dir: 1 }, seconds: 0.2 },
  library: { level: 'mansion', stage: 3, at: [28400, -1049], seconds: 0.8 },
  'library-key': { level: 'mansion', stage: 3, at: [31300, -1049], seconds: 0.8 },
  music: { level: 'mansion', stage: 5, at: [36700, 0], input: { use: true }, seconds: 2.2 },
  midnight: { level: 'mansion', stage: 6, at: [46500, 0], input: { dir: 1, run: true }, seconds: 2 },
  'housekeeper-caught': { level: 'mansion', at: [1000, 0], faint: true, seconds: 0.3 },
  'mourner-caught': { level: 'cemetery', at: [1000, 0], faint: true, seconds: 0.3 },
  road: { level: 'village', at: [2100, 0], input: { use: true }, seconds: 1.6 },
  postman: { level: 'village', at: [7300, 0], input: { dir: 1 }, seconds: 0.5 },
  'village-shed': { level: 'village', stage: 1, at: [14550, 0], input: { down: true }, seconds: 5 },
  'post-office': { level: 'village', stage: 1, at: [15700, 0], seconds: 0.8 },
  gust: { level: 'village', stage: 2, at: [21900, 0], input: { dir: 1 }, seconds: 8 },
  river: { level: 'village', stage: 3, at: [26600, -40], input: { dir: 1 }, seconds: 0.3 },
  forest: { level: 'village', stage: 4, at: [37200, 0], input: { dir: 1 }, seconds: 0.8 },
  ice: { level: 'village', stage: 4, at: [37300, 0], input: { dir: 1, run: true }, seconds: 0.8 },
  avalanche: {
    level: 'village',
    stage: 5,
    flags: { gate2Open: true },
    at: [45100, 0],
    input: { dir: 1, run: true },
    seconds: 1.2,
  },
  reception: { level: 'laboratory', at: [1700, 0], input: { dir: 1 }, seconds: 0.6 },
  wading: { level: 'laboratory', at: [3600, 0], input: { dir: 1 }, seconds: 1.4 },
  attendant: {
    level: 'laboratory',
    stage: 1,
    at: [9350, -320],
    attendantAt: [8650, 1],
    seconds: 0.5,
  },
  hunted: {
    level: 'laboratory',
    stage: 1,
    at: [9900, 0],
    attendantAt: [9100, 1],
    input: { dir: 1, run: true },
    seconds: 1.1,
  },
  valve: { level: 'laboratory', stage: 1, at: [14500, 0], input: { use: true }, seconds: 0.8 },
  ward: { level: 'laboratory', stage: 2, at: [20000, -317], clock: 6.2, seconds: 0.3 },
  cabinet: {
    level: 'laboratory',
    stage: 4,
    at: [31730, -170],
    attendantAt: [30900, 1],
    input: { use: true },
    seconds: 1,
  },
  tank: { level: 'laboratory', stage: 5, flags: { valve4: true }, at: [40700, -1049], seconds: 5.5 },
  shocked: {
    level: 'laboratory',
    stage: 4,
    at: [31830, -170],
    attendantAt: [32600, -1],
    input: { use: true },
    seconds: 1.1,
  },
  flask: { level: 'laboratory', stage: 1, at: [6770, -170], input: { use: true }, seconds: 0.42 },
  raft: {
    level: 'laboratory',
    stage: 5,
    flags: { valve4: true },
    at: [41400, -1049],
    isFull: true,
    input: { dir: 1, run: true, jump: true },
    seconds: 0.95,
  },
  coat: { level: 'laboratory', stage: 7, at: [50050, 0], seconds: 0.6 },
  flood: {
    level: 'laboratory',
    stage: 8,
    flags: { powerCut: true, door4: true },
    at: [54700, 0],
    input: { dir: 1, run: true },
    seconds: 1.7,
  },
  hatch: {
    level: 'laboratory',
    stage: 8,
    flags: { powerCut: true, door4: true },
    at: [69900, 0],
    input: { dir: 1 },
    seconds: 0.5,
  },
  'attendant-caught': { level: 'laboratory', at: [1000, 0], faint: true, seconds: 0.3 },
  'postman-caught': { level: 'village', at: [1000, 0], faint: true, seconds: 0.3 },
  fainted: { at: [2000, 0], faint: true, seconds: 1.5 },
};

/** Pictures of the web page: file name and the scene it shows. */
const SITE = {
  // Wider, so the words have an empty street on the left.
  hero: { width: 3400, stage: 10, at: [59150, 0], seconds: 1.3 },
  town: SCENES.ladder,
  cemetery: SCENES.mourner,
  mansion: SCENES.housekeeper,
  village: SCENES.road,
  laboratory: SCENES.attendant,
};

const args = process.argv.slice(2);
const collision = args.includes('--collision');
const wanted = args.filter((a) => !a.startsWith('--'));
const isSite = args.includes('--site');
const scenes = isSite ? SITE : SCENES;
const names = wanted.length ? wanted : Object.keys(scenes);

await build({ logLevel: 'warn' });
const server = await preview({ preview: { port: 4179 } });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({
  viewport: isSite ? { width: 1920, height: 1080 } : { width: 1280, height: 720 },
});
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
// Only `advance` moves the game and chance always falls the same way, so two runs give the same pictures.
await page.addInitScript(() => {
  let seed = 1;
  window.reseed = () => (seed = 1);
  Math.random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  window.requestAnimationFrame = () => 0;
});
await page.goto(server.resolvedUrls.local[0]);
await page.waitForFunction(() => window.townInTheFog?.isReady(), null, { timeout: 60000 });
await mkdir('screenshots', { recursive: true });
await page.evaluate(() => window.townInTheFog.advance(0));
if (isSite) await page.addStyleTag({ content: 'body > :not(canvas) { display: none !important }' });
else await page.screenshot({ path: 'screenshots/title.png' });

for (const name of names) {
  const scene = scenes[name];
  if (!scene) throw new Error(`Unknown scene "${name}". Known: ${Object.keys(scenes).join(', ')}`);
  if (isSite) {
    await page.setViewportSize({ width: scene.width ?? 1920, height: 1080 });
    // The page hears about it a moment later, and then clears the canvas.
    await page.waitForTimeout(300);
  }
  await page.evaluate(
    async ([scene, collision]) => {
      const t = window.townInTheFog;
      window.reseed();
      await t.play(scene.level ?? 'town', scene.save);
      const { game } = t;
      Object.assign(game.flags, scene.flags);
      if (scene.stage) {
        game.checkpoint.stage = scene.stage;
        game.restoreCheckpoint();
      }
      game.heroine.reset(...scene.at);
      game.darkness = 0;
      if (scene.light === false) game.lightOn = false;
      if (scene.lit) for (const lamp of game.line3Lamps) game.lightLamp(lamp);
      const snuffer = game.snuffers.at(-1);
      if (scene.snufferAt && snuffer) Object.assign(snuffer, { x: scene.snufferAt, opacity: 1, dir: 1 });
      if (scene.snuffAt) {
        // She waits behind the bush while he comes to the lamp.
        const [x, time] = scene.snuffAt;
        snuffer.canSee = () => false;
        snuffer.x = x - 900;
        snuffer.opacity = 1;
        game.lightLamp(game.level.lamps.find((lamp) => lamp.x === x));
        t.cutCamera();
        for (let i = 0; i < 900 && snuffer.state !== 'snuff'; i++) game.step(1 / 120, { dir: 0 });
        t.advance(time);
      }
      if (scene.attendantAt) {
        const [x, dir] = scene.attendantAt;
        Object.assign(game.attendants[0], { x, dir });
      }
      if (scene.isFull) game.level.basins.at(-1).depth = 940;
      if (scene.clock) game.clock = scene.clock;
      if (scene.faint) game.heroine.faint('caught');
      t.cutCamera();
      t.showCollision(collision);
      t.advance(scene.seconds, scene.input);
    },
    [scene, collision],
  );
  // Lets the HTML transitions finish.
  await page.waitForTimeout(350);
  const path = isSite ? `site/assets/${name}.jpg` : `screenshots/${name}.png`;
  await page.screenshot(isSite ? { path, type: 'jpeg', quality: 84 } : { path });
  console.log(path);
}

await browser.close();
await server.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
