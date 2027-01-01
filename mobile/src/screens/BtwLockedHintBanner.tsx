import { X } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

/**
 * Locked `/btw` hint banner (Player and Trình duyệt dịch article
 * header): says why the AI entry cannot answer yet and sends nothing.
 */
export function BtwLockedHintBanner({
  hint,
  onClose,
  className = 'mx-4 mb-2',
}: {
  hint: string;
  onClose: () => void;
  className?: string;
}) {
  return (
    <div
      className={`flex shrink-0 items-center gap-2 rounded-lg border-2 border-foreground/30 bg-muted/60 px-2.5 py-1.5 ${className}`}
      role="status"
    >
      <p className="min-w-0 flex-1 text-xs leading-snug font-bold text-muted-foreground">
        {hint}
      </p>
      <Button
        aria-label="Đóng gợi ý /btw"
        className="size-11 shrink-0"
        onClick={onClose}
        size="icon"
        type="button"
        variant="ghost"
      >
        <X aria-hidden="true" className="size-4" />
      </Button>
    </div>
  );
}
