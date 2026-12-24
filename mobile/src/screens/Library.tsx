/**
 * Tàng Kinh Các full-screen route (#179, mobile spec §6.6/§6.8) — mobile
 * port of the extension's ScriptureLibrary + ScriptureReader: quyển
 * selector, ten-card page shelf, 81 ngộ grouped by chapter, and a reader
 * sheet over the opened pages. It reads `game:dictation` itself when it
 * mounts (never through the game hook), so it also works while the game
 * is off, and it never writes. Locked quyển/pages/lines render only
 * their lock hints — the view model carries null text for locked lines
 * and no cards at all for a locked quyển, so locked content cannot leak.
 */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';

import { ArrowLeft, BookOpenText, ChevronLeft, ChevronRight, Lock, Share2, X } from 'lucide-react';

import {
  dictationGameScriptureParagraphs,
  type DictationGameProfile,
  type DictationGameScriptureId,
  type DictationGameScripturePage,
} from '@riff/lib/dictation-game';
import type { RiffStorage } from '@riff/lib/storage';

import { Button } from '@riff/components/ui/button';

import { useBackDismiss } from '@/app/use-back';
import { dictationGamePortraitKeyForEntityId } from '@/game/art';
import { DictationGamePortrait } from '@/game/DictationGamePortrait';
import {
  DICTATION_GAME_SHARE_ACTION,
  DICTATION_GAME_SHARE_ERROR,
  DICTATION_GAME_SHARE_SUCCESS,
  dictationGameNgoShareLabel,
  dictationGameShareNgoCard,
  dictationGameSharePageCard,
  type DictationGameShareCardModel,
} from '@/game/share-model';
import { useShareCard } from '@/state/use-share-card';
import {
  DICTATION_GAME_LIBRARY_BACK_TO_PRACTICE,
  DICTATION_GAME_LIBRARY_CLOSE_LABEL,
  DICTATION_GAME_LIBRARY_CURRENT_CHAPTER,
  DICTATION_GAME_LIBRARY_DESCRIPTION,
  DICTATION_GAME_LIBRARY_EMPTY,
  DICTATION_GAME_LIBRARY_EMPTY_VOLUME,
  DICTATION_GAME_LIBRARY_LOADING,
  DICTATION_GAME_LIBRARY_NEXT,
  DICTATION_GAME_LIBRARY_NGOS_TAB,
  DICTATION_GAME_LIBRARY_PAGES_TAB,
  DICTATION_GAME_LIBRARY_PREVIOUS,
  DICTATION_GAME_LIBRARY_RETRY,
  DICTATION_GAME_LIBRARY_TITLE,
  DICTATION_GAME_LIBRARY_UNAVAILABLE,
  DICTATION_GAME_LIBRARY_UNREAD_NGO,
  DICTATION_GAME_LIBRARY_VOLUME_SELECTOR_LABEL,
  DICTATION_GAME_SCRIPTURE_MORAL_LABEL,
  dictationGameFinalProgressLabel,
  dictationGameFinalStatusForPage,
  dictationGameFinalStatusLine,
  dictationGameLibraryEmptyShelf,
  dictationGameLibraryReaderPages,
  dictationGameLibraryReaderPosition,
  dictationGameLibraryVolumeSelection,
  dictationGameLibraryVolumes,
  dictationGameScriptureProgress,
  dictationGameScriptureStamp,
  type DictationGameLibraryProfileSlice,
} from '@/state/library-view';

type LibraryScreenProps = {
  storage: RiffStorage;
  onBack: () => void;
  /** "Quay lại luyện" from the empty shelf: back to Học/practice (#179 review). */
  onBackToPractice: () => void;
};

const EMPTY_SLICE: DictationGameLibraryProfileSlice = {
  runs: 0,
  scriptures: [],
  ngos: [],
  tribulation: 0,
};

function sliceOf(profile: DictationGameProfile | null): DictationGameLibraryProfileSlice {
  if (profile === null) return EMPTY_SLICE;
  return {
    runs: profile.journey.runs,
    scriptures: profile.journey.scriptures,
    ngos: profile.journey.ngos,
    tribulation: profile.journey.tribulation,
  };
}

