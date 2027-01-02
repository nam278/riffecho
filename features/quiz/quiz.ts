/**
 * Panel side of the three-question quiz (P2-3): one-shot BYOK call with
 * only the sentences the learner tapped on, 20s cutoff and JSON validation
 * through the shared `lib/quiz` helpers. Nothing is persisted.
 */
import type { AiConfig } from '@/features/ai/hooks/useAiConfig';
import { aiTranslationFailureCopy } from '@/features/translation/ai-translation';
import {
  aiFailureKind,
  complete,
  type AiMessage,
  type AiModel,
  type AiProvider,
} from '@/lib/ai';
import {
  buildQuizMessages,
  parseQuiz,
  spreadQuizAnswers,
  QUIZ_SENTENCE_LIMIT,
  QUIZ_TIMEOUT_MS,
  type QuizOutcome,
} from '@/lib/quiz';

export type QuizCompleteInput = {
  apiKey: string;
  model: AiModel;
  effort: string;
  messages: AiMessage[];
  sessionId: string;
  signal?: AbortSignal;
};

export type QuizCompleteFn = (
  provider: AiProvider,
  input: QuizCompleteInput,
) => Promise<{ text: string }>;

const defaultComplete: QuizCompleteFn = (provider, input) =>
  complete(provider, input);

export async function requestQuiz(input: {
  ai: Pick<AiConfig, 'getRequestConfig' | 'providerLabel' | 'sessionId'>;
  sentences: readonly string[];
  completeFn?: QuizCompleteFn;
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

  const config = await input.ai.getRequestConfig();
  if (config === null) {
    return {
      status: 'unavailable',
      reason: aiTranslationFailureCopy('not-configured', input.ai.providerLabel),
    };
  }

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
        sessionId: input.ai.sessionId,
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
        input.ai.providerLabel,
      ),
    };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (input.signal !== undefined) {
      input.signal.removeEventListener('abort', onCallerAbort);
    }
  }
}
