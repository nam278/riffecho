import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory secure plugin: the web implementation needs localStorage,
// which Node lacks; enumeration failures must surface (#185 review),
// so the routing area needs a working store here.
vi.mock('capacitor-secure-storage-plugin', () => {
  const data = new Map<string, string>();
  return {
    SecureStoragePlugin: {
      get: async ({ key }: { key: string }) => ({
        value: data.get(key) ?? null,
      }),
      set: async ({ key, value }: { key: string; value: string }) => {
        data.set(key, value);
        return { value };
      },
      remove: async ({ key }: { key: string }) => {
        data.delete(key);
      },
      keys: async () => ({ value: [...data.keys()] }),
    },
  };
});

// No network: whatever asks YouTube is offline.
vi.mock('@/platform/native-http', () => ({
  nativeFetch: async () => {
    throw new TypeError('offline');
  },
}));

import type { PracticeMode } from '@riff/lib/modes';
import { createDefaultPageSubtitleStyle } from '@riff/lib/page-subtitle-style';
import type { Progress, VideoRecord } from '@riff/lib/storage';

import { PARSER_VERSION } from '@riff/lib/youtube';

import {
  dictationSessionKey,
  listRecents,
  loadPlayerOpen,
  prepareUrlOpen,
  removeVideo,
  resolveResume,
  toggleRecentPin,
  touchOpened,
  type PlayerOpen,
} from '@/state/library';
import type { CaptionDeps, CaptionLoad } from '@/platform/captions';
import {
  createIndexedDbArea,
  createMobileStorage,
  mobileStorageArea,
} from '@/platform/storage';

let storage: ReturnType<typeof createMobileStorage>;

function video(videoId: string, segmentCount = 3): VideoRecord {
  return {
    videoId,
    title: `Title ${videoId}`,
    channel: 'Channel',
    durationMs: segmentCount * 4_000,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    transcript: {
      segments: Array.from({ length: segmentCount }, (_, index) => ({
        id: `seg_${index * 4_000}`,
        startMs: index * 4_000,
        endMs: index * 4_000 + 4_000,
        text: `Sentence ${index}`,
      })),
      track: 'asr',
      format: 'json3',
      lang: 'en',
      fetchedAt: 1_700_000_000_000,
      parserVersion: PARSER_VERSION,
    },
  };
}

function progress(overrides: Partial<Progress> = {}): Progress {
  return {
    activeSegmentId: null,
    loopMarks: [],
    riffState: {},
    lastOpenedAt: 0,
    ...overrides,
  };
}

async function seed(
  videoId: string,
  openedAt: number,
  activeSegmentId: string | null = null,
): Promise<void> {
  await storage.putVideo(video(videoId));
  storage.enqueueProgress(
    videoId,
    progress({ lastOpenedAt: openedAt, activeSegmentId }),
  );
  await storage.flush();
}

beforeEach(() => {
  storage = createMobileStorage(
    createIndexedDbArea(`riffecho-test-${crypto.randomUUID()}`),
  );
});

