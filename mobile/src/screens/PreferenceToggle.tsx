/**
 * Mobile wrapper around the shared `PreferenceToggle`: same row and
 * copy, but the Bật/Tắt button is raised from the extension's 24px
 * height to a ≥44pt touch target (mobile spec §10 sanctioned
 * deviation; owner asked for a taller switch 2026-12-13). The shared
 * component gained an optional `className` for exactly this.
 */
import { PreferenceToggle as SharedPreferenceToggle } from '@riff/components/PreferenceToggle';

type PreferenceToggleProps = {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
};

export function PreferenceToggle({
  label,
  hint,
  checked,
  onChange,
  className,
}: PreferenceToggleProps) {
  return (
    <SharedPreferenceToggle
      checked={checked}
      className={`h-11 w-20 shrink-0 px-3 text-[11px] ${className ?? ''}`}
      hint={hint}
      label={label}
      onChange={onChange}
    />
  );
}
