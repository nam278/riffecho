/**
 * The native launch screens and `#launch` of index.html draw one picture:
 * the icon's paper and mark, the same size, whatever the theme (mobile spec
 * §8.8).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const MOBILE = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const read = (path: string) => readFileSync(join(MOBILE, path), 'utf8');

const RES = 'android/app/src/main/res';
const JAVA = 'android/app/src/main/java/com/riffecho/app';
const ASSETS = 'ios/App/App/Assets.xcassets';
const page = read('index.html');
const icon = readFileSync(join(MOBILE, '../public/icon/icon.svg'), 'utf8');

/** The icon's own paper, for every skin and for light and dark. */
const CREAM = icon.match(/<rect[^>]*fill="(#[0-9A-F]{6})"/)![1]!.toLowerCase();

const hex = (parts: Record<string, string>) =>
  `#${['red', 'green', 'blue']
    .map((key) => Number(parts[key]).toString(16).padStart(2, '0'))
    .join('')}`;

const paths = (svg: string) =>
  [...svg.matchAll(/ d="([^"]+)"/g)].map((match) => match[1]!);

describe('the launch picture', () => {
  it('is on the icon’s cream in the page and on both platforms', () => {
    expect(CREAM).toBe('#f7ebd2');
    expect(page.toLowerCase()).toContain(`background: ${CREAM}`);
    expect(read(`${RES}/values/colors.xml`).toLowerCase()).toContain(CREAM);

    const colors = JSON.parse(
      read(`${ASSETS}/LaunchPaper.colorset/Contents.json`),
    ).colors as { color: { components: Record<string, string> } }[];
    expect(colors).toHaveLength(1);
    expect(hex(colors[0]!.color.components)).toBe(CREAM);
  });

  it('has no dark variant, so neither the device nor the app changes it', () => {
    expect(page).not.toContain('prefers-color-scheme');
    expect(existsSync(join(MOBILE, `${RES}/values-night/colors.xml`))).toBe(
      false,
    );
    for (const set of ['LaunchPaper.colorset', 'LaunchMark.imageset']) {
      expect(read(`${ASSETS}/${set}/Contents.json`)).not.toContain('dark');
    }
  });

  it('keeps dark bar icons over it, whatever the device mode', () => {
    const styles = read(`${RES}/values/styles.xml`);
    expect(styles).toContain(
      '<item name="android:windowLightStatusBar">true</item>',
    );
    expect(styles).toContain('name="android:windowLightNavigationBar"');
    expect(styles).not.toContain('launch_dark_icons');
    const java = read(`${JAVA}/MainActivity.java`);
    expect(java).toContain('SystemBarStyle.light(');
    // Android 12's exit puts the theme's icons back: they are asked for again.
    expect(java).toContain(
      'getBridge().onConfigurationChanged(getResources().getConfiguration())',
    );
    expect(read('ios/App/App/Info.plist')).toMatch(
      /<key>UIStatusBarStyle<\/key>\s*<string>UIStatusBarStyleDarkContent/,
    );
    // What the bar plugin applies on load, on both, until the page asks.
    expect(read('capacitor.config.ts')).toMatch(/style: 'LIGHT'/);
  });

  it('is the icon’s mark, the same drawing in the page and on Android', () => {
    const inline = page.slice(page.indexOf('<svg'), page.indexOf('</svg>'));
    const vector = read(`${RES}/drawable/launch_icon.xml`);
    // The icon without its square and frame, which the background stands for.
    expect(paths(inline)).toEqual(paths(icon));
    expect(inline).not.toContain('<rect');
    expect(vector).not.toContain(CREAM.toUpperCase());
    for (const d of paths(icon)) expect(vector).toContain(d);
    for (const color of ['#1B1A17', '#F2C94C', '#2F5D8A', '#D6422B']) {
      expect(inline).toContain(color);
      expect(vector).toContain(color);
    }
  });

  it('gives up its covers in order: native first, then the page', () => {
    const swift = read('ios/App/App/CapacitorView.swift');
    const java = read(`${JAVA}/MainActivity.java`);
    const web = read('src/app/launch-screen.ts');
    const ms = (source: string, name: string) =>
      Number(
        source.match(new RegExp(`${name}([\\d_]+)`))![1]!.replaceAll('_', ''),
      );
    const native = ms(java, 'long LAUNCH_LIMIT_MS = ');

    expect(native).toBe(10_000);
    expect(ms(swift, 'launchLimit: TimeInterval = ') * 1000).toBe(native);
    expect(ms(web, 'const UNCOVER_LIMIT_MS = ')).toBeGreaterThan(native);
    expect(ms(web, 'const LAUNCH_LIMIT_MS = ')).toBeGreaterThan(
      ms(web, 'const UNCOVER_LIMIT_MS = '),
    );
    expect(Number(page.match(/\}, (\d{5,})\);/)![1])).toBeGreaterThan(
      ms(web, 'const LAUNCH_LIMIT_MS = '),
    );
  });

  it('is 128 wide in the middle of the screen everywhere', () => {
    expect(page).toMatch(/<svg[^>]*width="128"[^>]*height="128"/);
    expect(page).toContain('calc(50% - 64px)');

    // Android draws the splash icon 288dp wide; 128 units sit at its middle.
    const vector = read(`${RES}/drawable/launch_icon.xml`);
    expect(vector).toContain('android:width="288dp"');
    expect(vector).toContain('android:viewportWidth="288"');
    // The mark's own middle is at 67,71 of the icon's box, which the page's
    // view box and the vector's shift both bring to the centre.
    expect(page).toContain('viewBox="3 7 128 128"');
    expect(vector).toContain('android:translateX="77"');
    expect(vector).toContain('android:translateY="73"');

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
