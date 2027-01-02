/**
 * Library controller: recents, resume and open-touch over `RiffStorage`.
 * Pure logic over the storage singleton — screens render and call these,
 * they never read storage directly (mobile spec §7.3/§7.5).
 */
import {
  createDictationSession,
  isDictationRate,
  reconcileDictationSession,
  setDictationIgnoreEdgeExtras,
  type DictationSession,
} from '@riff/lib/dictation';
import type { TranscriptVideoDetails } from '@riff/lib/background-transcript';
import {
  captionlessMode,
  resolveSegmentId,
  type PracticeMode,
} from '@riff/lib/modes';
import type { Segment, TranscriptFailureReason } from '@riff/lib/messages';
import {
  type Progress,
  type RiffStorage,
  type Settings,
  type StorageAreaLike,
  type VideoRecord,
} from '@riff/lib/storage';
import { PARSER_VERSION, parseYouTubeUrl } from '@riff/lib/youtube';

import { loadCaptions, type CaptionLoad } from '@/platform/captions';
import { mobileStorageArea } from '@/platform/storage';
import { MOBILE_STORAGE_LIMITS } from '@/platform/storage-limits';
import { clearViTranslationCacheForVideo } from '@/platform/vi-translation';
import {
  readPlaylists,
  recordAloneOpen,
  recordPlaylistOpen,
  removePlaylist,
  removeVideoMark,
  type BeforeOpen,
  type PlaylistEntry,
  type PlaylistOpen,
} from '@/state/playlist-recents';
import {
  readPins,
  removePin,
  togglePin,
  type PinKind,
  type Pins,
} from '@/state/pins';
import {
  asCaptionGap,
  getWatchOnly,
  listWatchOnly,
  putWatchOnly,
  removeWatchOnly,
  resumePositionMs,
  updateWatchOnly,
  watchOnlyRecord,
  type CaptionGap,
  type WatchOnlyVideo,
} from '@/state/watch-only';

