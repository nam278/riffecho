/**
 * Share-card export glue for mobile (#180, mobile-spec §8.8) — the shared
 * busy/status controller both Journey and Tàng Kinh Các use, mirroring
 * the extension's `useDictationGameShare` (one surface-level busy flag;
 * the platform layer adds its own in-flight guard). The caller owns what
 * each outcome does to its sheet; this hook only tracks state and maps
 * the platform outcome to a status for display.
 */
import { useCallback, useRef, useState } from 'react';

import type { DictationGameShareCardModel } from '@/game/share-model';
import {
  shareDictationGameCard,
  type ShareCardOutcome,
} from '@/platform/share';

export type ShareCardStatus = 'success' | 'error' | null;

export type ShareCardController = {
  busy: boolean;
  status: ShareCardStatus;
  clearStatus: () => void;
  /**
   * Render + share one card. No-ops (returns `busy`) for a null model or
   * while an export is in flight; cancelling the sheet clears status.
   */
  exportCard: (
    card: DictationGameShareCardModel | null,
  ) => Promise<ShareCardOutcome>;
};

export function useShareCard(): ShareCardController {
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ShareCardStatus>(null);

  const clearStatus = useCallback(() => setStatus(null), []);

  const exportCard = useCallback(
    async (
      card: DictationGameShareCardModel | null,
    ): Promise<ShareCardOutcome> => {
      if (card === null) return 'failed';
      if (busyRef.current) return 'busy';
      busyRef.current = true;
      setBusy(true);
      setStatus(null);
      try {
        const outcome = await shareDictationGameCard(card);
        if (outcome === 'shared') setStatus('success');
        else if (outcome === 'failed') setStatus('error');
        return outcome;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [],
  );

  return { busy, status, clearStatus, exportCard };
}
