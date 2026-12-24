/**
 * The ngộ lines as a card collection (ticket H3), shared by the extension and
 * the mobile app: nine cards a chapter, face up with its tier or face down
 * with its number. A chapter with nothing to see yet is one row until opened,
 * so only what is shown is mounted.
 */

import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';

import type { DictationGameTier } from '@/lib/dictation-game';
import { cn } from '@/lib/utils';

import './battle.css';
import { BATTLE_TIER_FRAMES, BATTLE_TIER_MARKS } from './BattlePanel';
import { BATTLE_TIER_NAMES } from './battle-view';

export type NgoCardLine = {
  id: string;
  tribulation: number;
  opened: boolean;
  /** Null while locked. */
  text: string | null;
  tier: DictationGameTier | null;
};

export type NgoCardChapter = {
  chapter: number;
  chapterName: string;
  theme: string;
  /** Holds the next tribulation of the run. */
  current: boolean;
  openedCount: number;
  total: number;
  lines: readonly NgoCardLine[];
};

/** Where the quyển stands: in play, walked already, or not reached. */
export type NgoCardRun = 'now' | 'past' | 'later';

const EMPTY_HINT = 'Chưa có thẻ nào. Qua một kiếp nạn để lật thẻ đầu tiên.';
const EMPTY_HINT_LATER_QUYEN =
  'Quyển này chưa có thẻ nào. Qua một kiếp nạn để lật thẻ đầu tiên.';

const GONE = 'quyển này đã qua, không nhận được nữa';

function lockedReason(run: NgoCardRun, tribulation: number): string {
  if (run === 'past') return GONE;
  if (run === 'later') return 'chưa tới quyển này';
  return `qua kiếp nạn ${tribulation} của quyển này để nhận`;
}

export type NgoCardGridProps = {
  chapters: readonly NgoCardChapter[];
  run: NgoCardRun;
  volumeNumber: number;
  currentLabel: string;
  /** The level under the screen's own title. */
  headingLevel: 'h2' | 'h3';
  onOpen: (line: NgoCardLine, chapter: NgoCardChapter) => void;
};

export function NgoCardGrid({
  chapters,
  run,
  volumeNumber,
  currentLabel,
  headingLevel,
  onOpen,
}: NgoCardGridProps) {
  // What the learner opened or closed; the rest follows the collection.
  const [picked, setPicked] = useState<Record<number, boolean>>({});
  const shown = (chapter: NgoCardChapter) =>
    chapter.current || chapter.openedCount > 0;
  const fallback = chapters.some(shown) ? null : chapters[0]?.chapter;

  return (
    <div className="flex flex-col gap-2">
      {run === 'now' && chapters.every((entry) => entry.openedCount === 0) ? (
        <p className="rounded-md border-2 border-dashed border-foreground/40 bg-secondary/30 px-3 py-2 text-xs leading-snug font-bold">
          {volumeNumber > 1 ? EMPTY_HINT_LATER_QUYEN : EMPTY_HINT}
        </p>
      ) : null}
      {run === 'past' &&
      chapters.some((entry) => entry.openedCount < entry.total) ? (
        <p className="px-1 text-[11px] leading-snug font-bold">
          {`Thẻ chưa mở: ${GONE}.`}
        </p>
      ) : null}
      {chapters.map((chapter) => (
        <Chapter
          chapter={chapter}
          currentLabel={currentLabel}
          headingLevel={headingLevel}
          key={chapter.chapter}
          onOpen={onOpen}
          onToggle={(open) =>
            setPicked((now) => ({ ...now, [chapter.chapter]: open }))
          }
          open={
            picked[chapter.chapter] ??
            (shown(chapter) || chapter.chapter === fallback)
          }
          run={run}
        />
      ))}
    </div>
  );
}

