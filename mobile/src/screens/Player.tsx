/**
 * Player shell (ticket #163): mounts the YouTube player, resumes at the
 * saved segment. The full Xem surface (highlight, seek, auto-scroll)
 * lands in ticket #164.
 */
import { useEffect, useRef, useState } from 'react';

import type { PracticeMode } from '@riff/lib/modes';
import type { RiffStorage, VideoRecord } from '@riff/lib/storage';

import { mountYouTubePlayer, YouTubeMountError } from '@/platform/youtube-player';
import type { PlayerAdapter } from '@/platform/player';
import { touchOpened } from '@/state/library';

const MODE_LABELS: Record<PracticeMode, string> = {
  watch: 'Xem',
  dictation: 'Nghe chép',
  practice: 'Luyện',
};

type PlayerProps = {
  storage: RiffStorage;
  videoId: string;
  mode: PracticeMode;
  onBack: () => void;
};

export function PlayerScreen({ storage, videoId, mode, onBack }: PlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [video, setVideo] = useState<VideoRecord | null>(null);
  const [resumeIndex, setResumeIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let adapter: PlayerAdapter | null = null;

    void (async () => {
      const [record, progress] = await Promise.all([
        storage.getVideo(videoId),
        storage.getProgress(videoId),
      ]);
      if (cancelled) return;
      if (record === null) {
        setError('Không tìm thấy video này trong thư viện. Quay lại Home và mở lại từ danh sách.');
        return;
      }
      setVideo(record);
      const segments = record.transcript.segments;
      const activeIndex =
        progress?.activeSegmentId === null || progress?.activeSegmentId === undefined
          ? -1
          : segments.findIndex((s) => s.id === progress.activeSegmentId);
      const startIndex = Math.max(activeIndex, 0);
      setResumeIndex(startIndex);
      await touchOpened(storage, videoId).catch(() => undefined);
      const host = hostRef.current;
      if (cancelled || host === null) return;
      try {
        adapter = await mountYouTubePlayer(host, videoId);
        if (cancelled) {
          adapter.destroy();
          return;
        }
        const segment = segments[startIndex];
        if (segment) {
          adapter.seekTo(segment.startMs);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof YouTubeMountError
              ? `YouTube từ chối phát video này (mã ${err.code}).`
              : 'Không mở được trình phát. Kiểm tra mạng rồi thử lại.',
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      adapter?.destroy();
    };
  }, [storage, videoId]);

  const total = video?.transcript.segments.length ?? 0;

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-2 px-3 py-2.5">
        <button
          aria-label="Quay lại"
          className="rounded-lg border-2 border-stone-800 bg-white px-2.5 py-1 font-black"
          onClick={onBack}
          type="button"
        >
          ←
        </button>
        <h1 className="min-w-0 flex-1 truncate font-black">
          {video?.title ?? 'Đang tải…'}
        </h1>
        <span className="shrink-0 rounded-full border-2 border-stone-800 bg-amber-200 px-2 py-0.5 text-xs font-black">
          {MODE_LABELS[mode]}
        </span>
      </header>

      <div
        ref={hostRef}
        className="aspect-video w-full shrink-0 overflow-hidden bg-black [&_iframe]:h-full [&_iframe]:w-full"
      />

      {error ? (
        <p className="px-4 py-3 font-bold text-red-700" role="alert">
          {error}
        </p>
      ) : (
        <p className="px-4 py-3 text-sm text-stone-600">
          {total > 0
            ? `Câu ${resumeIndex + 1}/${total} · ${video?.transcript.segments[resumeIndex]?.text ?? ''}`
            : 'Đang tải phụ đề…'}
        </p>
      )}
    </main>
  );
}
