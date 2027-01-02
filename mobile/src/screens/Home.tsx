/**
 * Home (mobile spec §6.2): one smart input (YouTube link or search words),
 * continue learning, recents. No account and no personalized feed.
 * Owner-directed additions: in-app YouTube search (#209, with channels and
 * playlists since 2026-12-24 — results in session memory only, tapping a video
 * reuses the paste-link flow), plus the no-video
 * lookup + quick `/btw` header buttons (#184 follow-up) — lookup sheet and
 * popup-style chat, nothing persisted.
 */
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ChevronUp,
  ListVideo,
  Loader2,
  Pin,
  Play,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';

import { Button } from '@riff/components/ui/button';
import { Input } from '@riff/components/ui/input';
import { createAiSessionId } from '@riff/lib/ai';
import { captionlessMode, type PracticeMode } from '@riff/lib/modes';
import { formatTimeMs } from '@riff/lib/format';
import type { TranscriptFailureReason } from '@riff/lib/messages';
import type { RiffStorage, Settings } from '@riff/lib/storage';

import {
  listRecents,
  prepareRecentOpen,
  prepareUrlOpen,
  removeRecentPlaylist,
  removeVideo,
  resolveResume,
  toggleRecentPin,
  type RecentItem,
} from '@/state/library';
import { classifyHomeInput, type ChannelLink } from '@/state/home-input';
import { asCaptionGap } from '@/state/watch-only';
import { rememberChannel } from '@/state/channel-ids';
import {
  createPlayQueue,
  MAX_QUEUE,
  useQueued,
  type PlayQueue,
} from '@/state/play-queue';
import { clockMs, listPlace } from '@/state/youtube-format';
import { useBackDismiss } from '@/app/use-back';
import { BtwSheet } from '@/screens/BtwSheet';
import { ROW_ACTION, ROW_CARD, ROW_TAP } from '@/screens/card-row';
import { LookupSheet } from '@/screens/LookupSheet';
import { ProgressBar } from '@/screens/ProgressBar';
import { ListPanel } from '@/screens/ListPanel';
import { PlaylistResumeBar } from '@/screens/PlaylistResume';
import { QueueSheet } from '@/screens/QueueSheet';
import { SearchResults, SECTION_TITLE } from '@/screens/SearchResults';
import {
  ROW_THUMB_BESIDE,
  type VideoOpening,
} from '@/screens/YoutubeCards';
import {
  createBrowseMemory,
  playlistOpen,
  sourceFrom,
  useBrowse,
  viewId,
  type BrowseMemory,
  type ListView,
  type ViewTarget,
} from '@/state/browse';
import { useQuickBtwChat } from '@/state/use-quick-btw';
import {
  createMobileLookup,
  type LookupSettingsSnapshot,
} from '@/state/lookup';
import {
  resumePlaylist,
  type PlaylistNotice,
} from '@/state/playlist-resume';
import type { PlaylistEntry } from '@/state/playlist-recents';
import { modeLabel } from '@/state/routes';
import type { VideoSource } from '@/state/video-source';
import {
  ChannelNotFoundError,
  resolveChannelHandle,
} from '@/state/youtube-channel';
import {
  searchYouTube,
  type YoutubeChannel,
  type YoutubePlaylist,
  type YoutubeSearchItem,
} from '@/state/youtube-search';

/** Gần đây rows per page (10); the continue card stays above the pages. */
const RECENTS_PAGE_SIZE = 10;

const FAILURE_COPY: Partial<
  Record<TranscriptFailureReason | 'invalid-url', string>
> = {
  'invalid-url':
    'Link chưa đúng. Dán link video, kênh hoặc playlist YouTube rồi thử lại.',
  'no-captions': 'Video này không có phụ đề. RiffEcho cần phụ đề tiếng Anh để học.',
  'empty-track': 'Phụ đề của video này trống. Thử video khác nhé.',
  blocked: 'YouTube chặn tải phụ đề của video này.',
  'login-required': 'Video này cần đăng nhập để mở phụ đề.',
  'live-unsupported': 'Livestream chưa hỗ trợ phụ đề ở bản này.',
  'fetch-failed': 'Không tải được phụ đề. Kiểm tra mạng rồi thử lại.',
  'parse-failed': 'Không đọc được phụ đề của video này.',
};

function failureCopy(reason: keyof typeof FAILURE_COPY): string {
  return (
    FAILURE_COPY[reason] ??
    'Không tải được phụ đề. Kiểm tra mạng rồi thử lại.'
  );
}

/** Asking again can help: the captions request itself failed. */
function isRetryable(reason: 'invalid-url' | TranscriptFailureReason) {
  const gap = reason === 'invalid-url' ? null : asCaptionGap(reason);
  return gap !== null && gap !== 'no-captions';
}

const CLOSED_PLAYLIST_COPY = {
  login: 'Playlist này cần đăng nhập YouTube nên không mở được.',
  mix: 'Playlist mix này chưa mở được trong app.',
};

/** A playlist known only by its link; the reply fills the rest in. */
function linkedPlaylist(playlistId: string): YoutubePlaylist {
  return {
    playlistId,
    title: '',
    channel: '',
    videoCountText: '',
    thumbnailUrl: '',
  };
}

/** A channel known only by its link; the reply fills the rest in. */
function linkedChannel(channelId: string, handle: string): YoutubeChannel {
  let name = handle;
  try {
    name = decodeURIComponent(handle);
  } catch {
    // A stray `%` in a pasted link: show it as it was typed.
  }
  return {
    channelId,
    name: name || 'Kênh YouTube',
    handle: '',
    subscribersText: '',
    avatarUrl: '',
  };
}

/** A studied playlist as a list row shows it, until its reply comes. */
function savedPlaylist(entry: PlaylistEntry): YoutubePlaylist {
  return {
    playlistId: entry.playlistId,
    title: entry.title,
    channel: entry.channel,
    videoCountText:
      entry.videoCount === null ? '' : `${entry.videoCount} videos`,
    thumbnailUrl: entry.thumbnailUrl,
  };
}

