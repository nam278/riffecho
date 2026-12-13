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

import { ArrowLeft, BookOpenText, ChevronLeft, ChevronRight, Lock, X } from 'lucide-react';

import {
  dictationGameScriptureParagraphs,
  type DictationGameProfile,
  type DictationGameScriptureId,
  type DictationGameScripturePage,
} from '@riff/lib/dictation-game';
import type { RiffStorage } from '@riff/lib/storage';

import { Button } from '@riff/components/ui/button';

import { dictationGamePortraitKeyForEntityId } from '@/game/art';
import { DictationGamePortrait } from '@/game/DictationGamePortrait';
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

export function LibraryScreen({ storage, onBack }: LibraryScreenProps) {
  const [profile, setProfile] = useState<DictationGameProfile | null | 'error'>(
    null,
  );
  const [loadNonce, setLoadNonce] = useState(0);
  const [pickedVolume, setPickedVolume] = useState<number | null>(null);
  const [tab, setTab] = useState<'pages' | 'ngos'>('pages');
  const [readerId, setReaderId] = useState<DictationGameScriptureId | null>(
    null,
  );
  const readerCloseRef = useRef<HTMLButtonElement>(null);
  const readerTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const stored = await storage.getDictationGame();
        if (!cancelled) setProfile(stored);
      } catch {
        if (!cancelled) setProfile('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadNonce, storage]);

  const slice = useMemo(
    () => sliceOf(profile === 'error' ? null : profile),
    [profile],
  );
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
      <header className="flex items-start gap-1 px-2 pt-2">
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

      {profile === null ? (
        <p
          className="px-4 py-6 text-sm font-bold text-muted-foreground"
          role="status"
        >
          {DICTATION_GAME_LIBRARY_LOADING}
        </p>
      ) : profile === 'error' ? (
        <div className="flex flex-col items-start gap-3 px-4 py-6">
          <p className="text-sm leading-snug font-bold">
            {DICTATION_GAME_LIBRARY_UNAVAILABLE}
          </p>
          <Button
            className="min-h-11 px-3"
            onClick={() => {
              setProfile(null);
              setLoadNonce((n) => n + 1);
            }}
            type="button"
            variant="outline"
          >
            {DICTATION_GAME_LIBRARY_RETRY}
          </Button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">
          <div
            aria-label={DICTATION_GAME_LIBRARY_VOLUME_SELECTOR_LABEL}
            className="comic-shadow-sm mt-2 flex shrink-0 gap-1 rounded-lg border-2 border-foreground bg-muted/60 p-0.5"
            role="group"
          >
            {volumes.map((entry) => (
              <button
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
            role="tablist"
          >
            {(
              [
                ['pages', DICTATION_GAME_LIBRARY_PAGES_TAB],
                ['ngos', DICTATION_GAME_LIBRARY_NGOS_TAB],
              ] as const
            ).map(([id, label]) => (
              <button
                aria-selected={tab === id}
                className={`min-h-11 flex-1 rounded-md px-2 text-sm font-black ${
                  tab === id
                    ? 'bg-card shadow-[1px_1px_0_var(--foreground)]'
                    : 'text-muted-foreground'
                }`}
                key={id}
                onClick={() => setTab(id)}
                role="tab"
                type="button"
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain">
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
                onBack={onBack}
                onOpen={openReader}
                view={view}
              />
            ) : (
              <LibraryNgosTab view={view} />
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
            <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-3">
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
              {finalStatus !== null ? (
                <p className="mt-1 text-[11px] leading-snug font-bold text-primary">
                  {dictationGameFinalProgressLabel(finalStatus)} —{' '}
                  {dictationGameFinalStatusLine(finalStatus)}
                </p>
              ) : null}

              <div className="mt-3 flex flex-col gap-3">
                <div className="flex flex-col gap-2.5 text-sm leading-relaxed font-medium">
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
              </div>
            </div>
            <div className="flex shrink-0 gap-2 border-t-2 border-foreground/15 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Button
                className="min-h-11 flex-1 px-3"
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
                className="min-h-11 flex-1 px-3"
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
  onBack: () => void;
  onOpen: (
    id: DictationGameScriptureId,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void;
};

function LibraryPagesTab({ view, emptyShelf, onBack, onOpen }: PagesTabProps) {
  if (emptyShelf === 'practice') {
    return (
      <div className="flex flex-col items-start gap-3 rounded-md border-2 border-dashed border-foreground/30 bg-card/60 px-3 py-4">
        <p className="text-sm leading-snug font-bold">
          {DICTATION_GAME_LIBRARY_EMPTY}
        </p>
        <Button
          className="min-h-11 px-3"
          onClick={onBack}
          type="button"
          variant="outline"
        >
          {DICTATION_GAME_LIBRARY_BACK_TO_PRACTICE}
        </Button>
      </div>
    );
  }
  if (emptyShelf === 'neutral') {
    return (
      <p className="rounded-md border-2 border-dashed border-foreground/30 bg-card/60 px-3 py-4 text-sm leading-snug font-bold text-muted-foreground">
        {DICTATION_GAME_LIBRARY_EMPTY_VOLUME}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[11px] font-black text-muted-foreground">
        {view.pageProgress?.label} · {view.ngoProgress?.label}
      </p>
      <ul className="grid grid-cols-2 gap-2">
        {view.cards.map((card) =>
          card.unlocked ? (
            <li key={card.id}>
              <button
                className="flex min-h-11 w-full flex-col gap-1 rounded-md border-2 border-foreground bg-card px-2.5 py-2 text-left shadow-[2px_2px_0_var(--foreground)]"
                onClick={(event) => onOpen(card.id, event)}
                type="button"
              >
                <span className="flex items-center gap-1.5 text-[10px] font-black tracking-[0.06em] text-primary uppercase">
                  {card.kind === 'final' ? (
                    <BookOpenText aria-hidden="true" className="size-3.5" />
                  ) : null}
                  {card.kind === 'final'
                    ? 'Tổng kết'
                    : `Chặng ${card.chapter} · ${card.chapterName}`}
                </span>
                <span className="text-[13px] leading-snug font-black">
                  {card.title}
                </span>
              </button>
            </li>
          ) : (
            <li
              aria-label={`${card.title} — ${card.lockedLabel}`}
              className="flex min-h-11 flex-col gap-1 rounded-md border-2 border-dashed border-foreground/30 bg-card/60 px-2.5 py-2 text-muted-foreground"
              key={card.id}
            >
              <span className="flex items-center gap-1.5">
                {card.kind === 'chapter' ? (
                  <span
                    aria-hidden="true"
                    className="size-7 shrink-0 overflow-hidden rounded-full border border-foreground/40 bg-background opacity-50 grayscale"
                  >
                    <DictationGamePortrait
                      portraitKey={dictationGamePortraitKeyForEntityId(
                        card.bossId,
                      )}
                    />
                  </span>
                ) : (
                  <Lock aria-hidden="true" className="size-4 shrink-0" />
                )}
                <span className="text-[10px] font-black tracking-[0.06em] uppercase">
                  {card.kind === 'final'
                    ? 'Tổng kết'
                    : `Chặng ${card.chapter} · ${card.chapterName}`}
                </span>
              </span>
              <span className="text-[13px] leading-snug font-black">
                {card.title}
              </span>
              <span className="flex items-center gap-1 text-[11px] leading-snug font-bold">
                <Lock aria-hidden="true" className="size-3.5" />
                {card.lockedLabel}
              </span>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}

function LibraryNgosTab({
  view,
}: {
  view: ReturnType<typeof dictationGameLibraryVolumeSelection>;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[11px] font-black text-muted-foreground">
        {view.ngoProgress?.label}
      </p>
      {view.ngoGroups.map((group) => (
        <section
          aria-label={`Chặng ${group.chapter}: ${group.chapterName}`}
          className="flex flex-col gap-1.5"
          key={group.chapter}
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-xs font-black">
              Chặng {group.chapter} · {group.chapterName}
              {group.current ? (
                <span className="ml-1.5 rounded-sm border border-primary px-1 py-px text-[9px] font-black tracking-wide text-primary uppercase">
                  {DICTATION_GAME_LIBRARY_CURRENT_CHAPTER}
                </span>
              ) : null}
            </h2>
            <p className="shrink-0 text-[11px] font-black text-muted-foreground tabular-nums">
              {group.openedCount}/{group.total}
            </p>
          </div>
          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            {group.theme}
          </p>
          <ul className="flex flex-col gap-1.5">
            {group.lines.map((line) => (
              <li
                className={`rounded-md border-2 px-2.5 py-2 ${
                  line.opened
                    ? 'border-foreground/20 bg-card'
                    : 'border-dashed border-foreground/20 bg-card/50 text-muted-foreground'
                }`}
                key={line.id}
              >
                <p className="text-[10px] font-black tracking-[0.08em] uppercase">
                  Ngộ #{line.tribulation}
                </p>
                <p
                  className="mt-0.5 text-xs leading-snug font-bold"
                  lang="vi"
                >
                  {line.text ?? DICTATION_GAME_LIBRARY_UNREAD_NGO}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