export function LibraryScreen({
  storage,
  onBack,
  onBackToPractice,
}: LibraryScreenProps) {
  // Load status is tracked apart from the profile: a stored `null` (no
  // `game:dictation` yet — new install or after a full wipe) is a READY
  // empty library, never an endless loading state (#179 review Critical,
  // same split as the extension's useScriptureLibraryProfile).
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [profile, setProfile] = useState<DictationGameProfile | null>(null);
  const [loadNonce, setLoadNonce] = useState(0);
  const [pickedVolume, setPickedVolume] = useState<number | null>(null);
  const [tab, setTab] = useState<'pages' | 'ngos'>('pages');
  const [readerId, setReaderId] = useState<DictationGameScriptureId | null>(
    null,
  );
  const readerCloseRef = useRef<HTMLButtonElement>(null);
  const readerTriggerRef = useRef<HTMLButtonElement | null>(null);
  // Share-card export (#180): the shared controller (extension's
  // useDictationGameShare parity) for reader + ngộ lines.
  const {
    busy: shareBusy,
    status: shareStatus,
    exportCard,
  } = useShareCard();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const stored = await storage.getDictationGame();
        if (!cancelled) {
          setProfile(stored);
          setLoadState('ready');
        }
      } catch {
        if (!cancelled) setLoadState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadNonce, storage]);

  const slice = useMemo(() => sliceOf(profile), [profile]);
  const volumes = useMemo(
    () => dictationGameLibraryVolumes(slice),
    [slice],
  );
  const view = dictationGameLibraryVolumeSelection(volumes, pickedVolume);
  const readerPages = useMemo(
    () => dictationGameLibraryReaderPages(slice.scriptures),
    [slice],
  );
  const readerEntry =
    readerId === null
      ? null
      : (readerPages.find((entry) => entry.id === readerId) ?? null);
  const readerPosition =
    readerId === null
      ? null
      : dictationGameLibraryReaderPosition(readerPages, readerId);
  // Android back closes the reader sheet before leaving the Library route.
  useBackDismiss(readerId !== null, () => setReaderId(null));

  // Reader sheet: Escape closes, focus lands on Close and returns to the
  // card that opened it (same pattern as the Journey chapter sheet).
  useEffect(() => {
    if (readerId === null) return;
    readerCloseRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setReaderId(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      readerTriggerRef.current?.focus();
    };
  }, [readerId]);

  const openReader = (
    id: DictationGameScriptureId,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => {
    readerTriggerRef.current = event.currentTarget;
    setReaderId(id);
  };

  const readerPage: DictationGameScripturePage | null =
    readerEntry?.page ?? null;
  const finalStatus =
    readerPage === null
      ? null
      : dictationGameFinalStatusForPage(readerPage, slice.scriptures);

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-start gap-1 px-4 pt-2">
        <button
          aria-label="Quay lại"
          className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-md"
          onClick={onBack}
          type="button"
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
        </button>
        <div className="min-w-0 pt-1">
          <h1 className="comic-title text-xl leading-none">
            {DICTATION_GAME_LIBRARY_TITLE}
          </h1>
          <p className="mt-1 text-[11px] leading-snug font-bold text-muted-foreground">
            {DICTATION_GAME_LIBRARY_DESCRIPTION}
          </p>
        </div>
      </header>

      {loadState === 'loading' ? (
        <p
          className="px-4 py-6 text-sm font-bold text-muted-foreground"
          role="status"
        >
          {DICTATION_GAME_LIBRARY_LOADING}
        </p>
      ) : loadState === 'error' ? (
        <div className="flex flex-col items-start gap-3 px-4 py-6">
          <p className="text-sm leading-snug font-bold">
            {DICTATION_GAME_LIBRARY_UNAVAILABLE}
          </p>
          <Button
            className="min-h-11 px-3"
            onClick={() => {
              setLoadState('loading');
              setLoadNonce((n) => n + 1);
            }}
            type="button"
            variant="outline"
          >
            {DICTATION_GAME_LIBRARY_RETRY}
          </Button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col px-4 pb-3">
          <div
            aria-label={DICTATION_GAME_LIBRARY_VOLUME_SELECTOR_LABEL}
            className="comic-shadow-sm mt-2 flex shrink-0 gap-1 rounded-lg border-2 border-foreground bg-muted/60 p-0.5"
            role="group"
          >
            {volumes.map((entry) => (
              <button
                aria-label={
                  entry.unlocked ? undefined : `${entry.label}, chưa mở`
                }
                aria-pressed={entry.number === view.number}
                className={`flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-md px-1 text-sm font-black ${
                  entry.number === view.number
                    ? 'bg-card shadow-[1px_1px_0_var(--foreground)]'
                    : 'text-muted-foreground'
                }`}
                key={entry.number}
                onClick={() => setPickedVolume(entry.number)}
                type="button"
              >
                {!entry.unlocked ? (
                  <Lock aria-hidden="true" className="size-3.5 shrink-0" />
                ) : null}
                <span className="truncate">{entry.label}</span>
              </button>
            ))}
          </div>

          <div
            aria-label={DICTATION_GAME_LIBRARY_TITLE}
            className="comic-shadow-sm mt-2 flex shrink-0 gap-1 rounded-lg border-2 border-foreground bg-muted/60 p-0.5"
            role="group"
          >
            {(
              [
                ['pages', DICTATION_GAME_LIBRARY_PAGES_TAB],
                ['ngos', DICTATION_GAME_LIBRARY_NGOS_TAB],
              ] as const
            ).map(([id, label]) => (
              <button
                aria-pressed={tab === id}
                className={`min-h-11 flex-1 rounded-md px-2 text-sm font-black ${
                  tab === id
                    ? 'bg-card shadow-[1px_1px_0_var(--foreground)]'
                    : 'text-muted-foreground'
                }`}
                key={id}
                onClick={() => setTab(id)}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[var(--tab-bar-clearance)]">
            {!view.unlocked ? (
              <p className="rounded-md border-2 border-dashed border-foreground/30 bg-card/60 px-3 py-4 text-center text-sm font-bold text-muted-foreground">
                <Lock
                  aria-hidden="true"
                  className="mx-auto mb-1.5 size-5"
                />
                {view.lockedLabel}
              </p>
            ) : tab === 'pages' ? (
              <LibraryPagesTab
                emptyShelf={dictationGameLibraryEmptyShelf(view)}
                onBackToPractice={onBackToPractice}
                onOpen={openReader}
                view={view}
              />
            ) : (
              <LibraryNgosTab
                onShare={(card) => void exportCard(card)}
                shareBusy={shareBusy}
                shareStatus={shareStatus}
                view={view}
              />
            )}
          </div>
        </div>
      )}

      {readerPage !== null && readerPosition !== null ? (
        <div
          aria-labelledby="library-reader-title"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center"
          role="dialog"
        >
          <button
            aria-hidden="true"
            className="absolute inset-0 bg-foreground/40"
            onClick={() => setReaderId(null)}
            tabIndex={-1}
            type="button"
          />
          <div className="relative flex max-h-[92dvh] w-full max-w-[560px] flex-col rounded-t-2xl border-2 border-b-0 border-foreground bg-card">
            {/* key by page id: a page change remounts at the top, like the
                extension reader (#179 review Important). */}
            <div
              className="min-h-0 flex-1 overflow-y-auto p-4 pb-3"
              key={readerPage.id}
            >
              <div
                aria-hidden="true"
                className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-foreground/30"
              />
              <button
                aria-label={DICTATION_GAME_LIBRARY_CLOSE_LABEL}
                className="absolute top-2 right-2 grid min-h-11 min-w-11 place-items-center rounded-md"
                onClick={() => setReaderId(null)}
                ref={readerCloseRef}
                type="button"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
              <p className="pr-12 text-[10px] font-black tracking-[0.08em] text-primary uppercase">
                {dictationGameScriptureStamp(readerPage)}
              </p>
              <h2
                className="comic-title mt-1 pr-12 text-xl leading-tight"
                id="library-reader-title"
              >
                {readerPage.title}
              </h2>
              <p className="mt-1 text-[11px] font-black text-muted-foreground">
                {dictationGameScriptureProgress(readerPage)} ·{' '}
                {readerPosition.index + 1}/{readerPosition.total}
              </p>
              <div className="mt-3 flex flex-col gap-3">
                <div className="flex flex-col gap-2.5 rounded-md border-2 border-dashed border-foreground/20 bg-secondary/20 px-3 py-3 text-sm leading-relaxed font-medium">
                  {dictationGameScriptureParagraphs(readerPage.text).map(
                    (paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ),
                  )}
                </div>
                <div className="rounded-md border-l-4 border-primary bg-secondary/50 px-3 py-2">
                  <p className="text-[9px] font-black tracking-widest text-primary uppercase">
                    {DICTATION_GAME_SCRIPTURE_MORAL_LABEL}
                  </p>
                  <p className="mt-0.5 text-xs leading-snug font-bold" lang="vi">
                    {readerPage.moral}
                  </p>
                </div>
                {finalStatus !== null ? (
                  <div className="rounded-md border-2 border-primary/50 bg-primary/5 px-3 py-2">
                    <p className="text-xs leading-snug font-bold text-primary">
                      {dictationGameFinalProgressLabel(finalStatus)} —{' '}
                      {dictationGameFinalStatusLine(finalStatus)}
                    </p>
                  </div>
                ) : null}
              </div>
            </div>
            <div className="flex shrink-0 flex-col gap-2 border-t-2 border-foreground/15 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom),var(--safe-area-inset-bottom,0px))]">
              {shareStatus !== null ? (
                <p
                  className={`text-center text-xs leading-snug font-black ${
                    shareStatus === 'success'
                      ? 'text-primary'
                      : 'text-destructive'
                  }`}
                  role="status"
                >
                  {shareStatus === 'success'
                    ? DICTATION_GAME_SHARE_SUCCESS
                    : DICTATION_GAME_SHARE_ERROR}
                </p>
              ) : null}
              <div className="flex gap-2">
                <Button
                  className="min-h-11 flex-1 px-2"
                  disabled={readerPosition.previousId === null}
                  onClick={() =>
                    readerPosition.previousId !== null &&
                    setReaderId(readerPosition.previousId)
                  }
                  type="button"
                  variant="outline"
                >
                  <ChevronLeft aria-hidden="true" className="size-4" />
                  {DICTATION_GAME_LIBRARY_PREVIOUS}
                </Button>
                <Button
                  className="min-h-11 flex-1 px-2"
                  disabled={readerPosition.nextId === null}
                  onClick={() =>
                    readerPosition.nextId !== null &&
                    setReaderId(readerPosition.nextId)
                  }
                  type="button"
                  variant="outline"
                >
                  {DICTATION_GAME_LIBRARY_NEXT}
                  <ChevronRight aria-hidden="true" className="size-4" />
                </Button>
                <Button
                  className="min-h-11 flex-1 px-2"
                  disabled={shareBusy}
                  onClick={() =>
                    void exportCard(
                      dictationGameSharePageCard(readerPage, slice.scriptures),
                    )
                  }
                  type="button"
                  variant="outline"
                >
                  <Share2 aria-hidden="true" className="size-4" />
                  {DICTATION_GAME_SHARE_ACTION}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}

type PagesTabProps = {
  view: ReturnType<typeof dictationGameLibraryVolumeSelection>;
  emptyShelf: ReturnType<typeof dictationGameLibraryEmptyShelf>;
  onBackToPractice: () => void;
  onOpen: (
    id: DictationGameScriptureId,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void;
};

/**
 * Page shelf (extension ShelfCard parity): rotated chapter badge, boss
 * portrait medallion ("?" while locked), title lines, the final summary
 * spanning both columns. Locked cards are groups, never buttons, and
 * show only their lock hint as the second line.
 */
function LibraryPagesTab({
  view,
  emptyShelf,
  onBackToPractice,
  onOpen,
}: PagesTabProps) {
  return (
    <div className="flex flex-col gap-2">
      {view.pageProgress !== null ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
            {view.pageProgress.total} trang chặng + 1 trang tổng kết
          </p>
          <p
            aria-live="polite"
            className="shrink-0 text-xs font-black whitespace-nowrap tabular-nums"
          >
            {view.pageProgress.label}
          </p>
        </div>
      ) : null}

      {emptyShelf === 'practice' ? (
        <div className="flex flex-col items-start gap-2 rounded-md border-2 border-dashed border-foreground/40 bg-secondary/30 px-3 py-2.5">
          <p className="text-xs leading-snug font-bold">
            {DICTATION_GAME_LIBRARY_EMPTY}
          </p>
          <Button
            className="min-h-11 px-3"
            onClick={onBackToPractice}
            type="button"
            variant="outline"
          >
            {DICTATION_GAME_LIBRARY_BACK_TO_PRACTICE}
          </Button>
        </div>
      ) : null}
      {emptyShelf === 'neutral' ? (
        <p className="rounded-md border-2 border-dashed border-foreground/40 bg-secondary/30 px-3 py-2.5 text-xs leading-snug font-bold">
          {DICTATION_GAME_LIBRARY_EMPTY_VOLUME}
        </p>
      ) : null}

      <ul className="grid grid-cols-2 gap-2">
        {view.cards.map((card) => {
          const spanClass = card.kind === 'final' ? 'col-span-2' : 'col-span-1';
          const accessibleLabel = card.unlocked
            ? card.kind === 'final'
              ? 'Đọc trang tổng kết'
              : `Đọc ${card.chapterName}: ${card.title}`
            : `${card.kind === 'final' ? 'Tổng kết' : `Chặng ${card.chapter} — ${card.chapterName}`}: ${card.lockedLabel}`;
          const body = (
            <>
              <span className="flex items-center justify-between gap-1">
                <span className="inline-flex -rotate-2 items-center rounded-sm border border-primary px-1 py-px text-[9px] font-black tracking-[0.08em] text-primary uppercase">
                  {card.kind === 'chapter' ? `Chặng ${card.chapter}` : 'Tổng kết'}
                </span>
                {card.unlocked ? (
                  <BookOpenText
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-primary"
                  />
                ) : (
                  <Lock
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-muted-foreground"
                  />
                )}
              </span>
              <span
                aria-hidden="true"
                className="relative mx-auto mt-1.5 grid size-12 place-items-center overflow-hidden rounded-full border-2 border-foreground/40 bg-background"
              >
                {card.kind === 'chapter' ? (
                  <span
                    className={`block size-full ${
                      card.unlocked ? '' : 'opacity-25 grayscale'
                    }`}
                  >
                    <DictationGamePortrait
                      portraitKey={dictationGamePortraitKeyForEntityId(
                        card.bossId,
                      )}
                    />
                  </span>
                ) : (
                  <BookOpenText
                    aria-hidden="true"
                    className={`size-5 ${
                      card.unlocked ? '' : 'opacity-40'
                    }`}
                  />
                )}
                {!card.unlocked ? (
                  <span className="absolute inset-0 grid place-items-center text-sm font-black">
                    ?
                  </span>
                ) : null}
              </span>
              <span className="mt-1.5 block text-center">
                <span className="block text-xs leading-tight font-black">
                  {card.kind === 'chapter' ? card.chapterName : card.title}
                </span>
                <span
                  className={`mt-0.5 block text-[11px] leading-snug font-bold ${
                    card.unlocked ? 'text-foreground' : 'text-muted-foreground'
                  }`}
                >
                  {card.unlocked
                    ? card.kind === 'chapter'
                      ? card.title
                      : 'Đọc trang tổng kết'
                    : card.lockedLabel}
                </span>
              </span>
            </>
          );

          return card.unlocked ? (
            <li className={spanClass} key={card.id}>
              <button
                aria-label={accessibleLabel}
                className="flex min-h-11 w-full flex-col rounded-md border-2 border-foreground bg-card px-2.5 py-2 shadow-[2px_2px_0_var(--foreground)]"
                onClick={(event) => onOpen(card.id, event)}
                type="button"
              >
                {body}
              </button>
            </li>
          ) : (
            <li className={spanClass} key={card.id}>
              <div
                aria-label={accessibleLabel}
                className="flex min-h-11 flex-col rounded-md border-2 border-dashed border-foreground/30 bg-card/60 px-2.5 py-2 text-muted-foreground"
                role="group"
              >
                {body}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function LibraryNgosTab({
  view,
  onShare,
  shareBusy,
  shareStatus,
}: {
  view: ReturnType<typeof dictationGameLibraryVolumeSelection>;
  onShare: (card: DictationGameShareCardModel | null) => void;
  shareBusy: boolean;
  shareStatus: 'success' | 'error' | null;
}) {
  return (
    <div className="flex flex-col gap-2">
      {shareStatus !== null ? (
        <p
          className={`text-center text-xs leading-snug font-black ${
            shareStatus === 'success' ? 'text-primary' : 'text-destructive'
          }`}
          role="status"
        >
          {shareStatus === 'success'
            ? DICTATION_GAME_SHARE_SUCCESS
            : DICTATION_GAME_SHARE_ERROR}
        </p>
      ) : null}
      {view.ngoProgress !== null ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
            {view.ngoProgress.total} dòng ngộ
          </p>
          <p
            aria-live="polite"
            className="shrink-0 text-xs font-black whitespace-nowrap tabular-nums"
          >
            {view.ngoProgress.label}
          </p>
        </div>
      ) : null}
      {view.ngoGroups.map((group) => (
        <section
          aria-current={group.current ? 'step' : undefined}
          aria-label={`Chặng ${group.chapter}: ${group.chapterName}`}
          className={`flex flex-col gap-1.5 rounded-md border-2 px-2.5 py-2 ${
            group.current
              ? 'border-primary bg-primary/5'
              : 'border-foreground/20 bg-card/70'
          }`}
          key={group.chapter}
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-xs leading-tight font-black">
              Chặng {group.chapter} · {group.chapterName}
            </h2>
            <p className="shrink-0 text-[11px] font-black text-muted-foreground tabular-nums">
              {group.openedCount}/{group.total}
            </p>
          </div>
          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            {group.theme}
          </p>
          {group.current ? (
            <p className="inline-flex w-fit rounded-sm border border-primary px-1 py-px text-[9px] font-black tracking-[0.08em] text-primary uppercase">
              {DICTATION_GAME_LIBRARY_CURRENT_CHAPTER}
            </p>
          ) : null}
          <ul className="flex flex-col gap-1.5">
            {group.lines.map((line) => (
              <li
                className={`flex items-start gap-1 rounded-md border-2 px-2.5 py-2 ${
                  line.opened
                    ? 'border-foreground/20 bg-card'
                    : 'border-dashed border-foreground/20 bg-card/50 text-muted-foreground'
                }`}
                key={line.id}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-black tracking-[0.08em] uppercase">
                    Ngộ #{line.tribulation}
                  </p>
                  <p
                    className="mt-0.5 text-xs leading-snug font-bold"
                    lang="vi"
                  >
                    {line.text ?? DICTATION_GAME_LIBRARY_UNREAD_NGO}
                  </p>
                </div>
                {line.opened ? (
                  <button
                    aria-label={dictationGameNgoShareLabel(line.tribulation)}
                    className="-my-1.5 grid min-h-11 min-w-11 shrink-0 place-items-center rounded-md text-muted-foreground"
                    disabled={shareBusy}
                    onClick={() =>
                      onShare(
                        dictationGameShareNgoCard({
                          volume: view.number,
                          tribulation: line.tribulation,
                          chapter: group.chapter,
                          chapterName: group.chapterName,
                          opened: line.opened,
                          text: line.text,
                        }),
                      )
                    }
                    title={dictationGameNgoShareLabel(line.tribulation)}
                    type="button"
                  >
                    <Share2 aria-hidden="true" className="size-4" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
