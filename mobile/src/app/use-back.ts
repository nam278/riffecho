import { useEffect, useRef } from 'react';

import { pushBackLayer } from '@/app/back';

/**
 * While `open`, Android back closes this layer before anything behind it,
 * matching the VMS mobile reference's `useBackDismiss`.
 */
export function useBackDismiss(open: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    return pushBackLayer(() => onCloseRef.current());
  }, [open]);
}
