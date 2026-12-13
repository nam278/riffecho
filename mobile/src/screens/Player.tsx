/**
 * Player shell (ticket #163): renders the mounted player and resume state
 * from `usePlayerMount`. The full Xem surface (highlight, seek, auto-scroll)
 * lands in ticket #164.
 */
import { useRef } from 'react';

import type { PracticeMode } from '@riff/lib/modes';
import type { RiffStorage } from '@riff/lib/storage';

import { modeLabel } from '@/state/routes';
import { usePlayerMount } from '@/state/use-player';

type PlayerProps = {
  storage: RiffStorage;
  videoId: string;
  mode: PracticeMode;
  onBack: () => void;
};

export function PlayerScreen({ storage, videoId, mode, onBack }: PlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const player = usePlayerMount(storage, videoId, hostRef);

  const title =
    player.status === 'ready'
      ? player.video.title
      : player.status === 'not-found'
        ? 'Không tìm thấy video'
        : player.status === 'loading'
          ? 'Đang tải…'
          : 'Lỗi phát video';
  const total = player.status === 'ready' ? player.video.transcript.segments.length : 0;
  const resumeText =
    player.status === 'ready'
      ? (player.video.transcript.segments[player.resumeIndex]?.text ?? '')
      : '';

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-2 px-3 py-2.5">
        <button
          aria-label="Quay lại"
          className="min-h-[44px] rounded-lg border-2 border-stone-800 bg-white px-3 font-black"
          onClick={onBack}
          type="button"
        >
          ←
        </button>
        <h1 className="min-w-0 flex-1 truncate font-black">{title}</h1>
        <span className="shrink-0 rounded-full border-2 border-stone-800 bg-amber-200 px-2 py-0.5 text-xs font-black">
          {modeLabel(mode)}
        </span>
      </header>

      <div
        ref={hostRef}
        className="aspect-video w-full shrink-0 overflow-hidden bg-black [&_iframe]:h-full [&_iframe]:w-full"
      />

      {player.status === 'not-found' ? (
        <p className="px-4 py-3 font-bold text-red-700" role="alert">
          Không tìm thấy video này trong thư viện. Quay lại Home và mở lại từ
          danh sách.
        </p>
      ) : player.status === 'load-failed' ? (
        <p className="px-4 py-3 font-bold text-red-700" role="alert">
          Không đọc được dữ liệu video trên máy. Thử lại sau ít phút.
        </p>
      ) : player.status === 'mount-failed' ? (
        <div className="flex flex-col items-start gap-2 px-4 py-3" role="alert">
          <p className="font-bold text-red-700">
            Video không mở được ngay trong app
            {player.code !== null ? ` (mã ${player.code})` : ''}. Chủ video có
            thể không cho nhúng, hoặc mạng đang gián đoạn.
          </p>
          <a
            className="rounded-lg border-2 border-stone-800 bg-white px-3 py-2 font-bold"
            href={`https://www.youtube.com/watch?v=${videoId}`}
            rel="noreferrer"
            target="_blank"
          >
            Mở trên YouTube
          </a>
        </div>
      ) : (
        <p className="px-4 py-3 text-sm text-stone-600">
          {player.status === 'ready' && total > 0
            ? `Câu ${player.resumeIndex + 1}/${total} · ${resumeText}`
            : 'Đang tải phụ đề…'}
        </p>
      )}
    </main>
  );
}
