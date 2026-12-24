// @vitest-environment happy-dom
/** Hành trình of the side panel: card counts by tier (ticket H3). */
import { readFileSync } from 'node:fs';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({ narrow: false }));
vi.mock('@/features/ai/hooks/useNarrowPanel', () => ({
  useNarrowPanel: () => env.narrow,
}));

import { JourneyDrawer } from '@/features/dictation-game/components/JourneyDrawer';
import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
} from '@/lib/dictation-game';
import { mutedMisses } from '@/tests/support/theme-contrast';

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  env.narrow = false;
});

async function mount(focusCards = false, journey: object = {}) {
  const base = createDefaultDictationGameProfile(0);
  const onOpenCards = vi.fn();
  const onOpenChange = vi.fn();
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
      root!.render(
        createElement(JourneyDrawer, {
          open: true,
          profile: {
            ...base,
            journey: {
              ...base.journey,
              tribulation: 3,
              ngos: ['ngo-1', 'ngo-2', 'ngo-3'],
              ...journey,
            },
          },
          play: {
            ...createDefaultDictationGamePlay(),
            tiers: { 'ngo-1': 'rare', 'ngo-2': 'epic' },
          },
          onOpenChange,
          onOpenLibrary: vi.fn(),
          onOpenCards,
          focusCards,
          onPrestige: () => false,
          onReset: vi.fn(),
        }),
      ),
  );
  const counts = document.querySelector<HTMLElement>(
    '[data-testid="tier-counts"]',
  )!;
  return { counts, onOpenCards, onOpenChange };
}

describe('Hành trình card counts', () => {
  it('counts the cards of the quyển by tier in place of the ngộ number', async () => {
    const { counts } = await mount();

    expect(counts.textContent).toContain('Thẻ Quyển 1');
    expect(counts.textContent).toContain('3/81');
    expect(
      [...counts.querySelectorAll('[data-tier]')].map((item) => item.textContent),
    ).toEqual(['Thường 1', 'Hiếm 1', 'Cực phẩm 1']);
    expect(document.body.textContent).not.toContain('Ngộ Q1');
  });

  it('opens the collection of the quyển from one button holding the block', async () => {
    const { counts, onOpenCards, onOpenChange } = await mount();

    expect(counts.tagName).toBe('BUTTON');
    expect(counts.className).toContain('min-h-11');
    expect(counts.querySelector('button')).toBeNull();
    expect(counts.querySelector('svg.lucide-chevron-right')).not.toBeNull();
    expect(counts.getAttribute('aria-label')).toBe(
      'Thẻ Quyển 1: 3/81. Thường 1, Hiếm 1, Cực phẩm 1. Mở Tàng Kinh Các',
    );

    await act(async () => counts.click());

    expect(onOpenCards).toHaveBeenCalledWith(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it.each([
    ['the sheet of a narrow panel', true],
    ['the dialog of a wide one', false],
  ])('takes the focus back in %s when the collection closes', async (_name, narrow) => {
    env.narrow = narrow;
    const { counts } = await mount(true);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(document.activeElement).toBe(counts);
  });
});

describe('the chapters walked', () => {
  it('keep their muted words at 4.5:1 in all ten pairs', async () => {
    // Chapter 1 cleared, chapter 2 passed without its page, chapter 3 current.
    await mount(false, { tribulation: 18, scriptures: ['chapter-1'] });
    const rows = [...document.querySelectorAll('ol > li')];

    expect(rows[2]!.getAttribute('aria-current')).toBe('step');
    expect(rows[1]!.textContent).not.toBe(rows[0]!.textContent);
    expect(
      mutedMisses(readFileSync('app/sidepanel/style.css', 'utf8'), rows),
    ).toEqual([]);
  });
});

describe('the chapters ahead', () => {
  const rows = () => [...document.querySelectorAll('ol > li')];

  it('take one row each until the learner opens one', async () => {
    await mount();
    const ahead = rows()[3]!;
    const toggle = ahead.querySelector('button')!;

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(ahead.textContent).toContain('Chặng 4');
    expect(ahead.textContent).toContain('0/9');
    expect(ahead.querySelector('[aria-label="Chưa tới"]')).not.toBeNull();
    const shut = ahead.textContent!.length;

    await act(async () => toggle.click());

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(ahead.textContent!.length).toBeGreaterThan(shut + 40);
    // The chapter being played stays open and is not a button.
    expect(rows()[0]!.querySelector('button')).toBeNull();
  });

  it('point at their details only while those are on the page', async () => {
    await mount();
    const toggle = rows()[3]!.querySelector('button')!;
    expect(toggle.hasAttribute('aria-controls')).toBe(false);

    await act(async () => toggle.click());

    expect(
      document.getElementById(toggle.getAttribute('aria-controls')!),
    ).not.toBeNull();
  });

  it('leave the level to the stats row', async () => {
    await mount();

    expect(document.body.textContent).not.toContain('Cấp 1');
  });

  it('write the current row in ink, not in the primary colour', async () => {
    await mount();
    const current = document.querySelector('ol > li[aria-current="step"]')!;

    expect(current.querySelectorAll('p.text-primary')).toHaveLength(0);
    expect(current.className).toContain('border-primary');
  });
});
