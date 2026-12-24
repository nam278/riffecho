// @vitest-environment happy-dom
/**
 * The rage bar and the road to Linh Sơn stand out from their track in every
 * skin, light and dark (ruling R3), and the words on a card stay readable on
 * its tier's tint (S6). Fills and tints are read off the components, colours
 * off the stylesheet the mobile app mirrors.
 */
import { readFileSync } from 'node:fs';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  BATTLE_TIER_FRAMES,
  BattlePanel,
} from '@/components/game/BattlePanel';
import { dictationGameBattleView } from '@/components/game/battle-view';
import { NgoCardGrid } from '@/components/game/NgoCardGrid';
import { TierCounts } from '@/components/game/TierCounts';
import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
} from '@/lib/dictation-game';

const styles = readFileSync('app/sidepanel/style.css', 'utf8');

const SKINS = ['comic', 'studio', 'notebook', 'editorial', 'cassette'];
const COMBINATIONS = SKINS.flatMap((skin) => [
  [skin, 'light'],
  [skin, 'dark'],
]);

/** The token block of one skin in one mode. Comic is the root pair. */
function tokens(skin: string, mode: string): Record<string, string> {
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
function linear(oklch: string): number[] {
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

function ratio(one: number[], other: number[]): number {
  const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (light! + 0.05) / (dark! + 0.05);
}

const contrast = (one: string, other: string) =>
  ratio(linear(one), linear(other));

const encode = (v: number) =>
  v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
const decode = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;

/** A tint over a surface, blended as the browser does it. */
const tinted = (tint: number[], surface: number[], alpha: number) =>
  surface.map((under, i) =>
    decode(encode(tint[i]!) * alpha + encode(under) * (1 - alpha)),
  );

/** The token names of a bar's fill and of the track under it. */
let bars: { name: string; fill: string; track: string }[] = [];

const token = (element: Element) =>
  /(?:^|\s)bg-([a-z-]+)(?:\s|$)/.exec(element.className)![1]!;

beforeAll(async () => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  const profile = createDefaultDictationGameProfile();
  const view = dictationGameBattleView({
    profile: {
      ...profile,
      journey: { ...profile.journey, tribulation: 81 },
    },
    play: createDefaultDictationGamePlay(),
    reward: null,
    armedSkill: null,
  });
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(async () =>
    root.render(
      createElement(BattlePanel, {
        view,
        hero: null,
        foe: null,
        onArm: vi.fn(),
        onOpenCard: vi.fn(),
      }),
    ),
  );
  bars = [
    ['rage', '.riff-game__rage'],
    ['Linh Sơn road', '.riff-game__fill'],
  ].map(([name, selector]) => {
    const fill = host.querySelector(selector!)!;
    return {
      name: name!,
      fill: token(fill),
      track: token(fill.parentElement!),
    };
  });
  await act(async () => root.unmount());
});

describe('bar fills', () => {
  it.each(COMBINATIONS)('stand out at 3:1 in %s %s', (skin, mode) => {
    const colours = tokens(skin!, mode!);
    for (const bar of bars) {
      expect(
        contrast(colours[bar.fill]!, colours[bar.track]!),
        `${bar.name}: ${bar.fill} on ${bar.track}`,
      ).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('tier tints', () => {
  const tints = (['rare', 'epic'] as const).map((tier) => {
    const [, token, alpha] = /bg-([a-z-]+)\/(\d+)/.exec(
      BATTLE_TIER_FRAMES[tier],
    )!;
    return { tier, token: token!, alpha: Number(alpha) / 100 };
  });

  it.each(COMBINATIONS)('keep the words at 4.5:1 in %s %s', (skin, mode) => {
    const colours = tokens(skin!, mode!);
    // The small card lies on `card`, the large one on `popover`.
    for (const surface of ['card', 'popover']) {
      for (const { tier, token, alpha } of tints) {
        const ground = tinted(
          linear(colours[token]!),
          linear(colours[surface]!),
          alpha,
        );
        expect(
          ratio(linear(colours[`${surface}-foreground`]!), ground),
          `${tier} on ${surface}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

/** Renders `element` for as long as `read` looks at it. */
async function rendered<T>(
  element: ReturnType<typeof createElement>,
  read: (host: HTMLElement) => T,
): Promise<T> {
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(async () => root.render(element));
  const result = read(host);
  await act(async () => root.unmount());
  return result;
}

const background = (element: Element) =>
  /(?:^|\s)bg-([a-z-]+)(?:\/(\d+))?(?:\s|$)/.exec(element.className);

const textToken = (element: Element) =>
  /(?:^|\s)text-(foreground|muted-foreground|primary|card-foreground)(?:\s|$)/.exec(
    element.className,
  )![1]!;

describe('tier counts', () => {
  it('lie on an opaque card, so a tier has the colour it has in the grid', async () => {
    const tiles = await rendered(
      createElement(TierCounts, {
        label: 'Thẻ Quyển 1',
        value: '0/81',
        play: createDefaultDictationGamePlay(),
        heldNgoIds: [],
        volumeNumber: 1,
        onOpen: vi.fn(),
      }),
      (host) =>
        [...host.querySelectorAll('[data-tier]')].map((tile) => ({
          tier: tile.getAttribute('data-tier')!,
          frame: tile.className,
          ground: background(tile.parentElement!)?.slice(1) ?? [],
          text: textToken(tile),
        })),
    );

    expect(tiles.map((tile) => tile.tier)).toEqual(['common', 'rare', 'epic']);
    for (const tile of tiles) {
      // The card colour itself, not a tint of it.
      expect(tile.ground, tile.tier).toEqual(['card', undefined]);
      expect(tile.frame).toContain(
        BATTLE_TIER_FRAMES[tile.tier as 'common'],
      );
      const [, token, alpha = '100'] = background({
        className: tile.frame,
      } as Element)!;
      for (const [skin, mode] of COMBINATIONS) {
        const colours = tokens(skin!, mode!);
        const ground = tinted(
          linear(colours[token!]!),
          linear(colours.card!),
          Number(alpha) / 100,
        );
        expect(
          ratio(linear(colours[tile.text]!), ground),
          `${tile.tier} in ${skin} ${mode}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe('the chapter being walked', () => {
  it('writes its theme and its label at 4.5:1 in all ten pairs', async () => {
    const read = await rendered(
      createElement(NgoCardGrid, {
        chapters: [
          {
            chapter: 1,
            chapterName: 'tên chặng',
            theme: 'chủ đề',
            current: true,
            openedCount: 0,
            total: 9,
            lines: [],
          },
        ],
        run: 'now',
        volumeNumber: 1,
        currentLabel: 'Đang ở chặng này',
        headingLevel: 'h3',
        onOpen: vi.fn(),
      }),
      (host) => {
        const section = host.querySelector('section')!;
        const [theme, label] = [...section.querySelectorAll('p')];
        return {
          tint: background(section)!.slice(1),
          texts: [textToken(theme!), textToken(label!)],
          border: label!.className,
        };
      },
    );

    expect(read.border).toContain('border-primary');
    const [token, alpha] = read.tint;
    for (const [skin, mode] of COMBINATIONS) {
      const colours = tokens(skin!, mode!);
      // The extension's drawer is a card, the mobile screen the background.
      for (const surface of ['card', 'background']) {
        const ground = tinted(
          linear(colours[token!]!),
          linear(colours[surface]!),
          Number(alpha) / 100,
        );
        for (const text of read.texts) {
          expect(
            ratio(linear(colours[text]!), ground),
            `${text} on ${surface} in ${skin} ${mode}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});