describe('listRecents', () => {
  it('returns an empty list when nothing was opened', async () => {
    expect(await listRecents(storage)).toEqual([]);
  });

  it('orders by lastOpenedAt descending with segment info', async () => {
    await seed('aaaaaaaaaaa', 100);
    await seed('bbbbbbbbbbb', 300, 'seg_4000');
    await seed('ccccccccccc', 200);

    const recents = await listRecents(storage);

    expect(recents.map((item) => item.videoId)).toEqual([
      'bbbbbbbbbbb',
      'ccccccccccc',
      'aaaaaaaaaaa',
    ]);
    expect(recents[0]).toMatchObject({
      title: 'Title bbbbbbbbbbb',
      segmentCount: 3,
      currentSegmentId: 'seg_4000',
      currentSegmentIndex: 1,
      lastOpenedAt: 300,
    });
    expect(recents[1].currentSegmentIndex).toBe(0);
  });

  it('puts pinned videos first and unpins them when deleted', async () => {
    await seed('aaaaaaaaaaa', 100);
    await seed('bbbbbbbbbbb', 300);
    await seed('ccccccccccc', 200);

    await toggleRecentPin('video', 'aaaaaaaaaaa');
    const recents = await listRecents(storage);
    expect(recents.map((item) => item.videoId)).toEqual([
      'aaaaaaaaaaa',
      'bbbbbbbbbbb',
      'ccccccccccc',
    ]);
    expect(recents[0]?.pinned).toBe(true);
    expect(recents[1]?.pinned).toBeUndefined();

    await toggleRecentPin('video', 'aaaaaaaaaaa');
    expect((await listRecents(storage)).map((item) => item.videoId)).toEqual([
      'bbbbbbbbbbb',
      'ccccccccccc',
      'aaaaaaaaaaa',
    ]);

    await toggleRecentPin('video', 'aaaaaaaaaaa');
    await removeVideo(storage, 'aaaaaaaaaaa');
    expect(await listRecents(storage)).not.toContainEqual(
      expect.objectContaining({ videoId: 'aaaaaaaaaaa' }),
    );
  });

  it('caps recents at 50, newest first', async () => {
    for (let i = 0; i < 55; i += 1) {
      await seed(String(i).padStart(11, '0'), i + 1);
    }

    const recents = await listRecents(storage);

    expect(recents).toHaveLength(50);
    expect(recents[0].videoId).toBe(String(54).padStart(11, '0'));
    expect(recents[0].lastOpenedAt).toBe(55);
  });

  it('keeps what was studied past the 50th video, off the list', async () => {
    await seed('first_video', 1, 'seg_4000');
    for (let i = 0; i < 50; i += 1) {
      await seed(String(i).padStart(11, '0'), i + 2);
    }

    expect((await storage.getProgress('first_video'))?.activeSegmentId).toBe(
      'seg_4000',
    );
    expect(await storage.getVideo('first_video')).not.toBeNull();
    const listed = await listRecents(storage);
    expect(listed).toHaveLength(50);
    expect(listed.map((item) => item.videoId)).not.toContain('first_video');

    await removeVideo(storage, String(49).padStart(11, '0'));
    expect((await listRecents(storage)).at(-1)?.videoId).toBe('first_video');
  });

  it('falls back to segment 0 when the saved id carries no time', async () => {
    await seed('aaaaaaaaaaa', 100, 'mark_gone');

    const [item] = await listRecents(storage);

    expect(item.currentSegmentId).toBeNull();
    expect(item.currentSegmentIndex).toBe(0);
  });
});

describe('touchOpened', () => {
  it('bumps lastOpenedAt and preserves progress fields', async () => {
    await storage.putVideo(video('aaaaaaaaaaa'));
    storage.enqueueProgress(
      'aaaaaaaaaaa',
      progress({
        lastOpenedAt: 100,
        activeSegmentId: 'seg_4000',
        loopMarks: [{ id: 'mark-1', startMs: 0, endMs: 4_000 }],
      }),
    );
    await storage.flush();

    await touchOpened(storage, 'aaaaaaaaaaa', 500);

    expect(await storage.getProgress('aaaaaaaaaaa')).toMatchObject({
      lastOpenedAt: 500,
      activeSegmentId: 'seg_4000',
      loopMarks: [{ id: 'mark-1', startMs: 0, endMs: 4_000 }],
    });
  });

  it('creates progress for a video without any', async () => {
    await storage.putVideo(video('aaaaaaaaaaa'));

    await touchOpened(storage, 'aaaaaaaaaaa', 500);

    expect(await storage.getProgress('aaaaaaaaaaa')).toMatchObject({
      lastOpenedAt: 500,
      activeSegmentId: null,
      loopMarks: [],
      riffState: {},
    });
  });
});

describe('resolveResume', () => {
  it('returns null when nothing was opened', async () => {
    expect(await resolveResume(storage)).toEqual(null);
  });

  it('resumes the newest video at the saved mode and segment', async () => {
    await seed('aaaaaaaaaaa', 100);
    await seed('bbbbbbbbbbb', 300, 'seg_8000');
    await storage.updateSettings({ practiceMode: 'dictation' });

    const resume = await resolveResume(storage);

    expect(resume).toEqual({
      videoId: 'bbbbbbbbbbb',
      mode: 'dictation' satisfies PracticeMode,
      segmentId: 'seg_8000',
      segmentIndex: 2,
    });
  });
});

