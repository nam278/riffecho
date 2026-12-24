/**
 * OS speech engine for **Máy nghe** (mobile spec §8.5, spike #170):
 * on-device `en-US` recognition via `@capgo/capacitor-speech-recognition`.
 * Only on-device routes are ever used (modern SpeechAnalyzer first, legacy
 * `SFSpeechRecognizer` as the one retry) — never a silent server fallback,
 * so the “Trên máy” badge stays truthful. Native `start()` resolves with
 * NO value on success whenever `partialResults: true` (iOS plugin source:
 * `call.resolve()`), so success is never judged by the resolved value — a
 * failed start is a rejection, or an `error` / `listeningState:error` event
 * inside the short grace window after start (exactly how the simulator's
 * init death presents, spike #170). Error events arriving while a start
 * (or its legacy retry) is still in flight are buffered, not reported:
 * only a total failure, or an error after a successful start, reaches the
 * caller.
 */
import { SpeechRecognition } from '@capgo/capacitor-speech-recognition';
import type { PluginListenerHandle } from '@capacitor/core';

export type SpeechAvailability =
  | { available: true }
  | {
      available: false;
      reason: 'unsupported' | 'permission' | 'model-missing';
    };

export type SpeechSessionStartOptions = {
  language: 'en-US';
  onPartial: (text: string) => void;
  onError?: (message: string) => void;
};

export type SpeechSession = {
  start: (options: SpeechSessionStartOptions) => Promise<void>;
  /** Final transcript text (may be empty); never throws. */
  stop: () => Promise<string>;
  cancel: () => Promise<void>;
};

const LANGUAGE = 'en-US' as const;

/** How long an init-death `error` event may take to arrive after `start()`. */
const START_GRACE_MS = 400;
const START_FAILED = 'Máy nghe không khởi động được.';

class SpeechStartError extends Error {}

function errorMessage(code: string | undefined, message: string): string {
  return code ? `Máy nghe không khởi động được (${code}).` : message;
}

export async function osSpeechAvailability(): Promise<SpeechAvailability> {
  try {
    const { available } = await SpeechRecognition.available();
    if (!available) {
      return { available: false, reason: 'unsupported' };
    }
    const permissions = await SpeechRecognition.checkPermissions();
    if (permissions.speechRecognition === 'denied') {
      return { available: false, reason: 'permission' };
    }
    const modern = await SpeechRecognition.isOnDeviceRecognitionAvailable({
      language: LANGUAGE,
    });
    if (modern.available) {
      return { available: true };
    }
    const legacy = await SpeechRecognition.isOnDeviceRecognitionAvailable({
      language: LANGUAGE,
      preferLegacyRecognizer: true,
    });
    if (legacy.available) {
      return { available: true };
    }
    return { available: false, reason: 'model-missing' };
  } catch {
    return { available: false, reason: 'unsupported' };
  }
}

function composePartial(input: {
  matches?: string[];
  accumulated?: string;
  accumulatedText?: string;
}): string {
  if (input.accumulatedText) {
    return input.accumulatedText;
  }
  const current = input.matches?.[0] ?? '';
  const accumulated = input.accumulated ?? '';
  if (accumulated && current && !accumulated.endsWith(current)) {
    return `${accumulated} ${current}`.trim();
  }
  return current || accumulated;
}