export type RecentItem = {
  videoId: string;
  title: string;
  channel: string;
  thumbnailUrl: string;
  /** 0 for a video without sentences, which resumes by time. */
  segmentCount: number;
  durationMs: number;
  positionMs: number;
  lastOpenedAt: number;
  /** Saved active segment, or null when none/unknown anymore. */
  currentSegmentId: string | null;
  currentSegmentIndex: number;
  /** A playlist's row: the fields above are of the video it is on. */
  playlist?: PlaylistEntry;
  /** That video was deleted: there is no place in it to tell. */
  unsaved?: true;
  /** Pinned to the top of the Học page. */
  pinned?: true;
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

/** The kept entry of a video that has no stored sentences, else null. */
async function watchOnlyVideo(
  storage: RiffStorage,
  videoId: string,
): Promise<WatchOnlyVideo | null> {
  const kept = await getWatchOnly(mobileStorageArea, videoId).catch(
    () => null,
  );
  return kept !== null && (await storage.getVideo(videoId)) === null
    ? kept
    : null;
}

/**
 * Video rows listed: all the videos mobile keeps (100, owner 2027-01-02);
 * Home paginates them, and an older video comes back after a newer delete.
 */
const RECENT_VIDEO_ROWS = MOBILE_STORAGE_LIMITS.maxVideos;

async function loadRecentItems(storage: RiffStorage): Promise<RecentItem[]> {
  const index = await storage.getIndex();
  const [saved, pins] = await Promise.all([
    readPlaylists(mobileStorageArea).catch(() => ({
      playlists: [],
      videos: [],
    })),
    readPins(mobileStorageArea).catch(
      (): Pins => ({ videos: [], playlists: [] }),
    ),
  ]);
  // Progress is small: it says which records are worth reading.
  const progresses = new Map(
    await Promise.all(
      index.videoIds.map(
        async (videoId) =>
          [videoId, await storage.getProgress(videoId)] as const,
      ),
    ),
  );
  const openedAlone = (videoId: string): number | null => {
    const mark = saved.videos.find((entry) => entry.videoId === videoId);
    return mark === undefined
      ? (progresses.get(videoId)?.lastOpenedAt ?? 0)
      : mark.aloneAt;
  };
  const listed = index.videoIds
    .flatMap((videoId) => {
      const at = openedAlone(videoId);
      return at === null ? [] : [{ videoId, at }];
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, RECENT_VIDEO_ROWS)
    .map((row) => row.videoId);
  // Plus the video each playlist row is on.
  const onPlaylists = saved.playlists.map((playlist) => playlist.videoId);
  const wanted = index.videoIds.filter(
    (videoId) => listed.includes(videoId) || onPlaylists.includes(videoId),
  );
  const items = await Promise.all(
    wanted.map(async (videoId) => {
      const video = await storage.getVideo(videoId);
      const progress = progresses.get(videoId) ?? null;
      if (video === null) {
        return null;
      }
      const segments = video.transcript.segments;
      const activeId = resolveSegmentId(
        segments,
        progress?.activeSegmentId ?? null,
      );
      const activeIndex = segments.findIndex(
        (segment) => segment.id === activeId,
      );
      return {
        videoId,
        title: video.title,
        channel: video.channel,
        thumbnailUrl: video.thumbnailUrl,
        segmentCount: segments.length,
        durationMs: video.durationMs,
        positionMs: 0,
        lastOpenedAt: progress?.lastOpenedAt ?? 0,
        currentSegmentId: activeIndex >= 0 ? activeId : null,
        currentSegmentIndex: Math.max(activeIndex, 0),
      } satisfies RecentItem;
    }),
  );
  const stored = items.filter((item): item is RecentItem => item !== null);
  const kept = await listWatchOnly(mobileStorageArea).catch(() => []);
  const watchOnly = kept
    .filter((video) => !stored.some((item) => item.videoId === video.videoId))
    .map(
      (video) =>
        ({
          videoId: video.videoId,
          title: video.title,
          channel: video.channel,
          thumbnailUrl: video.thumbnailUrl,
          segmentCount: 0,
          durationMs: video.durationMs,
          positionMs: video.positionMs,
          lastOpenedAt: video.lastOpenedAt,
          currentSegmentId: null,
          currentSegmentIndex: 0,
        }) satisfies RecentItem,
    );
  // Each list has its own cap, so neither pushes the other's videos out.
  const rows = [
    ...ownRows(
      [...stored.filter((item) => listed.includes(item.videoId)), ...watchOnly],
      saved.videos,
    ).map((item) =>
      pins.videos.includes(item.videoId)
        ? { ...item, pinned: true as const }
        : item,
    ),
    ...playlistRows([...stored, ...watchOnly], saved.playlists).map((item) =>
      item.playlist !== undefined &&
      pins.playlists.includes(item.playlist.playlistId)
        ? { ...item, pinned: true as const }
        : item,
    ),
  ];
  // Pinned rows first, each group still newest-opened first.
  return rows.sort(
    (a, b) =>
      Number(b.pinned === true) - Number(a.pinned === true) ||
      b.lastOpenedAt - a.lastOpenedAt,
  );
}

/** A video opened from a playlist has a row only if opened by itself too. */
function ownRows(
  videos: RecentItem[],
  marks: { videoId: string; aloneAt: number | null }[],
): RecentItem[] {
  return videos.flatMap((item) => {
    const mark = marks.find((entry) => entry.videoId === item.videoId);
    if (mark === undefined) return [item];
    return mark.aloneAt === null
      ? []
      : [{ ...item, lastOpenedAt: mark.aloneAt }];
  });
}

/** One row per playlist, with the progress of the video it is on. */
function playlistRows(
  videos: RecentItem[],
  playlists: PlaylistEntry[],
): RecentItem[] {
  return playlists.map((playlist) => {
    const video = videos.find((item) => item.videoId === playlist.videoId);
    return {
      ...(video ?? {
        videoId: playlist.videoId,
        title: playlist.videoTitle,
        channel: '',
        thumbnailUrl: playlist.thumbnailUrl,
        segmentCount: 0,
        durationMs: 0,
        positionMs: 0,
        currentSegmentId: null,
        currentSegmentIndex: 0,
        unsaved: true,
      }),
      lastOpenedAt: playlist.lastOpenedAt,
      playlist,
    };
  });
}

/** Videos newest-first by `lastOpenedAt`. */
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
  if ((await watchOnlyVideo(storage, videoId)) !== null) {
    await updateWatchOnly(mobileStorageArea, videoId, (video) => ({
      ...video,
      lastOpenedAt: nowMs,
    }));
    return;
  }
  const existing = (await storage.getProgress(videoId)) ?? emptyProgress();
  storage.enqueueProgress(videoId, { ...existing, lastOpenedAt: nowMs });
  await storage.flush();
}

export type UrlOpenResult =
  | { ok: true; videoId: string; mode: PracticeMode }
  | { ok: false; reason: 'invalid-url' | TranscriptFailureReason };

/** Whether the video is kept already, and when it was last opened. */
async function beforeOpen(
  storage: RiffStorage,
  videoId: string,
): Promise<BeforeOpen> {
  if ((await storage.getVideo(videoId)) !== null) {
    const progress = await storage.getProgress(videoId);
    return { stored: true, openedAt: progress?.lastOpenedAt ?? 0 };
  }
  const kept = await getWatchOnly(mobileStorageArea, videoId);
  return { stored: kept !== null, openedAt: kept?.lastOpenedAt ?? 0 };
}

/**
 * Which row of the recents an open belongs to (spec §6.2). Nothing is written
 * once the open is left: a row deleted meanwhile does not come back.
 */
async function recordOpen(
  storage: RiffStorage,
  videoId: string,
  before: BeforeOpen,
  playlist: PlaylistOpen | undefined,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) return;
  if (playlist === undefined) {
    await recordAloneOpen(mobileStorageArea, videoId, Date.now());
    return;
  }
  const video =
    (await storage.getVideo(videoId)) ??
    (await getWatchOnly(mobileStorageArea, videoId));
  if (video === null || signal?.aborted) return;
  await recordPlaylistOpen(
    mobileStorageArea,
    playlist,
    video,
    before,
    Date.now(),
  );
}

