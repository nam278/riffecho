/**
 * Panel sentence explanation transport (#236): one-shot BYOK call
 * behind the explain offer card, mirroring the mobile reader/Player
 * explainer (`mobile/src/state/article-explain.ts`) on the
 * extension's own seams — the panel reaches the provider directly
 * through `useAiConfig.getRequestConfig`, exactly like the AI gloss
 * (`ai-gloss.ts`) and `/btw`.
 *
 * Payload discipline: the user message is exactly the selected
 * sentence (shared prompt + normalized sentence from
 * `lib/sentence-explain`) — no context, no history, nothing
 * persisted, and the per-video translation cache is never touched.
 * Gating re-checks both legs before any transport call: a
 * non-sentence selection does not even read the config, and an
 * unconfigured provider makes zero network calls. A hung provider
 * is cut off at the shared 15s budget.
 */

import type { AiConfig } from '@/features/ai/hooks/useAiConfig';
import {
  aiTranslationFailureCopy,
  normalizeAiTranslation,
} from '@/features/translation/ai-translation';
import { aiFailureKind, complete, type AiMessage, type AiModel, type AiProvider } from '@/lib/ai';
import {
  buildSentenceExplanationMessages,
  isSentenceLikeSelection,
  normalizeSentenceSelection,
  readCachedSentenceExplanation,
  sentenceExplanationCacheKey,
  SENTENCE_EXPLAIN_TIMEOUT_MS,
  SENTENCE_NOT_EXPLAINABLE_COPY,
  writeCachedSentenceExplanation,
} from '@/lib/sentence-explain';

export type SentenceExplanationOutcome =
  | { status: 'done'; text: string }
  | { status: 'unavailable'; reason: string }
  | { status: 'failed'; reason: string };

export type SentenceExplanationCompleteInput = {
  apiKey: string;
  model: AiModel;
  effort: string;
  messages: AiMessage[];
  sessionId: string;
  signal?: AbortSignal;
};

export type SentenceExplanationCompleteFn = (
  provider: AiProvider,
  input: SentenceExplanationCompleteInput,
) => Promise<{ text: string }>;

const defaultComplete: SentenceExplanationCompleteFn = (provider, input) =>
  complete(provider, input);

export async function requestSentenceExplanation(input: {
  ai: Pick<AiConfig, 'getRequestConfig' | 'providerLabel' | 'sessionId'>;
  text: string;
  /** Optional larger cap for a captured reader paragraph (default 500). */
  maxChars?: number;
  completeFn?: SentenceExplanationCompleteFn;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<SentenceExplanationOutcome> {
  const sentence = normalizeSentenceSelection(input.text, input.maxChars);
  // Detector leg: never read config or spend a network call on text
  // the host would have routed to plain lookup anyway.
  if (!isSentenceLikeSelection(sentence)) {
    return { status: 'unavailable', reason: SENTENCE_NOT_EXPLAINABLE_COPY };
  }

  const config = await input.ai.getRequestConfig();
  if (config === null) {
    return {
      status: 'unavailable',
      reason: aiTranslationFailureCopy('not-configured', input.ai.providerLabel),
    };
  }

  // In-session reuse: same resolved model identity + exact text does
  // not call the provider twice. Never persisted; the key includes
  // the model/base URL/effort so a settings change cannot serve a
  // stale answer.
  const cacheKey = sentenceExplanationCacheKey({
    provider: config.provider.id,
    model: config.model.id,
    effort: config.effort,
    baseUrl: config.model.baseUrl,
    text: sentence,
  });
  const cached = readCachedSentenceExplanation(cacheKey);
  if (cached !== null) {
    return { status: 'done', text: cached };
  }

  // Timeout leg: abort the transport at the budget AND race it, so a
  // transport that ignores the signal cannot hang the card. The
  // caller's signal (card closed) forwards into the same controller;
  // its outcome is discarded by the card's generation guard.
  const timeoutMs = input.timeoutMs ?? SENTENCE_EXPLAIN_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  const onCallerAbort = () => controller.abort();
  if (input.signal !== undefined) {
    if (input.signal.aborted) {
      controller.abort();
    } else {
      input.signal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
      reject(new Error(`sentence explanation timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    const completeFn = input.completeFn ?? defaultComplete;
    const completion = await Promise.race([
      completeFn(config.provider, {
        apiKey: config.apiKey,
        model: config.model,
        effort: config.effort,
        messages: buildSentenceExplanationMessages(sentence, input.maxChars),
        sessionId: input.ai.sessionId,
        signal: controller.signal,
      }),
      timeout,
    ]);
    const answer = normalizeAiTranslation(completion.text);
    if (answer.length === 0) {
      return {
        status: 'failed',
        reason: aiTranslationFailureCopy('empty', input.ai.providerLabel),
      };
    }
    writeCachedSentenceExplanation(cacheKey, answer);
    return { status: 'done', text: answer };
  } catch (error) {
    return {
      status: 'failed',
      reason: aiTranslationFailureCopy(
        timedOut ? 'network' : aiFailureKind(error),
        input.ai.providerLabel,
      ),
    };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (input.signal !== undefined) {
      input.signal.removeEventListener('abort', onCallerAbort);
    }
  }
}
