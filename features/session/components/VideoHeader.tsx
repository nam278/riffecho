import { MonitorPlay } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { formatTime } from '@/lib/format';

type VideoHeaderProps = {
  title: string | null;
  channel: string | null;
  durationMs: number;
  thumbnailUrl: string | null;
  /** Where the sentences come from; null until a video is known. */
  captions: string | null;
  loading?: boolean;
};

/**
 * Compact 64×36 video header, not the demo's 16:9 hero. One truncated title
 * line keeps the riff list above the fold (ticket #8). Practice progress sits
 * in the panel above the practice card, not here (ticket I1).
 */
export function VideoHeader({
  title,
  channel,
  durationMs,
  thumbnailUrl,
  captions,
  loading = false,
}: VideoHeaderProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const facts = [
    durationMs > 0 ? formatTime(durationMs / 1000) : null,
    captions,
  ].filter((fact) => fact !== null);

  useEffect(() => {
    setImageFailed(false);
  }, [thumbnailUrl]);

  return (
    <section className="comic-panel overflow-hidden p-2">
      <div className="flex items-center gap-2.5">
        <div className="relative h-9 w-16 shrink-0 overflow-hidden rounded-md border-2 border-foreground bg-accent">
          {loading ? (
            <Skeleton className="size-full rounded-none" />
          ) : thumbnailUrl && !imageFailed ? (
            <img
              alt=""
              className="size-full object-cover"
              onError={() => setImageFailed(true)}
              referrerPolicy="no-referrer"
              src={thumbnailUrl}
            />
          ) : (
            <span className="grid size-full place-items-center text-accent-foreground">
              <MonitorPlay aria-hidden="true" className="size-5" />
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          {loading ? (
            <div className="space-y-1.5">
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ) : (
            <>
              <h2 className="line-clamp-1 text-sm leading-tight font-black">
                {title ?? 'Video YouTube'}
              </h2>
              {/* The channel gives way first; the facts after it stay whole. */}
              <p className="mt-0.5 flex min-w-0 text-[11px] font-bold text-muted-foreground">
                <span className="truncate">
                  {channel ?? 'Chưa có thông tin kênh'}
                </span>
                {facts.length > 0 ? (
                  <span className="shrink-0 whitespace-pre">
                    {` · ${facts.join(' · ')}`}
                  </span>
                ) : null}
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
