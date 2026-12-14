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
