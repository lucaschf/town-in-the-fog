/**
 * Builds what GitHub Pages serves: the web page at the root and the game in `jogar/`.
 *
 *   node tools/build-site.mjs
 */
import { cp, rm } from 'node:fs/promises';
import { build } from 'vite';

const OUT = 'site-dist';
const FONTS = ['grenze', 'grenze-600', 'grenze-gotisch', 'special-elite'];

await rm(OUT, { recursive: true, force: true });
await cp('site', OUT, { recursive: true });
for (const font of FONTS) await cp(`src/fonts/${font}.woff2`, `${OUT}/fonts/${font}.woff2`);
await build({ logLevel: 'warn', build: { outDir: `${OUT}/jogar`, emptyOutDir: true } });
