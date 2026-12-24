/**
 * Videos without stored sentences (mobile spec §6.3, owner 2026-12-24):
 * from the YouTube reply to recents, resume and delete.
 */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({
  /** The player reply, or an error when offline. */
  reply: null as unknown,
  /** The srv3 track; null fails the download. */
  track: null as string | null,
  asked: [] as string[],
}));

vi.mock('capacitor-secure-storage-plugin', () => ({
  SecureStoragePlugin: {
    get: async () => ({ value: null }),
    set: async ({ value }: { value: string }) => ({ value }),
    remove: async () => undefined,
    keys: async () => ({ value: [] }),
  },
}));

vi.mock('@/platform/native-http', () => ({
  nativeFetch: async (input: unknown) => {
    const url = String(input);
    net.asked.push(url);
    if (net.reply === null) throw new TypeError('offline');
    if (url.includes('/youtubei/')) {
      return new Response(JSON.stringify(net.reply));
    }
    if (net.track === null) throw new TypeError('offline');
    return new Response(net.track, {
      headers: { 'content-type': 'text/xml' },
    });
  },
}));

import {
  clearAllData,
  listRecents,
  loadPlayerOpen,
  prepareRecentOpen,
  prepareUrlOpen,
  removeVideo,
  rereadCaptions,
  resolveResume,
  saveWatchPosition,
} from '@/state/library';
import { PARSER_VERSION } from '@riff/lib/youtube';

import type { loadCaptions } from '@/platform/captions';
import {
  createIndexedDbArea,
  createMobileStorage,
  mobileStorageArea,
} from '@/platform/storage';

const ID = 'abc123XYZ-_';
const URL_OF_ID = `https://www.youtube.com/watch?v=${ID}`;
const TRACK = 'https://www.youtube.com/api/timedtext?v=x&lang=en';

let storage: ReturnType<typeof createMobileStorage>;

/** A reply that names the video; `tracks` 0 = no captions at all. */
function reply(title: string, tracks = 0): unknown {
  return {
    playabilityStatus: { status: 'OK' },
    videoDetails: { title, author: 'A channel', lengthSeconds: '600' },
    captions: {
      playerCaptionsTracklistRenderer: {
        captionTracks: Array.from({ length: tracks }, () => ({
          baseUrl: TRACK,
          languageCode: 'en',
          vssId: '.en',
        })),
      },
    },
  };
}

const playerRequests = () =>
  net.asked.filter((url) => url.includes('/youtubei/')).length;

