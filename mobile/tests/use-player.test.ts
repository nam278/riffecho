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
  mounts: 0,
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
      env.mounts += 1;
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

/** Auto-next changes the video under a mounted Player (mobile spec §6.3). */
describe('usePlayerMount on a change of video', () => {
  async function ready() {
    env.opened = {};
    env.mounts = 0;
    const next = { seekTo: vi.fn(), destroy: vi.fn() };
    const first = {
      seekTo: vi.fn(),
      destroy: vi.fn(),
      switchVideo: vi.fn(() => next),
    };
    const seen: Array<[string, string]> = [];
    const storage = {} as never;
    function Probe({ videoId, nonce }: { videoId: string; nonce: number }) {
      const host = useRef<HTMLDivElement | null>(null);
      const state = usePlayerMount(storage, videoId, host, nonce);
      seen.push([videoId, state.status]);
      return createElement('div', { ref: host });
    }
    const root = createRoot(document.createElement('div'));
    const render = async (videoId: string, nonce = 0) => {
      await act(async () => {
        root.render(createElement(Probe, { videoId, nonce }));
      });
    };
    await render('v1');
    await act(async () => {
      env.ready?.(first);
    });
    return { root, render, first, next, seen };
  }

  it('hands the new video to the player already mounted', async () => {
    const { root, render, first, next, seen } = await ready();
    seen.length = 0;
    env.opened = { captionGap: 'no-captions', resumePositionMs: 42_000 };

    await render('v2');

    expect(first.switchVideo).toHaveBeenCalledExactlyOnceWith('v2', 42_000);
    expect(env.mounts).toBe(1);
    expect(first.destroy).not.toHaveBeenCalled();
    // Never the last video's state under the new id.
    expect(seen[0]).toEqual(['v2', 'loading']);
    expect(seen.at(-1)).toEqual(['v2', 'ready']);
    await act(async () => {
      root.unmount();
    });
    expect(next.destroy).toHaveBeenCalledOnce();
  });

  it('mounts anew for a retry', async () => {
    const { root, render, first } = await ready();

    await render('v1', 1);

    expect(first.destroy).toHaveBeenCalledOnce();
    expect(env.mounts).toBe(2);
    await act(async () => {
      root.unmount();
    });
  });
});
