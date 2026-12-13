/**
 * Home (mobile spec §6.2): paste a YouTube link, continue learning, recents.
 * No feed, no suggestions, no account. Loads via the library controller;
 * Player (Xem) itself lands in the next ticket.
 */
import { useCallback, useEffect, useState } from 'react';

import type { PracticeMode } from '@riff/lib/modes';
import type { TranscriptFailureReason } from '@riff/lib/messages';
import type { RiffStorage } from '@riff/lib/storage';
import { parseYouTubeUrl } from '@riff/lib/youtube';

import { loadCaptions } from '@/platform/captions';
import {
  listRecents,
  resolveResume,
  touchOpened,
  type RecentItem,
} from '@/state/library';

const MODE_LABELS: Record<PracticeMode, string> = {
  watch: 'Xem',
  dictation: 'Nghe chép',
  practice: 'Luyện',
};

const FAILURE_COPY: Partial<Record<TranscriptFailureReason, string>> = {
  'no-captions': 'Video này không có phụ đề. RiffEcho cần phụ đề tiếng Anh để học.',
  'empty-track': 'Phụ đề của video này trống. Thử video khác nhé.',
  blocked: 'YouTube chặn tải phụ đề của video này.',
  'login-required': 'Video này cần đăng nhập để mở phụ đề.',
  'live-unsupported': 'Livestream chưa hỗ trợ phụ đề ở bản này.',
  'fetch-failed': 'Không tải được phụ đề. Kiểm tra mạng rồi thử lại.',
  'parse-failed': 'Không đọc được phụ đề của video này.',
};

type HomeProps = {
  storage: RiffStorage;
  onOpenPlayer: (videoId: string, mode: PracticeMode) => void;
};

