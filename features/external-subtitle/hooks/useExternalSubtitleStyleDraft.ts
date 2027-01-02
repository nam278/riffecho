/**
 * In-popover external-subtitle style draft (#287).
 *
 * The content script cannot write `chrome.storage.local`; it sends the full
 * style to the background. Edits update the preview and overlay immediately,
 * persist on a short debounce, coalesce rapid slider ticks and keep a newer
 * local draft from being overwritten by a stale broadcast or save response.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  samePageSubtitleStyle,
  type PageSubtitleStyle,
} from '@/lib/page-subtitle-style';

export const EXTERNAL_SUBTITLE_STYLE_SAVE_DEBOUNCE_MS = 150;
export const EXTERNAL_SUBTITLE_STYLE_SAVE_ERROR =
  'Không lưu được style. Thử lại.';

function cloneStyle(style: PageSubtitleStyle): PageSubtitleStyle {
  return {
    en: { ...style.en },
    vi: { ...style.vi },
    background: { ...style.background },
  };
}

export function useExternalSubtitleStyleDraft({
  remoteStyle,
  saveStyle,
  delayMs = EXTERNAL_SUBTITLE_STYLE_SAVE_DEBOUNCE_MS,
}: {
  remoteStyle: PageSubtitleStyle;
  saveStyle: (style: PageSubtitleStyle) => Promise<boolean>;
  delayMs?: number;
}): {
  style: PageSubtitleStyle;
  changeStyle: (style: PageSubtitleStyle) => void;
  error: string | null;
} {
  const [draft, setDraft] = useState<PageSubtitleStyle>(() =>
    cloneStyle(remoteStyle),
  );
  const [error, setError] = useState<string | null>(null);
  const draftRef = useRef(draft);
  const pendingRef = useRef<PageSubtitleStyle | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const saveRef = useRef(saveStyle);
  saveRef.current = saveStyle;
  const flushRef = useRef<() => Promise<void>>(async () => {});

  const scheduleFlush = useCallback((ms: number) => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void flushRef.current();
    }, ms);
  }, []);

  const flush = useCallback(async () => {
    if (inFlightRef.current) {
      return;
    }
    const toSave = pendingRef.current;
    if (toSave === null) {
      return;
    }
    inFlightRef.current = true;
    let ok = false;
    try {
      ok = await saveRef.current(toSave);
    } catch {
      ok = false;
    }
    inFlightRef.current = false;
    if (!mountedRef.current) {
      return;
    }
    // A newer edit arrived while the request was in flight: send it next and
    // leave the pending draft in place.
    if (pendingRef.current !== toSave) {
      scheduleFlush(0);
      return;
    }
    pendingRef.current = null;
    if (ok) {
      setError(null);
    } else {
      setError(EXTERNAL_SUBTITLE_STYLE_SAVE_ERROR);
    }
  }, [scheduleFlush]);
  flushRef.current = flush;

  // Broadcasts from the background are authoritative only while no local
  // edit is waiting to be sent; otherwise a stale style would flicker in.
  useEffect(() => {
    if (pendingRef.current !== null) {
      return;
    }
    if (samePageSubtitleStyle(draftRef.current, remoteStyle)) {
      return;
    }
    const next = cloneStyle(remoteStyle);
    draftRef.current = next;
    setDraft(next);
  }, [remoteStyle]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const pending = pendingRef.current;
      if (pending !== null) {
        pendingRef.current = null;
        void saveRef.current(pending);
      }
    };
  }, []);

  const changeStyle = useCallback(
    (next: PageSubtitleStyle) => {
      const copy = cloneStyle(next);
      draftRef.current = copy;
      pendingRef.current = copy;
      setDraft(copy);
      setError(null);
      scheduleFlush(delayMs);
    },
    [delayMs, scheduleFlush],
  );

  return { style: draft, changeStyle, error };
}
