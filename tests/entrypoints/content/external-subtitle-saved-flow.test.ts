// @vitest-environment happy-dom
/**
 * External-subtitle content-script saved flow (#291): saved-load backoff
 * retries, restore hint state, late-response safety, and flushing a pending
 * debounced offset save before a SPA page change.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  EXTERNAL_SUBTITLE_SETTINGS_REQUEST,
  pickExternalSubtitleSettings,
} from '@/lib/external-subtitle-settings';
import { DEFAULT_SETTINGS } from '@/lib/storage';
import type { ExternalSubtitleTrack } from '@/lib/external-subtitle';
import type { ExternalSubtitleSavedRecord } from '@/lib/external-subtitle-saved';

type SurfaceProps = {
  track: ExternalSubtitleTrack | null;
  secondaryTrack: ExternalSubtitleTrack | null;
  offsetSeconds: number;
  secondaryOffsetSeconds: number;
  restoredFromSaved?: boolean;
  onTrackChange: (
    slot: 'primary' | 'secondary',
    track: ExternalSubtitleTrack,
  ) => void;
  onOffsetChange: (slot: 'primary' | 'secondary', offsetSeconds: number) => void;
  onRemoveTrack: (slot: 'primary' | 'secondary') => void;
};

const rootMock = vi.hoisted(() => ({
  props: null as SurfaceProps | null,
}));

vi.mock('react-dom/client', () => ({
  createRoot: () => ({
    render: (element: { props?: SurfaceProps } | null) => {
      rootMock.props = element?.props ?? null;
    },
    unmount: () => {},
  }),
}));

vi.mock('@/features/external-subtitle/components/ExternalSubtitleSurface', () => ({
  ExternalSubtitleSurface: () => null,
}));

vi.mock('wxt/utils/content-script-ui/shadow-root', () => ({
  createShadowRootUi: async (
    _ctx: unknown,
    options: {
      onMount: (
        container: HTMLElement,
        shadow: ShadowRoot,
        host: HTMLElement,
      ) => unknown;
      onRemove: (mounted: unknown) => void;
    },
  ) => {
    const host = document.createElement('div');
    const container = document.createElement('div');
    let mounted: unknown;
    const ui = {
      shadowHost: host,
      mounted: undefined as unknown,
      mount() {
        document.body.append(host);
        mounted = options.onMount(
          container,
          host.attachShadow({ mode: 'open' }),
          host,
        );
        ui.mounted = mounted;
      },
      remove() {
        options.onRemove(mounted);
        host.remove();
      },
    };
    return ui;
  },
}));

const track: ExternalSubtitleTrack = {
  name: 'movie.en.srt',
  cues: [{ startMs: 1_000, endMs: 2_000, text: 'Hello there' }],
};

const secondaryTrack: ExternalSubtitleTrack = {
  name: 'movie.vi.srt',
  cues: [{ startMs: 1_000, endMs: 2_000, text: 'Xin chào' }],
};

function savedRecord(
  offsetSeconds = 1.5,
  pageKey = 'https://films.example/watch?ep=2',
  secondaryOffsetSeconds = 0,
  secondary?: ExternalSubtitleTrack,
): ExternalSubtitleSavedRecord {
  return {
    version: 1,
    pageKey,
    primary: track,
    ...(secondary === undefined ? {} : { secondary }),
    offsetSeconds,
    secondaryOffsetSeconds,
    updatedAt: 10,
  };
}

let invalidate: (() => void) | null = null;
let sendMessage: ReturnType<typeof vi.fn>;
let calls: Array<{
  type?: string;
  pageKey?: string;
  offsetSeconds?: number;
  secondaryOffsetSeconds?: number;
  primary?: ExternalSubtitleTrack;
  secondary?: ExternalSubtitleTrack;
}>;
let loadResponder: (call: number) => Promise<unknown>;

async function startContent(): Promise<void> {
  const script = (await import('@/entrypoints/external-subtitle.content'))
    .default as unknown as {
    main: (ctx: { onInvalidated: (cb: () => void) => void }) => Promise<void>;
  };
  await script.main({
    onInvalidated: (cb) => {
      invalidate = cb;
    },
  });
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  rootMock.props = null;
  invalidate = null;
  calls = [];
  let loadCount = 0;
  loadResponder = async () => ({ ok: true, record: null });
  sendMessage = vi.fn(async (message: unknown) => {
    const request = message as {
      type?: string;
      pageKey?: string;
      offsetSeconds?: number;
      secondaryOffsetSeconds?: number;
    };
    calls.push(request);
    if (request.type === 'GET_EXTERNAL_SUBTITLE_SETTINGS') {
      return { ok: true, settings: pickExternalSubtitleSettings(DEFAULT_SETTINGS) };
    }
    if (request.type === 'LOAD_EXTERNAL_SUBTITLE_SAVED') {
      loadCount += 1;
      return loadResponder(loadCount);
    }
    if (
      request.type === 'SAVE_EXTERNAL_SUBTITLE_SAVED' ||
      request.type === 'DELETE_EXTERNAL_SUBTITLE_SAVED' ||
      request.type === 'CLEAR_EXTERNAL_SUBTITLE_SAVED'
    ) {
      return { ok: true };
    }
    return { ok: true };
  });
  (
    window as unknown as { happyDOM: { setURL: (url: string) => void } }
  ).happyDOM.setURL('https://films.example/watch?ep=2&utm_source=x#t=1');
  document.body.innerHTML = '<video></video>';
  const video = document.querySelector('video') as HTMLVideoElement;
  video.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      right: 640,
      bottom: 360,
      width: 640,
      height: 360,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    value: false,
  });
  vi.stubGlobal('defineContentScript', (definition: unknown) => definition);
  vi.stubGlobal('chrome', {
    runtime: {
      onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
      sendMessage,
    },
  });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
    window.setTimeout(() => callback(0), 0),
  );
  vi.stubGlobal('cancelAnimationFrame', (id: number) =>
    window.clearTimeout(id),
  );
});

afterEach(() => {
  invalidate?.();
  invalidate = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  rootMock.props = null;
  document.body.replaceChildren();
});

const loadCalls = () =>
  calls.filter((call) => call.type === 'LOAD_EXTERNAL_SUBTITLE_SAVED');

describe('external-subtitle content saved flow', () => {
  it('backs off between saved-load retries and restores the record when it succeeds', async () => {
    loadResponder = async (call) => {
      if (call === 1) {
        throw new Error('worker waking');
      }
      if (call === 2) {
        return { ok: false, error: 'unavailable' };
      }
      return { ok: true, record: savedRecord(1.5) };
    };
    await startContent();
    await vi.advanceTimersByTimeAsync(0);
    expect(loadCalls()).toHaveLength(1);
    expect(rootMock.props?.track).toBeNull();

    // First retry waits ~300ms, not the old immediate tick retry.
    await vi.advanceTimersByTimeAsync(299);
    expect(loadCalls()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(loadCalls()).toHaveLength(2);

    // Second failure backs off further (600ms).
    await vi.advanceTimersByTimeAsync(300);
    expect(loadCalls()).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(300);
    expect(loadCalls()).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(0);

    expect(rootMock.props?.track?.name).toBe('movie.en.srt');
    expect(rootMock.props?.offsetSeconds).toBe(1.5);
    expect(rootMock.props?.secondaryOffsetSeconds).toBe(0);
    expect(rootMock.props?.restoredFromSaved).toBe(true);
  });

  it('restores both offsets from a saved record', async () => {
    loadResponder = async () => ({
      ok: true,
      record: {
        version: 1,
        pageKey: 'https://films.example/watch?ep=2',
        primary: track,
        secondary: secondaryTrack,
        offsetSeconds: -1.2,
        secondaryOffsetSeconds: 2.4,
        updatedAt: 10,
      },
    });
    await startContent();
    await vi.advanceTimersByTimeAsync(0);
    expect(rootMock.props?.offsetSeconds).toBe(-1.2);
    expect(rootMock.props?.secondaryOffsetSeconds).toBe(2.4);
  });

  it('treats a legacy saved record without a secondary offset as 0', async () => {
    loadResponder = async () => ({
      ok: true,
      record: {
        version: 1,
        pageKey: 'https://films.example/watch?ep=2',
        primary: track,
        offsetSeconds: 3,
        updatedAt: 10,
      },
    });
    await startContent();
    await vi.advanceTimersByTimeAsync(0);
    expect(rootMock.props?.offsetSeconds).toBe(3);
    expect(rootMock.props?.secondaryOffsetSeconds).toBe(0);
  });

  it('clears the restored hint when the primary offset is changed', async () => {
    loadResponder = async () => ({
      ok: true,
      record: savedRecord(1, 'https://films.example/watch?ep=2', -1, secondaryTrack),
    });
    await startContent();
    await vi.advanceTimersByTimeAsync(0);
    expect(rootMock.props?.restoredFromSaved).toBe(true);

    rootMock.props!.onOffsetChange('primary', 0.5);
    expect(rootMock.props?.offsetSeconds).toBe(0.5);
    expect(rootMock.props?.restoredFromSaved).toBe(false);
  });

  it('clears the restored hint when the secondary offset is changed', async () => {
    loadResponder = async () => ({
      ok: true,
      record: savedRecord(1, 'https://films.example/watch?ep=2', -1, secondaryTrack),
    });
    await startContent();
    await vi.advanceTimersByTimeAsync(0);
    expect(rootMock.props?.restoredFromSaved).toBe(true);

    rootMock.props!.onOffsetChange('secondary', 2.5);
    expect(rootMock.props?.secondaryOffsetSeconds).toBe(2.5);
    expect(rootMock.props?.restoredFromSaved).toBe(false);
  });

  it('treats an unreadable saved record as absent without retrying', async () => {
    loadResponder = async () => ({ ok: true, record: { version: 9 } });
    await startContent();
    await vi.advanceTimersByTimeAsync(0);
    expect(rootMock.props?.track).toBeNull();
    expect(rootMock.props?.restoredFromSaved).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(loadCalls()).toHaveLength(1);
  });

  it('saves both offsets and clamps the secondary one', async () => {
    loadResponder = async () => ({
      ok: true,
      record: savedRecord(0, 'https://films.example/watch?ep=2', 0, secondaryTrack),
    });
    await startContent();
    await vi.advanceTimersByTimeAsync(0);
    expect(rootMock.props?.secondaryTrack?.name).toBe('movie.vi.srt');
    expect(rootMock.props?.restoredFromSaved).toBe(true);

    rootMock.props!.onOffsetChange('secondary', 9999);
    expect(rootMock.props?.restoredFromSaved).toBe(false);
    expect(rootMock.props?.offsetSeconds).toBe(0);
    expect(rootMock.props?.secondaryOffsetSeconds).toBe(3600);
    await vi.advanceTimersByTimeAsync(400);
    const savesAfterSecondary = calls.filter(
      (call) => call.type === 'SAVE_EXTERNAL_SUBTITLE_SAVED',
    );
    expect(savesAfterSecondary[savesAfterSecondary.length - 1]).toMatchObject({
      type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
      pageKey: 'https://films.example/watch?ep=2',
      offsetSeconds: 0,
      secondaryOffsetSeconds: 3600,
    });
    expect(
      savesAfterSecondary[savesAfterSecondary.length - 1]?.secondary?.name,
    ).toBe('movie.vi.srt');

    rootMock.props!.onOffsetChange('primary', -0.4);
    await vi.advanceTimersByTimeAsync(400);
    const savesAfterPrimary = calls.filter(
      (call) => call.type === 'SAVE_EXTERNAL_SUBTITLE_SAVED',
    );
    expect(savesAfterPrimary[savesAfterPrimary.length - 1]).toMatchObject({
      pageKey: 'https://films.example/watch?ep=2',
      offsetSeconds: -0.4,
      secondaryOffsetSeconds: 3600,
    });
  });

  it('resets both offsets when the current subtitle is removed and the secondary offset when that track is removed', async () => {
    loadResponder = async () => ({
      ok: true,
      record: savedRecord(1, 'https://films.example/watch?ep=2', -2, secondaryTrack),
    });
    await startContent();
    await vi.advanceTimersByTimeAsync(0);
    expect(rootMock.props?.secondaryOffsetSeconds).toBe(-2);

    rootMock.props!.onRemoveTrack('secondary');
    expect(rootMock.props?.secondaryTrack).toBeNull();
    expect(rootMock.props?.secondaryOffsetSeconds).toBe(0);
    expect(rootMock.props?.offsetSeconds).toBe(1);

    rootMock.props!.onRemoveTrack('primary');
    expect(rootMock.props?.track).toBeNull();
    expect(rootMock.props?.offsetSeconds).toBe(0);
    expect(rootMock.props?.secondaryOffsetSeconds).toBe(0);
  });

  it('flushes a pending debounced offset save before a SPA page change', async () => {
    loadResponder = async () => ({ ok: true, record: savedRecord(0) });
    await startContent();
    await vi.advanceTimersByTimeAsync(0);
    expect(rootMock.props?.restoredFromSaved).toBe(true);
    const saveCallsBefore = calls.filter(
      (call) => call.type === 'SAVE_EXTERNAL_SUBTITLE_SAVED',
    ).length;

    rootMock.props!.onOffsetChange('primary', 1.2);
    // SPA navigates before the 400ms debounce fires (next tick at 300ms).
    (
      window as unknown as { happyDOM: { setURL: (url: string) => void } }
    ).happyDOM.setURL('https://films.example/watch?ep=3');
    loadResponder = async () => ({ ok: true, record: null });
    await vi.advanceTimersByTimeAsync(300);
    await vi.advanceTimersByTimeAsync(0);

    const saves = calls.filter(
      (call) => call.type === 'SAVE_EXTERNAL_SUBTITLE_SAVED',
    );
    expect(saves.length).toBe(saveCallsBefore + 1);
    expect(saves[saves.length - 1]).toMatchObject({
      pageKey: 'https://films.example/watch?ep=2',
      offsetSeconds: 1.2,
      secondaryOffsetSeconds: 0,
    });
    // The new page starts clean and the old page's hint is gone.
    expect(rootMock.props?.track).toBeNull();
    expect(rootMock.props?.offsetSeconds).toBe(0);
    expect(rootMock.props?.secondaryOffsetSeconds).toBe(0);
    expect(rootMock.props?.restoredFromSaved).toBe(false);
  });

  it('flushes both pending offsets on pagehide before the debounce fires', async () => {
    loadResponder = async () => ({
      ok: true,
      record: savedRecord(0, 'https://films.example/watch?ep=2', 0, secondaryTrack),
    });
    await startContent();
    await vi.advanceTimersByTimeAsync(0);

    rootMock.props!.onOffsetChange('primary', 0.5);
    rootMock.props!.onOffsetChange('secondary', -1.5);
    window.dispatchEvent(new Event('pagehide'));
    await vi.advanceTimersByTimeAsync(0);

    const saves = calls.filter(
      (call) => call.type === 'SAVE_EXTERNAL_SUBTITLE_SAVED',
    );
    expect(saves).toHaveLength(1);
    expect(saves[0]).toMatchObject({
      pageKey: 'https://films.example/watch?ep=2',
      offsetSeconds: 0.5,
      secondaryOffsetSeconds: -1.5,
    });
  });

  it('ignores a late saved-load response after the learner picks a track', async () => {
    let resolveLoad: ((value: unknown) => void) | null = null;
    loadResponder = () =>
      new Promise((resolve) => {
        resolveLoad = resolve;
      });
    await startContent();
    await vi.advanceTimersByTimeAsync(0);
    expect(loadCalls()).toHaveLength(1);
    expect(resolveLoad).not.toBeNull();

    const userTrack: ExternalSubtitleTrack = {
      name: 'mine.srt',
      cues: [{ startMs: 100, endMs: 200, text: 'Mine' }],
    };
    rootMock.props!.onTrackChange('primary', userTrack);
    await vi.advanceTimersByTimeAsync(0);
    expect(rootMock.props?.track?.name).toBe('mine.srt');
    expect(rootMock.props?.restoredFromSaved).toBe(false);

    resolveLoad!({ ok: true, record: savedRecord(9) });
    await vi.advanceTimersByTimeAsync(0);
    expect(rootMock.props?.track?.name).toBe('mine.srt');
    expect(rootMock.props?.offsetSeconds).toBe(0);
    expect(rootMock.props?.secondaryOffsetSeconds).toBe(0);
    expect(rootMock.props?.restoredFromSaved).toBe(false);
  });
});
