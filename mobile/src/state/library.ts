/**
 * Library controller: recents, resume and open-touch over `RiffStorage`.
 * Pure logic over the storage singleton — screens render and call these,
 * they never read storage directly (mobile spec §7.3/§7.5).
 */
import type { PracticeMode } from '@riff/lib/modes';
import type { TranscriptFailureReason } from '@riff/lib/messages';
import {
  MAX_VIDEOS,
  type Progress,
  type RiffStorage,
  type VideoRecord,
} from '@riff/lib/storage';
import { parseYouTubeUrl } from '@riff/lib/youtube';

import { loadCaptions } from '@/platform/captions';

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

export type UrlOpenResult =
  | { ok: true; videoId: string; mode: PracticeMode }
  | { ok: false; reason: 'invalid-url' | TranscriptFailureReason };

/**
 * Home paste flow: validate the URL, load captions (cache-first), stamp the
 * open, and resolve the mode to enter the Player with. Never navigates —
 * the screen decides from the returned result.
 */
export async function prepareUrlOpen(
  storage: RiffStorage,
  rawUrl: string,
): Promise<UrlOpenResult> {
  const parsed = parseYouTubeUrl(rawUrl);
  if (parsed === null) {
    return { ok: false, reason: 'invalid-url' };
  }
  const loaded = await loadCaptions(parsed.videoId, {
    getVideo: (id) => storage.getVideo(id),
    putVideo: (video) => storage.putVideo(video),
  });
  if (!loaded.ok) {
    return { ok: false, reason: loaded.reason };
  }
  await touchOpened(storage, parsed.videoId).catch(() => undefined);
  const index = await storage.getIndex().catch(() => null);
  return {
    ok: true,
    videoId: parsed.videoId,
    mode: index?.settings.practiceMode ?? 'watch',
  };
}

/** Recents tap: stamp the open and resolve the Player mode. */
export async function prepareRecentOpen(
  storage: RiffStorage,
  videoId: string,
): Promise<PracticeMode> {
  await touchOpened(storage, videoId).catch(() => undefined);
  const index = await storage.getIndex().catch(() => null);
  return index?.settings.practiceMode ?? 'watch';
}

export type PlayerOpen = {
  video: VideoRecord;
  resumeIndex: number;
  autoScroll: boolean;
};

/**
 * Player data load: the stored record plus the saved segment index.
 * Returns null when the video is not in the library anymore.
 */
export async function loadPlayerOpen(
  storage: RiffStorage,
  videoId: string,
): Promise<PlayerOpen | null> {
  const [video, progress, index] = await Promise.all([
    storage.getVideo(videoId),
    storage.getProgress(videoId),
    storage.getIndex(),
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
  await touchOpened(storage, videoId).catch(() => undefined);
  return {
    video,
    resumeIndex: Math.max(activeIndex, 0),
    autoScroll: index.settings.autoScroll,
  };
}

/** Persist the segment the player is currently on (resume "Câu X"). */
export async function saveActiveSegment(
  storage: RiffStorage,
  videoId: string,
  segmentId: string | null,
): Promise<void> {
  const existing = (await storage.getProgress(videoId)) ?? emptyProgress();
  storage.enqueueProgress(videoId, {
    ...existing,
    activeSegmentId: segmentId,
    lastOpenedAt: Date.now(),
  });
  await storage.flush();
}

/** Remember the last practice mode; it is the resume mode on relaunch. */
export async function savePracticeMode(
  storage: RiffStorage,
  mode: PracticeMode,
): Promise<void> {
  await storage.updateSettings({ practiceMode: mode });
}

/** Delete a video with its transcript, progress and translation cache. */
export async function removeVideo(
  storage: RiffStorage,
  videoId: string,
): Promise<void> {
  await storage.removeVideo(videoId);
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
