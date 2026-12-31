/**
 * Voice input for `/btw` on mobile (2027-01-01).
 *
 * Reuses the same `useLiveTranscript` engine selection as Luyện (OS on-device,
 * optional TinyASR, or Gemini Live when Ưu tiên AI is on), composes the spoken
 * text into the chat draft, and never stores audio or transcript.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  BTW_VOICE_MAX_MS,
  btwVoiceDisclosure,
  btwVoiceErrorCopy,
  btwVoiceHint,
  composeBtwVoiceDraft,
  type BtwVoiceView,
} from '@riff/lib/btw-voice';
import { classifyMicError } from '@riff/lib/recorder';
import type { RiffStorage } from '@riff/lib/storage';

import {
  checkMicPermission,
  requestMicPermission,
} from '@/platform/mic-permission';
import { BTW_QUESTION_MAX_LENGTH } from '@/state/btw';
import { useLiveTranscript } from '@/state/use-live-transcript';
import { useTinyasrModel } from '@/state/use-tinyasr-model';

export type UseBtwVoiceOptions = {
  open: boolean;
  draft: string;
  onDraftChange: (draft: string) => void;
  /** True while the chat is waiting for an AI answer. */
  disabled?: boolean;
};

type VoiceMode = 'idle' | 'requesting' | 'listening' | 'stopping';

