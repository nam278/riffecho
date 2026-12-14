/**
 * One-shot sentence explanation, pure shared helpers (#236, mobile
 * reader slice #222): the sentence-like selection detector that
 * routes a settled subtitle selection to the explain offer instead
 * of plain lookup, the whitespace/cap normalization, and the fixed
 * prompt + message shape both platforms send. Transports stay with
 * the callers (mobile `explainArticleSentence`, extension panel
 * explainer) — this module only decides what a sentence-like
 * selection is and what the single request contains: the system
 * prompt plus exactly the sentence, no context, no history.
 */
import type { AiMessage } from './ai/types';
import { MAX_LOOKUP_LENGTH } from './lookup';
import type { RiffStorage } from './storage';

/** Shared selection cap (the lookup selection limit). */
export const SENTENCE_SELECTION_MAX_CHARS = MAX_LOOKUP_LENGTH;

/**
 * Hard budget for one explanation request (15s, matching the AI
 * request timeout elsewhere). The shared adapter has no internal
 * timeout, so each caller races it — a hung provider must surface
 * the failure copy instead of stranding the offer on its spinner.
 */
export const SENTENCE_EXPLAIN_TIMEOUT_MS = 15_000;

/** Copy for a selection the detector would not route to explain. */
export const SENTENCE_NOT_EXPLAINABLE_COPY =
  'Đoạn này chưa đủ dài để giải thích. Chọn ít nhất hai từ rồi thử lại.';

/**
 * In-memory explanation cache: the same sentence/paragraph explained
 * twice in one session should not call the provider again. Keyed by
 * the resolved model identity + the exact normalized text. Each JS
 * context (panel, background, mobile) owns its own instance; a
 * transport can also persist answers through `getAiAnswer`/
 * `putAiAnswer` (see `createSentenceExplanationCacheStore` below).
 */
const EXPLANATION_CACHE_MAX = 50;
const explanationCache = new Map<string, string>();

export function sentenceExplanationCacheKey(input: {
  provider: string;
  model: string;
  effort: string;
  baseUrl: string;
  text: string;
}): string {
  return [
    input.provider,
    input.model,
    input.effort,
    input.baseUrl,
    input.text,
  ].join('\u0000');
}

export function readCachedSentenceExplanation(key: string): string | null {
  const cached = explanationCache.get(key);
  if (cached === undefined) return null;
  // Touch on read so the LRU keeps recently reused answers.
  explanationCache.delete(key);
  explanationCache.set(key, cached);
  return cached;
}

export function writeCachedSentenceExplanation(
  key: string,
  text: string,
): void {
  explanationCache.delete(key);
  explanationCache.set(key, text);
  while (explanationCache.size > EXPLANATION_CACHE_MAX) {
    const oldest = explanationCache.keys().next().value;
    if (oldest === undefined) break;
    explanationCache.delete(oldest);
  }
}

/** Test/clear hook; the AI cache clear action also calls this. */
export function clearSentenceExplanationCache(): void {
  explanationCache.clear();
}

/**
 * Persistent seam for explanation answers (owner ask 2026-12-14:
 * keep them like subtitle translations). Callers pass a storage
 * handle; this module stays pure. Reads/writes are best-effort at the
 * transport: a storage failure never blocks or fails an explanation.
 */
export type SentenceExplanationCacheStore = {
  read(cacheKey: string): Promise<string | null>;
  write(cacheKey: string, answer: string): Promise<void>;
};

export function createSentenceExplanationCacheStore(
  storage: Pick<RiffStorage, 'getAiAnswer' | 'putAiAnswer'>,
): SentenceExplanationCacheStore {
  return {
    read: (cacheKey) => storage.getAiAnswer(cacheKey),
    write: (cacheKey, answer) => storage.putAiAnswer(cacheKey, answer),
  };
}

