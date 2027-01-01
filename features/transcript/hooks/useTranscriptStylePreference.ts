/**
 * Settings → Hiển thị → Transcript style (owner request 2027-01-02).
 *
 * Same write discipline as the subtitle style hook: the preview updates on
 * every slider tick, storage writes are debounced (~150 ms), and Settings
 * close, panel hide or unmount flushes the pending style.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { getRiffStorage } from '@/lib/storage';
import {
  createDefaultTranscriptStyle,
  type TranscriptStyle,
} from '@/lib/transcript-style';

const TRANSCRIPT_STYLE_WRITE_DELAY_MS = 150;

export function useTranscriptStylePreference(open: boolean): {
  style: TranscriptStyle;
  setStyle: (style: TranscriptStyle) => void;
} {
  const [style, setStyleState] = useState<TranscriptStyle>(
    createDefaultTranscriptStyle,
  );
  const pickedRef = useRef(false);
  const pendingRef = useRef<TranscriptStyle | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const pending = pendingRef.current;
    if (pending === null) {
      return;
    }
    pendingRef.current = null;

    void (async () => {
      try {
        await getRiffStorage().updateSettings({
          transcriptStyle: pending,
        });
      } catch {
        // The in-memory style still drives the preview for this session.
      }
    })();
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const index = await getRiffStorage().getIndex();
        if (cancelled || pickedRef.current) {
          return;
        }
        setStyleState(index.settings.transcriptStyle);
      } catch {
        // Storage unavailable: keep the defaults for this panel session.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const wasOpenRef = useRef(open);
  useEffect(() => {
    if (wasOpenRef.current && !open) {
      flush();
    }
    wasOpenRef.current = open;
  }, [flush, open]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flush();
      }
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [flush]);

  useEffect(() => flush, [flush]);

  const setStyle = useCallback(
    (next: TranscriptStyle) => {
      pickedRef.current = true;
      setStyleState(next);
      pendingRef.current = next;

      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        flush();
      }, TRANSCRIPT_STYLE_WRITE_DELAY_MS);
    },
    [flush],
  );

  return { style, setStyle };
}
