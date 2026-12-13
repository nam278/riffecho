/**
 * Home (mobile spec §6.2): paste a YouTube link, continue learning, recents.
 * No account and no personalized feed. Owner-directed additions: an
 * in-app YouTube search (#209 — results in session memory only, tapping one
 * reuses the paste-link flow) with the YouTube home page as an external
 * link, plus the no-video lookup + quick `/btw` entry (#184 follow-up):
 * type a word/sentence (or `/btw …`) without opening a video — lookup
 * sheet and popup-style chat, nothing persisted.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ExternalLink, Search, Sparkles, Trash2 } from 'lucide-react';

import { Button } from '@riff/components/ui/button';
import { Card } from '@riff/components/ui/card';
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
import { BtwSheet } from '@/screens/BtwSheet';
import { LookupSheet } from '@/screens/LookupSheet';
import {
  probeAiConfigured,
  type AiProbeResolution,
} from '@/state/ai-config';
import { POPUP_BTW_SYSTEM_PROMPT, parseBtwCommand } from '@/state/btw';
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

type HomeProps = {
  storage: RiffStorage;
  onOpenPlayer: (videoId: string, mode: PracticeMode) => void;
};

export function HomeScreen({ storage, onOpenPlayer }: HomeProps) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  // YouTube search (#209): session-memory only, never persisted.
  const [searchDraft, setSearchDraft] = useState('');
  const [searchItems, setSearchItems] = useState<YoutubeSearchItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [openingVideoId, setOpeningVideoId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recents, setRecents] = useState<RecentItem[]>([]);
  const [resumeMode, setResumeMode] = useState<PracticeMode | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  // Settings snapshot for the Home lookup/quick-chat entry (#184
  // follow-up): loaded with the recents; the row hides until known.
  const [settings, setSettings] = useState<Settings | null>(null);
  const [lookupDraft, setLookupDraft] = useState('');
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupInitialText, setLookupInitialText] = useState('');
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

  const submit = async () => {
    setBusy(true);
    setError(null);
    const result = await prepareUrlOpen(storage, draft);
    setBusy(false);
    if (!result.ok) {
      setError(
        FAILURE_COPY[result.reason] ??
          'Không tải được phụ đề. Kiểm tra mạng rồi thử lại.',
      );
      return;
    }
    onOpenPlayer(result.videoId, result.mode);
  };

  const submitSearch = async () => {
    const query = searchDraft.trim();
    if (query === '') return;
    setSearchBusy(true);
    setSearchError(null);
    try {
      const items = await searchYouTubeVideos(query);
      setSearchItems(items);
      setSearchQuery(query);
    } catch {
      setSearchItems([]);
      setSearchQuery('');
      setSearchError('Không tìm được video. Kiểm tra mạng rồi thử lại.');
    } finally {
      setSearchBusy(false);
    }
  };

  const openSearchResult = async (item: YoutubeSearchItem) => {
    if (openingVideoId !== null) return;
    setOpeningVideoId(item.videoId);
    setSearchError(null);
    try {
      const result = await prepareUrlOpen(
        storage,
        `https://www.youtube.com/watch?v=${item.videoId}`,
      );
      if (!result.ok) {
        setSearchError(
          FAILURE_COPY[result.reason] ??
            'Không tải được phụ đề. Kiểm tra mạng rồi thử lại.',
        );
        return;
      }
      onOpenPlayer(result.videoId, result.mode);
    } finally {
      setOpeningVideoId(null);
    }
  };

  const openRecent = async (item: RecentItem) => {
    const mode = await prepareRecentOpen(storage, item.videoId).catch(
      () => 'watch' as PracticeMode,
    );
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

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-4 pb-4">
      <header>
        <h1 className="comic-title text-2xl leading-none">RIFF ECHO!</h1>
        <p className="text-sm text-muted-foreground">
          Học tiếng Anh bằng video YouTube có phụ đề.
        </p>
      </header>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Input
          aria-label="Link YouTube"
          className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-foreground bg-card px-3 text-base text-card-foreground"
          inputMode="url"
          onChange={(event) => {
            setDraft(event.target.value);
            setError(null);
          }}
          placeholder="Dán link YouTube…"
          value={draft}
        />
        <Button
          className="min-h-11 shrink-0 rounded-xl px-4"
          disabled={busy || draft.trim().length === 0}
          type="submit"
        >
          {busy ? 'Đang tải…' : 'Mở'}
        </Button>
      </form>
      {error ? (
        <p className="-mt-2 text-sm font-bold text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {/* YouTube search (#209): results live in session memory only; a tap
          goes through the same caption-validating paste flow above. The
          home page opens externally (a personalized feed needs a YouTube
          account, which the app never has). */}
      <section>
        <h2 className="mb-2 text-sm font-black tracking-wide text-muted-foreground uppercase">
          Tìm trên YouTube
        </h2>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submitSearch();
          }}
        >
          <Input
            aria-label="Từ khoá tìm kiếm YouTube"
            className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-foreground bg-card px-3 text-base text-card-foreground"
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder="Tìm video trên YouTube…"
            value={searchDraft}
          />
          <Button
            className="min-h-11 shrink-0 rounded-xl px-4"
            disabled={searchBusy || searchDraft.trim().length === 0}
            type="submit"
          >
            {searchBusy ? 'Đang tìm…' : 'Tìm'}
          </Button>
        </form>
        <div className="mt-2 flex items-center gap-2">
          <a
            className="btn-press inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-foreground bg-card px-4 text-sm font-bold text-card-foreground"
            href="https://www.youtube.com/"
            rel="noreferrer"
            target="_blank"
          >
            <ExternalLink aria-hidden="true" className="size-4" />
            Trang chủ YouTube
          </a>
        </div>
        <p className="mt-1 text-xs leading-snug text-muted-foreground">
          Từ khoá được gửi tới YouTube khi tìm. Bấm một kết quả để mở trong
          RiffEcho.
        </p>
        {searchError ? (
          <p
            className="mt-2 text-sm font-bold text-destructive"
            role="alert"
          >
            {searchError}
          </p>
        ) : null}
        {searchBusy ? (
          <p className="mt-2 text-sm text-muted-foreground" role="status">
            Đang tìm video…
          </p>
        ) : null}
        {!searchBusy && searchQuery !== '' && searchItems.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Không thấy video nào cho “{searchQuery}”. Thử từ khoá khác nhé.
          </p>
        ) : null}
        {searchItems.length > 0 ? (
          <ul className="mt-2 flex flex-col gap-2">
            {searchItems.map((item) => (
              <li key={item.videoId}>
                <SearchResultCard
                  disabled={openingVideoId !== null}
                  item={item}
                  onOpen={() => void openSearchResult(item)}
                />
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {/* Row shows while lookup OR `/btw` is on (extension popup
          parity); the Tra button hides while lookup is off (#184
          review) and a `/btw …` submit then opens the chat directly. */}
      {settings !== null &&
      (settings.lookupEnabled || settings.aiBtwEnabled) ? (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!settings.lookupEnabled) {
              const btw = parseBtwCommand(lookupDraft);
              if (btw !== null && btwAvailable) {
                btwHome.openWith(btw.question);
                setBtwSheetOpen(true);
              } else if (btw !== null) {
                setBtwHintOpen(true);
              }
              return;
            }
            setLookupInitialText(lookupDraft);
            setLookupOpen(true);
          }}
        >
          <Input
            aria-label="Từ hoặc câu cần tra"
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-foreground bg-card px-3 text-base text-card-foreground"
            onChange={(event) => setLookupDraft(event.target.value)}
            placeholder={
              settings.aiBtwEnabled
                ? 'Tra từ/câu tiếng Anh hoặc /btw…'
                : 'Tra từ/câu tiếng Anh…'
            }
            spellCheck={false}
            value={lookupDraft}
          />
          {settings.lookupEnabled ? (
            <Button
              aria-label="Tra từ/câu"
              className="min-h-11 shrink-0 rounded-xl px-3"
              ref={lookupTriggerRef}
              type="submit"
            >
              <Search aria-hidden="true" className="size-4" />
              Tra
            </Button>
          ) : null}
          {/* The quick-chat entry only exists while `/btw` is enabled
              (owner 2026-12-13): no Sparkles button, no /btw promise in
              the placeholder while it is off. Enabled-but-unconfigured
              still shows the button and its locked hint. */}
          {settings.aiBtwEnabled ? (
            <Button
              aria-label={
                btwAvailable
                  ? 'Hỏi AI nhanh (/btw)'
                  : 'Hỏi AI nhanh (/btw) chưa sẵn sàng'
              }
              aria-disabled={!btwAvailable}
              className="size-11 shrink-0 rounded-xl"
              onClick={(event) => {
                if (!btwAvailable) {
                  setBtwHintOpen(true);
                  return;
                }
                btwTriggerRef.current = event.currentTarget;
                setBtwHintOpen(false);
                btwHome.openWith('');
                setBtwSheetOpen(true);
              }}
              ref={btwTriggerRef}
              size="icon"
              type="button"
              variant="outline"
            >
              <Sparkles aria-hidden="true" className="size-5" />
            </Button>
          ) : null}
        </form>
      ) : null}

      {btwHintOpen && settings !== null ? (
        <p
          className="-mt-2 text-xs leading-snug font-bold text-muted-foreground"
          role="status"
        >
          {btwLockedHint}
        </p>
      ) : null}

      {first === undefined ? (
        <section className="rounded-2xl border-2 border-dashed border-border bg-card/60 px-4 py-6 text-center">
          <p className="font-bold">Chưa có video nào</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Dán link một video YouTube có phụ đề tiếng Anh ở trên để bắt đầu.
            Video sẽ hiện ở đây để học tiếp bất cứ lúc nào.
          </p>
        </section>
      ) : (
        <>
          <section>
            <h2 className="mb-2 text-sm font-black tracking-wide text-muted-foreground uppercase">
              Tiếp tục học
            </h2>
            <RecentCard
              confirmDelete={confirmDeleteId === first.videoId}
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
              <h2 className="mb-2 text-sm font-black tracking-wide text-muted-foreground uppercase">
                Gần đây
              </h2>
              <ul className="flex flex-col gap-2">
                {rest.map((item) => (
                  <li key={item.videoId}>
                    <RecentCard
                      confirmDelete={confirmDeleteId === item.videoId}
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
          initialText={lookupInitialText}
          lookup={lookupFn}
          onBtwCommand={
            btwAvailable
              ? (question) => {
                  setLookupOpen(false);
                  btwHome.openWith(question);
                  setBtwSheetOpen(true);
                }
              : null
          }
          onClose={() => setLookupOpen(false)}
          storage={storage}
          triggerRef={lookupTriggerRef}
          ttsSettings={{
            aiProvider: settings.aiProvider,
            aiManualBaseUrl: settings.aiManualBaseUrl,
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
  disabled,
  onOpen,
}: {
  item: YoutubeSearchItem;
  disabled: boolean;
  onOpen: () => void;
}) {
  const meta = [item.channel, item.durationText, item.viewCountText]
    .filter((part) => part !== undefined && part !== '')
    .join(' · ');
  return (
    <Card
      className="comic-panel border-2 border-foreground bg-card px-3 ring-0"
      size="sm"
    >
      <button
        aria-label={`Mở ${item.title}`}
        className="btn-press flex min-h-11 min-w-0 items-center gap-3 text-left disabled:opacity-60"
        disabled={disabled}
        onClick={onOpen}
        type="button"
      >
        {item.thumbnailUrl !== '' ? (
          <img
            alt=""
            className="h-12 w-20 shrink-0 rounded-lg bg-muted object-cover"
            loading="lazy"
            src={item.thumbnailUrl}
          />
        ) : null}
        <span className="min-w-0">
          <span className="block truncate font-bold">{item.title}</span>
          {meta !== '' ? (
            <span className="block truncate text-xs text-muted-foreground">
              {meta}
            </span>
          ) : null}
        </span>
      </button>
    </Card>
  );
}

function RecentCard({
  item,
  mode,
  confirmDelete,
  onOpen,
  onDeleteAsk,
  onDeleteCancel,
  onConfirmDelete,
}: {
  item: RecentItem;
  /** Only the continue card names the saved mode; rows stay compact. */
  mode?: PracticeMode;
  confirmDelete: boolean;
  onOpen: () => void;
  onDeleteAsk: () => void;
  onDeleteCancel: () => void;
  onConfirmDelete: () => void;
}) {
  return (
    <Card
      className="comic-panel border-2 border-foreground bg-card px-3 ring-0"
      size="sm"
    >
      <div className="flex items-center gap-3">
        <button
          aria-label={`Mở ${item.title}`}
          className="btn-press flex min-w-0 flex-1 items-center gap-3 text-left"
          onClick={onOpen}
          type="button"
        >
          <img
            alt=""
            className="h-12 w-20 shrink-0 rounded-lg bg-muted object-cover"
            src={item.thumbnailUrl}
          />
          <span className="min-w-0">
            <span className="block truncate font-bold">{item.title}</span>
            <span className="block text-xs text-muted-foreground">
              {item.channel} · Câu {item.currentSegmentIndex + 1}/
              {item.segmentCount}
              {mode ? ` · ${modeLabel(mode)}` : ''}
            </span>
          </span>
        </button>
        <Button
          aria-label={`Xoá ${item.title}`}
          className="min-h-11 min-w-11 shrink-0 bg-destructive/10 px-0 text-destructive"
          onClick={onDeleteAsk}
          size="icon"
          type="button"
          variant="ghost"
        >
          <Trash2 aria-hidden="true" className="size-5" />
        </Button>
      </div>
      {confirmDelete ? (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm">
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
    </Card>
  );
}
