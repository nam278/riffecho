/**
 * AI translation prompt and pure helpers for mobile (ticket #182,
 * mobile-spec §8.6) — ported from the extension's
 * `features/translation/ai-translation.ts` so prompt, batch parsing,
 * cleanup and cache keys stay byte-identical with the extension; the
 * shared `lib/ai` adapter knows nothing about translation. The only
 * mobile deltas: requests ride the native HTTP bridge (no CORS), and
 * the auto-fallback hint names YouTube only (mobile has no on-device
 * translation source).
 */
import {
  complete,
  type AiCompletion,
  type AiFailureKind,
  type AiMessage,
  type AiModel,
  type AiProvider,
} from '@riff/lib/ai';

import { nativeFetch } from '@/platform/native-http';

export const AI_TRANSLATION_SYSTEM_PROMPT = [
  'Bạn là người dịch Anh–Việt cho người học tiếng Anh.',
  'Dịch câu người dùng gửi sang tiếng Việt tự nhiên, giữ nguyên ý và sắc thái.',
  'Giữ nguyên tên riêng, số liệu và thuật ngữ; không tự Việt hoá chúng.',
  'Nếu có câu trước hoặc câu sau, chỉ dùng chúng làm ngữ cảnh; chỉ dịch câu được đánh dấu cần dịch.',
  'Chỉ trả về bản dịch tiếng Việt. Không giải thích, không thêm nhãn, không lặp lại câu tiếng Anh, không dùng markdown.',
].join(' ');

export type AiTranslationBatchTarget = {
  text: string;
  context: string;
  /** English sentence immediately after `text`, context only. */
  contextAfter?: string;
};

/**
 * Batch prompt for the next few subtitle sentences. Each target carries the
 * sentence before it; the model returns one JSON array in document order so a
 * misaligned line can be rejected as a whole.
 */