function Chapter({
  chapter,
  open,
  run,
  currentLabel,
  headingLevel: Heading,
  onToggle,
  onOpen,
}: {
  chapter: NgoCardChapter;
  open: boolean;
  onToggle: (open: boolean) => void;
} & Omit<NgoCardGridProps, 'chapters' | 'volumeNumber'>) {
  const body = useId();
  return (
    <section
      aria-current={chapter.current ? 'step' : undefined}
      className={cn(
        'rounded-lg border-2 px-1.5',
        chapter.current
          ? 'border-primary bg-primary/5'
          : 'border-foreground/20 bg-card/70',
      )}
    >
      <Heading>
        <button
          aria-controls={open ? body : undefined}
          aria-expanded={open}
          className="flex min-h-11 w-full items-center gap-1.5 rounded-md px-1 text-left text-xs leading-tight font-black outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          onClick={() => onToggle(!open)}
          type="button"
        >
          <span className="min-w-0 flex-1">
            Chặng {chapter.chapter} · {chapter.chapterName} ·{' '}
            <span className="whitespace-nowrap tabular-nums">
              {chapter.openedCount}/{chapter.total}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn('size-4 shrink-0', open && 'rotate-180')}
          />
        </button>
      </Heading>
      {open ? (
        <div className="flex flex-col gap-1.5 pb-1.5" id={body}>
          {/* Muted text misses 4.5:1 on the walked chapter's tint. */}
          <p
            className={cn(
              'px-1 text-[11px] leading-snug font-bold',
              chapter.current ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            {chapter.theme}
          </p>
          {chapter.current ? (
            <p className="mx-1 w-fit rounded-sm border border-primary px-1 text-[11px] leading-4 font-black text-foreground">
              {currentLabel}
            </p>
          ) : null}
          <ul className="grid grid-cols-3 gap-1.5">
            {chapter.lines.map((line) => (
              <li className="min-w-0" key={line.id}>
                {line.tier !== null && line.text !== null ? (
                  <CardFace
                    number={line.tribulation}
                    onOpen={() => onOpen(line, chapter)}
                    text={line.text}
                    tier={line.tier}
                  />
                ) : (
                  <CardBack
                    number={line.tribulation}
                    reason={lockedReason(run, line.tribulation)}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function CardFace({
  tier,
  number,
  text,
  onOpen,
}: {
  tier: DictationGameTier;
  number: number;
  text: string;
  onOpen: () => void;
}) {
  const Mark = BATTLE_TIER_MARKS[tier];
  const name = BATTLE_TIER_NAMES[tier];
  return (
    <button
      aria-label={`Xem thẻ ${name} #${number}: ${text}`}
      className={cn(
        'flex h-full min-h-28 w-full flex-col gap-1 overflow-hidden rounded-lg p-1.5 text-left text-card-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-px',
        BATTLE_TIER_FRAMES[tier],
      )}
      data-tier={tier}
      onClick={onOpen}
      type="button"
    >
      <span className="flex items-center justify-between gap-1 text-[11px] leading-3 font-black tabular-nums">
        <span>#{number}</span>
        <Mark
          aria-hidden="true"
          className={cn('size-3.5 shrink-0', tier !== 'common' && 'fill-current')}
        />
      </span>
      <span
        className="line-clamp-4 text-[11px] leading-[14px] font-bold break-words"
        lang="vi"
      >
        {text}
      </span>
      <span className="mt-auto text-[11px] leading-3 font-black">{name}</span>
    </button>
  );
}

function CardBack({ number, reason }: { number: number; reason: string }) {
  return (
    <div className="riff-card-back flex h-full min-h-28 items-center justify-center rounded-lg border-2 border-dashed border-foreground/40 bg-muted">
      <span
        aria-hidden="true"
        className="flex size-10 items-center justify-center rounded-full border-2 border-foreground/50 bg-card font-display text-lg leading-none text-card-foreground tabular-nums"
      >
        {number}
      </span>
      <span className="sr-only">
        Thẻ #{number} chưa mở: {reason}
      </span>
    </div>
  );
}
