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
  opened: {} as Record<string, unknown>,
  signal: undefined as AbortSignal | undefined,
}));

vi.mock('@/state/library', () => ({
  loadPlayerOpen: async (
    _storage: unknown,
    _videoId: string,
    deps: { signal?: AbortSignal } = {},
  ) => {
    env.signal = deps.signal;
    return { video: env.video, resumeIndex: 2, ...env.opened };
  },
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
    expect(env.signal?.aborted).toBe(false);
    await act(async () => {
      root.unmount();
    });
    // Leaving stops a caption fetch still going.
    expect(env.signal?.aborted).toBe(true);
  });

  it('seeks a video without sentences to the minute it was left', async () => {
    env.opened = { captionGap: 'no-captions', resumePositionMs: 185_000 };
    const seekTo = vi.fn();
    const storage = {} as never;
    function Probe() {
      const host = useRef<HTMLDivElement | null>(null);
      usePlayerMount(storage, 'v1', host);
      return createElement('div', { ref: host });
    }
    const root = createRoot(document.createElement('div'));
    await act(async () => {
      root.render(createElement(Probe));
    });
    await act(async () => {
      env.ready?.({ seekTo, destroy: vi.fn() });
    });

    expect(seekTo.mock.calls).toEqual([[185_000]]);
    await act(async () => {
      root.unmount();
    });
  });
});
