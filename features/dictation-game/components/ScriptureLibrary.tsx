/**
 * Tàng Kinh Các — the read-only scripture library (v1.32, issue #123).
 *
 * Both tabs open with a quyển selector (#145); everything below it describes
 * the selected quyển, and a locked one shows only its lock hint.
 *
 * Full-height bottom sheet on a narrow panel, centered dialog on a wide one,
 * following the same `useNarrowPanel` split as `/btw`. Two tabs: the ten-card
 * shelf and the 81 ngộ lines grouped by chapter. It reads `game:dictation`
 * itself when opened (never through `useDictationGame`), so it also works
 * while the game is off, and it never writes.
 *
 * Cards open the nested `ScriptureReader`; Base UI keeps focus in the top
 * modal, closes only the reader on Escape and returns focus to the card.
 */

import { BookOpenText, Lock, Share2, X } from 'lucide-react';
import { useMemo, useState, type ElementType } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useNarrowPanel } from '@/features/ai/hooks/useNarrowPanel';
import { cn } from '@/lib/utils';
import type { DictationGameScriptureId } from '@/lib/dictation-game';

import { dictationGamePortraitKeyForEntityId } from '../art';
import {
  DICTATION_GAME_LIBRARY_BACK_TO_PRACTICE,
  DICTATION_GAME_LIBRARY_CURRENT_CHAPTER,
  DICTATION_GAME_LIBRARY_DESCRIPTION,
  DICTATION_GAME_LIBRARY_EMPTY,
  DICTATION_GAME_LIBRARY_EMPTY_VOLUME,
  DICTATION_GAME_LIBRARY_LOADING,
  DICTATION_GAME_LIBRARY_NGOS_TAB,
  DICTATION_GAME_LIBRARY_PAGES_TAB,
  DICTATION_GAME_LIBRARY_RETRY,
  DICTATION_GAME_LIBRARY_TITLE,
  DICTATION_GAME_LIBRARY_UNAVAILABLE,
  DICTATION_GAME_LIBRARY_UNREAD_NGO,
  dictationGameNgoShareLabel,
} from '../copy';
import { useDictationGameShare } from '../hooks/useDictationGameShare';
import { useScriptureLibraryProfile } from '../hooks/useScriptureLibraryProfile';
import {
  dictationGameLibraryEmptyShelf,
  dictationGameLibraryReaderPages,
  dictationGameLibraryVolumeSelection,
  dictationGameLibraryVolumes,
  type DictationGameLibraryPageCard,
} from '../library';
import { dictationGameShareNgoCard } from '../share';
import { DictationGamePortrait } from './DictationGamePortrait';
import { ScriptureReader } from './ScriptureReader';
import {
  ScriptureVolumeLocked,
  ScriptureVolumeSelector,
} from './ScriptureVolumeSelector';

type ScriptureLibraryProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const EMPTY_IDS: readonly string[] = [];

const SHELF_CARD_CLASS =
  'flex flex-col gap-0.5 rounded-md border-2 px-2 py-1.5 text-left transition-transform';
const SHELF_UNLOCKED_CLASS =
  'border-foreground bg-card shadow-[3px_3px_0_var(--foreground)] hover:-translate-x-px hover:-translate-y-px hover:shadow-[4px_4px_0_var(--foreground)] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none';
const SHELF_LOCKED_CLASS =
  'border-dashed border-foreground/40 bg-card/60 text-muted-foreground';

