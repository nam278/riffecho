/**
 * Background-side AI translation for external subtitles (v1.50, #284).
 *
 * The content script can never see the API key and the host page CSP may
 * block the provider, so both the single active cue and the bounded prefetch
 * batch of up to three following cues run here with the dedicated external
 * subtitle provider/model/effort config (#288; independent of the AI tab's
 * translation model and Mẫu câu). Translations cache in the existing
 * `ai-answer:*` store (kind `external-subtitle`, prompt version in the key,
 * shared TTL/cap and cleared by "Xoá cache AI"); the YouTube per-video
 * translation cache is never read or written. Requests are deduped in-flight
 * per cache key, failures are never cached, and the key stays in storage.
 */

import {
  aiFailureKind,
  complete,
  type AiCompleteInput,
  type AiModel,
  type AiProvider,
} from '@/lib/ai';
import {
  buildExternalSubtitleAiBatchMessages,
  buildExternalSubtitleAiMessages,
  externalSubtitleAiCacheKey,
  normalizeExternalSubtitleAiTranslation,
  parseExternalSubtitleAiBatch,
  type ExternalSubtitleAiBatchRequest,
  type ExternalSubtitleAiBatchResponse,
  type ExternalSubtitleAiRequest,
  type ExternalSubtitleAiResponse,
  type ExternalSubtitleAiTarget,
} from '@/lib/external-subtitle-ai';
import { getRiffStorage } from '@/lib/storage';

import {
  backgroundAiSessionId,
  resolveBackgroundExternalSubtitleAiConfig,
  type BackgroundAiConfig,
} from './ai-request-config';

export type ExternalSubtitleAiCompleteFn = (
  provider: AiProvider,
  input: AiCompleteInput,
) => Promise<{ text: string }>;

export type ExternalSubtitleAiHandlerDeps = {
  resolveConfig: () => Promise<BackgroundAiConfig | null>;
  complete: ExternalSubtitleAiCompleteFn;
  readAnswer: (cacheKey: string) => Promise<string | null>;
  writeAnswer: (cacheKey: string, text: string) => Promise<void>;
  sessionId: string;
};

export type ExternalSubtitleAiHandlers = {
  translate: (
    request: ExternalSubtitleAiRequest,
  ) => Promise<ExternalSubtitleAiResponse>;
  translateBatch: (
    request: ExternalSubtitleAiBatchRequest,
  ) => Promise<ExternalSubtitleAiBatchResponse>;
};

type KeyOutcome =
  | { ok: true; translation: string }
  | { ok: false; error: string };

type InFlight = {
  promise: Promise<KeyOutcome>;
  settle: (outcome: KeyOutcome) => void;
};

function createInFlight(): InFlight {
  let settled = false;
  let resolve!: (outcome: KeyOutcome) => void;
  const promise = new Promise<KeyOutcome>((done) => {
    resolve = done;
  });
  return {
    promise,
    settle: (outcome) => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(outcome);
    },
  };
}

function toResponse(outcome: KeyOutcome): ExternalSubtitleAiResponse {
  return outcome.ok
    ? { ok: true, translation: outcome.translation }
    : { ok: false, error: outcome.error };
}

function keyFor(
  config: BackgroundAiConfig,
  input: ExternalSubtitleAiTarget,
): string {
  return externalSubtitleAiCacheKey({
    provider: config.provider.id,
    model: config.model.id,
    effort: config.effort,
    baseUrl: config.provider.chatBaseUrl,
    text: input.text,
    context: input.context,
    contextAfter: input.contextAfter,
  });
}

async function readCached(
  deps: ExternalSubtitleAiHandlerDeps,
  key: string,
): Promise<string | null> {
  try {
    const cached = await deps.readAnswer(key);
    if (cached !== null && cached.trim().length > 0) {
      return cached.trim();
    }
  } catch {
    // The cache is best-effort; the live request still decides the outcome.
  }
  return null;
}

async function writeCached(
  deps: ExternalSubtitleAiHandlerDeps,
  key: string,
  translation: string,
): Promise<void> {
  try {
    await deps.writeAnswer(key, translation);
  } catch {
    // A cache write failure must never fail or discard the translation.
  }
}

