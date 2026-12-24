/**
 * The line over the video when its playlist could not be used (mobile spec
 * §6.2): the video plays on, and a list that only failed to load can be asked
 * for again.
 */
import { useEffect, useRef, useState } from 'react';

import { Button } from '@riff/components/ui/button';

import {
  reloadPlaylist,
  type PlaylistNotice,
  type PlaylistReload,
} from '@/state/playlist-resume';

const COPY: Record<PlaylistNotice, string> = {
  failed: 'Chưa tải được playlist.',
  missing: 'Playlist này riêng tư hoặc không còn nữa.',
  empty: 'Playlist này chưa có video nào xem được.',
};

export function PlaylistNoticeBar({
  kind,
  playlistId,
  videoId,
  onChange,
  hold = false,
  refocus,
}: {
  kind: PlaylistNotice;
  playlistId: string;
  videoId: string;
  onChange: (found: PlaylistReload) => void;
  /** Nothing may move now: the learner is typing, or a take records. */
  hold?: boolean;
  /** Takes the focus when this line goes with its focused button. */
  refocus?: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const [found, setFound] = useState<PlaylistReload | null>(null);
  const buttonRef = useRef<HTMLElement | null>(null);
  const messageRef = useRef<HTMLParagraphElement | null>(null);

  const retry = async () => {
    if (loading) return;
    setLoading(true);
    const abort = new AbortController();
    request.current = abort;
    const next = await reloadPlaylist(playlistId, videoId, abort.signal);
    if (abort.signal.aborted) return;
    setFound(next);
  };

  useEffect(() => {
    if (found === null || hold) return;
    setFound(null);
    setLoading(false);
    // The button may go with the change: the focus must not go with it.
    if (document.activeElement === buttonRef.current) {
      if (found.notice === null) refocus?.();
      else if (found.notice !== 'failed') messageRef.current?.focus();
    }
    onChange(found);
  }, [found, hold, onChange, refocus]);

  return (
    <div
      className="mx-4 mb-2 flex shrink-0 items-center gap-2"
      data-playlist-notice=""
    >
      <p
        className="min-w-0 flex-1 text-xs leading-snug font-bold text-destructive"
        ref={messageRef}
        role="alert"
        tabIndex={-1}
      >
        {COPY[kind]}
      </p>
      {kind === 'failed' ? (
        // `aria-disabled`, not `disabled`: the focus stays while loading.
        <Button
          aria-disabled={loading || undefined}
          className="min-h-11 shrink-0 rounded-xl"
          onClick={(event) => {
            buttonRef.current = event.currentTarget;
            void retry();
          }}
          type="button"
          variant="outline"
        >
          {loading ? 'Đang tải…' : 'Thử lại'}
        </Button>
      ) : null}
    </div>
  );
}
