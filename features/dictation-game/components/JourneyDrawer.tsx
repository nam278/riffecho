/**
 * Hành trình drawer (v1.32, issue #124).
 *
 * The journey map from the game HUD: nine chapters in order with their boss,
 * the current position, passed vs upcoming, and the four companion beats with
 * their unlock state. It also hosts the Thỉnh Kinh summary at 81 and the
 * Xoá hành trình confirmation.
 *
 * Full-height sheet on a narrow panel, centered dialog on a wide one, using
 * the same `useNarrowPanel` split as Tàng Kinh Các. The library hand-off calls
 * the panel's existing opener before closing, so only one modal surface is
 * ever active. Base UI supplies the focus trap, Escape handling and focus
 * return; the golden Thỉnh Kinh wash is static under reduced motion.
 */

import { BookOpenText, ChevronDown, Lock, X } from 'lucide-react';
import { useId, useRef, useState, type ElementType } from 'react';
import { toast } from 'sonner';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { TierCounts } from '@/components/game/TierCounts';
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
import { useNarrowPanel } from '@/features/ai/hooks/useNarrowPanel';
import { cn } from '@/lib/utils';
import {
  createDefaultDictationGamePlay,
  type DictationGamePlay,
  type DictationGameProfile,
} from '@/lib/dictation-game';

import { dictationGamePortraitKeyForEntityId } from '../art';
import {
  DICTATION_GAME_COMPANION_FROM_START_LABEL,
  DICTATION_GAME_JOURNEY_CLOSE_LABEL,
  DICTATION_GAME_JOURNEY_COMPANIONS_LABEL,
  DICTATION_GAME_JOURNEY_COMPANION_JOINED,
  DICTATION_GAME_JOURNEY_DESCRIPTION,
  DICTATION_GAME_JOURNEY_LIBRARY_OPEN,
  DICTATION_GAME_JOURNEY_NGOS_LABEL,
  DICTATION_GAME_JOURNEY_PAGE_HELD,
  DICTATION_GAME_JOURNEY_PLAYER_LABEL,
  DICTATION_GAME_JOURNEY_STATS_LABEL,
  DICTATION_GAME_JOURNEY_TITLE,
  DICTATION_GAME_RESET_ACTION,
  DICTATION_GAME_RESET_CANCEL,
  DICTATION_GAME_RESET_CONFIRM,
  DICTATION_GAME_RESET_DESCRIPTION,
  DICTATION_GAME_RESET_TITLE,
  DICTATION_GAME_RESET_TOAST,
  dictationGameJourneyMapLabel,
  dictationGameJourneyNgoStatLabel,
  dictationGameJourneyNgoLabel,
  dictationGamePrestigeStartedLine,
} from '../copy';
import {
  dictationGameJourneyView,
  dictationGamePrestigeView,
  type DictationGameJourneyChapterView,
  type DictationGameJourneyCompanionView,
  type DictationGameJourneyPlayerView,
} from '../journey';
import { DictationGamePortrait } from './DictationGamePortrait';
import { PrestigeCard } from './PrestigeCard';

type JourneyDrawerProps = {
  open: boolean;
  /** Null until the game profile loads; the drawer stays unmounted. */
  profile: DictationGameProfile | null;
  /** Card tiers; null until loaded. */
  play: DictationGamePlay | null;
  onOpenChange: (open: boolean) => void;
  /** The panel's existing Tàng Kinh Các opener; never a forked library. */
  onOpenLibrary: () => void;
  /** The same library, on the cards of one quyển. */
  onOpenCards: (volumeNumber: number) => void;
  /** Coming back from those cards: the tier block takes the focus. */
  focusCards?: boolean;
  /** Returns false when the journey is not at 81. */
  onPrestige: () => boolean;
  onReset: () => void;
};

/** The protagonist frame changes at chapter-boundary form milestones. */
const PLAYER_FRAME_CLASS: Record<
  DictationGameJourneyPlayerView['form'],
  string
> = {
  stone: 'border-foreground/50 bg-secondary/30',
  monkey: 'border-foreground bg-card',
  sage: 'border-primary bg-primary/10 shadow-[2px_2px_0_var(--primary)]',
  pilgrim: 'border-foreground bg-card shadow-[2px_2px_0_var(--foreground)]',
  buddha:
    'border-primary bg-primary/20 shadow-[3px_3px_0_var(--primary)] ring-2 ring-primary/30',
};

const STATUS_ROW_CLASS = {
  cleared: 'border-foreground bg-card',
  survived: 'border-primary/70 bg-card',
  // No tint: muted words miss 4.5:1 on it in some skins.
  current: 'border-primary bg-card shadow-[2px_2px_0_var(--primary)]',
  upcoming: 'border-dashed border-foreground/30 bg-card/60',
} as const;

