// @vitest-environment happy-dom
/**
 * The panel asks for the translated lines of the sentence's cell of the
 * timeline, the same stretch the list maps, not its playback range.
 */
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { usePanelState } from '@/app/sidepanel/use-panel-state';
import { useRiffStore } from '@/app/sidepanel/store';
import { useRiffTranslation } from '@/features/translation/hooks/useRiffTranslation';

vi.mock('@/features/translation/hooks/useRiffTranslation', () => ({
  useRiffTranslation: vi.fn(() => ({ activeSource: null, status: 'idle' })),
}));
vi.mock('@/features/session/hooks/useRiffSession', () => ({
  useRiffSession: () => ({
    playRangeOnce: vi.fn(),
    stopRiff: vi.fn(),
    setVideoRate: vi.fn(),
  }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const listeners = { addListener: vi.fn(), removeListener: vi.fn() };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('panel translation range', () => {
  it('reaches the next sentence, past this one’s end', async () => {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async () => ({})),
          set: vi.fn(async () => undefined),
          remove: vi.fn(async () => undefined),
        },
        onChanged: listeners,
      },
      runtime: { sendMessage: vi.fn(async () => ({})), onMessage: listeners },
    });
    const segments = [
      { id: 'a', startMs: 0, endMs: 2_000, text: 'first sentence' },
      { id: 'b', startMs: 6_000, endMs: 8_000, text: 'second sentence' },
    ];
    useRiffStore.setState({
      status: 'ready',
      videoId: 'abcdefghijk',
      segments,
      activeSegmentId: 'a',
      currentTimeMs: 1_000,
    });

    function Probe() {
      usePanelState();
      return null;
    }
    const root = createRoot(document.createElement('div'));
    await act(async () => {
      root.render(createElement(Probe));
    });

    expect(vi.mocked(useRiffTranslation).mock.lastCall?.[0].range).toEqual({
      startMs: 0,
      endMs: 6_000,
    });
    await act(async () => {
      root.unmount();
    });
  });
});