export function useBtwVoice(
  storage: RiffStorage,
  options: UseBtwVoiceOptions,
): BtwVoiceView {
  const { open, draft, onDraftChange, disabled = false } = options;
  const live = useLiveTranscript(storage);
  const tinyasrModel = useTinyasrModel();

  const [mode, setModeState] = useState<VoiceMode>('idle');
  const [error, setError] = useState<string | null>(null);
  const modeRef = useRef<VoiceMode>('idle');
  const runIdRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const baseDraftRef = useRef('');
  const lastSpokenRef = useRef('');
  const timerRef = useRef<number | null>(null);

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const onDraftChangeRef = useRef(onDraftChange);
  onDraftChangeRef.current = onDraftChange;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const liveRef = useRef(live);
  liveRef.current = live;

  const setMode = useCallback((next: VoiceMode) => {
    modeRef.current = next;
    setModeState(next);
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const releaseStream = useCallback(() => {
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream === null) {
      return;
    }
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }, []);

  const finishRun = useCallback(
    (errorMessage: string | null) => {
      clearTimer();
      releaseStream();
      if (modeRef.current !== 'idle') {
        setMode('idle');
      }
      if (errorMessage !== null) {
        setError(errorMessage);
      }
    },
    [clearTimer, releaseStream, setMode],
  );

  const stopRef = useRef<() => void>(() => undefined);

  const stop = useCallback(() => {
    if (modeRef.current !== 'listening') {
      return;
    }
    setMode('stopping');
    clearTimer();
    void liveRef.current.stopSession().catch(() => {
      if (modeRef.current !== 'stopping') {
        return;
      }
      const spoken = lastSpokenRef.current;
      if (spoken.length > 0) {
        onDraftChangeRef.current(
          composeBtwVoiceDraft(
            baseDraftRef.current,
            spoken,
            BTW_QUESTION_MAX_LENGTH,
          ),
        );
      }
      finishRun(btwVoiceErrorCopy('engine', 'mobile'));
      void liveRef.current.resetSession();
    });
  }, [clearTimer, finishRun, setMode]);
  stopRef.current = stop;

  const startTimer = useCallback(
    (runId: number) => {
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (runIdRef.current === runId && modeRef.current === 'listening') {
          stopRef.current();
        }
      }, BTW_VOICE_MAX_MS);
    },
    [clearTimer],
  );

  const cancel = useCallback(() => {
    runIdRef.current += 1;
    clearTimer();
    releaseStream();
    lastSpokenRef.current = '';
    if (modeRef.current !== 'idle') {
      setMode('idle');
    }
    if (liveRef.current.status !== 'idle') {
      void liveRef.current.resetSession();
    }
    setError(null);
  }, [clearTimer, releaseStream, setMode]);

  const start = useCallback(() => {
    if (
      modeRef.current !== 'idle' ||
      disabledRef.current ||
      !liveRef.current.ready ||
      !liveRef.current.supported
    ) {
      return;
    }
    setError(null);
    baseDraftRef.current = draftRef.current;
    lastSpokenRef.current = '';
    const runId = (runIdRef.current += 1);
    setMode('requesting');

    void (async () => {
      try {
        let permission = await checkMicPermission();
        if (runIdRef.current !== runId) return;
        if (permission !== 'granted') {
          permission = await requestMicPermission();
          if (runIdRef.current !== runId) return;
        }
        // The iOS status also covers speech recognition, so `denied` may still
        // have a usable microphone: let getUserMedia decide (as Luyện does).
        if (permission !== 'granted' && permission !== 'denied') {
          setMode('idle');
          setError(btwVoiceErrorCopy('permission', 'mobile'));
          return;
        }
        if (document.hidden) {
          setMode('idle');
          return;
        }

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              channelCount: { ideal: 1 },
            },
          });
        } catch (caught) {
          if (runIdRef.current !== runId) return;
          const kind = classifyMicError(caught as { name?: string });
          setMode('idle');
          setError(
            btwVoiceErrorCopy(
              kind === 'denied'
                ? 'permission'
                : kind === 'not-found'
                  ? 'mic-not-found'
                  : 'mic-failed',
              'mobile',
            ),
          );
          return;
        }
        if (runIdRef.current !== runId) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }
        if (document.hidden) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          setMode('idle');
          return;
        }

        streamRef.current = stream;
        setMode('listening');
        startTimer(runId);
        void liveRef.current.startSession(stream);
      } catch {
        if (runIdRef.current !== runId) return;
        setMode('idle');
        setError(btwVoiceErrorCopy('mic-failed', 'mobile'));
      }
    })();
  }, [setMode, startTimer]);

  useEffect(() => {
    if (modeRef.current !== 'listening' && modeRef.current !== 'stopping') {
      return;
    }
    if (live.status === 'connecting' || live.status === 'listening') {
      const spoken = live.text.length > 0 ? live.text : live.interim;
      lastSpokenRef.current = spoken;
      if (modeRef.current === 'listening') {
        onDraftChangeRef.current(
          composeBtwVoiceDraft(
            baseDraftRef.current,
            spoken,
            BTW_QUESTION_MAX_LENGTH,
          ),
        );
      }
      return;
    }
    if (live.status === 'done' || live.status === 'error') {
      const spoken = live.text.length > 0 ? live.text : live.interim;
      if (live.status === 'done' || spoken.length > 0) {
        onDraftChangeRef.current(
          composeBtwVoiceDraft(
            baseDraftRef.current,
            spoken,
            BTW_QUESTION_MAX_LENGTH,
          ),
        );
      }
      const message =
        live.status === 'error'
          ? (live.error ?? btwVoiceErrorCopy('engine', 'mobile'))
          : null;
      finishRun(message);
      void liveRef.current.resetSession();
    }
  }, [
    finishRun,
    live.error,
    live.interim,
    live.status,
    live.text,
  ]);

  useEffect(() => {
    if (!open) {
      cancel();
    }
  }, [cancel, open]);

  // Switching the Máy nghe engine mid-question is a boundary: release the
  // mic and stop streaming under the old engine.
  useEffect(() => {
    cancel();
  }, [cancel, live.engine]);

  useEffect(() => {
    const onVisibility = () => {
      if (
        document.visibilityState === 'hidden' &&
        (modeRef.current === 'listening' || modeRef.current === 'stopping')
      ) {
        cancel();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [cancel]);

  useEffect(
    () => () => {
      runIdRef.current += 1;
      clearTimer();
      releaseStream();
    },
    [clearTimer, releaseStream],
  );

  const active = mode !== 'idle';
  let statusLine: string | null = null;
  if (mode === 'requesting') {
    statusLine = 'Đang xin quyền micro…';
  } else if (mode === 'stopping') {
    statusLine = 'Đang chốt câu nói…';
  } else if (mode === 'listening') {
    statusLine =
      live.status === 'listening'
        ? 'Đang nghe — bấm Dừng khi nói xong.'
        : 'Đang khởi động nhận dạng…';
  }

  return {
    ready: live.ready,
    supported: live.supported,
    engine: live.engine,
    active,
    requesting: mode === 'requesting',
    stopping: mode === 'stopping',
    transcript: active
      ? live.text.length > 0
        ? live.text
        : live.interim
      : '',
    statusLine,
    error,
    hint: btwVoiceHint({
      engine: live.engine,
      ready: live.ready,
      supported: live.supported,
      tinyasrModel: tinyasrModel.status,
    }),
    disclosure:
      live.ready && live.supported
        ? btwVoiceDisclosure(live.engine, 'mobile')
        : null,
    start,
    stop,
    cancel,
  };
}
