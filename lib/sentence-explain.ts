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
  'Câu này chưa đủ dài để giải thích. Chọn cả câu (ít nhất bốn từ, kết thúc bằng dấu câu) rồi thử lại.';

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

/** Collapse whitespace runs and trim, capped at the selection limit. */
export function normalizeSentenceSelection(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, SENTENCE_SELECTION_MAX_CHARS);
}

const SENTENCE_FINAL_PUNCTUATION = /[.!?]["'”’)\]]*$/u;

/**
 * Sentence-like selection detector: at least four words AND
 * sentence-final punctuation (`.`, `?` or `!`, optionally followed
 * by a closing quote/paren/bracket). The word floor keeps short
 * punctuated phrases ("Thank you.") on the plain lookup path, and
 * the punctuation requirement keeps long unpunctuated phrases and
 * headlines there too. Heuristic by design: it routes the *offer*;
 * it never sends anything by itself.
 */
export function isSentenceLikeSelection(text: string): boolean {
  const normalized = normalizeSentenceSelection(text);
  if (!SENTENCE_FINAL_PUNCTUATION.test(normalized)) return false;
  return normalized.split(' ').filter((word) => word.length > 0).length >= 4;
}

/**
 * The one-shot request: system instructions + the sentence alone.
 * The user content is exactly the normalized sentence — no label,
 * no context block, no history.
 */
export function buildSentenceExplanationMessages(sentence: string): AiMessage[] {
  return [
    { role: 'system', content: SENTENCE_EXPLANATION_SYSTEM_PROMPT },
    { role: 'user', content: normalizeSentenceSelection(sentence) },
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
