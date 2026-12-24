// @vitest-environment happy-dom
/** The side panel opens a fallen boss's page after its strike (ruling R2). */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { DictationGameBossPage } from '@/features/dictation-game/components/DictationGameBossPage';
import type {
  DictationGameReward,
  DictationGameScriptureId,
} from '@/lib/dictation-game';

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => vi.useRealTimers());

/** A check that brought a boss down, as far as the page reads it. */
const killing = {
  scriptureId: 'chapter-1',
  xpDelta: 100,
  streak: 1,
} as unknown as DictationGameReward;

async function mount() {
  vi.useFakeTimers();
  document.body.innerHTML = '';
  const root = createRoot(
    document.body.appendChild(document.createElement('div')),
  );
  const render = (
    scriptureId: DictationGameScriptureId | null,
    seen: {
      shownReward?: DictationGameReward | null;
      recording?: boolean;
      checked?: boolean;
    } = {},
  ) =>
    act(async () =>
      root.render(
        createElement(DictationGameBossPage, {
          scriptureId,
          reward: killing,
          shownReward: killing,
          checked: true,
          sentence: 'a',
          recording: false,
          scriptures: [],
          saveStatus: 'saved',
          prestige: null,
          onPrestige: vi.fn(),
          onClose: vi.fn(),
          ...seen,
        }),
      ),
    );
  await render(null);
  return { render, unmount: () => act(async () => root.unmount()) };
}

const page = () => document.querySelector('[data-testid="battle-page"]');
const advance = (ms: number) =>
  act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

describe('DictationGameBossPage', () => {
  it('waits for the strike before it opens', async () => {
    const view = await mount();

    await view.render('chapter-1');
    await advance(850);
    expect(page()).toBeNull();

    await advance(100);
    expect(page()).not.toBeNull();

    await view.unmount();
  });

  it('opens as soon as the strike is no longer on screen', async () => {
    const view = await mount();

    await view.render('chapter-1');
    await view.render('chapter-1', { shownReward: null });
    expect(page()).not.toBeNull();

    await view.unmount();
  });

  it('waits for a running take to end', async () => {
    const view = await mount();

    await view.render('chapter-1', { recording: true });
    await advance(2_000);
    expect(page()).toBeNull();

    await view.render('chapter-1');
    expect(page()).not.toBeNull();

    await view.unmount();
  });
});
