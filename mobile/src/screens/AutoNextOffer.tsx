/**
 * Videos are queued and **Tự chuyển video** is off (mobile spec §6.3): one
 * line saying so, and the switch right there. Nothing plays by itself until
 * the learner turns it on.
 */
import { Button } from '@riff/components/ui/button';

export function AutoNextOffer({ onSwitchOn }: { onSwitchOn: () => void }) {
  return (
    <div
      className="flex min-w-48 flex-1 items-center gap-2"
      data-auto-next-off=""
    >
      <p className="min-w-0 flex-1 text-xs leading-snug font-bold">
        Tự chuyển video đang tắt.
      </p>
      <Button
        aria-label="Bật Tự chuyển video"
        className="min-h-11 min-w-11 shrink-0 px-3 text-sm font-bold"
        onClick={onSwitchOn}
        type="button"
        variant="outline"
      >
        Bật
      </Button>
    </div>
  );
}
