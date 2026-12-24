// @vitest-environment happy-dom
/**
 * The list's row queue with no Translator in the browser (the in-page iframe,
 * older Chrome) and the on-device source chosen. The queue restarts itself
 * while it has rows left, so a row it can never translate has to leave it.
 */
import { createHook } from 'node:async_hooks';

import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { useSegmentTranslations } from '@/features/translation/hooks/useSegmentTranslations';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const segments = [
  { id: 'a', startMs: 0, endMs: 2_000, text: 'first sentence' },
  { id: 'b', startMs: 3_000, endMs: 5_000, text: 'second sentence' },
];

function input(enabled: boolean): Parameters<typeof useSegmentTranslations>[0] {
  return {
    enabled,
    source: 'on-device',
    preferAiOverOnDevice: false,
    preferVietnameseCaptions: true,
    resolvedSource: 'on-device',
    activeStatus: 'unavailable',
    activeFailure: null,
    activeAiFallback: null,
    videoId: 'abcdefghijk',
    segments,
    activeId: null,
    visibleIds: ['a', 'b'],
    youtubeCues: null,
    youtubeFallbackCues: null,
    youtubeCuesTranslated: null,
    activeTranslation: null,
    ensureYoutubeFallback: () => null,
    youtubeFallbackPending: false,
    ai: {
      revision: 0,
      sessionId: 'session',
      getRequestConfig: vi.fn(async () => null),
    } as unknown as Parameters<typeof useSegmentTranslations>[0]['ai'],
  };
}

/**
 * Promises made while a fixed number of microtasks go by. A queue that keeps
 * restarting itself adds its own on every turn. Bounded, so a queue that
 * spins fails the test instead of hanging it.
 */
async function promisesOverMicrotasks(turns: number): Promise<number> {
  let made = 0;
  const hook = createHook({
    init(_id, type) {
      if (type === 'PROMISE') made += 1;
    },
  }).enable();
  for (let turn = 0; turn < turns; turn += 1) await null;
  hook.disable();
  return made;
}

describe('row queue without a Translator', () => {
  it('drops the rows instead of restarting itself forever', async () => {
    expect('Translator' in globalThis).toBe(false);
    function Probe(props: { enabled: boolean }) {
      useSegmentTranslations(input(props.enabled));
      return null;
    }
    const host = document.createElement('div');
    const root = createRoot(host);
    // A synchronous act: an awaited one ends on a macrotask, which a spinning
    // queue would never let run.
    act(() => root.render(createElement(Probe, { enabled: true })));

    await promisesOverMicrotasks(50);
    const afterwards = await promisesOverMicrotasks(200);
    // Turning translation off empties the queue, which also ends a spin, so
    // the baseline below is measured on a quiet hook either way.
    act(() => root.render(createElement(Probe, { enabled: false })));
    await promisesOverMicrotasks(50);
    const quiet = await promisesOverMicrotasks(200);
    act(() => root.unmount());

    expect(afterwards - quiet).toBeLessThan(20);
  });
});
