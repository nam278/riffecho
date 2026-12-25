/**
 * The phrase and grammar cards of a lesson, the same in both apps. One frame a
 * card, the English line biggest; `touch` gives the actions 44pt targets.
 */
import { Check, Copy, Mic, Play, Square } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatTime } from '@/lib/format';
import type { LessonGrammar, LessonPhrase } from '@/lib/lesson';
import { cn } from '@/lib/utils';

export type LessonSize = 'compact' | 'touch';

/** A card action: quiet, so the card stays the only frame. */
function Action({
  size,
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, 'size'> & { size: LessonSize }) {
  return (
    <Button
      className={cn(
        'font-black',
        size === 'touch'
          ? 'h-auto min-h-11 gap-1.5 px-3 text-[13px]'
          : 'h-7 gap-1 px-1.5 text-[11px]',
        className,
      )}
      size="sm"
      type="button"
      variant="ghost"
      {...props}
    />
  );
}

type PlayProps = {
  startMs: number;
  playing: boolean;
  disabled: boolean;
  size: LessonSize;
  onPlay: () => void;
};

/** One pass of the sentence; the same tap stops it. */
function PlayAction({ startMs, playing, disabled, size, onPlay }: PlayProps) {
  return (
    <Action disabled={disabled} onClick={onPlay} size={size}>
      {playing ? (
        <Square aria-hidden="true" className="fill-current" />
      ) : (
        <Play aria-hidden="true" className="fill-current" />
      )}
      {playing ? 'Dừng' : 'Nghe'}{' '}
      <span className="font-mono tabular-nums">
        {formatTime(startMs / 1000)}
      </span>
    </Action>
  );
}

function Frame({
  isNew,
  heading,
  children,
}: {
  isNew: boolean;
  heading: ReactNode;
  children: ReactNode;
}) {
  return (
    <article
      className="rounded-lg border-2 border-foreground/25 bg-card px-2.5 py-2 select-text"
      data-lesson-new={isNew ? '' : undefined}
      tabIndex={-1}
    >
      <div className="flex items-start justify-between gap-2">
        {heading}
        {isNew ? (
          <Badge
            className="shrink-0 border-foreground font-black select-none"
            variant="secondary"
          >
            mới
          </Badge>
        ) : null}
      </div>
      {children}
    </article>
  );
}

/** Captions often start mid-sentence; a name like iPhone stays as it is. */
export const capitalised = (text: string) =>
  text.replace(
    /^([^\p{L}\p{N}]*)(\p{Ll})(?!\p{Lu})/u,
    (_, lead: string, first: string) => lead + first.toUpperCase(),
  );

const ENGLISH = 'min-w-0 text-base leading-snug font-black break-words';
const ACTIONS = '-mx-1 mt-1 flex flex-wrap items-center gap-x-1 select-none';

export function PhraseCard({
  phrase,
  isNew,
  playing,
  playDisabled,
  copied,
  size,
  onPlay,
  onPractise,
  onCopy,
}: {
  phrase: LessonPhrase;
  isNew: boolean;
  playing: boolean;
  playDisabled: boolean;
  copied: boolean;
  size: LessonSize;
  onPlay: () => void;
  /** Absent without captions: Luyện has no sentence to open. */
  onPractise?: () => void;
  onCopy: (near: HTMLElement) => void;
}) {
  return (
    <Frame
      heading={
        <p className={ENGLISH} data-lookup-text="">
          {capitalised(phrase.en)}
        </p>
      }
      isNew={isNew}
    >
      <p
        className="mt-1 text-[13px] leading-snug font-medium italic"
        lang="vi"
      >
        {phrase.vi}
      </p>
      <p
        className="mt-0.5 text-[11px] leading-snug font-bold text-muted-foreground"
        lang="vi"
      >
        {phrase.use}
      </p>
      <div className={ACTIONS}>
        <PlayAction
          disabled={playDisabled}
          onPlay={onPlay}
          playing={playing}
          size={size}
          startMs={phrase.startMs}
        />
        {onPractise ? (
          <Action onClick={onPractise} size={size}>
            <Mic aria-hidden="true" />
            Luyện nói
          </Action>
        ) : null}
        <Action onClick={(event) => onCopy(event.currentTarget)} size={size}>
          {copied ? (
            <Check aria-hidden="true" />
          ) : (
            <Copy aria-hidden="true" />
          )}
          {copied ? 'Đã chép' : 'Chép'}
        </Action>
      </div>
    </Frame>
  );
}

export function GrammarCard({
  grammar,
  isNew,
  playing,
  playDisabled,
  size,
  onPlay,
}: {
  grammar: LessonGrammar;
  isNew: boolean;
  playing: boolean;
  playDisabled: boolean;
  size: LessonSize;
  onPlay: () => void;
}) {
  return (
    <Frame
      heading={
        <h3 className="min-w-0 text-sm leading-snug font-black break-words">
          {grammar.pattern}
        </h3>
      }
      isNew={isNew}
    >
      <p className="mt-1 text-[13px] leading-snug font-bold" lang="vi">
        {grammar.vi}
      </p>
      <blockquote className="mt-1.5 border-l-4 border-primary pl-2">
        <p className={ENGLISH} data-lookup-text="">
          {capitalised(grammar.quote)}
        </p>
      </blockquote>
      <p className="mt-1.5 text-[11px] font-black text-muted-foreground uppercase select-none">
        Ví dụ khác
      </p>
      <p className="text-sm leading-snug font-bold" data-lookup-text="">
        {capitalised(grammar.example)}
      </p>
      <div className={ACTIONS}>
        <PlayAction
          disabled={playDisabled}
          onPlay={onPlay}
          playing={playing}
          size={size}
          startMs={grammar.startMs}
        />
      </div>
    </Frame>
  );
}
