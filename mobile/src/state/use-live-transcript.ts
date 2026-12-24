/**
 * **Máy nghe** session state for Luyện (mobile spec §6.5): the live partials
 * while recording, then the settled transcript for the take. The engine is
 * the one chosen in Settings → Nghe & Nói (`settings.aiLivePreferAi`): Chrome/OS
 * on-device by default, Google Gemini Live when **Ưu tiên AI** is on — a
 * failure in the chosen engine surfaces as an error, never a silent switch
 * to the other engine. Transcript stays in memory for the current take
 * only — never persisted.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { dictationWordCount } from '@riff/lib/dictation';
import type {
  LiveTranscriptEngine,
  LiveTranscriptStatus,
} from '@riff/lib/live-transcribe';

import {
  createGeminiLiveSession,
  GEMINI_ERROR_FAILED,
  type GeminiTokenStorage,
} from '@/platform/gemini-live';
import {
  createOsSpeechSession,
  osSpeechAvailability,
  type SpeechAvailability,
} from '@/platform/speech-engine';

export type LiveTranscriptView = {
  /** False until the availability probe finished. */
  ready: boolean;
  /**
   * Whether the chosen engine can attempt a session: on-device needs the
   * OS recognizer available; Gemini is always attemptable (a missing key
   * or dead network surfaces as the session error, not a silent no-op).
   */
  supported: boolean;
  status: LiveTranscriptStatus;
  /** Latest live partial while recording. */
  interim: string;
  /** Settled transcript of the finished take. */
  text: string;
  error: string | null;
  engine: LiveTranscriptEngine;
  /** `stream` is the take's own mic stream, required by the Gemini engine. */
  startSession: (stream?: MediaStream) => Promise<void>;
  stopSession: () => Promise<string>;
  resetSession: () => Promise<void>;
};

type LiveSessionHandle = {
  stop: () => Promise<string>;
  cancel: () => Promise<void>;
};

