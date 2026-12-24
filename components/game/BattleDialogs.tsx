/**
 * The two large moments of the battle panel (ticket H2), shared by both apps:
 * a card opened by a tap, and the full-screen page a fallen boss leaves.
 */

import type { MouseEvent, ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

import './battle.css';
import { BATTLE_TIER_FRAMES, BATTLE_TIER_MARKS } from './BattlePanel';
import type { BattleCardView, BattlePageView } from './battle-view';

export function BattleCardDialog({
  card,
  onClose,
}: {
  /** Null keeps it closed. */
  card: BattleCardView | null;
  onClose: () => void;
}) {
  const Mark = card === null ? null : BATTLE_TIER_MARKS[card.tier];
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open={card !== null}
    >
      <DialogContent
        className={cn(
          'riff-game-page gap-3 p-4 text-center',
          card !== null && BATTLE_TIER_FRAMES[card.tier],
          'bg-popover',
        )}
        data-testid="battle-card-dialog"
        showCloseButton={false}
      >
        {card !== null && Mark !== null ? (
          <>
            <DialogTitle className="flex items-center justify-center gap-1.5 text-lg font-black">
              <Mark aria-hidden="true" className="size-5" />
              Thẻ {card.tierName}
            </DialogTitle>
            <p className="text-lg leading-snug font-bold">{card.text}</p>
            <DialogDescription className="text-xs font-bold text-muted-foreground">
              {card.changeName} · {card.place}
            </DialogDescription>
            <Button className="min-h-11" onClick={onClose} type="button">
              Đóng
            </Button>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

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
  // A tap anywhere closes, except on something of its own to press.
  const handleTap = (event: MouseEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest('button, a, input') === null) {
      onClose();
    }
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
        // Focus the page, not a button further down: it opens at its title.
        initialFocus={false}
        onClick={handleTap}
        showCloseButton={false}
      >
        {page !== null ? (
          <div className="mx-auto flex w-full max-w-md flex-col items-center gap-2 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <DialogTitle className="font-display text-5xl leading-none tracking-wide uppercase">
              {page.heading}
            </DialogTitle>
            <span
              aria-hidden="true"
              className="riff-game__trophy block size-32 shrink-0 overflow-hidden rounded-full border-4 border-foreground bg-background"
            >
              {portrait}
            </span>
            {page.bossLine !== null ? (
              <p className="text-base font-black">{page.bossLine}</p>
            ) : null}
            <article className="comic-panel w-full rounded-xl border-2 border-foreground bg-card p-4 text-card-foreground">
              <p className="text-[11px] font-black tracking-wide text-primary uppercase">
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
                onClick={onClose}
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
