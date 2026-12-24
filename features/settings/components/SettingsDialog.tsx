import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

import { useSettingsTabs } from '../hooks/useSettingsTabs';
import type { SettingsSectionsProps } from '../settings-types';
import { SettingsContent } from './SettingsContent';

type SettingsDialogProps = SettingsSectionsProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Opened from the Mẫu câu tab: show its group of the settings. */
  openAtLesson?: boolean;
};

/** One settings surface in the side panel (issue #28). Changes persist
 * immediately; there is no Save button and no separate options page. */
export function SettingsDialog({
  open,
  onOpenChange,
  openAtLesson = false,
  ...sections
}: SettingsDialogProps) {
  const { tab, visitedTabs, selectTab } = useSettingsTabs(
    open,
    openAtLesson ? 'speaking' : undefined,
  );

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="grid h-[85dvh] max-h-[580px] max-w-[calc(100%-1rem)] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-2 overflow-hidden p-3">
        <DialogHeader className="gap-1 pr-8">
          <DialogTitle className="comic-title text-2xl">Cài đặt</DialogTitle>
          <DialogDescription className="text-[11px] leading-snug font-bold">
            Áp dụng ngay và lưu trên máy. Không có tài khoản, không đồng bộ.
          </DialogDescription>
        </DialogHeader>

        <SettingsContent
          {...sections}
          onSelectTab={selectTab}
          revealLesson={openAtLesson}
          tab={tab}
          visitedTabs={visitedTabs}
        />
      </DialogContent>
    </Dialog>
  );
}