export function useLiveTranscript(
  storage: GeminiTokenStorage,
): LiveTranscriptView {
  const [ready, setReady] = useState(false);
  const [availability, setAvailability] =
    useState<SpeechAvailability | null>(null);
  const [engine, setEngine] = useState<LiveTranscriptEngine>('device');
  const [status, setStatus] = useState<LiveTranscriptStatus>('idle');
  const [interim, setInterim] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const sessionRef = useRef<LiveSessionHandle | null>(null);
  const failedRef = useRef(false);
  // Set when the settings probe itself failed: starting would silently run
  // the default device engine while Ưu tiên AI may be on — surface instead.
  const probeFailedRef = useRef(false);
  const interimRef = useRef('');
  // Engine chosen by the last probe (Settings → Nghe & Nói). Player remounts per
  // route, so the probe at mount is authoritative for the whole screen.
  const engineRef = useRef<LiveTranscriptEngine>('device');
  // Superseded-session guard: reset/new-start/unmount bump this so a late
  // settle of an older session (start, stop or callback) is swallowed
  // instead of landing on the next sentence.
  const startGenerationRef = useRef(0);
  // Stop keeps the session current (its errors and final text still count)
  // but its pending start and live partials no longer matter.
  const stoppedRef = useRef(false);

  const refreshAvailability = useCallback(async () => {
    let preferAi = false;
    try {
      preferAi = (await storage.getIndex()).settings.aiLivePreferAi;
      probeFailedRef.current = false;
    } catch {
      // Never swallow: falling back to the device engine here would run a
      // different engine than Settings chose, with no visible trace.
      probeFailedRef.current = true;
      setError('Không đọc được lựa chọn Máy nghe trong Cài đặt.');
      setStatus('error');
    }
    const nextEngine: LiveTranscriptEngine = preferAi ? 'gemini' : 'device';
    engineRef.current = nextEngine;
    setEngine(nextEngine);
    const next = await osSpeechAvailability();
    setAvailability(next);
    setReady(true);
    return next;
  }, [storage]);

  useEffect(() => {
    void refreshAvailability();
    return () => {
      startGenerationRef.current += 1;
      const session = sessionRef.current;
      sessionRef.current = null;
      if (session !== null) {
        void session.cancel().catch(() => undefined);
      }
    };
  }, [refreshAvailability]);

  const startSession = useCallback(
    async (stream?: MediaStream) => {
      const gen = ++startGenerationRef.current;
      const isCurrent = () => gen === startGenerationRef.current;
      failedRef.current = false;
      stoppedRef.current = false;
      interimRef.current = '';
      setInterim('');
      setText('');
      setError(null);
      setStatus('connecting');
      const isStarting = () => isCurrent() && !stoppedRef.current;

      const onPartial = (partial: string) => {
        if (!isStarting()) return;
        interimRef.current = partial;
        setInterim(partial);
        setStatus((current) =>
          current === 'error' ? current : 'listening',
        );
      };
      const onError = (message: string) => {
        if (!isCurrent()) return;
        failedRef.current = true;
        setError(message);
        setStatus('error');
      };
      const onLive = () => {
        if (!isStarting()) return;
        setStatus((current) =>
          current === 'error' ? current : 'listening',
        );
      };

      if (probeFailedRef.current) {
        onError(
          'Không đọc được lựa chọn Máy nghe trong Cài đặt — hãy kiểm tra lại trong Cài đặt → Nghe & Nói.',
        );
        return;
      }

      try {
        if (engineRef.current === 'gemini') {
          if (stream === undefined) {
            onError(GEMINI_ERROR_FAILED);
            return;
          }
          const session = createGeminiLiveSession({ storage });
          sessionRef.current = session;
          await session.start({
            stream,
            onInterim: onPartial,
            onLive,
            onError,
          });
        } else {
          const session = createOsSpeechSession();
          sessionRef.current = session;
          await session.start({
            language: 'en-US',
            onPartial,
            onError,
          });
        }
        if (!isStarting()) return;
        // A successful start (including a legacy-retry recovery) clears any
        // error latched during the attempt, so Kiểm tra is not blocked by a
        // path that ultimately worked.
        failedRef.current = false;
        setError(null);
        setStatus('listening');
      } catch (sessionError) {
        // Superseded (reset/stopped/restarted meanwhile): swallow — notably
        // the engine's 'cancelled' sentinel must never become alert text.
        // A real failure cut short by stop() is reported by the engine's
        // stop() through onError.
        if (!isStarting()) return;
        failedRef.current = true;
        setError(
          sessionError instanceof Error && sessionError.message
            ? sessionError.message
            : 'Máy nghe không khởi động được.',
        );
        setStatus('error');
      }
    },
    [storage],
  );

  const stopSession = useCallback(async (): Promise<string> => {
    const gen = startGenerationRef.current;
    const failedBeforeStop = failedRef.current;
    stoppedRef.current = true;
    const session = sessionRef.current;
    sessionRef.current = null;
    let finalText = interimRef.current;
    if (session !== null) {
      finalText = (await session.stop()) || finalText;
    }
    if (gen !== startGenerationRef.current) return finalText;
    setText(finalText);
    setInterim('');
    interimRef.current = '';
    // An error raised while stopping leaves heard text checkable: it stays
    // in `error` as a hint.
    const failed =
      failedRef.current &&
      (failedBeforeStop || dictationWordCount(finalText) === 0);
    setStatus(failed ? 'error' : 'done');
    failedRef.current = false;
    return finalText;
  }, []);

  const resetSession = useCallback(async () => {
    startGenerationRef.current += 1;
    const session = sessionRef.current;
    sessionRef.current = null;
    failedRef.current = false;
    interimRef.current = '';
    setInterim('');
    setText('');
    setError(null);
    setStatus('idle');
    if (session !== null) {
      await session.cancel().catch(() => undefined);
    }
  }, []);

  return {
    ready,
    supported:
      engine === 'gemini' ? true : (availability?.available ?? false),
    status,
    interim,
    text,
    error,
    engine,
    startSession,
    stopSession,
    resetSession,
  };
}