/**
 * Home open flow: validate the URL, load captions (cache-first), stamp the
 * open, and resolve the mode to enter the Player with. Never navigates —
 * the screen decides from the returned result. `row` is what a tapped result
 * showed: a request that got no reply still has a video to watch. `playlist`
 * is the one it is opened from, if any.
 */
export async function prepareUrlOpen(
  storage: RiffStorage,
  rawUrl: string,
  signal?: AbortSignal,
  row?: TranscriptVideoDetails,
  playlist?: PlaylistOpen,
  /** Auto-next: keep nothing of a video that cannot play, or once left. */
  { playableOnly = false }: { playableOnly?: boolean } = {},
): Promise<UrlOpenResult> {
  const parsed = parseYouTubeUrl(rawUrl);
  if (parsed === null) {
    return { ok: false, reason: 'invalid-url' };
  }
  // Read before the captions load stores the video.
  const before = await beforeOpen(storage, parsed.videoId).catch(() => ({
    stored: false,
    openedAt: 0,
  }));
  const loaded = await loadCaptions(parsed.videoId, {
    getVideo: (id) => storage.getVideo(id),
    putVideo: async (video) => {
      if (playableOnly && (signal?.aborted || video.playableInEmbed === false)) {
        return;
      }
      await storage.putVideo(video);
    },
    signal,
  });
  if (playableOnly) {
    if (signal?.aborted) return { ok: false, reason: 'fetch-failed' };
    if (loaded.video?.playableInEmbed === false) {
      return { ok: false, reason: 'blocked' };
    }
  }
  // A load cut short because the learner left opens nothing.
  if (signal?.aborted) return { ok: false, reason: 'fetch-failed' };
  // Offline or a failed fetch opens the stored sentences, as the recents do.
  if (loaded.ok) {
    await adoptCaptions(storage, loaded.video).catch(() => undefined);
  } else {
    const stored = await storage.getVideo(parsed.videoId).catch(() => null);
    if (stored === null) {
      // No sentences to practise with: Xem plays it all the same.
      const kept = await keepForWatching(parsed.videoId, loaded, row).catch(
        () => false,
      );
      if (!kept) return { ok: false, reason: loaded.reason };
      await recordOpen(
        storage,
        parsed.videoId,
        before,
        playlist,
        signal,
      ).catch(() => undefined);
      return {
        ok: true,
        videoId: parsed.videoId,
        mode: await savedCaptionlessMode(storage),
      };
    }
  }
  await touchOpened(storage, parsed.videoId).catch(() => undefined);
  await recordOpen(storage, parsed.videoId, before, playlist, signal).catch(
    () => undefined,
  );
  const index = await storage.getIndex().catch(() => null);
  return {
    ok: true,
    videoId: parsed.videoId,
    mode: index?.settings.practiceMode ?? 'watch',
  };
}

/**
 * A known "no captions" outlives a try that learned nothing newer: no reply
 * naming the video, or a refusal. A reply that lists an English track ends it,
 * whatever then went wrong with the track.
 */
function nextCaptionGap(
  known: CaptionGap | undefined,
  answer: CaptionGap,
  replied: boolean,
): CaptionGap {
  return known === 'no-captions' && (!replied || answer === 'blocked')
    ? known
    : answer;
}

