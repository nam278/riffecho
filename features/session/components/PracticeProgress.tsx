import { Captions, Headphones } from 'lucide-react';

import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

import type { HeaderProgress } from '../header-progress';

/**
 * "Đã chép" / "Đã luyện" of this video: the first row of the panel above the
 * practice card (mobile spec §6.4/§6.5 order).
 */
export function PracticeProgress({ progress }: { progress: HeaderProgress }) {
  const Icon = progress.icon === 'headphones' ? Headphones : Captions;
  const percent = Math.round((progress.value / progress.total) * 100);

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      <Progress
        aria-label={progress.ariaLabel}
        className={cn(
          'min-w-0 flex-1 gap-0',
          '[&_[data-slot=progress-track]]:h-2.5 [&_[data-slot=progress-track]]:rounded-full',
          '[&_[data-slot=progress-track]]:border-2 [&_[data-slot=progress-track]]:border-foreground',
          '[&_[data-slot=progress-track]]:bg-muted',
          '[&_[data-slot=progress-indicator]]:bg-primary',
        )}
        max={100}
        value={percent}
      />
      <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums">
        {progress.label} {progress.value}/{progress.total}
      </span>
    </div>
  );
}
