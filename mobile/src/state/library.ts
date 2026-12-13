/**
 * Library controller: recents, resume and open-touch over `RiffStorage`.
 * Pure logic over the storage singleton — screens render and call these,
 * they never read storage directly (mobile spec §7.3/§7.5).
 */
import type { PracticeMode } from '@riff/lib/modes';
import {
  MAX_VIDEOS,
  type Progress,
  type RiffStorage,
} from '@riff/lib/storage';

export type RecentItem = {
  videoId: string;
  title: string;
  channel: string;
  thumbnailUrl: string;
  segmentCount: number;
  lastOpenedAt: number;
  /** Saved active segment, or null when none/unknown anymore. */
  currentSegmentId: string | null;
  currentSegmentIndex: number;
};

export type ResumeTarget = {
  videoId: string;
  mode: PracticeMode;
  segmentId: string | null;
  segmentIndex: number;
};

function emptyProgress(): Progress {
  return {
    activeSegmentId: null,
    loopMarks: [],
    riffState: {},
    lastOpenedAt: 0,
  };
}

async function loadRecentItems(storage: RiffStorage): Promise<RecentItem[]> {
  const index = await storage.getIndex();
  const items = await Promise.all(
    index.videoIds.map(async (videoId) => {
      const [video, progress] = await Promise.all([
        storage.getVideo(videoId),
        storage.getProgress(videoId),
      ]);
      if (video === null) {
        return null;
      }
      const segments = video.transcript.segments;
      const activeId = progress?.activeSegmentId ?? null;
      const activeIndex =
        activeId === null
          ? -1
          : segments.findIndex((segment) => segment.id === activeId);
      return {
        videoId,
        title: video.title,
        channel: video.channel,
        thumbnailUrl: video.thumbnailUrl,
        segmentCount: segments.length,
        lastOpenedAt: progress?.lastOpenedAt ?? 0,
        currentSegmentId: activeIndex >= 0 ? activeId : null,
        currentSegmentIndex: Math.max(activeIndex, 0),
      } satisfies RecentItem;
    }),
  );
  return items
    .filter((item): item is RecentItem => item !== null)
    .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
    .slice(0, MAX_VIDEOS);
}

/** Videos newest-first by `lastOpenedAt`, capped at `MAX_VIDEOS`. */
export async function listRecents(
  storage: RiffStorage,
): Promise<RecentItem[]> {
  return loadRecentItems(storage);
}

/** Stamp `lastOpenedAt` without losing marks, riff state or the segment. */
export async function touchOpened(
  storage: RiffStorage,
  videoId: string,
  nowMs: number = Date.now(),
): Promise<void> {
  const existing = (await storage.getProgress(videoId)) ?? emptyProgress();
  storage.enqueueProgress(videoId, { ...existing, lastOpenedAt: nowMs });
  await storage.flush();
}

/**
 * Where relaunch resumes: the newest video, the last practice mode from
 * settings, and its saved segment. Null when nothing was ever opened.
 */
export async function resolveResume(
  storage: RiffStorage,
): Promise<ResumeTarget | null> {
  const [recents, index] = await Promise.all([
    loadRecentItems(storage),
    storage.getIndex(),
  ]);
  const first = recents[0];
  if (first === undefined) {
    return null;
  }
  return {
    videoId: first.videoId,
    mode: index.settings.practiceMode,
    segmentId: first.currentSegmentId,
    segmentIndex: first.currentSegmentIndex,
  };
}
