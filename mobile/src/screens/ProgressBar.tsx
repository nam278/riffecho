/**
 * The shared Progress as a slim pill. Its slots are styled from
 * `.riff-progress` in `styles.css` so the root carries no border class for
 * the skin rules to draw a second box around.
 */
import type { ComponentProps } from 'react';

import { Progress } from '@riff/components/ui/progress';

import { cn } from '@/lib/utils';

export function ProgressBar({
  className,
  ...props
}: ComponentProps<typeof Progress>) {
  return <Progress className={cn('riff-progress', className)} {...props} />;
}
