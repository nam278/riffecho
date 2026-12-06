/**
 * Gemini audio transcription for Luyện take scoring (v1.30, ticket #108).
 *
 * The shared adapter already speaks OpenAI-compatible chat; Gemini accepts one
 * base64 WAV `input_audio` part there. This module owns the transcript-only
 * prompt, the WAV envelope, output cleanup and the Gemini-only gate. No
 * Chrome, React or drill types.
 */

import { buildAiChatRequest, complete } from './client';
import type { AiChatRequest } from './client';
import { GEMINI_PROVIDER } from './providers';
import {
  AiError,
  type AiChatMessage,
  type AiModel,
  type AiProvider,
  type AiUsage,
  type AiFetch,
} from './types';

/**
 * Gemini's inline-data request limit (20 MB). The base64 envelope is what the
 * request body carries, so size checks use its length rather than the raw WAV.
 */
export const GEMINI_INLINE_AUDIO_MAX_BYTES = 20 * 1024 * 1024;

export const AUDIO_TRANSCRIPT_SYSTEM_PROMPT = [
  'You transcribe English speech verbatim for a language learner.',
  'Return only the words you hear, in English, with normal punctuation.',
  'Do not add labels, quotes, markdown, explanations or translations.',
  'If the recording contains no speech, return nothing.',
].join(' ');

export const AUDIO_TRANSCRIPT_USER_PROMPT =
  'Transcribe the attached recording.';

/** The take-scoring path is Gemini-only; no second speech provider exists. */
export function providerSupportsAudioInput(provider: AiProvider): boolean {
  return provider.id === GEMINI_PROVIDER.id;
}

/**
 * One text instruction plus the WAV bytes. The target sentence is deliberately
 * not sent: the model should report what it hears, not what it expects.
 */
export function buildAiAudioTranscriptMessages(
  audioBase64: string,
  format: 'wav' = 'wav',
): AiChatMessage[] {
  return [
    { role: 'system', content: AUDIO_TRANSCRIPT_SYSTEM_PROMPT },
    {
      role: 'user',
      content: [
        { type: 'text', text: AUDIO_TRANSCRIPT_USER_PROMPT },
        {
          type: 'input_audio',
          input_audio: { data: audioBase64, format },
        },
      ],
    },
  ];
}

export function buildAiAudioTranscriptRequest(input: {
  model: AiModel;
  effort?: string | null;
  audioBase64: string;
  format?: 'wav';
}): AiChatRequest {
  return buildAiChatRequest({
    model: input.model,
    effort: input.effort,
    messages: buildAiAudioTranscriptMessages(
      input.audioBase64,
      input.format ?? 'wav',
    ),
  });
}

/** Base64 length of `byteLength` bytes, rounded up to a whole 4-char group. */
export function base64Length(byteLength: number): number {
  if (!Number.isFinite(byteLength) || byteLength <= 0) {
    return 0;
  }
  return Math.ceil(byteLength / 3) * 4;
}

/** True when the base64 audio still fits Gemini's inline request budget. */
export function isWithinGeminiInlineAudioLimit(byteLength: number): boolean {
  const encoded = base64Length(byteLength);
  return encoded > 0 && encoded <= GEMINI_INLINE_AUDIO_MAX_BYTES;
}

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Pure base64 encoder; avoids `btoa` and large `String.fromCharCode` spreads. */
export function bytesToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1];
    const third = bytes[index + 2];
    const chunk =
      (first << 16) | ((second ?? 0) << 8) | (third ?? 0);

    parts.push(
      BASE64_ALPHABET.charAt((chunk >> 18) & 63) +
        BASE64_ALPHABET.charAt((chunk >> 12) & 63) +
        (second === undefined
          ? '='
          : BASE64_ALPHABET.charAt((chunk >> 6) & 63)) +
        (third === undefined ? '=' : BASE64_ALPHABET.charAt(chunk & 63)),
    );
  }
  return parts.join('');
}

const FENCED_BLOCK = /^```[a-zA-Z0-9_-]*\s*\n?([\s\S]*?)\n?```$/;
const TRANSCRIPT_LABEL =
  /^(?:transcript|transcription|bản chép|nội dung)\s*[:：-]\s*/i;
const QUOTE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['"', '"'],
  ["'", "'"],
  ['“', '”'],
  ['‘', '’'],
];
const NO_SPEECH_MARKERS = new Set([
  'no speech',
  'no audio',
  'no english speech',
  'silence',
  'inaudible',
  'music',
  'empty',
]);

/**
 * Strip the wrappers a chat model adds around a transcription and collapse the
 * no-speech markers to `null`. The transcript otherwise stays verbatim:
 * punctuation and casing are what the learner needs to compare.
 */
export function normalizeAiTranscript(text: string): string | null {
  let value = text.trim();
  if (value.length === 0) {
    return null;
  }

  const fenced = value.match(FENCED_BLOCK);
  if (fenced !== null) {
    value = (fenced[1] ?? '').trim();
  }

  value = value.replace(TRANSCRIPT_LABEL, '').trim();

  for (const [open, close] of QUOTE_PAIRS) {
    if (value.length >= 2 && value.startsWith(open) && value.endsWith(close)) {
      value = value.slice(open.length, value.length - close.length).trim();
      break;
    }
  }

  if (value.length === 0) {
    return null;
  }

  const marker = value
    .replace(/[\[\]()]/g, '')
    .replace(/[.!?…]+$/u, '')
    .trim()
    .toLowerCase();
  if (NO_SPEECH_MARKERS.has(marker)) {
    return null;
  }
  if (/^[.\-–—…]+$/u.test(value)) {
    return null;
  }

  return value;
}

export type AiAudioTranscriptInput = {
  apiKey: string;
  model: AiModel;
  effort?: string | null;
  audioBase64: string;
  format?: 'wav';
  sessionId?: string;
  signal?: AbortSignal;
};

export type AiAudioTranscript = {
  /** Null means the model heard no usable speech. */
  text: string | null;
  model: string;
  usage: AiUsage | null;
};

/**
 * One Gemini chat request carrying the take audio. Uses the shared transport,
 * key check, request shape and error mapping; only the output is specialised.
 */
export async function transcribeAiAudio(
  provider: AiProvider,
  input: AiAudioTranscriptInput,
  fetchImpl: AiFetch = fetch,
): Promise<AiAudioTranscript> {
  if (!providerSupportsAudioInput(provider)) {
    throw new AiError('failed', 'Audio transcription is Gemini-only');
  }
  const audioBase64 = input.audioBase64.trim();
  if (audioBase64.length === 0) {
    throw new AiError('empty', 'The recording has no audio data');
  }

  const completion = await complete(
    provider,
    {
      apiKey: input.apiKey,
      model: input.model,
      effort: input.effort,
      messages: buildAiAudioTranscriptMessages(
        audioBase64,
        input.format ?? 'wav',
      ),
      sessionId: input.sessionId,
      signal: input.signal,
    },
    fetchImpl,
  );

  return {
    text: normalizeAiTranscript(completion.text),
    model: completion.model,
    usage: completion.usage,
  };
}
