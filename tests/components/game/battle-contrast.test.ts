// @vitest-environment happy-dom
/**
 * The rage bar and the road to Linh Sơn stand out from their track in every
 * skin, light and dark (ruling R3). The fill is read off the panel, the
 * colours off the stylesheet the mobile app mirrors.
 */
import { readFileSync } from 'node:fs';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { BattlePanel } from '@/components/game/BattlePanel';
import { dictationGameBattleView } from '@/components/game/battle-view';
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

/** Relative luminance of an `oklch` triple. */
function luminance(oklch: string): number {
  const [L, C, H] = oklch.trim().split(/\s+/).map(Number) as number[];
  const a = C! * Math.cos((H! * Math.PI) / 180);
  const b = C! * Math.sin((H! * Math.PI) / 180);
  const l = (L! + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L! - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L! - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return (
    0.2126 * clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) +
    0.7152 * clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) +
    0.0722 * clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  );
}

function contrast(one: string, other: string): number {
  const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (light! + 0.05) / (dark! + 0.05);
}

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