beforeEach(async () => {
  await clearAllData(mobileStorageArea);
  storage = createMobileStorage(
    createIndexedDbArea(`riffecho-test-${crypto.randomUUID()}`),
  );
  net.reply = reply('No words');
  net.track = null;
  net.asked = [];
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a video without English captions', () => {
  it('opens in Xem, whatever mode was used last, asking once', async () => {
    await storage.updateSettings({ practiceMode: 'dictation' });

    const result = await prepareUrlOpen(storage, URL_OF_ID);
    const opened = await loadPlayerOpen(storage, ID);

    expect(result).toEqual({ ok: true, videoId: ID, mode: 'watch' });
    expect(opened?.captionGap).toBe('no-captions');
    expect(opened?.video).toMatchObject({
      videoId: ID,
      title: 'No words',
      channel: 'A channel',
      durationMs: 600_000,
      transcript: { segments: [] },
    });
    expect(playerRequests()).toBe(1);
  });

  it('opens in Mẫu câu when that was the last mode, its prompt to copy', async () => {
    await storage.updateSettings({ practiceMode: 'phrases' });

    expect(await prepareUrlOpen(storage, URL_OF_ID)).toEqual({
      ok: true,
      videoId: ID,
      mode: 'phrases',
    });
    expect(await prepareRecentOpen(storage, ID)).toBe('phrases');
    expect(await resolveResume(storage)).toMatchObject({ mode: 'phrases' });
  });

  it('is in Gần đây and Tiếp tục học at the minute it was left', async () => {
    await storage.updateSettings({ practiceMode: 'practice' });
    await prepareUrlOpen(storage, URL_OF_ID);
    await saveWatchPosition(ID, 185_000);

    expect(await listRecents(storage)).toMatchObject([
      {
        videoId: ID,
        title: 'No words',
        segmentCount: 0,
        positionMs: 185_000,
        durationMs: 600_000,
      },
    ]);
    expect(await resolveResume(storage)).toMatchObject({
      videoId: ID,
      mode: 'watch',
    });
    expect(await prepareRecentOpen(storage, ID)).toBe('watch');
    expect((await loadPlayerOpen(storage, ID))?.resumePositionMs).toBe(185_000);
  });

  it.each([
    [587_999, 587_999],
    [588_000, 0],
    [600_000, 0],
  ])('left at %i ms of 600 s resumes at %i', async (left, resumed) => {
    await prepareUrlOpen(storage, URL_OF_ID);
    await saveWatchPosition(ID, left);

    expect((await loadPlayerOpen(storage, ID))?.resumePositionMs).toBe(resumed);
  });

  it('keeps the place through another open of the same link', async () => {
    await prepareUrlOpen(storage, URL_OF_ID);
    await saveWatchPosition(ID, 42_000);
    await prepareUrlOpen(storage, URL_OF_ID);

    expect((await loadPlayerOpen(storage, ID))?.resumePositionMs).toBe(42_000);
  });

  it('is deleted for good, and a late position write does not bring it back', async () => {
    await prepareUrlOpen(
      storage,
      'https://www.youtube.com/watch?v=def456XYZ-_',
    );
    await prepareUrlOpen(storage, URL_OF_ID);
    await removeVideo(storage, ID);
    await saveWatchPosition(ID, 42_000);

    expect((await listRecents(storage)).map((item) => item.videoId)).toEqual([
      'def456XYZ-_',
    ]);
    expect(await loadPlayerOpen(storage, ID)).toBeNull();
  });

  it('stays in the list and opens while offline', async () => {
    await prepareUrlOpen(storage, URL_OF_ID);
    await saveWatchPosition(ID, 42_000);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 120_000);
    net.reply = null;

    const result = await prepareUrlOpen(storage, URL_OF_ID);
    const opened = await loadPlayerOpen(storage, ID);

    expect(result).toEqual({ ok: true, videoId: ID, mode: 'watch' });
    // Offline learns nothing: the earlier answer stands.
    expect(opened?.captionGap).toBe('no-captions');
    expect(opened?.resumePositionMs).toBe(42_000);
  });
});

describe('a row whose caption request got no reply', () => {
  const ROW = {
    videoId: ID,
    title: 'Row title',
    channel: 'Row channel',
    durationMs: 754_000,
    thumbnailUrl: 'https://i.ytimg.com/vi/row/mqdefault.jpg',
  };
  const openRow = () => prepareUrlOpen(storage, URL_OF_ID, undefined, ROW);

  it('opens all the same, from what the row showed, as captions that failed', async () => {
    net.reply = null;

    const result = await openRow();
    const opened = await loadPlayerOpen(storage, ID);

    expect(result).toEqual({ ok: true, videoId: ID, mode: 'watch' });
    expect(opened?.captionGap).toBe('fetch-failed');
    expect(opened?.video).toMatchObject({
      title: 'Row title',
      channel: 'Row channel',
      durationMs: 754_000,
      thumbnailUrl: ROW.thumbnailUrl,
    });
  });

  it('takes what the reply names once one arrives', async () => {
    net.reply = null;
    await openRow();
    net.reply = reply('No words');

    await rereadCaptions(storage, ID);

    const opened = await loadPlayerOpen(storage, ID);
    expect(opened?.captionGap).toBe('no-captions');
    expect(opened?.video).toMatchObject({
      title: 'No words',
      channel: 'A channel',
    });
  });

  it('keeps the error for a video that cannot be played', async () => {
    net.reply = { playabilityStatus: { status: 'LOGIN_REQUIRED' } };

    expect(await openRow()).toEqual({ ok: false, reason: 'login-required' });
    expect(await listRecents(storage)).toEqual([]);
  });
});

/** A stored video: ten sentences, one per minute. */
const stored = (videoId: string) => ({
  videoId,
  title: `Stored ${videoId}`,
  channel: 'A channel',
  durationMs: 600_000,
  thumbnailUrl: '',
  transcript: {
    segments: Array.from({ length: 10 }, (_, index) => ({
      id: `seg_${index * 60_000}`,
      startMs: index * 60_000,
      endMs: index * 60_000 + 5_000,
      text: 'a sentence',
    })),
    track: 'asr' as const,
    format: 'srv3' as const,
    lang: 'en' as const,
    fetchedAt: Date.now(),
    parserVersion: PARSER_VERSION,
  },
});

