import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  PRACTICE_MODE_CAPABILITIES,
  TOGGLE_MODES,
  isPracticeMode,
  type PracticeMode,
} from '@/lib/modes';
import { cn } from '@/lib/utils';

type ModeToggleProps = {
  mode: PracticeMode;
  onChange: (mode: PracticeMode) => void;
  /** The tabs the app has a view for. */
  modes?: readonly PracticeMode[];
  /** Extra classes on the group (the side panel stretches it full width). */
  className?: string;
};

/** Segmented mode control in the panel header. */
export function ModeToggle({
  mode,
  onChange,
  modes = TOGGLE_MODES,
  className,
}: ModeToggleProps) {
  return (
    <ToggleGroup
      aria-label="Chế độ học"
      className={cn(
        'comic-shadow-sm gap-0 rounded-lg border-2 border-foreground bg-card p-0.5',
        className,
      )}
      onValueChange={(values) => {
        const next = values[0];
        if (isPracticeMode(next)) {
          onChange(next);
        }
      }}
      value={[mode]}
    >
      {modes.map((value) => (
        <ToggleGroupItem
          className="h-6 rounded-md px-2 text-[11px] font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
          key={value}
          value={value}
        >
          {PRACTICE_MODE_CAPABILITIES[value].label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
