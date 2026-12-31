/**
 * Voice input for `/btw` in the extension (2027-01-01).
 *
 * Uses the same Máy nghe engine selection as Luyện (`gemini > tinyasr >
 * device`) and the same disclosure; never falls back silently. The spoken
 * text is composed into the chat draft only — audio and transcript are not
 * stored. The microphone stream exists only while the learner is speaking.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { useMicPermission } from '@/features/drill/hooks/recorder/use-mic-permission';
import {
  microphoneFeatureAllowed,
  queryMicPermission,
  waitForYouTubeTabActive,
} from '@/features/drill/hooks/recorder/recorder-browser';
import { useLiveTranscript } from '@/features/drill/hooks/useLiveTranscript';
import { useAiProviderPreference } from '@/features/ai/hooks/useAiProviderPreference';
import { useTinyasrModel } from '@/features/tinyasr/useTinyasrModel';
import {
  BTW_VOICE_MAX_LENGTH,
  BTW_VOICE_MAX_MS,
  btwVoiceDisclosure,
  btwVoiceErrorCopy,
  btwVoiceHint,
  composeBtwVoiceDraft,
  type BtwVoiceErrorKind,
  type BtwVoiceView,
} from '@/lib/btw-voice';
import { resolveDeviceSpeechSupport } from '@/lib/device-speech';
import {
  resolveLiveTranscriptEngine,
  type LiveTranscriptEngine,
} from '@/lib/live-transcribe';
import {
  MIC_CONSTRAINTS,
  classifyMicFailure,
  type MicFailureKind,
} from '@/lib/recorder';

export type UseBtwVoiceOptions = {
  open: boolean;
  draft: string;
  onDraftChange: (draft: string) => void;
  /** True while the chat is waiting for an AI answer. */
  disabled?: boolean;
  surface?: 'panel' | 'popup';
  inPageFrame?: boolean;
};

type VoiceMode = 'idle' | 'requesting' | 'listening' | 'stopping';

function errorKindForMicFailure(kind: MicFailureKind): BtwVoiceErrorKind {
  if (kind === 'policy-blocked') return 'policy';
  if (kind === 'not-found') return 'mic-not-found';
  if (kind === 'denied') return 'permission';
  return 'mic-failed';
}

