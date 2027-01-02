/**
 * Video/history rows (mobile spec §6.2/§6.10): one border only. The
 * container draws it; the tap surface inside adds none (`.btn-press` would
 * give it a second border and shadow in every skin) and shows focus and
 * press with an outline and a fill instead.
 */
export const ROW_CARD =
  'comic-panel min-w-0 overflow-hidden border-2 border-foreground bg-card text-card-foreground';

export const ROW_TAP =
  'flex min-h-11 w-full min-w-0 flex-1 items-center gap-3 p-2 text-left transition-colors focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-ring active:bg-muted motion-reduce:transition-none aria-disabled:active:bg-transparent';

/** Quiet 44pt icon button (pin/delete) in a row's action column. */
export const ROW_ACTION =
  'min-h-11 min-w-11 shrink-0 px-0 text-muted-foreground';

/** Quiet delete icon beside a row; the confirm step stays destructive. */
export const ROW_DELETE = `mr-1 ${ROW_ACTION}`;