/**
 * Where the learner stopped in a row's video: a sentence, or a time when it
 * has none; '' for a video that was deleted.
 */
function savedPlace(item: RecentItem): string {
  if (item.unsaved) return '';
  return item.segmentCount === 0
    ? `${formatTimeMs(item.positionMs)} / ${formatTimeMs(item.durationMs)}`
    : `Câu ${item.currentSegmentIndex + 1}/${item.segmentCount}`;
}

/** The channel named over a list view's rows. */
function viewChannel(view: ListView | null): string {
  if (view === null) return '';
  return view.kind === 'channel' ? view.channel.name : view.playlist.channel;
}

/** One row of the recents: the playlist's, or the video's own. */
function rowId(item: RecentItem): string {
  return item.playlist?.playlistId ?? item.videoId;
}

/** The one open or search in flight; nothing else starts until it settles. */
type Pending =
  | { kind: 'link' }
  | { kind: 'search' }
  | { kind: 'recent' }
  | { kind: 'playlist'; playlistId: string }
  | { kind: 'result'; videoId: string }
  | { kind: 'queued'; videoId: string };

type HomeProps = {
  storage: RiffStorage;
  /** `source`: the list the video was opened from, if any. */
  onOpenPlayer: (
    videoId: string,
    mode: PracticeMode,
    source?: VideoSource,
    playlistNotice?: PlaylistNotice,
  ) => void;
  /** Results and list view kept for the app session (never stored). */
  memory?: BrowseMemory;
  /** What **Thêm vào hàng chờ** fills: the app session's queue. */
  queue?: PlayQueue;
};

