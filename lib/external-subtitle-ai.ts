/**
 * External subtitle AI translation contract (v1.50, #284).
 *
 * Pure, Chrome-free helpers for the "Dịch AI" second line: an any-language →
 * Vietnamese prompt, strict batch parsing, a versioned `ai-answer:*` cache
 * identity (kind `external-subtitle`, shared TTL/cap and clear action with the
 * other persisted AI answers, never the YouTube translation cache), next-cue
 * prefetch targets and the background message contracts. The provider/model/
 * effort/key stay in the background; only cue text and neighbour context
 * cross the message boundary.
 */

import type { AiMessage } from './ai/types';
import { aiAnswerCacheKey } from './ai-answer';
import type { ExternalSubtitleCue } from './external-subtitle';

/**
 * Bump when the external-subtitle prompt or payload shape changes; the
 * version is part of the cache identity so older answers miss instead of
 * mixing with a newer prompt. YouTube video translation keys are untouched.
 */
export const EXTERNAL_SUBTITLE_AI_PROMPT_VERSION = 1;
/** Prefetch at most three following cues in one batch request. */
export const EXTERNAL_SUBTITLE_AI_BATCH_MAX = 3;
/**
 * Max characters sent per cue or neighbour-context string (#288). Giant or
 * malformed cues are truncated before leaving the browser so one request can
 * never carry a near-whole subtitle file; the overlay and lookup still show
 * the full parsed cue text.
 */
export const EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS = 2_000;

/** Trim and cap one cue/context string for the AI payload and its cache key. */
export function capExternalSubtitleAiText(text: string): string {
  const trimmed = text.trim();
  return trimmed.length > EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS
    ? trimmed.slice(0, EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS)
    : trimmed;
}

export const EXTERNAL_SUBTITLE_AI_SYSTEM_PROMPT = [
  'Bạn là người dịch phụ đề cho người học trong RiffEcho.',
  'Tự nhận diện ngôn ngữ nguồn của câu người dùng gửi và dịch sang tiếng Việt tự nhiên, giữ nguyên ý và sắc thái.',
  'Giữ nguyên tên riêng, số liệu và thuật ngữ; không tự Việt hoá chúng.',
  'Giữ nguyên số dòng và chỗ xuống dòng của câu gốc nếu có.',
  'Nếu có câu trước hoặc câu sau, chỉ dùng chúng làm ngữ cảnh; chỉ dịch câu được đánh dấu cần dịch.',
  'Chỉ trả về bản dịch tiếng Việt. Không giải thích, không thêm nhãn, không lặp lại câu gốc, không dùng markdown.',
].join(' ');

export const EXTERNAL_SUBTITLE_AI_PENDING_COPY = 'Đang dịch…';
export const EXTERNAL_SUBTITLE_AI_ERROR_COPY =
  'Không dịch được. Đang giữ phụ đề gốc.';
export const EXTERNAL_SUBTITLE_AI_ERROR_SHORT_COPY = 'Không dịch được';

export function externalSubtitleAiErrorCopy(error: string | null): string {
  if (error === 'not-configured') {
    return 'Chưa cấu hình AI.';
  }
  return EXTERNAL_SUBTITLE_AI_ERROR_COPY;
}

export type ExternalSubtitleAiTarget = {
  text: string;
  /** Immediately preceding cue text, context only. */
  context: string;
  /** Immediately following cue text, context only. */
  contextAfter: string;
};

export function buildExternalSubtitleAiMessages(
  text: string,
  context = '',
  contextAfter = '',
): AiMessage[] {
  const target = capExternalSubtitleAiText(text);
  const previous = capExternalSubtitleAiText(context);
  const next = capExternalSubtitleAiText(contextAfter);
  let content = target;
  if (previous.length > 0 || next.length > 0) {
    const lines: string[] = [];
    if (previous.length > 0) {
      lines.push('Câu trước (chỉ ngữ cảnh, không dịch):', previous, '');
    }
    lines.push('Câu cần dịch:', target);
    if (next.length > 0) {
      lines.push('', 'Câu sau (chỉ ngữ cảnh, không dịch):', next);
    }
    content = lines.join('\n');
  }
  return [
    { role: 'system', content: EXTERNAL_SUBTITLE_AI_SYSTEM_PROMPT },
    { role: 'user', content },
  ];
}

export function buildExternalSubtitleAiBatchMessages(
  targets: readonly ExternalSubtitleAiTarget[],
): AiMessage[] {
  const count = targets.length;
  const system = [
    EXTERNAL_SUBTITLE_AI_SYSTEM_PROMPT,
    `Trả về đúng một JSON array gồm ${count} chuỗi tiếng Việt theo đúng thứ tự; không markdown, không giải thích, không thêm nhãn.`,
  ].join(' ');
  const lines = [
    'Câu trước và câu sau chỉ là ngữ cảnh; chỉ dịch các câu được đánh số.',
  ];
  targets.forEach((target, index) => {
    const context = capExternalSubtitleAiText(target.context);
    const contextAfter = capExternalSubtitleAiText(target.contextAfter);
    lines.push('', `${index + 1}.`);
    if (context.length > 0) {
      lines.push(`Ngữ cảnh: ${context}`);
    }
    lines.push(`Câu cần dịch: ${capExternalSubtitleAiText(target.text)}`);
    if (contextAfter.length > 0) {
      lines.push(`Ngữ cảnh sau: ${contextAfter}`);
    }
  });
  return [
    { role: 'system', content: system },
    { role: 'user', content: lines.join('\n') },
  ];
}

