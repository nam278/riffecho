import { Trash2 } from 'lucide-react';
import { useState } from 'react';

import { PreferenceToggle } from '@/components/PreferenceToggle';
import { Button } from '@/components/ui/button';
import {
  isExternalSubtitleSavedClearResponse,
  type ExternalSubtitleSavedClearRequest,
} from '@/lib/external-subtitle-saved';

type ClearStatus = 'idle' | 'clearing' | 'done' | 'error';

/**
 * Settings → Hiển thị → Phụ đề: extension-only switch for the floating
 * "Phụ đề" button and lookup overlay on non-YouTube HTML5 video pages, plus
 * the local saved-subtitle clear action (never uploads anything).
 */
export function ExternalSubtitleSettings({
  enabled,
  onChange,
}: {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  const [status, setStatus] = useState<ClearStatus>('idle');

  const clearSaved = async () => {
    if (status === 'clearing') {
      return;
    }
    setStatus('clearing');
    let response: unknown;
    try {
      response = await chrome.runtime.sendMessage({
        type: 'CLEAR_EXTERNAL_SUBTITLE_SAVED',
      } satisfies ExternalSubtitleSavedClearRequest);
    } catch {
      setStatus('error');
      return;
    }
    setStatus(
      isExternalSubtitleSavedClearResponse(response) && response.ok
        ? 'done'
        : 'error',
    );
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
      <PreferenceToggle
        checked={enabled}
        hint="Nút “Phụ đề” trên video ở trang web khác."
        label="Phụ đề ngoài"
        onChange={onChange}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={status === 'clearing'}
          onClick={() => void clearSaved()}
          size="sm"
          type="button"
          variant="outline"
        >
          <Trash2 aria-hidden="true" />
          {status === 'clearing' ? 'Đang xoá…' : 'Xoá phụ đề đã lưu'}
        </Button>
        {status === 'done' ? (
          <p className="text-[11px] font-bold text-primary" role="status">
            Đã xoá phụ đề đã lưu.
          </p>
        ) : null}
        {status === 'error' ? (
          <p className="text-[11px] font-bold text-destructive" role="alert">
            Không xoá được. Thử lại.
          </p>
        ) : null}
      </div>
    </div>
  );
}
