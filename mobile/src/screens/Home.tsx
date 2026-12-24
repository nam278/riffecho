/**
 * Home (mobile spec §6.2): one smart input (YouTube link or search words),
 * continue learning, recents. No account and no personalized feed.
 * Owner-directed additions: in-app YouTube search (#209 — results in session
 * memory only, tapping one reuses the paste-link flow), plus the no-video
 * lookup + quick `/btw` header buttons (#184 follow-up) — lookup sheet and
 * popup-style chat, nothing persisted.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Loader2, Search, Sparkles, Trash2 } from 'lucide-react';

import { Button } from '@riff/components/ui/button';
import { Input } from '@riff/components/ui/input';
import { createAiSessionId } from '@riff/lib/ai';
import type { PracticeMode } from '@riff/lib/modes';
import type { TranscriptFailureReason } from '@riff/lib/messages';
import type { RiffStorage, Settings } from '@riff/lib/storage';

import {
  listRecents,
  prepareRecentOpen,
  prepareUrlOpen,
  removeVideo,
  resolveResume,
  type RecentItem,
} from '@/state/library';
import { classifyHomeInput } from '@/state/home-input';
import { BtwSheet } from '@/screens/BtwSheet';
import { ROW_CARD, ROW_DELETE, ROW_TAP } from '@/screens/card-row';
import { LookupSheet } from '@/screens/LookupSheet';
import { ProgressBar } from '@/screens/ProgressBar';
import {
  probeAiConfigured,
  type AiProbeResolution,
} from '@/state/ai-config';
import { POPUP_BTW_SYSTEM_PROMPT } from '@/state/btw';
import {
  createMobileLookup,
  type LookupSettingsSnapshot,
} from '@/state/lookup';
import { modeLabel } from '@/state/routes';
import { useBtwChat } from '@/state/use-btw-chat';
import {
  searchYouTubeVideos,
  type YoutubeSearchItem,
} from '@/state/youtube-search';

const FAILURE_COPY: Partial<
  Record<TranscriptFailureReason | 'invalid-url', string>
> = {
  'invalid-url':
    'Link chưa đúng. Dán link YouTube (watch, shorts hoặc youtu.be) rồi thử lại.',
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

const SECTION_TITLE =
  'text-sm font-black tracking-wide text-muted-foreground uppercase';

const ROW_THUMB = 'aspect-video w-24 shrink-0 rounded-md bg-muted object-cover';

/** The one open or search in flight; nothing else starts until it settles. */
type Pending =
  | { kind: 'link' }
  | { kind: 'search' }
  | { kind: 'recent' }
  | { kind: 'result'; videoId: string };

type HomeProps = {
  storage: RiffStorage;
  onOpenPlayer: (videoId: string, mode: PracticeMode) => void;
};

