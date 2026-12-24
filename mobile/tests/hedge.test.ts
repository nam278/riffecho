/**
 * A YouTube reply sometimes stalls half-way (mobile spec §6.2): after 3.5 s
 * without a complete one the same request goes out once more, and whichever
 * completes first wins. Never more than two requests for one tap.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TRANSCRIPT_FETCH_TIMEOUT_MS } from '@riff/lib/background-transcript';

import { loadCaptions } from '@/platform/captions';
import { createNativeFetch, type NativeHttpResponse } from '@/platform/http';
import { searchYouTube } from '@/state/youtube-search';

type Call = {
  url: string;
  answer: (status?: number, data?: string) => void;
  fail: (error?: Error) => void;
};

const contentType = (url: string) =>
  url.includes('timedtext') ? 'text/xml' : 'application/json';

/** A native bridge the test answers by hand. */
function bridge() {
  const calls: Call[] = [];
  const signals: AbortSignal[] = [];
  const native = createNativeFetch({
    request: ({ url }) =>
      new Promise<NativeHttpResponse>((resolve, reject) => {
        calls.push({
          url,
          answer: (status = 200, data = '{}') =>
            resolve({ status, headers: { 'content-type': contentType(url) }, data }),
          fail: (error = new Error('connection lost')) => reject(error),
        });
      }),
  });
  const fetchImpl: typeof fetch = (input, init) => {
    if (init?.signal) signals.push(init.signal);
    return native(input, init);
  };
  return { calls, signals, fetchImpl };
}

/** A search reply holding one video, so a winner can be told apart. */
const reply = (videoId: string) =>
  JSON.stringify({
    contents: [
      {
        videoRenderer: {
          videoId,
          title: { simpleText: videoId },
        },
      },
    ],
  });

function search(fetchImpl: typeof fetch, signal?: AbortSignal) {
  const done = vi.fn();
  const failed = vi.fn();
  void searchYouTube('english', { fetchImpl, signal }).then(
    (result) => done(result.videos.map((video) => video.videoId)),
    failed,
  );
  return { done, failed };
}

const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('a stalled reply', () => {
  it('sends the request again after 3.5 s and takes the good one', async () => {
    const { calls, signals, fetchImpl } = bridge();
    const { done, failed } = search(fetchImpl);
    await tick(3_400);
    expect(calls).toHaveLength(1);
    await tick(200);
    expect(calls).toHaveLength(2);
    expect(calls[1]!.url).toBe(calls[0]!.url);
    calls[1]!.answer(200, reply('bbbbbbbbbbb'));
    await tick(0);
    expect(done).toHaveBeenCalledExactlyOnceWith(['bbbbbbbbbbb']);
    expect(failed).not.toHaveBeenCalled();
    // The stalled one is dropped.
    expect(signals[0]!.aborted).toBe(true);
    await tick(20_000);
    expect(calls).toHaveLength(2);
  });

  it('takes a slow first reply that completes before the second', async () => {
    const { calls, signals, fetchImpl } = bridge();
    const { done } = search(fetchImpl);
    await tick(5_000);
    calls[0]!.answer(200, reply('aaaaaaaaaaa'));
    await tick(0);
    expect(done).toHaveBeenCalledExactlyOnceWith(['aaaaaaaaaaa']);
    expect(signals[1]!.aborted).toBe(true);
  });

  it('gives up after 12 s in total when both stall', async () => {
    const { calls, fetchImpl } = bridge();
    const { failed } = search(fetchImpl);
    await tick(11_900);
    expect(calls).toHaveLength(2);
    expect(failed).not.toHaveBeenCalled();
    await tick(200);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(2);
  });

  it('starts the second at once when the network fails early', async () => {
    const { calls, fetchImpl } = bridge();
    const { done } = search(fetchImpl);
    await tick(500);
    calls[0]!.fail();
    await tick(0);
    expect(calls).toHaveLength(2);
    // Not a third one later.
    await tick(5_000);
    expect(calls).toHaveLength(2);
    calls[1]!.answer(200, reply('bbbbbbbbbbb'));
    await tick(0);
    expect(done).toHaveBeenCalledExactlyOnceWith(['bbbbbbbbbbb']);
  });

  it('retries a reply cut short', async () => {
    const { calls, fetchImpl } = bridge();
    const { done } = search(fetchImpl);
    await tick(0);
    calls[0]!.answer(200, '{"contents": [');
    await tick(0);
    expect(calls).toHaveLength(2);
    calls[1]!.answer(200, reply('bbbbbbbbbbb'));
    await tick(0);
    expect(done).toHaveBeenCalledExactlyOnceWith(['bbbbbbbbbbb']);
  });

  it('keeps waiting for the other when one of two fails', async () => {
    const { calls, fetchImpl } = bridge();
    const { done, failed } = search(fetchImpl);
    await tick(4_000);
    calls[1]!.fail();
    await tick(0);
    expect(failed).not.toHaveBeenCalled();
    calls[0]!.answer(200, reply('aaaaaaaaaaa'));
    await tick(0);
    expect(done).toHaveBeenCalledExactlyOnceWith(['aaaaaaaaaaa']);
  });

  it('fails once both have failed', async () => {
    const { calls, fetchImpl } = bridge();
    const { failed } = search(fetchImpl);
    await tick(0);
    calls[0]!.fail();
    await tick(0);
    calls[1]!.fail();
    await tick(0);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(2);
  });

  it.each([400, 429, 503])('does not retry an HTTP %i', async (status) => {
    const { calls, fetchImpl } = bridge();
    const { failed } = search(fetchImpl);
    await tick(0);
    calls[0]!.answer(status, 'no');
    await tick(0);
    expect(failed).toHaveBeenCalledTimes(1);
    await tick(20_000);
    expect(calls).toHaveLength(1);
  });

  it('stops both when the caller cancels', async () => {
    const { calls, signals, fetchImpl } = bridge();
    const cancel = new AbortController();
    const { failed } = search(fetchImpl, cancel.signal);
    await tick(4_000);
    cancel.abort();
    await tick(0);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(signals.map((signal) => signal.aborted)).toEqual([true, true]);
    await tick(20_000);
    expect(calls).toHaveLength(2);
  });
});

