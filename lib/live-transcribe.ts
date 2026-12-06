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

import {
  GEMINI_PROVIDER,
  resolveAiProvider,
  type AiProviderSettings,
} from './ai/providers';
import type { AiProvider } from './ai/types';
import { bytesToBase64 } from './base64';

/** Dedicated transcription model; the default and only v1.30 catalog entry. */
export const LIVE_TRANSCRIBE_MODEL_ID = 'gemini-3.5-transcribe-live';
export const LIVE_TRANSCRIBE_MODEL = `models/${LIVE_TRANSCRIBE_MODEL_ID}`;

export type LiveTranscribeModelOption = {
  id: string;
  label: string;
  hint: string;
};

/**
 * Documented live transcription models (v1.30). Only the dedicated
 * transcription model exists; the catalog already shapes the persisted
 * selection so a second model is data, not a fork.
 */
export const LIVE_TRANSCRIBE_MODELS = [
  {
    id: LIVE_TRANSCRIBE_MODEL_ID,
    label: 'Gemini 3.5 Transcribe Live',
    hint: 'Mặc định',
  },
] as const satisfies readonly LiveTranscribeModelOption[];

export type LiveTranscribeModelId =
  (typeof LIVE_TRANSCRIBE_MODELS)[number]['id'];

const LIVE_MODEL_IDS: ReadonlySet<string> = new Set(
  LIVE_TRANSCRIBE_MODELS.map((model) => model.id),
);

/** Stored model -> a documented live model; empty/unknown uses the default. */
export function resolveLiveTranscriptionModel(
  value: string | null | undefined,
): LiveTranscribeModelId {
  const id = typeof value === 'string' ? value.trim() : '';
  return LIVE_MODEL_IDS.has(id)
    ? (id as LiveTranscribeModelId)
    : LIVE_TRANSCRIBE_MODEL_ID;
}

export type LiveTranscribeProviderOption = {
  id: 'selected' | 'gemini';
  label: string;
};

/**
 * Persisted live provider choices: follow the main AI provider or pin
 * Google Gemini. v1.30 has one capable provider; the choice makes the audio
 * path explicit and future providers additive.
 */
export const LIVE_TRANSCRIBE_PROVIDERS = [
  { id: 'selected', label: 'Theo provider AI' },
  { id: 'gemini', label: 'Google Gemini' },
] as const satisfies readonly LiveTranscribeProviderOption[];

export type LiveTranscribeProviderId =
  (typeof LIVE_TRANSCRIBE_PROVIDERS)[number]['id'];

/** New profiles follow the main AI provider. */
export const DEFAULT_LIVE_TRANSCRIBE_PROVIDER_ID: LiveTranscribeProviderId =
  'selected';

const LIVE_PROVIDER_IDS: ReadonlySet<string> = new Set(
  LIVE_TRANSCRIBE_PROVIDERS.map((provider) => provider.id),
);

/** Stored choice -> a documented option; empty/unknown follows the main provider. */
export function resolveLiveTranscriptionProviderId(
  value: string | null | undefined,
): LiveTranscribeProviderId {
  const id = typeof value === 'string' ? value.trim() : '';
  return LIVE_PROVIDER_IDS.has(id)
    ? (id as LiveTranscribeProviderId)
    : DEFAULT_LIVE_TRANSCRIBE_PROVIDER_ID;
}

export type LiveTranscribeProviderSettings = AiProviderSettings & {
  aiLiveProvider?: string | null;
};

/**
 * Resolve the live transcription provider. `selected` follows
 * `resolveAiProvider(settings)`; `gemini` pins the Gemini preset; unknown or
 * empty values behave like `selected`.
 */
export function resolveLiveTranscriptionProvider(
  settings: LiveTranscribeProviderSettings,
): AiProvider {
  if (resolveLiveTranscriptionProviderId(settings.aiLiveProvider) === 'gemini') {
    return GEMINI_PROVIDER;
  }
  return resolveAiProvider(settings);
}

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
function liveSetup(
  modelId: string = LIVE_TRANSCRIBE_MODEL_ID,
): Record<string, unknown> {
  return {
    model: `models/${resolveLiveTranscriptionModel(modelId)}`,
    generationConfig: { responseModalities: ['TEXT'] },
    inputAudioTranscription: {
      languageCodes: [LIVE_TRANSCRIBE_LANGUAGE_CODE],
    },
  };
}

export type LiveTranscribeTokenRequest = { type: 'LIVE_TRANSCRIBE_TOKEN' };

export type LiveTranscribeTokenFailureReason =
  | 'unsupported'
  | 'key-missing'
  | 'failed';

/**
 * Provisioning result. `modelId` is the model locked into the token, so the
 * panel's first frame matches it even if Settings changed during the request.
 */
export type LiveTranscribeTokenResponse =
  | { ok: true; token: string; modelId: LiveTranscribeModelId }
  | { ok: false; reason: LiveTranscribeTokenFailureReason };

const TOKEN_FAILURE_REASONS: ReadonlySet<LiveTranscribeTokenFailureReason> =
  new Set(['unsupported', 'key-missing', 'failed']);

function isLiveTranscribeModelId(
  value: unknown,
): value is LiveTranscribeModelId {
  return typeof value === 'string' && LIVE_MODEL_IDS.has(value);
}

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
    return (
      typeof value.token === 'string' &&
      value.token.trim().length > 0 &&
      isLiveTranscribeModelId(value.modelId)
    );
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
  modelId: string = LIVE_TRANSCRIBE_MODEL_ID,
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
      bidiGenerateContentSetup: liveSetup(modelId),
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
 * The constrained endpoint already holds the token's locked setup, but the
 * client still sends it as its first frame. The panel passes the `modelId`
 * returned with the token, so the frame matches what was minted even if
 * Settings changed while the token request was in flight.
 */
export function buildLiveTranscribeSetupMessage(
  modelId: string = LIVE_TRANSCRIBE_MODEL_ID,
): {
  setup: Record<string, unknown>;
} {
  return { setup: liveSetup(modelId) };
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
