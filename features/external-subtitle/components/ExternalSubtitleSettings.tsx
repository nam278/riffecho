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
    <PreferenceToggle
      checked={enabled}
      hint="Hiện nút “Phụ đề” trên video ở mọi trang web ngoài YouTube để nạp file phụ đề."
      label="Phụ đề ngoài"
      onChange={onChange}
    />
  );
}