export function useBtwVoice(options: UseBtwVoiceOptions): BtwVoiceView {
  const {
    open,
    draft,
    onDraftChange,
    disabled = false,
    surface = 'panel',
    inPageFrame = false,
  } = options;

  const provider = useAiProviderPreference();
  const tinyasrModel = useTinyasrModel();
  const engine: LiveTranscriptEngine = resolveLiveTranscriptEngine({
    preferAi: provider.preferAi,
    tinyasr: provider.tinyasr,
  });
  const supported =
    provider.ready &&
    (engine === 'gemini'
      ? provider.supportsLiveTranscription
      : engine === 'tinyasr'
        ? true
        : resolveDeviceSpeechSupport().onDevice);
  const live = useLiveTranscript({
    enabled: supported,
    engine,
    inPageFrame,
  });

  const noop = useCallback(() => {}, []);
  const {
    micPermission,
    requestPermission,
    cancelWait,
    closePage,
  } = useMicPermission({
    onGranted: noop,
    onDenied: noop,
    onWaiting: noop,
  });

  const [mode, setModeState] = useState<VoiceMode>('idle');
  const [error, setError] = useState<string | null>(null);
  const modeRef = useRef<VoiceMode>('idle');
  const runIdRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const baseDraftRef = useRef('');
  const timerRef = useRef<number | null>(null);
  const permissionPendingRef = useRef(false);

  const openRef = useRef(open);
  openRef.current = open;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const onDraftChangeRef = useRef(onDraftChange);
  onDraftChangeRef.current = onDraftChange;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const supportedRef = useRef(supported);
  supportedRef.current = supported;
  const readyRef = useRef(provider.ready);
  readyRef.current = provider.ready;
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
    try {
      liveRef.current.stop();
    } catch {
      finishRun(btwVoiceErrorCopy('engine', 'extension'));
      liveRef.current.clear();
    }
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
    if (permissionPendingRef.current) {
      permissionPendingRef.current = false;
      cancelWait();
      closePage();
    }
    releaseStream();
    if (modeRef.current !== 'idle') {
      setMode('idle');
    }
    if (liveRef.current.status !== 'idle') {
      liveRef.current.clear();
    }
    setError(null);
  }, [cancelWait, clearTimer, closePage, releaseStream, setMode]);

  const start = useCallback(() => {
    if (
      modeRef.current !== 'idle' ||
      !openRef.current ||
      disabledRef.current ||
      !readyRef.current ||
      !supportedRef.current
    ) {
      return;
    }
    setError(null);
    baseDraftRef.current = draftRef.current;
    const runId = (runIdRef.current += 1);
    setMode('requesting');

    void (async () => {
      try {
        if (surface === 'panel') {
          if (inPageFrame && microphoneFeatureAllowed() === false) {
            if (runIdRef.current !== runId) return;
            setMode('idle');
            setError(btwVoiceErrorCopy('policy', 'extension'));
            return;
          }
          permissionPendingRef.current = true;
          const result = await requestPermission(
            () => runIdRef.current === runId && openRef.current,
          );
          permissionPendingRef.current = false;
          if (runIdRef.current !== runId) {
            return;
          }
          if (result.kind !== 'granted') {
            setMode('idle');
            if (result.kind !== 'cancelled') {
              setError(btwVoiceErrorCopy('permission', 'extension'));
            }
            return;
          }
          if (result.pageOpened) {
            const activeTab = await waitForYouTubeTabActive();
            if (runIdRef.current !== runId) {
              return;
            }
            if (!activeTab) {
              setMode('idle');
              setError(btwVoiceErrorCopy('mic-failed', 'extension'));
              return;
            }
          }
        } else {
          const permission = await queryMicPermission();
          if (runIdRef.current !== runId) {
            return;
          }
          if (permission !== 'granted') {
            setMode('idle');
            setError(btwVoiceErrorCopy('popup-permission', 'extension'));
            return;
          }
        }

        if (runIdRef.current !== runId || !openRef.current) {
          return;
        }
        if (inPageFrame && microphoneFeatureAllowed() === false) {
          setMode('idle');
          setError(btwVoiceErrorCopy('policy', 'extension'));
          return;
        }

        const startedAt = Date.now();
        let stream: MediaStream;
        try {
          if (navigator.mediaDevices?.getUserMedia === undefined) {
            throw new Error('media-devices-unavailable');
          }
          stream = await navigator.mediaDevices.getUserMedia({
            audio: MIC_CONSTRAINTS,
          });
        } catch (caught) {
          if (runIdRef.current !== runId) {
            return;
          }
          const microphoneAllowed = inPageFrame
            ? microphoneFeatureAllowed()
            : null;
          const permissionState = await queryMicPermission();
          if (runIdRef.current !== runId) {
            return;
          }
          const failure = classifyMicFailure({
            errorName: (caught as { name?: string } | null)?.name,
            microphoneAllowed,
            permissionState,
            elapsedMs: Date.now() - startedAt,
          });
          setMode('idle');
          setError(
            btwVoiceErrorCopy(errorKindForMicFailure(failure), 'extension'),
          );
          return;
        }

        if (runIdRef.current !== runId || !openRef.current) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }

        streamRef.current = stream;
        setMode('listening');
        startTimer(runId);
        liveRef.current.start(stream);
      } catch {
        if (runIdRef.current !== runId) {
          return;
        }
        permissionPendingRef.current = false;
        setMode('idle');
        setError(btwVoiceErrorCopy('mic-failed', 'extension'));
      }
    })();
  }, [
    inPageFrame,
    requestPermission,
    setMode,
    startTimer,
    surface,
  ]);

  // Live transcript changes: compose into the draft on every partial, then
  // settle on Done or Error. `modeRef` keeps a previous engine/clear pass from
  // re-applying text after the run ended.
  useEffect(() => {
    if (modeRef.current !== 'listening' && modeRef.current !== 'stopping') {
      return;
    }
    if (live.status === 'connecting' || live.status === 'listening') {
      if (modeRef.current === 'listening') {
        onDraftChangeRef.current(
          composeBtwVoiceDraft(
            baseDraftRef.current,
            live.text,
            BTW_VOICE_MAX_LENGTH,
          ),
        );
      }
      return;
    }
    if (live.status === 'done' || live.status === 'error') {
      if (live.status === 'done' || live.text.length > 0) {
        onDraftChangeRef.current(
          composeBtwVoiceDraft(
            baseDraftRef.current,
            live.text,
            BTW_VOICE_MAX_LENGTH,
          ),
        );
      }
      const message =
        live.status === 'error'
          ? (live.error ?? btwVoiceErrorCopy('engine', 'extension'))
          : null;
      finishRun(message);
      liveRef.current.clear();
    }
  }, [finishRun, live.error, live.status, live.text]);

  // A hidden panel/popup must not keep the microphone open.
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

  useEffect(() => {
    if (!open) {
      cancel();
    }
  }, [cancel, open]);

  useEffect(() => {
    cancel();
  }, [cancel, engine]);

  useEffect(
    () => () => {
      runIdRef.current += 1;
      clearTimer();
      if (permissionPendingRef.current) {
        permissionPendingRef.current = false;
        cancelWait();
        closePage();
      }
      releaseStream();
    },
    [cancelWait, clearTimer, closePage, releaseStream],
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

  const engineHint = btwVoiceHint({
    engine,
    ready: provider.ready,
    supported,
    availability: live.availability,
    tinyasrModel: tinyasrModel.status,
    inPageFrame,
  });
  const popupPermissionHint =
    surface === 'popup' &&
    (micPermission === 'denied' || micPermission === 'prompt')
      ? btwVoiceErrorCopy('popup-permission', 'extension')
      : null;

  return {
    ready: provider.ready,
    supported,
    engine,
    active,
    requesting: mode === 'requesting',
    stopping: mode === 'stopping',
    transcript: active ? live.text : '',
    statusLine,
    error,
    hint: engineHint ?? popupPermissionHint,
    disclosure:
      provider.ready && supported
        ? btwVoiceDisclosure(engine, 'extension')
        : null,
    start,
    stop,
    cancel,
  };
}
