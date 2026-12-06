import { describe, expect, it } from 'vitest';

import {
  takeScoreFailureCopy,
  takeScoreProviderHint,
  takeScoreTargetHint,
} from '@/features/drill/take-score';

describe('take score availability', () => {
  it('only points away from a non-Gemini provider', () => {
    expect(takeScoreProviderHint('gemini')).toBeNull();
    expect(takeScoreProviderHint('opencode-go')).toContain('Google Gemini');
    expect(takeScoreProviderHint('opencode-go')).toContain('Cài đặt');
  });

  it('explains a missing target sentence', () => {
    expect(takeScoreTargetHint('Hello there.')).toBeNull();
    expect(takeScoreTargetHint('   ')).toContain('phụ đề');
    expect(takeScoreTargetHint(null)).toContain('phụ đề');
  });
});

describe('takeScoreFailureCopy', () => {
  it('keeps missing key, invalid key, quota, network and no speech distinct', () => {
    const notConfigured = takeScoreFailureCopy('not-configured');
    const unauthorized = takeScoreFailureCopy('unauthorized');
    const rateLimited = takeScoreFailureCopy('rate-limited');
    const network = takeScoreFailureCopy('network');
    const noSpeech = takeScoreFailureCopy('no-transcript');

    const texts = [
      notConfigured.text,
      unauthorized.text,
      rateLimited.text,
      network.text,
      noSpeech.text,
    ];
    expect(new Set(texts).size).toBe(texts.length);
    expect(notConfigured.text).toContain('API key');
    expect(unauthorized.text).toContain('không hợp lệ');
    expect(rateLimited.text).toContain('giới hạn');
    expect(network.text).toContain('kết nối');
    expect(noSpeech.text).toContain('không nghe');
    expect(notConfigured.retry).toBe(true);
    expect(noSpeech.retry).toBe(true);
  });

  it('names conversion and provider failures without pretending to retry upload', () => {
    expect(takeScoreFailureCopy('conversion').text).toContain('WAV');
    expect(takeScoreFailureCopy('conversion').retry).toBe(true);
    expect(takeScoreFailureCopy('provider').retry).toBe(false);
    expect(takeScoreFailureCopy('too-large').retry).toBe(false);
    expect(takeScoreFailureCopy('empty').text).toBe(
      takeScoreFailureCopy('no-transcript').text,
    );
  });
});