export function createOsSpeechSession(): SpeechSession {
  let handles: PluginListenerHandle[] = [];
  let lastText = '';
  let failedMessage: string | null = null;
  /** First failure of this start, rejections included (kept over the retry). */
  let startFailure: string | null = null;
  let onPartial: ((text: string) => void) | null = null;
  let onError: ((message: string) => void) | null = null;
  let started = false;
  let starting = false;
  let generation = 0;
  let readyWaiters: Array<() => void> = [];

  /**
   * Errors arriving while a start (or its legacy retry) is in flight are
   * buffered in `failedMessage`, not reported — reporting the modern
   * attempt's death would latch the caller's error state even when the
   * retry then succeeds. Only a total failure, a post-start error, or a
   * `stop()` that cuts a failed start short reaches `onError`.
   */
  const reportError = (message: string) => {
    if (starting) {
      startFailure ??= message;
    } else {
      onError?.(message);
    }
  };

  const waitForReady = (timeoutMs: number): Promise<void> =>
    new Promise((resolve) => {
      const finish = () => {
        window.clearTimeout(timer);
        readyWaiters = readyWaiters.filter((waiter) => waiter !== finish);
        resolve();
      };
      const timer = window.setTimeout(finish, timeoutMs);
      readyWaiters.push(finish);
    });

  const detach = async () => {
    const current = handles;
    handles = [];
    for (const handle of current) {
      try {
        await handle.remove();
      } catch {
        // Listener already gone.
      }
    }
  };

  const attemptStart = async (
    preferLegacy: boolean,
    gen: number,
  ): Promise<void> => {
    if (gen !== generation) {
      // Cancelled (or superseded) before this attempt even began — e.g.
      // during the legacy-retry teardown wait. Never call the native
      // start on a detached session: it would orphan the recognizer.
      throw new SpeechStartError('cancelled');
    }
    failedMessage = null;
    await SpeechRecognition.start({
      language: LANGUAGE,
      partialResults: true,
      popup: false,
      useOnDeviceRecognition: true,
      preferLegacyRecognizer: preferLegacy,
    });
    // Resolving (even valueless — the `partialResults` success shape) is
    // not proof of life: give an init-death `error` event its grace window.
    await new Promise((resolve) => {
      window.setTimeout(resolve, START_GRACE_MS);
    });
    if (gen !== generation) {
      // Cancelled (or superseded) while the grace window ran: never mark
      // this detached session as started.
      throw new SpeechStartError('cancelled');
    }
    if (failedMessage !== null) {
      throw new SpeechStartError(failedMessage);
    }
  };

  return {
    start: async (options) => {
      onPartial = options.onPartial;
      onError = options.onError ?? null;
      lastText = '';
      failedMessage = null;
      startFailure = null;
      const gen = ++generation;
      await detach();
      // Push each handle as it lands: if a later addListener rejects, the
      // earlier ones are already in `handles` for detach() — assigning the
      // whole array at once would orphan them.
      handles = [];
      try {
        handles.push(
          await SpeechRecognition.addListener('partialResults', (event) => {
            const text = composePartial(event);
            if (text) {
              lastText = text;
              onPartial?.(text);
            }
          }),
        );
        handles.push(
          await SpeechRecognition.addListener('error', (event) => {
            failedMessage = errorMessage(event.code, event.message);
            reportError(failedMessage);
          }),
        );
        handles.push(
          await SpeechRecognition.addListener('readyForNextSession', () => {
            const waiters = readyWaiters;
            readyWaiters = [];
            for (const waiter of waiters) {
              waiter();
            }
          }),
        );
        handles.push(
          await SpeechRecognition.addListener('listeningState', (event) => {
            if (event.reason === 'error' && failedMessage === null) {
              failedMessage =
                event.errorCode !== undefined
                  ? errorMessage(event.errorCode, '')
                  : 'Máy nghe gặp lỗi.';
              reportError(failedMessage);
            }
          }),
        );
      } catch (error) {
        await detach();
        throw error;
      }
      starting = true;
      try {
        await attemptStart(false, gen);
      } catch {
        // One legacy retry (still on-device); the modern path is the only
        // route looser than this, and it is never taken silently. Wait for
        // the recognizer to tear down first — starting over a dying
        // session only earns “already running”.
        if (gen !== generation) {
          starting = false;
          await detach();
          started = false;
          throw new SpeechStartError('cancelled');
        }
        startFailure ??= failedMessage ?? START_FAILED;
        await waitForReady(1_500);
        try {
          await attemptStart(true, gen);
        } catch {
          if (gen !== generation) {
            starting = false;
            await detach();
            started = false;
            throw new SpeechStartError('cancelled');
          }
          const message = failedMessage ?? START_FAILED;
          starting = false;
          await detach();
          started = false;
          onError?.(message);
          throw new SpeechStartError(message);
        }
      }
      starting = false;
      if (gen === generation) {
        started = true;
      }
    },
    stop: async () => {
      if (!started) {
        // Still starting (or already dead): supersede the attempt so it
        // never starts or retries, and still stop the native recognizer.
        // A start that had already failed must not read as a silent take;
        // once text was heard only the running attempt's error counts.
        const failure = !starting
          ? null
          : lastText === ''
            ? startFailure
            : failedMessage;
        generation += 1;
        try {
          await SpeechRecognition.stop();
        } catch {
          // Nothing was running.
        }
        await detach();
        if (failure !== null) {
          onError?.(failure);
        }
        return lastText;
      }
      started = false;
      try {
        await SpeechRecognition.stop();
      } catch {
        // Stopping a dead session is a no-op; final text still readable.
      }
      try {
        const last = await SpeechRecognition.getLastPartialResult();
        if (last.available && last.text) {
          lastText = last.text;
        }
      } catch {
        // Keep the last partial we saw.
      }
      await detach();
      return lastText;
    },
    cancel: async () => {
      generation += 1;
      starting = false;
      started = false;
      lastText = '';
      failedMessage = null;
      try {
        await SpeechRecognition.stop();
      } catch {
        // Already stopped.
      }
      await detach();
    },
  };
}
