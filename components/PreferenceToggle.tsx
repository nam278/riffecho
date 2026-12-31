/**
 * One preference of the Settings tabs in both apps: title, short hint and a
 * switch. Tapping the text toggles too, so the whole ≥44px row is the target
 * (mobile spec §6.7; the extension since ticket I1).
 */
import { useId } from 'react';

import { Switch } from '@/components/ui/switch';

type PreferenceToggleProps = {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

export function PreferenceToggle({
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: PreferenceToggleProps) {
  const id = useId();
  const labelId = useId();
  const hintId = useId();
  return (
    <div
      className={
        disabled
          ? 'flex min-h-11 items-center justify-between gap-3 opacity-60'
          : 'flex min-h-11 items-center justify-between gap-3'
      }
    >
      <label
        className="flex min-h-11 min-w-0 flex-1 flex-col justify-center"
        htmlFor={id}
      >
        <span className="text-sm font-black" id={labelId}>
          {label}
        </span>
        {hint ? (
          <span
            className="text-[11px] leading-snug font-bold text-muted-foreground"
            id={hintId}
          >
            {hint}
          </span>
        ) : null}
      </label>
      {/* `aria-labelledby` keeps the name the title alone: without it the
          label would name the switch with the hint too. */}
      <Switch
        aria-describedby={hint ? hintId : undefined}
        aria-labelledby={labelId}
        checked={checked}
        className="after:right-0 motion-reduce:transition-none data-unchecked:border-foreground/40 data-unchecked:bg-muted dark:data-unchecked:bg-muted [&>[data-slot=switch-thumb]]:data-unchecked:bg-muted-foreground! data-[size=default]:h-7 data-[size=default]:w-12 [&>[data-slot=switch-thumb]]:size-6! [&>[data-slot=switch-thumb]]:motion-reduce:transition-none"
        disabled={disabled}
        id={id}
        onCheckedChange={(next) => onChange(next)}
      />
    </div>
  );
}
