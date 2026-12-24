/**
 * The two large moments of the battle panel (ticket H2), shared by both apps:
 * a card opened by a tap, and the full-screen page a fallen boss leaves.
 */

import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import type { DictationGameTier } from '@/lib/dictation-game';
import { cn } from '@/lib/utils';

import './battle.css';
import { BATTLE_TIER_FRAMES, BATTLE_TIER_MARKS } from './BattlePanel';
import {
  BATTLE_DEFEATED_STAMP,
  type BattleCardView,
  type BattlePageView,
} from './battle-view';

/** What a tier adds to the large card: the tint of its small card, laid over
 *  an opaque surface, and the colours of its medal. */
const TIER_LARGE: Record<DictationGameTier, { tint: string; medal: string }> = {
  common: { tint: '', medal: 'bg-card text-card-foreground' },
  rare: {
    tint: 'bg-linear-to-b from-accent/25 to-accent/25',
    medal: 'bg-accent text-accent-foreground',
  },
  epic: {
    tint: 'bg-linear-to-b from-secondary/30 to-secondary/30',
    medal: 'bg-secondary text-secondary-foreground',
  },
};

export function BattleCardDialog({
  card,
  onClose,
  children,
}: {
  /** Null keeps it closed. */
  card: BattleCardView | null;
  onClose: () => void;
  /** Actions above Đóng (the collection's share). */
  children?: ReactNode;
}) {
  const Mark = card === null ? null : BATTLE_TIER_MARKS[card.tier];
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open={card !== null}
    >
      {/* The dialog is the card: the small card's frame, and its tint over an
          opaque surface. */}
      <DialogContent
        className={cn(
          'riff-game-page max-h-[calc(100dvh-2rem)] gap-3 overflow-y-auto p-4 text-center',
          card !== null && BATTLE_TIER_FRAMES[card.tier],
          'bg-popover',
          card !== null && TIER_LARGE[card.tier].tint,
        )}
        data-testid="battle-card-dialog"
        data-tier={card?.tier}
        showCloseButton={false}
      >
        {card !== null && Mark !== null ? (
          <>
            <span
              aria-hidden="true"
              className={cn(
                'riff-game__medal mx-auto flex size-16 items-center justify-center rounded-full border-2 border-foreground',
                TIER_LARGE[card.tier].medal,
              )}
              data-testid="battle-medal"
              data-tier={card.tier}
            >
              <Mark
                className={cn(
                  'size-8',
                  card.tier !== 'common' && 'fill-current',
                )}
              />
            </span>
            <DialogTitle className="text-2xl leading-none font-black">
              Thẻ {card.tierName}
            </DialogTitle>
            <DialogDescription className="-mt-1 text-xs font-bold text-popover-foreground">
              {card.changeName === null
                ? card.place
                : `${card.changeName} · ${card.place}`}
            </DialogDescription>
            <p className="border-t-2 border-dashed border-foreground/30 pt-3 text-lg leading-snug font-bold">
              {card.text}
            </p>
            {children}
            <Button className="min-h-11" onClick={onClose} type="button">
              Đóng
            </Button>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** A tap this soon after the page opens was meant for what it covered. */
const PAGE_TAP_GUARD_MS = 400;

export function BattlePageDialog({
  page,
  portrait,
  onClose,
  children,
}: {
  /** Null keeps it closed. */
  page: BattlePageView | null;
  /** The fallen boss. */
  portrait: ReactNode;
  onClose: () => void;
  /** Extra cards of the app under the page (the extension's Thỉnh Kinh). */
  children?: ReactNode;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const openedAt = useRef(0);
  const open = page !== null;
  useEffect(() => {
    if (open) openedAt.current = Date.now();
  }, [open]);

  const tooEarly = () => Date.now() - openedAt.current < PAGE_TAP_GUARD_MS;

  // A tap anywhere closes, except on something of its own to press, a tap too
  // early to be meant, or the end of a text selection.
  const handleTap = (event: MouseEvent<HTMLDivElement>) => {
    if (
      (event.target as Element).closest('button, a, input') !== null ||
      tooEarly() ||
      window.getSelection()?.isCollapsed === false
    ) {
      return;
    }
    onClose();
  };

  // Đóng is only held against such a tap (`detail` counts pointer presses):
  // Enter, Space, Escape and back are never held up.
  const handleClose = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.detail > 0 && tooEarly()) return;
    onClose();
  };

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open={page !== null}
    >
      <DialogContent
        className="riff-game-page top-0 left-0 flex h-dvh max-h-none w-screen max-w-none translate-x-0 translate-y-0 flex-col items-center gap-0 overflow-x-hidden overflow-y-auto rounded-none bg-accent p-0 text-center text-accent-foreground ring-0 sm:max-w-none"
        data-testid="battle-page"
        // The title, not a button further down: the page opens at its top and
        // Enter or Page Down act on it, not on what it covers.
        initialFocus={titleRef}
        onClick={handleTap}
        showCloseButton={false}
      >
        {page !== null ? (
          <div className="mx-auto flex w-full max-w-md flex-col items-center gap-2 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <DialogTitle
              className="font-display text-5xl leading-none tracking-wide uppercase outline-none"
              render={<h2 ref={titleRef} tabIndex={-1} />}
            >
              {page.heading}
            </DialogTitle>
            {page.bossId !== null ? (
              <BeatenBoss portrait={portrait} />
            ) : null}
            {page.bossLine !== null ? (
              <p className="text-base font-black">{page.bossLine}</p>
            ) : null}
            <article className="comic-panel w-full rounded-xl border-2 border-foreground bg-card p-4 text-card-foreground">
              <p className="text-[11px] font-black tracking-wide text-card-foreground uppercase">
                {page.stamp}
              </p>
              <h3 className="mt-1 text-2xl leading-tight font-black">
                {page.title}
              </h3>
              <DialogDescription className="mt-2 text-sm font-black text-card-foreground">
                {page.moral}
              </DialogDescription>
              <div className="mt-3 flex flex-col gap-2 border-t-2 border-dashed border-foreground/30 pt-3 text-left text-sm leading-relaxed font-medium">
                {page.paragraphs.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            </article>
            {children}
            <div className="sticky bottom-0 -mx-5 flex flex-col items-center gap-1 self-stretch border-t-2 border-foreground/25 bg-accent px-5 pt-2 pb-2">
              {page.gain !== null ? (
                <p className="text-lg font-black tabular-nums">{page.gain}</p>
              ) : null}
              <Button
                className="min-h-11 w-full"
                onClick={handleClose}
                type="button"
                variant="secondary"
              >
                Đóng
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** The fallen boss as the panel leaves a beaten foe: grey under its stamp. */
function BeatenBoss({ portrait }: { portrait: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="relative shrink-0"
      data-outcome="defeated"
    >
      <span className="riff-game__foe block size-32 overflow-hidden rounded-full border-4 border-foreground bg-background">
        {portrait}
      </span>
      <span
        className="riff-game__stamp absolute bottom-0 left-1/2 -translate-x-1/2 rounded-md border-2 border-foreground bg-card px-2 font-display text-3xl leading-9 whitespace-nowrap text-card-foreground"
        data-testid="battle-stamp"
      >
        {BATTLE_DEFEATED_STAMP}
      </span>
    </div>
  );
}