export function ScriptureLibrary({ open, onOpenChange }: ScriptureLibraryProps) {
  const narrow = useNarrowPanel();
  const { status, profile, retry } = useScriptureLibraryProfile(open);
  const { busy: sharing, exportCard } = useDictationGameShare();
  const [tab, setTab] = useState<'pages' | 'ngos'>('pages');
  const [pickedVolume, setPickedVolume] = useState<number | null>(null);
  const [readingId, setReadingId] =
    useState<DictationGameScriptureId | null>(null);

  const scriptures = profile?.journey.scriptures ?? EMPTY_IDS;
  const ngos = profile?.journey.ngos ?? EMPTY_IDS;
  const tribulation = profile?.journey.tribulation ?? 0;
  const runs = profile?.journey.runs ?? 0;

  // Grouped by quyển; the screen opens on the quyển being played and the
  // learner's pick lasts until the library closes.
  const volumes = useMemo(
    () => dictationGameLibraryVolumes({ runs, scriptures, ngos, tribulation }),
    [runs, scriptures, ngos, tribulation],
  );
  const volume = dictationGameLibraryVolumeSelection(volumes, pickedVolume);
  const { cards, ngoGroups, pageProgress, ngoProgress } = volume;
  const readerPages = useMemo(
    () => dictationGameLibraryReaderPages(scriptures, runs),
    [scriptures, runs],
  );

  const readingPage =
    readingId === null
      ? null
      : (readerPages.find((entry) => entry.id === readingId) ?? null);
  const emptyShelf = dictationGameLibraryEmptyShelf(volume);
  const selector = (
    <ScriptureVolumeSelector
      onSelect={setPickedVolume}
      selected={volume.number}
      volumes={volumes}
    />
  );
  const loading = profile === null && (status === 'idle' || status === 'loading');

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setReadingId(null);
      setPickedVolume(null);
    }
    onOpenChange(next);
  };

  const content = (
    <div className="flex min-h-0 flex-1 flex-col gap-2 px-1 pb-1">
      {loading ? (
        <p className="px-3 py-6 text-center text-xs font-bold text-muted-foreground">
          {DICTATION_GAME_LIBRARY_LOADING}
        </p>
      ) : null}

      {!loading && profile === null ? (
        <div
          className="flex flex-col items-center gap-2 px-3 py-6 text-center"
          role="alert"
        >
          <p className="text-sm font-bold">{DICTATION_GAME_LIBRARY_UNAVAILABLE}</p>
          <Button onClick={retry} size="sm" type="button" variant="outline">
            {DICTATION_GAME_LIBRARY_RETRY}
          </Button>
        </div>
      ) : null}

      {!loading && (profile !== null || status === 'ready') ? (
        <Tabs
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-2"
          onValueChange={(value) => {
            if (value === 'pages' || value === 'ngos') {
              setTab(value);
            }
          }}
          value={tab}
        >
          <TabsList className="comic-shadow-sm flex h-auto! min-h-8 w-full min-w-0 justify-start rounded-lg border-2 border-foreground bg-muted/60 p-0.5">
            <TabsTrigger
              className="h-6 min-w-fit flex-1 rounded-md px-1 text-[11px] font-black"
              value="pages"
            >
              {DICTATION_GAME_LIBRARY_PAGES_TAB}
            </TabsTrigger>
            <TabsTrigger
              className="h-6 min-w-fit flex-1 rounded-md px-1 text-[11px] font-black"
              value="ngos"
            >
              {DICTATION_GAME_LIBRARY_NGOS_TAB}
            </TabsTrigger>
          </TabsList>

          <TabsContent
            className="min-h-0 overflow-y-auto pr-0.5"
            value="pages"
          >
            <div className="flex flex-col gap-2">
              {selector}
              {volume.lockedLabel !== null ? (
                <ScriptureVolumeLocked label={volume.lockedLabel} />
              ) : null}
              {pageProgress !== null ? (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                    {pageProgress.total} trang chặng + 1 trang tổng kết
                  </p>
                  <p aria-live="polite" className="shrink-0 text-xs font-black whitespace-nowrap">
                    {pageProgress.label}
                  </p>
                </div>
              ) : null}

              {emptyShelf === 'practice' ? (
                <div className="flex flex-col items-start gap-2 rounded-md border-2 border-dashed border-foreground/40 bg-secondary/30 px-3 py-2.5">
                  <p className="text-xs leading-snug font-bold">
                    {DICTATION_GAME_LIBRARY_EMPTY}
                  </p>
                  <Button
                    onClick={() => handleOpenChange(false)}
                    size="xs"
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

              <div className="grid grid-cols-2 gap-2">
                {cards.map((card) => (
                  <ShelfCard
                    card={card}
                    key={card.id}
                    onOpen={() => setReadingId(card.id)}
                  />
                ))}
              </div>
            </div>
          </TabsContent>

          <TabsContent className="min-h-0 overflow-y-auto pr-0.5" value="ngos">
            <div className="flex flex-col gap-2">
              {selector}
              {volume.lockedLabel !== null ? (
                <ScriptureVolumeLocked label={volume.lockedLabel} />
              ) : null}
              {ngoProgress !== null ? (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                    {ngoProgress.total} dòng ngộ
                  </p>
                  <p aria-live="polite" className="shrink-0 text-xs font-black whitespace-nowrap">
                    {ngoProgress.label}
                  </p>
                </div>
              ) : null}

              {ngoGroups.map((group) => (
                <section
                  aria-current={group.current ? 'step' : undefined}
                  className={cn(
                    'rounded-md border-2 px-2 py-1.5',
                    group.current
                      ? 'border-primary bg-primary/5'
                      : 'border-foreground/20 bg-card/70',
                  )}
                  key={group.chapter}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[11px] leading-tight font-black">
                      Chặng {group.chapter} · {group.chapterName}
                    </p>
                    <p className="shrink-0 text-[10px] font-black text-muted-foreground">
                      {group.openedCount}/{group.total}
                    </p>
                  </div>
                  <p className="text-[10px] leading-snug font-bold text-muted-foreground">
                    {group.theme}
                  </p>
                  {group.current ? (
                    <p className="mt-1 inline-flex rounded-sm border border-primary px-1 text-[8px] font-black tracking-[0.08em] text-primary uppercase">
                      {DICTATION_GAME_LIBRARY_CURRENT_CHAPTER}
                    </p>
                  ) : null}
                  <ul className="mt-1 flex flex-col gap-1">
                    {group.lines.map((line) => (
                      <li
                        className={cn(
                          'flex items-start gap-1.5 text-[11px] leading-snug',
                          line.opened
                            ? 'font-bold'
                            : 'font-bold text-muted-foreground',
                        )}
                        key={line.id}
                      >
                        <span className="mt-px w-4 shrink-0 text-right text-[9px] font-black text-muted-foreground tabular-nums">
                          {line.tribulation}
                        </span>
                        <span className="min-w-0 flex-1">
                          {line.text ?? DICTATION_GAME_LIBRARY_UNREAD_NGO}
                        </span>
                        {line.opened ? (
                          <Button
                            aria-label={dictationGameNgoShareLabel(
                              line.tribulation,
                            )}
                            className="-my-0.5 size-6 shrink-0 text-muted-foreground hover:text-foreground"
                            disabled={sharing}
                            onClick={() => {
                              void exportCard(
                                dictationGameShareNgoCard({
                                  volume: volume.number,
                                  tribulation: line.tribulation,
                                  chapter: group.chapter,
                                  chapterName: group.chapterName,
                                  opened: line.opened,
                                  text: line.text,
                                }),
                              );
                            }}
                            size="icon-xs"
                            title={dictationGameNgoShareLabel(line.tribulation)}
                            type="button"
                            variant="ghost"
                          >
                            <Share2 aria-hidden="true" />
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      ) : null}
    </div>
  );

  const renderHeader = (Title: ElementType, Description: ElementType) => (
    <div className="flex flex-col gap-1 pr-8">
      <span className="inline-flex w-fit -rotate-2 items-center rounded-sm border-2 border-primary px-1.5 py-0.5 text-[8px] font-black tracking-[0.1em] text-primary uppercase">
        Chỉ đọc
      </span>
      <Title className="comic-title text-2xl leading-none">
        {DICTATION_GAME_LIBRARY_TITLE}
      </Title>
      <Description className="text-xs font-bold text-muted-foreground">
        {DICTATION_GAME_LIBRARY_DESCRIPTION}
      </Description>
    </div>
  );

  const reader =
    readingPage === null || !open ? null : (
      <ScriptureReader
        narrow={narrow}
        onNavigate={setReadingId}
        onOpenChange={(next) => {
          if (!next) {
            setReadingId(null);
          }
        }}
        page={readingPage}
        pages={readerPages}
        scriptures={scriptures}
      />
    );

  if (narrow) {
    return (
      <Drawer onOpenChange={handleOpenChange} open={open} showSwipeHandle>
        <DrawerContent className="h-[92dvh] max-h-[92dvh] border-2 border-foreground bg-card text-card-foreground">
          <DrawerClose
            render={
              <Button
                aria-label="Đóng Tàng Kinh Các"
                className="absolute top-2 right-2 z-10"
                size="icon-sm"
                type="button"
                variant="ghost"
              />
            }
          >
            <X aria-hidden="true" />
          </DrawerClose>
          <div className="flex min-h-0 flex-1 flex-col gap-2 px-3 pt-3">
            {renderHeader(DrawerTitle, DrawerDescription)}
            {content}
          </div>
        </DrawerContent>
        {reader}
      </Drawer>
    );
  }

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogContent className="grid h-[85dvh] max-h-[640px] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-2 overflow-hidden border-2 border-foreground bg-card text-card-foreground shadow-[6px_6px_0_var(--foreground)] sm:max-w-lg">
        {renderHeader(DialogTitle, DialogDescription)}
        {content}
      </DialogContent>
      {reader}
    </Dialog>
  );
}

function ShelfCard({
  card,
  onOpen,
}: {
  card: DictationGameLibraryPageCard;
  onOpen: () => void;
}) {
  const chapterLabel =
    card.kind === 'chapter' ? `Chặng ${card.chapter} · ${card.chapterName}` : 'Tổng kết';
  const cardLabel = card.kind === 'chapter' ? chapterLabel : card.title;
  const accessibleLabel = card.unlocked
    ? card.kind === 'chapter'
      ? `Đọc ${chapterLabel} — ${card.title}`
      : `Đọc ${card.title}`
    : `${cardLabel} — ${card.lockedLabel}`;
  const portraitKey =
    card.kind === 'chapter'
      ? dictationGamePortraitKeyForEntityId(card.bossId)
      : null;
  const spanClass = card.kind === 'final' ? 'col-span-2' : 'col-span-1';

  const body = (
    <>
      <div className="flex items-center justify-between gap-1">
        <span className="inline-flex -rotate-2 items-center rounded-sm border border-primary px-1 text-[8px] font-black tracking-[0.08em] text-primary uppercase">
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
      </div>

      <div
        aria-hidden="true"
        className="relative mx-auto mt-1 h-12 w-12 overflow-hidden rounded-full border-2 border-foreground/40 bg-background"
      >
        {portraitKey !== null ? (
          <span className={cn('block h-full w-full', !card.unlocked && 'opacity-25 grayscale')}>
            <DictationGamePortrait portraitKey={portraitKey} />
          </span>
        ) : (
          <span className="grid h-full w-full place-items-center text-lg font-black">
            ☸
          </span>
        )}
        {!card.unlocked ? (
          <span className="absolute inset-0 grid place-items-center text-sm font-black">
            ?
          </span>
        ) : null}
      </div>

      <p className="mt-1 text-[11px] leading-tight font-black">
        {card.kind === 'chapter' ? card.chapterName : card.title}
      </p>
      <p
        className={cn(
          'text-[10px] leading-snug font-bold',
          card.unlocked ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {card.unlocked
          ? card.kind === 'chapter'
            ? card.title
            : 'Đọc trang tổng kết'
          : card.lockedLabel}
      </p>
    </>
  );

  if (!card.unlocked) {
    return (
      <div
        aria-label={accessibleLabel}
        className={cn(SHELF_CARD_CLASS, SHELF_LOCKED_CLASS, spanClass)}
        role="group"
      >
        {body}
      </div>
    );
  }

  return (
    <button
      aria-label={accessibleLabel}
      className={cn(SHELF_CARD_CLASS, SHELF_UNLOCKED_CLASS, spanClass)}
      onClick={onOpen}
      type="button"
    >
      {body}
    </button>
  );
}
