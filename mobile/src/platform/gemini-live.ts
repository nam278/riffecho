/**
 * Gemini Live engine for **Máy nghe** (mobile spec §8.5, ticket #173):
 * ephemeral-token WebSocket transcription over the take's own mic stream,
 * mirroring the extension's `useLiveTranscript` Gemini path. The API key
 * only ever travels in the `x-goog-api-key` header of the token-mint
 * request (from the shared `ai:key:gemini` store) — never in the WebSocket
 * URL, page, or logs. Audio leaves the device only while this engine is
 * the selected one and a take is recording; nothing is persisted.
 */
import {
  AiError,
  GEMINI_PROVIDER,
  providerSupportsLiveTranscription,
  requestAiJson,
} from '@riff/lib/ai';
import {
  applyLiveServerEvent,
  buildLiveAudioMessage,
  buildLiveAudioStreamEndMessage,
  buildLiveTranscribeSetupMessage,
  buildLiveTranscribeTokenRequest,
  createLiveTranscriptState,
  liveTranscriptText,
  parseLiveServerMessage,
  parseLiveTranscribeToken,
  resolveLiveTranscriptionModel,
  liveTranscribeSocketUrl,
  type LiveTranscriptState,
} from '@riff/lib/live-transcribe';
import { AUTO_STOP_MAX_MS } from '@riff/lib/recorder';
import type { RiffStorage } from '@riff/lib/storage';

import { audioContextCtor } from '@/platform/audio-context';
import { nativeFetch } from '@/platform/native-http';

// Same values as the extension (features/ai/constants +
// features/drill/hooks/useLiveTranscript); mobile cannot import features/.
const TOKEN_TIMEOUT_MS = 15_000;
const SETUP_TIMEOUT_MS = 5_000;
const STOP_WAIT_MS = 1_500;
// Audio held until setup completes: a whole take at the recorder's cap, in the
// worklet's ~100 ms chunks, so a slow token or socket never drops the start.
const PENDING_MAX_CHUNKS = AUTO_STOP_MAX_MS / 100;
const WORKLET_FILE = 'live-transcribe-worklet.js';
const WORKLET_PROCESSOR = 'riff-live-transcribe';

export const GEMINI_ERROR_KEY_MISSING =
  'Chưa có API key Google Gemini cho Máy nghe. Thêm key trong Cài đặt → AI; bản ghi vẫn nằm trên máy.';
export const GEMINI_ERROR_KEY_INVALID =
  'Key Google Gemini không đúng hoặc không đủ quyền. Kiểm tra lại trong Cài đặt → AI; bản ghi vẫn nằm trên máy.';
export const GEMINI_ERROR_FAILED =
  'Không kết nối được nghe trực tiếp; bản ghi vẫn nằm trên máy.';
/** Capture-stage failure (no AudioContext / worklet load), distinct from a socket failure. */
export const GEMINI_ERROR_CAPTURE =
  'Máy nghe trực tiếp chưa khởi động được trên thiết bị này; bản ghi vẫn nằm trên máy.';
export const GEMINI_ERROR_UNSUPPORTED =
  'Máy nghe trực tiếp chưa sẵn sàng trên thiết bị này; bản ghi vẫn nằm trên máy.';

export type GeminiTokenStorage = Pick<RiffStorage, 'getIndex' | 'getAiKey'>;

/**
 * Mobile-local mint result: extends the shared token response with
 * `key-invalid` so a rejected key gets its own copy instead of the generic
 * connection failure (the shared lib type stays untouched).
 */
export type GeminiMintResult =
  | { ok: true; token: string; modelId: string }
  | {
      ok: false;
      reason: 'key-missing' | 'key-invalid' | 'unsupported' | 'failed';
    };