export function HomeScreen({ storage, onOpenPlayer }: HomeProps) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  // YouTube search (#209): session-memory only, never persisted.
  const [searchItems, setSearchItems] = useState<YoutubeSearchItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const searchGenerationRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => searchAbortRef.current?.abort(), []);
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
  const focusRecentsRef = useRef(false);
  const headerActionsRef = useRef<HTMLDivElement | null>(null);
  const [recents, setRecents] = useState<RecentItem[]>([]);
  const [resumeMode, setResumeMode] = useState<PracticeMode | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  // Settings snapshot for the Home lookup/quick-chat entry (#184
  // follow-up): loaded with the recents; the buttons hide until known.
  const [settings, setSettings] = useState<Settings | null>(null);
  const [lookupOpen, setLookupOpen] = useState(false);
  const lookupTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [btwSheetOpen, setBtwSheetOpen] = useState(false);
  const [btwHintOpen, setBtwHintOpen] = useState(false);
  const btwTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [btwProbe, setBtwProbe] = useState<AiProbeResolution | null>(null);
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

  // Key-presence probe for the quick-chat entry (no catalog fetch),
  // mirroring the Player gate in #184.
  useEffect(() => {
    if (settings === null) {
      setBtwProbe(null);
      return;
    }
    let cancelled = false;
    void probeAiConfigured({
      storage,
      settings: {
        aiProvider: settings.aiProvider,
        aiModel: settings.aiModel,
        aiEffort: settings.aiEffort,
        aiManualBaseUrl: settings.aiManualBaseUrl,
      },
    }).then((resolution) => {
      if (!cancelled) setBtwProbe(resolution);
    });
    return () => {
      cancelled = true;
    };
  }, [settings, storage]);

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
  const btwConfigured = btwProbe?.configured ?? false;
  const btwProviderLabel = btwProbe?.providerLabel ?? 'AI';
  const btwAvailable =
    settings !== null && settings.aiBtwEnabled && btwConfigured;
  const btwHome = useBtwChat({
    videoId: '',
    storage,
    aiSettings: {
      aiProvider: settings?.aiProvider ?? 'gemini',
      aiModel: settings?.aiModel ?? '',
      aiEffort: settings?.aiEffort ?? '',
      aiManualBaseUrl: settings?.aiManualBaseUrl ?? '',
    },
    title: null,
    channel: null,
    activeSegment: null,
    segments: null,
    systemPrompt: POPUP_BTW_SYSTEM_PROMPT,
  });
  const btwLockedHint =
    settings !== null && !settings.aiBtwEnabled
      ? 'Chưa bật /btw. Vào Cài đặt → AI và bật “Bật /btw hỏi AI”, rồi cấu hình key/model.'
      : `Chưa cấu hình ${btwProviderLabel}. Thêm API key (hoặc Base URL + Model ID) trong Cài đặt → AI.`;

  const input = classifyHomeInput(draft);
  const isLink = input.kind === 'video' || input.kind === 'invalid-link';
  const inert = pending !== null;
  const showResults = searchQuery !== '';
  const announcement =
    pending?.kind === 'search'
      ? 'Đang tìm video…'
      : pending?.kind === 'link'
        ? 'Đang tải…'
        : pending?.kind === 'result'
          ? 'Đang mở…'
          : btwHintOpen && settings !== null
            ? btwLockedHint
            : '';

  useEffect(() => {
    if (showResults || !focusRecentsRef.current) return;
    focusRecentsRef.current = false;
    recentsHeadingRef.current?.focus();
  }, [showResults]);

  const openLink = async (url: string) => {
    setPending({ kind: 'link' });
    try {
      const result = await prepareUrlOpen(storage, url);
      if (!result.ok) {
        setError(failureCopy(result.reason));
        return;
      }
      onOpenPlayer(result.videoId, result.mode);
    } catch {
      setError(failureCopy('fetch-failed'));
    } finally {
      setPending(null);
    }
  };

  /** Drop the search in flight, if any: its reply no longer counts. */
  const cancelSearch = () => {
    searchGenerationRef.current += 1;
    searchAbortRef.current?.abort();
    if (pendingRef.current?.kind === 'search') setPending(null);
  };

  const clearResults = () => {
    cancelSearch();
    setSearchItems([]);
    setSearchQuery('');
    setOpenError(null);
  };

  const submitSearch = async (query: string) => {
    const generation = ++searchGenerationRef.current;
    const abort = new AbortController();
    searchAbortRef.current = abort;
    setPending({ kind: 'search' });
    setOpenError(null);
    setConfirmDeleteId(null);
    try {
      const items = await searchYouTubeVideos(query, { signal: abort.signal });
      if (generation !== searchGenerationRef.current) return;
      setSearchItems(items);
      setSearchQuery(query);
      setPending(null);
    } catch {
      if (generation !== searchGenerationRef.current) return;
      clearResults();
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
    } else if (input.kind === 'video') void openLink(input.url);
    else if (input.kind === 'search') void submitSearch(input.query);
    else setError(failureCopy('invalid-url'));
  };

  const openSearchResult = async (item: YoutubeSearchItem) => {
    if (pendingRef.current !== null) return;
    setPending({ kind: 'result', videoId: item.videoId });
    setOpenError(null);
    try {
      const result = await prepareUrlOpen(
        storage,
        `https://www.youtube.com/watch?v=${item.videoId}`,
      );
      if (!result.ok) {
        setOpenError({
          videoId: item.videoId,
          message: failureCopy(result.reason),
        });
        return;
      }
      onOpenPlayer(result.videoId, result.mode);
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
    setPending({ kind: 'recent' });
    const mode = await prepareRecentOpen(storage, item.videoId).catch(
      () => 'watch' as PracticeMode,
    );
    setPending(null);
    onOpenPlayer(item.videoId, mode);
  };

  const deleteVideo = async (videoId: string) => {
    try {
      await removeVideo(storage, videoId);
    } catch {
      setError('Không xoá được video này. Thử lại sau ít phút.');
      setConfirmDeleteId(null);
      return;
    }
    setConfirmDeleteId(null);
    await reload();
  };

  const [first, ...rest] = recents;
  const recentsInert = pending !== null && pending.kind !== 'search';

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-4 pb-[calc(1rem+var(--tab-bar-clearance))]">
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
          <p className="text-sm font-bold text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        {pending?.kind === 'search' ? (
          <p aria-hidden="true" className="text-sm text-muted-foreground">
            Đang tìm video…
          </p>
        ) : null}
        <p className="text-xs leading-snug text-muted-foreground">
          Từ khoá tìm kiếm được gửi tới YouTube.
        </p>
      </div>

      {/* YouTube search (#209): results live in session memory only and
          replace the recents until closed; a tap goes through the same
          caption-validating flow as a pasted link. */}
      {showResults ? (
        <section aria-label="Kết quả">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className={SECTION_TITLE}>Kết quả</h2>
            <Button
              className="min-h-11 shrink-0 px-3"
              disabled={pending?.kind === 'result'}
              onClick={() => {
                focusRecentsRef.current = true;
                clearResults();
              }}
              type="button"
              variant="ghost"
            >
              Đóng
            </Button>
          </div>
          {searchItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Không thấy video nào cho “{searchQuery}”. Thử từ khoá khác nhé.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {searchItems.map((item) => (
                <li key={item.videoId}>
                  <SearchResultCard
                    error={
                      openError?.videoId === item.videoId
                        ? openError.message
                        : null
                    }
                    inert={inert}
                    item={item}
                    onOpen={() => void openSearchResult(item)}
                    opening={
                      pending?.kind === 'result' &&
                      pending.videoId === item.videoId
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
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
              confirmDelete={confirmDeleteId === first.videoId}
              continueCard
              inert={recentsInert}
              item={first}
              mode={resumeMode ?? undefined}
              onConfirmDelete={() => void deleteVideo(first.videoId)}
              onDeleteAsk={() => setConfirmDeleteId(first.videoId)}
              onDeleteCancel={() => setConfirmDeleteId(null)}
              onOpen={() => void openRecent(first)}
            />
          </section>

          {rest.length > 0 ? (
            <section>
              <h2 className={`mb-2 ${SECTION_TITLE}`}>Gần đây</h2>
              <ul className="flex flex-col gap-2">
                {rest.map((item) => (
                  <li key={item.videoId}>
                    <RecentCard
                      confirmDelete={confirmDeleteId === item.videoId}
                      inert={recentsInert}
                      item={item}
                      onConfirmDelete={() => void deleteVideo(item.videoId)}
                      onDeleteAsk={() => setConfirmDeleteId(item.videoId)}
                      onDeleteCancel={() => setConfirmDeleteId(null)}
                      onOpen={() => void openRecent(item)}
                    />
                  </li>
                ))}
              </ul>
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
          footerNote={`Chỉ gửi câu hỏi + lịch sử tới ${btwProviderLabel}. Chat chỉ trong phiên app, không lưu lịch sử.`}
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
        />
      ) : null}
    </main>
  );
}

function SearchResultCard({
  item,
  inert,
  opening,
  error,
  onOpen,
}: {
  item: YoutubeSearchItem;
  /** Something is loading: taps are ignored, focus stays. */
  inert: boolean;
  opening: boolean;
  error: string | null;
  onOpen: () => void;
}) {
  const meta = [item.channel, item.durationText, item.viewCountText]
    .filter((part) => part !== undefined && part !== '')
    .join(' · ');
  return (
    <div className={ROW_CARD}>
      <button
        aria-busy={opening || undefined}
        aria-disabled={inert || undefined}
        aria-label={`Mở ${item.title}`}
        className={ROW_TAP}
        onClick={onOpen}
        type="button"
      >
        {item.thumbnailUrl !== '' ? (
          <img
            alt=""
            className={ROW_THUMB}
            loading="lazy"
            src={item.thumbnailUrl}
          />
        ) : null}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm leading-snug font-bold">
            {item.title}
          </span>
          {meta !== '' ? (
            <span className="block truncate text-xs text-muted-foreground">
              {meta}
            </span>
          ) : null}
        </span>
      </button>
      {opening ? (
        <p
          aria-hidden="true"
          className="flex items-center gap-2 px-2 pb-2 text-xs font-bold text-muted-foreground"
        >
          <Loader2
            aria-hidden="true"
            className="size-4 animate-spin motion-reduce:animate-none"
          />
          Đang mở…
        </p>
      ) : null}
      {error !== null ? (
        <p className="px-2 pb-2 text-xs font-bold text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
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
}) {
  const position = `Câu ${item.currentSegmentIndex + 1}/${item.segmentCount}`;
  const meta = continueCard
    ? [position, mode ? modeLabel(mode) : null].filter(Boolean).join(' · ')
    : `${position} · ${item.channel}`;
  const percent =
    item.segmentCount > 0
      ? Math.round(
          ((item.currentSegmentIndex + 1) / item.segmentCount) * 100,
        )
      : 0;
  return (
    <div className={ROW_CARD}>
      <div className="flex items-center">
        <button
          aria-disabled={inert || undefined}
          aria-label={`Mở ${item.title}`}
          className={ROW_TAP}
          onClick={onOpen}
          type="button"
        >
          <img alt="" className={ROW_THUMB} src={item.thumbnailUrl} />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-sm leading-snug font-bold">
              {item.title}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {meta}
            </span>
            {continueCard ? (
              <ProgressBar aria-hidden="true" className="mt-1" value={percent} />
            ) : null}
          </span>
        </button>
        <Button
          aria-label={`Xoá ${item.title}`}
          className={ROW_DELETE}
          onClick={onDeleteAsk}
          size="icon"
          type="button"
          variant="ghost"
        >
          <Trash2 aria-hidden="true" className="size-5" />
        </Button>
      </div>
      {confirmDelete ? (
        <div className="mx-2 mb-2 flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 font-bold">
            Xoá video này cùng phụ đề và tiến độ?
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
