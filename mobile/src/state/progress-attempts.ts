/**
 * Attempt accounting for shared Progress (extension parity): every
 * finished Luyện take is one attempt on its sentence, which is what
 * the "Đã luyện" strip and the list's attempts/status chips read. The
 * pure transition mirrors the extension's `nextAttemptState`
 * (app-layer, not importable under mobile layering): status and
 * goodCount are preserved, repeats stays 1 (one pass per attempt).
 */
import type { Progress, RiffStorage } from '@riff/lib/storage';

export async function appendSegmentAttempt(
  storage: RiffStorage,
  videoId: string,
  segmentId: string,
): Promise<Progress> {
  const existing =
    (await storage.getProgress(videoId)) ??
    ({
      activeSegmentId: null,
      loopMarks: [],
      riffState: {},
      lastOpenedAt: Date.now(),
    } satisfies Progress);
  const previous = existing.riffState[segmentId];
  const next: Progress = {
    ...existing,
    riffState: {
      ...existing.riffState,
      [segmentId]: {
        status: previous?.status ?? 'new',
        repeats: 1,
        attempts: (previous?.attempts ?? 0) + 1,
        goodCount: previous?.goodCount ?? 0,
        lastAt: Date.now(),
      },
    },
  };
  storage.enqueueProgress(videoId, next);
  await storage.flush();
  return next;
}
