/**
 * `/btw` pure logic (#184): command parser, system-prompt resolution,
 * context block (riff/video/none + truncation), message assembly and
 * the 12-turn history window — ported semantics from the extension.
 */
import { describe, expect, it } from 'vitest';

import type { Segment } from '@riff/lib/messages';

import {
  BTW_HISTORY_MAX_MESSAGES,
  BTW_SYSTEM_PROMPT,
  BTW_SYSTEM_PROMPT_MAX_LENGTH,
  buildBtwContextBlock,
  buildBtwMessages,
  normalizeBtwAnswer,
  parseBtwCommand,
  resolveBtwSystemPrompt,
  trimBtwHistory,
} from '@/state/btw';

const segA: Segment = {
  id: 'a',
  startMs: 0,
  endMs: 4_000,
  text: 'The cat sits.',
};
const segB: Segment = {
  id: 'b',
  startMs: 4_000,
  endMs: 8_000,
  text: 'A dog runs fast.',
};

describe('parseBtwCommand', () => {
  it('parses bare and questioned commands, case-insensitive', () => {
    expect(parseBtwCommand('/btw')).toEqual({ question: '' });
    expect(parseBtwCommand('/btw dịch câu này')).toEqual({
      question: 'dịch câu này',
    });
    expect(parseBtwCommand('  /BTW   What does this mean?  ')?.question).toBe(
      'What does this mean?',
    );
  });

  it('leaves ordinary text and /btwfoo alone', () => {
    expect(parseBtwCommand('/btwfoo bar')).toBeNull();
    expect(parseBtwCommand('hello')).toBeNull();
    expect(parseBtwCommand('')).toBeNull();
  });
});

describe('normalizeBtwAnswer', () => {
  it('strips a markdown fence and rejects empty answers', () => {
    expect(normalizeBtwAnswer('```\nCâu trả lời.\n```')).toBe('Câu trả lời.');
    expect(normalizeBtwAnswer('  plain  ')).toBe('plain');
    expect(normalizeBtwAnswer('   ')).toBeNull();
  });
});

describe('resolveBtwSystemPrompt', () => {
  it('blank falls back to the built-in prompt; custom is capped', () => {
    expect(resolveBtwSystemPrompt('  ')).toBe(BTW_SYSTEM_PROMPT);
    expect(resolveBtwSystemPrompt(' Custom ')).toBe('Custom');
    expect(resolveBtwSystemPrompt('x'.repeat(5_000))).toHaveLength(
      BTW_SYSTEM_PROMPT_MAX_LENGTH,
    );
  });
});

describe('buildBtwContextBlock', () => {
  it('none always yields null', () => {
    expect(
      buildBtwContextBlock({
        context: 'none',
        title: 'T',
        channel: 'C',
        activeSegment: segA,
        segments: [segA],
      }),
    ).toBeNull();
  });

  it('riff pins title, channel and the frozen sentence with times', () => {
    const block = buildBtwContextBlock({
      context: 'riff',
      title: 'Video hay',
      channel: 'Kênh A',
      activeSegment: segA,
      segments: [segA, segB],
    });
    expect(block).toContain('Tiêu đề video: Video hay');
    expect(block).toContain('Kênh: Kênh A');
    expect(block).toContain('Câu đang học');
    expect(block).toContain('"The cat sits."');
    expect(block).not.toContain('A dog runs fast.');
  });

  it('video joins the transcript and notes truncation beyond the cap', () => {
    const long: Segment = {
      id: 'long',
      startMs: 0,
      endMs: 1_000,
      text: 'word '.repeat(4_000),
    };
    const block = buildBtwContextBlock({
      context: 'video',
      title: null,
      channel: null,
      activeSegment: null,
      segments: [segA, long],
    });
    expect(block).toContain('Toàn bộ transcript:');
    expect(block).toContain('The cat sits.');
    expect(block).toContain(
      '[Transcript đã được rút gọn vì quá dài; chỉ dùng phần trên.]',
    );
  });

  it('missing everything yields null', () => {
    expect(
      buildBtwContextBlock({
        context: 'video',
        title: null,
        channel: null,
        activeSegment: null,
        segments: null,
      }),
    ).toBeNull();
  });
});

describe('buildBtwMessages', () => {
  it('orders system, context, history, then the normalized question', () => {
    const messages = buildBtwMessages({
      question: '  Hỏi?  ',
      history: [
        { role: 'user', content: 'Q1' },
        { role: 'assistant', content: 'A1' },
      ],
      contextBlock: 'Bối cảnh video:\nTiêu đề video: T',
      systemPrompt: '',
    });
    expect(messages[0]).toEqual({
      role: 'system',
      content: BTW_SYSTEM_PROMPT,
    });
    expect(messages[1]?.content).toContain('Bối cảnh video:');
    expect(messages.slice(2)).toEqual([
      { role: 'user', content: 'Q1' },
      { role: 'assistant', content: 'A1' },
      { role: 'user', content: 'Hỏi?' },
    ]);
  });
});

describe('trimBtwHistory', () => {
  it('keeps only the most recent 24 messages (12 turns)', () => {
    const history = Array.from({ length: 30 }, (_, i) => ({
      role: i % 2 === 0 ? ('user' as const) : ('assistant' as const),
      content: `m${i}`,
    }));
    const trimmed = trimBtwHistory(history);
    expect(trimmed).toHaveLength(BTW_HISTORY_MAX_MESSAGES);
    expect(trimmed[0]?.content).toBe('m6');
    expect(trimmed[trimmed.length - 1]?.content).toBe('m29');
  });
});
