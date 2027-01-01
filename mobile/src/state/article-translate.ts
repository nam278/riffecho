/**
 * Per-paragraph article translation (#221, mobile spec §6.10): one
 * tapped paragraph EN→VI through the existing mobile pipeline under
 * Hard rule 11. The gate is the shared lookup gloss plan
 * (`resolveMobileLookupGlossPlan`): AI runs only on an explicit AI
 * source or `auto` + Ưu tiên AI while translation is enabled. Mobile
 * has no on-device translator and article text has no YouTube VI
 * track, so every other route returns a visible reason with ZERO
 * network calls — and, for the no-AI-route branches, not even a key
 * read. Configured AI reuses `probeAiConfigured` +
 * `resolveAiTranslateConfig` + `requestAiTranslation` (the same seam
 * the lookup gloss and the drill AI window use); only the tapped
 * paragraph itself is sent.
 *
 * Results live in a caller-owned session cache
 * (`createArticleParagraphCache` below): keyed by probe index +
 * exact source text, cleared by the host on every document load. A
 * configured translation is also persisted in the bounded AI answer
 * cache (`getAiAnswer`/`putAiAnswer`, 90 days on mobile) so reopening an
 * article in a later session can reuse it exactly like the subtitle
 * translation cache.
 */
import { aiFailureKind, type AiFetch } from '@riff/lib/ai';
import { aiAnswerCacheKey } from '@riff/lib/ai-answer';
import type { RiffStorage } from '@riff/lib/storage';

import {
  probeAiConfigured,
  resolveAiTranslateConfig,
} from '@/state/ai-config';
import {
  aiTranslationFailureCopy,
  requestAiTranslation,
  type AiCompleteFn,
} from '@/state/ai-translation';
import {
  resolveMobileLookupGlossPlan,
  type LookupSettingsSnapshot,
} from '@/state/lookup';

export type ArticleTranslateSettings = LookupSettingsSnapshot;

export type ArticleTranslationOutcome =
  | { status: 'done'; text: string }
  | { status: 'unavailable'; reason: string }
  | { status: 'failed'; reason: string };

/**
 * Persistent identity for one paragraph translation: the exact source
 * text plus the resolved model identity through the shared answer key,
 * with kind `reader-paragraph`. That kind slot keeps it apart from a
 * sentence explanation for the same text, so one can never be served
 * as the other.
 */
export function articleParagraphAnswerKey(input: {
  provider: string;
  model: string;
  effort: string;
  baseUrl: string;
  text: string;
}): string {
  return aiAnswerCacheKey({ kind: 'reader-paragraph', ...input });
}

/** Visible reason when the effective route cannot translate article text. */
export function articleTranslationUnavailableReason(
  settings: ArticleTranslateSettings,
): string {
  if (!settings.translationEnabled) {
    return 'Chưa bật dịch. Bật dịch trong Cài đặt → Hiển thị rồi bấm Dịch lại.';
  }
  if (settings.translationSource === 'youtube') {
    return 'Nguồn dịch đang chọn là YouTube, không áp dụng cho bài báo. Chọn nguồn AI (hoặc Tự động + Ưu tiên AI) trong Cài đặt → Hiển thị.';
  }
  return 'Chưa đủ điều kiện dịch bằng AI. Bật Ưu tiên AI trong Cài đặt → Hiển thị và cấu hình AI trong Cài đặt → AI.';
}

export async function translateArticleParagraph(input: {
  text: string;
  settings: ArticleTranslateSettings;
  storage: Pick<RiffStorage, 'getAiKey'> & {
    getAiAnswer?: RiffStorage['getAiAnswer'];
    putAiAnswer?: RiffStorage['putAiAnswer'];
  };
  sessionId: string;
  completeFn?: AiCompleteFn;
  fetchImpl?: AiFetch;
}): Promise<ArticleTranslationOutcome> {
  const text = input.text.trim();
  if (text.length === 0) {
    return {
      status: 'unavailable',
      reason: 'Đoạn này trống, chưa có gì để dịch.',
    };
  }

  const plan = resolveMobileLookupGlossPlan(input.settings);
  if (plan.primary !== 'ai') {
    return {
      status: 'unavailable',
      reason: articleTranslationUnavailableReason(input.settings),
    };
  }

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

  // Persistent reuse (owner ask 2026-12-14): the same paragraph with
  // the same model identity is reused across sessions for 90 days on
  // mobile, like subtitle translations. Best-effort — a storage
  // failure still calls AI.
  const answerKey = articleParagraphAnswerKey({
    provider: resolution.config.provider.id,
    model: resolution.config.model.id,
    effort: resolution.config.effort,
    baseUrl: resolution.config.model.baseUrl,
    text,
  });
  const readAnswer = input.storage.getAiAnswer;
  if (readAnswer !== undefined) {
    try {
      const stored = await readAnswer.call(input.storage, answerKey);
      if (stored !== null && stored.length > 0) {
        return { status: 'done', text: stored };
      }
    } catch {
      // The live request decides the outcome.
    }
  }

  try {
    const { translation } = await requestAiTranslation(
      {
        provider: resolution.config.provider,
        model: resolution.config.model,
        effort: resolution.config.effort,
        apiKey: resolution.config.apiKey,
        sessionId: resolution.config.sessionId,
        text,
        context: '',
      },
      input.completeFn,
    );
    if (translation === null) {
      return {
        status: 'failed',
        reason: aiTranslationFailureCopy('empty', resolution.providerLabel),
      };
    }
    const writeAnswer = input.storage.putAiAnswer;
    if (writeAnswer !== undefined) {
      try {
        await writeAnswer.call(input.storage, answerKey, translation);
      } catch {
        // The translation still shows this session.
      }
    }
    return { status: 'done', text: translation };
  } catch (error) {
    return {
      status: 'failed',
      reason: aiTranslationFailureCopy(
        aiFailureKind(error),
        resolution.providerLabel,
      ),
    };
  }
}

/**
 * Reading-session paragraph cache (#221): probe index → translation,
 * validated against the exact source text so a remapped index after
 * a DOM shift misses instead of showing another paragraph's
 * translation. The host clears it on every document load; nothing
 * here touches storage.
 */
export type ArticleParagraphCache = {
  get(index: number, sourceText: string): string | undefined;
  set(index: number, sourceText: string, translation: string): void;
  clear(): void;
};

export function createArticleParagraphCache(): ArticleParagraphCache {
  const entries = new Map<
    number,
    { sourceText: string; translation: string }
  >();
  return {
    get(index, sourceText) {
      const entry = entries.get(index);
      return entry !== undefined && entry.sourceText === sourceText
        ? entry.translation
        : undefined;
    },
    set(index, sourceText, translation) {
      entries.set(index, { sourceText, translation });
    },
    clear() {
      entries.clear();
    },
  };
}
