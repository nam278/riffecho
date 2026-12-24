// @vitest-environment happy-dom
/** The side panel opens a fallen boss's page after its strike (ruling R2). */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { DictationGameBossPage } from '@/features/dictation-game/components/DictationGameBossPage';
import type { DictationGameScriptureId } from '@/lib/dictation-game';

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => vi.useRealTimers());

describe('DictationGameBossPage', () => {
  it('waits for the strike before it opens', async () => {
    vi.useFakeTimers();
    const root = createRoot(
      document.body.appendChild(document.createElement('div')),
    );
    const render = (scriptureId: DictationGameScriptureId | null) =>
      act(async () =>
        root.render(
          createElement(DictationGameBossPage, {
            scriptureId,
            reward: null,
            scriptures: [],
            saveStatus: 'saved',
            prestige: null,
            onPrestige: vi.fn(),
            onClose: vi.fn(),
          }),
        ),
      );
    const page = () => document.querySelector('[data-testid="battle-page"]');

    await render(null);
    await render('chapter-1');
    await act(async () => void (await vi.advanceTimersByTimeAsync(850)));
    expect(page()).toBeNull();

    await act(async () => void (await vi.advanceTimersByTimeAsync(100)));
    expect(page()).not.toBeNull();

    await act(async () => root.unmount());
  });
});