const FENCED_BLOCK = /^```[a-zA-Z0-9_-]*\s*\n?([\s\S]*?)\n?```$/;

/** Remove an accidental Markdown fence and surrounding whitespace. */
export function normalizeExternalSubtitleAiTranslation(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(FENCED_BLOCK);
  return (fenced?.[1] ?? trimmed).trim();
}

/**
 * Strict batch parser: exactly `expectedCount` non-empty strings in a JSON
 * array, optionally inside one Markdown fence. Any prose, wrong length, empty
 * line or non-string rejects the whole batch; nothing is cached on failure.
 */
export function parseExternalSubtitleAiBatch(
  text: string,
  expectedCount: number,
): string[] | null {
  if (!Number.isInteger(expectedCount) || expectedCount <= 0) {
    return null;
  }
  const trimmed = text.trim();
  const fenced = trimmed.match(FENCED_BLOCK);
  const raw = (fenced?.[1] ?? trimmed).trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length !== expectedCount) {
    return null;
  }
  const translations: string[] = [];
  for (const item of parsed) {
    if (typeof item !== 'string') {
      return null;
    }
    const translation = normalizeExternalSubtitleAiTranslation(item);
    if (translation.length === 0) {
      return null;
    }
    translations.push(translation);
  }
  return translations;
}

