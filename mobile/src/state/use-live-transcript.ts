/**
 * **Máy nghe** session state for Luyện (mobile spec §6.5): the OS engine's
 * live partials while recording, then the settled transcript for the take.
 * Transcript stays in memory for the current take only — never persisted.
 * The Gemini engine joins in #173 behind this same shape.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { LiveTranscriptEngine, LiveTranscriptStatus } from '@riff/lib/live-transcribe';

import {
  osSpeechAvailability,
  osSpeechEngine,
  type SpeechAvailability,
  type SpeechSession,
} from '@/platform/speech-engine';

export type LiveTranscriptView = {
  /** False until the availability probe finished. */
  ready: boolean;
  supported: boolean;
  status: LiveTranscriptStatus;
  /** Latest live partial while recording. */
  interim: string;
  /** Settled transcript of the finished take. */
  text: string;
  error: string | null;
  engine: LiveTranscriptEngine;
  availability: SpeechAvailability | null;
  startSession: () => Promise<void>;
  stopSession: () => Promise<string>;
  resetSession: () => Promise<void>;
  refreshAvailability: () => Promise<SpeechAvailability>;
};

export function useLiveTranscript(): LiveTranscriptView {
  const [ready, setReady] = useState(false);
  const [availability, setAvailability] = useState<SpeechAvailability | null>(null);
  const [status, setStatus] = useState<LiveTranscriptStatus>('idle');
  const [interim, setInterim] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const sessionRef = useRef<SpeechSession | null>(null);
  const failedRef = useRef(false);
  const interimRef = useRef('');
  // Superseded-start guard: reset/stop/new-start bump this so a late
  // settle of an older startSession (success OR the engine's 'cancelled'
  // sentinel) is swallowed instead of overwriting fresh state or showing
  // the sentinel as an alert.
  const startGenerationRef = useRef(0);

  const refreshAvailability = useCallback(async () => {
    const next = await osSpeechAvailability();
    setAvailability(next);
    setReady(true);
    return next;
  }, []);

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

  const startSession = useCallback(async () => {
    const gen = ++startGenerationRef.current;
    const isCurrent = () => gen === startGenerationRef.current;
    failedRef.current = false;
    interimRef.current = '';
    setInterim('');
    setText('');
    setError(null);
    setStatus('connecting');
    const session = osSpeechEngine.createSession();
    sessionRef.current = session;
    try {
      await session.start({
        language: 'en-US',
        onPartial: (partial) => {
          if (!isCurrent()) return;
          interimRef.current = partial;
          setInterim(partial);
          setStatus((current) => (current === 'error' ? current : 'listening'));
        },
        onError: (message) => {
          if (!isCurrent()) return;
          failedRef.current = true;
          setError(message);
          setStatus('error');
        },
      });
      if (!isCurrent()) return;
      // A successful start (including a legacy-retry recovery) clears any
      // error latched during the attempt, so Kiểm tra is not blocked by a
      // path that ultimately worked.
      failedRef.current = false;
      setError(null);
      setStatus('listening');
    } catch (sessionError) {
      // Superseded (reset/stopped/restarted meanwhile): swallow — notably
      // the engine's 'cancelled' sentinel must never become alert text.
      if (!isCurrent()) return;
      failedRef.current = true;
      setError(
        sessionError instanceof Error && sessionError.message
          ? sessionError.message
          : 'Máy nghe không khởi động được.',
      );
      setStatus('error');
    }
  }, []);

  const stopSession = useCallback(async (): Promise<string> => {
    startGenerationRef.current += 1;
    const session = sessionRef.current;
    sessionRef.current = null;
    let finalText = interimRef.current;
    if (session !== null) {
      finalText = (await session.stop()) || finalText;
    }
    setText(finalText);
    setInterim('');
    interimRef.current = '';
    if (failedRef.current) {
      setStatus('error');
    } else {
      setStatus('done');
    }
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
    supported: availability?.available ?? false,
    status,
    interim,
    text,
    error,
    engine: 'device',
    availability,
    startSession,
    stopSession,
    resetSession,
    refreshAvailability,
  };
}
