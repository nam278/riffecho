import { Toggle } from '@/components/ui/toggle';
import { cn } from '@/lib/utils';

type PreferenceToggleProps = {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Extra classes on the Bật/Tắt button (mobile raises it to ≥44pt). */
  className?: string;
};

/** One labelled on/off row shared by the Settings tabs. */
export function PreferenceToggle({
  label,
  hint,
  checked,
  onChange,
  className,
}: PreferenceToggleProps) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-black">{label}</p>
        {hint ? (
          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
      <Toggle
        aria-label={`${label}: ${checked ? 'bật' : 'tắt'}. Bấm để ${
          checked ? 'tắt' : 'bật'
        }`}
        className={cn(
          'h-6 shrink-0 rounded-md border-2 border-foreground px-2 text-[10px] font-black tracking-[0.08em] uppercase data-[pressed]:bg-primary data-[pressed]:text-primary-foreground',
          className,
        )}
        onPressedChange={onChange}
        pressed={checked}
        size="sm"
        type="button"
      >
        {checked ? 'Bật' : 'Tắt'}
      </Toggle>
    </div>
  );
}
