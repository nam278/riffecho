import { describe, expect, it } from 'vitest';

import {
  TAKE_SCORE_TIMEOUT_MS,
  takeScoreFailureCopy,
  takeScoreProviderHint,
  takeScoreTargetHint,
} from '@/features/drill/take-score';

describe('take score availability', () => {
  it('gates on the audio-input capability, not a provider id', () => {
    expect(takeScoreProviderHint(true)).toBeNull();

    const hint = takeScoreProviderHint(false) ?? '';
    expect(hint).toContain('không hỗ trợ');
    expect(hint).toContain('Cài đặt');
    expect(hint.toLowerCase()).not.toContain('gemini');
    expect(takeScoreFailureCopy('provider').text).toBe(hint);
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

  it('maps a slow upload to a distinct retryable timeout message', () => {
    const timeout = takeScoreFailureCopy('timeout');

    expect(timeout.retry).toBe(true);
    expect(timeout.text).toContain('quá lâu');
    expect(timeout.text).not.toBe(takeScoreFailureCopy('network').text);
    expect(TAKE_SCORE_TIMEOUT_MS).toBeGreaterThanOrEqual(45_000);
    expect(TAKE_SCORE_TIMEOUT_MS).toBeLessThanOrEqual(60_000);
  });
});
