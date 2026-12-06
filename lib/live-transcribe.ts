/**
 * Gemini Live transcription contract (v1.30, ticket #112).
 *
 * Pure TypeScript: the token request, constrained WebSocket URL, setup/PCM
 * messages and server-message parser live here so they can be tested without
 * Chrome or a real socket. The background mints the ephemeral token; the
 * panel streams microphone audio straight to Gemini over WSS.
 *
 * Contract checked against ai.google.dev/gemini-api/docs/live (2026-12-06):
 * the ephemeral token is returned as `name` from
 * `POST /v1beta/auth_tokens`; the constrained endpoint accepts it as the
 * `access_token` query parameter; realtime audio is base64 signed 16-bit
 * little-endian PCM at 16 kHz with mime `audio/pcm;rate=16000`; the server
 * reports `setupComplete`, `serverContent.interimInputTranscription`,
 * `serverContent.inputTranscription`, `error` and `goAway`.
 */

import { bytesToBase64 } from './base64';

/** Dedicated transcription model, fixed for the v1.30 core ticket. */
export const LIVE_TRANSCRIBE_MODEL_ID = 'gemini-3.5-transcribe-live';
export const LIVE_TRANSCRIBE_MODEL = `models/${LIVE_TRANSCRIBE_MODEL_ID}`;

export const LIVE_TRANSCRIBE_TOKEN_URL =
  'https://generativelanguage.googleapis.com/v1beta/auth_tokens';

/**
 * Constrained endpoint: the token carries the locked model/config, so the
 * API key never appears in the WebSocket URL.
 */
export const LIVE_TRANSCRIBE_WS_URL =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';

/** The drill target is English, so the token locks English transcription. */
export const LIVE_TRANSCRIBE_LANGUAGE_CODE = 'en-US';

export const LIVE_TRANSCRIBE_SAMPLE_RATE = 16_000;
/** 1,600 samples at 16 kHz = one ~100 ms PCM chunk. */
export const LIVE_TRANSCRIBE_CHUNK_SAMPLES = 1_600;

export const LIVE_TRANSCRIBE_TOKEN_TTL_MS = 30 * 60 * 1000;
export const LIVE_TRANSCRIBE_SESSION_TTL_MS = 60 * 1000;

/** Fresh plain objects so callers can never mutate a shared lock. */
function liveSetup(): Record<string, unknown> {
  return {
    model: LIVE_TRANSCRIBE_MODEL,
    generationConfig: { responseModalities: ['TEXT'] },
    inputAudioTranscription: {
      languageCodes: [LIVE_TRANSCRIBE_LANGUAGE_CODE],
    },
  };
}

export type LiveTranscribeTokenRequest = { type: 'LIVE_TRANSCRIBE_TOKEN' };

export type LiveTranscribeTokenFailureReason =
  | 'unsupported'
  | 'not-configured'
  | 'failed';

export type LiveTranscribeTokenResponse =
  | { ok: true; token: string }
  | { ok: false; reason: LiveTranscribeTokenFailureReason };

const TOKEN_FAILURE_REASONS: ReadonlySet<LiveTranscribeTokenFailureReason> =
  new Set(['unsupported', 'not-configured', 'failed']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function trimmed(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const text = value.trim();
  return text.length > 0 ? text : null;
}

export function isLiveTranscribeTokenRequest(
  value: unknown,
): value is LiveTranscribeTokenRequest {
  return (
    isRecord(value) && value.type === 'LIVE_TRANSCRIBE_TOKEN'
  );
}

export function isLiveTranscribeTokenResponse(
  value: unknown,
): value is LiveTranscribeTokenResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    return typeof value.token === 'string' && value.token.trim().length > 0;
  }
  return (
    value.ok === false &&
    typeof value.reason === 'string' &&
    TOKEN_FAILURE_REASONS.has(
      value.reason as LiveTranscribeTokenFailureReason,
    )
  );
}

function isoAfter(now: Date, durationMs: number): string {
  return new Date(now.getTime() + durationMs).toISOString();
}

/**
 * Provisioning only: no learner audio or text. `expireTime` bounds the whole
 * session, `newSessionExpireTime` bounds when a new connection may start, and
 * the locked setup pins the model/config so the returned token cannot be
 * reused for another purpose.
 */
