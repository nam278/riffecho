/**
 * Render the Chrome Web Store screenshots and the small promo tile from the
 * HTML template in this folder.
 *
 * Prerequisites:
 *   pnpm add -D playwright && pnpm exec playwright install chromium
 *
 * Run from the repo root:
 *   node store/assets/source/render-store-assets.mjs
 *
 * The captures in `captures/` were taken from the production build with the
 * default Sổ tay skin. Replace them with fresh captures and rerun this script
 * whenever the UI changes.
 */

import { chromium } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const assets = join(here, '..');
const template = pathToFileURL(join(here, 'store-screens.template.html')).href;

const screens = [
  ['hero', 'screenshot-hero.png'],
  ['drill', 'screenshot-drill.png'],
  ['dictation', 'screenshot-dictation.png'],
  ['lesson', 'screenshot-lesson.png'],
  ['popup', 'screenshot-popup.png'],
  ['settings', 'screenshot-style.png'],
  ['quiz', 'screenshot-quiz.png'],
];

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
});

async function shoot(shot, file, width, height) {
  const page = await context.newPage();
  await page.setViewportSize({ width, height });
  await page.goto(`${template}?shot=${shot}`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.ready === 'true');
  await page.waitForTimeout(250);
  await page.screenshot({
    path: join(assets, file),
    animations: 'disabled',
    clip: { x: 0, y: 0, width, height },
  });
  await page.close();
  console.log(`rendered ${file} (${width}×${height})`);
}

for (const [shot, file] of screens) {
  await shoot(shot, file, 1280, 800);
}

await shoot('promo', 'promo-440x280.png', 440, 280);

await context.close();
await browser.close();
