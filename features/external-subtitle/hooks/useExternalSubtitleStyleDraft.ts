/**
 * In-popover external-subtitle appearance draft (#287/#288 follow-up).
 *
 * The content script cannot write `chrome.storage.local`; it sends the full
 * style and bottom percent to the background. Edits update the preview and
 * overlay immediately, persist on a short debounce, coalesce rapid slider
 * ticks and keep a newer local draft from being overwritten by a stale
 * broadcast or save response. Both fields share the same race-safe machinery.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  samePageSubtitleStyle,
  type PageSubtitleStyle,
} from '@/lib/page-subtitle-style';

export const EXTERNAL_SUBTITLE_STYLE_SAVE_DEBOUNCE_MS = 150;
export const EXTERNAL_SUBTITLE_STYLE_SAVE_ERROR =
  'Không lưu được style. Thử lại.';
export const EXTERNAL_SUBTITLE_BOTTOM_SAVE_ERROR =
  'Không lưu được vị trí đáy. Thử lại.';

function cloneStyle(style: PageSubtitleStyle): PageSubtitleStyle {
  return {
    en: { ...style.en },
    vi: { ...style.vi },
    background: { ...style.background },
  };
}

function cloneValue<T>(value: T): T {
  return value;
}

function strictEqual<T>(left: T, right: T): boolean {
  return left === right;
}

const noopSave = async (): Promise<boolean> => true;

type RemoteDraftOptions<T> = {
  remote: T;
  save: (value: T) => Promise<boolean>;
  clone: (value: T) => T;
  equal: (left: T, right: T) => boolean;
  delayMs: number;
  errorMessage: string;
};

function useRemoteDraft<T>({
  remote,
  save,
  clone,
  equal,
  delayMs,
  errorMessage,
}: RemoteDraftOptions<T>): {
  value: T;
  change: (next: T) => void;
  error: string | null;
} {
  const [draft, setDraft] = useState<T>(() => clone(remote));
  const [error, setError] = useState<string | null>(null);
  const draftRef = useRef(draft);
  const pendingRef = useRef<T | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const saveRef = useRef(save);
  saveRef.current = save;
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
      setError(errorMessage);
    }
  }, [errorMessage, scheduleFlush]);
  flushRef.current = flush;

  // Broadcasts from the background are authoritative only while no local
  // edit is waiting to be sent; otherwise a stale value would flicker in.
  useEffect(() => {
    if (pendingRef.current !== null) {
      return;
    }
    if (equal(draftRef.current, remote)) {
      return;
    }
    const next = clone(remote);
    draftRef.current = next;
    setDraft(next);
  }, [clone, equal, remote]);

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

  const change = useCallback(
    (next: T) => {
      const copy = clone(next);
      draftRef.current = copy;
      pendingRef.current = copy;
      setDraft(copy);
      setError(null);
      scheduleFlush(delayMs);
    },
    [clone, delayMs, scheduleFlush],
  );

  return { value: draft, change, error };
}

export function useExternalSubtitleStyleDraft({
  remoteStyle,
  saveStyle,
  delayMs = EXTERNAL_SUBTITLE_STYLE_SAVE_DEBOUNCE_MS,
  remoteBottomPercent = 0,
  saveBottomPercent = noopSave,
  bottomDelayMs = delayMs,
}: {
  remoteStyle: PageSubtitleStyle;
  saveStyle: (style: PageSubtitleStyle) => Promise<boolean>;
  delayMs?: number;
  remoteBottomPercent?: number;
  saveBottomPercent?: (bottomPercent: number) => Promise<boolean>;
  bottomDelayMs?: number;
}): {
  style: PageSubtitleStyle;
  changeStyle: (style: PageSubtitleStyle) => void;
  error: string | null;
  bottomPercent: number;
  changeBottomPercent: (bottomPercent: number) => void;
  bottomError: string | null;
} {
  const styleDraft = useRemoteDraft<PageSubtitleStyle>({
    remote: remoteStyle,
    save: saveStyle,
    clone: cloneStyle,
    equal: samePageSubtitleStyle,
    delayMs,
    errorMessage: EXTERNAL_SUBTITLE_STYLE_SAVE_ERROR,
  });
  const bottomDraft = useRemoteDraft<number>({
    remote: remoteBottomPercent,
    save: saveBottomPercent,
    clone: cloneValue,
    equal: strictEqual,
    delayMs: bottomDelayMs,
    errorMessage: EXTERNAL_SUBTITLE_BOTTOM_SAVE_ERROR,
  });

  return {
    style: styleDraft.value,
    changeStyle: styleDraft.change,
    error: styleDraft.error,
    bottomPercent: bottomDraft.value,
    changeBottomPercent: bottomDraft.change,
    bottomError: bottomDraft.error,
  };
}
