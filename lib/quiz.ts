/**
 * Three-question multiple-choice comprehension quiz from what the learner
 * just saw (P2-3). Pure shared helpers: pick up to five viewed sentences,
 * build the one-shot prompt, and parse/validate the provider's JSON. No
 * history, no background call, no score — the caller sends only the
 * sentences the learner tapped the quiz button on.
 */
import type { AiMessage } from './ai/types';

export const QUIZ_SENTENCE_LIMIT = 5;
export const QUIZ_QUESTION_COUNT = 3;
export const QUIZ_OPTION_COUNT = 4;
export const QUIZ_TIMEOUT_MS = 20_000;

export type QuizQuestion = {
  question: string;
  options: string[];
  /** Zero-based index of the correct option. */
  answer: number;
};

export type QuizOutcome =
  | { status: 'done'; questions: QuizQuestion[] }
  | { status: 'unavailable'; reason: string }
  | { status: 'failed'; reason: string };

/** Up to five sentences ending at the active one, or the first five. */
export function quizContextSentences(
  segments: readonly { id: string; text: string }[],
  activeId: string | null,
): string[] {
  const index = segments.findIndex((segment) => segment.id === activeId);
  const end = index >= 0 ? index + 1 : Math.min(segments.length, QUIZ_SENTENCE_LIMIT);
  const start = Math.max(0, end - QUIZ_SENTENCE_LIMIT);
  return segments
    .slice(start, end)
    .map((segment) => segment.text.replace(/\s+/g, ' ').trim())
    .filter((text) => text.length > 0)
    .slice(0, QUIZ_SENTENCE_LIMIT);
}

export const QUIZ_SYSTEM_PROMPT = [
  'Bạn là trợ lý học tiếng Anh trong RiffEcho.',
  'Từ các câu tiếng Anh người học vừa xem, soạn đúng 3 câu hỏi trắc nghiệm hiểu nội dung bằng tiếng Anh, mỗi câu có đúng 4 đáp án tiếng Anh và một đáp án đúng.',
  'Chỉ dựa vào những câu được gửi, không bịa thông tin không có trong đó.',
  'Đặt vị trí đáp án đúng rải đều giữa các câu, không luôn đặt ở đáp án đầu.',
  'Trả lời bằng JSON thuần: một mảng 3 đối tượng {"question": string, "options": [4 string], "answer": số thứ tự đáp án đúng từ 0 đến 3}. Không thêm chữ nào khác, không markdown, không code fence.',
].join(' ');

export function buildQuizMessages(
  sentences: readonly string[],
): AiMessage[] {
  const text = sentences
    .map((sentence) => sentence.replace(/\s+/g, ' ').trim())
    .filter((sentence) => sentence.length > 0)
    .slice(0, QUIZ_SENTENCE_LIMIT)
    .join('\n');
  return [
    { role: 'system', content: QUIZ_SYSTEM_PROMPT },
    { role: 'user', content: text },
  ];
}

function stripCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced !== null ? fenced[1]!.trim() : trimmed;
}

/** Validate the provider JSON; null when it is not 3 well-formed questions. */
export function parseQuiz(raw: string): QuizQuestion[] | null {
  const text = stripCodeFence(raw);
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start < 0 || end <= start) return null;
  let value: unknown;
  try {
    value = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!Array.isArray(value) || value.length !== QUIZ_QUESTION_COUNT) {
    return null;
  }
  const questions: QuizQuestion[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) return null;
    const record = item as Record<string, unknown>;
    if (typeof record.question !== 'string') return null;
    const question = record.question.replace(/\s+/g, ' ').trim();
    if (question.length === 0) return null;
    if (!Array.isArray(record.options) || record.options.length !== QUIZ_OPTION_COUNT) {
      return null;
    }
    const options = record.options.map((option) =>
      typeof option === 'string' ? option.replace(/\s+/g, ' ').trim() : '',
    );
    if (options.some((option) => option.length === 0)) return null;
    if (new Set(options).size !== options.length) return null;
    if (
      typeof record.answer !== 'number' ||
      !Number.isInteger(record.answer) ||
      record.answer < 0 ||
      record.answer >= QUIZ_OPTION_COUNT
    ) {
      return null;
    }
    questions.push({ question, options, answer: record.answer });
  }
  return questions;
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const next = [...items];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [next[index], next[swap]] = [next[swap]!, next[index]!];
  }
  return next;
}

/**
 * Spread correct answers across different option positions on device. Models
 * often put the right option first; for a three-question quiz we pick three
 * distinct target slots (shuffled) and move each correct option there, keeping
 * the distractors. Pure with an injectable random for tests.
 */
export function spreadQuizAnswers(
  questions: readonly QuizQuestion[],
  random: () => number = Math.random,
): QuizQuestion[] {
  const targets = shuffle([0, 1, 2, 3], random).slice(0, questions.length);
  return questions.map((question, index) => {
    const correct = question.options[question.answer]!;
    const distractors = shuffle(
      question.options.filter((_, optionIndex) => optionIndex !== question.answer),
      random,
    );
    const answer = targets[index] ?? 0;
    const options = [...distractors];
    options.splice(answer, 0, correct);
    return { ...question, options, answer };
  });
}

/** How many answers are right, for local grading (never a score label). */
export function quizCorrectCount(
  questions: readonly QuizQuestion[],
  answers: readonly (number | null)[],
): number {
  return questions.filter(
    (question, index) => answers[index] === question.answer,
  ).length;
}
