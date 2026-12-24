// @vitest-environment happy-dom
/**
 * The player lifecycle hook hands out the parsed captions while the YouTube
 * player is still mounting (cold start, mobile spec §8.2).
 */
import { createElement, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({
  ready: null as null | ((adapter: unknown) => void),
  video: { videoId: 'v1', transcript: { segments: [] } },
}));

vi.mock('@/state/library', () => ({
  loadPlayerOpen: async () => ({ video: env.video, resumeIndex: 2 }),
}));
vi.mock('@/platform/youtube-player', () => ({
  YouTubeMountError: class extends Error {},
  mountYouTubePlayer: () =>
    new Promise((resolve) => {
      env.ready = resolve;
    }),
}));

import { usePlayerMount, type PlayerState } from '@/state/use-player';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

describe('usePlayerMount', () => {
  it('carries the captions and resume sentence while the player mounts', async () => {
    let state: PlayerState | null = null;
    const storage = {} as never;
    function Probe() {
      const host = useRef<HTMLDivElement | null>(null);
      state = usePlayerMount(storage, 'v1', host);
      return createElement('div', { ref: host });
    }
    const root = createRoot(document.createElement('div'));
    await act(async () => {
      root.render(createElement(Probe));
    });
    expect(state).toEqual({
      status: 'loading',
      opened: { video: env.video, resumeIndex: 2 },
    });

    await act(async () => {
      env.ready?.({ seekTo: vi.fn(), destroy: vi.fn() });
    });
    expect((state as PlayerState | null)?.status).toBe('ready');
    await act(async () => {
      root.unmount();
    });
  });
});