export function buildLiveTranscribeTokenRequest(
  now: Date = new Date(),
): { url: string; body: Record<string, unknown> } {
  return {
    url: LIVE_TRANSCRIBE_TOKEN_URL,
    body: {
      uses: 1,
      expireTime: isoAfter(now, LIVE_TRANSCRIBE_TOKEN_TTL_MS),
      newSessionExpireTime: isoAfter(
        now,
        LIVE_TRANSCRIBE_SESSION_TTL_MS,
      ),
      bidiGenerateContentSetup: liveSetup(),
    },
  };
}

/** The token is the short-lived `name`; anything empty/malformed is absent. */
export function parseLiveTranscribeToken(payload: unknown): string | null {
  if (!isRecord(payload)) {
    return null;
  }
  return trimmed(payload.name);
}

export function liveTranscribeSocketUrl(token: string): string {
  return `${LIVE_TRANSCRIBE_WS_URL}?access_token=${encodeURIComponent(token)}`;
}

/**
 * The constrained endpoint already holds this setup from the token, but the
 * client still sends it as its first frame. Keeping one builder means the
 * setup can never drift from the token lock.
 */
export function buildLiveTranscribeSetupMessage(): {
  setup: Record<string, unknown>;
} {
  return { setup: liveSetup() };
}

export type LiveAudioMessage = {
  realtimeInput: {
    audio: { mimeType: string; data: string };
  };
};

/** One base64 PCM chunk; the worklet already made it mono 16-bit LE. */
export function buildLiveAudioMessage(pcm: Uint8Array): LiveAudioMessage {
  return {
    realtimeInput: {
      audio: {
        mimeType: `audio/pcm;rate=${LIVE_TRANSCRIBE_SAMPLE_RATE}`,
        data: bytesToBase64(pcm),
      },
    },
  };
}

export type LiveAudioStreamEndMessage = {
  realtimeInput: { audioStreamEnd: true };
};

export function buildLiveAudioStreamEndMessage(): LiveAudioStreamEndMessage {
  return { realtimeInput: { audioStreamEnd: true } };
}

export type LiveServerEvent =
  | { type: 'setup-complete' }
  | { type: 'interim'; text: string }
  | { type: 'final'; text: string }
  | { type: 'error'; message: string }
  | { type: 'go-away' };

/**
 * Parse one server frame. Gemini sends JSON text frames (and some client
 * builds receive binary JSON); the hook decodes both before calling here.
 * Unrecognised frames return null so forward-compatible traffic is ignored.
 */
export function parseLiveServerMessage(
  raw: unknown,
): LiveServerEvent | null {
  let payload = raw;
  if (typeof raw === 'string') {
    try {
      payload = JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }
  if (!isRecord(payload)) {
    return null;
  }

  if (
    payload.setupComplete === true ||
    isRecord(payload.setupComplete)
  ) {
    return { type: 'setup-complete' };
  }

  if (isRecord(payload.serverContent)) {
    const content = payload.serverContent;
    if (isRecord(content.inputTranscription)) {
      const text = trimmed(content.inputTranscription.text);
      if (text !== null) {
        return { type: 'final', text };
      }
    }
    if (isRecord(content.interimInputTranscription)) {
      const text = trimmed(content.interimInputTranscription.text);
      if (text !== null) {
        return { type: 'interim', text };
      }
    }
  }

  if (isRecord(payload.error)) {
    return {
      type: 'error',
      message: trimmed(payload.error.message) ?? 'Live transcription failed',
    };
  }
  if (typeof payload.error === 'string') {
    return {
      type: 'error',
      message: trimmed(payload.error) ?? 'Live transcription failed',
    };
  }

  if (payload.goAway === true || isRecord(payload.goAway)) {
    return { type: 'go-away' };
  }

  return null;
}

export type LiveTranscriptState = {
  finals: string[];
  interim: string;
};

export function createLiveTranscriptState(): LiveTranscriptState {
  return { finals: [], interim: '' };
}

/**
 * Interim text replaces the previous partial; every final appends in order and
 * clears the partial it supersedes.
 */
export function applyLiveServerEvent(
  state: LiveTranscriptState,
  event: LiveServerEvent,
): LiveTranscriptState {
  if (event.type === 'final') {
    const text = event.text.trim();
    if (text.length === 0) {
      return state;
    }
    return { finals: [...state.finals, text], interim: '' };
  }
  if (event.type === 'interim') {
    return { ...state, interim: event.text };
  }
  return state;
}

/** Final segments plus the in-flight partial, separated by single spaces. */
export function liveTranscriptText(state: LiveTranscriptState): string {
  return [...state.finals, state.interim]
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(' ');
}
