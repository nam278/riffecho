// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://www.youtube.com/watch?v=vidvidvid01" }
/**
 * A lookup from the page subtitle strip pauses the video itself (#210). That
 * pause is not the learner's, so the pass waits for the card to close. Only
 * the strip's lookup state is faked: cards, and the two ways to open one.
 */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LookupCard } from '@/lib/lookup-stack';

import { anchor, startExtension, type Extension } from './support/panel-harness';

type Selection = (
  text: string,
  at: typeof anchor,
  parent: string | null,
) => Promise<unknown>;

const strip = vi.hoisted(() => ({
  setCards: (_cards: unknown[]) => {},
  select: null as unknown,
  lookUpInstead: () => {},
}));

vi.mock('@/features/lookup/hooks/useTextLookup', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('@/features/lookup/hooks/useTextLookup')
    >();
  const { useCallback, useState } = await import('react');
  return {
    ...actual,
    useTextLookup: (
      options: Parameters<typeof actual.useTextLookup>[0],
    ) => {
      const [cards, setCards] = useState<LookupCard[]>([]);
      const closeAll = useCallback(() => setCards([]), []);
      const real = actual.useTextLookup(options);
      if (options.scope !== 'page') return real;
      strip.setCards = setCards as (next: unknown[]) => void;
      strip.select = options.onSelection;
      // Submits nothing, as for a phrase the dictionary cannot take.
      return { ...real, cards, closeAll, submitRoot: () => {} };
    },
  };
});
vi.mock('@/features/lookup/components/LookupStack', () => ({
  LookupStack: () => null,
}));
vi.mock('@/features/lookup/components/SentenceExplainCard', () => ({
  SentenceExplainCard: ({ onLookup }: { onLookup: () => void }) => {
    strip.lookUpInstead = onLookup;
    return null;
  },
}));

const MARK = 'data-riff-lookup-pause';
const CARD = { id: 'c1', generation: 1, status: 'loading', text: 'climate' };

let ext: Extension;
let unmountStrip = () => {};

afterEach(async () => {
  await act(async () => unmountStrip());
  await ext.dispose();
});

/** The real strip over the page, and a Luyện sample playing under it. */
async function playSampleUnderStrip() {
  ext = await startExtension();
  const { PageSubtitleBar } = await import(
    '@/features/page-subtitle/components/PageSubtitleBar'
  );
  const { pickPageSubtitleSettings } = await import('@/lib/page-subtitle');
  const { DEFAULT_SETTINGS } = await import('@/lib/storage');

  const host = document.createElement('div');
  host.setAttribute('data-riff-page-subtitle', '');
  const shadowRoot = host.attachShadow({ mode: 'open' });
  const container = shadowRoot.appendChild(document.createElement('div'));
  document.body.appendChild(host);
  const root = createRoot(container);
  unmountStrip = () => root.unmount();
  await ext.run(() =>
    root.render(
      createElement(PageSubtitleBar, {
        settings: pickPageSubtitleSettings(DEFAULT_SETTINGS, 'key', true),
        shadowRoot,
        text: 'Climate talks resume today',
        translation: null,
      }),
    ),
  );

  await ext.run(() => ext.panel().handleModeChange('practice'));
  await ext.wait(1500);
  await ext.run(() => ext.panel().handlePlay());
  await ext.wait(300);
  expect(ext.clock.paused).toBe(false);
  return host;
}

const openCard = () => ext.run(() => strip.setCards([CARD]));
const closeCard = () => ext.run(() => strip.setCards([]));
const pauseOnPage = async () => {
  await ext.run(() => ext.video.pause());
  await ext.wait(500);
};

describe('a strip lookup while a sample plays', () => {
  it('holds the pass, which still stops at the end of the sentence', async () => {
    await playSampleUnderStrip();
    await openCard();
    expect(ext.clock.paused).toBe(true);
    await ext.wait(500);
    expect(ext.store.getState().loopPhase).toBe('playing');

    await closeCard();
    expect(ext.clock.paused).toBe(false);
    await ext.wait(3000);

    expect(ext.clock.paused).toBe(true);
    expect(ext.clock.now()).toBeLessThan(2);
  });

  it('ends the pass at a pause on the page once the video has played again', async () => {
    await playSampleUnderStrip();
    await openCard();
    await ext.wait(200);
    // Play on YouTube with the card still open.
    await ext.run(() => ext.video.play());
    await ext.wait(100);

    await pauseOnPage();

    expect(ext.store.getState().loopPhase).toBe('idle');
  });

  it('drops the mark left on a strip that never gave the video back', async () => {
    const host = await playSampleUnderStrip();
    await ext.run(() => ext.panel().session.stopRiff());
    // As after an extension reload: the old strip stays, marked.
    host.setAttribute(MARK, '');
    await ext.run(() => ext.panel().handlePlay());
    await ext.wait(300);

    await pauseOnPage();

    expect(ext.store.getState().loopPhase).toBe('idle');
  });

  it('takes the mark back when the card goes without giving the video back', async () => {
    const host = await playSampleUnderStrip();
    await ext.run(() =>
      (strip.select as Selection)('climate talks resume', anchor, null),
    );
    expect(host.hasAttribute(MARK)).toBe(true);

    await ext.run(() => strip.lookUpInstead());

    expect(host.hasAttribute(MARK)).toBe(false);
  });

  it('takes the mark back when the strip goes away', async () => {
    const host = await playSampleUnderStrip();
    await openCard();
    expect(host.hasAttribute(MARK)).toBe(true);

    await act(async () => unmountStrip());

    expect(host.hasAttribute(MARK)).toBe(false);
  });
});
