import { PreferenceToggle } from '@/components/PreferenceToggle';

/**
 * Settings → Hiển thị → Phụ đề: extension-only switch for the floating
 * "Phụ đề" button and lookup overlay on non-YouTube HTML5 video pages.
 */
export function ExternalSubtitleSettings({
  enabled,
  onChange,
}: {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  return (
    <div className="rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
      <PreferenceToggle
        checked={enabled}
        hint="Nút “Phụ đề” trên video ở trang web khác."
        label="Phụ đề ngoài"
        onChange={onChange}
      />
    </div>
  );
}