describe('the caption fetch', () => {
  const player = JSON.stringify({
    videoDetails: { title: 'Talk', author: 'Someone', lengthSeconds: '60' },
    playabilityStatus: { status: 'OK' },
    captions: {
      playerCaptionsTracklistRenderer: {
        captionTracks: [
          {
            baseUrl: 'https://www.youtube.com/api/timedtext?v=dQw4w9WgXcQ',
            languageCode: 'en',
          },
        ],
      },
    },
  });
  const track =
    '<timedtext format="3"><body><p t="0" d="2000">Hello there.</p></body></timedtext>';

  it('sends either request once more when it stalls', async () => {
    const { calls, fetchImpl } = bridge();
    const loaded = vi.fn();
    void loadCaptions('dQw4w9WgXcQ', { fetchImpl }).then(loaded);
    await tick(3_600);
    expect(calls).toHaveLength(2);
    calls[1]!.answer(200, player);
    await tick(0);
    // Now the track: it stalls too.
    expect(calls).toHaveLength(3);
    await tick(3_600);
    expect(calls).toHaveLength(4);
    calls[3]!.answer(200, track);
    await tick(0);
    expect(loaded).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ ok: true }),
    );
  });

  it('still gives up in time for a caller who could leave', async () => {
    const { calls, signals, fetchImpl } = bridge();
    const loaded = vi.fn();
    void loadCaptions('dQw4w9WgXcQ', {
      fetchImpl,
      signal: new AbortController().signal,
    }).then(loaded);
    await tick(TRANSCRIPT_FETCH_TIMEOUT_MS + 100);
    expect(loaded).toHaveBeenCalledExactlyOnceWith({
      ok: false,
      reason: 'fetch-failed',
    });
    expect(calls).toHaveLength(2);
    expect(signals.every((signal) => signal.aborted)).toBe(true);
  });

  it('sends nothing more once the caller has left', async () => {
    const { calls, fetchImpl } = bridge();
    const leave = new AbortController();
    const loaded = vi.fn();
    void loadCaptions('dQw4w9WgXcQ', {
      fetchImpl,
      signal: leave.signal,
    }).then(loaded);
    await tick(1_000);
    leave.abort();
    await tick(20_000);
    expect(calls).toHaveLength(1);
    expect(loaded).toHaveBeenCalledExactlyOnceWith({
      ok: false,
      reason: 'fetch-failed',
    });
  });

  it('sends nothing for a caller who has already left', async () => {
    const { calls, fetchImpl } = bridge();
    await expect(
      loadCaptions('dQw4w9WgXcQ', {
        fetchImpl,
        signal: AbortSignal.abort(),
      }),
    ).resolves.toEqual({ ok: false, reason: 'fetch-failed' });
    expect(calls).toHaveLength(0);
  });
});
