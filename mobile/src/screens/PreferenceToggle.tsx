/**
 * Mobile preference row (mobile spec §6.7, 2026-12-24): label, hint and a
 * switch; tapping the text toggles too, so the whole ≥44pt row is the
 * target. The extension keeps its own text Bật/Tắt toggle
 * (`@riff/components/PreferenceToggle`).
 */
import { useId } from 'react';

import { Switch } from '@riff/components/ui/switch';

type PreferenceToggleProps = {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

export function PreferenceToggle({
  label,
  hint,
  checked,
  onChange,
}: PreferenceToggleProps) {
  const id = useId();
  const labelId = useId();
  const hintId = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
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
        aria-label={label}
        aria-labelledby={labelId}
        checked={checked}
        className="motion-reduce:transition-none data-unchecked:border-foreground/40 data-unchecked:bg-muted dark:data-unchecked:bg-muted [&>[data-slot=switch-thumb]]:data-unchecked:bg-muted-foreground! data-[size=default]:h-7 data-[size=default]:w-12 [&>[data-slot=switch-thumb]]:size-6! [&>[data-slot=switch-thumb]]:motion-reduce:transition-none"
        id={id}
        onCheckedChange={(next) => onChange(next)}
      />
    </div>
  );
}