/** Mint a short-lived Live token exactly like the extension background. */
export async function mintGeminiLiveToken(deps: {
  storage: GeminiTokenStorage;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  now?: Date;
}): Promise<GeminiMintResult> {
  const { storage } = deps;
  let settings;
  try {
    settings = (await storage.getIndex()).settings;
  } catch {
    return { ok: false, reason: 'failed' };
  }
  if (!settings.aiLivePreferAi) {
    return { ok: false, reason: 'unsupported' };
  }
  if (!providerSupportsLiveTranscription(GEMINI_PROVIDER)) {
    return { ok: false, reason: 'unsupported' };
  }
  let apiKey: string | null;
  try {
    apiKey = await storage.getAiKey(GEMINI_PROVIDER.id);
  } catch {
    return { ok: false, reason: 'failed' };
  }
  if (apiKey === null) {
    return { ok: false, reason: 'key-missing' };
  }
  const modelId = resolveLiveTranscriptionModel(settings.aiLiveModel);
  const request = buildLiveTranscribeTokenRequest(deps.now ?? new Date(), modelId);
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    deps.timeoutMs ?? TOKEN_TIMEOUT_MS,
  );
  try {
    const payload = await requestAiJson(
      deps.fetchImpl ?? nativeFetch,
      request.url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(request.body),
      },
      controller.signal,
    );
    const token = parseLiveTranscribeToken(payload);
    return token === null
      ? { ok: false, reason: 'failed' }
      : { ok: true, token, modelId };
  } catch (error) {
    // 401/403 from the token endpoint means the stored key itself was
    // rejected — say so (and where to fix it) instead of blaming the network.
    if (
      error instanceof AiError &&
      (error.kind === 'unauthorized' || error.kind === 'forbidden')
    ) {
      return { ok: false, reason: 'key-invalid' };
    }
    return { ok: false, reason: 'failed' };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Key-presence probe for the Nghe & Nói tab: a storage read failure must not
 * masquerade as "no key" (extension shows a distinct read-failed state).
 */
export type GeminiKeyProbe = 'configured' | 'missing' | 'read-failed';

export async function probeGeminiKey(
  storage: GeminiTokenStorage,
): Promise<GeminiKeyProbe> {
  try {
    return (await storage.getAiKey(GEMINI_PROVIDER.id)) !== null
      ? 'configured'
      : 'missing';
  } catch {
    return 'read-failed';
  }
}

/**
 * Server frames may arrive as text, ArrayBuffer, or Blob (the default
 * binaryType) depending on the socket — the extension's hook reads all
 * three. Dropping Blob frames (an earlier mobile simplification) made
 * `setupComplete` invisible on iOS: the session connected, sent setup,
 * and then "timed out" waiting for a reply it had already received.
 */
export async function readServerText(data: unknown): Promise<string | null> {
  if (typeof data === 'string') {
    return data;
  }
  if (data instanceof ArrayBuffer) {
    return new TextDecoder().decode(data);
  }
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    return data.text();
  }
  return null;
}

export type GeminiLiveSessionStartOptions = {
  stream: MediaStream;
  /** Combined finals+interim text on every server transcript event. */
  onInterim: (text: string) => void;
  /** Fired once the server completes setup (status → listening). */
  onLive: () => void;
  onError: (message: string) => void;
};

export type GeminiLiveSession = {
  start: (options: GeminiLiveSessionStartOptions) => Promise<void>;
  stop: () => Promise<string>;
  cancel: () => Promise<void>;
};

