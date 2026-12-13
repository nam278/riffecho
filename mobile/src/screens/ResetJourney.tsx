/**
 * Xoá hành trình two-step confirm (#179, spec §6.6). Shared by the Journey
 * tab and Settings → Thiết lập chung; copy verbatim from the extension's
 * reset confirmation. Only `game:dictation` is wiped — the parent owns the
 * actual reset through the game hook.
 */
import { useState } from 'react';

import { Button } from '@riff/components/ui/button';

export const DICTATION_GAME_RESET_ACTION = 'Xoá hành trình';
export const DICTATION_GAME_RESET_TITLE = 'Xoá hành trình?';
export const DICTATION_GAME_RESET_DESCRIPTION =
  'Toàn bộ hồ sơ game, hành trình, trang kinh và dòng ngộ trên máy sẽ bị xoá. Phiên Nghe chép, bản nháp và tiến trình video không bị đụng.';
export const DICTATION_GAME_RESET_CANCEL = 'Giữ lại';
export const DICTATION_GAME_RESET_CONFIRM = 'Xoá hành trình';

export function ResetJourney({ onReset }: { onReset: () => void }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <Button
        className="min-h-11 w-full bg-destructive/10 px-3 text-destructive"
        onClick={() => setConfirming(true)}
        type="button"
        variant="ghost"
      >
        {DICTATION_GAME_RESET_ACTION}
      </Button>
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
          onClick={() => {
            onReset();
            setConfirming(false);
          }}
          type="button"
          variant="destructive"
        >
          {DICTATION_GAME_RESET_CONFIRM}
        </Button>
        <Button
          className="min-h-11 flex-1 px-3"
          onClick={() => setConfirming(false)}
          type="button"
          variant="outline"
        >
          {DICTATION_GAME_RESET_CANCEL}
        </Button>
      </div>
    </div>
  );
}
