/**
 * Xoá hành trình two-step confirm (#179, spec §6.6). Shared by the Journey
 * tab and Settings → Thiết lập chung; copy verbatim from the extension's
 * reset confirmation. Only `game:dictation` is wiped — the parent owns the
 * actual reset through the game hook.
 */
import { useEffect, useState } from 'react';

import { Button } from '@riff/components/ui/button';

export const DICTATION_GAME_RESET_ACTION = 'Xoá hành trình';
export const DICTATION_GAME_RESET_TITLE = 'Xoá hành trình?';
export const DICTATION_GAME_RESET_DESCRIPTION =
  'Toàn bộ hồ sơ game, hành trình, trang kinh và dòng ngộ trên máy sẽ bị xoá. Phiên Nghe chép, bản nháp và tiến trình video không bị đụng.';
export const DICTATION_GAME_RESET_CANCEL = 'Giữ lại';
export const DICTATION_GAME_RESET_CONFIRM = 'Xoá hành trình';
/** Confirmation line after the reset (extension toast copy). */
export const DICTATION_GAME_RESET_TOAST = 'Đã xoá hành trình';
/**
 * Shown when the fresh profile could not be persisted (#185 review):
 * the in-memory journey already reset, and the next successful game
 * write stores it — but the wipe must not claim success yet.
 */
export const DICTATION_GAME_RESET_ERROR =
  'Chưa xoá được trên máy; hồ sơ mới sẽ được ghi lại ở lần lưu game tiếp theo.';

export function ResetJourney({
  onReset,
}: {
  /** Resolves true only when the fresh profile was persisted. */
  onReset: () => Promise<boolean>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 4000);
    return () => clearTimeout(timer);
  }, [done]);

  if (!confirming) {
    return (
      <div className="flex flex-col gap-1.5">
        <Button
          className="min-h-11 w-full bg-destructive/10 px-3 text-destructive"
          onClick={() => setConfirming(true)}
          type="button"
          variant="ghost"
        >
          {DICTATION_GAME_RESET_ACTION}
        </Button>
        {done ? (
          <p
            className="text-center text-xs leading-snug font-black text-primary"
            role="status"
          >
            {DICTATION_GAME_RESET_TOAST}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2" role="alert">
      <p className="text-sm leading-snug font-black">
        {DICTATION_GAME_RESET_TITLE}
      </p>
      <p className="text-xs leading-snug font-bold text-muted-foreground">
        {DICTATION_GAME_RESET_DESCRIPTION}
      </p>
      <div className="flex gap-2">
        <Button
          className="min-h-11 flex-1 px-3"
          disabled={busy}
          onClick={() => {
            void (async () => {
              setBusy(true);
              const persisted = await onReset();
              setBusy(false);
              if (persisted) {
                setError(null);
                setConfirming(false);
                setDone(true);
              } else {
                setError(DICTATION_GAME_RESET_ERROR);
              }
            })();
          }}
          type="button"
          variant="destructive"
        >
          {DICTATION_GAME_RESET_CONFIRM}
        </Button>
        <Button
          className="min-h-11 flex-1 px-3"
          disabled={busy}
          onClick={() => {
            setError(null);
            setConfirming(false);
          }}
          type="button"
          variant="outline"
        >
          {DICTATION_GAME_RESET_CANCEL}
        </Button>
      </div>
      {error !== null ? (
        <p
          className="text-xs leading-snug font-bold text-destructive"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