export function HomeScreen({
  storage,
  onOpenPlayer,
  memory,
  queue: keptQueue,
}: HomeProps) {
  const [draft, setDraft] = useState('');
  const [error, setErrorState] = useState<{
    message: string;
    /** Thử lại sends the box again. */
    retry: boolean;
  } | null>(null);
  const setError = (message: string | null, retry = false) =>
    setErrorState(message === null ? null : { message, retry });
  // YouTube search (#209): session-memory only, never persisted.
  const [keptHere] = useState(createBrowseMemory);
  const kept = memory ?? keptHere;
  const {
    browse,
    showResults: showSearchResults,
    clear,
    setFilter,
    retryList,
    openView,
    closeView,
    loadMore,
  } = useBrowse(kept);
  const searchAbortRef = useRef<AbortController | null>(null);
  const linkAbortRef = useRef<AbortController | null>(null);
  // A video still opening when Home is left must not open the Player later,
  // nor ask for its captions again.
  const leaveRef = useRef(new AbortController());
  useEffect(() => {
    const leave = new AbortController();
    leaveRef.current = leave;
    return () => {
      leave.abort();
      searchAbortRef.current?.abort();
      linkAbortRef.current?.abort();
    };
  }, []);
  const [openError, setOpenError] = useState<{
    videoId: string;
    message: string;
  } | null>(null);
  const [pending, setPendingState] = useState<Pending | null>(null);
  // The ref settles two taps in one frame before state has re-rendered.
  const pendingRef = useRef<Pending | null>(null);
  const setPending = (next: Pending | null) => {
    pendingRef.current = next;
    setPendingState(next);
  };
  // Đóng removes itself: focus moves to the heading that replaces the
  // results (never the input, which would pop the keyboard).
  const recentsHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const recentListHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const focusRecentsRef = useRef(false);
  const mainRef = useRef<HTMLElement | null>(null);
  // The channel or playlist row to focus again when its view closes.
  const returnRowRef = useRef<string | null>(null);
  const headerActionsRef = useRef<HTMLDivElement | null>(null);
  const [recents, setRecents] = useState<RecentItem[]>([]);
  const [recentPage, setRecentPage] = useState(0);
  const [resumeMode, setResumeMode] = useState<PracticeMode | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  // **Học tiếp** in flight; going back drops it.
  const resumeRef = useRef<AbortController | null>(null);
  // Why it could not open anything.
  const [resumeError, setResumeError] = useState<string | null>(null);
  // Settings snapshot for the Home lookup/quick-chat entry (#184
  // follow-up): loaded with the recents; the buttons hide until known.
  const [settings, setSettings] = useState<Settings | null>(null);
  const [lookupOpen, setLookupOpen] = useState(false);
  const lookupTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [btwSheetOpen, setBtwSheetOpen] = useState(false);
  const [btwHintOpen, setBtwHintOpen] = useState(false);
  const btwTriggerRef = useRef<HTMLButtonElement | null>(null);
  const lookupSessionId = useMemo(() => createAiSessionId(), []);

  const reload = useCallback(async () => {
    try {
      const [items, resume, index] = await Promise.all([
        listRecents(storage),
        resolveResume(storage).catch(() => null),
        storage.getIndex().catch(() => null),
      ]);
      setRecents(items);
      setResumeMode(resume?.mode ?? null);
      setSettings(index?.settings ?? null);
    } catch {
      setRecents([]);
      setResumeMode(null);
      setSettings(null);
    }
  }, [storage]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const lookupSettings: LookupSettingsSnapshot | null =
    settings !== null
      ? {
          translationEnabled: settings.translationEnabled,
          translationSource: settings.translationSource,
          preferAiOverOnDevice: settings.preferAiOverOnDevice,
          aiProvider: settings.aiProvider,
          aiModel: settings.aiModel,
          aiEffort: settings.aiEffort,
          aiManualBaseUrl: settings.aiManualBaseUrl,
        }
      : null;
  const lookupFn = useCallback(
    (text: string) =>
      lookupSettings !== null
        ? createMobileLookup({
            storage,
            settings: lookupSettings,
            sessionId: lookupSessionId,
          })(text)
        : Promise.reject(new Error('settings not loaded')),
    [lookupSessionId, lookupSettings, storage],
  );
  const quickBtw = useQuickBtwChat({
    storage,
    settings,
    open: btwSheetOpen,
  });
  const btwHome = quickBtw.chat;
  const btwVoice = quickBtw.voice;
  const btwProviderLabel = quickBtw.providerLabel;
  const btwAvailable = quickBtw.available;
  const btwLockedHint = quickBtw.lockedHint;

  // What the last tap on **Thêm vào hàng chờ** did.
  const [queueSaid, setQueueSaid] = useState('');
  const input = classifyHomeInput(draft);
  const isLink =
    input.kind !== 'empty' &&
    input.kind !== 'btw' &&
    input.kind !== 'search';
  const inert = pending !== null;
  const view = browse.view;
  const viewOpen = view !== null;
  const showResults = browse.query !== '' || viewOpen;
  const searching =
    view === null &&
    browse.filter !== 'video' &&
    browse.lists[browse.filter]?.status === 'loading';
  const browseAnnouncement =
    view?.status === 'loading'
      ? view.kind === 'channel'
        ? 'Đang tải video của kênh…'
        : 'Đang tải playlist…'
      : view?.more === 'loading'
        ? 'Đang tải thêm…'
        : searching
          ? browse.filter === 'channel'
            ? 'Đang tìm kênh…'
            : 'Đang tìm playlist…'
          : '';
  const announcement =
    pending?.kind === 'search'
      ? 'Đang tìm video…'
      : pending?.kind === 'link'
        ? 'Đang tải…'
        : pending?.kind === 'result' ||
            pending?.kind === 'playlist' ||
            pending?.kind === 'queued'
          ? 'Đang mở…'
          : btwHintOpen && settings !== null
            ? btwLockedHint
            : browseAnnouncement || queueSaid;

  useEffect(() => {
    if (showResults || !focusRecentsRef.current) return;
    focusRecentsRef.current = false;
    recentsHeadingRef.current?.focus();
  }, [showResults]);

  // Back from the Player: the results or list where they were.
  useLayoutEffect(() => {
    if (showResults && mainRef.current !== null) {
      mainRef.current.scrollTop = kept.scrollTop;
    }
    // Once, on arrival.
  }, []);

  // A list opens at its top; closing it returns to the place left.
  const shownId = view === null ? null : viewId(view);
  const shownViewRef = useRef(shownId);
  useLayoutEffect(() => {
    const main = mainRef.current;
    if (shownViewRef.current === shownId || main === null) return;
    shownViewRef.current = shownId;
    main.scrollTop = shownId !== null ? 0 : kept.resultsScrollTop;
    const row = returnRowRef.current;
    if (shownId !== null || row === null) return;
    returnRowRef.current = null;
    const found = main.querySelector<HTMLElement>(`[data-list-row="${row}"]`);
    // With its row there, the heading of the recents takes no focus.
    if (found !== null) focusRecentsRef.current = false;
    (
      found ?? main.querySelector<HTMLElement>('[data-results-heading]')
    )?.focus({ preventScroll: true });
  }, [kept, shownId]);

  const showList = (target: ViewTarget) => {
    // From another view, the place to return to is already saved.
    if (kept.browse.view === null) {
      kept.resultsScrollTop = mainRef.current?.scrollTop ?? 0;
    }
    setOpenError(null);
    setResumeError(null);
    setQueueSaid('');
    openView(target);
  };
  const showChannel = (channel: YoutubeChannel) =>
    showList({ kind: 'channel', channel });
  const showPlaylist = (playlist: YoutubePlaylist) =>
    showList({ kind: 'playlist', playlist });

  const leaveList = () => {
    // A video still opening keeps its card on screen.
    if (pendingRef.current?.kind === 'result') return;
    if (resumeRef.current !== null) {
      resumeRef.current.abort();
      resumeRef.current = null;
      setPending(null);
    }
    returnRowRef.current = shownId;
    focusRecentsRef.current = browse.query === '';
    setOpenError(null);
    closeView();
  };
  useBackDismiss(viewOpen, leaveList);

  const openChannelLink = async (link: ChannelLink) => {
    if ('channelId' in link) {
      setDraft('');
      showChannel(linkedChannel(link.channelId, ''));
      return;
    }
    const abort = new AbortController();
    linkAbortRef.current = abort;
    setPending({ kind: 'link' });
    try {
      const channelId = await resolveChannelHandle(link.handle, {
        signal: abort.signal,
      });
      if (abort.signal.aborted) return;
      setDraft('');
      showChannel(linkedChannel(channelId, link.handle));
    } catch (failure) {
      if (abort.signal.aborted) return;
      setError(
        failure instanceof ChannelNotFoundError
          ? 'Không tìm thấy kênh này. Kiểm tra lại link rồi thử lại.'
          : 'Không mở được kênh. Kiểm tra mạng rồi thử lại.',
      );
    }
    setPending(null);
  };

  const openLink = async (url: string, source?: VideoSource) => {
    setPending({ kind: 'link' });
    const leave = leaveRef.current.signal;
    try {
      const result = await prepareUrlOpen(
        storage,
        url,
        leave,
        undefined,
        playlistOpen(source),
      );
      if (leave.aborted) return;
      if (!result.ok) {
        setError(failureCopy(result.reason), isRetryable(result.reason));
        return;
      }
      onOpenPlayer(result.videoId, result.mode, source);
    } catch {
      setError(failureCopy('fetch-failed'), true);
    } finally {
      setPending(null);
    }
  };

  /** Drop the search in flight, if any: its reply no longer counts. */
  const cancelSearch = () => {
    searchAbortRef.current?.abort();
    if (pendingRef.current?.kind === 'search') setPending(null);
  };

  const clearResults = () => {
    cancelSearch();
    clear();
    kept.resultsScrollTop = 0;
    setOpenError(null);
  };

  const submitSearch = async (query: string) => {
    const abort = new AbortController();
    searchAbortRef.current = abort;
    setPending({ kind: 'search' });
    setOpenError(null);
    setConfirmDeleteId(null);
    try {
      const results = await searchYouTube(query, { signal: abort.signal });
      // Aborted: replaced by a newer action, or Home was left.
      if (abort.signal.aborted) return;
      // New results start at their top, not where an old channel was left.
      kept.resultsScrollTop = 0;
      showSearchResults(query, results);
      setPending(null);
    } catch {
      if (abort.signal.aborted) return;
      // What is on screen stays; only the error is added.
      setPending(null);
      setError('Không tìm được video. Kiểm tra mạng rồi thử lại.');
    }
  };

  const openQuickChat = (question: string) => {
    setBtwHintOpen(false);
    btwHome.openWith(question);
    setBtwSheetOpen(true);
  };

  const submit = () => {
    if (pendingRef.current !== null || input.kind === 'empty') return;
    setError(null);
    setQueueSaid('');
    // The keyboard would cover what comes next; a bad link stays to be fixed.
    if (input.kind !== 'invalid-link') {
      (document.activeElement as HTMLElement | null)?.blur();
    }
    if (input.kind === 'btw') {
      if (settings === null) {
        setError('Chưa đọc được cài đặt. Thử lại sau ít phút.');
        return;
      }
      if (!btwAvailable) {
        setBtwHintOpen(true);
        return;
      }
      // Closing the chat returns to the header button, not the keyboard.
      btwTriggerRef.current =
        headerActionsRef.current?.querySelector<HTMLButtonElement>(
          '[data-home-btw]',
        ) ?? null;
      setDraft('');
      openQuickChat(input.question);
    } else if (input.kind === 'video') {
      void openLink(
        input.url,
        input.playlist && {
          kind: 'playlist',
          playlistId: input.playlist.playlistId,
          title: null,
          row: null,
          linkIndex: input.playlist.position,
        },
      );
    } else if (input.kind === 'channel') void openChannelLink(input.link);
    else if (input.kind === 'playlist') {
      setDraft('');
      showPlaylist(linkedPlaylist(input.playlistId));
    } else if (input.kind === 'closed-playlist') {
      setError(CLOSED_PLAYLIST_COPY[input.reason]);
    } else if (input.kind === 'search') void submitSearch(input.query);
    else setError(failureCopy('invalid-url'));
  };

  const openSearchResult = async (item: YoutubeSearchItem) => {
    if (pendingRef.current !== null) return;
    setPending({ kind: 'result', videoId: item.videoId });
    setOpenError(null);
    setQueueSaid('');
    rememberChannel(item.videoId, item.channelId);
    const leave = leaveRef.current.signal;
    // Read at the tap: the row is what the learner picked from.
    const list = kept.browse.view;
    const source = list === null ? undefined : sourceFrom(list, item.videoId);
    try {
      const result = await prepareUrlOpen(
        storage,
        `https://www.youtube.com/watch?v=${item.videoId}`,
        leave,
        {
          videoId: item.videoId,
          title: item.title,
          // A list view's rows do not repeat the channel its header names.
          channel: item.channel || viewChannel(list),
          durationMs: clockMs(item.durationText),
          thumbnailUrl: item.thumbnailUrl,
        },
        playlistOpen(source, list),
      );
      if (leave.aborted) return;
      if (!result.ok) {
        setOpenError({
          videoId: item.videoId,
          message: failureCopy(result.reason),
        });
        return;
      }
      onOpenPlayer(result.videoId, result.mode, source);
    } catch {
      setOpenError({
        videoId: item.videoId,
        message: failureCopy('fetch-failed'),
      });
    } finally {
      setPending(null);
    }
  };

  const openRecent = async (item: RecentItem) => {
    // A tapped video wins over a search still loading; nothing else does.
    if (pendingRef.current?.kind === 'search') cancelSearch();
    if (pendingRef.current !== null) return;
    // Its list, to choose from; **Học tiếp** there goes back to the video.
    if (item.playlist !== undefined) {
      showPlaylist(savedPlaylist(item.playlist));
      return;
    }
    setPending({ kind: 'recent' });
    const leave = leaveRef.current.signal;
    const mode = await prepareRecentOpen(storage, item.videoId).catch(
      () => 'watch' as PracticeMode,
    );
    if (leave.aborted) return;
    setPending(null);
    onOpenPlayer(item.videoId, mode);
  };

  const resumeSaved = async (playlist: PlaylistEntry) => {
    if (pendingRef.current !== null) return;
    setOpenError(null);
    setResumeError(null);
    setQueueSaid('');
    setPending({ kind: 'playlist', playlistId: playlist.playlistId });
    const leave = leaveRef.current.signal;
    const abort = new AbortController();
    const left = () => abort.abort();
    leave.addEventListener('abort', left);
    resumeRef.current = abort;
    const list = kept.browse.view;
    const shown =
      list?.kind === 'playlist' && list.status === 'ready'
        ? {
            playlist: list.playlist,
            videos: list.videos,
            continuation: list.continuation,
          }
        : undefined;
    try {
      const result = await resumePlaylist(
        storage,
        playlist,
        abort.signal,
        shown,
      );
      if (abort.signal.aborted) return;
      if (!result.ok) {
        setResumeError(failureCopy(result.reason));
      } else if (result.notice === null) {
        onOpenPlayer(result.videoId, result.mode, result.source);
      } else {
        onOpenPlayer(
          result.videoId,
          result.mode,
          result.source,
          result.notice,
        );
      }
    } catch {
      if (!abort.signal.aborted) setResumeError(failureCopy('fetch-failed'));
    } finally {
      leave.removeEventListener('abort', left);
      // Given up by going back: another open may be running by now.
      if (resumeRef.current === abort) {
        resumeRef.current = null;
        setPending(null);
      }
    }
  };

  const deleteRow = async (item: RecentItem) => {
    try {
      await (item.playlist
        ? removeRecentPlaylist(item.playlist.playlistId)
        : removeVideo(storage, item.videoId));
    } catch {
      setError(
        item.playlist
          ? 'Không xoá được playlist này. Thử lại sau ít phút.'
          : 'Không xoá được video này. Thử lại sau ít phút.',
      );
      setConfirmDeleteId(null);
      return;
    }
    setConfirmDeleteId(null);
    await reload();
  };

  const togglePin = async (item: RecentItem) => {
    try {
      await toggleRecentPin(
        item.playlist ? 'playlist' : 'video',
        rowId(item),
      );
    } catch {
      setError('Không ghim được mục này. Thử lại sau ít phút.');
      return;
    }
    await reload();
  };

  const [first, ...rest] = recents;
  const recentPageCount = Math.max(
    1,
    Math.ceil(rest.length / RECENTS_PAGE_SIZE),
  );
  const shownRecentPage = Math.min(recentPage, recentPageCount - 1);
  const pageRest = rest.slice(
    shownRecentPage * RECENTS_PAGE_SIZE,
    (shownRecentPage + 1) * RECENTS_PAGE_SIZE,
  );
  const changeRecentPage = (next: number) => {
    setRecentPage(next);
    recentListHeadingRef.current?.scrollIntoView?.({ block: 'start' });
  };
  useEffect(() => {
    if (recentPage > recentPageCount - 1) {
      setRecentPage(recentPageCount - 1);
    }
  }, [recentPage, recentPageCount]);
  const recentsInert = pending !== null && pending.kind !== 'search';
  const rowProps = (item: RecentItem) => ({
    confirmDelete: confirmDeleteId === rowId(item),
    inert: recentsInert,
    item,
    onConfirmDelete: () => void deleteRow(item),
    onDeleteAsk: () => setConfirmDeleteId(rowId(item)),
    onDeleteCancel: () => setConfirmDeleteId(null),
    onOpen: () => void openRecent(item),
    onTogglePin: () => void togglePin(item),
  });
  // The queue (§6.3): lining up only changes memory; nothing is sent.
  const [ownQueue] = useState(createPlayQueue);
  const queue = keptQueue ?? ownQueue;
  const queued = useQueued(queue);
  /** The row whose video did not fit. */
  const [fullFor, setFullFor] = useState<string | null>(null);
  const toggleQueued = (item: YoutubeSearchItem) => {
    setBtwHintOpen(false);
    const done = queue.toggle({
      ...item,
      // A list view's rows do not repeat the channel its header names.
      channel: item.channel || viewChannel(kept.browse.view),
    });
    setFullFor(done === 'full' ? item.videoId : null);
    setQueueSaid(
      done === 'full'
        ? `Hàng chờ đã đủ ${MAX_QUEUE} video.`
        : done === 'removed'
          ? `Đã bỏ “${item.title}” khỏi hàng chờ.`
          : `Đã thêm “${item.title}” vào hàng chờ.`,
    );
  };
  const videoOpening: VideoOpening = {
    queueing: {
      queued: (videoId) => queued.some((video) => video.videoId === videoId),
      toggle: toggleQueued,
      note: (videoId) =>
        fullFor === videoId ? (
          <p aria-hidden="true" className="text-xs font-bold">
            Hàng chờ đã đủ {MAX_QUEUE} video.
          </p>
        ) : null,
    },
    inert,
    openingId: pending?.kind === 'result' ? pending.videoId : null,
    openError,
    onOpen: (item) => void openSearchResult(item),
  };

  // The bar over the tabs: the queue, and **Phát** for its head.
  const [queueSheetOpen, setQueueSheetOpen] = useState(false);
  // The keyboard takes the room the bar sits in.
  const [typing, setTyping] = useState(false);
  /** Why a queued video did not open, said while it is still queued. */
  const [queueError, setQueueError] = useState<{
    videoId: string;
    message: string;
  } | null>(null);
  const queueBarShown = queued.length > 0 && !typing;
  /** Open a queued video in Xem; it leaves the queue once it can play. */
  const playQueued = async (item: YoutubeSearchItem) => {
    if (pendingRef.current?.kind === 'search') cancelSearch();
    if (pendingRef.current !== null) return;
    setPending({ kind: 'queued', videoId: item.videoId });
    setQueueError(null);
    setQueueSaid('');
    const leave = leaveRef.current.signal;
    try {
      const result = await prepareUrlOpen(
        storage,
        `https://www.youtube.com/watch?v=${item.videoId}`,
        leave,
        {
          videoId: item.videoId,
          title: item.title,
          channel: item.channel,
          durationMs: clockMs(item.durationText),
          thumbnailUrl: item.thumbnailUrl,
        },
      );
      if (leave.aborted) return;
      if (!result.ok) {
        setQueueError({
          videoId: item.videoId,
          message: failureCopy(result.reason),
        });
        return;
      }
      queue.remove(item.videoId);
      onOpenPlayer(result.videoId, 'watch', { kind: 'queue' });
    } catch {
      setQueueError({
        videoId: item.videoId,
        message: failureCopy('fetch-failed'),
      });
    } finally {
      setPending(null);
    }
  };

  // **Học tiếp** over the list of a studied playlist, from what is stored.
  const studied =
    view?.kind === 'playlist'
      ? recents.find(
          (item) => item.playlist?.playlistId === view.playlist.playlistId,
        )
      : undefined;
  const entry = studied?.playlist;
  // The list, once read, knows better where the video is now.
  const listedAt =
    view?.videos.findIndex((video) => video.videoId === entry?.videoId) ?? -1;
  const studiedMode =
    studied === undefined || studied.unsaved || !settings
      ? ''
      : modeLabel(
          studied.segmentCount === 0
            ? captionlessMode(settings.practiceMode)
            : settings.practiceMode,
        );

  return (
    <>
    <main
      className={`flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-4 ${
        // Room under the last row for the queue bar.
        queueBarShown
          ? 'pb-[calc(1rem+var(--tab-bar-clearance)+4rem)]'
          : 'pb-[calc(1rem+var(--tab-bar-clearance))]'
      }`}
      onScroll={(event) => {
        kept.scrollTop = event.currentTarget.scrollTop;
      }}
      ref={mainRef}
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="comic-title text-2xl leading-none">RIFF ECHO!</h1>
          <p className="text-sm text-muted-foreground">
            Học tiếng Anh bằng video YouTube có phụ đề.
          </p>
        </div>
        {settings !== null ? (
          <div className="flex shrink-0 gap-2" ref={headerActionsRef}>
            {settings.lookupEnabled ? (
              <Button
                aria-label="Tra từ/câu"
                className="size-11 rounded-xl"
                onClick={(event) => {
                  // The shared Button drops `ref` on React 18.
                  lookupTriggerRef.current = event.currentTarget;
                  setBtwHintOpen(false);
                  setLookupOpen(true);
                }}
                size="icon"
                type="button"
                variant="outline"
              >
                <Search aria-hidden="true" className="size-5" />
              </Button>
            ) : null}
            {/* The quick-chat entry only exists while `/btw` is enabled
                (owner 2026-12-13). Enabled-but-unconfigured still shows the
                button and its locked hint. */}
            {settings.aiBtwEnabled ? (
              <Button
                aria-label={
                  btwAvailable
                    ? 'Hỏi AI nhanh (/btw)'
                    : 'Hỏi AI nhanh (/btw) chưa sẵn sàng'
                }
                aria-disabled={!btwAvailable}
                className="size-11 rounded-xl"
                data-home-btw
                onClick={(event) => {
                  if (!btwAvailable) {
                    setBtwHintOpen(true);
                    return;
                  }
                  btwTriggerRef.current = event.currentTarget;
                  openQuickChat('');
                }}
                size="icon"
                type="button"
                variant="outline"
              >
                <Sparkles aria-hidden="true" className="size-5" />
              </Button>
            ) : null}
          </div>
        ) : null}
      </header>

      {/* Always mounted: screen readers announce changes, not mounts. The
          visible copies below are hidden from them. */}
      <p className="sr-only" role="status">
        {announcement}
      </p>

      {btwHintOpen && settings !== null ? (
        <p
          aria-hidden="true"
          className="-mt-2 text-xs leading-snug font-bold text-muted-foreground"
        >
          {btwLockedHint}
        </p>
      ) : null}

      <div className="flex flex-col gap-1">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <Input
            aria-label="Link YouTube hoặc từ khoá tìm kiếm"
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-foreground bg-card px-3 text-base text-ellipsis text-card-foreground placeholder:text-sm"
            enterKeyHint={isLink ? 'go' : 'search'}
            onBlur={() => setTyping(false)}
            onFocus={() => setTyping(true)}
            onChange={(event) => {
              setDraft(event.target.value);
              setError(null);
              setBtwHintOpen(false);
            }}
            placeholder="Dán link hoặc tìm video YouTube…"
            spellCheck={false}
            value={draft}
          />
          <Button
            className="min-h-11 min-w-24 shrink-0 rounded-xl px-3"
            disabled={inert || input.kind === 'empty'}
            type="submit"
          >
            {pending?.kind === 'link'
              ? 'Đang tải…'
              : pending?.kind === 'search'
                ? 'Đang tìm…'
                : isLink
                  ? 'Mở'
                  : 'Tìm'}
          </Button>
        </form>
        {error ? (
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-destructive" role="alert">
              {error.message}
            </p>
            {error.retry ? (
              <Button
                className="min-h-11 shrink-0 rounded-xl"
                onClick={submit}
                type="button"
                variant="outline"
              >
                Thử lại
              </Button>
            ) : null}
          </div>
        ) : null}
        {pending?.kind === 'search' ? (
          <p aria-hidden="true" className="text-sm text-muted-foreground">
            Đang tìm video…
          </p>
        ) : null}
        <p className="text-xs leading-snug text-muted-foreground">
          Từ khoá, kênh và playlist bạn mở được gửi tới YouTube.
        </p>
      </div>

      {/* YouTube search (#209): results and the list views live in session
          memory only and replace the recents; a tapped video goes through
          the same caption-validating flow as a pasted link. */}
      {view !== null ? (
        <ListPanel
          backLabel={browse.query !== '' ? 'Quay lại kết quả' : 'Quay lại'}
          current={
            entry && { videoId: entry.videoId, label: 'Đang học' }
          }
          onBack={leaveList}
          onMore={loadMore}
          onRetry={() => openView(view)}
          pinned={
            studied && entry ? (
              <PlaylistResumeBar
                error={resumeError}
                inert={inert}
                onResume={() => void resumeSaved(entry)}
                opening={pending?.kind === 'playlist'}
                place={[savedPlace(studied), studiedMode]
                  .filter(Boolean)
                  .join(' · ')}
                position={listedAt >= 0 ? listedAt + 1 : entry.position}
              />
            ) : null
          }
          videoOpening={videoOpening}
          view={view}
        />
      ) : browse.query !== '' ? (
        <SearchResults
          browse={browse}
          onClose={() => {
            focusRecentsRef.current = true;
            clearResults();
          }}
          onFilter={setFilter}
          onOpenChannel={showChannel}
          onOpenPlaylist={showPlaylist}
          onRetryList={retryList}
          videoOpening={videoOpening}
        />
      ) : first === undefined ? (
        <section className="rounded-2xl border-2 border-dashed border-border bg-card/60 px-4 py-6 text-center">
          <h2
            className="font-bold outline-none"
            ref={recentsHeadingRef}
            tabIndex={-1}
          >
            Chưa có video nào
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Dán link hoặc tìm một video YouTube có phụ đề tiếng Anh để bắt đầu.
          </p>
        </section>
      ) : (
        <>
          <section>
            <h2
              className={`mb-2 outline-none ${SECTION_TITLE}`}
              ref={recentsHeadingRef}
              tabIndex={-1}
            >
              Tiếp tục học
            </h2>
            <RecentCard
              {...rowProps(first)}
              continueCard
              mode={first.unsaved ? undefined : (resumeMode ?? undefined)}
            />
          </section>

          {rest.length > 0 ? (
            <section>
              <h2
                className={`mb-2 outline-none ${SECTION_TITLE}`}
                ref={recentListHeadingRef}
                tabIndex={-1}
              >
                Gần đây
              </h2>
              <ul className="flex flex-col gap-2">
                {pageRest.map((item) => (
                  <li key={rowId(item)}>
                    <RecentCard {...rowProps(item)} />
                  </li>
                ))}
              </ul>
              {recentPageCount > 1 ? (
                <nav
                  aria-label="Phân trang Gần đây"
                  className="mt-2 flex items-center gap-2"
                >
                  <Button
                    className="min-h-11 flex-1 px-2 text-sm"
                    disabled={shownRecentPage === 0}
                    onClick={() => changeRecentPage(shownRecentPage - 1)}
                    type="button"
                    variant="outline"
                  >
                    Trang trước
                  </Button>
                  <span
                    aria-live="polite"
                    className="shrink-0 text-xs font-bold text-muted-foreground tabular-nums"
                    data-recents-page=""
                  >
                    Trang {shownRecentPage + 1}/{recentPageCount}
                  </span>
                  <Button
                    className="min-h-11 flex-1 px-2 text-sm"
                    disabled={shownRecentPage >= recentPageCount - 1}
                    onClick={() => changeRecentPage(shownRecentPage + 1)}
                    type="button"
                    variant="outline"
                  >
                    Trang sau
                  </Button>
                </nav>
              ) : null}
            </section>
          ) : null}
        </>
      )}

      {lookupOpen && settings !== null ? (
        <LookupSheet
          initialText=""
          lookup={lookupFn}
          onBtwCommand={
            btwAvailable
              ? (question) => {
                  setLookupOpen(false);
                  btwTriggerRef.current = lookupTriggerRef.current;
                  btwHome.openWith(question);
                  setBtwSheetOpen(true);
                }
              : null
          }
          onClose={() => setLookupOpen(false)}
          storage={storage}
          triggerRef={lookupTriggerRef}
          ttsSettings={{
            aiTtsEnabled: settings.aiTtsEnabled,
            aiTtsVoice: settings.aiTtsVoice,
            aiTtsModel: settings.aiTtsModel,
            kittenTtsVoice: settings.kittenTtsVoice,
          }}
        />
      ) : null}

      {btwSheetOpen && settings !== null ? (
        <BtwSheet
          canRiff={false}
          canVideo={false}
          conversation={btwHome.conversation}
          description="Hỏi nhanh, không kèm video. Chat chỉ nằm trong phiên app."
          emptyHint="Hỏi bất cứ điều gì về tiếng Anh hoặc câu hỏi nhanh. Chat chỉ nằm trong phiên app."
          onClose={() => setBtwSheetOpen(false)}
          onContextChange={() => {
            // Quick Home chat never attaches video context.
          }}
          onDraftChange={btwHome.setDraft}
          onNewChat={btwHome.newChat}
          onSend={btwHome.send}
          onStop={btwHome.stop}
          placeholder="Hỏi nhanh…"
          providerLabel={btwProviderLabel}
          showContext={false}
          triggerRef={btwTriggerRef}
          voice={btwVoice}
        />
      ) : null}
    </main>

    {queueBarShown ? (
      <div
        className="absolute inset-x-0 bottom-[calc(var(--tab-bar-clearance)+0.25rem)] z-10 px-3"
        data-home-queue=""
      >
        <div className="mx-auto flex max-w-md flex-col gap-1 rounded-2xl border-2 border-foreground bg-card p-1.5 text-card-foreground">
          {queued.some((video) => video.videoId === queueError?.videoId) ? (
            <p
              className="px-2 text-xs font-bold text-destructive"
              role="alert"
            >
              {queueError?.message}
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button
              aria-haspopup="dialog"
              className="min-h-11 min-w-0 flex-1 justify-start gap-2 rounded-xl px-2 text-sm font-bold min-[360px]:px-3"
              data-home-queue-list=""
              onClick={() => setQueueSheetOpen(true)}
              type="button"
              variant="ghost"
            >
              {/* The words come first on a narrow phone. */}
              <ListVideo
                aria-hidden="true"
                className="hidden size-5 shrink-0 min-[360px]:block"
              />
              <span className="truncate">Hàng chờ · {queued.length}</span>
              <ChevronUp
                aria-hidden="true"
                className="hidden size-4 shrink-0 text-muted-foreground min-[360px]:block"
              />
            </Button>
            <Button
              aria-busy={pending?.kind === 'queued' || undefined}
              aria-disabled={inert || undefined}
              aria-label="Phát video đầu hàng chờ"
              className="min-h-11 shrink-0 gap-2 rounded-xl px-3 min-[360px]:px-4"
              onClick={() => {
                const [head] = queue.items();
                if (head) void playQueued(head);
              }}
              type="button"
            >
              {pending?.kind === 'queued' ? (
                <Loader2
                  aria-hidden="true"
                  className="size-5 animate-spin motion-reduce:animate-none"
                />
              ) : (
                <Play aria-hidden="true" className="size-5" />
              )}
              Phát
            </Button>
          </div>
        </div>
      </div>
    ) : null}

    {queueSheetOpen ? (
      <QueueSheet
        onClose={() => setQueueSheetOpen(false)}
        onPlay={(video) => void playQueued(video)}
        queue={queue}
        returnFocus={() =>
          document.querySelector<HTMLElement>('[data-home-queue-list]') ??
          recentsHeadingRef.current ??
          mainRef.current?.querySelector<HTMLElement>('[data-results-heading]')
        }
      />
    ) : null}
    </>
  );
}

/** `Video 5/33`, or what of it is known; '' for neither. */
function playlistPlace(playlist: PlaylistEntry): string {
  const { position, videoCount: count } = playlist;
  if (position === null) return count === null ? '' : `${count} video`;
  return listPlace(position, count);
}

/** The kind in words, on the picture: never told by colour or icon alone. */
function RowPicture({ item }: { item: RecentItem }) {
  const playlist = item.playlist !== undefined;
  return (
    <span className="relative block shrink-0">
      {item.thumbnailUrl !== '' ? (
        <img
          alt=""
          className={`block ${ROW_THUMB_BESIDE}`}
          src={item.thumbnailUrl}
        />
      ) : (
        <span className={`block ${ROW_THUMB_BESIDE}`} />
      )}
      <span
        className={`absolute bottom-0.5 left-0.5 rounded px-1 text-[0.6875rem] leading-4 font-bold ${
          playlist
            ? 'bg-primary text-primary-foreground'
            : 'bg-card text-card-foreground'
        }`}
        data-row-kind=""
      >
        {playlist ? 'Playlist' : 'Video'}
      </span>
    </span>
  );
}

function RecentCard({
  item,
  mode,
  continueCard = false,
  confirmDelete,
  inert,
  onOpen,
  onDeleteAsk,
  onDeleteCancel,
  onConfirmDelete,
  onTogglePin,
}: {
  item: RecentItem;
  mode?: PracticeMode;
  /** Tiếp tục học: progress bar and saved mode; rows stay compact. */
  continueCard?: boolean;
  confirmDelete: boolean;
  inert: boolean;
  onOpen: () => void;
  onDeleteAsk: () => void;
  onDeleteCancel: () => void;
  onConfirmDelete: () => void;
  onTogglePin: () => void;
}) {
  const { playlist } = item;
  // Without sentences the place is a time, not a sentence number.
  const timed = item.segmentCount === 0;
  const position = savedPlace(item);
  const resumeMode = continueCard && mode ? modeLabel(mode) : '';
  const meta = playlist
    ? [playlistPlace(playlist), position, resumeMode]
    : continueCard
      ? [position, resumeMode]
      : [position, item.channel];
  const parts = meta.filter(Boolean);
  const done = timed
    ? item.positionMs / item.durationMs
    : (item.currentSegmentIndex + 1) / item.segmentCount;
  const percent = Number.isFinite(done)
    ? Math.min(100, Math.round(done * 100))
    : 0;
  const listName = playlist?.title || 'Playlist YouTube';
  const place = playlist ? playlistPlace(playlist) : '';
  const openLabel = playlist
    ? `Mở playlist ${playlist.title || 'YouTube'}${place ? `, ${place}` : ''}: ${item.title}`
    : `Mở video ${item.title}`;
  const pinLabel = `${item.pinned ? 'Bỏ ghim' : 'Ghim'} ${
    playlist ? `playlist ${listName}` : `video ${item.title}`
  }`;
  return (
    <div className={ROW_CARD}>
      <div className="flex items-stretch">
        <button
          aria-disabled={inert || undefined}
          aria-label={openLabel}
          // Large text on a small phone: the words move under the picture.
          className={`${ROW_TAP} flex-wrap self-stretch`}
          data-list-row={playlist?.playlistId}
          onClick={onOpen}
          type="button"
        >
          <RowPicture item={item} />
          <span className="min-w-0 grow basis-24">
            {playlist ? (
              <>
                <span className="line-clamp-2 text-sm leading-snug font-bold break-words">
                  {listName}
                </span>
                <span className="block truncate text-xs">{item.title}</span>
                {/* Wraps between its parts: none of them is ever cut. */}
                <span className="block text-xs text-muted-foreground">
                  {parts.map((part, index) => (
                    <Fragment key={part}>
                      {index > 0 ? ' · ' : null}
                      <span className="whitespace-nowrap">{part}</span>
                    </Fragment>
                  ))}
                </span>
              </>
            ) : (
              <>
                <span className="line-clamp-3 text-sm leading-snug font-bold break-words">
                  {item.title}
                </span>
                <span
                  className={`text-xs text-muted-foreground ${timed ? 'block' : 'block truncate'}`}
                >
                  {parts.join(' · ')}
                </span>
              </>
            )}
            {continueCard && !item.unsaved ? (
              <ProgressBar aria-hidden="true" className="mt-1" value={percent} />
            ) : null}
          </span>
        </button>
        {/* Stacked vertically so the bilingual titles keep the width. */}
        <div className="mr-1 flex shrink-0 flex-col">
          <Button
            aria-label={pinLabel}
            aria-pressed={item.pinned === true}
            className={ROW_ACTION}
            disabled={inert}
            onClick={onTogglePin}
            size="icon"
            type="button"
            variant="ghost"
          >
            <Pin
              aria-hidden="true"
              className={`size-5 ${item.pinned ? 'fill-current' : ''}`}
            />
          </Button>
          <Button
            aria-label={
              playlist ? `Xoá playlist ${listName}` : `Xoá ${item.title}`
            }
            className={ROW_ACTION}
            onClick={onDeleteAsk}
            size="icon"
            type="button"
            variant="ghost"
          >
            <Trash2 aria-hidden="true" className="size-5" />
          </Button>
        </div>
      </div>
      {confirmDelete ? (
        <div className="mx-2 mb-2 flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 font-bold">
            {playlist
              ? 'Xoá playlist này? Tiến độ video vẫn giữ.'
              : timed
                ? 'Xoá video này cùng chỗ đang xem?'
                : 'Xoá video này cùng phụ đề và tiến độ?'}
          </span>
          <Button
            className="min-h-11 shrink-0 rounded-md px-3 text-sm"
            onClick={onConfirmDelete}
            type="button"
            variant="destructive"
          >
            Xoá
          </Button>
          <Button
            className="min-h-11 shrink-0 rounded-md px-3 text-sm"
            onClick={onDeleteCancel}
            type="button"
            variant="outline"
          >
            Huỷ
          </Button>
        </div>
      ) : null}
    </div>
  );
}
