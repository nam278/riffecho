/**
 * The native launch screens and `#launch` of index.html draw one picture:
 * the same paper, the same mark, the same size (mobile spec §8.8).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const MOBILE = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const read = (path: string) => readFileSync(join(MOBILE, path), 'utf8');

const RES = 'android/app/src/main/res';
const ASSETS = 'ios/App/App/Assets.xcassets';
const page = read('index.html');
const icon = readFileSync(join(MOBILE, '../public/icon/icon.svg'), 'utf8');

/** Sổ tay paper, light and dark (`--background` of the notebook skin). */
const PAPER = { light: '#fbf6e9', dark: '#1e2420' };

const hex = (parts: Record<string, string>) =>
  `#${['red', 'green', 'blue']
    .map((key) => Number(parts[key]).toString(16).padStart(2, '0'))
    .join('')}`;

const paths = (svg: string) =>
  [...svg.matchAll(/ d="([^"]+)"/g)].map((match) => match[1]!);

describe('the launch picture', () => {
  it('is on the same paper in the page and on both platforms', () => {
    const [light, dark] = page.split('prefers-color-scheme: dark');
    expect(light).toContain(PAPER.light);
    expect(dark).toContain(PAPER.dark);

    expect(read(`${RES}/values/colors.xml`)).toContain(PAPER.light);
    expect(read(`${RES}/values-night/colors.xml`)).toContain(PAPER.dark);

    const colors = JSON.parse(
      read(`${ASSETS}/LaunchPaper.colorset/Contents.json`),
    ).colors as { color: { components: Record<string, string> }; appearances?: unknown[] }[];
    expect(hex(colors.find((c) => !c.appearances)!.color.components)).toBe(
      PAPER.light,
    );
    expect(hex(colors.find((c) => c.appearances)!.color.components)).toBe(
      PAPER.dark,
    );
  });

  it('is the app’s mark, the same drawing in the page and on Android', () => {
    const inline = page.slice(page.indexOf('<svg'), page.indexOf('</svg>'));
    const vector = read(`${RES}/drawable/launch_icon.xml`);
    expect(paths(inline)).toEqual(paths(icon));
    for (const d of paths(icon)) expect(vector).toContain(d);
    for (const color of ['#F7EBD2', '#1B1A17', '#F2C94C', '#2F5D8A', '#D6422B']) {
      expect(inline).toContain(color);
      expect(vector).toContain(color);
    }
  });

  it('is 128 wide in the middle of the screen everywhere', () => {
    expect(page).toMatch(/<svg[^>]*width="128"[^>]*height="128"/);
    expect(page).toContain('calc(50% - 64px)');

    // Android draws the splash icon 288dp wide; 128 units sit at its middle.
    const vector = read(`${RES}/drawable/launch_icon.xml`);
    expect(vector).toContain('android:width="288dp"');
    expect(vector).toContain('android:viewportWidth="288"');
    expect(vector).toContain('android:translateX="80"');

    const storyboard = read('ios/App/App/Base.lproj/LaunchScreen.storyboard');
    expect(storyboard).toContain('image="LaunchMark"');
    expect(storyboard).toContain('firstAttribute="width" constant="128"');
    expect(storyboard).toContain('firstAttribute="centerY"');
    expect(storyboard).toContain('name="LaunchPaper"');
    for (const [file, size] of [['1x', 128], ['2x', 256], ['3x', 384]] as const) {
      const png = readFileSync(
        join(MOBILE, `${ASSETS}/LaunchMark.imageset/launch-mark@${file}.png`),
      );
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
    }
  });

  it('is what the Android splash shows, and the old art is gone', () => {
    const styles = read(`${RES}/values/styles.xml`);
    expect(styles).toContain('@drawable/launch_icon');
    expect(styles).toContain('@color/launch_paper');
    expect(styles).not.toContain('@drawable/splash');
    expect(
      readdirSync(join(MOBILE, RES)).filter((dir) =>
        existsSync(join(MOBILE, RES, dir, 'splash.png')),
      ),
    ).toEqual([]);
    expect(existsSync(join(MOBILE, ASSETS, 'Splash.imageset'))).toBe(false);
  });

  it('says it is opening, once, with the page behind held back', () => {
    expect(page).toContain('<div id="root" inert></div>');
    expect(page.match(/Đang mở RiffEcho…/g)).toHaveLength(1);
    expect(page).toContain('role="status"');
    expect(page).toContain('prefers-reduced-motion');
  });
});