/**
 * Fallback when the request never produced a provider outcome at all
 * (a page runtime message that never reached the background, or a
 * malformed answer). Provider failures keep their own mapped copy.
 */
export const SENTENCE_EXPLAIN_FAILED_COPY = 'Không gọi được AI. Thử lại.';

export const SENTENCE_EXPLANATION_SYSTEM_PROMPT = [
  'Bạn là trợ lý học tiếng Anh trong RiffEcho.',
  'Giải thích đúng một câu tiếng Anh người học gửi, bằng tiếng Việt, ngắn gọn.',
  'Nêu nghĩa của cả câu, rồi điểm cấu trúc/ngữ pháp đáng chú ý nếu có (thì, dạng câu bị động, mệnh đề, cụm cố định); nếu không có điểm nào nổi bật thì nói ngắn gọn như vậy.',
  'Không thêm ví dụ dài, không dịch từng từ lan man, không lặp lại nguyên câu, không dùng markdown; trình bày văn bản thuần, xuống dòng đơn giản nếu cần.',
].join(' ');

/**
 * Collapse whitespace runs and trim, capped at the selection limit
 * (or a caller-supplied cap for a captured reader paragraph).
 */
export function normalizeSentenceSelection(
  text: string,
  maxChars: number = SENTENCE_SELECTION_MAX_CHARS,
): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, maxChars);
}

/**
 * Explainable-selection detector: at least two words. The earlier
 * sentence-final punctuation rule was dropped on owner request
 * (2026-12-14) — learners pick a phrase and choose "Giải thích" when
 * they want it. The two-word floor keeps a single-word tap on the
 * plain lookup path. Heuristic by design: it only routes the *offer*;
 * it never sends anything by itself.
 */
export function isSentenceLikeSelection(text: string): boolean {
  const normalized = normalizeSentenceSelection(text);
  return normalized.split(' ').filter((word) => word.length > 0).length >= 2;
}

/**
 * The one-shot request: system instructions + the sentence alone.
 * The user content is exactly the normalized sentence — no label,
 * no context block, no history.
 */
export function buildSentenceExplanationMessages(
  sentence: string,
  maxChars: number = SENTENCE_SELECTION_MAX_CHARS,
): AiMessage[] {
  return [
    { role: 'system', content: SENTENCE_EXPLANATION_SYSTEM_PROMPT },
    { role: 'user', content: normalizeSentenceSelection(sentence, maxChars) },
  ];
}

/**
 * Pure routing decision shared by every explain offer (#236): a
 * sentence-like selection offers the explanation only when AI is
 * configured; everything else keeps the plain lookup path. The caller
 * owns the configured probe (and, where a probe is awaited, the
 * selection-still-current revalidation).
 */
export function resolveSentenceExplainRoute(input: {
  text: string;
  aiConfigured: boolean;
}): 'explain' | 'lookup' {
  return input.aiConfigured && isSentenceLikeSelection(input.text)
    ? 'explain'
    : 'lookup';
}

/**
 * Runtime bridge for page/content-script surfaces (#236): a page script
 * cannot read the key and YouTube's CSP can block the provider, so the
 * background owns the request. The message carries exactly the
 * selected sentence; the response carries only the answer or the
 * failure copy — nothing is persisted on either side.
 */
export type SentenceExplainRequest = { type: 'SENTENCE_EXPLAIN'; text: string };

export type SentenceExplainResponse =
  | { ok: true; text: string }
  | { ok: false; reason: string };

export function isSentenceExplainRequest(
  value: unknown,
): value is SentenceExplainRequest {
  return (
    isRecord(value) &&
    value.type === 'SENTENCE_EXPLAIN' &&
    typeof value.text === 'string'
  );
}

export function isSentenceExplainResponse(
  value: unknown,
): value is SentenceExplainResponse {
  if (!isRecord(value)) return false;
  if (value.ok === true) return typeof value.text === 'string';
  return value.ok === false && typeof value.reason === 'string';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