/**
 * Remember a video that can be watched without sentences. False when there is
 * nothing to show: the reply did not name it, it was never kept and no row
 * was tapped, or the failure means it cannot play.
 */
async function keepForWatching(
  videoId: string,
  failure: Extract<CaptionLoad, { ok: false }>,
  row: TranscriptVideoDetails | undefined,
): Promise<boolean> {
  const gap = asCaptionGap(failure.reason);
  if (gap === null) return false;
  const known = await getWatchOnly(mobileStorageArea, videoId);
  const details = failure.video ?? known ?? row;
  if (details === undefined) return false;
  const now = Date.now();
  await putWatchOnly(mobileStorageArea, {
    ...details,
    videoId,
    captionGap: nextCaptionGap(known?.captionGap, gap, !!failure.video),
    lastOpenedAt: now,
    // A try that got no reply is not a check: the last answer keeps its age.
    checkedAt: failure.video ? now : (known?.checkedAt ?? now),
  });
  return true;
}

/**
 * Captions arrived for a video kept without them: it is a stored video from
 * now on, at the sentence where watching stopped.
 */
async function adoptCaptions(
  storage: RiffStorage,
  video: VideoRecord,
  /** The video is on screen: its minute is kept, however near the end. */
  { live = false }: { live?: boolean } = {},
): Promise<void> {
  const kept = await getWatchOnly(mobileStorageArea, video.videoId);
  // A record that could not be stored keeps the entry.
  if (kept === null || (await storage.getVideo(video.videoId)) === null) {
    return;
  }
  const positionMs = live
    ? kept.positionMs
    : resumePositionMs(kept.positionMs, video.durationMs);
  const progress =
    (await storage.getProgress(video.videoId)) ?? emptyProgress();
  const segment = video.transcript.segments
    .filter((candidate) => candidate.startMs <= positionMs)
    .at(-1);
  storage.enqueueProgress(video.videoId, {
    ...progress,
    activeSegmentId: progress.activeSegmentId ?? segment?.id ?? null,
    lastOpenedAt: Math.max(progress.lastOpenedAt, kept.lastOpenedAt),
  });
  await storage.flush();
  await removeWatchOnly(mobileStorageArea, video.videoId);
}

/** A video row's tap: the video is opened by itself. */
export async function prepareRecentOpen(
  storage: RiffStorage,
  videoId: string,
): Promise<PracticeMode> {
  await recordAloneOpen(mobileStorageArea, videoId, Date.now()).catch(
    () => undefined,
  );
  return openKept(storage, videoId);
}

/**
 * Open a video that is kept from a playlist, without asking for anything:
 * null when it is not kept.
 */
export async function openKeptFromPlaylist(
  storage: RiffStorage,
  videoId: string,
  playlist: PlaylistOpen,
  signal?: AbortSignal,
): Promise<PracticeMode | null> {
  const before = await beforeOpen(storage, videoId);
  if (!before.stored) return null;
  await recordOpen(storage, videoId, before, playlist, signal).catch(
    () => undefined,
  );
  return openKept(storage, videoId);
}

async function savedCaptionlessMode(
  storage: RiffStorage,
): Promise<PracticeMode> {
  const index = await storage.getIndex().catch(() => null);
  return captionlessMode(index?.settings.practiceMode ?? 'watch');
}

/** Stamp the open and resolve the Player mode. */
async function openKept(
  storage: RiffStorage,
  videoId: string,
): Promise<PracticeMode> {
  await touchOpened(storage, videoId).catch(() => undefined);
  if ((await watchOnlyVideo(storage, videoId).catch(() => null)) !== null) {
    return savedCaptionlessMode(storage);
  }
  const index = await storage.getIndex().catch(() => null);
  return index?.settings.practiceMode ?? 'watch';
}

