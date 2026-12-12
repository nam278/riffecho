import {
  TRANSCRIPT_FETCH_TIMEOUT_MS,
  fetchAndroidTranscript,
} from '@riff/lib/background-transcript';
import type { TranscriptFailureReason } from '@riff/lib/messages';
import { isTranscriptFresh, type VideoRecord } from '@riff/lib/storage';
import { PARSER_VERSION } from '@riff/lib/youtube';

export type CaptionLoad =
  | { ok: true; video: VideoRecord; cached: boolean }
  | { ok: false; reason: TranscriptFailureReason };

export type CaptionDeps = {
  fetchImpl?: typeof fetch;
  fetchTranscript?: typeof fetchAndroidTranscript;
  getVideo?: (videoId: string) => Promise<VideoRecord | null>;
  putVideo?: (video: VideoRecord) => Promise<void>;
  now?: () => number;
};

export async function loadCaptions(
  videoId: string,
  deps: CaptionDeps = {},
): Promise<CaptionLoad> {
  const now = deps.now ?? Date.now;

  if (deps.getVideo) {
    try {
      const cached = await deps.getVideo(videoId);
      if (cached && isTranscriptFresh(cached, now(), PARSER_VERSION)) {
        return { ok: true, video: cached, cached: true };
      }
    } catch {
      // A cache read failure is a miss; the network path still runs.
    }
  }

  const fetchTranscript =
    deps.fetchTranscript ??
    ((id: string) =>
      fetchAndroidTranscript(id, {
        fetch: deps.fetchImpl,
        timeoutMs: TRANSCRIPT_FETCH_TIMEOUT_MS,
      }));

  const result = await fetchTranscript(videoId).catch(() => ({
    ok: false as const,
    reason: 'fetch-failed' as const,
  }));
  if (!result.ok) return result;
  if (result.segments.length === 0) {
    return { ok: false, reason: 'empty-track' };
  }

  const video: VideoRecord = {
    videoId: result.videoId,
    title: result.title,
    channel: result.channel,
    durationMs: result.durationMs,
    thumbnailUrl: result.thumbnailUrl,
    transcript: {
      segments: result.segments,
      track: result.track,
      format: result.format,
      lang: result.lang,
      fetchedAt: now(),
      parserVersion: result.parserVersion,
    },
  };

  try {
    await deps.putVideo?.(video);
  } catch {
    // A cache write failure must not discard a usable transcript.
  }

  return { ok: true, video, cached: false };
}