export function createGeminiLiveSession(deps: {
  storage: GeminiTokenStorage;
}): GeminiLiveSession {
  let state: LiveTranscriptState = createLiveTranscriptState();
  let context: AudioContext | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let node: AudioWorkletNode | null = null;
  let gain: GainNode | null = null;
  let socket: WebSocket | null = null;
  let pending: ArrayBuffer[] = [];
  let setupComplete = false;
  let finishing = false;
  let closed = false;
  let setupTimer: number | null = null;
  let stopTimer: number | null = null;
  let stopResolve: ((text: string) => void) | null = null;
  let callbacks: GeminiLiveSessionStartOptions | null = null;

  const clearTimers = () => {
    if (setupTimer !== null) window.clearTimeout(setupTimer);
    if (stopTimer !== null) window.clearTimeout(stopTimer);
    setupTimer = null;
    stopTimer = null;
  };

  const settleStop = () => {
    const resolve = stopResolve;
    stopResolve = null;
    resolve?.(liveTranscriptText(state));
  };

  const teardownAudio = () => {
    try {
      source?.disconnect();
    } catch {
      // Already disconnected.
    }
    try {
      node?.disconnect();
    } catch {
      // Already disconnected.
    }
    try {
      gain?.disconnect();
    } catch {
      // Already disconnected.
    }
    source = null;
    node = null;
    gain = null;
    if (context !== null && context.state !== 'closed') {
      void context.close().catch(() => undefined);
    }
    context = null;
  };

  const closeSocket = () => {
    const current = socket;
    socket = null;
    try {
      current?.close();
    } catch {
      // Already closed.
    }
  };

  const fail = (message: string) => {
    if (closed) return;
    closed = true;
    clearTimers();
    pending = [];
    callbacks?.onError(message);
    teardownAudio();
    closeSocket();
    settleStop();
  };

  const sendJson = (value: unknown): boolean => {
    if (socket === null || socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      socket.send(JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  };

  const flushPending = (): boolean => {
    for (const chunk of pending) {
      if (!sendJson(buildLiveAudioMessage(new Uint8Array(chunk)))) {
        return false;
      }
    }
    pending = [];
    return true;
  };

  const armStopTimer = () => {
    if (stopTimer !== null) window.clearTimeout(stopTimer);
    stopTimer = window.setTimeout(() => {
      stopTimer = null;
      closed = true;
      teardownAudio();
      closeSocket();
      settleStop();
    }, STOP_WAIT_MS);
  };

  const beginFinish = () => {
    if (closed || finishing) return;
    finishing = true;
    if (setupComplete) {
      if (!sendJson(buildLiveAudioStreamEndMessage())) {
        fail(GEMINI_ERROR_FAILED);
        return;
      }
      armStopTimer();
    }
    // Not set up yet: the setup-complete handler flushes + ends the stream;
    // the setup timer bounds the wait in the error state.
  };

  const handleServerEvent = (event: ReturnType<typeof parseLiveServerMessage>) => {
    if (event === null || closed) return;
    switch (event.type) {
      case 'setup-complete': {
        if (setupComplete) return;
        setupComplete = true;
        if (setupTimer !== null) {
          window.clearTimeout(setupTimer);
          setupTimer = null;
        }
        if (!flushPending()) {
          fail(GEMINI_ERROR_FAILED);
          return;
        }
        callbacks?.onLive();
        if (finishing) {
          if (!sendJson(buildLiveAudioStreamEndMessage())) {
            fail(GEMINI_ERROR_FAILED);
            return;
          }
          armStopTimer();
        }
        return;
      }
      case 'interim':
      case 'final': {
        state = applyLiveServerEvent(state, event);
        callbacks?.onInterim(liveTranscriptText(state));
        return;
      }
      case 'error': {
        fail(GEMINI_ERROR_FAILED);
        return;
      }
      case 'go-away': {
        beginFinish();
        return;
      }
    }
  };

  const startCapture = async (stream: MediaStream): Promise<void> => {
    const Ctor = audioContextCtor();
    if (!Ctor) {
      throw new Error('no-audio-context');
    }
    // iOS WKWebView ignores the requested 16 kHz (hardware rate wins), so
    // accept the ACTUAL rate and let the worklet resample to 16 kHz —
    // the strict rate check the extension uses would fail every session
    // on iOS before audio ever flows.
    context = new Ctor({ sampleRate: 16_000 });
    await context.audioWorklet.addModule(WORKLET_FILE);
    if (closed) {
      throw new Error('cancelled');
    }
    source = context.createMediaStreamSource(stream);
    node = new AudioWorkletNode(context, WORKLET_PROCESSOR, {
      processorOptions: { inputSampleRate: context.sampleRate },
    });
    gain = context.createGain();
    gain.gain.value = 0;
    node.port.onmessage = (messageEvent: MessageEvent) => {
      const data: unknown = messageEvent.data;
      if (closed || finishing || !(data instanceof ArrayBuffer) || data.byteLength === 0) {
        return;
      }
      if (!setupComplete) {
        pending.push(data);
        if (pending.length > PENDING_MAX_CHUNKS) {
          pending.shift();
        }
        return;
      }
      sendJson(buildLiveAudioMessage(new Uint8Array(data)));
    };
    source.connect(node);
    node.connect(gain);
    gain.connect(context.destination);
    await context.resume();
    if (closed) {
      throw new Error('cancelled');
    }
  };

  return {
    start: async (options) => {
      callbacks = options;
      state = createLiveTranscriptState();
      pending = [];
      setupComplete = false;
      finishing = false;
      closed = false;
      const tokenPromise = mintGeminiLiveToken({ storage: deps.storage });
      try {
        await startCapture(options.stream);
      } catch {
        if (closed) {
          throw new Error('cancelled');
        }
        fail(GEMINI_ERROR_CAPTURE);
        throw new Error(GEMINI_ERROR_CAPTURE);
      }
      const response = await tokenPromise.then(
        (value) => value,
        () => ({ ok: false as const, reason: 'failed' as const }),
      );
      if (closed) {
        throw new Error('cancelled');
      }
      if (!response.ok) {
        const message =
          response.reason === 'key-missing'
            ? GEMINI_ERROR_KEY_MISSING
            : response.reason === 'key-invalid'
              ? GEMINI_ERROR_KEY_INVALID
              : response.reason === 'unsupported'
                ? GEMINI_ERROR_UNSUPPORTED
                : GEMINI_ERROR_FAILED;
        fail(message);
        throw new Error(message);
      }
      const ws = new WebSocket(liveTranscribeSocketUrl(response.token));
      socket = ws;
      setupTimer = window.setTimeout(() => {
        if (!setupComplete && !closed) {
          fail(GEMINI_ERROR_FAILED);
          // Wake a stop() that is waiting on setup.
          settleStop();
        }
      }, SETUP_TIMEOUT_MS);
      ws.onopen = () => {
        if (!sendJson(buildLiveTranscribeSetupMessage(response.modelId))) {
          fail(GEMINI_ERROR_FAILED);
        }
      };
      ws.onmessage = (messageEvent: MessageEvent) => {
        void (async () => {
          const text = await readServerText(messageEvent.data);
          if (text === null || closed) return;
          let parsed: unknown;
          try {
            parsed = JSON.parse(text) as unknown;
          } catch {
            return;
          }
          handleServerEvent(parseLiveServerMessage(parsed));
        })();
      };
      ws.onerror = () => {
        // Dev-only stage diagnostics (no token/key material): which layer
        // closed the socket helps tell a device bug from a server/network
        // rejection while debugging. Production stays silent.
        if (import.meta.env.DEV) {
          console.warn('[riff-live] socket error');
        }
        if (!closed) {
          fail(GEMINI_ERROR_FAILED);
        }
      };
      ws.onclose = (closeEvent: CloseEvent) => {
        if (import.meta.env.DEV && !(finishing && setupComplete)) {
          console.warn('[riff-live] socket closed', closeEvent.code);
        }
        if (closed) return;
        if (finishing && setupComplete) {
          closed = true;
          clearTimers();
          teardownAudio();
          settleStop();
        } else {
          fail(GEMINI_ERROR_FAILED);
        }
      };
    },
    stop: async () => {
      if (closed) {
        return liveTranscriptText(state);
      }
      const stopped = new Promise<string>((resolve) => {
        stopResolve = resolve;
      });
      beginFinish();
      const text = await stopped;
      teardownAudio();
      return text;
    },
    cancel: async () => {
      closed = true;
      clearTimers();
      pending = [];
      teardownAudio();
      closeSocket();
      settleStop();
      callbacks = null;
    },
  };
}
