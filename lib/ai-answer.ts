/**
 * One identity format for persisted AI answers (sentence explanations
 * and reader paragraph translations). The `kind` slot separates
 * answer families so a future third consumer can never reuse another
 * family's answer for the same provider/model/text; the resolved
 * model identity keeps a settings change a miss.
 *
 * Pure and shared by the extension transports and mobile; the storage
 * layer hashes the returned key for its `ai-answer:<hash>` document.
 */
export type AiAnswerKind = 'explain' | 'reader-paragraph' | 'external-subtitle';

export function aiAnswerCacheKey(input: {
  kind: AiAnswerKind;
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
    input.kind,
    input.text.replace(/\s+/g, ' ').trim(),
  ].join('\u0000');
}