function normalizeCachePart(value: string): string {
  return value.replace(/\u0000/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Cache identity for one external subtitle translation: the shared
 * `ai-answer` key with kind `external-subtitle` and the prompt version plus
 * context + cue text + following context in the text slot. It never collides
 * with sentence explanations, reader paragraphs or the YouTube
 * `ai-translation:*` documents.
 */
export function externalSubtitleAiCacheKey(input: {
  provider: string;
  model: string;
  effort: string;
  baseUrl: string;
  text: string;
  context: string;
  contextAfter: string;
}): string {
  return aiAnswerCacheKey({
    kind: 'external-subtitle',
    provider: input.provider,
    model: input.model,
    effort: input.effort,
    baseUrl: input.baseUrl,
    text: [
      `v${EXTERNAL_SUBTITLE_AI_PROMPT_VERSION}`,
      normalizeCachePart(capExternalSubtitleAiText(input.context)),
      normalizeCachePart(capExternalSubtitleAiText(input.text)),
      normalizeCachePart(capExternalSubtitleAiText(input.contextAfter)),
    ].join('\u0000'),
  });
}

/** Stable key for one cue (start/end/text) used to de-dupe AI work. */
export function externalSubtitleCueKey(cue: ExternalSubtitleCue): string {
  return `${cue.startMs}:${cue.endMs}:${cue.text}`;
}

function cueIndex(cues: readonly ExternalSubtitleCue[]): Map<string, number> {
  const index = new Map<string, number>();
  cues.forEach((cue, position) => {
    const key = externalSubtitleCueKey(cue);
    if (!index.has(key)) {
      index.set(key, position);
    }
  });
  return index;
}

function targetAt(
  cues: readonly ExternalSubtitleCue[],
  index: number,
): ExternalSubtitleAiTarget {
  return {
    text: capExternalSubtitleAiText(cues[index]!.text),
    context: capExternalSubtitleAiText(cues[index - 1]?.text ?? ''),
    contextAfter: capExternalSubtitleAiText(cues[index + 1]?.text ?? ''),
  };
}

/** Active cue target with immediate neighbour context, or null when missing. */
export function externalSubtitleAiTargetForCue(
  cues: readonly ExternalSubtitleCue[],
  activeCue: ExternalSubtitleCue | null,
): ExternalSubtitleAiTarget | null {
  if (activeCue === null) {
    return null;
  }
  const index = cueIndex(cues).get(externalSubtitleCueKey(activeCue));
  if (index === undefined) {
    return null;
  }
  return targetAt(cues, index);
}

/**
 * Up to `limit` (default three) following cues after the active one, each with
 * its immediate neighbour context, for one bounded prefetch batch.
 */
export function externalSubtitleAiPrefetchTargets(
  cues: readonly ExternalSubtitleCue[],
  activeCue: ExternalSubtitleCue | null,
  limit: number = EXTERNAL_SUBTITLE_AI_BATCH_MAX,
): ExternalSubtitleAiTarget[] {
  if (activeCue === null) {
    return [];
  }
  const index = cueIndex(cues).get(externalSubtitleCueKey(activeCue));
  if (index === undefined) {
    return [];
  }
  const count = Math.max(
    0,
    Math.min(EXTERNAL_SUBTITLE_AI_BATCH_MAX, Math.floor(limit)),
  );
  const targets: ExternalSubtitleAiTarget[] = [];
  for (
    let position = index + 1;
    position < cues.length && targets.length < count;
    position += 1
  ) {
    targets.push(targetAt(cues, position));
  }
  return targets;
}

/**
 * Keys worth keeping in the content script's AI cache while the video is at
 * `activeCue`: the active cue plus up to three upcoming cues. Older cues are
 * dropped so long sessions never grow the in-memory maps forever.
 */
export function externalSubtitleAiWindowKeys(
  cues: readonly ExternalSubtitleCue[],
  activeCue: ExternalSubtitleCue | null,
  limit: number = EXTERNAL_SUBTITLE_AI_BATCH_MAX,
): string[] {
  if (activeCue === null) {
    return [];
  }
  const index = cueIndex(cues).get(externalSubtitleCueKey(activeCue));
  if (index === undefined) {
    return [];
  }
  const count = Math.max(0, Math.floor(limit));
  const keys: string[] = [];
  for (
    let position = index;
    position < cues.length && keys.length < count + 1;
    position += 1
  ) {
    keys.push(externalSubtitleCueKey(cues[position]!));
  }
  return keys;
}

/** Keep only entries whose keys are in the active/upcoming window. */
export function pruneExternalSubtitleAiEntries<T>(
  entries: Readonly<Record<string, T>>,
  keepKeys: readonly string[],
): Record<string, T> {
  const keep = new Set(keepKeys);
  const next: Record<string, T> = {};
  for (const [key, value] of Object.entries(entries)) {
    if (keep.has(key)) {
      next[key] = value;
    }
  }
  return next;
}

/**
 * Which action the secondary-line remove affordance offers: with AI active
 * it must only turn AI off (keeping the saved secondary track for toggling
 * back); with AI off it deletes the real secondary track when present.
 */
export type ExternalSubtitleSecondaryAction =
  | 'disable-ai'
  | 'remove-track'
  | 'none';

export function externalSubtitleSecondaryAction(input: {
  aiActive: boolean;
  hasSecondaryTrack: boolean;
}): ExternalSubtitleSecondaryAction {
  if (input.aiActive) {
    return 'disable-ai';
  }
  return input.hasSecondaryTrack ? 'remove-track' : 'none';
}

// ---------------------------------------------------------------------------
// Background message contracts
// ---------------------------------------------------------------------------

export type ExternalSubtitleAiRequest = {
  type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE';
  text: string;
  context: string;
  contextAfter: string;
};

export type ExternalSubtitleAiResponse =
  | { ok: true; translation: string }
  | { ok: false; error: string };

export type ExternalSubtitleAiBatchRequest = {
  type: 'EXTERNAL_SUBTITLE_AI_TRANSLATE_BATCH';
  targets: ExternalSubtitleAiTarget[];
};

export type ExternalSubtitleAiBatchResponse =
  | { ok: true; translations: string[] }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isCappedText(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length <= EXTERNAL_SUBTITLE_AI_CUE_MAX_CHARS
  );
}

function isTarget(value: unknown): value is ExternalSubtitleAiTarget {
  return (
    isRecord(value) &&
    typeof value.text === 'string' &&
    value.text.trim().length > 0 &&
    isCappedText(value.text) &&
    isCappedText(value.context) &&
    isCappedText(value.contextAfter)
  );
}

export function isExternalSubtitleAiRequest(
  value: unknown,
): value is ExternalSubtitleAiRequest {
  return (
    isRecord(value) &&
    value.type === 'EXTERNAL_SUBTITLE_AI_TRANSLATE' &&
    isTarget(value)
  );
}

export function isExternalSubtitleAiBatchRequest(
  value: unknown,
): value is ExternalSubtitleAiBatchRequest {
  return (
    isRecord(value) &&
    value.type === 'EXTERNAL_SUBTITLE_AI_TRANSLATE_BATCH' &&
    Array.isArray(value.targets) &&
    value.targets.length > 0 &&
    value.targets.length <= EXTERNAL_SUBTITLE_AI_BATCH_MAX &&
    value.targets.every(isTarget)
  );
}

export function isExternalSubtitleAiResponse(
  value: unknown,
): value is ExternalSubtitleAiResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    return (
      typeof value.translation === 'string' &&
      value.translation.trim().length > 0
    );
  }
  return value.ok === false && typeof value.error === 'string';
}

export function isExternalSubtitleAiBatchResponse(
  value: unknown,
): value is ExternalSubtitleAiBatchResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    return (
      Array.isArray(value.translations) &&
      value.translations.length > 0 &&
      value.translations.length <= EXTERNAL_SUBTITLE_AI_BATCH_MAX &&
      value.translations.every(
        (translation) =>
          typeof translation === 'string' &&
          translation.trim().length > 0,
      )
    );
  }
  return value.ok === false && typeof value.error === 'string';
}