export function buildAiTranslationBatchMessages(
  targets: readonly AiTranslationBatchTarget[],
): AiMessage[] {
  const count = targets.length;
  const system = [
    AI_TRANSLATION_SYSTEM_PROMPT,
    `Trả về đúng một JSON array gồm ${count} chuỗi tiếng Việt theo đúng thứ tự; không markdown, không giải thích, không thêm nhãn.`,
  ].join(' ');
  const lines = [
    'Câu trước và câu sau chỉ là ngữ cảnh; chỉ dịch các câu được đánh số.',
  ];
  targets.forEach((target, index) => {
    const context = target.context.trim();
    const contextAfter = (target.contextAfter ?? '').trim();
    lines.push('', `${index + 1}.`);
    if (context.length > 0) {
      lines.push(`Ngữ cảnh: ${context}`);
    }
    lines.push(`Câu cần dịch: ${target.text.trim()}`);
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

/**
 * Strict batch parser: exactly `expectedCount` non-empty strings in a JSON
 * array, optionally inside one Markdown fence. Any prose, wrong length, empty
 * line or non-string rejects the whole batch so the caller can fall back.
 */
export function parseAiTranslationBatch(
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
    const translation = normalizeAiTranslation(item);
    if (translation.length === 0) {
      return null;
    }
    translations.push(translation);
  }
  return translations;
}

export function buildAiTranslationMessages(
  text: string,
  context = '',
  contextAfter = '',
): AiMessage[] {
  const target = text.trim();
  const previous = context.trim();
  const next = contextAfter.trim();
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
    { role: 'system', content: AI_TRANSLATION_SYSTEM_PROMPT },
    { role: 'user', content },
  ];
}

/** Remove an accidental Markdown fence and surrounding whitespace. */
export function normalizeAiTranslation(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(FENCED_BLOCK);
  return (fenced?.[1] ?? trimmed).trim();
}

/** Port of the extension's `aiFailureCopy` (features/ai/copy.ts). */
export function aiFailureCopy(
  kind: AiFailureKind,
  providerLabel: string = 'AI',
): string {
  switch (kind) {
    case 'not-configured':
      return `Chưa có API key. Dán key ${providerLabel} rồi lưu.`;
    case 'unauthorized':
      return 'API key không hợp lệ hoặc đã bị thu hồi. Kiểm tra lại key.';
    case 'forbidden':
      return `Key không có quyền dùng model này, hoặc tài khoản ${providerLabel} chưa bật model.`;
    case 'rate-limited':
      return `Đã chạm giới hạn tạm thời của ${providerLabel}. Thử lại sau ít phút.`;
    case 'no-model':
      return 'Không tìm thấy model này. Chọn model khác hoặc nhập ID thủ công.';
    case 'server':
      return `Máy chủ ${providerLabel} đang lỗi. Thử lại sau.`;
    case 'network':
      return `Không kết nối được tới ${providerLabel}. Kiểm tra mạng rồi thử lại.`;
    case 'empty':
      return `${providerLabel} trả về nội dung rỗng. Thử lại.`;
    case 'failed':
      return `Không gọi được ${providerLabel}. Thử lại.`;
  }
}

export function aiTranslationFailureCopy(
  kind: AiFailureKind,
  providerLabel: string = 'AI',
): string {
  if (kind === 'not-configured') {
    return `Chưa cấu hình ${providerLabel}. Thêm API key hoặc nhập Base URL + Model ID trong Cài đặt → AI.`;
  }
  return aiFailureCopy(kind, providerLabel);
}

/**
 * `auto` with Ưu tiên AI keeps going after AI fails. The Xem bar/sheet
 * must say why it is showing YouTube instead of AI.
 */
export function aiAutoFallbackHint(
  kind: AiFailureKind,
  providerLabel: string,
): string {
  return `${aiTranslationFailureCopy(kind, providerLabel)} Đang dùng bản dịch YouTube.`;
}

function normalizeCacheText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Caption text never contains NUL, so context and target cannot run together. */
const CACHE_CONTEXT_SEPARATOR = '\u0000';

/** FNV-1a 32-bit, hex padded; enough to keep cache keys small. */
export function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Cache identity: provider, model, effort and the normalised
 * context + text + following context. Changing any part avoids mixing
 * translations from different configs; two occurrences of the same
 * sentence under different surrounding context stay distinct. An empty
 * following context keeps the pre-contextAfter key byte-identical, so
 * existing cache entries stay valid. Identical to the extension's key,
 * so entries stay interchangeable.
 */
export function aiTranslationCacheKey(input: {
  providerId: string;
  modelId: string;
  effort: string;
  /** Manual providers can reuse a model id on a different host. */
  providerBaseUrl?: string;
  text: string;
  context: string;
  /** Immediately following English sentence, used for context only. */
  contextAfter?: string;
}): string {
  const contextAfter = normalizeCacheText(input.contextAfter ?? '');
  const hashed =
    normalizeCacheText(input.context) +
    CACHE_CONTEXT_SEPARATOR +
    normalizeCacheText(input.text) +
    (contextAfter.length > 0
      ? CACHE_CONTEXT_SEPARATOR + contextAfter
      : '');
  return [
    input.providerId,
    input.modelId,
    input.effort,
    input.providerBaseUrl ?? '',
    fnv1a(hashed),
  ].join('|');
}

export type AiTranslationRequest = {
  provider: AiProvider;
  model: AiModel;
  effort: string;
  apiKey: string;
  sessionId: string;
  text: string;
  /** Immediately preceding English sentence, used for context only. */
  context: string;
  /** Immediately following English sentence, used for context only. */
  contextAfter?: string;
  signal?: AbortSignal;
};

export type AiCompleteFn = (
  provider: AiProvider,
  input: {
    apiKey: string;
    model: AiModel;
    effort?: string | null;
    messages: AiMessage[];
    sessionId?: string;
    signal?: AbortSignal;
  },
) => Promise<AiCompletion>;

const defaultComplete: AiCompleteFn = (provider, input) =>
  complete(provider, input, nativeFetch);

/**
 * One EN→VI request shared by the active sentence and the prefetch window.
 * Both paths must use the same prompt, cache key and cleanup or their cache
 * entries stop matching. `translation: null` means the model returned an
 * empty result.
 */
export async function requestAiTranslation(
  input: AiTranslationRequest,
  completeFn: AiCompleteFn = defaultComplete,
): Promise<{ cacheKey: string; translation: string | null }> {
  const cacheKey = aiTranslationCacheKey({
    providerId: input.provider.id,
    modelId: input.model.id,
    effort: input.effort,
    providerBaseUrl: input.provider.chatBaseUrl,
    text: input.text,
    context: input.context,
    contextAfter: input.contextAfter,
  });
  const completion = await completeFn(input.provider, {
    apiKey: input.apiKey,
    model: input.model,
    effort: input.effort,
    messages: buildAiTranslationMessages(
      input.text,
      input.context,
      input.contextAfter ?? '',
    ),
    sessionId: input.sessionId,
    signal: input.signal,
  });
  const translation = normalizeAiTranslation(completion.text);
  return {
    cacheKey,
    translation: translation.length > 0 ? translation : null,
  };
}

export type AiTranslationBatchRequest = {
  provider: AiProvider;
  model: AiModel;
  effort: string;
  apiKey: string;
  sessionId: string;
  targets: readonly AiTranslationBatchTarget[];
  signal?: AbortSignal;
};

/**
 * One batch request for several subtitle targets. Returns null when the model
 * did not produce a valid array; the caller then falls back to single
 * requests so a bad response cannot blank a row.
 */
export async function requestAiTranslationBatch(
  input: AiTranslationBatchRequest,
  completeFn: AiCompleteFn = defaultComplete,
): Promise<string[] | null> {
  if (input.targets.length === 0) {
    return [];
  }
  const completion = await completeFn(input.provider, {
    apiKey: input.apiKey,
    model: input.model,
    effort: input.effort,
    messages: buildAiTranslationBatchMessages(input.targets),
    sessionId: input.sessionId,
    signal: input.signal,
  });
  return parseAiTranslationBatch(completion.text, input.targets.length);
}

/** App-session cache shared by the active sentence and the prefetch window. */
const aiSessionCache = new Map<string, string>();

export function readAiTranslationCache(key: string): string | undefined {
  return aiSessionCache.get(key);
}

export function writeAiTranslationCache(key: string, text: string): void {
  aiSessionCache.set(key, text);
}

/** Drop every app-session translation, e.g. after clearing the disk cache. */
export function resetAiTranslationSessionCache(): void {
  aiSessionCache.clear();
}