export function createExternalSubtitleAiHandlers(
  deps: ExternalSubtitleAiHandlerDeps,
): ExternalSubtitleAiHandlers {
  /** One shared promise per cache key across single and batch requests. */
  const inFlight = new Map<string, InFlight>();

  async function runSingle(
    config: BackgroundAiConfig,
    request: ExternalSubtitleAiRequest,
  ): Promise<KeyOutcome> {
    const key = keyFor(config, {
      text: request.text,
      context: request.context,
      contextAfter: request.contextAfter,
    });
    const owner = createInFlight();
    inFlight.set(key, owner);
    try {
      const cached = await readCached(deps, key);
      if (cached !== null) {
        const outcome: KeyOutcome = { ok: true, translation: cached };
        owner.settle(outcome);
        return outcome;
      }
      try {
        const completion = await deps.complete(config.provider, {
          apiKey: config.apiKey,
          model: config.model,
          effort: config.effort,
          messages: buildExternalSubtitleAiMessages(
            request.text,
            request.context,
            request.contextAfter,
          ),
          sessionId: deps.sessionId,
        });
        const translation = normalizeExternalSubtitleAiTranslation(
          completion.text,
        );
        if (translation.length === 0) {
          const outcome: KeyOutcome = { ok: false, error: 'empty' };
          owner.settle(outcome);
          return outcome;
        }
        await writeCached(deps, key, translation);
        const outcome: KeyOutcome = { ok: true, translation };
        owner.settle(outcome);
        return outcome;
      } catch (error) {
        const outcome: KeyOutcome = {
          ok: false,
          error: aiFailureKind(error),
        };
        owner.settle(outcome);
        return outcome;
      }
    } finally {
      owner.settle({ ok: false, error: 'failed' });
      if (inFlight.get(key) === owner) {
        inFlight.delete(key);
      }
    }
  }

  return {
    async translate(request) {
      const config = await deps.resolveConfig();
      if (config === null) {
        return { ok: false, error: 'not-configured' };
      }
      const key = keyFor(config, {
        text: request.text,
        context: request.context,
        contextAfter: request.contextAfter,
      });
      const existing = inFlight.get(key);
      if (existing !== undefined) {
        return toResponse(await existing.promise);
      }
      return toResponse(await runSingle(config, request));
    },

    async translateBatch(request) {
      const config = await deps.resolveConfig();
      if (config === null) {
        return { ok: false, error: 'not-configured' };
      }

      type Slot = {
        key: string;
        target: ExternalSubtitleAiTarget;
        indexes: number[];
        entry: InFlight;
        owned: boolean;
      };

      const unique = new Map<string, Slot>();
      request.targets.forEach((target, index) => {
        const key = keyFor(config, target);
        const existing = unique.get(key);
        if (existing !== undefined) {
          existing.indexes.push(index);
          return;
        }
        unique.set(key, {
          key,
          target,
          indexes: [index],
          entry: createInFlight(),
          owned: false,
        });
      });

      const slots = [...unique.values()];
      for (const slot of slots) {
        const existing = inFlight.get(slot.key);
        if (existing !== undefined) {
          slot.entry = existing;
          slot.owned = false;
        } else {
          slot.owned = true;
          inFlight.set(slot.key, slot.entry);
        }
      }

      const owned = slots.filter((slot) => slot.owned);
      if (owned.length > 0) {
        try {
          const cached = await Promise.all(
            owned.map((slot) => readCached(deps, slot.key)),
          );
          const missing: Slot[] = [];
          owned.forEach((slot, index) => {
            const hit = cached[index];
            if (hit !== null && hit !== undefined) {
              slot.entry.settle({ ok: true, translation: hit });
            } else {
              missing.push(slot);
            }
          });
          if (missing.length > 0) {
            try {
              const completion = await deps.complete(config.provider, {
                apiKey: config.apiKey,
                model: config.model,
                effort: config.effort,
                messages: buildExternalSubtitleAiBatchMessages(
                  missing.map((slot) => slot.target),
                ),
                sessionId: deps.sessionId,
              });
              const translations = parseExternalSubtitleAiBatch(
                completion.text,
                missing.length,
              );
              if (translations === null) {
                for (const slot of missing) {
                  slot.entry.settle({ ok: false, error: 'failed' });
                }
              } else {
                await Promise.all(
                  missing.map(async (slot, index) => {
                    const translation = translations[index]!;
                    await writeCached(deps, slot.key, translation);
                    slot.entry.settle({ ok: true, translation });
                  }),
                );
              }
            } catch (error) {
              const code = aiFailureKind(error);
              for (const slot of missing) {
                slot.entry.settle({ ok: false, error: code });
              }
            }
          }
        } finally {
          for (const slot of owned) {
            // Any unexpected path still releases waiters instead of hanging.
            slot.entry.settle({ ok: false, error: 'failed' });
            if (inFlight.get(slot.key) === slot.entry) {
              inFlight.delete(slot.key);
            }
          }
        }
      }

      const outcomes = await Promise.all(
        slots.map((slot) => slot.entry.promise),
      );
      const translations = new Array<string>(request.targets.length);
      let failure: string | null = null;
      slots.forEach((slot, index) => {
        const outcome = outcomes[index]!;
        if (!outcome.ok) {
          failure ??= outcome.error;
          return;
        }
        for (const targetIndex of slot.indexes) {
          translations[targetIndex] = outcome.translation;
        }
      });
      if (failure !== null) {
        return { ok: false, error: failure };
      }
      return { ok: true, translations };
    },
  };
}

/**
 * Real background wiring: the external subtitle Dịch AI provider/model/
 * effort/key from storage (#288; the key never leaves the worker),
 * readable/writable `ai-answer:*` entries, one session routing id per
 * service-worker lifetime.
 */
export function createBackgroundExternalSubtitleAiHandlers(): ExternalSubtitleAiHandlers {
  return createExternalSubtitleAiHandlers({
    resolveConfig: resolveBackgroundExternalSubtitleAiConfig,
    complete: (provider, input) => complete(provider, input),
    readAnswer: (cacheKey) => getRiffStorage().getAiAnswer(cacheKey),
    writeAnswer: (cacheKey, text) =>
      getRiffStorage().putAiAnswer(cacheKey, text),
    sessionId: backgroundAiSessionId,
  });
}
