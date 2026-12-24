/**
 * **Học tiếp** over a studied playlist (mobile spec §6.2, owner 2026-12-24):
 * back to the saved video and sentence, from what is stored, so it is there
 * before the list is and when the list cannot load.
 */
import { Loader2, Play } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

export function PlaylistResumeBar({
  position,
  place,
  opening,
  inert,
  error,
  onResume,
}: {
  /** The video's place in the list, 1 = first; null when unknown. */
  position: number | null;
  /** The saved sentence and mode, as far as they are known. */
  place: string;
  opening: boolean;
  inert: boolean;
  error: string | null;
  onResume: () => void;
}) {
  return (
    // Covers the rows that scroll under it: `-top-4` takes back the page's
    // `pt-4`, and `pr-2` the hard shadow a row draws past its right edge.
    <div
      className="sticky -top-4 z-10 -mr-2 flex flex-col gap-1 bg-background py-2 pr-2"
      data-resume=""
    >
      {/* `aria-disabled`, not `disabled`: the focus stays while opening. */}
      <Button
        aria-busy={opening || undefined}
        aria-disabled={inert || undefined}
        className="min-h-12 w-full rounded-xl text-base font-black"
        onClick={onResume}
        type="button"
      >
        {opening ? (
          <Loader2
            aria-hidden="true"
            className="size-5 animate-spin motion-reduce:animate-none"
          />
        ) : (
          <Play aria-hidden="true" className="size-5" />
        )}
        {position === null ? 'Học tiếp' : `Học tiếp video ${position}`}
      </Button>
      {place !== '' ? (
        <p className="text-center text-xs font-bold text-muted-foreground">
          {place}
        </p>
      ) : null}
      {error !== null ? (
        <p className="text-xs font-bold text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
