/**
 * WCAG contrast of the theme tokens, read from the stylesheet text (the mobile
 * app mirrors the extension's blocks). Only the tests of both apps use it; it
 * lives here because mobile may import nothing else of the root but
 * `components/`.
 */
const SKINS = ['comic', 'studio', 'notebook', 'editorial', 'cassette'];

/** Every skin, light and dark. */
export const COMBINATIONS = SKINS.flatMap((skin) => [
  [skin, 'light'],
  [skin, 'dark'],
]);

/** The token block of one skin in one mode. Comic is the root pair. */
export function tokens(
  styles: string,
  skin: string,
  mode: string,
): Record<string, string> {
  const selector =
    skin === 'comic'
      ? mode === 'dark'
        ? '.dark'
        : ':root'
      : `[data-theme-style="${skin}"]${mode === 'dark' ? '.dark' : ''}`;
  const start = styles.indexOf(`\n${selector} {`);
  const block = styles.slice(start, styles.indexOf('\n}', start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*oklch\(([^)/]+)\)/g)].map((match) => [
      match[1]!,
      match[2]!,
    ]),
  );
}

/** An `oklch` triple as linear sRGB. */
export function linear(oklch: string): number[] {
  const [L, C, H] = oklch.trim().split(/\s+/).map(Number) as number[];
  const a = C! * Math.cos((H! * Math.PI) / 180);
  const b = C! * Math.sin((H! * Math.PI) / 180);
  const l = (L! + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L! - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L! - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return [
    clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

const luminance = ([r, g, b]: number[]) =>
  0.2126 * r! + 0.7152 * g! + 0.0722 * b!;

export function ratio(one: number[], other: number[]): number {
  const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (light! + 0.05) / (dark! + 0.05);
}

export const contrast = (one: string, other: string) =>
  ratio(linear(one), linear(other));

const encode = (v: number) =>
  v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
const decode = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;

/** A tint over a surface, blended as the browser does it. */
export const tinted = (tint: number[], surface: number[], alpha: number) =>
  surface.map((under, i) =>
    decode(encode(tint[i]!) * alpha + encode(under) * (1 - alpha)),
  );

/** `bg-token` or `bg-token/alpha` of a class list. */
export const background = (element: Element) =>
  /(?:^|\s)bg-([a-z-]+)(?:\/(\d+))?(?:\s|$)/.exec(element.className);

/**
 * Where the muted words of `rows` miss 4.5:1 on their row's own ground, over
 * either surface a screen lays it on.
 */
export function mutedMisses(
  styles: string,
  rows: readonly Element[],
): string[] {
  const misses: string[] = [];
  rows.forEach((row, index) => {
    if (row.querySelector('.text-muted-foreground') === null) return;
    const [, token, alpha = '100'] = background(row)!;
    for (const [skin, mode] of COMBINATIONS) {
      const colours = tokens(styles, skin!, mode!);
      for (const surface of ['card', 'background']) {
        const ground = tinted(
          linear(colours[token!]!),
          linear(colours[surface]!),
          Number(alpha) / 100,
        );
        const value = ratio(linear(colours['muted-foreground']!), ground);
        if (value < 4.5) {
          misses.push(
            `row ${index + 1}, ${skin} ${mode} over ${surface}: ${value.toFixed(2)}`,
          );
        }
      }
    }
  });
  return misses;
}