describe('the list of recents', () => {
  const videoId = (kind: string, index: number) =>
    `${kind}${String(index).padStart(10, '0')}`;

  it('drops no stored video to make room for videos without captions', async () => {
    for (let index = 0; index < 50; index += 1) {
      await storage.putVideo(stored(videoId('s', index)));
    }
    for (let index = 0; index < 25; index += 1) {
      await prepareUrlOpen(
        storage,
        `https://www.youtube.com/watch?v=${videoId('w', index)}`,
      );
      // Later than the one before, so "newest" is decided.
      await new Promise((resolve) => setTimeout(resolve, 2));
    }

    const ids = (await listRecents(storage)).map((item) => item.videoId);

    expect(ids.filter((id) => id.startsWith('s'))).toHaveLength(50);
    const without = ids.filter((id) => id.startsWith('w'));
    expect(without).toHaveLength(20);
    expect(without).toContain(videoId('w', 24));
    expect(without).not.toContain(videoId('w', 4));
  });
});

describe('sentences stored while a minute is still kept', () => {
  it('open at the sentence of that minute, which is then dropped', async () => {
    await prepareUrlOpen(storage, URL_OF_ID);
    await saveWatchPosition(ID, 185_000);
    await storage.putVideo(stored(ID));

    const opened = await loadPlayerOpen(storage, ID);

    expect(opened?.resumeIndex).toBe(3);
    expect(opened?.captionGap).toBeNull();
    await storage.removeVideo(ID);
    expect(await listRecents(storage)).toEqual([]);
  });
});

describe('asking again when a kept video is opened', () => {
  const HOUR = 60 * 60 * 1000;

  it.each([
    [2 * 60_000, 0],
    [25 * HOUR, 1],
  ])('a video without captions, %i ms later: %i request', async (later, asked) => {
    await prepareUrlOpen(storage, URL_OF_ID);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + later);
    net.asked = [];

    await loadPlayerOpen(storage, ID);

    expect(playerRequests()).toBe(asked);
  });

  it('keeps the video as it is when the answer comes too late', async () => {
    net.reply = reply('Has words', 1);
    await prepareUrlOpen(storage, URL_OF_ID);
    await saveWatchPosition(ID, 42_000);
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(Date.now() + 120_000);
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    let stored!: Promise<unknown>;
    const slow: typeof loadCaptions = async (videoId, deps = {}) => {
      await answered;
      const video = {
        videoId,
        title: 'Has words',
        channel: 'A channel',
        durationMs: 600_000,
        thumbnailUrl: '',
        transcript: {
          segments: [{ id: 'seg_0', startMs: 0, endMs: 4_000, text: 'Late.' }],
          track: 'asr' as const,
          format: 'srv3' as const,
          lang: 'en',
          fetchedAt: Date.now(),
          parserVersion: PARSER_VERSION,
        },
      };
      stored = Promise.resolve(deps.putVideo?.(video));
      return { ok: true, video, cached: false };
    };

    const opening = loadPlayerOpen(storage, ID, { loadCaptions: slow });
    await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0));
    await vi.advanceTimersByTimeAsync(3_500);
    const opened = await opening;
    answer();
    await vi.waitFor(() => expect(stored).toBeDefined());
    await stored;
    await vi.advanceTimersByTimeAsync(50);

    expect(opened?.captionGap).toBe('fetch-failed');
    expect(await storage.getVideo(ID)).toBeNull();
    expect(await listRecents(storage)).toMatchObject([
      { videoId: ID, segmentCount: 0, positionMs: 42_000 },
    ]);
  });
});

