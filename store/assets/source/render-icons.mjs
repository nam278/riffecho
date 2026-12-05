/**
 * Regenerate every extension icon PNG from the master SVG.
 *
 * Prerequisites:
 *   pnpm add -D playwright && pnpm exec playwright install chromium
 *
 * Run from the repo root:
 *   node store/assets/source/render-icons.mjs
 *
 * `public/icon/icon.svg` is the master. The script also refreshes the copy in
 * this folder so the screenshot template cannot drift from the shipped icon.
 */

import { chromium } from 'playwright';
import { copyFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const master = join(root, 'public', 'icon', 'icon.svg');
const sourceCopy = join(here, 'icon.svg');
const storeIcon = join(root, 'store', 'assets', 'icon-128.png');

await copyFile(master, sourceCopy);
const svg = await readFile(master, 'utf8');

const browser = await chromium.launch();
try {
  for (const size of [16, 32, 48, 96, 128]) {
    const page = await browser.newPage({
      viewport: { width: size, height: size },
      deviceScaleFactor: 1,
    });
    await page.setContent(
      `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    );
    await page.screenshot({
      omitBackground: true,
      path: join(root, 'public', 'icon', `${size}.png`),
    });
    await page.close();
    console.log(`rendered public/icon/${size}.png`);
  }
} finally {
  await browser.close();
}

await copyFile(join(root, 'public', 'icon', '128.png'), storeIcon);
console.log('copied public/icon/128.png to store/assets/icon-128.png');
