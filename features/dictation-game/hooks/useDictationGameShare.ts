/**
 * Share-card export glue for the library UI (v1.32, issue #125).
 *
 * One hook per surface keeps a disabled state for its buttons while the PNG
 * is being drawn; the canvas module adds a module-level guard so two entry
 * points can never start two exports at once. Popup and panel both mount a
 * sonner `<Toaster>`, so the short success/error toast lands in either.
 */

import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';

import {
  DICTATION_GAME_SHARE_ERROR,
  DICTATION_GAME_SHARE_SUCCESS,
} from '../copy';
import { exportDictationGameShareCard } from '../share-canvas';
import type { DictationGameShareCardModel } from '../share';

export type DictationGameShareController = {
  /** True while this surface's export is drawing/downloading. */
  busy: boolean;
  /** No-op for a null model (locked line) or while an export is in flight. */
  exportCard: (card: DictationGameShareCardModel | null) => Promise<void>;
};

export function useDictationGameShare(): DictationGameShareController {
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);

  const exportCard = useCallback(
    async (card: DictationGameShareCardModel | null) => {
      if (card === null || busyRef.current) {
        return;
      }
      busyRef.current = true;
      setBusy(true);
      try {
        const exported = await exportDictationGameShareCard(card);
        if (exported) {
          toast.success(DICTATION_GAME_SHARE_SUCCESS);
        }
      } catch {
        toast.error(DICTATION_GAME_SHARE_ERROR);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [],
  );

  return { busy, exportCard };
}
