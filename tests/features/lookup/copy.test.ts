import { describe, expect, it } from 'vitest';

import {
  lookupErrorCopy,
  lookupErrorRetryable,
  lookupGlossFallbackCopy,
  lookupGlossHintCopy,
  lookupGlossSourceLabel,
  lookupTtsFallbackHint,
} from '@/features/lookup/copy';

describe('lookup gloss copy', () => {
  it('names every gloss source, including none', () => {
    expect(lookupGlossSourceLabel('ai')).toBe('AI');
    expect(lookupGlossSourceLabel('on-device')).toBe('On-device');
    expect(lookupGlossSourceLabel('none')).toBe('không có');
  });

  it('explains how to enable a missing gloss', () => {
    expect(lookupGlossHintCopy('on-device-unavailable')).toContain(
      'Cài đặt → Hiển thị',
    );
    expect(lookupGlossHintCopy('ai-missing-key')).toContain('API key');
  });

  it('only shows fallback copy when AI was actually skipped', () => {
    expect(lookupGlossFallbackCopy('ai-missing-key')).toContain(
      'on-device',
    );
    expect(lookupGlossFallbackCopy('on-device-failed')).toBeNull();
  });

  it('tells the learner what to select for empty and over-limit input', () => {
    expect(lookupErrorCopy('empty')).toContain('từ, cụm hoặc câu ngắn');
    expect(lookupErrorCopy('too-long')).toContain('từ, cụm hoặc câu ngắn');
    expect(lookupErrorCopy('too-long')).toContain('500');
  });

  it('only retries errors that can change on a second attempt', () => {
    expect(lookupErrorRetryable('network')).toBe(true);
    expect(lookupErrorRetryable('rate-limit')).toBe(true);
    expect(lookupErrorRetryable('failed')).toBe(true);
    expect(lookupErrorRetryable('empty')).toBe(false);
    expect(lookupErrorRetryable('too-long')).toBe(false);
    expect(lookupErrorRetryable('not-found')).toBe(false);
  });
});

describe('lookup TTS fallback copy', () => {
  it('stays quiet when Google TTS is simply off', () => {
    expect(lookupTtsFallbackHint('disabled')).toBeNull();
  });

  it('names the fallback for every actionable failure', () => {
    expect(lookupTtsFallbackHint('not-configured')).toContain('giọng trên máy');
    expect(lookupTtsFallbackHint('not-configured')).toContain('key');
    expect(lookupTtsFallbackHint('failed')).toContain('giọng trên máy');
    expect(lookupTtsFallbackHint('local-failed')).toContain('Kitten');
    expect(lookupTtsFallbackHint('local-failed')).toContain('giọng trên máy');
  });
});
