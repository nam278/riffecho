/**
 * Home (mobile spec §6.2): paste a YouTube link, continue learning, recents.
 * No feed, no suggestions, no account. Loads via the library controller;
 * Player (Xem) itself lands in the next ticket.
 */
import { useCallback, useEffect, useState } from 'react';

import type { PracticeMode } from '@riff/lib/modes';
import type { TranscriptFailureReason } from '@riff/lib/messages';
import type { RiffStorage } from '@riff/lib/storage';

import {
  listRecents,
  prepareRecentOpen,
  prepareUrlOpen,
  removeVideo,
  resolveResume,
  type RecentItem,
} from '@/state/library';
import { modeLabel } from '@/state/routes';

const FAILURE_COPY: Partial<
  Record<TranscriptFailureReason | 'invalid-url', string>
> = {
  'invalid-url':
    'Link chưa đúng. Dán link YouTube (watch, shorts hoặc youtu.be) rồi thử lại.',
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
    setBusy(true);
    setError(null);
    const result = await prepareUrlOpen(storage, draft);
    setBusy(false);
    if (!result.ok) {
      setError(
        FAILURE_COPY[result.reason] ??
          'Không tải được phụ đề. Kiểm tra mạng rồi thử lại.',
      );
      return;
    }
    onOpenPlayer(result.videoId, result.mode);
  };

  const openRecent = async (item: RecentItem) => {
    const mode = await prepareRecentOpen(storage, item.videoId).catch(
      () => 'watch' as PracticeMode,
    );
    onOpenPlayer(item.videoId, mode);
  };

  const deleteVideo = async (videoId: string) => {
    try {
      await removeVideo(storage, videoId);
    } catch {
      setError('Không xoá được video này. Thử lại sau ít phút.');
      setConfirmDeleteId(null);
      return;
    }
    setConfirmDeleteId(null);
    await reload();
  };

  const [first, ...rest] = recents;

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-4 pb-4">
      <header>
        <h1 className="comic-title text-2xl leading-none">RIFF ECHO!</h1>
        <p className="text-sm text-muted-foreground">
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
          className="min-w-0 flex-1 rounded-xl border-2 border-foreground bg-card px-3 py-2.5 text-base text-card-foreground"
          inputMode="url"
          onChange={(event) => {
            setDraft(event.target.value);
            setError(null);
          }}
          placeholder="Dán link YouTube…"
          value={draft}
        />
        <button
          className="btn-press shrink-0 rounded-xl bg-primary px-4 py-2.5 text-primary-foreground"
          disabled={busy || draft.trim().length === 0}
          type="submit"
        >
          {busy ? 'Đang tải…' : 'Mở'}
        </button>
      </form>
      {error ? (
        <p className="-mt-2 text-sm font-bold text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {first === undefined ? (
        <section className="rounded-2xl border-2 border-dashed border-border bg-card/60 px-4 py-6 text-center">
          <p className="font-bold">Chưa có video nào</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Dán link một video YouTube có phụ đề tiếng Anh ở trên để bắt đầu.
            Video sẽ hiện ở đây để học tiếp bất cứ lúc nào.
          </p>
        </section>
      ) : (
        <>
          <section>
            <h2 className="mb-2 text-sm font-black tracking-wide text-muted-foreground uppercase">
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
              <h2 className="mb-2 text-sm font-black tracking-wide text-muted-foreground uppercase">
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
    <div className="comic-panel p-3">
      <div className="flex items-center gap-3">
        <button
          aria-label={`Mở ${item.title}`}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
          onClick={onOpen}
          type="button"
        >
          <img
            alt=""
            className="h-12 w-20 shrink-0 rounded-lg bg-muted object-cover"
            src={item.thumbnailUrl}
          />
          <span className="min-w-0">
            <span className="block truncate font-bold">{item.title}</span>
            <span className="block text-xs text-muted-foreground">
              {item.channel} · Câu {item.currentSegmentIndex + 1}/
              {item.segmentCount}
              {mode ? ` · ${modeLabel(mode)}` : ''}
            </span>
          </span>
        </button>
        <button
          aria-label={`Xoá ${item.title}`}
          className="btn-press min-h-[44px] shrink-0 rounded-lg bg-destructive/10 px-3 text-sm text-destructive"
          onClick={onDeleteAsk}
          type="button"
        >
          Xoá
        </button>
      </div>
      {confirmDelete ? (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 font-bold">
            Xoá video này cùng phụ đề và tiến độ?
          </span>
          <button
            className="btn-press min-h-[44px] shrink-0 rounded-md bg-destructive px-3 text-destructive-foreground"
            onClick={onConfirmDelete}
            type="button"
          >
            Xoá
          </button>
          <button
            className="btn-press min-h-[44px] shrink-0 rounded-md bg-background px-3 text-foreground"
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
