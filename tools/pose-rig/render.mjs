/**
 * Draws pose guides from tools/pose-rig/poses.js.
 *
 *   node tools/pose-rig/render.mjs walk-1 run-2    into screenshots/guides, to look at them
 *   node tools/pose-rig/render.mjs --save walk-1   into art/guides, updating guides.json
 *
 * Saving replaces the guide the current sprites were cut with, so redraw that sheet afterwards.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { sheets } from './poses.js';

const args = process.argv.slice(2);
const save = args.includes('--save');
const wanted = args.filter((a) => !a.startsWith('--'));
const names = wanted.length ? wanted : Object.keys(sheets);

const server = await createServer({ server: { port: 4181 }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
await page.goto(new URL('tools/pose-rig/rig.html', server.resolvedUrls.local[0]).href);
await page.waitForFunction(() => window.renderSheet);

const folder = save ? 'art/guides' : 'screenshots/guides';
await mkdir(folder, { recursive: true });
const index = JSON.parse(await readFile('art/guides/guides.json', 'utf8'));
for (const name of names) {
  if (!sheets[name]) throw new Error(`Unknown sheet "${name}". Known: ${Object.keys(sheets).join(', ')}`);
  const { image, cells } = await page.evaluate((sheet) => window.renderSheet(sheet), name);
  await writeFile(`${folder}/${name}.jpg`, Buffer.from(image.split(',')[1], 'base64'));
  if (save) index[name] = { ...index[name], guide: true, cells };
  console.log(`${folder}/${name}.jpg`);
}
if (save) await writeFile('art/guides/guides.json', `${JSON.stringify(index, null, 2)}\n`);
await browser.close();
await server.close();
