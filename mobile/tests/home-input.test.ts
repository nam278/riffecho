/**
 * Home smart input (mobile spec §6.2): one box, classified into a video
 * link, a refused address (never sent as a search) or a YouTube query.
 */
import { describe, expect, it } from 'vitest';

import { classifyHomeInput } from '@/state/home-input';

describe('classifyHomeInput', () => {
  it('is empty for blank input', () => {
    expect(classifyHomeInput('')).toEqual({ kind: 'empty' });
    expect(classifyHomeInput('   ')).toEqual({ kind: 'empty' });
  });

  it.each([
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ?t=30',
    'https://m.youtube.com/shorts/dQw4w9WgXcQ',
    '  https://www.youtube.com/live/dQw4w9WgXcQ  ',
  ])('reads %s as a video link', (input) => {
    expect(classifyHomeInput(input)).toEqual({
      kind: 'video',
      url: input.trim(),
    });
  });

  it('adds the missing scheme to a pasted YouTube video link', () => {
    expect(classifyHomeInput('youtu.be/dQw4w9WgXcQ')).toEqual({
      kind: 'video',
      url: 'https://youtu.be/dQw4w9WgXcQ',
    });
    expect(classifyHomeInput('youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({
      kind: 'video',
      url: 'https://youtube.com/watch?v=dQw4w9WgXcQ',
    });
  });

  it.each([
    'https://vnexpress.net/abc',
    'https://www.youtube.com/',
    'https://www.youtube.com/watch?v=short',
    'ftp://example.com/file',
    'javascript:alert(1)',
    'mailto:someone@example.com',
    'vnexpress.net/abc',
    'vnexpress.net',
    'vnexpress.net.',
    'youtube.com',
    '//youtube.com/watch',
    'someone@example.com',
    '192.168.1.10/admin',
    'localhost:5173/x',
    '[::1]/x',
    'see https://example.com/?token=abc',
  ])('refuses the address %s instead of searching it', (input) => {
    expect(classifyHomeInput(input)).toEqual({ kind: 'invalid-link' });
  });

  it.each([
    // An 11-letter word is not a video id.
    'programming',
    'dQw4w9WgXcQ',
    'english',
    'learn english speaking',
    'TED talk: how to learn',
    'what does vnexpress.net mean',
    'e.g.',
    'u.s.',
    '3.5',
    'học tiếng Anh',
  ])('searches %s on YouTube', (input) => {
    expect(classifyHomeInput(`  ${input} `)).toEqual({
      kind: 'search',
      query: input,
    });
  });
});