export type PlayerOpen = {
  video: VideoRecord;
  resumeIndex: number;
  /** Null with sentences; else why there are none. */
  captionGap: CaptionGap | null;
  /** Where to seek a video without sentences; 0 = its start. */
  resumePositionMs: number;
  autoScroll: boolean;
  /** Mobile-only opt-in Xem background audio (mobile spec §8.8). */
  backgroundAudio: boolean;
  /** Mobile-only opt-in **Tự chuyển video** (mobile spec §6.3). */
  autoNext: boolean;
  dictationIgnoreEdgeExtras: boolean;
  /** Translation settings snapshot for Xem VI (#181/#182). */
  translationEnabled: boolean;
  translationSource: Settings['translationSource'];
  /** Xem subtitle switch and placement (extension `pageSubtitleInVideo`). */
  pageSubtitle: boolean;
  pageSubtitleInVideo: boolean;
  pageSubtitleStyle: Settings['pageSubtitleStyle'];
  transcriptStyle: Settings['transcriptStyle'];
  preferVietnameseCaptions: boolean;
  preferAiOverOnDevice: boolean;
  aiProvider: string;
  aiModel: string;
  aiEffort: string;
  aiManualBaseUrl: string;
  aiExplainLevel: string;
  /** Lookup + TTS settings snapshot (#183); lookupEnabled defaults on. */
  lookupEnabled: boolean;
  /** #210 pause-on-lookup toggle (mobile-only UI). */
  pauseVideoOnLookup: boolean;
  aiTtsEnabled: boolean;
  aiTtsVoice: string;
  aiTtsModel: string;
  kittenTtsVoice: string;
  /** `/btw` settings snapshot (#184). */
  aiBtwEnabled: boolean;
  aiBtwSystemPrompt: string;
};

/** The player proved another length than the stored one (spec §8.2). */
export async function saveVideoDuration(
  storage: RiffStorage,
  videoId: string,
  durationMs: number,
): Promise<void> {
  const video = await storage.getVideo(videoId);
  if (video !== null) {
    await storage.putVideo({ ...video, durationMs });
    return;
  }
  await updateWatchOnly(mobileStorageArea, videoId, (kept) => ({
    ...kept,
    durationMs,
  }));
}

/** Where Xem is in a video without sentences. */
export async function saveWatchPosition(
  videoId: string,
  positionMs: number,
): Promise<void> {
  await updateWatchOnly(mobileStorageArea, videoId, (video) => ({
    ...video,
    positionMs: Math.round(positionMs),
    lastOpenedAt: Date.now(),
  }));
}

/**
 * Ask for the captions reply again, past anything stored: captions may exist
 * now, or the owner may have allowed playing outside YouTube since. A failed
 * read keeps what is stored. Returns why there are still no sentences, null
 * once there are.
 */
export async function rereadCaptions(
  storage: RiffStorage,
  videoId: string,
  signal?: AbortSignal,
  load: typeof loadCaptions = loadCaptions,
): Promise<CaptionGap | null> {
  const loaded = await load(videoId, {
    putVideo: async (video) => {
      if (!signal?.aborted) await storage.putVideo(video);
    },
    signal,
  });
  // Left, or too late to matter: nothing is kept from it.
  if (signal?.aborted) return null;
  if (loaded.ok) {
    await adoptCaptions(storage, loaded.video, { live: true });
    return null;
  }
  const answer = asCaptionGap(loaded.reason);
  await updateWatchOnly(mobileStorageArea, videoId, (kept) => ({
    ...kept,
    // The reply that names the video is the newer word on embedding.
    ...(loaded.video && { playableInEmbed: undefined, ...loaded.video }),
    captionGap: nextCaptionGap(
      kept.captionGap,
      answer ?? kept.captionGap,
      !!loaded.video,
    ),
    checkedAt: loaded.video ? Date.now() : kept.checkedAt,
  }));
  const kept = await getWatchOnly(mobileStorageArea, videoId);
  return kept?.captionGap ?? answer;
}

export type PlayerOpenDeps = {
  loadCaptions?: typeof loadCaptions;
  /** Aborted when the screen being opened is left. */
  signal?: AbortSignal;
  /** The same video mounted again (**Thử lại**): no start from the top. */
  again?: boolean;
};

/** How long a re-read of older sentences may hold the Player back. */
const REREAD_WAIT_MS = 3_500;
/**
 * How long an answer stands before a video without sentences is asked about
 * again on open: a failed request soon, "no captions" only the next day.
 */
const RECHECK_AFTER_MS = {
  failed: 60_000,
  none: 24 * 60 * 60 * 1000,
};

/**
 * Ask again for a video being opened without sentences. An answer that comes
 * after `REREAD_WAIT_MS`, or once the screen is left, counts for nothing:
 * the Player is already on the kept video, and the next open asks again.
 */
async function askOnOpen(
  storage: RiffStorage,
  kept: WatchOnlyVideo,
  load: typeof loadCaptions,
  signal: AbortSignal | undefined,
): Promise<void> {
  const after =
    kept.captionGap === 'no-captions'
      ? RECHECK_AFTER_MS.none
      : RECHECK_AFTER_MS.failed;
  if (Date.now() - kept.checkedAt < after) return;
  const asking = new AbortController();
  const leave = () => asking.abort();
  signal?.addEventListener('abort', leave, { once: true });
  await withinRereadWait(
    rereadCaptions(storage, kept.videoId, asking.signal, load),
  );
  asking.abort();
  signal?.removeEventListener('abort', leave);
}

