/**
 * OS speech engine for **Máy nghe** (mobile spec §8.5, spike #170):
 * on-device `en-US` recognition via `@capgo/capacitor-speech-recognition`.
 * Only on-device routes are ever used (modern SpeechAnalyzer first, legacy
 * `SFSpeechRecognizer` as the one retry) — never a silent server fallback,
 * so the “Trên máy” badge stays truthful. The spike proved the plugin's
 * `start()` resolves `undefined` (not a rejection) when the recognizer dies
 * at init on the simulator, with the real failure arriving on the `error`
 * event; sessions therefore treat either signal as a failed start.
 */
import { SpeechRecognition } from '@capgo/capacitor-speech-recognition';
import type { PluginListenerHandle } from '@capacitor/core';

export type SpeechEngineId = 'os' | 'gemini';

export type SpeechAvailability =
  | { available: true; onDevice: boolean }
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

export type SpeechEngine = {
  id: SpeechEngineId;
  availability: () => Promise<SpeechAvailability>;
  createSession: () => SpeechSession;
};

const LANGUAGE = 'en-US' as const;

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
      return { available: true, onDevice: true };
    }
    const legacy = await SpeechRecognition.isOnDeviceRecognitionAvailable({
      language: LANGUAGE,
      preferLegacyRecognizer: true,
    });
    if (legacy.available) {
      return { available: true, onDevice: true };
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
  let onPartial: ((text: string) => void) | null = null;
  let onError: ((message: string) => void) | null = null;
  let started = false;
  let readyWaiters: Array<() => void> = [];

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

  const attemptStart = async (preferLegacy: boolean): Promise<void> => {
    failedMessage = null;
    const result = await SpeechRecognition.start({
      language: LANGUAGE,
      partialResults: true,
      popup: false,
      useOnDeviceRecognition: true,
      preferLegacyRecognizer: preferLegacy,
    });
    if (result === undefined || failedMessage !== null) {
      throw new SpeechStartError(
        failedMessage ?? 'Máy nghe không khởi động được.',
      );
    }
  };

  return {
    start: async (options) => {
      onPartial = options.onPartial;
      onError = options.onError ?? null;
      lastText = '';
      failedMessage = null;
      await detach();
      handles = [
        await SpeechRecognition.addListener('partialResults', (event) => {
          const text = composePartial(event);
          if (text) {
            lastText = text;
            onPartial?.(text);
          }
        }),
        await SpeechRecognition.addListener('error', (event) => {
          failedMessage = errorMessage(event.code, event.message);
          onError?.(failedMessage);
        }),
        await SpeechRecognition.addListener(
          'readyForNextSession',
          () => {
            const waiters = readyWaiters;
            readyWaiters = [];
            for (const waiter of waiters) {
              waiter();
            }
          },
        ),
        await SpeechRecognition.addListener('listeningState', (event) => {
          if (event.reason === 'error' && failedMessage === null) {
            failedMessage =
              event.errorCode !== undefined
                ? errorMessage(event.errorCode, '')
                : 'Máy nghe gặp lỗi.';
            onError?.(failedMessage);
          }
        }),
      ];
      try {
        await attemptStart(false);
      } catch {
        // One legacy retry (still on-device); the modern path is the only
        // route looser than this, and it is never taken silently. Wait for
        // the recognizer to tear down first — starting over a dying
        // session only earns “already running”.
        await waitForReady(1_500);
        try {
          await attemptStart(true);
        } catch {
          const message = failedMessage ?? 'Máy nghe không khởi động được.';
          await detach();
          started = false;
          throw new SpeechStartError(message);
        }
      }
      started = true;
    },
    stop: async () => {
      if (!started) {
        await detach();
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

export const osSpeechEngine: SpeechEngine = {
  id: 'os',
  availability: osSpeechAvailability,
  createSession: createOsSpeechSession,
};
