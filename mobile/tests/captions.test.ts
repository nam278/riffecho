import { describe, expect, it, vi } from 'vitest';
import { loadCaptions } from '@/platform/captions';
import type { TranscriptResult } from '@riff/lib/messages';
import type { VideoRecord } from '@riff/lib/storage';
import { PARSER_VERSION } from '@riff/lib/youtube';

const result: TranscriptResult = {
  ok: true,
  videoId: 'abc',
  title: 'Video',
  channel: 'Channel',
  durationMs: 60_000,
  thumbnailUrl: 'https://example.com/thumb.jpg',
  track: 'manual',
  lang: 'en',
  format: 'srv3',
  segments: [{ id: 'seg_0', startMs: 0, endMs: 2_000, text: 'hello' }],
  parserVersion: PARSER_VERSION,
};

function freshVideo(fetchedAt: number): VideoRecord {
  return {
    videoId: 'abc',
    title: 'Video',
    channel: 'Channel',
    durationMs: 60_000,
    thumbnailUrl: 'https://example.com/thumb.jpg',
    transcript: {
      segments: result.ok ? result.segments : [],
      track: 'manual',
      format: 'srv3',
      lang: 'en',
      fetchedAt,
      parserVersion: PARSER_VERSION,
    },
  };
}

describe('loadCaptions', () => {
  it('fetches, maps and writes a video record', async () => {
    const fetchTranscript = vi.fn().mockResolvedValue(result);
    const putVideo = vi.fn().mockResolvedValue(undefined);

    const load = await loadCaptions('abc', {
      fetchTranscript,
      getVideo: async () => null,
      putVideo,
      now: () => 1_000,
    });

    expect(load.ok).toBe(true);
    if (!load.ok) return;
    expect(load.cached).toBe(false);
    expect(load.video.transcript.fetchedAt).toBe(1_000);
    expect(load.video.transcript.segments).toHaveLength(1);
    expect(putVideo).toHaveBeenCalledWith(load.video);
  });

  it('keeps the no-embedding flag on the video record', async () => {
    const load = await loadCaptions('abc', {
      fetchTranscript: vi
        .fn()
        .mockResolvedValue({ ...result, playableInEmbed: false }),
      getVideo: async () => null,
    });

    expect(load.ok && load.video.playableInEmbed).toBe(false);
  });

  it('treats a cache read failure as a miss', async () => {
    const fetchTranscript = vi.fn().mockResolvedValue(result);

    const load = await loadCaptions('abc', {
      fetchTranscript,
      getVideo: async () => {
        throw new Error('idb read failed');
      },
    });

    expect(load.ok).toBe(true);
    expect(fetchTranscript).toHaveBeenCalledWith('abc');
  });

  it('keeps a usable transcript when the cache write fails', async () => {
    const load = await loadCaptions('abc', {
      fetchTranscript: vi.fn().mockResolvedValue(result),
      putVideo: vi.fn().mockRejectedValue(new Error('quota exceeded')),
    });

    expect(load.ok).toBe(true);
  });

  it('returns a fresh cached video without fetching', async () => {
    const fetchTranscript = vi.fn();
    const cached = freshVideo(1_000);

    const load = await loadCaptions('abc', {
      fetchTranscript,
      getVideo: async () => cached,
      now: () => 2_000,
    });

    expect(load).toEqual({ ok: true, video: cached, cached: true });
    expect(fetchTranscript).not.toHaveBeenCalled();
  });

  it('refetches a stale cached video', async () => {
    const fetchTranscript = vi.fn().mockResolvedValue(result);
    const eightDays = 8 * 24 * 60 * 60 * 1000;

    await loadCaptions('abc', {
      fetchTranscript,
      getVideo: async () => freshVideo(0),
      now: () => eightDays,
    });

    expect(fetchTranscript).toHaveBeenCalledWith('abc');
  });

  it('passes every transcript failure reason through unchanged', async () => {
    const reasons = [
      'no-captions',
      'no-video',
      'blocked',
      'login-required',
      'live-unsupported',
      'empty-track',
      'parse-failed',
      'fetch-failed',
      'not-translatable',
    ] as const;

    for (const reason of reasons) {
      const load = await loadCaptions('abc', {
        fetchTranscript: vi.fn().mockResolvedValue({ ok: false, reason }),
      });
      expect(load).toEqual({ ok: false, reason });
    }
  });

  it('names the video whose captions did not come', async () => {
    const reply = {
      playabilityStatus: { status: 'OK', playableInEmbed: false },
      videoDetails: {
        title: 'No words',
        author: 'A channel',
        lengthSeconds: '90',
        thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/a.jpg' }] },
      },
    };

    const load = await loadCaptions('abc', {
      fetchImpl: async () => new Response(JSON.stringify(reply)),
    });

    expect(load).toEqual({
      ok: false,
      reason: 'no-captions',
      video: {
        videoId: 'abc',
        title: 'No words',
        channel: 'A channel',
        durationMs: 90_000,
        thumbnailUrl: 'https://i.ytimg.com/a.jpg',
        playableInEmbed: false,
      },
    });
  });

  it('maps a throwing fetch to fetch-failed', async () => {
    const load = await loadCaptions('abc', {
      fetchTranscript: vi.fn().mockRejectedValue(new Error('boom')),
    });

    expect(load).toEqual({ ok: false, reason: 'fetch-failed' });
  });

  it('rejects an ok result with no segments as empty-track', async () => {
    const load = await loadCaptions('abc', {
      fetchTranscript: vi.fn().mockResolvedValue({
        ...result,
        segments: [],
      }),
    });

    expect(load).toEqual({ ok: false, reason: 'empty-track' });
  });

  it('maps an ASR track and its language', async () => {
    const fetchTranscript = vi.fn().mockResolvedValue({
      ...result,
      track: 'asr',
      lang: 'vi',
    });

    const load = await loadCaptions('abc', { fetchTranscript });

    expect(load.ok).toBe(true);
    if (!load.ok) return;
    expect(load.video.transcript.track).toBe('asr');
    expect(load.video.transcript.lang).toBe('vi');
  });
});
