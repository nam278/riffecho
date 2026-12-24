/**
 * **Hẹn giờ tắt** in Xem (mobile spec §6.3, #256): the button at the end of
 * the row under the video, and its sheet. A choice closes the sheet.
 */
import type { ReactNode } from 'react';

import { Check, Moon } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

import { BottomSheet } from '@/app/BottomSheet';
import {
  SLEEP_MINUTES,
  sleepLabel,
  sleepShort,
  useSleepSetting,
  useSlowClock,
  type SleepChoice,
  type SleepTimer,
} from '@/state/sleep-timer';

export function SleepButton({
  timer,
  onOpen,
}: {
  timer: SleepTimer;
  onOpen: (trigger: HTMLElement) => void;
}) {
  const setting = useSleepSetting(timer);
  const now = useSlowClock(setting);
  const short = sleepShort(setting, now);
  return (
    <Button
      aria-haspopup="dialog"
      aria-label={sleepLabel(setting, now)}
      // 44px whatever the text size, so large text leaves room for the row.
      className="h-auto min-h-[44px] min-w-[44px] shrink-0 gap-1 px-2 text-sm leading-tight font-bold tabular-nums"
      data-sleep-button=""
      onClick={(event) => onOpen(event.currentTarget)}
      type="button"
      variant="outline"
    >
      <Moon
        aria-hidden="true"
        // Large text on a narrow phone: the words need the room.
        className={`size-4 ${short === null ? '' : '@max-[17rem]:hidden'}`}
      />
      {short === null ? null : (
        <span className="whitespace-normal @max-[23rem]:w-min">
          {short}
        </span>
      )}
    </Button>
  );
}

export function SleepSheet({
  timer,
  onClose,
  returnFocus,
}: {
  timer: SleepTimer;
  onClose: () => void;
  returnFocus: () => HTMLElement | null | undefined;
}) {
  const setting = useSleepSetting(timer);
  const option = (
    close: () => void,
    choice: SleepChoice,
    label: ReactNode,
    className = '',
  ) => {
    const on = setting?.choice === choice;
    return (
      <Button
        aria-pressed={on}
        className={`min-h-12 text-base font-bold ${className}`}
        key={choice}
        onClick={() => {
          timer.set(choice);
          close();
        }}
        type="button"
        variant={on ? 'default' : 'outline'}
      >
        {on ? <Check aria-hidden="true" className="size-4" /> : null}
        {label}
      </Button>
    );
  };
  return (
    <BottomSheet
      onClose={onClose}
      returnFocus={returnFocus}
      title="Hẹn giờ tắt"
    >
      {(close) => (
        <div className="flex flex-col gap-3">
          <p className="text-xs leading-snug font-bold text-muted-foreground">
            Đến giờ thì video ở Xem dừng ở cuối câu đang nói.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {SLEEP_MINUTES.map((minutes) =>
              option(close, minutes, `${minutes} phút`),
            )}
            {option(close, 'video', 'Hết video này', 'col-span-2')}
          </div>
          {setting === null ? null : (
            <Button
              className="min-h-11"
              onClick={() => {
                timer.set(null);
                close();
              }}
              type="button"
              variant="ghost"
            >
              Tắt hẹn giờ
            </Button>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