/** Null past `REREAD_WAIT_MS`; the request still runs and stores its answer. */
async function withinRereadWait<T>(task: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const settled = await Promise.race([
    task.catch(() => null),
    new Promise<null>((resolve) => {
      timer = setTimeout(resolve, REREAD_WAIT_MS, null);
    }),
  ]);
  clearTimeout(timer);
  return settled;
}

/**
 * Sentences cut by an older parser are fetched again before the Player opens
 * them. Offline, a failed fetch or no answer in `REREAD_WAIT_MS` keeps the
 * stored ones; a later answer is stored for the next open.
 */
async function currentVideo(
  storage: RiffStorage,
  video: VideoRecord,
  load: typeof loadCaptions,
  signal: AbortSignal | undefined,
): Promise<VideoRecord> {
  if (video.transcript.parserVersion === PARSER_VERSION) {
    return video;
  }
  const loaded = await withinRereadWait(
    load(video.videoId, {
      getVideo: (id) => storage.getVideo(id),
      putVideo: (next) => storage.putVideo(next),
      signal,
    }),
  );
  return loaded?.ok ? loaded.video : video;
}

/**
 * Player data load: the stored record plus the saved segment index.
 * Returns null when the video is not in the library anymore.
 */
export async function loadPlayerOpen(
  storage: RiffStorage,
  videoId: string,
  deps: PlayerOpenDeps = {},
): Promise<PlayerOpen | null> {
  const [stored, index] = await Promise.all([
    storage.getVideo(videoId),
    storage.getIndex(),
  ]);
  const load = deps.loadCaptions ?? loadCaptions;
  let video: VideoRecord;
  let kept: WatchOnlyVideo | null = null;
  if (stored !== null) {
    video = await currentVideo(storage, stored, load, deps.signal);
    // Sentences may have been stored with a minute still kept beside them.
    await adoptCaptions(storage, video).catch(() => undefined);
  } else {
    kept = await watchOnlyVideo(storage, videoId);
    if (kept === null) return null;
    await askOnOpen(storage, kept, load, deps.signal);
    const captioned = await storage.getVideo(videoId);
    if (captioned !== null) {
      video = captioned;
      kept = null;
    } else {
      kept = (await watchOnlyVideo(storage, videoId)) ?? kept;
      video = watchOnlyRecord(kept);
    }
  }
  const progress = await storage.getProgress(videoId);
  const segments = video.transcript.segments;
  const activeId = resolveSegmentId(
    segments,
    progress?.activeSegmentId ?? null,
  );
  const activeIndex = segments.findIndex((segment) => segment.id === activeId);
  await touchOpened(storage, videoId).catch(() => undefined);
  return {
    video,
    resumeIndex: Math.max(activeIndex, 0),
    captionGap: kept?.captionGap ?? null,
    resumePositionMs:
      kept === null
        ? 0
        : deps.again
          ? kept.positionMs
          : resumePositionMs(kept.positionMs, kept.durationMs),
    autoScroll: index.settings.autoScroll,
    backgroundAudio: index.settings.backgroundAudio ?? false,
    autoNext: index.settings.autoNext ?? false,
    dictationIgnoreEdgeExtras: index.settings.dictationIgnoreEdgeExtras,
    translationEnabled: index.settings.translationEnabled,
    translationSource: index.settings.translationSource,
    pageSubtitle: index.settings.pageSubtitle,
    pageSubtitleInVideo: index.settings.pageSubtitleInVideo,
    pageSubtitleStyle: index.settings.pageSubtitleStyle,
    transcriptStyle: index.settings.transcriptStyle,
    preferVietnameseCaptions: index.settings.preferVietnameseCaptions,
    preferAiOverOnDevice: index.settings.preferAiOverOnDevice,
    aiProvider: index.settings.aiProvider,
    aiModel: index.settings.aiModel,
    aiEffort: index.settings.aiEffort,
    aiManualBaseUrl: index.settings.aiManualBaseUrl,
    aiExplainLevel: index.settings.aiExplainLevel,
    lookupEnabled: index.settings.lookupEnabled ?? true,
    pauseVideoOnLookup: index.settings.pauseVideoOnLookup ?? true,
    aiTtsEnabled: index.settings.aiTtsEnabled,
    aiTtsVoice: index.settings.aiTtsVoice,
    aiTtsModel: index.settings.aiTtsModel,
    kittenTtsVoice: index.settings.kittenTtsVoice,
    aiBtwEnabled: index.settings.aiBtwEnabled,
    aiBtwSystemPrompt: index.settings.aiBtwSystemPrompt,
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

/**
 * Delete a video with its transcript, progress, translation caches and
 * stored dictation session. The raw area is resolved inside the
 * controller so callers cannot silently orphan the raw-key records
 * (`mobile:vi:*`, `mobile:dictation:*`) by omitting them.
 */
export async function removeVideo(
  storage: RiffStorage,
  videoId: string,
): Promise<void> {
  await storage.removeVideo(videoId);
  await removeWatchOnly(mobileStorageArea, videoId).catch(() => undefined);
  await removeDictationSession(mobileStorageArea, videoId).catch(
    () => undefined,
  );
  await clearViTranslationCacheForVideo(mobileStorageArea, videoId).catch(
    () => undefined,
  );
  // A playlist row stays: it can open the video again.
  await removeVideoMark(mobileStorageArea, videoId).catch(() => undefined);
  await removePin(mobileStorageArea, 'video', videoId).catch(() => undefined);
}

/** A playlist row's delete: the videos and their progress are not touched. */
export async function removeRecentPlaylist(playlistId: string): Promise<void> {
  await removePlaylist(mobileStorageArea, playlistId);
  await removePin(mobileStorageArea, 'playlist', playlistId).catch(
    () => undefined,
  );
}

/** Pin or unpin a Học-page row (a video or a studied playlist). */
export function toggleRecentPin(kind: PinKind, id: string): Promise<void> {
  return togglePin(mobileStorageArea, kind, id);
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
    mode:
      first.segmentCount === 0
        ? captionlessMode(index.settings.practiceMode)
        : index.settings.practiceMode,
    segmentId: first.currentSegmentId,
    segmentIndex: first.currentSegmentIndex,
  };
}

/* -------------------------------------------------------------------------- */
/* Dictation session persistence (mobile spec §7.5: `mobile:dictation:<id>`)  */
/* -------------------------------------------------------------------------- */

export type DictationStore = Pick<StorageAreaLike, 'get' | 'set' | 'remove'>;

export const DICTATION_SESSION_KEY_PREFIX = 'mobile:dictation:';
export const DICTATION_SESSION_LRU_KEY = 'mobile:dictation:lru';
export const MAX_STORED_DICTATION_SESSIONS = 20;

export function dictationSessionKey(videoId: string): string {
  return `${DICTATION_SESSION_KEY_PREFIX}${videoId}`;
}

/** Next LRU order (newest first) and the ids evicted past the cap. */
export function nextDictationLru(
  current: readonly string[],
  videoId: string,
  cap: number = MAX_STORED_DICTATION_SESSIONS,
): { next: string[]; evicted: string[] } {
  const rest = current.filter((id) => id !== videoId);
  const next = [videoId, ...rest].slice(0, cap);
  return { next, evicted: rest.slice(cap - 1) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Guard for a stored session. Anything malformed (wrong rate, non-record
 * entries, unknown entry status) rejects the whole value so the caller
 * starts a fresh session instead of resuming corrupt state.
 */
export function parseDictationSession(value: unknown): DictationSession | null {
  if (!isRecord(value)) return null;
  const { currentSegmentId, rate, ignoreEdgeExtras, entries, drafts } = value;
  if (
    (currentSegmentId !== null && typeof currentSegmentId !== 'string') ||
    !isDictationRate(rate) ||
    typeof ignoreEdgeExtras !== 'boolean' ||
    !isRecord(entries) ||
    !isRecord(drafts)
  ) {
    return null;
  }
  for (const entry of Object.values(entries)) {
    if (!isRecord(entry)) return null;
    if (
      entry.status !== 'checked' &&
      entry.status !== 'revealed' &&
      entry.status !== 'skipped'
    ) {
      return null;
    }
    if (entry.status === 'checked' && !isValidDictationResult(entry.result)) {
      return null;
    }
    if (
      entry.status === 'revealed' &&
      entry.result !== null &&
      !isValidDictationResult(entry.result)
    ) {
      return null;
    }
  }
  for (const draft of Object.values(drafts)) {
    if (typeof draft !== 'string') return null;
  }
  return value as unknown as DictationSession;
}

const WORD_KINDS = new Set([
  'correct',
  'missing',
  'wrong',
  'near',
  'ignored',
]);

/**
 * Deep-check a stored DictationResult: renderers map over `words` and the
 * summary aggregates the counts, so a record-shaped-but-wrong result must
 * reject the whole session instead of crashing the card.
 */
function isValidDictationResult(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const { words, extras, ignoredExtras, correct, near, missing, wrong, total } =
    value;
  const isCount = (n: unknown) =>
    typeof n === 'number' && Number.isFinite(n) && n >= 0;
  if (
    !Array.isArray(words) ||
    !Array.isArray(extras) ||
    !Array.isArray(ignoredExtras) ||
    !isCount(correct) ||
    !isCount(near) ||
    !isCount(missing) ||
    !isCount(wrong) ||
    !isCount(total)
  ) {
    return false;
  }
  if (!extras.every((item) => typeof item === 'string')) return false;
  if (!ignoredExtras.every((item) => typeof item === 'string')) return false;
  return words.every(
    (word) =>
      isRecord(word) &&
      typeof word.kind === 'string' &&
      WORD_KINDS.has(word.kind) &&
      typeof word.display === 'string' &&
      typeof word.separator === 'string',
  );
}

async function readDictationLru(area: DictationStore): Promise<string[]> {
  const items = await area.get(DICTATION_SESSION_LRU_KEY);
  const value = items[DICTATION_SESSION_LRU_KEY];
  return Array.isArray(value)
    ? value.filter((id): id is string => typeof id === 'string')
    : [];
}

/** Stored session for a video, or null when missing/corrupt. Never throws. */
export async function loadDictationSession(
  area: DictationStore,
  videoId: string,
): Promise<DictationSession | null> {
  try {
    const key = dictationSessionKey(videoId);
    const items = await area.get(key);
    return parseDictationSession(items[key]);
  } catch {
    return null;
  }
}

/**
 * Persist a session and move its video to the newest LRU slot, evicting the
 * oldest sessions past the cap so storage stays bounded.
 */
export async function saveDictationSession(
  area: DictationStore,
  videoId: string,
  session: DictationSession,
): Promise<void> {
  const { next, evicted } = nextDictationLru(
    await readDictationLru(area),
    videoId,
  );
  await area.set({
    [dictationSessionKey(videoId)]: session,
    [DICTATION_SESSION_LRU_KEY]: next,
  });
  if (evicted.length > 0) {
    await area.remove(evicted.map(dictationSessionKey));
  }
}

/**
 * Settings → Xoá toàn bộ dữ liệu: remove every key in the local store
 * (videos, progress, settings, game profile, dictation sessions). The next
 * index load recreates default settings.
 */
export async function clearAllData(area: DictationStore): Promise<void> {
  const keys = Object.keys(await area.get());
  if (keys.length > 0) {
    await area.remove(keys);
  }
}

/* Singleton-bound wrappers: app code (hooks/screens) never touches the raw
   storage area; the area-explicit forms above remain for unit tests. */

export function loadStoredDictationSession(
  videoId: string,
): Promise<DictationSession | null> {
  return loadDictationSession(mobileStorageArea, videoId);
}

export function persistDictationSession(
  videoId: string,
  session: DictationSession,
): Promise<void> {
  return saveDictationSession(mobileStorageArea, videoId, session);
}

export function clearAllLocalData(): Promise<void> {
  return clearAllData(mobileStorageArea);
}

/** Drop a video's stored session and its LRU slot (video deletion). */
export async function removeDictationSession(
  area: DictationStore,
  videoId: string,
): Promise<void> {
  const next = (await readDictationLru(area)).filter((id) => id !== videoId);
  await area.remove(dictationSessionKey(videoId));
  await area.set({ [DICTATION_SESSION_LRU_KEY]: next });
}

/**
 * Session to open with: the stored one fitted to the current sentences (edge
 * tolerance re-synced to the global setting), or a fresh session at the
 * preferred/resume segment.
 */
export function resolveDictationSession(
  segments: readonly Pick<Segment, 'id' | 'startMs' | 'text'>[],
  stored: DictationSession | null,
  preferredSegmentId: string | null,
  ignoreEdgeExtras: boolean,
): DictationSession {
  if (stored !== null) {
    return setDictationIgnoreEdgeExtras(
      reconcileDictationSession(stored, segments),
      ignoreEdgeExtras,
    );
  }
  return createDictationSession(segments, preferredSegmentId, ignoreEdgeExtras);
}
