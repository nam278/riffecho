/**
 * Native Gemini text-to-speech for lookup pronunciation (v1.30, tickets #109/#111).
 *
 * This is not the OpenAI-compatible chat surface: Gemini's `generateContent`
 * endpoint takes the usual contents plus `responseModalities: ["AUDIO"]` and a
 * prebuilt voice. The parser accepts the unary WAV response and older/raw
 * `audio/L16` PCM, normalising PCM into a WAV container for `decodeAudioData`.
 *
 * Contract checked against ai.google.dev/gemini-api/docs/speech-generation
 * (2026-12-06): `gemini-3.8-flash-lite-tts` is the default and
 * `gemini-3.8-flash-tts` the higher-quality option; the 30 prebuilt voices
 * match `lib/ai/voices.ts` with Kore as the default. Unary `generateContent`
 * TTS returns complete WAV (`audio/wav`, 24 kHz, mono, 16-bit signed
 * little-endian PCM); streaming/headerless `audio/l16` is also 16-bit signed
 * little-endian PCM. `generateContent` remains supported for TTS per the
 * migration note (`AUDIO_L16` in `generateContent`), even though the docs now
 * lead with `v1beta/interactions`; switching transports stays out of scope.
 */

import { base64ToBytes, bytesToBase64 } from '../base64';
import { encodePcm16MonoWav } from '../wav';
import { providerSupportsTts } from './capabilities';
import { JSON_HEADERS, requestAiJson } from './client';
import { AiError, type AiFetch, type AiProvider } from './types';
import { resolveGeminiTtsVoice, type GeminiTtsVoice } from './voices';

export const GEMINI_TTS_BASE_URL =
  'https://generativelanguage.googleapis.com/v1beta';
export const GEMINI_TTS_SAMPLE_RATE = 24_000;

export type GeminiTtsModel = {
  id: string;
  /** Settings label. */
  label: string;
  /** One-line hint; the default entry says so. */
  hint: string;
};

/**
 * Documented Gemini TTS models (ai.google.dev/gemini-api/docs/speech-generation,
 * checked 2026-12-06). Flash-Lite is the cheap/fast default; Flash is the
 * higher-quality option. Only these two are offered.
 */
export const GEMINI_TTS_MODELS = [
  {
    id: 'gemini-3.8-flash-lite-tts',
    label: 'Gemini 3.8 Flash-Lite TTS',
    hint: 'Mặc định · nhanh, rẻ · giá tăng từ 01/01/2027',
  },
  {
    id: 'gemini-3.8-flash-tts',
    label: 'Gemini 3.8 Flash TTS',
    hint: 'Chất lượng cao hơn · giá tăng từ 01/01/2027',
  },
] as const satisfies readonly GeminiTtsModel[];

export type GeminiTtsModelId = (typeof GEMINI_TTS_MODELS)[number]['id'];

/** The one default native TTS model; storage and requests share it. */
export const GEMINI_TTS_MODEL_ID: GeminiTtsModelId =
  GEMINI_TTS_MODELS[0].id;

const TTS_MODEL_IDS: ReadonlySet<string> = new Set(
  GEMINI_TTS_MODELS.map((model) => model.id),
);

/** Stored model -> a documented model; empty/unknown uses Flash-Lite. */
export function resolveGeminiTtsModel(
  value: string | null | undefined,
): GeminiTtsModelId {
  const id = typeof value === 'string' ? value.trim() : '';
  return TTS_MODEL_IDS.has(id) ? (id as GeminiTtsModelId) : GEMINI_TTS_MODEL_ID;
}

const L16_MIME = /^audio\/(?:l16|x-l16|pcm)(?:;|$)/i;

export type GeminiTtsRequest = {
  url: string;
  body: Record<string, unknown>;
};

export function geminiTtsUrl(
  modelId: string = GEMINI_TTS_MODEL_ID,
): string {
  return `${GEMINI_TTS_BASE_URL}/models/${resolveGeminiTtsModel(modelId)}:generateContent`;
}

/**
 * One text turn with audio-only output and one prebuilt voice. The URL carries
 * the resolved model; the key travels only in the `x-goog-api-key` header.
 */