describe('captions that fail to load', () => {
  it.each([
    ['its download fails', null],
    ['its file is empty', '<timedtext format="3"><body></body></timedtext>'],
    ['its file cannot be read', 'not captions'],
  ])('beat an older "no captions" once a track is listed and %s', async (_name, track) => {
    await prepareUrlOpen(storage, URL_OF_ID);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 25 * 60 * 60 * 1000);
    net.reply = reply('Has words', 1);
    net.track = track;

    const opened = await loadPlayerOpen(storage, ID);

    expect(opened?.captionGap).not.toBe('no-captions');
  });

  it('leave "no captions" standing when the newer answer is a block', async () => {
    await prepareUrlOpen(storage, URL_OF_ID);
    net.reply = {
      ...(reply('No words', 1) as object),
      playabilityStatus: { status: 'UNPLAYABLE' },
    };

    await rereadCaptions(storage, ID);

    expect((await loadPlayerOpen(storage, ID))?.captionGap).toBe(
      'no-captions',
    );
  });

  it.each([
    ['a pasted link', () => prepareUrlOpen(storage, URL_OF_ID)],
    ['Thử lại', () => rereadCaptions(storage, ID)],
  ])('are still due after %s got no reply', async (_name, ask) => {
    net.reply = reply('Has words', 1);
    await prepareUrlOpen(storage, URL_OF_ID);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 120_000);
    net.reply = null;
    await ask();
    net.reply = reply('Has words', 1);
    net.asked = [];

    // No minute has passed since that try: the last answer is still old.
    await loadPlayerOpen(storage, ID);

    expect(playerRequests()).toBe(1);
  });

  it('open in Xem marked as failed, not as a video without captions', async () => {
    net.reply = reply('Has words', 1);

    const result = await prepareUrlOpen(storage, URL_OF_ID);

    expect(result).toEqual({ ok: true, videoId: ID, mode: 'watch' });
    expect((await loadPlayerOpen(storage, ID))?.captionGap).toBe(
      'fetch-failed',
    );
  });

  it('become a stored video at the sentence reached, once they load', async () => {
    net.reply = reply('Has words', 1);
    await prepareUrlOpen(storage, URL_OF_ID);
    await saveWatchPosition(ID, 9_000);
    net.track =
      '<timedtext format="3"><body>' +
      '<p t="0" d="4000">The first sentence is here.</p>' +
      '<p t="8000" d="4000">The second sentence is here.</p>' +
      '<p t="16000" d="4000">The third sentence is here.</p>' +
      '</body></timedtext>';

    expect(await rereadCaptions(storage, ID)).toBeNull();
    const opened = await loadPlayerOpen(storage, ID);

    expect(opened?.captionGap).toBeNull();
    expect(
      opened?.video.transcript.segments[opened.resumeIndex]?.startMs,
    ).toBe(8_000);
    expect(await listRecents(storage)).toMatchObject([
      { videoId: ID, segmentCount: 3, currentSegmentIndex: 1 },
    ]);
  });

  it('keep the live minute near the end when Thử lại brings them', async () => {
    net.reply = reply('Has words', 1);
    await prepareUrlOpen(storage, URL_OF_ID);
    await saveWatchPosition(ID, 595_000);
    net.track =
      '<timedtext format="3"><body>' +
      '<p t="0" d="4000">The first sentence is here.</p>' +
      '<p t="300000" d="4000">The second sentence is here.</p>' +
      '<p t="590000" d="4000">The third sentence is here.</p>' +
      '</body></timedtext>';

    await rereadCaptions(storage, ID);

    expect((await loadPlayerOpen(storage, ID))?.resumeIndex).toBe(2);
  });

  it('seek a video mounted again to the live minute near the end', async () => {
    await prepareUrlOpen(storage, URL_OF_ID);
    await saveWatchPosition(ID, 595_000);

    expect((await loadPlayerOpen(storage, ID))?.resumePositionMs).toBe(0);
    expect(
      (await loadPlayerOpen(storage, ID, { again: true }))?.resumePositionMs,
    ).toBe(595_000);
  });

  it('are asked for again when the video is opened later', async () => {
    net.reply = reply('Has words', 1);
    await prepareUrlOpen(storage, URL_OF_ID);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 120_000);
    net.reply = reply('Has words');

    expect((await loadPlayerOpen(storage, ID))?.captionGap).toBe('no-captions');
  });

  it('keep nothing when the request never reached YouTube', async () => {
    net.reply = null;

    const result = await prepareUrlOpen(storage, URL_OF_ID);

    expect(result).toEqual({ ok: false, reason: 'fetch-failed' });
    expect(await listRecents(storage)).toEqual([]);
  });

  it('keep nothing for a video that needs a login', async () => {
    net.reply = {
      playabilityStatus: { status: 'LOGIN_REQUIRED' },
      videoDetails: { title: 'Private' },
    };

    expect(await prepareUrlOpen(storage, URL_OF_ID)).toEqual({
      ok: false,
      reason: 'login-required',
    });
    expect(await listRecents(storage)).toEqual([]);
  });
});
