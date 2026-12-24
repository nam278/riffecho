// @vitest-environment happy-dom
/** Hành trình of the side panel: card counts by tier (ticket H3). */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { JourneyDrawer } from '@/features/dictation-game/components/JourneyDrawer';
import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
} from '@/lib/dictation-game';

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('Hành trình card counts', () => {
  it('counts the cards of the quyển by tier in place of the ngộ number', async () => {
    const base = createDefaultDictationGameProfile(0);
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
            },
          },
          play: {
            ...createDefaultDictationGamePlay(),
            tiers: { 'ngo-1': 'rare', 'ngo-2': 'epic' },
          },
          onOpenChange: vi.fn(),
          onOpenLibrary: vi.fn(),
          onPrestige: () => false,
          onReset: vi.fn(),
        }),
      ),
    );
    const counts = document.querySelector('[data-testid="tier-counts"]')!;

    expect(counts.textContent).toContain('Thẻ Quyển 1');
    expect(counts.textContent).toContain('3/81');
    expect(
      [...counts.querySelectorAll('li')].map((item) => item.textContent),
    ).toEqual(['Thường 1', 'Hiếm 1', 'Cực phẩm 1']);
    expect(document.body.textContent).not.toContain('Ngộ Q1');
  });
});
