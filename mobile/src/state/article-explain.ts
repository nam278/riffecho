/**
 * "Giải thích câu này" on the original page (#222, mobile spec
 * §6.10): a pure sentence-like detector for settled text selections
 * plus one single-shot BYOK explanation call. The transport is the
 * shared `lib/ai` chat-completion adapter reached exactly like the
 * `/btw` hook reaches it (`complete(provider, {messages}, nativeFetch)`)
 * through the same `probeAiConfigured` + `resolveAiTranslateConfig`
 * seam the article translation (#221) and the lookup gloss use — no
 * provider logic is forked here.
 *
 * Payload discipline: the user message is exactly the selected
 * sentence (whitespace-collapsed, capped at the shared 500-char
 * selection limit). No article context, no neighbouring sentences,
 * no history — one request, one short answer, nothing persisted:
 * the storage handle accepted here can only read the AI key
 * (`Pick<RiffStorage, 'getAiKey'>`), so this module cannot write.
 *
 * Gating: the affordance itself is offered by the host only when
 * the detector accepts the selection AND the no-network probe says
 * AI is configured. This module re-checks both legs before any
 * transport call, so an unconfigured or non-sentence call makes
 * zero network traffic (and, for non-sentence text, not even a key
 * read). Failures map onto the existing AI failure copy via
 * `aiTranslationFailureCopy`; a provider that never answers is cut
 * off by `SENTENCE_EXPLAIN_TIMEOUT_MS` instead of hanging the sheet.
 */
import { complete, aiFailureKind, type AiFetch } from '@riff/lib/ai';
import {
  buildSentenceExplanationMessages,
  isSentenceLikeSelection,
  normalizeSentenceSelection,
  SENTENCE_EXPLANATION_SYSTEM_PROMPT,
  SENTENCE_SELECTION_MAX_CHARS,
} from '@riff/lib/sentence-explain';
import type { RiffStorage } from '@riff/lib/storage';

// Detector/prompt/messages are the shared pure helpers (#236): the
// Player routes subtitle selections through the same offer, so the
// definition lives once in `lib/sentence-explain`.
export {
  buildSentenceExplanationMessages,
  isSentenceLikeSelection,
  normalizeSentenceSelection,
  SENTENCE_EXPLANATION_SYSTEM_PROMPT,
  SENTENCE_SELECTION_MAX_CHARS,
};

import { nativeFetch } from '@/platform/native-http';
import {
  probeAiConfigured,
  resolveAiTranslateConfig,
  type AiSettingsSnapshot,
} from '@/state/ai-config';
import {
  aiTranslationFailureCopy,
  normalizeAiTranslation,
  type AiCompleteFn,
} from '@/state/ai-translation';

/**
 * Routing decision for a settled Player transcript selection
 * (#236): a sentence-like selection offers the explanation sheet
 * only when AI is configured; everything else — words, phrases,
 * unconfigured AI — keeps the plain lookup open exactly as before.
 * The caller owns the no-network configured probe and the
 * selection-still-current revalidation around it.
 */
export function resolveSelectionRoute(input: {
  text: string;
  aiConfigured: boolean;
}): 'explain' | 'lookup' {
  return input.aiConfigured && isSentenceLikeSelection(input.text)
    ? 'explain'
    : 'lookup';
}

/**
 * Hard budget for one explanation request, matching the extension's
 * `AI_REQUEST_TIMEOUT_MS` (15s). The shared adapter has no internal
 * timeout, so the caller owns it — a hung provider must surface the
 * network failure copy instead of stranding the sheet on its
 * loading row.
 */
export const SENTENCE_EXPLAIN_TIMEOUT_MS = 15_000;

export type ArticleSentenceExplanationOutcome =
  | { status: 'done'; text: string }
  | { status: 'unavailable'; reason: string }
  | { status: 'failed'; reason: string };

const defaultComplete: AiCompleteFn = (provider, input) =>
  complete(provider, input, nativeFetch);

export async function explainArticleSentence(input: {
  text: string;
  settings: AiSettingsSnapshot;
  storage: Pick<RiffStorage, 'getAiKey'>;
  sessionId: string;
  completeFn?: AiCompleteFn;
  fetchImpl?: AiFetch;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<ArticleSentenceExplanationOutcome> {
  const sentence = normalizeSentenceSelection(input.text);
  // Detector leg: never spend a key read or a network call on text
  // the host would have routed to plain lookup anyway.
  if (!isSentenceLikeSelection(sentence)) {
    return {
      status: 'unavailable',
      reason:
        'Câu này chưa đủ dài để giải thích. Chọn cả câu (ít nhất bốn từ, kết thúc bằng dấu câu) rồi thử lại.',
    };
  }

  // Configured leg: the lightweight probe reads only key presence
  // (or manual Base URL + Model ID) and never touches the network.
  const probe = await probeAiConfigured({
    storage: input.storage,
    settings: input.settings,
  });
  if (!probe.configured) {
    return {
      status: 'unavailable',
      reason: aiTranslationFailureCopy(
        probe.failureKind ?? 'not-configured',
        probe.providerLabel,
      ),
    };
  }

  const resolution = await resolveAiTranslateConfig({
    storage: input.storage,
    settings: input.settings,
    sessionId: input.sessionId,
    fetchImpl: input.fetchImpl,
  });
  if (!resolution.configured || resolution.config === null) {
    return {
      status: 'unavailable',
      reason: aiTranslationFailureCopy(
        resolution.failureKind ?? 'no-model',
        resolution.providerLabel,
      ),
    };
  }
  const config = resolution.config;

  // Timeout leg: abort the transport at the budget AND race it, so
  // even a transport that ignores the signal cannot hang the sheet.
  // The caller's own signal (sheet closed) forwards into the same
  // controller; its outcome is discarded by the sheet's generation
  // guard, so the copy it maps to here is never shown post-close.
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
        messages: buildSentenceExplanationMessages(sentence),
        sessionId: config.sessionId,
        signal: controller.signal,
      }),
      timeout,
    ]);
    const answer = normalizeAiTranslation(completion.text);
    if (answer.length === 0) {
      return {
        status: 'failed',
        reason: aiTranslationFailureCopy('empty', resolution.providerLabel),
      };
    }
    return { status: 'done', text: answer };
  } catch (error) {
    return {
      status: 'failed',
      reason: aiTranslationFailureCopy(
        timedOut ? 'network' : aiFailureKind(error),
        resolution.providerLabel,
      ),
    };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (input.signal !== undefined) {
      input.signal.removeEventListener('abort', onCallerAbort);
    }
  }
}