/**
 * "Đi cùng từ đầu" for Đường Tăng, "Đã gia nhập" for the other unlocked
 * companions, and the join hint while still locked.
 */
function companionStateLabel(
  companion: DictationGameJourneyCompanionView,
): string {
  if (!companion.unlocked) {
    return companion.joinLabel;
  }
  return companion.joinsAfterChapter <= 0
    ? DICTATION_GAME_COMPANION_FROM_START_LABEL
    : DICTATION_GAME_JOURNEY_COMPANION_JOINED;
}

export function JourneyDrawer({
  open,
  profile,
  play,
  onOpenChange,
  onOpenLibrary,
  onOpenCards,
  focusCards = false,
  onPrestige,
  onReset,
}: JourneyDrawerProps) {
  const narrow = useNarrowPanel();
  const cardsRef = useRef<HTMLButtonElement>(null);
  const initialFocus = focusCards ? cardsRef : undefined;

  if (profile === null) {
    return null;
  }

  const view = dictationGameJourneyView(profile);
  const prestige = dictationGamePrestigeView(profile);

  const handleOpenLibrary = () => {
    onOpenChange(false);
    onOpenLibrary();
  };

  const handleOpenCards = (volumeNumber: number) => {
    onOpenChange(false);
    onOpenCards(volumeNumber);
  };

  const handlePrestige = () => {
    if (!prestige.eligible) {
      return;
    }
    if (onPrestige()) {
      onOpenChange(false);
      toast.success(dictationGamePrestigeStartedLine(prestige));
    }
  };

  const handleReset = () => {
    onReset();
    onOpenChange(false);
    toast.success(DICTATION_GAME_RESET_TOAST);
  };

  const renderHeader = (Title: ElementType, Description: ElementType) => (
    <div className="flex flex-col gap-1 pr-8">
      <span className="inline-flex w-fit -rotate-2 items-center rounded-sm border-2 border-primary px-1.5 py-0.5 text-[11px] font-black tracking-[0.1em] text-primary uppercase">
        Tây Du Ký
      </span>
      <Title className="comic-title text-2xl leading-none">
        {DICTATION_GAME_JOURNEY_TITLE}
      </Title>
      <Description className="text-xs font-bold text-muted-foreground">
        {view.progressLabel} · {view.runLabel}
      </Description>
    </div>
  );

  const content = (
    <div className="flex flex-col gap-2">
      <section
        aria-label={DICTATION_GAME_JOURNEY_STATS_LABEL}
        className="grid grid-cols-3 gap-1 rounded-md border-2 border-foreground/20 bg-secondary/30 px-1.5 py-1"
      >
        <Stat label="Cấp" value={String(view.level)} />
        <Stat
          label="XP"
          value={
            view.maxLevel ? 'Tối đa' : `${view.xp}/${view.xpToNextLevel}`
          }
        />
        <Stat label="Chuỗi" value={String(view.streak)} />
        <div className="col-span-3 border-t-2 border-foreground/20 pt-1">
          <TierCounts
            buttonRef={cardsRef}
            heldNgoIds={profile.journey.ngos}
            label={dictationGameJourneyNgoStatLabel(view.volumeNumber)}
            onOpen={handleOpenCards}
            play={play ?? createDefaultDictationGamePlay()}
            value={`${view.ngosOpened}/${view.totalNgos}`}
            volumeNumber={view.volumeNumber}
          />
        </div>
      </section>

      <section
        aria-label={DICTATION_GAME_JOURNEY_PLAYER_LABEL}
        className={cn(
          'flex items-center gap-2 rounded-md border-2 px-2 py-1.5',
          PLAYER_FRAME_CLASS[view.player.form],
        )}
        data-form={view.player.form}
      >
        <span
          aria-hidden="true"
          className="size-10 shrink-0 overflow-hidden rounded-full border-2 border-foreground bg-background"
        >
          <DictationGamePortrait portraitKey="te-thien" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] leading-none font-black tracking-[0.1em] text-primary uppercase">
            {DICTATION_GAME_JOURNEY_PLAYER_LABEL}
          </p>
          <p className="mt-0.5 truncate text-xs leading-tight font-black">
            {view.player.name}
          </p>
          <p className="truncate text-[11px] leading-tight font-bold text-muted-foreground">
            {view.player.formLabel}
          </p>
          <p className="text-[11px] leading-tight font-bold">
            {view.player.stateLabel}
          </p>
        </div>
      </section>

      <p className="text-[11px] leading-snug font-black">{view.volumeName}</p>

      <ol
        aria-label={dictationGameJourneyMapLabel(view.volumeNumber)}
        className="-mt-1 flex flex-col gap-1.5"
      >
        {view.chapters.map((chapter) => (
          <JourneyChapterRow chapter={chapter} key={chapter.number} />
        ))}
      </ol>

      {view.recentNgos.length > 0 ? (
        <section
          aria-label={DICTATION_GAME_JOURNEY_NGOS_LABEL}
          className="flex flex-col gap-1"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="text-[11px] font-black tracking-[0.08em] uppercase">
              {DICTATION_GAME_JOURNEY_NGOS_LABEL}
            </h4>
            <p className="text-[11px] font-black text-muted-foreground">
              {view.ngosOpened}/{view.totalNgos}
            </p>
          </div>
          <ul className="flex flex-col gap-1">
            {view.recentNgos.map((ngo) => (
              <li
                className="rounded-md border-2 border-foreground/20 bg-card px-2 py-1"
                key={ngo.id}
              >
                <p className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                  {dictationGameJourneyNgoLabel(ngo.tribulation, ngo.volumeNumber)}
                </p>
                <p className="text-[11px] leading-snug font-bold" lang="vi">
                  {ngo.text}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section
        aria-label={DICTATION_GAME_JOURNEY_COMPANIONS_LABEL}
        className="flex flex-col gap-1"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h4 className="text-[11px] font-black tracking-[0.08em] uppercase">
            {DICTATION_GAME_JOURNEY_COMPANIONS_LABEL}
          </h4>
          <p className="text-[11px] font-black text-muted-foreground">
            {view.companions.filter((companion) => companion.unlocked).length}/
            {view.companions.length}
          </p>
        </div>
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          {view.companionsHint}
        </p>
        <ul className="grid grid-cols-2 gap-1.5">
          {view.companions.map((companion) => (
            <CompanionCard companion={companion} key={companion.id} />
          ))}
        </ul>
      </section>

      {prestige.eligible ? (
        <PrestigeCard
          onPrestige={handlePrestige}
          prestige={prestige}
        />
      ) : null}
    </div>
  );

  const footer = (
    <div className="mt-auto flex shrink-0 flex-col gap-1.5 border-t-2 border-foreground/10 pt-2">
      <Button
        className="w-full"
        onClick={handleOpenLibrary}
        size="sm"
        type="button"
        variant="outline"
      >
        <BookOpenText aria-hidden="true" />
        {DICTATION_GAME_JOURNEY_LIBRARY_OPEN}
      </Button>

      <AlertDialog>
        <AlertDialogTrigger
          render={
            <Button
              className="w-full text-destructive"
              size="sm"
              type="button"
              variant="ghost"
            />
          }
        >
          {DICTATION_GAME_RESET_ACTION}
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{DICTATION_GAME_RESET_TITLE}</AlertDialogTitle>
            <AlertDialogDescription>
              {DICTATION_GAME_RESET_DESCRIPTION}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {DICTATION_GAME_RESET_CANCEL}
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground"
              onClick={handleReset}
            >
              {DICTATION_GAME_RESET_CONFIRM}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );

  if (narrow) {
    return (
      <Drawer onOpenChange={onOpenChange} open={open} showSwipeHandle>
        <DrawerContent
          className="h-[92dvh] max-h-[92dvh] border-2 border-foreground bg-card text-card-foreground"
          initialFocus={initialFocus}
        >
          <DrawerClose
            render={
              <Button
                aria-label={DICTATION_GAME_JOURNEY_CLOSE_LABEL}
                className="absolute top-2 right-2 z-10"
                size="icon-sm"
                type="button"
                variant="ghost"
              />
            }
          >
            <X aria-hidden="true" />
          </DrawerClose>
          <div className="flex min-h-0 flex-1 flex-col gap-2 px-3 pt-3 pb-3">
            {renderHeader(DrawerTitle, DrawerDescription)}
            <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
              {content}
            </div>
            {footer}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className="grid h-[85dvh] max-h-[640px] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] gap-2 overflow-hidden border-2 border-foreground bg-card text-card-foreground shadow-[6px_6px_0_var(--foreground)] sm:max-w-lg"
        initialFocus={initialFocus}
      >
        {renderHeader(DialogTitle, DialogDescription)}
        <div className="min-h-0 overflow-y-auto pr-0.5">{content}</div>
        {footer}
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center text-center">
      <span className="text-[11px] font-black tracking-[0.08em] uppercase">
        {label}
      </span>
      <span className="w-full truncate text-[11px] leading-tight font-black tabular-nums">
        {value}
      </span>
    </div>
  );
}

/** A chapter not reached yet is one row until the learner opens it. */
function JourneyChapterRow({
  chapter,
}: {
  chapter: DictationGameJourneyChapterView;
}) {
  const upcoming = chapter.status === 'upcoming';
  const current = chapter.status === 'current';
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const head = (
    <>
      <span className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-foreground bg-background text-[11px] font-black">
        {chapter.number}
      </span>
      <span
        className={cn(
          'min-w-0 flex-1 truncate text-[11px] leading-tight font-black',
          upcoming && 'text-muted-foreground',
        )}
      >
        Chặng {chapter.number} · {chapter.name}
      </span>
      {chapter.scriptureOpened ? (
        <BookOpenText
          aria-label={DICTATION_GAME_JOURNEY_PAGE_HELD}
          className="size-3.5 shrink-0 text-primary"
          role="img"
        />
      ) : null}
      {upcoming ? (
        <Lock
          aria-label={chapter.statusLabel}
          className="size-3.5 shrink-0 text-muted-foreground"
          role="img"
        />
      ) : null}
      <span className="shrink-0 text-[11px] font-black text-muted-foreground tabular-nums">
        {chapter.completedTribulations}/{chapter.totalTribulations}
      </span>
    </>
  );

  return (
    <li
      aria-current={current ? 'step' : undefined}
      className={cn(
        'rounded-md border-2 px-2 py-1.5',
        STATUS_ROW_CLASS[chapter.status],
      )}
    >
      {upcoming ? (
        <button
          aria-controls={open ? detailsId : undefined}
          aria-expanded={open}
          className="flex min-h-7 w-full items-center gap-1.5 rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          onClick={() => setOpen((shown) => !shown)}
          type="button"
        >
          {head}
          <ChevronDown
            aria-hidden="true"
            className={cn('size-3.5 shrink-0', open && 'rotate-180')}
          />
        </button>
      ) : (
        <div className="flex items-center gap-1.5">{head}</div>
      )}

      {!upcoming || open ? (
        <div id={detailsId}>
          <p className="mt-0.5 text-[11px] leading-snug font-bold text-muted-foreground">
            {chapter.theme}
          </p>

          <div className="mt-1 flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn(
                'size-7 shrink-0 overflow-hidden rounded-full border-2 border-foreground/50 bg-background',
                upcoming && 'opacity-50 grayscale',
              )}
            >
              <DictationGamePortrait
                portraitKey={dictationGamePortraitKeyForEntityId(
                  chapter.boss.id,
                )}
              />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[11px] leading-tight font-black">
                {chapter.boss.name}
              </p>
              <p className="truncate text-[11px] leading-tight text-muted-foreground">
                {chapter.boss.title}
              </p>
            </div>
          </div>

          {/* Ink on the current row: primary text misses 4.5:1 on the card
              in Băng từ and Phòng thu light. Its border says "current". */}
          <p className="mt-1 text-[11px] leading-snug font-bold">
            {chapter.statusLabel}
          </p>

          {chapter.scriptureOpened && chapter.status !== 'cleared' ? (
            <p
              className={cn(
                'text-[11px] leading-snug font-bold',
                !current && 'text-primary',
              )}
            >
              {DICTATION_GAME_JOURNEY_PAGE_HELD}
            </p>
          ) : null}

          {chapter.companion !== null ? (
            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              {chapter.companion.name} ·{' '}
              {companionStateLabel(chapter.companion)}
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function CompanionCard({
  companion,
}: {
  companion: DictationGameJourneyCompanionView;
}) {
  return (
    <li
      className={cn(
        'rounded-md border-2 px-1.5 py-1.5',
        companion.unlocked
          ? 'border-foreground bg-card'
          : 'border-dashed border-foreground/30 bg-card/50 text-muted-foreground',
      )}
    >
      <div className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className={cn(
            'size-8 shrink-0 overflow-hidden rounded-full border-2 border-foreground/50 bg-background',
            !companion.unlocked && 'opacity-40 grayscale',
          )}
        >
          <DictationGamePortrait
            portraitKey={dictationGamePortraitKeyForEntityId(companion.id)}
          />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[11px] leading-tight font-black">
            {companion.name}
          </p>
          <p className="truncate text-[11px] leading-tight">
            {companion.title}
          </p>
        </div>
        {!companion.unlocked ? (
          <Lock aria-hidden="true" className="ml-auto size-3 shrink-0" />
        ) : null}
      </div>
      <p className="mt-1 text-[11px] leading-snug font-bold">
        {companionStateLabel(companion)}
      </p>
      <p className="text-[11px] leading-snug">{companion.beat}</p>
    </li>
  );
}
