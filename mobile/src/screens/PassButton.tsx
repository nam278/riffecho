/**
 * The button that starts or stops one practice pass, on both cards: while
 * the pass is running but the video has not moved it spins and reads
 * "Đang tải…", still stopping on a tap (mobile spec §8.2).
 */
import type { ComponentProps } from 'react';

import { LoaderCircle, type LucideIcon } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

export function PassButton({
  loading,
  icon: Icon,
  iconClassName = 'size-4 shrink-0',
  filled = false,
  label,
  ...button
}: ComponentProps<typeof Button> & {
  loading: boolean;
  icon: LucideIcon;
  iconClassName?: string;
  /** Draw the resting icon solid. */
  filled?: boolean;
  label: string;
}) {
  return (
    <Button aria-busy={loading || undefined} type="button" {...button}>
      {loading ? (
        <LoaderCircle
          aria-hidden="true"
          className={`${iconClassName} animate-spin motion-reduce:animate-none`}
        />
      ) : (
        <Icon
          aria-hidden="true"
          className={filled ? `${iconClassName} fill-current` : iconClassName}
        />
      )}
      <span className="truncate">{loading ? 'Đang tải…' : label}</span>
    </Button>
  );
}