describe('prepareUrlOpen', () => {
  it('rejects non-YouTube URLs without touching storage', async () => {
    expect(await prepareUrlOpen(storage, 'https://example.com/watch?v=x')).toEqual({
      ok: false,
      reason: 'invalid-url',
    });
    expect(await prepareUrlOpen(storage, '')).toEqual({
      ok: false,
      reason: 'invalid-url',
    });
    expect(await listRecents(storage)).toEqual([]);
  });

  it('opens the stored sentences of a video when offline', async () => {
    const stored = video('bbbbbbbbbbb');
    stored.transcript.fetchedAt = Date.now();
    stored.transcript.parserVersion = PARSER_VERSION - 1;
    await storage.putVideo(stored);

    const result = await prepareUrlOpen(storage, 'https://youtu.be/bbbbbbbbbbb');

    expect(result).toEqual({ ok: true, videoId: 'bbbbbbbbbbb', mode: 'watch' });
    expect((await storage.getProgress('bbbbbbbbbbb'))?.lastOpenedAt).toBeGreaterThan(0);
  });

  it('does not stamp a stored video once the learner has left', async () => {
    await storage.putVideo(video('bbbbbbbbbbb'));

    const result = await prepareUrlOpen(
      storage,
      'https://youtu.be/bbbbbbbbbbb',
      AbortSignal.abort(),
    );

    expect(result).toEqual({ ok: false, reason: 'fetch-failed' });
    expect(await storage.getProgress('bbbbbbbbbbb')).toBeNull();
  });

  it('says why when offline and nothing is stored', async () => {
    expect(
      await prepareUrlOpen(storage, 'https://youtu.be/bbbbbbbbbbb'),
    ).toEqual({ ok: false, reason: 'fetch-failed' });
    expect(await listRecents(storage)).toEqual([]);
  });

  it('opens a fresh cached video at the saved mode and stamps it', async () => {
    const fresh = video('bbbbbbbbbbb');
    fresh.transcript.fetchedAt = Date.now();
    fresh.transcript.parserVersion = PARSER_VERSION;
    await storage.putVideo(fresh);
    await storage.updateSettings({ practiceMode: 'dictation' });

    const result = await prepareUrlOpen(storage, 'https://youtu.be/bbbbbbbbbbb');

    expect(result).toEqual({ ok: true, videoId: 'bbbbbbbbbbb', mode: 'dictation' });
    expect((await storage.getProgress('bbbbbbbbbbb'))?.lastOpenedAt).toBeGreaterThan(0);
  });
});

describe('removeVideo via storage', () => {
  it('drops the video, its progress and its recents entry', async () => {
    await seed('aaaaaaaaaaa', 100, 'seg_4000');
    await seed('bbbbbbbbbbb', 200);

    await storage.removeVideo('bbbbbbbbbbb');

    expect(await storage.getVideo('bbbbbbbbbbb')).toBeNull();
    expect(await storage.getProgress('bbbbbbbbbbb')).toBeNull();
    expect((await listRecents(storage)).map((item) => item.videoId)).toEqual([
      'aaaaaaaaaaa',
    ]);
  });

  it('library removeVideo also drops the raw-area VI cache + dictation session (#181 review)', async () => {
    const doomed = 'ddddddddddd';
    const kept = 'eeeeeeeeeee';
    await seed(doomed, 100);
    await mobileStorageArea.set({
      [`mobile:vi:${doomed}`]: { version: 1 },
      [`mobile:vi:${kept}`]: { version: 1 },
      [dictationSessionKey(doomed)]: { version: 1 },
    });
    try {
      await removeVideo(storage, doomed);

      const keys = Object.keys(await mobileStorageArea.get());
      expect(keys).not.toContain(`mobile:vi:${doomed}`);
      expect(keys).not.toContain(dictationSessionKey(doomed));
      expect(keys).toContain(`mobile:vi:${kept}`);
      expect(await storage.getVideo(doomed)).toBeNull();
    } finally {
      await mobileStorageArea.remove([`mobile:vi:${kept}`]);
    }
  });
});

