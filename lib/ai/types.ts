/**
 * Shared AI adapter types (issue #32).
 *
 * Provider-agnostic: no Chrome, React, translation or drill types. Features
 * own their prompts and copy; the adapter only speaks OpenAI-compatible chat.
 */

/** Curated chat model for a provider without a usable OpenAI-style catalog. */
export type AiStaticModel = {
  id: string;
  name: string;
  /** Reasoning levels the model accepts, in provider order. */
  efforts: readonly string[];
  /** USD per 1M tokens when known; null shows "giá chưa rõ". */
  inputPrice?: number | null;
  outputPrice?: number | null;
};

export type AiProvider = {
  id: string;
  label: string;
  /** Catalog model selected when settings carry no model id. */
  defaultModelId?: string;
  /** Public model catalog endpoint; does not need the API key. */
  modelsUrl: string;
  /** Fallback chat base URL when a model does not publish its own. */
  chatBaseUrl: string;
  /** Optional remaining-usage endpoint, provider-specific. */
  usageUrl?: string;
  /** Header used for routing/prompt-cache affinity, when the provider needs it. */
  sessionHeader?: string;
  /**
   * Models that accept `reasoning_effort: "none"` even though their catalog
   * omits it. Enables an explicit "off" level for latency-sensitive features.
   */
  reasoningOffModels?: readonly string[];
  /**
   * Presence means "use this curated catalog instead of fetching modelsUrl".
   * Gemini needs it because its OpenAI-compatible catalog has no `type: chat`
   * field and mixes in TTS/audio models the shared parser cannot filter.
   */
  staticModels?: readonly AiStaticModel[];
  /**
   * True when the provider accepts base64 audio in a chat `input_audio` part.
   * Features gate on this capability, never on a provider id.
   */
  audioInput?: boolean;
  /**
   * Native text-to-speech transport available to lookup pronunciation (v1.30).
   * The value names the transport; absence means no TTS capability.
   */
  tts?: 'gemini-native';
  /** Provider-specific disclosure or policy line shown in Settings. */
  note?: string;
  requiresKey: boolean;
};

export type AiModel = {
  id: string;
  name: string;
  providerId: string;
  /** Reasoning levels the model accepts, in provider order. */
  efforts: string[];
  /** Base URL ending in `/v1`; the client appends `/chat/completions`. */
  baseUrl: string;
  /** USD per 1M tokens, when the catalog reports it. */
  inputPrice: number | null;
  outputPrice: number | null;
};

/** Text-only chat message used by the translation and `/btw` consumers. */
export type AiMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

/**
 * OpenAI-compatible content parts. Gemini's chat surface accepts a base64
 * `input_audio` part alongside text, which is how Luyện scores takes without
 * a separate speech-to-text provider (v1.30).
 */
export type AiContentPart =
  | { type: 'text'; text: string }
  | {
      type: 'input_audio';
      input_audio: { data: string; format: string };
    };

/** A chat message whose content may mix text and audio parts. */
export type AiChatMessage = {
  role: AiMessage['role'];
  content: string | AiContentPart[];
};

export const AI_FAILURE_KINDS = [
  'not-configured',
  'unauthorized',
  'forbidden',
  'rate-limited',
  'no-model',
  'server',
  'network',
  'empty',
  'failed',
] as const;

export type AiFailureKind = (typeof AI_FAILURE_KINDS)[number];

/** Normalised adapter failure; features map `kind` to their own copy. */
export class AiError extends Error {
  readonly kind: AiFailureKind;
  readonly status: number | null;

  constructor(
    kind: AiFailureKind,
    message: string = kind,
    status: number | null = null,
  ) {
    super(message);
    this.name = 'AiError';
    this.kind = kind;
    this.status = status;
  }
}

export function isAiFailureKind(value: unknown): value is AiFailureKind {
  return (
    typeof value === 'string' &&
    (AI_FAILURE_KINDS as readonly string[]).includes(value)
  );
}

/** Normalise adapter failures for UI copy; unknown errors are `failed`. */
export function aiFailureKind(error: unknown): AiFailureKind {
  return error instanceof AiError ? error.kind : 'failed';
}

export type AiUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
};

export type AiCompletion = {
  text: string;
  model: string;
  usage: AiUsage | null;
};

export type AiUsageMeter = {
  status: 'ok' | 'rate-limited';
  percent: number;
  resetsAt: string | null;
};

export type AiUsageSnapshot = {
  rolling: AiUsageMeter | null;
  weekly: AiUsageMeter | null;
  monthly: AiUsageMeter | null;
};

export type AiCompleteInput = {
  apiKey: string;
  model: AiModel;
  effort?: string | null;
  messages: AiChatMessage[];
  /** Stable per-conversation id; the client creates one when omitted. */
  sessionId?: string;
  signal?: AbortSignal;
};

export type AiFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;
