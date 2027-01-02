import { describe, expect, it } from 'vitest';

import {
  buildQuizMessages,
  parseQuiz,
  QUIZ_SENTENCE_LIMIT,
  quizContextSentences,
  quizCorrectCount,
  spreadQuizAnswers,
} from '@/lib/quiz';

const QUESTIONS = [
  {
    question: 'What happened today?',
    options: ['Talks resumed', 'It snowed', 'A game ended', 'Nobody came'],
    answer: 0,
  },
  {
    question: 'Where did it happen?',
    options: ['In the capital', 'At the beach', 'At school', 'At home'],
    answer: 0,
  },
  {
    question: 'How long will it last?',
    options: ['One hour', 'Two days', 'A week', 'A year'],
    answer: 1,
  },
];

describe('quiz context', () => {
  const segments = Array.from({ length: 8 }, (_, index) => ({
    id: `seg_${index}`,
    text: `Sentence ${index}`,
  }));

  it('takes up to five sentences ending at the active one', () => {
    expect(quizContextSentences(segments, 'seg_5')).toEqual([
      'Sentence 1',
      'Sentence 2',
      'Sentence 3',
      'Sentence 4',
      'Sentence 5',
    ]);
    expect(quizContextSentences(segments, 'seg_0')).toEqual(['Sentence 0']);
  });

  it('falls back to the first five when no active sentence is known', () => {
    expect(quizContextSentences(segments, null)).toEqual([
      'Sentence 0',
      'Sentence 1',
      'Sentence 2',
      'Sentence 3',
      'Sentence 4',
    ]);
    expect(quizContextSentences(segments, null)).toHaveLength(
      QUIZ_SENTENCE_LIMIT,
    );
  });
});

describe('buildQuizMessages', () => {
  it('sends the system prompt and only the viewed sentences', () => {
    const messages = buildQuizMessages(['One.', 'Two.', 'Three.']);
    expect(messages).toHaveLength(2);
    expect(messages[0]?.content).toContain('trắc nghiệm');
    expect(messages[1]?.content).toBe('One.\nTwo.\nThree.');
  });

  it('caps the payload at five sentences', () => {
    const messages = buildQuizMessages(
      Array.from({ length: 9 }, (_, index) => `S${index}.`),
    );
    expect(messages[1]?.content.split('\n')).toEqual([
      'S0.',
      'S1.',
      'S2.',
      'S3.',
      'S4.',
    ]);
  });
});

describe('parseQuiz', () => {
  it('reads plain or fenced JSON with three valid questions', () => {
    expect(parseQuiz(JSON.stringify(QUESTIONS))).toEqual(QUESTIONS);
    expect(
      parseQuiz(`\`\`\`json\n${JSON.stringify(QUESTIONS, null, 2)}\n\`\`\``),
    ).toEqual(QUESTIONS);
  });

  it('rejects wrong counts, bad answers and duplicate options', () => {
    expect(parseQuiz('not json')).toBeNull();
    expect(parseQuiz(JSON.stringify(QUESTIONS.slice(0, 2)))).toBeNull();
    expect(
      parseQuiz(
        JSON.stringify(
          QUESTIONS.map((question) => ({ ...question, answer: 9 })),
        ),
      ),
    ).toBeNull();
    expect(
      parseQuiz(
        JSON.stringify(
          QUESTIONS.map((question) => ({
            ...question,
            options: ['Same', 'Same', 'A', 'B'],
          })),
        ),
      ),
    ).toBeNull();
  });

  it('grades local answers by count', () => {
    expect(quizCorrectCount(QUESTIONS, [0, 2, 1])).toBe(2);
    expect(quizCorrectCount(QUESTIONS, [null, null, null])).toBe(0);
  });
});


describe('spreadQuizAnswers', () => {
  it('moves correct answers to three different option positions, preserving meaning', () => {
    const allFirst = QUESTIONS.map((question) => ({
      ...question,
      answer: 0,
    }));
    const spread = spreadQuizAnswers(allFirst, () => 0);
    expect(new Set(spread.map((question) => question.answer)).size).toBe(3);
    spread.forEach((question, index) => {
      expect(question.options[question.answer]).toBe(
        allFirst[index]!.options[allFirst[index]!.answer],
      );
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect(question.question).toBe(allFirst[index]!.question);
    });
  });

  it('works for fewer than three questions and keeps every correct option', () => {
    const one = spreadQuizAnswers(QUESTIONS.slice(0, 1), () => 0.9);
    expect(one).toHaveLength(1);
    expect(one[0]!.options[one[0]!.answer]).toBe(
      QUESTIONS[0]!.options[QUESTIONS[0]!.answer],
    );
  });
});
