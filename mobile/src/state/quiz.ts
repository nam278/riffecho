/**
 * Mobile side of the three-question quiz (P2-3): same shared prompt and
 * JSON validation, using the existing mobile AI config seam and native
 * fetch. One request per tap, nothing persisted.
 */
import { complete, aiFailureKind, type AiFetch } from '@riff/lib/ai';
import {
  buildQuizMessages,
  parseQuiz,
  spreadQuizAnswers,
  QUIZ_SENTENCE_LIMIT,
  QUIZ_TIMEOUT_MS,
  type QuizOutcome,
} from '@riff/lib/quiz';
import type { RiffStorage } from '@riff/lib/storage';

import { nativeFetch } from '@/platform/native-http';
import {
  probeAiConfigured,
  resolveAiTranslateConfig,
  type AiSettingsSnapshot,
} from '@/state/ai-config';
import {
  aiTranslationFailureCopy,
  type AiCompleteFn,
} from '@/state/ai-translation';

const defaultComplete: AiCompleteFn = (provider, input) =>
  complete(provider, input, nativeFetch);

export async function askQuiz(input: {
  sentences: readonly string[];
  settings: AiSettingsSnapshot;
  storage: Pick<RiffStorage, 'getAiKey'>;
  sessionId: string;
  completeFn?: AiCompleteFn;
  fetchImpl?: AiFetch;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Test seam for the local option shuffle. */
  random?: () => number;
}): Promise<QuizOutcome> {
  const sentences = input.sentences
    .map((sentence) => sentence.replace(/\s+/g, ' ').trim())
    .filter((sentence) => sentence.length > 0)
    .slice(0, QUIZ_SENTENCE_LIMIT);
  if (sentences.length === 0) {
    return {
      status: 'unavailable',
      reason: 'Chưa có câu nào để soạn câu hỏi.',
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
  const config = resolution.config;

  const timeoutMs = input.timeoutMs ?? QUIZ_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  const onCallerAbort = () => controller.abort();
  if (input.signal !== undefined) {
    if (input.signal.aborted) controller.abort();
    else input.signal.addEventListener('abort', onCallerAbort, { once: true });
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
      reject(new Error(`quiz timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    const completeFn = input.completeFn ?? defaultComplete;
    const completion = await Promise.race([
      completeFn(config.provider, {
        apiKey: config.apiKey,
        model: config.model,
        effort: config.effort,
        messages: buildQuizMessages(sentences),
        sessionId: config.sessionId,
        signal: controller.signal,
      }),
      timeout,
    ]);
    const questions = parseQuiz(completion.text);
    if (questions === null) {
      return {
        status: 'failed',
        reason: 'AI trả lời chưa đúng định dạng câu hỏi. Thử lại.',
      };
    }
    return {
      status: 'done',
      questions: spreadQuizAnswers(questions, input.random),
    };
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