export function buildGeminiTtsRequest(
  text: string,
  voice: string | GeminiTtsVoice,
  modelId: string = GEMINI_TTS_MODEL_ID,
): GeminiTtsRequest {
  return {
    url: geminiTtsUrl(modelId),
    body: {
      contents: [
        {
          role: 'user',
          parts: [{ text: text.trim() }],
        },
      ],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: resolveGeminiTtsVoice(voice),
            },
          },
        },
      },
    },
  };
}

export type GeminiTtsAudio = {
  audioBase64: string;
  mimeType: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function trimmedString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const text = value.trim();
  return text.length > 0 ? text : null;
}

/** Extract the first inline audio part; missing/empty audio is an `empty` error. */
export function parseGeminiTtsResponse(payload: unknown): GeminiTtsAudio {
  const candidates =
    isRecord(payload) && Array.isArray(payload.candidates)
      ? payload.candidates
      : [];

  for (const candidate of candidates) {
    if (!isRecord(candidate) || !isRecord(candidate.content)) {
      continue;
    }
    const parts = candidate.content.parts;
    if (!Array.isArray(parts)) {
      continue;
    }
    for (const part of parts) {
      if (!isRecord(part) || !isRecord(part.inlineData)) {
        continue;
      }
      const data = trimmedString(part.inlineData.data);
      if (data === null) {
        continue;
      }
      return {
        audioBase64: data,
        mimeType:
          trimmedString(part.inlineData.mimeType) ?? 'audio/wav',
      };
    }
  }

  throw new AiError('empty', 'The provider returned no audio');
}

/** `rate=24000` from a mime parameter list, when present. */
function pcmSampleRate(mimeType: string): number | null {
  const match = /(?:^|;)\s*rate\s*=\s*(\d+)/i.exec(mimeType);
  if (match === null) {
    return null;
  }
  const rate = Number.parseInt(match[1] ?? '', 10);
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

/**
 * WAV passes through; raw PCM16 mono is wrapped in a RIFF header so Web Audio
 * can decode it. Any other mime is left for `decodeAudioData` to sniff.
 */
export function normalizeGeminiTtsAudio(
  audioBase64: string,
  mimeType: string,
): GeminiTtsAudio {
  const data = audioBase64.trim();
  if (data.length === 0) {
    throw new AiError('empty', 'The provider returned no audio');
  }
  if (L16_MIME.test(mimeType.trim())) {
    const pcm = base64ToBytes(data);
    if (pcm.length === 0) {
      throw new AiError('empty', 'The provider returned no audio');
    }
    const wav = encodePcm16MonoWav(
      pcm,
      pcmSampleRate(mimeType) ?? GEMINI_TTS_SAMPLE_RATE,
    );
    return {
      audioBase64: bytesToBase64(new Uint8Array(wav)),
      mimeType: 'audio/wav',
    };
  }
  return {
    audioBase64: data,
    mimeType: mimeType.trim() || 'audio/wav',
  };
}

export type GeminiTtsInput = {
  apiKey: string;
  text: string;
  voice: string;
  /** v1.30 stored model; empty/unknown ids resolve to Flash-Lite. */
  model?: string;
  signal?: AbortSignal;
};

/**
 * One unary native TTS request. Provider statuses, network failures and aborts
 * keep the shared adapter mapping; the caller owns the timeout.
 */
export async function synthesizeGeminiSpeech(
  provider: AiProvider,
  input: GeminiTtsInput,
  fetchImpl: AiFetch = fetch,
): Promise<GeminiTtsAudio> {
  if (!providerSupportsTts(provider)) {
    throw new AiError('failed', 'The provider has no native TTS transport');
  }
  const apiKey = input.apiKey.trim();
  if (apiKey.length === 0) {
    throw new AiError('not-configured', 'API key is not configured');
  }
  const text = input.text.trim();
  if (text.length === 0) {
    throw new AiError('empty', 'There is no text to speak');
  }

  const { url, body } = buildGeminiTtsRequest(text, input.voice, input.model);
  const payload = await requestAiJson(
    fetchImpl,
    url,
    {
      method: 'POST',
      headers: {
        ...JSON_HEADERS,
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    },
    input.signal,
  );

  const parsed = parseGeminiTtsResponse(payload);
  return normalizeGeminiTtsAudio(parsed.audioBase64, parsed.mimeType);
}