export function HomeScreen({ storage, onOpenPlayer }: HomeProps) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recents, setRecents] = useState<RecentItem[]>([]);
  const [resumeMode, setResumeMode] = useState<PracticeMode | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [items, resume] = await Promise.all([
        listRecents(storage),
        resolveResume(storage).catch(() => null),
      ]);
      setRecents(items);
      setResumeMode(resume?.mode ?? null);
    } catch {
      setRecents([]);
      setResumeMode(null);
    }
  }, [storage]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const submit = async () => {
    const parsed = parseYouTubeUrl(draft);
    if (parsed === null) {
      setError('Link chưa đúng. Dán link YouTube (watch, shorts hoặc youtu.be) rồi thử lại.');
      return;
    }
    setBusy(true);
    setError(null);
    const result = await loadCaptions(parsed.videoId, {
      getVideo: (id) => storage.getVideo(id),
      putVideo: (video) => storage.putVideo(video),
    });
    if (!result.ok) {
      setBusy(false);
      setError(
        FAILURE_COPY[result.reason] ??
          'Không tải được phụ đề. Kiểm tra mạng rồi thử lại.',
      );
      return;
    }
    await touchOpened(storage, parsed.videoId).catch(() => undefined);
    const resume = await resolveResume(storage).catch(() => null);
    setBusy(false);
    onOpenPlayer(parsed.videoId, resume?.mode ?? 'watch');
  };

  const openRecent = async (item: RecentItem) => {
    await touchOpened(storage, item.videoId).catch(() => undefined);
    const resume = await resolveResume(storage).catch(() => null);
    onOpenPlayer(item.videoId, resume?.mode ?? 'watch');
  };

  const deleteVideo = async (videoId: string) => {
    await storage.removeVideo(videoId);
    setConfirmDeleteId(null);
    await reload();
  };

  const [first, ...rest] = recents;

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-4 pb-4">
      <header>
        <h1 className="text-2xl font-black tracking-tight">RiffEcho</h1>
        <p className="text-sm text-stone-500">
          Học tiếng Anh bằng video YouTube có phụ đề.
        </p>
      </header>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <input
          aria-label="Link YouTube"
          className="min-w-0 flex-1 rounded-xl border-2 border-stone-800 bg-white px-3 py-2.5 text-base"
          inputMode="url"
          onChange={(event) => {
            setDraft(event.target.value);
            setError(null);
          }}
          placeholder="Dán link YouTube…"
          value={draft}
        />
        <button
          className="shrink-0 rounded-xl bg-stone-900 px-4 py-2.5 font-bold text-white disabled:opacity-50"
          disabled={busy || draft.trim().length === 0}
          type="submit"
        >
          {busy ? 'Đang tải…' : 'Mở'}
        </button>
      </form>
      {error ? (
        <p className="-mt-2 text-sm font-bold text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {first === undefined ? (
        <section className="rounded-2xl border-2 border-dashed border-stone-400 bg-white/60 px-4 py-6 text-center">
          <p className="font-bold">Chưa có video nào</p>
          <p className="mt-1 text-sm text-stone-600">
            Dán link một video YouTube có phụ đề tiếng Anh ở trên để bắt đầu.
            Video sẽ hiện ở đây để học tiếp bất cứ lúc nào.
          </p>
        </section>
      ) : (
        <>
          <section>
            <h2 className="mb-2 text-sm font-black tracking-wide text-stone-500 uppercase">
              Tiếp tục học
            </h2>
            <RecentCard
              confirmDelete={confirmDeleteId === first.videoId}
              item={first}
              mode={resumeMode ?? undefined}
              onConfirmDelete={() => void deleteVideo(first.videoId)}
              onDeleteAsk={() => setConfirmDeleteId(first.videoId)}
              onDeleteCancel={() => setConfirmDeleteId(null)}
              onOpen={() => void openRecent(first)}
            />
          </section>

          {rest.length > 0 ? (
            <section>
              <h2 className="mb-2 text-sm font-black tracking-wide text-stone-500 uppercase">
                Gần đây
              </h2>
              <ul className="flex flex-col gap-2">
                {rest.map((item) => (
                  <li key={item.videoId}>
                    <RecentCard
                      confirmDelete={confirmDeleteId === item.videoId}
                      item={item}
                      onConfirmDelete={() => void deleteVideo(item.videoId)}
                      onDeleteAsk={() => setConfirmDeleteId(item.videoId)}
                      onDeleteCancel={() => setConfirmDeleteId(null)}
                      onOpen={() => void openRecent(item)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}

function RecentCard({
  item,
  mode,
  confirmDelete,
  onOpen,
  onDeleteAsk,
  onDeleteCancel,
  onConfirmDelete,
}: {
  item: RecentItem;
  /** Only the continue card names the saved mode; rows stay compact. */
  mode?: PracticeMode;
  confirmDelete: boolean;
  onOpen: () => void;
  onDeleteAsk: () => void;
  onDeleteCancel: () => void;
  onConfirmDelete: () => void;
}) {
  return (
    <div className="rounded-2xl border-2 border-stone-800 bg-white p-3 shadow-[3px_3px_0_#1c1917]">
      <div className="flex items-center gap-3">
        <button
          aria-label={`Mở ${item.title}`}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
          onClick={onOpen}
          type="button"
        >
          <img
            alt=""
            className="h-12 w-20 shrink-0 rounded-lg bg-stone-200 object-cover"
            src={item.thumbnailUrl}
          />
          <span className="min-w-0">
            <span className="block truncate font-bold">{item.title}</span>
            <span className="block text-xs text-stone-500">
              {item.channel} · Câu {item.currentSegmentIndex + 1}/
              {item.segmentCount}
              {mode ? ` · ${MODE_LABELS[mode]}` : ''}
            </span>
          </span>
        </button>
        <button
          aria-label={`Xoá ${item.title}`}
          className="shrink-0 rounded-lg border-2 border-stone-300 px-2 py-1 text-sm font-bold text-red-700"
          onClick={onDeleteAsk}
          type="button"
        >
          Xoá
        </button>
      </div>
      {confirmDelete ? (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 font-bold">
            Xoá video này cùng phụ đề và tiến độ?
          </span>
          <button
            className="shrink-0 rounded-md bg-red-700 px-2.5 py-1 font-bold text-white"
            onClick={onConfirmDelete}
            type="button"
          >
            Xoá
          </button>
          <button
            className="shrink-0 rounded-md border-2 border-stone-400 bg-white px-2.5 py-1 font-bold"
            onClick={onDeleteCancel}
            type="button"
          >
            Huỷ
          </button>
        </div>
      ) : null}
    </div>
  );
}