describe('loadPlayerOpen subtitle settings', () => {
  it('snapshots the master switch and shared style for the in-video overlay', async () => {
    await seed('aaaaaaaaaaa', 100);
    const style = createDefaultPageSubtitleStyle();
    style.en.sizePercent = 120;
    style.vi.italic = false;
    style.background = { mode: 'custom', color: '#112233', opacity: 40 };
    await storage.updateSettings({
      pageSubtitle: false,
      pageSubtitleInVideo: true,
      pageSubtitleStyle: style,
    });

    const opened = await loadPlayerOpen(storage, 'aaaaaaaaaaa');

    expect(opened?.pageSubtitle).toBe(false);
    expect(opened?.pageSubtitleInVideo).toBe(true);
    expect(opened?.pageSubtitleStyle).toEqual(style);
  });
});

describe('loadPlayerOpen background audio setting', () => {
  it('snapshots the mobile opt-in toggle, defaulting off', async () => {
    await seed('aaaaaaaaaaa', 100);
    expect((await loadPlayerOpen(storage, 'aaaaaaaaaaa'))?.backgroundAudio).toBe(
      false,
    );

    await storage.updateSettings({ backgroundAudio: true });
    expect((await loadPlayerOpen(storage, 'aaaaaaaaaaa'))?.backgroundAudio).toBe(
      true,
    );
  });
});

describe('a video cached by an older parser', () => {
  const ID = 'aaaaaaaaaaa';
  const older = (): VideoRecord => {
    const record = video(ID);
    record.transcript.parserVersion = PARSER_VERSION - 1;
    return record;
  };

  it('re-segments on open and resumes the sentence nearest in time', async () => {
    await storage.putVideo(older());
    storage.enqueueProgress(ID, progress({ activeSegmentId: 'seg_8000' }));
    await storage.flush();
    const next = video(ID, 2);
    next.transcript.segments = [
      { id: 'seg_300', startMs: 300, endMs: 7000, text: 'First.' },
      { id: 'seg_7400', startMs: 7400, endMs: 12_000, text: 'Second.' },
    ];
    const load = vi.fn(async () => ({
      ok: true as const,
      video: next,
      cached: false,
    }));

    const opened = await loadPlayerOpen(storage, ID, { loadCaptions: load });

    expect(load).toHaveBeenCalledTimes(1);
    expect(opened?.video.transcript.segments).toEqual(next.transcript.segments);
    expect(opened?.resumeIndex).toBe(1);
  });

  it('hands the refetch the signal of whoever is opening', async () => {
    await storage.putVideo(older());
    const load = vi.fn(async () => ({
      ok: false as const,
      reason: 'fetch-failed' as const,
    }));
    const { signal } = new AbortController();

    await loadPlayerOpen(storage, ID, { loadCaptions: load, signal });

    expect(load).toHaveBeenCalledWith(ID, expect.objectContaining({ signal }));
  });

  it('keeps the old transcript when the refetch fails', async () => {
    await storage.putVideo(older());

    const opened = await loadPlayerOpen(storage, ID, {
      loadCaptions: async () => ({ ok: false, reason: 'fetch-failed' }),
    });

    expect(opened?.video.transcript.segments).toHaveLength(3);
  });

  it('opens the stored ones after 3.5 s; a late answer waits for the next open', async () => {
    await storage.putVideo(older());
    const next = video(ID, 2);
    let answer = async () => {};
    const load = vi.fn(
      (_id: string, deps: CaptionDeps = {}) =>
        new Promise<CaptionLoad>((resolve) => {
          answer = async () => {
            await deps.putVideo?.(next);
            resolve({ ok: true, video: next, cached: false });
          };
        }),
    );
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      let opened: PlayerOpen | null | undefined;
      const opening = loadPlayerOpen(storage, ID, { loadCaptions: load }).then(
        (result) => {
          opened = result;
        },
      );
      await vi.waitFor(() => expect(load).toHaveBeenCalled());
      await vi.advanceTimersByTimeAsync(3_499);
      expect(opened).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      await opening;

      await answer();

      expect(opened?.video.transcript.segments).toHaveLength(3);
      expect((await storage.getVideo(ID))?.transcript.segments).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not refetch a current one', async () => {
    await storage.putVideo(video(ID));
    const load = vi.fn();

    await loadPlayerOpen(storage, ID, { loadCaptions: load });

    expect(load).not.toHaveBeenCalled();
  });

  it('shows the nearest sentence in recents for a stale saved id', async () => {
    await seed(ID, 100, 'seg_7600');

    expect((await listRecents(storage))[0]).toMatchObject({
      currentSegmentId: 'seg_8000',
      currentSegmentIndex: 2,
    });
  });
});
