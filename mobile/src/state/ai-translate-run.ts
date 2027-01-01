/**
 * One AI sentence-window run for mobile (#182): the active sentence
 * (single request) plus up to three upcoming sentences (one batch,
 * falling back to singles on a malformed array), mirroring the
 * extension panel planner. Pure orchestration over injected deps —
 * the React hook only owns state and cancellation.
 *
 * Cache first (app-session, then the per-video persistent document):
 * a fully cached window sends nothing. `activeFailure` is set only
 * when the active sentence itself could not be translated; prefetch
 * failures are silent and simply leave those rows untranslated.
 */
import {
  aiFailureKind,
  type AiFailureKind,
  type AiModel,
  type AiProvider,
} from '@riff/lib/ai';
import type { Segment } from '@riff/lib/messages';
import {
  nextAiContextTargets,
  nextSegmentText,
  previousSegmentText,
} from '@riff/lib/translation';

import {
  aiTranslationCacheKey,
  readAiTranslationCache,
  requestAiTranslation,
  requestAiTranslationBatch,
  writeAiTranslationCache,
  type AiCompleteFn,
} from '@/state/ai-translation';

export type AiTranslateConfig = {
  provider: AiProvider;
  model: AiModel;
  effort: string;
  apiKey: string;
  sessionId: string;
};

export type AiTranslateDeps = {
  ensureLoaded: () => Promise<void>;
  persist: (cacheKey: string, translation: string) => Promise<void>;
  completeSingle?: AiCompleteFn;
  completeBatch?: AiCompleteFn;
};

export type AiTranslateRunResult = {
  rows: ReadonlyMap<string, string>;
  activeFailure: AiFailureKind | null;
};

type WindowTarget = {
  id: string;
  text: string;
  context: string;
  contextAfter: string;
  cacheKey: string;
};

function cacheKeyFor(config: AiTranslateConfig, target: WindowTarget): string {
  return aiTranslationCacheKey({
    providerId: config.provider.id,
    modelId: config.model.id,
    effort: config.effort,
    providerBaseUrl: config.provider.chatBaseUrl,
    text: target.text,
    context: target.context,
    contextAfter: target.contextAfter,
  });
}

export async function runAiSentenceWindow(input: {
  segments: readonly Segment[];
  activeId: string;
  config: AiTranslateConfig;
  deps: AiTranslateDeps;
  /**
   * Send the previous/following English sentences as context (default
   * true). Nghe chép turns this off so hidden sentences never leave the app.
   */
  includeContext?: boolean;
  /**
   * Prefetch up to three upcoming sentences in one batch (default true).
   * Nghe chép turns this off: only the exposed sentence may be translated.
   */
  prefetchUpcoming?: boolean;
}): Promise<AiTranslateRunResult> {
  const {
    segments,
    activeId,
    config,
    deps,
    includeContext = true,
    prefetchUpcoming = true,
  } = input;
  const active = segments.find((segment) => segment.id === activeId);
  const rows = new Map<string, string>();
  if (active === undefined) {
    return { rows, activeFailure: null };
  }

  await deps.ensureLoaded();

  const activeTarget: WindowTarget = {
    id: active.id,
    text: active.text,
    context: includeContext ? previousSegmentText(segments, active.id) : '',
    contextAfter: includeContext
      ? nextSegmentText(segments, active.id)
      : '',
    cacheKey: '',
  };
  activeTarget.cacheKey = cacheKeyFor(config, activeTarget);

  const upcoming: WindowTarget[] = prefetchUpcoming
    ? nextAiContextTargets(segments, active.id, 3).map((target) => {
        const windowTarget: WindowTarget = {
          id: target.id,
          text: target.text,
          context: includeContext ? target.context : '',
          contextAfter: includeContext ? target.contextAfter : '',
          cacheKey: '',
        };
        windowTarget.cacheKey = cacheKeyFor(config, windowTarget);
        return windowTarget;
      })
    : [];

  let activeFailure: AiFailureKind | null = null;
  const missingUpcoming: WindowTarget[] = [];

  const cachedActive = readAiTranslationCache(activeTarget.cacheKey);
  if (cachedActive !== undefined) {
    rows.set(active.id, cachedActive);
  } else {
    try {
      const result = await requestAiTranslation(
        {
          provider: config.provider,
          model: config.model,
          effort: config.effort,
          apiKey: config.apiKey,
          sessionId: config.sessionId,
          text: active.text,
          context: activeTarget.context,
          contextAfter: activeTarget.contextAfter,
        },
        deps.completeSingle,
      );
      if (result.translation === null) {
        activeFailure = 'empty';
      } else {
        rows.set(active.id, result.translation);
        writeAiTranslationCache(result.cacheKey, result.translation);
        await deps.persist(result.cacheKey, result.translation);
      }
    } catch (error) {
      activeFailure = aiFailureKind(error);
    }
  }

  for (const target of upcoming) {
    const cached = readAiTranslationCache(target.cacheKey);
    if (cached !== undefined) rows.set(target.id, cached);
    else missingUpcoming.push(target);
  }

  if (missingUpcoming.length > 0) {
    let batch: string[] | null = null;
    try {
      batch = await requestAiTranslationBatch(
        {
          provider: config.provider,
          model: config.model,
          effort: config.effort,
          apiKey: config.apiKey,
          sessionId: config.sessionId,
          targets: missingUpcoming.map((target) => ({
            text: target.text,
            context: target.context,
            contextAfter: target.contextAfter,
          })),
        },
        deps.completeBatch,
      );
    } catch {
      batch = null;
    }
    if (batch !== null) {
      for (const [index, target] of missingUpcoming.entries()) {
        const translation = batch[index];
        if (translation === undefined) continue;
        rows.set(target.id, translation);
        writeAiTranslationCache(target.cacheKey, translation);
        await deps.persist(target.cacheKey, translation);
      }
    } else {
      // Malformed batch: fall back to singles so one bad response
      // cannot blank the whole prefetch window (extension rule).
      for (const target of missingUpcoming) {
        try {
          const result = await requestAiTranslation(
            {
              provider: config.provider,
              model: config.model,
              effort: config.effort,
              apiKey: config.apiKey,
              sessionId: config.sessionId,
              text: target.text,
              context: target.context,
              contextAfter: target.contextAfter,
            },
            deps.completeSingle,
          );
          if (result.translation !== null) {
            rows.set(target.id, result.translation);
            writeAiTranslationCache(result.cacheKey, result.translation);
            await deps.persist(result.cacheKey, result.translation);
          }
        } catch {
          // Prefetch failure: row stays untranslated this run.
        }
      }
    }
  }

  return { rows, activeFailure };
}
